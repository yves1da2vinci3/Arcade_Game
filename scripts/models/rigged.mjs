/**
 * Pipeline des personnages déjà riggés (squelette de type Mixamo) : Flash (Sam/) et Titan (Titan_new/).
 *
 * Étapes :
 *   1. simplification (tête plus dense) en gardant texture et poids d'origine ;
 *   2. normalisation (pieds à y = 0, centré, hauteur fixe) ;
 *   3. réduction des textures ;
 *   4. regroupement des poids d'origine sur les articulations du rig procédural (corps, buste, tête,
 *      épaule / coude / main G et D, hanche / genou G et D) ;
 *   5. glTF compressé (meshopt) avec 4 primitives : corps, gant G, gant D, bottes.
 *
 * Le squelette et les poids peuvent venir d'un autre fichier que la géométrie texturée (skinSrc),
 * à condition que les deux aient exactement les mêmes sommets, dans le même ordre.
 */
import { addSpineAndFeet, bbox, createIO, fmtBox, normalize, pbrMaterial, pbrTextures, positionIds, simplifyPbr, skinInfo, splitPrimitives, writeSkinned } from './common.mjs'

/** Articulation d'origine → os du jeu (la main et les doigts forment le gant, qui suit le poignet). */
export function gameBone(name) {
  const side = /^Left/.test(name) ? 'L' : /^Right/.test(name) ? 'R' : ''
  if (name === 'Hips') return 'body'
  if (name === 'Spine') return 'torso'
  if (/^Spine\d/.test(name) || /Shoulder$/.test(name)) return 'chest'
  if (name === 'Neck' || name === 'Head' || name === 'HeadTop_End') return 'head'
  if (/Arm$/.test(name) && !/ForeArm$/.test(name)) return 'sh' + side
  if (/ForeArm$/.test(name)) return 'el' + side
  if (/Hand/.test(name)) return 'hand' + side
  if (/UpLeg$/.test(name)) return 'leg' + side
  if (/Leg$/.test(name)) return 'knee' + side
  if (/Foot$|ToeBase$|Toe_End$/.test(name)) return 'foot' + side
  throw new Error(`articulation non prévue : ${name}`)
}

/**
 * @param {object} o
 * @param {string} o.name        nom du matériau et préfixe des logs
 * @param {string} o.src         glTF texturé (PBR)
 * @param {string} [o.skinSrc]   glTF portant squelette et poids (par défaut : src)
 * @param {string} o.out
 * @param {number} o.headFrac    au-dessus de cette fraction de la hauteur : zone tête (plus dense)
 * @param {number} o.gloveBelow  gant sous cette hauteur (modèle normalisé)
 * @param {number} o.bootTop     bottes sous cette hauteur
 * @param {number} o.cutBelow    sous cette hauteur, triangles mêlant bras et corps retirés
 * @param {number} [o.height]    hauteur finale (1,9)
 * @param {number} [o.totalTris] triangles visés (52 000)
 * @param {number} [o.headTris]  dont tête (16 000)
 */
