/**
 * Boxe de Titan, écrite en PILOTE.
 *
 * Part du modèle d'avant (Titan/titan_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/titan.glb.
 * Coups, garde, pas, pivots, esquives, blocage, entrée, étourdissement et coups reçus (tête, corps) sont remplacés ;
 * la danse, les K.O. et les saisies restent ceux du modèle d'avant.
 * Les impacts des coups sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 *
 * Sources : Titan/cascadeur/tc*.glb (squelette seul), faites par Titan/cascadeur/outils (LISEZMOI.txt) à partir des
 * captures Mixamo de New_Titan/ et du lancer de Throw_animation/ (Coup de Tonnerre), avec le poids du bassin calculé par Cascadeur.
 *
 * Usage : npm run build:titan (ce script, bras sortis du corps, installation, K.O. et réactions communs)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Titan/cascadeur'
const OUT = 'public/models/pilot/titan.glb'
const log = (...a) => console.log('[titan-cascadeur]', ...a)

const BAKE = [
  { from: 'tcGarde', as: 'idle' },
  { from: 'tcAvance', as: 'walk' },
  { from: 'tcRecule', as: 'back' },
  { from: 'tcGauche', as: 'left' },
  { from: 'tcDroite', as: 'right' },
  { from: 'tcPivotG', as: 'turnL' },
  { from: 'tcPivotD', as: 'turnR' },
  { from: 'tcBlocage', as: 'guard' },
  { from: 'tcEsquiveAvant', as: 'dashF', once: true },
  { from: 'tcEsquiveArriere', as: 'dashB', once: true },
  { from: 'tcEsquiveGauche', as: 'dashL', once: true },
  { from: 'tcEsquiveDroite', as: 'dashR', once: true },
  { from: 'tcJab', as: 'titanJab', once: true },
  { from: 'tcDirect', as: 'titanCross', once: true },
  { from: 'tcCrochet', as: 'titanHook', once: true },
  { from: 'tcCorps', as: 'titanBody', once: true },
  { from: 'tcUppercut', as: 'titanUppercut', once: true },
  { from: 'tcTonnerre', as: 'titanThunder', once: true },
  { from: 'tcEntree', as: 'entrance', once: true },
  { from: 'tcEtourdi', as: 'stun', once: true },
  { from: 'tcTete', as: 'hitHead', once: true },
  { from: 'tcTeteM', as: 'hitHeadM', once: true },
  { from: 'tcVentre', as: 'hitBody', once: true },
  { from: 'tcVentreM', as: 'hitBodyM', once: true },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Titan/titan_before_cascadeur.glb')

await mannequinClips({
  target,
  name: 'titan-cascadeur',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  animations: BAKE.map((c) => ({ file: `${SRC}/${c.from}.glb`, name: c.from })),
  bakeClip: BAKE,
})

fs.mkdirSync('public/models/pilot', { recursive: true })
await io.write(OUT, target)
log(`écrit ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(2)} Mo)`)
