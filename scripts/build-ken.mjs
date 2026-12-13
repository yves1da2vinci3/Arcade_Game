/**
 * Construit public/models/ken.glb à partir de new_ken/base_basic_pbr.glb (Ken Nakamura, pose neutre).
 *
 * Même cas que Nova et Kobra : le personnage seul (1,9 m), texturé en PBR (couleur, normales,
 * métal / rugosité en 2048²), sans squelette, ~500 k triangles. Ce script :
 *   1. le simplifie (~52 k triangles, tête plus dense) en gardant sa texture ;
 *   2. le normalise (pieds à y = 0, centré, 1,9 de haut) ;
 *   3. réduit les textures ;
 *   4. lui ajoute un squelette (mêmes articulations que le rig procédural) et des poids ;
 *   5. écrit un glTF compressé (meshopt) avec 4 primitives : corps, main G, main D, bottes.
 *
 * Particularités : Ken a les bras le long du corps, les manches de la veste collées au buste
 * (aucun vide sous l'aisselle), et les mains nues. Les bras sont donc séparés du corps par un seuil
 * en x qui suit le bord du buste, et non par composantes comme pour Nova et Kobra. Les primitives
 * « gants » sont ses mains.
 *
 * new_ken/base_basic_shaded.glb et kai_nakamura/ (même perso, posé en garde) ne sont pas utilisés.
 *
 * Usage : npm run build:ken
 */
import {
  bbox,
  buildBones,
  createIO,
  fmtBox,
  normalize,
  pbrMaterial,
  pbrTextures,
  positionIds,
  simplifyPbr,
  skinVertices,
  smooth,
  splitPrimitives,
  writeSkinned,
} from './models/common.mjs'

const SRC = 'new_ken/base_basic_pbr.glb'
const OUT = 'public/models/ken.glb'
const TARGET_HEIGHT = 1.9
const TARGET_TRIS = 52000
const HEAD_TRIS = 16000
/** Au-dessus de cette hauteur (source normalisée à 1,9) : tête, cheveux et col. */
const HEAD_Y = 1.52

const log = (...a) => console.log('[ken]', ...a)

// ───────────────────────── 1. Lecture + simplification ─────────────────────────

const io = await createIO()
const src = await io.read(SRC)
const srcPrim = src.getRoot().listMeshes()[0].listPrimitives()[0]
// Tête (visage, cheveux) plus dense que le corps
const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: HEAD_Y / TARGET_HEIGHT, headTris: HEAD_TRIS, totalTris: TARGET_TRIS, log })

// ───────────────────────── 2. Normalisation ─────────────────────────

normalize(pos, TARGET_HEIGHT)
log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
const { ids, count: idCount } = positionIds(pos)

// ───────────────────────── 3. Textures ─────────────────────────

const IMG = await pbrTextures(srcPrim.getMaterial(), log)

// ───────────────────────── 4. Squelette + poids ─────────────────────────

// Repères relevés sur les tranches : haut de l'épaule 1,52, bas de la manche 1,06, montre 0,94,
// mains 0,74–0,93, ceinture 1,0, jambes séparées sous 0,73, haut des bottes 0,27.
const Y = { hip: 0.86, waist: 1.04, neck: 1.55, shoulder: 1.45, elbow: 1.2, wrist: 0.94, armTop: 1.36, bootTop: 0.27, knee: 0.5 }
const HAND_BELOW = 0.93
/** Bord du buste : sous la veste (y < 1,06) un vide sépare l'avant-bras de la hanche vers |x| = 0,245. */
const ARM_GAP = 0.245
const SLEEVE_END = 1.06
const HAND_END = 0.72
const { bones, B, crotch } = buildBones(pos, Y, { armX: () => ARM_GAP, shoulderIn: 0.05 })
for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)
log('entrejambe :', crotch.toFixed(3))
Y.crotch = crotch

/**
 * Poids « bras » d'un sommet. Avant-bras et main : tout ce qui dépasse le bord du buste (séparation nette).
 * Manche : collée à la veste, donc fondu progressif entre buste et bras, de plus en plus large vers l'épaule.
 */
const armOf = (i) => {
  const x = Math.abs(pos[3 * i])
  const y = pos[3 * i + 1]
  if (y < HAND_END) return 0
  if (y < SLEEVE_END) return x > ARM_GAP ? 1 : 0
  const t = smooth(SLEEVE_END, SLEEVE_END + 0.1, y)
  const u = smooth(Y.armTop, Y.armTop + 0.1, y)
  const lo = ARM_GAP - 0.03 * t - 0.045 * u
  const hi = ARM_GAP + 0.001 + 0.016 * t + 0.03 * u
  return smooth(lo, hi, x) * (1 - smooth(Y.shoulder + 0.01, Y.shoulder + 0.1, y))
}
{
  // Contrôle : peu de sommets doivent se trouver sur la frontière bras / corps sous la manche
  let edge = 0
  let arm = 0
  for (let i = 0; i < pos.length / 3; i++) {
    const x = Math.abs(pos[3 * i])
    const y = pos[3 * i + 1]
    if (y < HAND_END || y > SLEEVE_END) continue
    if (x > ARM_GAP) arm++
    if (Math.abs(x - ARM_GAP) < 0.006) edge++
  }
  log(`avant-bras et mains : ${arm} sommets, dont ${edge} à moins de 6 mm de la frontière`)
}

const { JOINTS, WEIGHTS, glove, armWeight } = skinVertices(pos, bones, B, Y, armOf, HAND_BELOW)

// ───────────────────────── 5. Primitives + export ─────────────────────────

const groups = splitPrimitives({ P: pos, idx, ids, idCount, glove, armWeight, bootTop: Y.bootTop, cutBelow: SLEEVE_END, log })

await writeSkinned(io, {
  name: 'ken',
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
  material: pbrMaterial('ken', IMG),
  log,
})
