/**
 * Style complet de Lotus (kung-fu à paumes ouvertes, id `lotus`), écrit en PILOTE.
 *
 * Part du modèle d'avant (Lotus/lotus_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/lotus.glb,
 * où les clips gardent leurs noms du jeu. Les impacts sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 * La victoire (`dance`), les réactions aux coups et les K.O. restent ceux du modèle d'avant. Les K.O. de Lotus servent
 * de source à tous les persos (build-knockouts.mjs) : ne pas les remplacer ici.
 *
 * Sources : Lotus/cascadeur/lc*.glb (squelette seul), faites par les scripts de Lotus/cascadeur/outils à partir de la
 * combattante de video-to-motion/output/female_gvhmr : même chaîne que Jin-Soo et Koffi (raccords, pas alternés,
 * appuis au sol), sans passage dans Cascadeur. Le fauchage et le double coup de pied partent de Mixamo ; le bisou de
 * l'entrée est celui du modèle d'avant. Mouvements issus de GVHMR : usage non commercial seulement.
 *
 * Usage : npm run build:lotus (ce script, bras sortis du corps, installation)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Lotus/cascadeur'
const OUT = 'public/models/pilot/lotus.glb'
const log = (...a) => console.log('[lotus-cascadeur]', ...a)

const BAKE = [
  { from: 'lcGarde', as: 'idle' },
  { from: 'lcMarche', as: 'walkFwd' },
  { from: 'lcRecul', as: 'back' },
  { from: 'lcGauche', as: 'left' },
  { from: 'lcDroite', as: 'right' },
  { from: 'lcPoing', as: 'lotusPunch', once: true },
  { from: 'lcCroissant', as: 'lotusCrescent', once: true },
  { from: 'lcCoude', as: 'lotusElbow', once: true },
  { from: 'lcCorps', as: 'lotusBody', once: true },
  { from: 'lcPaume', as: 'lotusPush', once: true },
  { from: 'lcDouble', as: 'lotusDouble', once: true },
  { from: 'lcPosture', as: 'lotusBlock', once: true },
  { from: 'lcFauche', as: 'lotusSweep', once: true },
  { from: 'lcRafale', as: 'lotusCombo', once: true },
  { from: 'lcBlocage', as: 'guard', once: true },
  { from: 'lcParade', as: 'parry', once: true },
  { from: 'lcEsquive', as: 'dash', once: true },
  { from: 'lcEntree', as: 'entrance', once: true },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Lotus/lotus_before_cascadeur.glb')

await mannequinClips({
  target,
  name: 'lotus-cascadeur',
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
