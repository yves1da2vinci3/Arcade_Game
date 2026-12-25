/**
 * Captures du Relais des Lanternes : la bibliothèque de Chat & Souris (scripts/chase/bibliotheque.mjs), plus quelques
 * captures d'Agent Zéro, dans Blaze_chasing/cascadeur/relais.glb (hors dépôt).
 *
 * Usage : node scripts/relais/captures.mjs
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from '../models/common.mjs'
import { loadFbx } from '../models/fbx.mjs'
import { mannequinClips } from '../models/mannequin.mjs'

export const LIB = 'Blaze_chasing/cascadeur/relais.glb'
const Z = '../agent-zero'
const EN_PLUS = [
  ['Lifting Object', `${Z}/Ghost_Possible_ANimation/Lifting Object.fbx`],
  ['Climbing Ladder', `${Z}/ladder/Climbing Ladder.fbx`],
  ['Smash', `${Z}/Ghost_character/animation/Smash.fbx`],
]
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read('Blaze_chasing/cascadeur/bibliotheque.glb')
const textures = {}
for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
for (const [name, file] of EN_PLUS) {
  const end = Math.max(...(await loadFbx(file)).animations.map((a) => a.duration)) - 1e-3
  await mannequinClips({ target: doc, animations: [{ file, name }], bakeClip: [{ from: name, as: name, start: 0, end, once: true }], textures, name: 'biblio', rename: (n) => n.replace(/^mixamorig\d*:?/, ''), trunk: false, proxyMesh: true, log: () => {} })
  console.log('[relais]', name, end.toFixed(2), 's')
}
await io.write(LIB, doc)
console.log('[relais]', LIB, (fs.statSync(LIB).size / 1e6).toFixed(1), 'Mo')
