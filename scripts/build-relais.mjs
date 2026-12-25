/**
 * Animations du Relais des Lanternes : public/models/relais/{blaze,mantis,spark,vortex,zumbi}.glb.
 *
 * Gestes propres au mode (scripts/relais/gestes.mjs) ; la course, les sauts et la grimpe restent ceux de Chat & Souris.
 * Montés sur Blaze puis transposés sur le squelette de chaque perso (`transferClips`). Os et animations seulement.
 *
 * Usage : npm run build:relais (scripts/relais/captures.mjs est lancé si la bibliothèque manque)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { prune } from '@gltf-transform/functions'
import fs from 'node:fs'
import { Banc, ecrire } from './chase/montage.mjs'
import { createIO } from './models/common.mjs'
import { removeAnimations, transferClips } from './models/transfer.mjs'
import { gestes } from './relais/gestes.mjs'

const LIB = 'Blaze_chasing/cascadeur/relais.glb'
const OUT = process.env.RELAIS_OUT ?? 'public/models/relais'
const TARGETS = { blaze: 'dodge/blaze', mantis: 'mantis', spark: 'dodge/spark', vortex: 'dodge/vortex', zumbi: 'chase/corps_zumbi' }

if (!fs.existsSync(LIB)) await import('./relais/captures.mjs')
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const lib = await io.read(LIB)
const banc = new Banc(lib)
const G = gestes(banc)
const noms = Object.keys(G)
for (const n of noms) ecrire(banc, lib, n, G[n], { sim: () => [0, 0, 0] })
fs.mkdirSync(OUT, { recursive: true })
for (const [who, file] of Object.entries(TARGETS)) {
  const out = await io.read(`public/models/${file}.glb`)
  const root = out.getRoot()
  removeAnimations(out, root.listAnimations().map((a) => a.getName()))
  transferClips(lib, noms, out, { label: 'Blaze (relais)' })
  for (const n of root.listNodes()) n.setMesh(null)
  for (const l of [root.listMeshes(), root.listMaterials(), root.listTextures()]) for (const x of l) x.dispose()
  await out.transform(prune({ keepLeaves: true }))
  await io.write(`${OUT}/${who}.glb`, out)
  console.log(`[relais] ${OUT}/${who}.glb : ${noms.length} gestes, ${(fs.statSync(`${OUT}/${who}.glb`).size / 1024).toFixed(0)} Ko`)
}
