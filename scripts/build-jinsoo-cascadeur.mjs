/**
 * Style complet de Jin-Soo (boxe de l'homme ivre), écrit en PILOTE.
 *
 * Part du modèle d'avant (Jinsoo/jinsoo_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/jinsoo.glb,
 * où les clips gardent leurs noms du jeu : la comparaison se fait sans toucher au code, avec
 *   /dev/model?c=jinsoo&combo=0&chars=jinsoo&model=/models/pilot/jinsoo.glb&compare=1
 * Les impacts sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 *
 * Sources : Jinsoo/cascadeur/*.glb (squelette Mixamo seul), scripts dans Jinsoo/cascadeur/outils.
 *   - garde, pied, crochet, chute : travaillés dans Cascadeur (scène .casc au même endroit) ;
 *   - autres clips : mêmes captures et mêmes passes (raccords, pas alternés, appuis au sol), sans Cascadeur.
 * Mouvements issus de GVHMR et de l'essai Pro de Cascadeur : usage non commercial seulement.
 *
 * Usage : node scripts/build-jinsoo-cascadeur.mjs, puis sortir les bras du corps :
 *         node scripts/clear-arms.mjs pilot/jinsoo --only gvKick,dash,hit,dance
 *         puis, pour installer : cp public/models/pilot/jinsoo.glb public/models/jinsoo.glb
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Jinsoo/cascadeur'
const OUT = 'public/models/pilot/jinsoo.glb'
const log = (...a) => console.log('[jinsoo-cascadeur]', ...a)

const BAKE = [
  { from: 'cascGarde', as: 'gvIdle' },
  { from: 'cascPied', as: 'gvKick', once: true },
  { from: 'cascCrochet', as: 'gvStrike1', once: true },
  { from: 'cascChute', as: 'jinsooFall', once: true },
  { from: 'cascCoupe', as: 'jinsooCoupe', once: true },
  { from: 'cascGourde', as: 'jinsooClub', once: true },
  { from: 'cascVolant', as: 'jinsooDrop', once: true },
  { from: 'cascPiege', as: 'jinsooKnee', once: true },
  { from: 'cascRoulade', as: 'jinsooSweep', once: true },
  { from: 'cascRoue', as: 'jinsooCartwheel', once: true },
  { from: 'cascImmortels', as: 'jinsooImmortals', once: true },
  { from: 'cascMarche', as: 'gvWalk' },
  { from: 'cascBlocage', as: 'guard', once: true },
  { from: 'cascEsquive', as: 'dash', once: true },
  { from: 'cascTouche', as: 'hit', once: true },
  { from: 'cascEntree', as: 'jinsooSwig', once: true },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Jinsoo/jinsoo_before_cascadeur.glb')

await mannequinClips({
  target,
  name: 'jinsoo-cascadeur',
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
