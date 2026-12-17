/**
 * Pipeline des personnages déjà riggés (squelette de type Mixamo) : Flash (Sam/), Titan (Titan_new/),
 * Mantis (Mantis_Koffi/), Kobra, Ken, Lotus, Jin-Soo et le patin. Nova (new_Nova/, sans squelette) passe par le rig procédural (build-nova.mjs).
 *
 * Étapes :
 *   1. simplification (tête plus dense) en gardant texture et poids d'origine ;
 *   2. normalisation (pieds à y = 0, centré, hauteur fixe) ;
 *   3. réduction des textures ;
 *   4. regroupement des poids d'origine sur les articulations du rig procédural (corps, buste, tête,
 *      épaule / coude / main G et D, hanche / genou G et D) ;
 *   5. glTF compressé (meshopt) avec 4 primitives : corps, gant G, gant D, bottes.
 *   6. (option `bakeClip`) une ou plusieurs animations du fichier source, reciblées sur le squelette du jeu
 *      (danse de victoire jouée telle quelle par GltfBoxer, coups capturés de Jin-Soo joués en combat).
 *
 * Le squelette et les poids peuvent venir d'un autre fichier que la géométrie texturée (skinSrc),
 * à condition que les deux aient exactement les mêmes sommets, dans le même ordre.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { addSpineAndFeet, bbox, createIO, fmtBox, normalize, pbrMaterial, pbrTextures, positionIds, simplifyPbr, skinInfo, splitPrimitives, writeSkinned } from './common.mjs'

/** Articulation d'origine → os du jeu (la main et les doigts forment le gant, qui suit le poignet). */
export function gameBone(name) {
  name = name.replace(/^mixamorig:?/, '')
  // Os secondaire suffixé (torsion, doigt du mannequin Unreal, unreal.mjs) : suit son segment
  name = name.replace(/~.*$/, '')
  const side = /^(Left|L_)/.test(name) ? 'L' : /^(Right|R_)/.test(name) ? 'R' : ''
  // Lames de Mantis : fixées sur l'avant-bras (leur parent dans le fichier source)
  if (/MantisBlade$/.test(name)) return 'el' + side
  // Os de bassin (ancien modèle riggé de Nova), parents des cuisses : ils restent au bassin
  if (/^Hip_[LR]$/.test(name)) return 'body'
  // Orteils nommés par suffixe (Lotus, LOTUS (Mei-Lin)) : ils suivent la cheville
  if (/^Toe_[LR]$/.test(name)) return 'foot' + name.slice(-1)
  if (name === 'Hips') return 'body'
  // Racine, cibles d'IK et os d'aide d'un squelette Unreal (backfist de Jin-Soo, captures MotionSmith de Kobra,
  // unreal.mjs) : sans poids, au bassin
  if (name === 'root' || /^ik_/.test(name) || name === 'center_of_mass' || name === 'interaction') return 'body'
  if (name === 'Spine') return 'torso'
  if (/^Spine\d/.test(name) || name === 'Chest' || /Shoulder$/.test(name)) return 'chest'
  if (name === 'Neck' || name === 'Head' || name === 'HeadTop_End') return 'head'
  if (/Arm$/.test(name) && !/ForeArm$/.test(name)) return 'sh' + side
  if (/ForeArm$/.test(name)) return 'el' + side
  if (/Hand/.test(name)) return 'hand' + side
  if (/UpLeg$/.test(name)) return 'leg' + side
  if (/Leg$/.test(name)) return 'knee' + side
  if (/Foot$|ToeBase$|Toe_End$/.test(name)) return 'foot' + side
  throw new Error(`articulation non prévue : ${name}`)
}

/** Doigts et orteils gardés comme os du jeu (option `digits`) : { os du jeu, articulation source, os parent }. */
function digitBones(joints) {
  const names = new Set(joints.map((j) => j.getName().replace(/^mixamorig:?/, '')))
  const out = []
  for (const [side, full] of [['L', 'Left'], ['R', 'Right']]) {
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'])
      for (let k = 1; k <= 3; k++) {
        const ref = `${full}Hand${f}${k}`
        if (names.has(ref)) out.push({ name: `dig${f}${k}${side}`, ref, parent: k > 1 ? `dig${f}${k - 1}${side}` : 'hand' + side })
      }
    if (names.has(`${full}ToeBase`)) out.push({ name: 'toe' + side, ref: `${full}ToeBase`, parent: 'foot' + side })
  }
  return out
}

