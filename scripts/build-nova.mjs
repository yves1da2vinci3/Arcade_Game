/**
 * Construit public/models/nova.glb à partir de new_Nova/base_basic_pbr.glb.
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A, mains à ~0,40 m du centre), texturé en PBR
 * (couleur, normales, métal / rugosité en 2048²), ~500 k triangles, **sans squelette ni animation**.
 * Ce script :
 *   1. rend la tête symétrique : la coiffure ne partait que d'un côté ; au-dessus du cou, la moitié
 *      gauche (x > 0, mèches colorées) est recopiée en miroir sur la droite (mirrorHead, common.mjs) ;
 *   2. le simplifie (~52 k triangles, tête plus dense) en gardant sa texture ;
 *   3. le normalise (pieds à y = 0, centré, 1,9 de haut) ;
 *   4. réduit les textures ;
 *   5. lui ajoute un squelette (mêmes articulations que le rig procédural) et des poids ;
 *   6. reprend sa danse de victoire (twerk, `dance`) dans le nova.glb précédent : l'ancien fichier source
 *      (riggé, qui portait la capture) a été remplacé, et la danse est déjà reciblée sur les os du jeu ;
 *   7. écrit un glTF compressé (meshopt) avec 4 primitives : corps, gant G, gant D, bottes.
 *
 * La danse est donc relue dans la sortie précédente à chaque build ; l'original reste dans l'historique git
 * (public/models/nova.glb). Le fichier base_basic_shaded.glb (éclairage figé dans une texture) n'est pas utilisé.
 *
 * Usage : npm run build:nova
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import {
  bbox,
  buildBones,
  componentArms,
  createIO,
  fmtBox,
  mirrorHead,
  normalize,
  pbrMaterial,
  pbrTextures,
  positionIds,
  simplifyPbr,
  skinVertices,
  splitPrimitives,
  writeSkinned,
} from './models/common.mjs'

const SRC = 'new_Nova/base_basic_pbr.glb'
const OUT = 'public/models/nova.glb'
const TARGET_HEIGHT = 1.9
const TARGET_TRIS = 52000
const HEAD_TRIS = 16000
/** Au-dessus de cette hauteur (source à 1,9) : tête, cou et locks. */
const HEAD_Y = 1.46
/** La coiffure cesse d'être symétrique à partir de 1,42 (test de reflet à 4 mm près) : miroir au-dessus. */
const MIRROR_Y = 1.41

const log = (...a) => console.log('[nova]', ...a)

// ───────────────────────── 1. Danse de l'ancien modèle (avant de l'écraser) ─────────────────────────

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
/**
 * `hip` : hauteur des hanches du modèle lu (os legL au-dessus de body), pour mettre le bassin de la danse à
 * l'échelle des nouvelles jambes (0,94 sur l'ancien modèle riggé ; déjà la bonne valeur aux builds suivants).
 * @type {{ name: string, hip: number, times: Float32Array, tracks: { bone: string, path: string, values: Float32Array }[] } | null}
 */
let dance = null
if (fs.existsSync(OUT)) {
  const prev = await io.read(OUT)
  const anim = prev.getRoot().listAnimations().find((a) => a.getName() === 'dance')
  if (anim) {
    const read = (acc) => {
      const size = acc.getElementSize()
      const out = new Float32Array(acc.getCount() * size)
      for (let i = 0; i < acc.getCount(); i++) out.set(acc.getElement(i, new Array(size)), i * size)
      return out
    }
    dance = {
      name: 'dance',
      hip: prev.getRoot().listNodes().find((n) => n.getName() === 'legL').getTranslation()[1],
      times: read(anim.listChannels()[0].getSampler().getInput()),
      tracks: anim.listChannels().map((c) => ({ bone: c.getTargetNode().getName(), path: c.getTargetPath(), values: read(c.getSampler().getOutput()) })),
    }
    log(`danse reprise de ${OUT} : ${dance.tracks.length} pistes, ${dance.times.length} clés sur ${dance.times[dance.times.length - 1].toFixed(2)} s`)
  }
}
if (!dance) log(`pas de danse dans ${OUT} : Nova jouera la danse procédurale`)

// ───────────────────────── 2. Lecture, symétrie, simplification ─────────────────────────

const src = await io.read(SRC)
const srcPrim = src.getRoot().listMeshes()[0].listPrimitives()[0]
mirrorHead(srcPrim, { fromY: MIRROR_Y, keep: 1, log })
// Tête (visage, locks) plus dense que le corps
const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: HEAD_Y / TARGET_HEIGHT, headTris: HEAD_TRIS, totalTris: TARGET_TRIS, log })

