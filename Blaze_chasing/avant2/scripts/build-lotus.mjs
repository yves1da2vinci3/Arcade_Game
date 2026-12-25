/**
 * Construit public/models/lotus.glb à partir du rig Mixamo de Lotus (dossier Lotus/, hors dépôt).
 *
 * Sources :
 *   - Lotus/Lotus_fighting_Idle.fbx : le lotus.glb précédent riggé sur Mixamo (4 maillages : corps, gants,
 *     bottes, chacun avec son squelette partiel ; 65 os `mixamorig*`) et son animation « Fighting Idle » ;
 *   - Lotus/animations/*.fbx : animations Mixamo sans peau, même squelette. « Punch_-_backfist_right » est
 *     sur un autre squelette (mannequin Unreal) : non repris ;
 *   - Lotus/textures/ : couleur, normales et métal / rugosité du modèle d'origine (le passage par Mixamo les
 *     a perdues). Extraites une fois du lotus.glb précédent si le dossier n'existe pas ; les UV du FBX
 *     tombent dessus sans retournement.
 *
 * Même chaîne que Nova (build-nova.mjs) : FBX → Document (models/fbx.mjs, maillages fusionnés sur un
 * squelette unique), puis pipeline des persos riggés (models/rigged.mjs). Animations reciblées :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : garde au repos, pas en arrière, pas chassés, garde haute tenue,
 *     geste d'entrée (bisou soufflé). Pas d'animation de coup encaissé ni de K.O. : rig procédural ;
 *   - danse de victoire (`dance`).
 *
 * Usage : node scripts/build-lotus.mjs --ancien (`--trace` : course des chevilles et poignets de chaque coup, image par image)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'

// Remplacé le 24 décembre 2026 par build-lotus-cascadeur.mjs : relancer ce script remettrait une ancienne Lotus.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-lotus-cascadeur.mjs (npm run build:lotus). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const DIR = 'Lotus'
const OUT = 'public/models/lotus.glb'
const TEX = `${DIR}/textures`
const log = (...a) => console.log('[lotus]', ...a)

// ───────────── Textures d'origine (une fois) ─────────────

if (!fs.existsSync(`${TEX}/color.jpg`)) {
  await MeshoptDecoder.ready
  const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const prev = await io.read(OUT)
  fs.mkdirSync(TEX, { recursive: true })
  for (const t of prev.getRoot().listTextures()) fs.writeFileSync(`${TEX}/${t.getName().replace(/^lotus_/, '')}.jpg`, t.getImage())
  log(`textures extraites de ${OUT} vers ${TEX}/`)
}

// ───────────── FBX → Document ─────────────

const anim = (file) => `${DIR}/animations/${file}.fbx`
const MODEL = `${DIR}/Lotus_fighting_Idle.fbx`
const ANIMS = [
  'Quad Punch',
  'Inside Crescent Kick',
  'Jab Cross',
  'Leg Sweep',
  'Illegal Elbow Punch',
  'Body Jab Cross',
  'Push',
  'double_Kicking',
  'Combo Punch',
  'Step Backward',
  'Jog Strafe Left',
  'Jog Strafe Right',
  'Standing Block Idle',
  'Blow A Kiss',
  'Victory Idle',
  'Knocked Out',
  'Knocked Out (1)',
  'Standing Death Left 02',
  'Getting Up',
]
const doc = await fbxDocument({
  model: MODEL,
  animations: [{ file: MODEL, name: 'Fighting Idle' }, ...ANIMS.map((n) => ({ file: anim(n), name: n }))],
  textures: {
    color: fs.readFileSync(`${TEX}/color.jpg`),
    normal: fs.readFileSync(`${TEX}/normal.jpg`),
    metalRough: fs.readFileSync(`${TEX}/metalRough.jpg`),
  },
  material: 'lotus',
  log,
})

const trace = process.argv.includes('--trace')

await buildRigged({
  name: 'lotus',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête, chignon et cou. */
  headFrac: 0.79,
  /** Gant (main et bandes de poignet, poignets à 1,04) ; chaussons sous le haut des chevilles. */
  gloveBelow: 1.08,
  bootTop: 0.16,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  texSize: { color: 1024 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build) ──
    // Quad Punch : premier poing seul (gauche, en avant à 0,50 s)
    { from: 'Quad Punch', as: 'lotusPunch', start: 0.3, end: 0.7, once: true, trace },
    // Croissant intérieur : la jambe droite balaie devant vers 1,33 s, à hauteur de tête
    { from: 'Inside Crescent Kick', as: 'lotusCrescent', start: 0.95, end: 1.85, once: true, inPlace: { from: 0.95, to: 1.85 }, trace },
    // Blocage central : bras fermés devant le buste (0,3 → 0,7 s), puis les mains repartent devant (~1,2 s)
    // Posture du Lotus : garde fermée tenue (fenêtre de contre), puis riposte jab + direct (direct droit vers
    // 0,67 s). Le début de la garde (0,3 s de l'extrait) est étiré jusqu'à 55 % du clip : direct à 0,72
    { from: 'Jab Cross', as: 'lotusBlock', start: 0, end: 1.3, once: true, warp: [0.3, 0.55], trace },
    // Balayage : accroupie, la jambe droite fauche au ras du sol vers 1,0 s
    { from: 'Leg Sweep', as: 'lotusSweep', start: 0.35, end: 1.75, once: true, inPlace: { from: 0.35, to: 1.75 }, trace },
    // Coude : les poignets restent près du visage, le coude part vers 0,75 s
    { from: 'Illegal Elbow Punch', as: 'lotusElbow', start: 0.3, end: 1.3, once: true, inPlace: { from: 0.3, to: 1.3 }, trace },
    // Body Jab Cross : partie au corps (direct droit vers 0,67 s)
    { from: 'Body Jab Cross', as: 'lotusBody', start: 0.45, end: 1.15, once: true, inPlace: { from: 0.45, to: 1.15 }, trace },
    // Poussée à deux mains, après un pas en avant (1,3 m retirés) : mains au plus loin vers 1,17 s
    { from: 'Push', as: 'lotusPush', start: 0.4, end: 1.6, once: true, inPlace: { from: 0.4, to: 1.6 }, trace },
    // Double coup de pied sauté : gauche vers 0,95 s, droit (le coup compté) vers 1,27 s
    { from: 'double_Kicking', as: 'lotusDouble', start: 0.45, end: 1.85, once: true, inPlace: { from: 0.45, to: 1.85 }, trace },
    // Rafale (spéciale) : 8 poings, de 0,37 à 2,40 s
    { from: 'Combo Punch', as: 'lotusCombo', start: 0.15, end: 2.6, once: true, inPlace: { from: 0.15, to: 2.6 }, trace },
    // ── États ──
    { from: 'Fighting Idle', as: 'idle', start: 0, end: 2.5 },
    { from: 'Step Backward', as: 'back', start: 0, end: 0.9, once: true, inPlace: { from: 0, to: 0.9, linear: true } },
    { from: 'Jog Strafe Left', as: 'left', start: 0, end: 0.7, once: true, inPlace: { from: 0, to: 0.7, linear: true } },
    { from: 'Jog Strafe Right', as: 'right', start: 0, end: 0.73, once: true, inPlace: { from: 0, to: 0.73, linear: true } },
    { from: 'Standing Block Idle', as: 'guard', start: 0, end: 2.77 },
    { from: 'Blow A Kiss', as: 'entrance', start: 0, end: 4.57, once: true, inPlace: { from: 0, to: 4.57 } },
    { from: 'Victory Idle', as: 'dance', start: 0, end: 1.8 },
    // ── K.O. de tous les persos (partagés par scripts/build-knockouts.mjs) : titubation, chute, au sol ;
    // 40 % du recul gardé, pour ne pas traverser les cordes ──
    { from: 'Knocked Out', as: 'koA', start: 0.95, end: 3.2, once: true, inPlace: { from: 0.95, to: 3.2, keep: 0.4 } },
    { from: 'Knocked Out (1)', as: 'koB', start: 1.2, end: 3.6, once: true, inPlace: { from: 1.2, to: 3.6, keep: 0.4 } },
    { from: 'Standing Death Left 02', as: 'koC', start: 0.05, end: 1.8, once: true, inPlace: { from: 0.05, to: 1.8, keep: 0.4 } },
    // Chute du balayage : la seule bascule de Standing Death
    { from: 'Standing Death Left 02', as: 'fall', start: 0.6, end: 1.3, once: true, inPlace: { from: 0.6, to: 1.3, keep: 0.4 } },
    // Relevé (après un K.O. ou un balayage) : debout vers 1,75 s
    { from: 'Getting Up', as: 'getUp', start: 0, end: 2.0, once: true, inPlace: { from: 0, to: 2.0 } },
  ],
})
