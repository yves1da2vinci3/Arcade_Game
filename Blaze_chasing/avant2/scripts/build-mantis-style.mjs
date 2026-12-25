/**
 * N'est plus la source des clips de Koffi : depuis la boxe de la mante (mains nues), son modèle et toutes ses
 * animations sont livrés par le Studio 3D (projet koffi, `deliver`, scripts/build-studio.mjs, Mantis/studio/).
 * Lancer ce script remplacerait public/models/mantis.glb par l'ancien Koffi aux couteaux.
 */
/**
 * Animations du modèle de Mantis (public/models/mantis.glb), extraites de vidéos par `vid2anim` (video-to-motion/) :
 *   - `dance` : danse de victoire Kpangor (`look.danceClip`, game/characters.ts) ;
 *   - Wing Chun de Sifu Scott Smith (Dragon Tao : « Baat Jaam Do » et « Chum Kiu »), extraction locale MediaPipe :
 *     `wcIdle` (garde en cavalier, Chum Kiu) et `wcGuard` (couteaux croisés, Baat Jaam Do) pour `look.mocap`, et deux
 *     coups joués par `look.moveClips` : Pied du centre (`front_kick_01`, montée puis retrait enchaîné par `then`) et
 *     Fente du papillon (`chopping_step_01`, pas et taille). Impact amené sur CLIP_AT par `warp`.
 *     Les estocs et tailles de couteau sont filmés face caméra : la profondeur perdue à l'extraction les rend trop
 *     courts, ils restent codés à la main.
 * Les autres coups (Estoc, Revers, Taille, Croix, Lap Sao, Rafale), l'esquive et l'entrée restent codés à la main dans le moteur de poses
 * (three/boxer/clips/mantis.ts, styles.ts, dashPose, showClips.ts). Retour au style tout codé à la main : retirer
 * `moveClips` et `mocap` de Mantis (characters.ts) et `...WINGCHUN` ci-dessous, puis relancer ce script.
 *
 * Sources (hors dépôt) : Mantis/Animations/<dossier>/*.glb (squelette Mixamo). Un même nom de clip ne doit exister
 * que dans un seul dossier.
 * Chaîne (cf. models/mannequin.mjs) : clip → Document avec maillage de substitution (models/vid2anim.mjs) → cuisson
 * sur le squelette du jeu → transposition sur Mantis.
 *
 * Le script repart à chaque fois du modèle d'origine, gardé dans Mantis/mantis_before_style.glb (créé au premier
 * lancement à partir du glb en place).
 *
 * Usage : node scripts/build-mantis-style.mjs --ancien
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

// Remplacé le 24 décembre 2026 par build-mantis-cascadeur.mjs : relancer ce script remettrait un ancien Koffi.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-mantis-cascadeur.mjs (npm run build:mantis). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const SRC = 'Mantis/Animations'
const OUT = 'public/models/mantis.glb'
const BACKUP = 'Mantis/mantis_before_style.glb'
const log = (...a) => console.log('[mantis-style]', ...a)
const trace = process.argv.includes('--trace')

if (!fs.existsSync(BACKUP)) {
  fs.copyFileSync(OUT, BACKUP)
  log(`glb d'origine gardé dans ${BACKUP}`)
}

/** Fichiers sources : nom court → chemin. */
const FILES = {}
for (const dir of fs.readdirSync(SRC)) for (const f of fs.readdirSync(`${SRC}/${dir}`)) if (f.endsWith('.glb')) FILES[f.slice(0, -4)] = `${SRC}/${dir}/${f}`

const WINGCHUN = [
  { from: 'horse_stance_guard', as: 'wcIdle', start: 0, end: 3.4, trace },
  { from: 'cross_block_02', as: 'wcGuard', start: 0, end: 1.88, trace },
  { from: 'front_kick_01', as: 'mantisPatte', start: 0.75, end: 1.45, once: true, then: [{ from: 'front_kick_01', start: 2.7, end: 3.4 }], warp: [0.6, 0.46], trace },
  { from: 'chopping_step_01', as: 'mantisEnvol', start: 0.9, end: 2.5, once: true, inPlace: { from: 0.9, to: 2.5 }, warp: [0.86, 0.56], trace },
]

const BAKE = [
  // ── Victoire : danse Kpangor (rebond jambes écartées, puis balancement) ──
  {
    from: 'wide_stance_bounce',
    as: 'dance',
    start: 0,
    end: 3.9,
    once: true,
    inPlace: { from: 0, to: 99 },
    then: [{ from: 'dance_sway_step', start: 0, end: 3.2 }],
    trace,
  },
  // ── Wing Chun (Mantis/Animations/wingchun) ──
  ...WINGCHUN,
]

const names = [...new Set(BAKE.flatMap((c) => [c.from, ...(c.then ?? []).map((t) => t.from)]))]
const missing = names.filter((n) => !FILES[n])
if (missing.length) throw new Error(`clips absents de ${SRC} : ${missing.join(', ')}`)

// Texture minuscule : le maillage de substitution ne sert qu'à passer dans le pipeline
const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read(BACKUP)

await mannequinClips({
  target,
  name: 'mantis-style',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  animations: names.map((n) => ({ file: FILES[n], name: n })),
  bakeClip: BAKE,
})

await io.write(OUT, target)
log(`écrit ${OUT} : ${target.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