/**
 * @param {object} o
 * @param {string} o.name        nom du matériau et préfixe des logs
 * @param {string | import('@gltf-transform/core').Document} o.src  glTF texturé (PBR), ou Document déjà chargé
 *   (FBX de Mixamo converti par fbx.mjs)
 * @param {string} [o.skinSrc]   glTF portant squelette et poids (par défaut : src)
 * @param {string} o.out
 * @param {number} o.headFrac    au-dessus de cette fraction de la hauteur : zone tête (plus dense)
 * @param {number} o.gloveBelow  gant sous cette hauteur (modèle normalisé)
 * @param {number} o.bootTop     bottes sous cette hauteur
 * @param {number} o.cutBelow    sous cette hauteur, triangles mêlant bras et corps retirés
 * @param {number} [o.height]    hauteur finale (1,9)
 * @param {number} [o.totalTris] triangles visés (52 000)
 * @param {number} [o.headTris]  dont tête (16 000)
 * @param {{ color?: number, normal?: number, metalRough?: number }} [o.texSize]  côtés des textures (pbrTextures)
 * @param {BakeClip | BakeClip[]} [o.bakeClip]
 *   animation(s) du fichier source à recibler sur le squelette du jeu (cf. bakeAnimation)
 * @param {boolean} [o.digits]   garde doigts et orteils comme os du jeu (Studio 3D) au lieu de les fondre dans la main
 *   et le pied ; ils ne bougent que par les animations du modèle
 * @param {boolean} [o.keepSeams]  simplification qui ne franchit pas les coutures de la texture (cf. simplifyPbr)
 */
export async function buildRigged(o) {
  const { name, src, skinSrc = src, out, headFrac, gloveBelow, bootTop, cutBelow, height = 1.9, totalTris = 52000, headTris = 16000, bakeClip, texSize, digits = false, keepSeams = false } = o
  const log = (...a) => console.log(`[${name}]`, ...a)

  // ───────────── 1. Lecture + simplification ─────────────

  const io = await createIO()
  const texDoc = typeof src === 'string' ? await io.read(src) : src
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

  // Influences d'origine : tous les jeux de 4 présents (JOINTS_n / WEIGHTS_n), 12 ou 16 par sommet selon le fichier
  let sets = 0
  while (skinPrim.getAttribute(`JOINTS_${sets}`) && skinPrim.getAttribute(`WEIGHTS_${sets}`)) sets++
  const INF = 4 * sets
  const JN = new Float32Array(nv0 * INF)
  const WN = new Float32Array(nv0 * INF)
  {
    const j = [], w = []
    for (let set = 0; set < sets; set++) {
      const ja = skinPrim.getAttribute(`JOINTS_${set}`)
      const wa = skinPrim.getAttribute(`WEIGHTS_${set}`)
      for (let v = 0; v < nv0; v++) {
        ja.getElement(v, j)
        wa.getElement(v, w) // getElement renvoie des poids normalisés (0 à 1) quel que soit le stockage
        for (let k = 0; k < 4; k++) {
          JN[INF * v + 4 * set + k] = j[k]
          WN[INF * v + 4 * set + k] = w[k]
        }
      }
    }
  }

  const { idx, pos, nor, uv, extra } = simplifyPbr(srcPrim, {
    headFrac,
    headTris,
    totalTris,
    keepSeams,
    extra: { J: { array: JN, size: INF }, W: { array: WN, size: INF } },
    log,
  })

  // ───────────── 2. Normalisation ─────────────

  const { apply, src: srcBox, scale } = normalize(pos, height)
  log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
  const { ids, count: idCount } = positionIds(pos)

  // ───────────── 3. Textures ─────────────

  const IMG = await pbrTextures(srcPrim.getMaterial(), log, texSize)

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
  const extraBones = digits ? digitBones(srcJoints) : []
  for (const d of extraBones) {
    B[d.name] = bone(d.name, B[d.parent], jointPos(d.ref))
    bones[B[d.name]].ref = d.ref
  }
  const digitOf = new Map(extraBones.map((d) => [d.ref, B[d.name]]))
  for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)

  const map = srcJoints.map((j) => digitOf.get(j.getName().replace(/^mixamorig:?/, '').replace(/Toe_End$/, 'ToeBase')) ?? B[gameBone(j.getName())])
  const nv = pos.length / 3
  const JOINTS = new Uint8Array(nv * 4)
  const WEIGHTS = new Float32Array(nv * 4)
  const share = new Float64Array(bones.length)
  for (let i = 0; i < nv; i++) {
    const acc = new Map()
    for (let k = 0; k < INF; k++) {
      const w = extra.W[INF * i + k]
      if (w > 0) {
        const b = map[extra.J[INF * i + k]]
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

  // ───────────── 6. Animation reciblée (option) ─────────────

  const norm = { apply, origin: [(srcBox.min[0] + srcBox.max[0]) / 2, srcBox.min[1], (srcBox.min[2] + srcBox.max[2]) / 2], scale }
  const animations = (bakeClip ? [bakeClip].flat() : []).map((c) => bakeAnimation(skinDoc, c, bones, norm, log))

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
    animations,
    log,
  })
}

