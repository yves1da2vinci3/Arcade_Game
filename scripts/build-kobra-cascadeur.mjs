/**
 * Style complet de Kobra (muay-thaï), écrit en PILOTE.
 *
 * Part du modèle d'avant (Kobra/kobra_before_cascadeur.glb, jamais modifié) et écrit public/models/pilot/kobra.glb,
 * où les clips gardent leurs noms du jeu. Les impacts sont calés sur CLIP_AT (src/game/boxe/kits.ts).
 * La victoire (`dance`), les K.O., les réactions et les saisies restent ceux du modèle d'avant.
 *
 * Sources : Kobra/cascadeur/kc*.glb (squelette seul), faites par les scripts de Kobra/cascadeur/outils à partir de
 * captures Mixamo, MotionSmith et mannequin, et de la vidéo de muay-thaï (clips du Studio 3D) : même chaîne que
 * Lotus (raccords, pas alternés, appuis au sol), sans passage dans Cascadeur.
 * Les captures n'ont pas de doigts : poing de l'ancienne garde partout, sauf l'entrée, qui garde ses mains jointes.
 *
 * Usage : npm run build:kobra (ce script, bras sortis du corps, installation, K.O. communs)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { createIO } from './models/common.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { readAnimation } from './models/transfer.mjs'
import { loadVid2anim } from './models/vid2anim.mjs'

const SRC = 'Kobra/cascadeur'
const OUT = 'public/models/pilot/kobra.glb'
const log = (...a) => console.log('[kobra-cascadeur]', ...a)

const BAKE = [
  { from: 'kcGarde', as: 'idle' },
  { from: 'kcMarche', as: 'walk' },
  { from: 'kcRecul', as: 'back' },
  { from: 'kcGauche', as: 'left' },
  { from: 'kcDroite', as: 'right' },
  { from: 'kcCoudeMontant', as: 'kobraElbowUp', once: true },
  { from: 'kcCoude', as: 'kobraElbow', once: true },
  { from: 'kcCoudePlongeant', as: 'kobraElbowDown', once: true },
  { from: 'kcGenou', as: 'kobraKnee', once: true },
  { from: 'kcGenouVolant', as: 'kobraFlyKnee', once: true },
  { from: 'kcClinch', as: 'kobraClinch', once: true },
  { from: 'kcTeep', as: 'kobraTeep', once: true },
  { from: 'kcMiddle', as: 'kobraMiddle', once: true },
  { from: 'kcRetourne', as: 'kobraSpin', once: true },
  { from: 'kcGrandPied', as: 'kobraKick', once: true },
  { from: 'kcFureur', as: 'kobraSpecial', once: true },
  { from: 'kcBlocage', as: 'guard', once: true },
  { from: 'kcEsquive', as: 'dash', once: true },
  { from: 'kcEntree', as: 'entrance', once: true },
]

/**
 * Correction de la brassière, positions au repos (m) : hauteurs où la cuisse s'efface (`leg`) et où l'épaule apparaît
 * (`arm`), jusqu'à l'encolure (`neck`) ; écart au milieu du dos où chaque épaule apparaît (`side`) ; poids où une
 * épaule garde le sien (`own` : bras, aisselle).
 */
const TOP = { leg: [1.1, 1.2], arm: [1.24, 1.38], neck: 1.46, side: [0, 0.1], own: [0.1, 0.35], head: [1.36, 1.46] }

const grey = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#808080' } }).jpeg().toBuffer()
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const target = await io.read('Kobra/kobra_before_cascadeur.glb')
const fist = readAnimation(target, 'idle')
const wai = readAnimation(target, 'entrance')

await mannequinClips({
  target,
  name: 'kobra-cascadeur',
  textures: { color: grey, normal: grey, metalRough: grey },
  log,
  proxyMesh: true,
  load: loadVid2anim,
  rename: (n) => n,
  trunk: false,
  animations: BAKE.map((c) => ({ file: `${SRC}/${c.from}.glb`, name: c.from })),
  bakeClip: BAKE,
})

// Doigts : une valeur par clé du clip, clear-arms.mjs lit toutes les pistes au même rythme
const root = target.getRoot()
let fingers = 0
for (const a of root.listAnimations().filter((x) => BAKE.some((c) => c.as === x.getName()))) {
  for (const c of a.listChannels()) {
    const bone = c.getTargetNode().getName()
    if (!bone.startsWith('dig') || c.getTargetPath() !== 'rotation') continue
    const q = fist.tracks.get(`${bone}.rotation`).slice(0, 4)
    const old = a.getName() === 'entrance' ? wai.tracks.get(`${bone}.rotation`) : null
    const n = c.getSampler().getInput().getCount()
    const out = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      // Entrée : même durée que l'ancienne, donc même avancement
      const k = old ? Math.round((i / (n - 1)) * (old.length / 4 - 1)) * 4 : 0
      out.set(old ? old.slice(k, k + 4) : q, i * 4)
    }
    c.getSampler().setOutput(target.createAccessor().setType('VEC4').setArray(out).setBuffer(root.listBuffers()[0]))
    fingers++
  }
}
if (!fingers || fingers % BAKE.length) throw new Error(`${fingers} pistes de doigts pour ${BAKE.length} clips`)

// Brassière : le jeu garde 4 os par sommet, et le 4e saute de la cuisse à l'épaule d'un sommet à l'autre sous le
// bord du haut (pointe noire). À hauteur de la brassière, la cuisse s'efface en montant et l'épaule en descendant.
// Au milieu du dos, il saute d'une épaule à l'autre : chacune s'efface en approchant du milieu.
const ramp = (a, b, x) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (b - a))))
const bones = root.listSkins()[0].listJoints().map((j) => j.getName())
// Positions du maillage (compressées) → mètres, par la matrice de liaison du premier os (`body`, au sol)
const bind = root.listSkins()[0].getInverseBindMatrices().getElement(0, [])
let fixed = 0
for (const prim of root.listMeshes().flatMap((m) => m.listPrimitives())) {
  if (prim.getMaterial()?.getName() !== 'body') continue
  const [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((k) => prim.getAttribute(k))
  for (let i = 0; i < P.getCount(); i++) {
    const [px, py] = P.getElement(i, [])
    const x = px * bind[0] + bind[12]
    const y = py * bind[5] + bind[13]
    if (y < TOP.leg[0] || y > TOP.neck) continue
    const j = J.getElement(i, [])
    const w = W.getElement(i, [])
    const next = w.map((v, k) => {
      const b = bones[j[k]]
      if (/^leg[LR]$/.test(b)) return v * (1 - ramp(...TOP.leg, y))
      if (/^sh[LR]$/.test(b)) return v * Math.max(ramp(...TOP.arm, y) * ramp(...TOP.side, b === 'shL' ? x : -x), ramp(...TOP.own, v))
      if (b === 'head') return v * Math.max(ramp(...TOP.head, y), ramp(...TOP.own, v))
      return v
    })
    const sum = next.reduce((a, b) => a + b, 0)
    if (sum < 0.3 || Math.abs(sum - w.reduce((a, b) => a + b, 0)) < 1e-4) continue
    // Poids sur 8 bits : le reste d'arrondi va au plus fort, sinon la somme n'est plus 1 et le sommet se décale
    const q = next.map((v) => Math.round((v / sum) * 255))
    q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b, 0)
    W.setElement(i, q.map((v) => v / 255))
    fixed++
  }
}
log(`brassière : ${fixed} sommets corrigés`)

fs.mkdirSync('public/models/pilot', { recursive: true })
await io.write(OUT, target)
log(`écrit ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(2)} Mo), ${fingers} pistes de doigts `)
