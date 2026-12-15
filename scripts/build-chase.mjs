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
import { keyedClip } from './models/keyed.mjs'
import { readAnimation, removeAnimations, transferClips, writeAnimation } from './models/transfer.mjs'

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
  'Jogging Stumble',
  'Quick Roll To Run',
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
  once('Jogging Stumble', 'stumble', 0, 1.17),
  // Roulade plongée puis relance : esquive de la Souris, réception après la course murale ou le portique
  once('Quick Roll To Run', 'roll', 0, 1.4),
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

// ───────────── Clips faits main (models/keyed.mjs) ─────────────
// Repère : x à la gauche du perso, y en haut, z devant ; cibles `world` au sol sous le perso.

// Saut : la simulation porte la hauteur (vraie parabole), le clip ne garde que les flexions
{
  const jump = readAnimation(src, 'jump')
  const hip = readAnimation(src, 'idle').tracks.get('body.translation')[1]
  const bodyT = Float32Array.from(jump.tracks.get('body.translation'), (v, i) => (i % 3 === 1 ? Math.min(v, hip) : v))
  const rot = [...jump.tracks].filter(([k]) => k.endsWith('.rotation')).map(([k, v]) => [k.replace('.rotation', ''), Float32Array.from(v)])
  const times = Float32Array.from(jump.times)
  removeAnimations(src, ['jump'])
  writeAnimation(src, 'jump', times, rot, bodyT)
}

const base = { clip: 'idle', t: 0 }
const L = [0.3, 0.2, 1] // genou gauche vers l'avant
const R = [-0.3, 0.2, 1]
const foot = (x, y, z) => ({ to: 'world', at: [x, y, z], pole: x >= 0 ? L : R })
const hand = (x, y, z, pole) => ({ to: 'world', at: [x, y, z], ...(pole ? { pole } : {}) })
const feet = { footL: foot(0.17, 0.12, 0.22), footR: foot(-0.17, 0.12, -0.24) }
/** Les deux mains, symétriques : écart, hauteur, avancée. */
const hands = (x, y, z, pole = [1, -0.6, -0.3]) => ({ handL: hand(x, y, z, pole), handR: hand(-x, y, z, [-pole[0], pole[1], pole[2]]) })

/**
 * Saisie (Chat) et prise (Souris), calées l'une sur l'autre : le Chat est 0,42 m derrière la Souris, même cap
 * (CHASE.grabGap). 0,12 s : mains aux épaules (l'image se fige là) ; 0,35 s : il la ceinture ; 0,65 → 1 s : il la
 * soulève, elle bat des jambes ; 1,2 s : il la repose ; fin : poing levé, elle à genoux.
 */