/** Os du jeu → articulation source dont il reprend le mouvement (la plus représentative du groupe de poids). */
const BAKE_REF = {
  body: 'Hips',
  torso: 'Spine',
  chest: 'Spine2',
  head: 'Head',
  shL: 'LeftArm',
  elL: 'LeftForeArm',
  handL: 'LeftHand',
  shR: 'RightArm',
  elR: 'RightForeArm',
  handR: 'RightHand',
  legL: 'LeftUpLeg',
  kneeL: 'LeftLeg',
  footL: 'LeftFoot',
  legR: 'RightUpLeg',
  kneeR: 'RightLeg',
  footR: 'RightFoot',
}

/** Valeur d'un échantillonneur glTF à l'instant t (linéaire ; quaternions renormalisés, au plus court). */
function sampleAt(sampler, t, size) {
  const times = sampler.getInput().getArray()
  const out = sampler.getOutput()
  let i = 0
  while (i < times.length - 2 && times[i + 1] <= t) i++
  const t0 = times[i], t1 = times[Math.min(i + 1, times.length - 1)]
  const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0
  const a = out.getElement(i, new Array(size))
  const b = out.getElement(Math.min(i + 1, times.length - 1), new Array(size))
  if (size === 4) {
    const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
    if (dot < 0) for (let k = 0; k < 4; k++) b[k] = -b[k]
    const r = a.map((v, k) => v + (b[k] - v) * u)
    const n = Math.hypot(...r) || 1
    return r.map((v) => v / n)
  }
  return a.map((v, k) => v + (b[k] - v) * u)
}

