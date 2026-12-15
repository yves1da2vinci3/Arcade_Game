/**
 * Animations du jeu Chat & Souris : public/models/chase/{blaze,spark,vortex,mantis,zumbi}.glb.
 *
 * Source : le dossier Blaze_chasing/ (hors dépôt), Blaze rigué sur Mixamo :
 *   - Blaze_Idle.fbx : le personnage (sans texture) et son idle ;
 *   - Animations/*.fbx : animations Mixamo de course et de parkour, même squelette.
 *
 * Les clips sont cuits une fois sur Blaze (models/fbx.mjs puis buildRigged, glb temporaire), déplacement de la
 * racine retiré en X / Z (`inPlace` : la sim porte le déplacement), hauteur gardée. Ils sont ensuite transposés
 * sur le squelette de jeu de chaque perso jouable (`transferClips`, models/transfer.mjs, comme les K.O.
 * communs). Chaque fichier de sortie ne garde que les os et les animations : le jeu le charge en plus du
 * modèle texturé du perso (public/models/dodge/*.glb pour les lanceurs, public/models/*.glb pour les
 * boxeurs). Cf. CHASE_CLIPS (src/game/chase/clips.ts) pour les noms et durées lus par le jeu.
 *
 * Usage : npm run build:chase (`node scripts/build-chase.mjs --trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { prune } from '@gltf-transform/functions'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'
import { removeAnimations, transferClips } from './models/transfer.mjs'

const DIR = 'Blaze_chasing'
const OUT_DIR = 'public/models/chase'
const TMP = `${os.tmpdir()}/chase-blaze.glb`
/** Persos jouables : modèle texturé (squelette de jeu à 16 os) dont on reprend le squelette. */
const TARGETS = {
  blaze: 'public/models/dodge/blaze.glb',
  spark: 'public/models/dodge/spark.glb',
  vortex: 'public/models/dodge/vortex.glb',
  mantis: 'public/models/mantis.glb',
  zumbi: 'public/models/zumbi.glb',
}
const log = (...a) => console.log('[chase]', ...a)
const trace = process.argv.includes('--trace')

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

// Le FBX n'a pas de texture : celles de dodge/blaze.glb servent au maillage temporaire (jeté)
const textures = {}
for (const t of (await io.read(TARGETS.blaze)).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())

const ANIMS = [
  'Crouched To Sprinting',
  'Slow Run',
  'Running',
  'Sprint',
  'Look Behind Run',
  'Running Turn 180',
  'Running Jump (1)',
  'Vault Over Box',
  'Running Slide',
  'Wall Run',
  'Jump To Hang',
  'Rope Swinging',
  'Push',
  'Grab And Slam',
  'Jogging Stumble',
  'Quick Roll To Run',
  'Fall Flat',
  'Running Forward Flip',
  'Vampiric Bite',
]
const MODEL = `${DIR}/Blaze_Idle.fbx`
const doc = await fbxDocument({
  model: MODEL,
  animations: [{ file: MODEL, name: 'Idle' }, ...ANIMS.map((n) => ({ file: `${DIR}/Animations/${n}.fbx`, name: n }))],
  textures,
  material: 'blaze',
  log,
})

/** Boucle de course sur place : déplacement retiré à vitesse constante. */
const loop = (from, as, end) => ({ from, as, start: 0, end, once: true, inPlace: { from: 0, to: end, linear: true }, trace })
/** Geste joué une fois, déplacement retiré sur l'extrait. */
const once = (from, as, start, end) => ({ from, as, start, end, once: true, inPlace: { from: start, to: end }, trace })

