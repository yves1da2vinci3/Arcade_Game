/**
 * Style de combat de Lotus : animations extraites par `vid2anim` (video-to-motion/) de la vidéo
 * « female kung fu style animations » (aperçu d'un pack), recopiées dans public/models/lotus.glb
 * (construit avant par build-lotus.mjs ; les clips du même nom sont remplacés, le glb d'origine est gardé dans
 * Lotus/lotus_before_style.glb).
 *
 * Deux extractions de la même vidéo :
 *   - GVHMR (engine smpl de vid2anim, Lotus/Animations/gvhmr/) : meilleur suivi, retenu là où il rend mieux en jeu ;
 *     - `idle`       : garde en fente, main avant paume ouverte (`guard_stance`), bouclée, `look.mocap.idle` ;
 *     - `lotusPunch` : direct tendu (`straight_punch`), retourné en miroir pour frapper du bras gauche du kit ;
 *     - `lotusElbow` : frappe plongeante bras levé puis fente basse (`overhead_arm_strike`), en miroir (bras droit) ;
 *     - `lotusBody`  : direct bas en fente (`lunge_punch`) ;
 *   - MediaPipe (Lotus/Animations/vid2anim/) : `walkFwd` (`walk_forward` : la version GVHMR marche face caméra)
 *     et `hit` (`hit_reaction`).
 *
 * Taolu Xiao Hong Quan (démonstration shaolin, Lotus/Animations/taolu/, extraction locale MediaPipe avec suivi
 * recadré `--track roi --camera moving`) : `lotusPush` (`palm_push_lunge`, paume poussée en fente en arc). Les
 * autres coups du taolu sont rejetés à l'extraction (exécution trop rapide : flou, gauche et droite confondues)
 * ou sans amplitude (`stepping_palm_strike`, `lunge_punch`, `front_kick_02`, gardés dans le dossier).
 * Écartés après comparaison dans /dev/model : coups de pied sautés et balayages GVHMR (corps couché, tournoiements),
 * paume (`palm_push` : buste droit, peu de poussée), garde griffe, réactions aux coups. Le croissant, le double coup
 * de pied, le fauchage, la posture, la rafale, la garde et les pas restent ceux de Mixamo.
 * Les impacts restent ceux de CLIP_AT : `warp` cale l'instant où le poignet est le plus en avant dessus.
 *
 * Sources hors dépôt. Usage : node scripts/build-lotus-style.mjs --ancien (`--trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

// Remplacé le 24 décembre 2026 par build-lotus-cascadeur.mjs : relancer ce script remettrait une ancienne Lotus.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-lotus-cascadeur.mjs (npm run build:lotus). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const SRC = 'Lotus/Animations/vid2anim'
const GV = 'Lotus/Animations/gvhmr' // clips GVHMR (engine smpl de vid2anim) de la même vidéo
const TL = 'Lotus/Animations/taolu' // Xiao Hong Quan (taolu shaolin), extraction locale MediaPipe
const OUT = 'public/models/lotus.glb'
const log = (...a) => console.log('[lotus-style]', ...a)

const trace = process.argv.includes('--trace')
const BAKE = [
  // MediaPipe (dossier vid2anim)
  { from: 'walk_forward', as: 'walkFwd', start: 0, end: 1.5, inPlace: { from: 0, to: 1.5, linear: true }, trace },
  { from: 'hit_reaction', as: 'hit', start: 0.1, end: 1.1, once: true, trace },
  // Taolu Xiao Hong Quan : paume poussée en fente en arc, pieds au sol
  { from: 'palm_push_lunge', dir: TL, as: 'lotusPush', start: 0, end: 0.73, once: true, mirror: true, inPlace: { from: 0, to: 0.73 }, warp: [0.601, 0.62], trace },
  // GVHMR : fenêtres sans coupe de caméra, impact (poignet le plus en avant) calé sur CLIP_AT par `warp`
  { from: 'guard_stance', dir: GV, as: 'idle', start: 0, end: 2.67, trace },
  { from: 'straight_punch', dir: GV, as: 'lotusPunch', start: 1.65, end: 2.15, once: true, mirror: true, warp: [0.283, 0.5], trace },
  { from: 'overhead_arm_strike', dir: GV, as: 'lotusElbow', start: 2.0, end: 2.8, once: true, mirror: true, warp: [0.4, 0.45], trace },
  { from: 'lunge_punch', dir: GV, as: 'lotusBody', start: 1.15, end: 1.8, once: true, inPlace: { from: 1.15, to: 1.8 }, warp: [0.317, 0.314], trace },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read(OUT)

await mannequinClips({
  target,
  name: 'lotus-style',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  // Un même nom de clip existe dans les deux dossiers : le nom de chargement porte le dossier.
  animations: [...new Set(BAKE.map((c) => `${c.dir ?? SRC}/${c.from}`))].map((f) => ({ file: `${f}.glb`, name: f })),
  bakeClip: BAKE.map(({ dir, from, ...c }) => ({ from: `${dir ?? SRC}/${from}`, ...c })),
})

await io.write(OUT, target)
log(`écrit ${OUT} : ${target.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
