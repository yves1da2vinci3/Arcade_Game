/**
 * ANCIEN SCRIPT : ne plus le lancer, il écraserait le style de build-jinsoo-cascadeur.mjs.
 *
 * Gardes de combat de Jin-Soo extraites par `vid2anim` (video-to-motion/) d'un aperçu de pack d'animations Unreal
 * (drunken_martialarts_animset), recopiées dans public/models/jinsoo.glb (construit avant par build-jinsoo.mjs).
 *
 * Seuls les clips calmes de cette vidéo sont propres : les coups (plusieurs mannequins à l'écran, caméra mobile,
 * saltos) ont un tracking cassé, vid2anim les signale (src/quality.py). Ils ne sont pas utilisés.
 * Les clips sont AJOUTÉS, rien d'existant n'est remplacé (idle ivre, marche, esquive restent) :
 *   - `guardBlock` : blocage bras levés puis retour en garde (`high_block_raise`, fenêtre sans saut) ;
 *   - `idleLow`    : garde basse bouclée (`low_stance_idle`).
 * Branchement dans src/game/characters.ts (look.mocap) : à décider après comparaison dans /dev/model.
 *
 * Sources : Jinsoo/Animations/vid2anim/*.glb (hors dépôt). Le script peut être relancé.
 *
 * Usage : npm run build:jinsoo-style
 */
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

// Remplacé le 24 décembre 2026 par build-jinsoo-cascadeur.mjs : relancer ce script remettrait l'ancien Jin-Soo.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-jinsoo-cascadeur.mjs (npm run build:jinsoo). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const SRC = 'Jinsoo/Animations/vid2anim'
const GV = 'Jinsoo/Animations/gvhmr' // clips GVHMR (engine smpl de vid2anim), sans déplacement : meilleur suivi que MediaPipe
const OUT = 'public/models/jinsoo.glb'
const log = (...a) => console.log('[jinsoo-style]', ...a)

const BAKE = [
  { from: 'high_block_raise', as: 'guardBlock', start: 0.45, end: 2.0, once: true },
  { from: 'low_stance_idle', as: 'idleLow', start: 0, end: 2.4 },
  // Clips GVHMR (drunken_martialarts_animset), AJOUTÉS pour comparaison dans /dev/model : aucun n'est branché dans
  // le kit. Fenêtres relevées sur les pics de vitesse des membres ; coups sans boucle, états bouclés.
  { from: 'drunken_idle', dir: GV, as: 'gvIdle', start: 0.7, end: 7.0 },
  { from: 'defense_guard', dir: GV, as: 'gvGuard', start: 0, end: 4.3 },
  { from: 'walk_strafe', dir: GV, as: 'gvWalk', start: 0, end: 2.3 },
  { from: 'run_strafe', dir: GV, as: 'gvRun', start: 0, end: 4.0 },
  { from: 'drunken_stumble_step', dir: GV, as: 'gvStumble', start: 0, end: 2.8, once: true },
  { from: 'drunken_attack_03', dir: GV, as: 'gvStrike1', start: 0, end: 1.3, once: true },
  { from: 'drunken_attack_03_c', dir: GV, as: 'gvStrike2', start: 0, end: 1.4, once: true },
  { from: 'drunken_attack_01_b', dir: GV, as: 'gvStrike3', start: 1.0, end: 2.3, once: true },
  { from: 'high_kick_attack_06', dir: GV, as: 'gvKick', start: 1.9, end: 3.0, once: true },
  { from: 'high_kick_attack_06_b', dir: GV, as: 'gvKick2', start: 2.4, end: 3.6, once: true },
  { from: 'low_sweep_kick', dir: GV, as: 'gvSweep', start: 1.5, end: 2.4, once: true },
  { from: 'combo_spin_kick', dir: GV, as: 'gvSpinKick', start: 0, end: 1.8, once: true },
  { from: 'spinning_slash', dir: GV, as: 'gvSpin', start: 0.6, end: 2.0, once: true },
  { from: 'rising_slash', dir: GV, as: 'gvRise', start: 0, end: 1.2, once: true },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read(OUT)

await mannequinClips({
  target,
  name: 'jinsoo-style',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  animations: [...new Set(BAKE.map((c) => c.from))].map((n) => ({ file: `${BAKE.find((c) => c.from === n).dir ?? SRC}/${n}.glb`, name: n })),
  bakeClip: BAKE.map(({ dir, ...c }) => c),
})

await io.write(OUT, target)
log(`écrit ${OUT} : ${target.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
