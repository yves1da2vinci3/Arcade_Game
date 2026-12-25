/**
 * Construit public/models/dodge/{blaze,tank,spark,vortex}.glb, les lanceurs de Dodgeball Royale, à partir
 * des dossiers Blaze/, TANK/, spark/ et Vortex/ (base_basic_pbr.glb de chacun).
 *
 * Les quatre sources ont le même format que Nova et Ken : le personnage seul (1,9 m, pose en A),
 * texturé en PBR (couleur, normales, métal / rugosité en 2048²), sans squelette, ~500 k triangles.
 * Pour chacun, ce script :
 *   1. le simplifie (~40 k triangles, tête plus dense : quatre joueurs à l'écran) en gardant sa texture ;
 *   2. le normalise (pieds à y = 0, centré, 1,9 de haut) ;
 *   3. réduit les textures ;
 *   4. lui ajoute un squelette (mêmes articulations que les boxeurs) et des poids ;
 *   5. écrit un glTF compressé (meshopt) avec 4 primitives : corps, main G, main D, chaussures.
 *
 * Sur les quatre, un vide sépare le bras du buste de l'aisselle jusqu'à la main (1 à 2 cm pour Blaze et
 * Tank, davantage pour Spark et Vortex) : les bras sont séparés par composantes, comme Nova.
 * Les fichiers base_basic_shaded.glb (éclairage figé dans une texture émissive) ne sont pas utilisés.
 *
 * Usage : npm run build:launchers [-- blaze tank …]
 */
import fs from 'node:fs'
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

const TARGET_HEIGHT = 1.9
const TARGET_TRIS = 40000
const HEAD_TRIS = 12000

/**
 * Repères relevés sur les tranches horizontales du modèle normalisé (intervalles occupés en x) :
 * - headY : au-dessus, tête / cheveux / casquette (simplifiés plus finement) ;
 * - Y : articulations (voir buildBones) ; armTop juste sous l'aisselle, là où le vide bras / buste commence ;
 * - armX : |x| au-delà duquel une tranche n'est plus que du bras (au-dessus et au-dessous de 1,1 m) ;
 * - inner : seuils bras / buste au-dessus de l'aisselle (voir componentArms), fade : haut de l'épaule ;
 * - handBelow : sous cette hauteur, la main suit le poignet (primitive « main »).
 */
const LAUNCHERS = {
  // Bandeau, t-shirt, short. Aisselle 1,26, poignet 0,94–0,96 (bras le plus fin), main 0,74–0,92,
  // bas du short 0,58, entrejambe 0,71, haut des chaussures 0,19.
  blaze: {
    src: 'Blaze/base_basic_pbr.glb',
    headY: 1.54,
    Y: { hip: 0.86, waist: 1.04, neck: 1.56, shoulder: 1.44, elbow: 1.17, wrist: 0.95, armTop: 1.23, bootTop: 0.2, knee: 0.48 },
    armX: [0.192, 0.26],
    inner: [0.18, 0.205, 0.15, 0.27],
    fade: [1.47, 1.54],
    handBelow: 0.93,
  },
  // Bob, t-shirt large, gros bras. Cou 1,62–1,66, aisselle 1,24, poignet 0,94–0,96, main 0,72–0,92,
  // bas du short 0,56, entrejambe 0,70.
  tank: {
    src: 'TANK/base_basic_pbr.glb',
    headY: 1.58,
    Y: { hip: 0.86, waist: 1.04, neck: 1.6, shoulder: 1.46, elbow: 1.18, wrist: 0.95, armTop: 1.22, bootTop: 0.2, knee: 0.48 },
    armX: [0.214, 0.26],
    inner: [0.205, 0.225, 0.17, 0.29],
    fade: [1.5, 1.57],
    handBelow: 0.94,
  },
  // Sweat à capuche ouvert, short. Cou 1,60–1,64, aisselle 1,24, bras en A marqué (0,25 à 1,16 → 0,40 à 0,9),
  // poignet 0,96–0,98, main 0,76–0,94, entrejambe 0,76.
  spark: {
    src: 'spark/base_basic_pbr.glb',
    headY: 1.56,
    Y: { hip: 0.88, waist: 1.05, neck: 1.59, shoulder: 1.44, elbow: 1.17, wrist: 0.97, armTop: 1.22, bootTop: 0.2, knee: 0.48 },
    armX: [0.2, 0.28],
    inner: [0.185, 0.21, 0.15, 0.27],
    fade: [1.47, 1.54],
    handBelow: 0.955,
  },
  // Casquette, queue de cheval, brassière, short court. Cheveux jusqu'à 1,54 de face (cou caché),
  // aisselle 1,24, poignet 0,96, main 0,78–0,94, entrejambe 0,83.
  vortex: {
    src: 'Vortex/base_basic_pbr.glb',
    headY: 1.5,
    Y: { hip: 0.9, waist: 1.06, neck: 1.53, shoulder: 1.41, elbow: 1.16, wrist: 0.96, armTop: 1.21, bootTop: 0.2, knee: 0.5 },
    armX: [0.163, 0.24],
    inner: [0.155, 0.17, 0.13, 0.24],
    fade: [1.44, 1.5],
    handBelow: 0.945,
  },
}

const io = await createIO()
fs.mkdirSync('public/models/dodge', { recursive: true })

const only = process.argv.slice(2)
for (const [name, c] of Object.entries(LAUNCHERS)) {
  if (only.length && !only.includes(name)) continue
  const log = (...a) => console.log(`[${name}]`, ...a)

  // 1. Lecture + simplification (tête plus dense que le corps)
  const src = await io.read(c.src)
  const srcPrim = src.getRoot().listMeshes()[0].listPrimitives()[0]
  const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: c.headY / TARGET_HEIGHT, headTris: HEAD_TRIS, totalTris: TARGET_TRIS, log })

  // 2. Normalisation
  normalize(pos, TARGET_HEIGHT)
  log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets')
  const { ids, count: idCount } = positionIds(pos)

  // 3. Textures
  const IMG = await pbrTextures(srcPrim.getMaterial(), log)

  // 4. Squelette + poids
  const Y = { ...c.Y }
  const [armHi, armLo] = c.armX
  const { bones, B, crotch } = buildBones(pos, Y, { armX: (y) => (y > 1.1 ? armHi : armLo), shoulderIn: 0.05 })
  for (const b of bones) log(`os ${b.name.padEnd(6)} (${b.p.map((v) => v.toFixed(3)).join(', ')})`)
  log('entrejambe :', crotch.toFixed(3))
  Y.crotch = crotch
  const armOf = componentArms(pos, idx, ids, idCount, { armTop: Y.armTop, inner: c.inner, fade: c.fade, log })
  const { JOINTS, WEIGHTS, glove, armWeight } = skinVertices(pos, bones, B, Y, armOf, c.handBelow)

  // 5. Primitives + export
  const groups = splitPrimitives({ P: pos, idx, ids, idCount, glove, armWeight, bootTop: Y.bootTop, cutBelow: 1.0, log })
  await writeSkinned(io, {
    name,
    out: `public/models/dodge/${name}.glb`,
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
