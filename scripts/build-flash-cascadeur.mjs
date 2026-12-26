/**
 * Kickboxing de Flash, écrit en PILOTE.
 *
 * Part du modèle d'avant (Flash/flash_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/flash.glb.
 * Coups, garde, pas, pivots, esquives, blocage, entrée, étourdissement et coups reçus (tête, corps) sont remplacés ;
 * la danse, les K.O. et les saisies restent ceux du modèle d'avant.
 * Les impacts des coups sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 *
 * Sources : Flash/cascadeur/fc*.glb (squelette seul), faites par Flash/cascadeur/outils (LISEZMOI.txt) à partir des
 * captures Mixamo de New_Flash/ et de New_Titan/, avec le poids du bassin calculé par Cascadeur.
 *
 * Usage : npm run build:flash (ce script, bras sortis du corps, installation, K.O. et réactions communs)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Flash/cascadeur'
const OUT = 'public/models/pilot/flash.glb'
const log = (...a) => console.log('[flash-cascadeur]', ...a)

const BAKE = [
  { from: 'fcGarde', as: 'idle' },
  { from: 'fcAvance', as: 'walk' },
  { from: 'fcRecule', as: 'back' },
  { from: 'fcGauche', as: 'left' },
  { from: 'fcDroite', as: 'right' },
  { from: 'fcPivotG', as: 'turnL' },
  { from: 'fcPivotD', as: 'turnR' },
  { from: 'fcBlocage', as: 'guard' },
  { from: 'fcEsquiveAvant', as: 'dashF', once: true },
  { from: 'fcEsquiveArriere', as: 'dashB', once: true },
  { from: 'fcEsquiveGauche', as: 'dashL', once: true },
  { from: 'fcEsquiveDroite', as: 'dashR', once: true },
  { from: 'fcJab', as: 'flashJab', once: true },
  { from: 'fcLow', as: 'flashLow', once: true },
  { from: 'fcUnDeux', as: 'flashOneTwo', once: true },
  { from: 'fcLowLourd', as: 'flashLowHeavy', once: true },
  { from: 'fcFeinte', as: 'flashFeint', once: true },
  { from: 'fcFoudre', as: 'flashThunder', once: true },
  { from: 'fcHigh', as: 'flashHigh', once: true },
  { from: 'fcCrochet', as: 'flashHook', once: true },
  { from: 'fcSuperman', as: 'flashSuperman', once: true },
  { from: 'fcRafale', as: 'flashFlurry', once: true },
  { from: 'fcEntree', as: 'entrance', once: true },
  { from: 'fcEtourdi', as: 'stun', once: true },
  { from: 'fcTete', as: 'hitHead', once: true },
  { from: 'fcTeteM', as: 'hitHeadM', once: true },
  { from: 'fcVentre', as: 'hitBody', once: true },
  { from: 'fcVentreM', as: 'hitBodyM', once: true },
]
const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Flash/flash_before_cascadeur.glb')

await mannequinClips({
  target,
  name: 'flash-cascadeur',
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