// ───────────────────────── 3. Normalisation ─────────────────────────

normalize(pos, TARGET_HEIGHT)
log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
const { ids, count: idCount } = positionIds(pos)

// ───────────────────────── 4. Textures ─────────────────────────

const IMG = await pbrTextures(srcPrim.getMaterial(), log)

// ───────────────────────── 5. Squelette + poids ─────────────────────────

// Repères relevés sur les tranches : bras séparés du buste sous 1,21 (aisselle), bras le plus fin vers
// 0,95 (poignet, mitaines jusqu'à ~0,84, doigts jusqu'à 0,76), taille la plus fine 1,14–1,18,
// cou 1,46–1,51, jambes séparées sous 0,75 (entrejambe), chaussures sous ~0,15, genou vers 0,5.
const Y = { hip: 0.84, waist: 1.04, neck: 1.48, shoulder: 1.38, elbow: 1.13, wrist: 0.95, armTop: 1.19, bootTop: 0.15, knee: 0.5 }
const GLOVE_BELOW = 0.95
// Sous l'aisselle, le bras commence à |x| ≈ 0,17 (1,2 m) puis s'écarte du buste (0,22 à 1,06 m)
const { bones, B, crotch } = buildBones(pos, Y, { armX: (y) => (y > 1.1 ? 0.17 : 0.23), shoulderIn: 0.04 })
// Colonne et cou : la moyenne des sommets penche vers l'avant (détails denses du haut et de la ceinture,
// locks dans le dos). Pivot au milieu de la tranche, comme les hanches (sinon le buste glisse en se penchant).
const midZ = (y, half) => {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < pos.length; i += 3)
    if (Math.abs(pos[i + 1] - y) < 0.01 && Math.abs(pos[i]) < half) (lo = Math.min(lo, pos[i + 2])), (hi = Math.max(hi, pos[i + 2]))
  return (lo + hi) / 2
}
bones[B.torso].p[2] = midZ(Y.waist, 0.12)
bones[B.chest].p[2] = midZ(bones[B.chest].p[1], 0.12)
bones[B.head].p[2] = midZ(Y.neck, 0.05)
for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)
log('entrejambe :', crotch.toFixed(3))
Y.crotch = crotch

// Au-dessus de l'aisselle : buste jusqu'à |x| ≈ 0,16, épaule au-delà
const armOf = componentArms(pos, idx, ids, idCount, { armTop: Y.armTop, inner: [0.15, 0.18, 0.13, 0.22], fade: [1.4, 1.47], log })

const { JOINTS, WEIGHTS, glove, armWeight } = skinVertices(pos, bones, B, Y, armOf, GLOVE_BELOW)

// ───────────────────────── 6. Danse : os par nom, hauteur du bassin à l'échelle des nouvelles jambes ─────────────────────────

const animations = []
if (dance) {
  const ratio = Y.hip / dance.hip
  log(`danse : bassin mis à l'échelle × ${ratio.toFixed(3)} (hanches ${dance.hip.toFixed(3)} → ${Y.hip})`)
  const tracks = []
  for (const tr of dance.tracks) {
    const bone = bones.findIndex((b) => b.name === tr.bone)
    if (bone < 0) throw new Error(`os de la danse absent du squelette : ${tr.bone}`)
    const values = tr.path === 'translation' ? tr.values.map((v) => v * ratio) : tr.values
    tracks.push({ bone, path: tr.path, values })
  }
  animations.push({ name: dance.name, times: dance.times, tracks })
}

// ───────────────────────── 7. Primitives + export ─────────────────────────

const groups = splitPrimitives({ P: pos, idx, ids, idCount, glove, armWeight, bootTop: Y.bootTop, cutBelow: 1.0, log })

await writeSkinned(io, {
  name: 'nova',
  out: OUT,
  attributes: {
    POSITION: { type: 'VEC3', array: pos },
    NORMAL: { type: 'VEC3', array: nor },
    TEXCOORD_0: { type: 'VEC2', array: uv },
    JOINTS_0: { type: 'VEC4', array: JOINTS },
    WEIGHTS_0: { type: 'VEC4', array: WEIGHTS },
  },
  groups,
  bones,
  material: pbrMaterial('nova', IMG),
  animations,
  log,
})