/**
 * Recible l'animation `from` du fichier source sur le squelette du jeu (os sans rotation de repos,
 * placés aux articulations source). Pour chaque instant :
 *   - matrice de peau de l'articulation de référence : S_j = Monde_j(t) · IBM_j ;
 *   - rotation monde de l'os du jeu = rotation de S_j ; rotation locale = parent⁻¹ · monde ;
 *   - translation du corps (racine, au repos à l'origine) : S_Hips appliquée à l'origine du repère
 *     normalisé, ramenée dans ce repère (`norm`) ;
 *   - si un poignet, une cheville ou des orteils passent sous le sol (ou à moins de FLOOR_GAP),
 *     tout le clip est relevé d'autant : les mains se posent sur le ring sans s'y enfoncer.
 * Sur place (`inPlace: { from, to }`, secondes) : un clip qui finit ailleurs qu'il ne commence (saut vers
 * l'avant) ne boucle pas. Son déplacement horizontal total D est retiré progressivement entre `from` et `to`
 * (le vol, en général) : pieds au sol non touchés avant l'appel et après la réception, boucle refermée.
 * Extrait (`start` / `end`, secondes) : seul ce passage est gardé, et il boucle. Sur ses `blend`
 * dernières secondes, chaque articulation glisse vers la pose qui précède `start` dans la source :
 * la dernière clé rejoint la première sans à-coup.
 * Coup joué une fois (`once`) : l'extrait est gardé tel quel, sans fondu de bouclage.
 * `inPlace.linear` : le déplacement est retiré à vitesse constante (pas chassé, recul : boucle sur place).
 * Temps déformé (`warp: [s, frac]`) : l'instant s de l'extrait est amené à la fraction frac du clip (posture
 * tenue plus longtemps avant la riposte, par exemple) ; les impacts du log sont donnés avant déformation.
 * `inPlace.keep` : fraction du déplacement gardée (chute K.O. : elle recule encore un peu, sans sortir du ring).
 * Miroir (`mirror`) : clip retourné gauche / droite (os G et D échangés, rotations et racine symétrisées par
 * rapport au plan x = 0), ex. un pas chassé vers la gauche rejoué vers la droite.
 * Le log donne l'instant où une cheville, puis un poignet, est le plus en avant du bassin (impact d'un coup
 * de pied ou de poing, à reporter dans CLIP_AT) ; `trace` ajoute la course des chevilles et des poignets, image par image.
 * Enchaînement (`then: [{ from, start, end }, …]`) : d'autres extraits joués à la suite du premier, dans un seul
 * clip (spéciale de Zumbi). Chaque extrait repart de la position horizontale où s'arrête le précédent, et ses
 * articulations glissent depuis la dernière pose du précédent pendant `THEN_BLEND` s. Le temps du clip reste celui
 * du premier extrait (`inPlace.from` / `to` y sont donnés) ; le log donne le début et l'impact de chaque extrait.
 * Placement d'un extrait (`turn`, `pin`, sur le premier extrait comme sur ceux de `then`) :
 *   - `turn` : rotation autour de la verticale, en degrés (positif : vers sa gauche), constante ou en clés
 *     [secondes depuis le début de l'extrait, degrés]. Ex. une roue captée de côté, tournée vers l'adversaire ;
 *   - `pin` : le bassin reste à la place du perso pendant tout l'extrait. Son trajet lissé (`PIN_SMOOTH` s) est retiré,
 *     pas les petits transferts d'appui ; c'est la simulation qui avance le boxeur (`lunge`). `inPlace` ne retire que
 *     la différence entre le début et la fin : une roue aller-retour partait quand même 2 m sur le côté ;
 *   - `blend` (extraits de `then`) : durée du fondu depuis l'extrait précédent, au lieu de `THEN_BLEND`.
 *
 * @typedef {{ from: string, start: number, end: number, turn?: number | [number, number][], pin?: boolean, blend?: number }} BakeSegment
 * @typedef {{ from: string, as: string, start?: number, end?: number, blend?: number, once?: boolean, trace?: boolean,
 *   inPlace?: { from: number, to: number, linear?: boolean, keep?: number }, mirror?: boolean, warp?: [number, number],
 *   turn?: number | [number, number][], pin?: boolean, then?: BakeSegment[] }} BakeClip
 */
/** Hauteur minimale des poignets et chevilles au-dessus du sol pendant un clip cuit (épaisseur de la main). */
const FLOOR_GAP = 0.03
const FLOOR_JOINTS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']
/** Fondu d'un extrait enchaîné (`then`) depuis la dernière pose du précédent, en secondes. */
const THEN_BLEND = 0.15
/** Lissage (écart type, s) du trajet du bassin retiré par `pin`. */
const PIN_SMOOTH = 0.12
/** Écart entre la dernière clé d'un extrait et la première du suivant, en secondes. */
const THEN_GAP = 1 / 30

const smooth01 = (x) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** Mélange de deux valeurs d'articulation (quaternions renormalisés, au plus court). */
function mixValue(a, b, w) {
  if (a.length === 4 && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) b = b.map((v) => -v)
  const r = a.map((v, k) => v + (b[k] - v) * w)
  if (a.length !== 4) return r
  const n = Math.hypot(...r) || 1
  return r.map((v) => v / n)
}