keyedClip(src, {
  as: 'grab',
  base,
  log,
  keys: [
    { t: 0, body: [0, -0.12, -0.1], pose: { torso: [24, 0, 0], chest: [10, 0, 0], head: [-20, 0, 0] }, reach: { ...hands(0.42, 1.5, 0.42), footL: foot(0.15, 0.2, 0.4), footR: foot(-0.16, 0.22, -0.5) } },
    { t: 0.12, body: [0, -0.06, 0.02], pose: { torso: [12, 0, 0], chest: [6, 0, 0], head: [-10, 0, 0] }, reach: { ...hands(0.21, 1.44, 0.42), ...feet } },
    { t: 0.35, body: [0, -0.2, 0.06], pose: { torso: [16, 0, 0], chest: [8, 0, 0], head: [-8, 18, 0] }, reach: { handL: hand(-0.06, 1.08, 0.62, [1, -0.3, 0]), handR: hand(0.06, 1.16, 0.62, [-1, -0.3, 0]), ...feet } },
    { t: 0.65, body: [0, 0, 0], pose: { torso: [-14, 0, 0], chest: [-8, 0, 0], head: [4, 22, 0] }, reach: { handL: hand(-0.06, 1.36, 0.54, [1, -0.3, 0]), handR: hand(0.06, 1.44, 0.54, [-1, -0.3, 0]), ...feet } },
    { t: 1.0, body: [0.03, -0.03, 0], pose: { torso: [-12, 0, 5], chest: [-8, 0, 0], head: [4, 14, 0] }, reach: { handL: hand(-0.06, 1.34, 0.54, [1, -0.3, 0]), handR: hand(0.06, 1.42, 0.54, [-1, -0.3, 0]), ...feet } },
    { t: 1.22, body: [0, -0.16, 0.04], pose: { torso: [18, 0, 0], chest: [6, 0, 0] }, reach: { ...hands(0.16, 1.02, 0.6), ...feet } },
    { t: 1.45, body: [0, -0.04, -0.04], pose: { torso: [4, 0, 0] }, reach: { ...hands(0.34, 1.05, 0.3), ...feet } },
    { t: 1.7, body: [0, 0.02, -0.05], pose: { torso: [-6, 12, 0], chest: [-8, 10, 0], head: [-14, 0, 0] }, reach: { handR: hand(-0.3, 2.08, 0.08, [-1, 0, 0.2]), handL: { to: 'torso', at: [0.24, -0.05, 0.08], pole: [1, 0, -0.6] }, ...feet } },
    { t: 1.88, body: [0, -0.03, -0.05], pose: { torso: [-4, 12, 0], chest: [-6, 10, 0], head: [-10, 0, 0] }, reach: { handR: hand(-0.3, 1.9, 0.14, [-1, 0, 0.2]), handL: { to: 'torso', at: [0.24, -0.05, 0.08], pole: [1, 0, -0.6] }, ...feet } },
    { t: 2.1, body: [0, 0.02, -0.05], pose: { torso: [-6, 12, 0], chest: [-8, 10, 0], head: [-14, 0, 0] }, reach: { handR: hand(-0.3, 2.1, 0.08, [-1, 0, 0.2]), handL: { to: 'torso', at: [0.24, -0.05, 0.08], pole: [1, 0, -0.6] }, ...feet } },
  ],
})
const KICK_A = { footL: foot(0.18, 0.72, 0.5), footR: foot(-0.14, 0.34, -0.12) }
const KICK_B = { footL: foot(0.14, 0.34, -0.12), footR: foot(-0.18, 0.72, 0.5) }
/** Mains de la Souris sur les bras qui la ceinturent. */
const HOLD = { handL: { to: 'torso', at: [0.16, 0.1, 0.24], pole: [1, -0.5, 0] }, handR: { to: 'torso', at: [-0.16, 0.1, 0.24], pole: [-1, -0.5, 0] } }
const KNEEL = { footL: { to: 'world', at: [0.16, 0.1, -0.36], pole: [0.2, -0.4, 1] }, footR: { to: 'world', at: [-0.16, 0.1, -0.36], pole: [-0.2, -0.4, 1] } }
keyedClip(src, {
  as: 'caught',
  base,
  log,
  keys: [
    { t: 0, body: [0, -0.06, 0.04], pose: { torso: [14, 0, 0] }, reach: { ...hands(0.34, 1.15, 0.2), footL: foot(0.12, 0.2, 0.4), footR: foot(-0.12, 0.3, -0.42) } },
    { t: 0.12, body: [0, -0.02, 0.06], pose: { torso: [-16, 0, 0], chest: [-14, 0, 0], head: [-24, 0, 0] }, reach: { ...hands(0.66, 1.72, 0.16, [0.3, -1, -0.4]), footL: foot(0.14, 0.12, 0.3), footR: foot(-0.14, 0.2, -0.3) } },
    { t: 0.35, body: [0, -0.16, 0.02], pose: { torso: [10, 0, 0], chest: [4, 0, 0], head: [-6, -20, 0] }, reach: { ...HOLD, footL: foot(0.16, 0.12, 0.2), footR: foot(-0.16, 0.12, -0.1) } },
    { t: 0.62, body: [0, 0.28, -0.04], pose: { torso: [-18, 0, 0], chest: [-6, 0, 0], head: [-10, 20, 0] }, reach: { ...HOLD, ...KICK_A } },
    { t: 0.76, body: [0, 0.3, -0.04], pose: { torso: [-16, 8, 0], chest: [-6, 0, 0], head: [-8, -20, 0] }, reach: { ...HOLD, ...KICK_B } },
    { t: 0.9, body: [0, 0.3, -0.04], pose: { torso: [-16, -8, 0], chest: [-6, 0, 0], head: [-8, 20, 0] }, reach: { ...HOLD, ...KICK_A } },
    { t: 1.04, body: [0, 0.26, -0.03], pose: { torso: [-14, 0, 0], chest: [-4, 0, 0], head: [-4, -10, 0] }, reach: { ...HOLD, ...KICK_B } },
    { t: 1.24, body: [0, -0.1, 0.05], pose: { torso: [14, 0, 0], chest: [6, 0, 0], head: [14, 0, 0] }, reach: { ...hands(0.3, 0.95, 0.3), footL: foot(0.16, 0.12, 0.12), footR: foot(-0.16, 0.12, -0.06) } },
    { t: 1.55, body: [0, -0.5, 0.12], pose: { torso: [22, 0, 0], chest: [12, 0, 0], head: [24, 0, 0] }, reach: { ...hands(0.2, 0.52, 0.42), ...KNEEL } },
    { t: 1.8, body: [0, -0.53, 0.12], pose: { torso: [28, 0, 0], chest: [14, 0, 0], head: [28, 0, 0] }, reach: { ...hands(0.2, 0.46, 0.46), ...KNEEL } },
    { t: 2.1, body: [0, -0.5, 0.12], pose: { torso: [22, 0, 0], chest: [10, 0, 0], head: [22, 8, 0] }, reach: { ...hands(0.2, 0.52, 0.42), ...KNEEL } },
  ],
})

