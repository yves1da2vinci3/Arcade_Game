/**
 * Construit public/models/kobra.glb à partir de Chole/base_basic_pbr.glb (design de Kobra par Chloé).
 *
 * Même cas que Nova : le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité en 2048²), sans squelette, ~500 k triangles. Ce script :
 *   1. le simplifie (~50 k triangles, tête plus dense) en gardant sa texture ;
 *   2. le normalise (pieds à y = 0, centré, 1,9 de haut) ;
 *   3. réduit les textures ;
 *   4. lui ajoute un squelette (mêmes articulations que le rig procédural) et des poids ;
 *   5. écrit un glTF compressé (meshopt) avec 4 primitives : corps, gant G, gant D, bottes.
 *
 * Les autres fichiers du dossier (base_basic_shaded.glb, base.obj, textures en PNG) ne sont pas
 * utilisés : le GLB PBR contient déjà maillage et textures.
 *
 * Usage : npm run build:kobra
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

const SRC = 'Chole/base_basic_pbr.glb'
const OUT = 'public/models/kobra.glb'
const TARGET_HEIGHT = 1.9
const TARGET_TRIS = 52000
const HEAD_TRIS = 16000
/** Au-dessus de cette hauteur (source normalisée à 1,9) : tête, capuche et cou. */
const HEAD_Y = 1.5

const log = (...a) => console.log('[kobra]', ...a)

// ───────────────────────── 1. Lecture + simplification ─────────────────────────

const io = await createIO()
const src = await io.read(SRC)
const srcPrim = src.getRoot().listMeshes()[0].listPrimitives()[0]
// Tête (visage, capuche) plus dense que le corps
const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: HEAD_Y / TARGET_HEIGHT, headTris: HEAD_TRIS, totalTris: TARGET_TRIS, log })

// ───────────────────────── 2. Normalisation ─────────────────────────

normalize(pos, TARGET_HEIGHT)
log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
const { ids, count: idCount } = positionIds(pos)

// ───────────────────────── 3. Textures ─────────────────────────

const IMG = await pbrTextures(srcPrim.getMaterial(), log)

// ───────────────────────── 4. Squelette + poids ─────────────────────────

// Repères relevés sur les tranches : aisselle 1,29, manchette 1,0–1,08, gant 0,81–0,99,
// jambes séparées sous 0,84, capuche 1,56–1,89, cou 1,53.
const Y = { hip: 0.9, waist: 1.05, neck: 1.53, shoulder: 1.42, elbow: 1.2, wrist: 1.03, armTop: 1.28, bootTop: 0.28, knee: 0.52 }
const GLOVE_BELOW = 1.0
// Le torse s'élargit vers la taille (|x| 0,21 à y 1,03) : seuil des bras relevé plus bas
const armX = (y) => (y > 1.25 ? 0.165 : y > 1.1 ? 0.2 : 0.24)
const { bones, B, crotch } = buildBones(pos, Y, { armX, shoulderIn: 0.04 })
for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)
log('entrejambe :', crotch.toFixed(3))
Y.crotch = crotch

// Sous l'aisselle, bras et corps ne se touchent pas (au moins 2 cm d'écart, gants compris)
const armOf = componentArms(pos, idx, ids, idCount, { armTop: Y.armTop, inner: [0.155, 0.175, 0.13, 0.25], fade: [1.44, 1.52], log })

const { JOINTS, WEIGHTS, glove, armWeight } = skinVertices(pos, bones, B, Y, armOf, GLOVE_BELOW)

// ───────────────────────── 5. Primitives + export ─────────────────────────

const groups = splitPrimitives({ P: pos, idx, ids, idCount, glove, armWeight, bootTop: Y.bootTop, cutBelow: 1.0, log })

await writeSkinned(io, {
  name: 'kobra',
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
  material: pbrMaterial('kobra', IMG),
  log,
})