/** Clips : nom de jeu → extrait (durées relues par src/game/chase/clips.ts). */
const CLIPS = [
  // ── Boucles ──
  { from: 'Idle', as: 'idle' },
  loop('Slow Run', 'jog', 0.73),
  loop('Running', 'run', 0.63),
  loop('Sprint', 'sprint', 0.53),
  loop('Look Behind Run', 'lookBack', 0.77),
  // Balancement au portique (bassin sous la barre, sur place)
  // Balancement au portique (mains à 2,36 m : la barre est à 2,3 m), sur place
  { from: 'Rope Swinging', as: 'swing', start: 0, end: 4.43, once: true, trace },
  // ── Gestes ──
  // Départ accroupi : la première image est tenue pendant le décompte, le clip est joué à « CHASE ! »
  once('Crouched To Sprinting', 'ready', 0, 0.5),
  // Demi-tour : accroupi, pivot, relance (0,67 s)
  once('Running Turn 180', 'turn180', 0, 0.67),
  // Saut en course (Running Jump (1)) : appel, envol (bassin à 1,24 m), réception en courant. « Running
  // Jump » finit perché sur un bloc : non repris
  once('Running Jump (1)', 'jump', 0, 0.9),
  // Franchissement : mains sur le bloc, pieds à 1 m entre 0,6 et 1,2 s, réception ; coupé avant l'accroupi final
  once('Vault Over Box', 'vault', 0.1, 2.3),
  // Glissade : bassin à 0,24 m vers 0,4 s, relevé en courant
  once('Running Slide', 'slide', 0, 1.53),
  // Course murale : il monte le long du mur (pieds jusqu'à 1,6 m), puis redescend
  once('Wall Run', 'wallRun', 0, 0.93),
  // Accroche au portique : saut, mains à la barre, pendu vers 1,2 s. « Swing To Land » finit hissé sur un
  // rebord à 2,4 m : non repris, la roulade sert de réception
  { from: 'Jump To Hang', as: 'hang', start: 0, end: 1.3, once: true, inPlace: { from: 0, to: 1.3 }, trace },
  // Fente de capture : les deux mains poussées devant (0,55 m vers 0,8 s de la source)
  once('Push', 'lunge', 0.3, 1.1),
  // Capture réussie : le clip démarre juste avant la saisie à deux mains (1,47 s de la source), pour que la pose
  // figée de la capture montre le contact ; puis projection au sol (bassin au plus bas vers 3,5 s)
  once('Grab And Slam', 'grab', 1.35, 3.6),
  once('Jogging Stumble', 'stumble', 0, 1.17),
  // Roulade plongée puis relance : esquive de la Souris, réception après la course murale ou le portique
  once('Quick Roll To Run', 'roll', 0, 1.4),
  // Souris attrapée : la course titubante du début est coupée, la chute (0,6 → 1 s de la source) arrive vite
  once('Fall Flat', 'caught', 0.35, 2.53),
  once('Running Forward Flip', 'flip', 0, 1.1),
  once('Vampiric Bite', 'taunt', 0, 3.03),
]

await buildRigged({
  name: 'blaze',
  src: doc,
  out: TMP,
  headFrac: 0.8,
  gloveBelow: 1.05,
  bootTop: 0.15,
  cutBelow: 1.1,
  texSize: { color: 64, normal: 64, metalRough: 64 },
  bakeClip: CLIPS,
})

// ───────────── Transposition sur chaque perso, animations seules ─────────────

const src = await io.read(TMP)
const names = CLIPS.map((c) => c.as)
fs.mkdirSync(OUT_DIR, { recursive: true })
for (const [who, file] of Object.entries(TARGETS)) {
  const out = await io.read(file)
  // Les animations du modèle (danse, K.O.) n'ont rien à faire ici
  removeAnimations(
    out,
    out.getRoot().listAnimations().map((a) => a.getName()),
  )
  const r = transferClips(src, names, out, { label: 'Blaze (chase)' })
  const root = out.getRoot()
  for (const n of root.listNodes()) n.setMesh(null)
  for (const m of root.listMeshes()) m.dispose()
  for (const m of root.listMaterials()) m.dispose()
  for (const t of root.listTextures()) t.dispose()
  await out.transform(prune({ keepLeaves: true }))
  const path = `${OUT_DIR}/${who}.glb`
  await io.write(path, out)
  log(`${path} : ${names.length} clips, hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}° ; ${(fs.statSync(path).size / 1024).toFixed(0)} Ko`)
}
fs.rmSync(TMP)