/** Image miroir d'une suite de clés : gauche ↔ droite. */
const flip = (keys) => {
  const bone = (n) => n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L'))
  return keys.map((k) => ({
    ...k,
    ...(k.body && { body: [-k.body[0], k.body[1], k.body[2]] }),
    ...(k.pose && { pose: Object.fromEntries(Object.entries(k.pose).map(([n, [x, y, z]]) => [bone(n), [x, -y, -z]])) }),
    ...(k.reach && {
      reach: Object.fromEntries(
        Object.entries(k.reach).map(([n, t]) => [bone(n), { ...t, to: bone(t.to), at: [-t.at[0], t.at[1], t.at[2]], ...(t.pole && { pole: [-t.pole[0], t.pole[1], t.pole[2]] }) }]),
      ),
    }),
  }))
}
/**
 * Pas chassé vers la gauche (0,5 s) : appui sur le pied droit, le buste plonge sous le bras du Chat, les épaules
 * pivotent, puis relance. Le cap ne change pas ; la simulation déplace le perso de 2,2 m.
 */
const DODGE = [
  { t: 0, body: [0, -0.1, 0], pose: { torso: [14, 0, 0] }, reach: { footL: foot(0.2, 0.12, 0.12), footR: foot(-0.2, 0.12, -0.12) } },
  {
    t: 0.12,
    body: [0.06, -0.32, 0],
    pose: { torso: [26, -18, -22], chest: [10, -14, -8], head: [-22, 24, 8] },
    reach: { handL: { to: 'chest', at: [0.52, -0.05, 0.12], pole: [0, -1, -0.4] }, handR: { to: 'chest', at: [-0.1, -0.12, 0.36], pole: [-1, -0.4, 0] }, footL: foot(0.5, 0.2, 0.06), footR: foot(-0.5, 0.1, -0.04) },
  },
  {
    t: 0.27,
    body: [0.02, -0.4, 0.02],
    pose: { torso: [34, 34, 14], chest: [12, 20, 8], head: [-26, -30, 0] },
    reach: { handL: { to: 'chest', at: [0.12, -0.16, 0.4], pole: [1, -0.4, 0] }, handR: { to: 'chest', at: [-0.5, 0.06, -0.12], pole: [0, -1, -0.4] }, footL: foot(0.42, 0.1, 0.1), footR: foot(0.02, 0.22, -0.28) },
  },
  { t: 0.4, body: [0, -0.2, 0.02], pose: { torso: [20, 8, 0], head: [-10, 0, 0] }, reach: { footL: foot(0.2, 0.12, -0.12), footR: foot(-0.16, 0.24, 0.3) } },
  { t: 0.5, body: [0, -0.08, 0], pose: { torso: [12, 0, 0] }, reach: { footL: foot(0.16, 0.2, -0.3), footR: foot(-0.16, 0.12, 0.26) } },
]
keyedClip(src, { as: 'dodgeL', base, log, keys: DODGE })
keyedClip(src, { as: 'dodgeR', base, log, keys: flip(DODGE) })

/**
 * Grimper : la simulation monte le perso (dans les trois premiers quarts du geste) puis l'avance sur le bord. Les
 * mains restent donc posées sur le bord, qui descend dans le repère du perso.
 */