export async function buildRigged(o) {
  const { name, src, skinSrc = src, out, headFrac, gloveBelow, bootTop, cutBelow, height = 1.9, totalTris = 52000, headTris = 16000 } = o
  const log = (...a) => console.log(`[${name}]`, ...a)

  // ───────────── 1. Lecture + simplification ─────────────

  const io = await createIO()
  const texDoc = await io.read(src)
  const srcPrim = texDoc.getRoot().listMeshes()[0].listPrimitives()[0]
  const skinDoc = skinSrc === src ? texDoc : await io.read(skinSrc)
  const skinPrim = skinDoc.getRoot().listMeshes()[0].listPrimitives()[0]
  const srcJoints = skinDoc.getRoot().listSkins()[0].listJoints()

  const nv0 = srcPrim.getAttribute('POSITION').getCount()
  if (skinPrim !== srcPrim) {
    // Les poids sont recopiés sommet à sommet : la géométrie doit être identique.
    const a = srcPrim.getAttribute('POSITION').getArray()
    const b = skinPrim.getAttribute('POSITION').getArray()
    if (a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 1e-6)) throw new Error(`${skinSrc} et ${src} n'ont pas les mêmes sommets`)
  }

  // Influences d'origine : jusqu'à 3 jeux de 4 (JOINTS_n / WEIGHTS_n) → 12 par sommet
  const J12 = new Float32Array(nv0 * 12)
  const W12 = new Float32Array(nv0 * 12)
  {
    const j = [], w = []
    for (let set = 0; set < 3; set++) {
      const ja = skinPrim.getAttribute(`JOINTS_${set}`)
      const wa = skinPrim.getAttribute(`WEIGHTS_${set}`)
      if (!ja || !wa) continue
      for (let v = 0; v < nv0; v++) {
        ja.getElement(v, j)
        wa.getElement(v, w) // getElement renvoie des poids normalisés (0 à 1) quel que soit le stockage
        for (let k = 0; k < 4; k++) {
          J12[12 * v + 4 * set + k] = j[k]
          W12[12 * v + 4 * set + k] = w[k]
        }
      }
    }
  }

  const { idx, pos, nor, uv, extra } = simplifyPbr(srcPrim, {
    headFrac,
    headTris,
    totalTris,
    extra: { J: { array: J12, size: 12 }, W: { array: W12, size: 12 } },
    log,
  })

  // ───────────── 2. Normalisation ─────────────

  const { apply } = normalize(pos, height)
  log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
  const { ids, count: idCount } = positionIds(pos)

  // ───────────── 3. Textures ─────────────

  const IMG = await pbrTextures(srcPrim.getMaterial(), log)

  // ───────────── 4. Squelette + poids ─────────────

  const jointPos = (jn) => {
    const j = srcJoints.find((n) => n.getName() === jn)
    if (!j) throw new Error(`articulation absente : ${jn}`)
    return apply(j.getWorldTranslation())
  }
  // Même ordre et mêmes noms que buildBones (common.mjs)
  const bones = []
  const bone = (bn, parent, p) => (bones.push({ name: bn, parent, p }), bones.length - 1)
  const B = {}
  B.body = bone('body', -1, [0, 0, 0])
  B.torso = bone('torso', B.body, jointPos('Spine'))
  B.head = bone('head', B.torso, jointPos('Neck'))
  for (const [side, full] of [['L', 'Left'], ['R', 'Right']]) {
    B['sh' + side] = bone('sh' + side, B.torso, jointPos(`${full}Arm`))
    B['el' + side] = bone('el' + side, B['sh' + side], jointPos(`${full}ForeArm`))
    B['hand' + side] = bone('hand' + side, B['el' + side], jointPos(`${full}Hand`))
    B['leg' + side] = bone('leg' + side, B.body, jointPos(`${full}UpLeg`))
  }
  // Genoux en fin de liste, comme buildBones
  for (const [side, full] of [['L', 'Left'], ['R', 'Right']]) B['knee' + side] = bone('knee' + side, B['leg' + side], jointPos(`${full}Leg`))
  // Poitrine (Spine1) et chevilles, comme buildBones
  const spine1 = jointPos('Spine1')
  addSpineAndFeet(bones, B, { chest: spine1[1], waist: 0, shoulder: 0 }, (side) => jointPos(`${side === 'L' ? 'Left' : 'Right'}Foot`), spine1[2])
  for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)

  const map = srcJoints.map((j) => B[gameBone(j.getName())])
  const nv = pos.length / 3
  const JOINTS = new Uint8Array(nv * 4)
  const WEIGHTS = new Float32Array(nv * 4)
  const share = new Float64Array(bones.length)
  for (let i = 0; i < nv; i++) {
    const acc = new Map()
    for (let k = 0; k < 12; k++) {
      const w = extra.W[12 * i + k]
      if (w > 0) {
        const b = map[extra.J[12 * i + k]]
        acc.set(b, (acc.get(b) ?? 0) + w)
      }
    }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const sum = top.reduce((a, [, v]) => a + v, 0) || 1
    top.forEach(([b, v], k) => {
      JOINTS[4 * i + k] = b
      WEIGHTS[4 * i + k] = v / sum
      share[b] += v / sum
    })
    if (!top.length) {
      JOINTS[4 * i] = B.body
      WEIGHTS[4 * i] = 1
    }
  }
  log('répartition des poids :', bones.map((b, i) => `${b.name} ${((100 * share[i]) / nv).toFixed(1)} %`).join(', '))

  const { glove, armWeight } = skinInfo(pos, bones, JOINTS, WEIGHTS, gloveBelow)

  // ───────────── 5. Primitives + export ─────────────

  const groups = splitPrimitives({ P: pos, idx, ids, idCount, glove, armWeight, bootTop, cutBelow, log })

  await writeSkinned(io, {
    name,
    out,
    attributes: {
      POSITION: { type: 'VEC3', array: pos },
      NORMAL: { type: 'VEC3', array: nor },
      TEXCOORD_0: { type: 'VEC2', array: uv },
      JOINTS_0: { type: 'VEC4', array: JOINTS },
      WEIGHTS_0: { type: 'VEC4', array: WEIGHTS },
    },
    groups,
    bones,
    material: pbrMaterial(name, IMG),
    log,
  })
}
