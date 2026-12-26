/**
 * Style complet de Koffi (boxe de la mante, id `mantis`), écrit en PILOTE.
 *
 * Part du modèle d'avant (Mantis/mantis_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/mantis.glb,
 * où les clips gardent leurs noms du jeu. Les impacts sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 * La rafale (`mantisCiseaux`), la victoire (`dance`) et les réactions aux coups restent celles du modèle d'avant.
 *
 * Sources : Mantis/cascadeur/mc*.glb (squelette seul), faites par les scripts de Mantis/cascadeur/outils à partir du
 * moine de video-to-motion/output/monk_gvhmr : même chaîne que Jin-Soo (raccords, pas alternés, appuis au sol), sans
 * passage dans Cascadeur. Mouvements issus de GVHMR : usage non commercial seulement.
 * Les captures n'ont pas de doigts : les crochets sont ceux de l'ancienne garde.
 *
 * Usage : npm run build:mantis (ce script, bras sortis du corps, installation)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { readAnimation } from './models/transfer.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Mantis/cascadeur'
const OUT = 'public/models/pilot/mantis.glb'
const log = (...a) => console.log('[mantis-cascadeur]', ...a)

const BAKE = [
  { from: 'mcGarde', as: 'idle' },
  { from: 'mcMarche', as: 'walk' },
  { from: 'mcGauche', as: 'left' },
  { from: 'mcDroite', as: 'right' },
  { from: 'mcPique', as: 'mantisPique', once: true },
  { from: 'mcDouble', as: 'mantisDouble', once: true },
  { from: 'mcUppercut', as: 'mantisUppercut', once: true },
  { from: 'mcCrochet', as: 'mantisCrochet', once: true },
  { from: 'mcCoude', as: 'mantisCoude', once: true },
  { from: 'mcCroise', as: 'mantisX', once: true },
  { from: 'mcLow', as: 'mantisLow', once: true },
  { from: 'mcLateral', as: 'mantisLateral', once: true },
  { from: 'mcFauche', as: 'mantisFauche', once: true },
  { from: 'mcDescendant', as: 'mantisDescendant', once: true },
  { from: 'mcEsquive', as: 'dash', once: true },
  { from: 'mcBlocage', as: 'guard', once: true },
  { from: 'mcParade', as: 'parry', once: true },
  { from: 'mcEntree', as: 'entrance', once: true },
]

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Mantis/mantis_before_cascadeur.glb')
const hook = readAnimation(target, 'idle')

await mannequinClips({
  target,
  name: 'mantis-cascadeur',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  animations: BAKE.map((c) => ({ file: `${SRC}/${c.from}.glb`, name: c.from })),
  bakeClip: BAKE,
})

// Doigts en crochet : la première image de l'ancienne garde, tenue pendant tout le clip. Une valeur par clé du clip :
// clear-arms.mjs lit toutes les pistes au même rythme.
const root = target.getRoot()
let fingers = 0
for (const a of root.listAnimations().filter((x) => BAKE.some((c) => c.as === x.getName()))) {
  for (const c of a.listChannels()) {
    const bone = c.getTargetNode().getName()
    if (!bone.startsWith('dig') || c.getTargetPath() !== 'rotation') continue
    const q = hook.tracks.get(`${bone}.rotation`)
    if (!q) throw new Error(`crochet absent de l'ancienne garde : ${bone}`)
    const n = c.getSampler().getInput().getCount()
    const out = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) out.set(q.slice(0, 4), i * 4)
    c.getSampler().setOutput(target.createAccessor().setType('VEC4').setArray(out).setBuffer(root.listBuffers()[0]))
    fingers++
  }
}
if (fingers !== BAKE.length * 30) throw new Error(`${fingers} pistes de doigts au lieu de ${BAKE.length * 30}`)

fs.mkdirSync('public/models/pilot', { recursive: true })
await io.write(OUT, target)
log(`écrit ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(2)} Mo), ${fingers} pistes de doigts en crochet`)