keyedClip(src, {
  as: 'climbUp',
  base,
  log,
  keys: [
    { t: 0, body: [0, -0.04, 0], pose: { torso: [14, 0, 0], head: [-14, 0, 0] }, reach: { ...hands(0.24, 1.22, 0.42), footL: foot(0.15, 0.12, 0.1), footR: foot(-0.15, 0.2, -0.3) } },
    { t: 0.12, body: [0, 0, 0.04], pose: { torso: [34, 0, 0], chest: [8, 0, 0], head: [-26, 0, 0] }, reach: { ...hands(0.26, 0.92, 0.42), footL: foot(0.16, 0.4, 0.2), footR: foot(-0.13, 0.16, -0.2) } },
    { t: 0.25, body: [0, -0.3, 0.06], pose: { torso: [52, 0, 0], chest: [12, 0, 0], head: [-38, 0, 0] }, reach: { ...hands(0.28, 0.36, 0.46), footL: foot(0.22, 0.46, 0.26), footR: foot(-0.12, 0.12, -0.3) } },
    { t: 0.37, body: [0, -0.36, 0], pose: { torso: [44, 0, 0], head: [-30, 0, 0] }, reach: { handL: hand(0.3, 0.5, 0.45), handR: hand(-0.3, 0.16, 0.4), footL: foot(0.18, 0.12, 0.22), footR: foot(-0.14, 0.26, -0.2) } },
    { t: 0.5, body: [0, -0.08, 0], pose: { torso: [14, 0, 0] }, reach: { footL: foot(0.15, 0.12, -0.2), footR: foot(-0.15, 0.22, 0.28) } },
  ],
})
keyedClip(src, {
  as: 'climbHigh',
  base,
  log,
  keys: [
    { t: 0, body: [0, -0.1, 0], pose: { torso: [6, 0, 0], head: [-30, 0, 0] }, reach: { ...hands(0.22, 2.0, 0.32, [1, 0, 0.3]), footL: foot(0.14, 0.12, 0.1), footR: foot(-0.14, 0.14, -0.16) } },
    { t: 0.19, body: [0, 0, 0.02], pose: { torso: [2, 0, 0], head: [-34, 0, 0] }, reach: { ...hands(0.24, 1.96, 0.36, [1, 0, 0.3]), footL: foot(0.13, 0.5, 0.3), footR: foot(-0.13, 0.1, 0.05) } },
    { t: 0.38, body: [0, 0, 0.04], pose: { torso: [22, 0, 0], head: [-30, 0, 0] }, reach: { ...hands(0.28, 1.1, 0.42), footL: foot(0.13, 0.2, 0.1), footR: foot(-0.14, 0.6, 0.3) } },
    { t: 0.57, body: [0, -0.28, 0.06], pose: { torso: [52, 0, 0], chest: [10, 0, 0], head: [-38, 0, 0] }, reach: { ...hands(0.3, 0.34, 0.46), footL: foot(0.22, 0.44, 0.26), footR: foot(-0.12, 0.12, -0.3) } },
    { t: 0.73, body: [0, -0.36, 0], pose: { torso: [42, 0, 0], head: [-28, 0, 0] }, reach: { handL: hand(0.3, 0.5, 0.45), handR: hand(-0.3, 0.16, 0.4), footL: foot(0.18, 0.12, 0.22), footR: foot(-0.14, 0.24, -0.2) } },
    { t: 0.95, body: [0, -0.08, 0], pose: { torso: [12, 0, 0] }, reach: { footL: foot(0.15, 0.12, -0.2), footR: foot(-0.15, 0.22, 0.28) } },
  ],
})
// Chute : bras écartés pour l'équilibre, genoux souples
keyedClip(src, {
  as: 'fall',
  base,
  log,
  keys: [
    { t: 0, body: [0, -0.04, 0], pose: { torso: [12, 0, 0] }, reach: { ...hands(0.5, 1.35, 0.1, [0.2, -1, -0.4]), footL: foot(0.15, 0.2, 0.26), footR: foot(-0.15, 0.3, -0.26) } },
    { t: 0.2, body: [0, 0, 0], pose: { torso: [8, 0, 0], head: [12, 0, 0] }, reach: { ...hands(0.62, 1.66, 0.06, [0.2, -1, -0.4]), footL: foot(0.18, 0.32, 0.24), footR: foot(-0.18, 0.4, -0.16) } },
    { t: 0.5, body: [0, 0, 0], pose: { torso: [14, 0, 0], head: [14, 0, 0] }, reach: { ...hands(0.6, 1.58, 0.14, [0.2, -1, -0.4]), footL: foot(0.18, 0.24, 0.16), footR: foot(-0.18, 0.3, -0.08) } },
  ],
})

const names = [...CLIPS.map((c) => c.as), 'grab', 'caught', 'dodgeL', 'dodgeR', 'climbUp', 'climbHigh', 'fall']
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
