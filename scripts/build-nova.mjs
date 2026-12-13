/**
 * Construit public/models/nova.glb à partir de Nova_lea/base_basic_pbr.glb.
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité en 2048²), sans squelette, ~500 k triangles. Ce script :
 *   1. le simplifie (~50 k triangles, tête plus dense) en gardant sa texture ;
 *   2. le normalise (pieds à y = 0, centré, 1,9 de haut) ;
 *   3. réduit les textures ;
 *   4. lui ajoute un squelette (mêmes articulations que le rig procédural) et des poids ;
 *   5. écrit un glTF compressé (meshopt) avec 4 primitives : corps, gant G, gant D, bottes.
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé :
 * il jurerait avec l'éclairage du ring.
 *
 * Usage : npm run build:nova
 */
import {
  bbox,
  buildBones,
  componentArms,
  createIO,
  fmtBox,
  normalize,
  pbrMaterial,
  pbrTextures,
  positionIds,
  simplifyPbr,
  skinVertices,
  splitPrimitives,
  writeSkinned,
} from './models/common.mjs'

const SRC = 'Nova_lea/base_basic_pbr.glb'
const OUT = 'public/models/nova.glb'
const TARGET_HEIGHT = 1.9
const TARGET_TRIS = 52000
const HEAD_TRIS = 16000
/** Au-dessus de cette hauteur (source normalisée à 1,9) : tête, cou et locks. */
const HEAD_Y = 1.47

const log = (...a) => console.log('[nova]', ...a)

// ───────────────────────── 1. Lecture + simplification ─────────────────────────

const io = await createIO()
const src = await io.read(SRC)
const srcPrim = src.getRoot().listMeshes()[0].listPrimitives()[0]
// Tête (visage, visière, locks) plus dense que le corps
const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: HEAD_Y / TARGET_HEIGHT, headTris: HEAD_TRIS, totalTris: TARGET_TRIS, log })

// ───────────────────────── 2. Normalisation ─────────────────────────

normalize(pos, TARGET_HEIGHT)
log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
const { ids, count: idCount } = positionIds(pos)

// ───────────────────────── 3. Textures ─────────────────────────

const IMG = await pbrTextures(srcPrim.getMaterial(), log)

// ───────────────────────── 4. Squelette + poids ─────────────────────────

// Repères relevés sur les tranches : aisselle 1,20, manchette 1,0–1,05, gant 0,77–0,97,
// bas du short 0,73, haut des bottes 0,30, cou 1,47–1,53.
const Y = { hip: 0.82, waist: 1.02, neck: 1.49, shoulder: 1.38, elbow: 1.13, wrist: 1.0, armTop: 1.2, bootTop: 0.3, knee: 0.5 }
const GLOVE_BELOW = 0.975
const { bones, B, crotch } = buildBones(pos, Y, { armX: 0.165, shoulderIn: 0.04 })
for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)
log('entrejambe :', crotch.toFixed(3))
Y.crotch = crotch

// Sous l'aisselle, bras et corps ne se touchent pas (l'écart n'est que d'environ 1 cm près du short)
const armOf = componentArms(pos, idx, ids, idCount, { armTop: Y.armTop, inner: [0.155, 0.175, 0.13, 0.25], fade: [1.42, 1.5], log })

const { JOINTS, WEIGHTS, glove, armWeight } = skinVertices(pos, bones, B, Y, armOf, GLOVE_BELOW)

// ───────────────────────── 5. Primitives + export ─────────────────────────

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
  log,
})
