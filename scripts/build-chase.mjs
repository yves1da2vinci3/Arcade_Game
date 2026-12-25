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
 * boxeurs).
 *
 * Départ, salto et célébration viennent directement des FBX. Les courses et les autres gestes sont montés à partir de vraies captures
 * (scripts/chase/) : `bibliotheque.mjs` met toutes les captures sur Blaze, `parkour.mjs` monte les gestes à un corps,
 * `captures.mjs` les trois prises à deux corps. Le trajet des prises, que la simulation joue, est écrit dans
 * src/game/chase/prises.ts.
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
import { removeAnimations, transferClips } from './models/transfer.mjs'
import * as PRISES from './chase/captures.mjs'
import { Banc, ecrire } from './chase/montage.mjs'
import { gestes } from './chase/parkour.mjs'

const DIR = 'Blaze_chasing'
const OUT_DIR = process.env.CHASE_OUT ?? 'public/models/chase'
const LIB = `${DIR}/cascadeur/bibliotheque.glb`
const DATA = process.env.CHASE_DATA ?? 'src/game/chase/prises.ts'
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

/** Geste joué une fois, déplacement retiré sur l'extrait. */
const once = (from, as, start, end) => ({ from, as, start, end, once: true, inPlace: { from: start, to: end }, trace })

/** Clips : nom de jeu → extrait. */
const CLIPS = [
  { from: 'Idle', as: 'idle' },
  // Départ accroupi : la première image est tenue pendant le décompte, le clip est joué à « CHASE ! »
  once('Crouched To Sprinting', 'ready', 0, 0.5),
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

// ───────────── Gestes montés sur les captures (scripts/chase/) ─────────────

if (!fs.existsSync(LIB)) await import('./chase/bibliotheque.mjs')
const lib = await io.read(LIB)
const banc = new Banc(lib)
const montes = []
for (const [nom, g] of Object.entries(gestes(banc))) {
  ecrire(banc, lib, `jeu:${nom}`, g.piste, { sim: g.sim, simCap: g.simCap })
  montes.push(nom)
}

/** Prises à deux : clips sur place, et trajets de chacun dans le repère de la scène (la Souris part de l'origine vers +z). */
const CONTACT = 0.18
const arr = (v) => Math.round(v * 1000) / 1000
const prises = {}
for (const [nom, faire] of Object.entries(PRISES)) {
  if (typeof faire !== 'function' || faire.length !== 1) continue
  const { souris, chat, D } = faire(banc)
  const un = (qui, piste, cap) => {
    const clip = `${nom}${qui}`
    // Le clip regarde devant lui ; la simulation ajoute son cap dans la scène
    const trajet = ecrire(banc, lib, `jeu:${clip}`, piste)
    if (cap) ecrire(banc, lib, `jeu:${clip}`, piste.copie().placer({ cap: -cap }))
    montes.push(clip)
    return { clip, cap: arr(cap), trajet: trajet.map((p) => p.map(arr)), tenues: piste.tenues ?? [] }
  }
  prises[nom] = { duree: D, contact: CONTACT, souris: un('Souris', souris, 0), chat: un('Chat', chat, nom === 'face' ? Math.PI : 0) }
}
for (const n of montes) {
  removeAnimations(lib, [n])
  lib.getRoot().listAnimations().find((a) => a.getName() === `jeu:${n}`).setName(n)
}
fs.writeFileSync(
  DATA,
  `/**
 * Prises de Chat & Souris : trajet au sol de chaque corps et mains tenues sur l'autre. Écrit par scripts/build-chase.mjs, ne pas
 * modifier à la main.
 *
 * Repère de la scène : la Souris part de l'origine vers +z (x à sa gauche). \`trajet\` : [x, z] du bassin à 30 images par
 * seconde ; \`cap\` : cap du corps dans la scène. \`tenues\` : la main \`main\` est posée sur l'os \`os\` de l'autre, au point \`at\` de
 * son repère, de w[0] à w[3] secondes (pleine entre w[1] et w[2]).
 */
export type Tenue = { main: 'handL' | 'handR'; os: string; at: [number, number, number]; w: [number, number, number, number] }
export type Corps = { clip: string; cap: number; trajet: [number, number][]; tenues: Tenue[] }
export type Prise = { duree: number; contact: number; souris: Corps; chat: Corps }
export type PriseId = ${Object.keys(prises).map((k) => `'${k}'`).join(' | ')}

// prettier-ignore
export const PRISES: Record<PriseId, Prise> = ${JSON.stringify(prises)}
`,
)

fs.mkdirSync(OUT_DIR, { recursive: true })
for (const [who, file] of Object.entries(TARGETS)) {
  const out = await io.read(file)
  // Les animations du modèle (danse, K.O.) n'ont rien à faire ici
  removeAnimations(
    out,
    out.getRoot().listAnimations().map((a) => a.getName()),
  )
  const names = CLIPS.map((c) => c.as)
  const r = transferClips(src, names, out, { label: 'Blaze (chase)' })
  transferClips(lib, montes, out, { label: 'Blaze (captures)' })
  const root = out.getRoot()
  for (const n of root.listNodes()) n.setMesh(null)
  for (const m of root.listMeshes()) m.dispose()
  for (const m of root.listMaterials()) m.dispose()
  for (const t of root.listTextures()) t.dispose()
  await out.transform(prune({ keepLeaves: true }))
  const path = `${OUT_DIR}/${who}.glb`
  await io.write(path, out)
  log(`${path} : ${names.length + montes.length} clips, hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}° ; ${(fs.statSync(path).size / 1024).toFixed(0)} Ko`)
}
fs.rmSync(TMP)
