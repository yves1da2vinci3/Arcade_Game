/**
 * Animations capturées de Dodgeball Royale : public/models/dodge/anims/{blaze,spark,vortex,tank}.glb.
 *
 * Presque tout existe déjà dans les modèles des autres jeux (même squelette de jeu à 16 os) : course et esquives de
 * Chat & Souris, chute et K.O. de Lotus, célébrations de Zumbi, Mantis, Jin-Soo et Lotus. S'y ajoutent les
 * trois animations d'abri de Mixamo, à la racine du projet (hors dépôt) : Cover Idle, Cover To Stand, Crouch Cover Turn,
 * cuites sur Blaze (Blaze_chasing/Blaze_Idle.fbx) comme dans build-chase.mjs.
 *
 * Chaque clip est transposé sur le squelette du lanceur (`transferClips`). Les fichiers de sortie ne gardent que les os
 * et les animations ; le jeu les joue sous la pose codée du lanceur (src/three/dodge/launcherClips.ts).
 *
 * Usage : npm run build:dodge-anims
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { prune } from '@gltf-transform/functions'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'
import { removeAnimations, transferClips } from './models/transfer.mjs'

const OUT_DIR = 'public/models/dodge/anims'
const TMP = `${os.tmpdir()}/dodge-cover.glb`
const MODEL = 'Blaze_chasing/Blaze_Idle.fbx'
const LAUNCHERS = ['blaze', 'spark', 'vortex', 'tank']
const log = (...a) => console.log('[dodge-anims]', ...a)

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

// ───────────── Abri : cuisson des FBX sur Blaze (maillage temporaire, jeté) ─────────────
const textures = {}
for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
const COVER = ['Cover Idle', 'Cover To Stand', 'Crouch Cover Turn']
const doc = await fbxDocument({ model: MODEL, animations: COVER.map((name) => ({ file: `${name}.fbx`, name })), textures, material: 'blaze', log })
const lengths = Object.fromEntries(doc.getRoot().listAnimations().map((a) => [a.getName(), Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0]))]))
log('durées sources', lengths)
const once = (from, as) => ({ from, as, start: 0, end: lengths[from], once: true, inPlace: { from: 0, to: lengths[from] } })
await buildRigged({
  name: 'blaze',
  src: doc,
  out: TMP,
  headFrac: 0.8,
  gloveBelow: 1.05,
  bootTop: 0.15,
  cutBelow: 1.1,
  texSize: { color: 64, normal: 64, metalRough: 64 },
  bakeClip: [{ from: 'Cover Idle', as: 'coverIdle' }, once('Cover To Stand', 'coverUp'), once('Crouch Cover Turn', 'coverTurn')],
})

// ───────────── Clips repris : fichier → { nom d'origine : nom dans le dodgeball } ─────────────
const SHARED = {
  'public/models/chase/blaze.glb': { idle: 'idle', jog: 'jog', run: 'run', sprint: 'sprint', dodgeL: 'dodgeL', dodgeR: 'dodgeR', roll: 'roll' },
  'public/models/lotus.glb': { fall: 'fall', getUp: 'getUp', koA: 'koA', koB: 'koB', koC: 'koC' },
  'public/models/jinsoo.glb': { dash: 'hopBack' },
  'public/models/nova.glb': { hit: 'hit' },
  [TMP]: { coverIdle: 'coverIdle', coverUp: 'coverUp', coverTurn: 'coverTurn' },
}
/** Célébration propre à chaque lanceur. */
const DANCE = { blaze: 'zumbi', vortex: 'mantis', spark: 'jinsoo', tank: 'lotus' }

async function source(file, map) {
  const src = await io.read(file)
  const anims = src.getRoot().listAnimations()
  removeAnimations(src, anims.map((a) => a.getName()).filter((n) => !map[n]))
  for (const a of src.getRoot().listAnimations()) a.setName(map[a.getName()])
  return { src, names: Object.values(map), label: file.replace(/.*\//, '') }
}

const shared = []
for (const [file, map] of Object.entries(SHARED)) shared.push(await source(file, map))
fs.mkdirSync(OUT_DIR, { recursive: true })
for (const who of LAUNCHERS) {
  const out = await io.read(`public/models/dodge/${who}.glb`)
  const root = out.getRoot()
  removeAnimations(out, root.listAnimations().map((a) => a.getName()))
  for (const s of [...shared, await source(`public/models/${DANCE[who]}.glb`, { dance: 'dance' })]) {
    const r = transferClips(s.src, s.names, out, { label: s.label })
    log(`${who} ← ${s.label} : ${s.names.join(', ')} (hanche ×${r.scale.toFixed(2)}, épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°)`)
  }
  for (const n of root.listNodes()) n.setMesh(null)
  for (const m of root.listMeshes()) m.dispose()
  for (const m of root.listMaterials()) m.dispose()
  for (const t of root.listTextures()) t.dispose()
  await out.transform(prune({ keepLeaves: true }))
  const path = `${OUT_DIR}/${who}.glb`
  await io.write(path, out)
  log(`${path} : ${root.listAnimations().length} clips ; ${(fs.statSync(path).size / 1024).toFixed(0)} Ko`)
}
fs.rmSync(TMP)