/** Échantillonne un extrait d'animation source sur le squelette du jeu : temps (source), rotations locales, bassin, sol. */
function sampleClip(doc, { from, start, end, blend = 0.3, once = false }, bones, norm) {
  const root = doc.getRoot()
  const anim = root.listAnimations().find((a) => a.getName() === from)
  if (!anim) throw new Error(`animation absente : ${from} (présentes : ${root.listAnimations().map((a) => a.getName()).join(', ')})`)
  const skin = root.listSkins()[0]
  const joints = skin.listJoints()
  const ibmAcc = skin.getInverseBindMatrices()
  const ibm = new Map(joints.map((j, i) => [j, new Matrix4().fromArray(ibmAcc.getElement(i, new Array(16)))]))

  const tracks = new Map()
  const timeSet = new Set()
  for (const c of anim.listChannels()) {
    tracks.set(`${c.getTargetNode().getName()}.${c.getTargetPath()}`, c.getSampler())
    for (const t of c.getSampler().getInput().getArray()) timeSet.add(+t.toFixed(5))
  }
  let times = [...timeSet].sort((a, b) => a - b)
  const extract = start !== undefined && end !== undefined
  if (extract) times = [start, ...times.filter((t) => t > start + 1e-4 && t < end - 1e-4), end]
  const span = extract ? end - start : 0
  /** Poids du fondu de bouclage à l'instant t (0 hors des `blend` dernières secondes de l'extrait). */
  const loopW = (t) => (extract && !once ? smooth01((t - (end - blend)) / blend) : 0)

  const local = (node, t) => {
    const w = loopW(t)
    const val = (path, size, rest) => {
      const tr = tracks.get(`${node.getName()}.${path}`)
      if (!tr) return rest
      const a = sampleAt(tr, t, size)
      return w > 0 ? mixValue(a, sampleAt(tr, t - span, size), w) : a
    }
    return new Matrix4().compose(
      new Vector3(...val('translation', 3, node.getTranslation())),
      new Quaternion(...val('rotation', 4, node.getRotation())),
      new Vector3(...val('scale', 3, node.getScale())),
    )
  }
  const byName = new Map(joints.map((j) => [j.getName(), j]))
  const origin = new Vector3(...norm.origin)

  const rot = bones.map(() => new Float32Array(times.length * 4))
  const bodyT = new Float32Array(times.length * 3)
  const p = new Vector3(), s = new Vector3()
  let floor = Infinity
  /** Chevilles (repère normalisé), image par image : impact d'un coup de pied. */
  const ankles = []
  times.forEach((t, f) => {
    const cache = new Map()
    const world = (node) => {
      let m = cache.get(node)
      if (m) return m
      const parent = node.getParentNode()
      m = parent ? world(parent).clone().multiply(local(node, t)) : local(node, t)
      cache.set(node, m)
      return m
    }
    for (const jn of FLOOR_JOINTS) {
      const j = byName.get(jn)
      if (j) floor = Math.min(floor, norm.apply(new Vector3().setFromMatrixPosition(world(j)).toArray())[1])
    }
    const at = (jn) => norm.apply(new Vector3().setFromMatrixPosition(world(byName.get(jn))).toArray())
    ankles.push({ t, hips: at('Hips'), L: at('LeftFoot'), R: at('RightFoot'), hL: at('LeftHand'), hR: at('RightHand') })
    const qWorld = bones.map((b) => {
      const ref = b.ref ?? BAKE_REF[b.name]
      const j = byName.get(ref)
      if (!j) throw new Error(`articulation de référence absente pour ${b.name} : ${ref}`)
      const S = world(j).clone().multiply(ibm.get(j))
      const q = new Quaternion()
      S.decompose(p, q, s)
      if (b.name === 'body') {
        const at = origin.clone().applyMatrix4(S)
        bodyT.set(norm.apply([at.x, at.y, at.z]), 3 * f)
      }
      return q
    })
    bones.forEach((b, i) => {
      const q = b.parent >= 0 ? qWorld[b.parent].clone().invert().multiply(qWorld[i]) : qWorld[i].clone()
      // Continuité d'une image à l'autre (q et -q sont la même rotation)
      if (f > 0) {
        const prev = rot[i].subarray(4 * (f - 1), 4 * f)
        if (prev[0] * q.x + prev[1] * q.y + prev[2] * q.z + prev[3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      }
      rot[i].set([q.x, q.y, q.z, q.w], 4 * f)
    })
  })
  return { times, rot, bodyT, floor, ankles }
}

/** Tourne un extrait échantillonné et ramène son bassin sur place (`turn`, `pin`, cf. bakeAnimation), en place. */
function placeClip({ times, rot, bodyT, ankles }, { turn, pin }, bodyIdx) {
  if (!turn && !pin) return
  const keys = typeof turn === 'number' ? [[0, turn]] : (turn ?? [[0, 0]])
  const at = (t) => {
    const i = Math.max(0, keys.findLastIndex(([k]) => k <= t))
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]
    return a[1] + (b[1] - a[1]) * (b[0] > a[0] ? smooth01((t - a[0]) / (b[0] - a[0])) : 0)
  }
  const spin = times.map((t) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (at(t - times[0]) * Math.PI) / 180))
  // Rotation autour du bassin de départ ; avec `pin`, autour du bassin de chaque image (trajet retiré avant de tourner :
  // un extrait qui s'est éloigné balaierait sinon le sol de côté)
  const pivot = new Vector3(ankles[0].hips[0], 0, ankles[0].hips[2])
  const path = ankles.map((a) => new Vector3(...a.hips).sub(pivot).setY(0))
  const drift = times.map((t) => {
    if (!pin) return new Vector3()
    // Droite ajustée autour de t (poids gaussien × durée de l'image, les clés ne sont pas régulières) : une simple
    // moyenne traînerait derrière le bassin aux deux bouts de l'extrait
    let sw = 0, st = 0, stt = 0
    const sp = new Vector3(), stp = new Vector3()
    path.forEach((p, i) => {
      const u = times[i] - t
      const w = Math.exp(-0.5 * (u / PIN_SMOOTH) ** 2) * ((times[i + 1] ?? times[i]) - (times[i - 1] ?? times[i]))
      sw += w
      st += w * u
      stt += w * u * u
      sp.addScaledVector(p, w)
      stp.addScaledVector(p, w * u)
    })
    return sp.multiplyScalar(stt).addScaledVector(stp, -st).divideScalar(sw * stt - st * st)
  })
  const placed = (p, f) => {
    const v = new Vector3(...p).sub(pivot).sub(drift[f]).applyQuaternion(spin[f])
    return pin ? v : v.add(pivot)
  }
  const prev = new Quaternion()
  times.forEach((_, f) => {
    const q = new Quaternion().fromArray(rot[bodyIdx], 4 * f).premultiply(spin[f])
    if (f > 0 && q.dot(prev) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
    prev.copy(q).toArray(rot[bodyIdx], 4 * f)
    placed(bodyT.subarray(3 * f, 3 * f + 3), f).toArray(bodyT, 3 * f)
    for (const k of ['hips', 'L', 'R', 'hL', 'hR']) ankles[f][k] = placed(ankles[f][k], f).toArray()
  })
}

/** Membre le plus en avant du bassin : chevilles (`L` / `R`) ou poignets (`hL` / `hR`) ; t depuis t0. */
function reachOf(ankles, keys, t0) {
  let r = { d: -Infinity, t: 0, side: 'L', y: 0 }
  for (const a of ankles)
    for (const k of keys) {
      const d = a[k][2] - a.hips[2]
      if (d > r.d) r = { d, t: a.t - t0, side: k.slice(-1), y: a[k][1] }
    }
  return r
}

/** Cap (rotation autour de la verticale) d'un quaternion, en degrés : partie « twist » de sa décomposition. */
const yawDeg = (q) => (2 * Math.atan2(q[1], q[3]) * 180) / Math.PI

function bakeAnimation(doc, { from, as, start, end, blend = 0.3, once = false, trace = false, inPlace, mirror = false, warp, turn, pin = false, then = [] }, bones, norm, log) {
  const first = sampleClip(doc, { from, start, end, blend, once }, bones, norm)
  let { times, rot, bodyT, floor } = first
  const extract = start !== undefined && end !== undefined
  let ankles = first.ankles
  const bodyIdx = bones.findIndex((b) => b.name === 'body')
  placeClip(first, { turn, pin }, bodyIdx)
  // Extraits enchaînés : décalés dans le temps et sur le sol, fondus depuis la dernière pose du précédent
  const segLog = []
  for (const seg of then) {
    const s = sampleClip(doc, { ...seg, once: true }, bones, norm)
    placeClip(s, seg, bodyIdx)
    const fade = seg.blend ?? THEN_BLEND
    const n = times.length, m = s.times.length
    const last = times[n - 1]
    const shift = last + THEN_GAP - s.times[0]
    const dx = seg.pin ? 0 : bodyT[3 * (n - 1)] - s.bodyT[0]
    const dz = seg.pin ? 0 : bodyT[3 * (n - 1) + 2] - s.bodyT[2]
    const qPrev = Array.from(rot[bodyIdx].subarray(4 * (n - 1), 4 * n))
    const qNext = Array.from(s.rot[bodyIdx].subarray(0, 4))
    const tNew = s.times.map((t) => t + shift)
    rot = rot.map((r, i) => {
      const out = new Float32Array((n + m) * 4)
      out.set(r)
      const prev = Array.from(r.subarray(4 * (n - 1), 4 * n))
      for (let f = 0; f < m; f++) {
        const w = smooth01((s.times[f] - s.times[0]) / fade)
        const v = Array.from(s.rot[i].subarray(4 * f, 4 * f + 4))
        let q = w < 1 ? mixValue(prev, v, w) : v
        // Continuité avec la clé précédente (q et -q sont la même rotation)
        const p = out.subarray(4 * (n + f - 1), 4 * (n + f))
        if (p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0) q = q.map((x) => -x)
        out.set(q, 4 * (n + f))
      }
      return out
    })
    const bt = new Float32Array((n + m) * 3)
    bt.set(bodyT)
    const prevT = Array.from(bodyT.subarray(3 * (n - 1), 3 * n))
    // Avec `pin`, le fondu suit le bassin et non la racine : penchée d'un côté puis de l'autre, elle ferait glisser le perso
    const bodyQ = (f) => new Quaternion().fromArray(rot[bodyIdx], 4 * f)
    const hipsAt = ankles[n - 1].hips
    const hipsOff = new Vector3(...hipsAt).sub(new Vector3(...prevT)).applyQuaternion(bodyQ(n - 1).invert())
    for (let f = 0; f < m; f++) {
      const w = smooth01((s.times[f] - s.times[0]) / fade)
      const v = [s.bodyT[3 * f] + dx, s.bodyT[3 * f + 1], s.bodyT[3 * f + 2] + dz]
      if (seg.pin && w < 1) new Vector3(...mixValue(hipsAt, s.ankles[f].hips, w)).sub(hipsOff.clone().applyQuaternion(bodyQ(n + f))).toArray(bt, 3 * (n + f))
      else bt.set(mixValue(prevT, v, w), 3 * (n + f))
    }
    bodyT = bt
    times = [...times, ...tNew]
    floor = Math.min(floor, s.floor)
    const r = reachOf(s.ankles, ['L', 'R'], s.times[0])
    segLog.push({ from: seg.from, at: last + THEN_GAP, len: s.times[m - 1] - s.times[0], reach: r, yaw: [yawDeg(qPrev), yawDeg(qNext)] })
    ankles = [...ankles, ...s.ankles.map((a) => ({ ...a, t: a.t + shift }))]
  }
  const lift = Math.max(0, FLOOR_GAP - floor)
  for (let f = 0; f < times.length; f++) bodyT[3 * f + 1] += lift
  let moved = 0
  if (inPlace) {
    const last = times.length - 1
    const dx = bodyT[3 * last] - bodyT[0]
    const dz = bodyT[3 * last + 2] - bodyT[2]
    moved = Math.hypot(dx, dz)
    // Fin du retrait bornée à la dernière clé (clip enchaîné dont la durée n'est connue qu'ici)
    const to = Math.min(inPlace.to, times[last])
    times.forEach((t, f) => {
      const u = (t - inPlace.from) / (to - inPlace.from)
      const w = (inPlace.linear ? Math.min(1, Math.max(0, u)) : smooth01(u)) * (1 - (inPlace.keep ?? 0))
      bodyT[3 * f] -= dx * w
      bodyT[3 * f + 2] -= dz * w
    })
  }
  if (mirror) {
    // Gauche ↔ droite : pistes des os G et D échangées, symétrie par rapport au plan x = 0
    const swap = new Map(bones.map((b, i) => [i, bones.findIndex((o) => o.name === b.name.replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R'))]))
    const src = rot.map((r) => r.slice())
    bones.forEach((_, i) => {
      const from = src[swap.get(i) >= 0 ? swap.get(i) : i]
      for (let f = 0; f < times.length; f++) rot[i].set([from[4 * f], -from[4 * f + 1], -from[4 * f + 2], from[4 * f + 3]], 4 * f)
    })
    for (let f = 0; f < times.length; f++) bodyT[3 * f] = -bodyT[3 * f]
  }
  const t0 = times[0]
  const reach = reachOf(ankles, ['L', 'R'], t0)
  const punch = reachOf(ankles, ['hL', 'hR'], t0)
  if (trace)
    for (const a of ankles)
      log(
        `  ${(a.t - t0).toFixed(3)} s : chevilles G ${(a.L[2] - a.hips[2]).toFixed(2)} / D ${(a.R[2] - a.hips[2]).toFixed(2)} m devant, hauteur G ${a.L[1].toFixed(2)} / D ${a.R[1].toFixed(2)} m ; poignets G ${(a.hL[2] - a.hips[2]).toFixed(2)} / D ${(a.hR[2] - a.hips[2]).toFixed(2)} m devant ; bassin ${a.hips[1].toFixed(2)} m`,
      )
  const ys = Array.from({ length: times.length }, (_, f) => bodyT[3 * f + 1])
  log(`animation « ${from} »${extract ? ` (${start} → ${end} s${once ? '' : ', bouclé'})` : ''} → « ${as} » : ${times.length} clés sur ${(times[times.length - 1] - t0).toFixed(2)} s, racine de ${Math.min(...ys).toFixed(2)} à ${Math.max(...ys).toFixed(2)} m, relevé de ${lift.toFixed(3)} m${inPlace ? `, déplacement de ${moved.toFixed(2)} m retiré (${inPlace.from} → ${inPlace.to} s)` : ''} ; cheville ${reach.side === 'L' ? 'G' : 'D'} la plus en avant à ${reach.t.toFixed(3)} s (${(reach.t / Math.max(1e-6, times[times.length - 1] - t0)).toFixed(3)} du clip), ${reach.d.toFixed(2)} m devant le bassin, à ${reach.y.toFixed(2)} m ; poignet ${punch.side === 'L' ? 'G' : 'D'} le plus en avant à ${punch.t.toFixed(3)} s (${(punch.t / Math.max(1e-6, times[times.length - 1] - t0)).toFixed(3)}), ${punch.d.toFixed(2)} m devant, à ${punch.y.toFixed(2)} m${mirror ? ' (avant miroir)' : ''}`)
  const clipLen = times[times.length - 1] - t0
  for (const g of segLog)
    log(`  puis « ${g.from} » à ${(g.at - t0).toFixed(2)} s (${((g.at - t0) / clipLen).toFixed(3)} du clip, ${g.len.toFixed(2)} s, cap du bassin ${g.yaw[0].toFixed(0)}° → ${g.yaw[1].toFixed(0)}°) : cheville ${g.reach.side === 'L' ? 'G' : 'D'} la plus en avant à ${(g.at - t0 + g.reach.t).toFixed(3)} s (${((g.at - t0 + g.reach.t) / clipLen).toFixed(3)} du clip), ${g.reach.d.toFixed(2)} m devant, à ${g.reach.y.toFixed(2)} m`)
  // Temps déformé (`warp: [s, frac]`) : l'instant s de l'extrait (secondes depuis son début) tombe à la fraction
  // frac du clip, avant et après étirés linéairement ; la durée ne change pas
  const total = times[times.length - 1] - t0
  const warped = (t) => {
    if (!warp) return t
    const [ws, wf] = warp
    return t <= ws ? (t / ws) * wf * total : wf * total + ((t - ws) / (total - ws)) * (1 - wf) * total
  }
  return {
    name: as,
    times: Float32Array.from(times, (t) => warped(t - t0)),
    tracks: [
      ...bones.map((_, i) => ({ bone: i, path: 'rotation', values: rot[i] })),
      { bone: bones.findIndex((b) => b.name === 'body'), path: 'translation', values: bodyT },
    ],
  }
}
