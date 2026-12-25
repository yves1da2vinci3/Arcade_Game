/**
 * cascadeur.mjs DOSSIER geste… : gestes du Relais des Lanternes → DOSSIER/geste.json, pour le passage dans Cascadeur
 * (Blaze_chasing/cascadeur/outils/tout.sh). Même format que vers_blender.mjs. À lancer avec SANS_POIDS=1.
 * Puis `poids.py DOSSIER geste…` (à côté de ce fichier) écrit poids.json, lu par gestes.mjs.
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from '../models/common.mjs'
import { fbxDocument } from '../models/fbx.mjs'
import { buildRigged } from '../models/rigged.mjs'
import { forward, sampleClip } from '../models/keyed.mjs'
import { readAnimation, skeleton, transferClips } from '../models/transfer.mjs'
import { Banc, ecrire } from '../chase/montage.mjs'
import { gestes } from './gestes.mjs'

const [dir, ...noms] = process.argv.slice(2)
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const lib = await io.read('Blaze_chasing/cascadeur/relais.glb')
const banc = new Banc(lib)
const repos = `${dir}/repos.glb`
if (!fs.existsSync(repos)) {
  const M = 'Blaze_chasing/Blaze_Idle.fbx'
  const textures = {}
  for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
  await buildRigged({ name: 'blaze', src: await fbxDocument({ model: M, animations: [{ file: M, name: 'Idle' }], textures, material: 'blaze', log: () => {} }), out: repos, headFrac: 0.8, gloveBelow: 1.05, bootTop: 0.15, cutBelow: 1.1, texSize: { color: 64, normal: 64, metalRough: 64 }, bakeClip: [{ from: 'Idle', as: 'idle' }] })
}
const G = gestes(banc)
for (const nom of noms) ecrire(banc, lib, nom, G[nom], { surPlace: false })
const cible = await io.read(repos)
transferClips(lib, noms, cible)
const sk = skeleton(cible)
for (const nom of noms) {
  const c = readAnimation(cible, nom)
  const os = {}
  const P = []
  for (const t of c.times) {
    const f = forward(sampleClip(c, sk, t), sk)
    for (const [k, q] of f.W) (os[k] ??= []).push(q.toArray())
    P.push(f.P.get('legL').clone().add(f.P.get('legR')).multiplyScalar(0.5).toArray())
  }
  fs.writeFileSync(`${dir}/${nom}.json`, JSON.stringify({ temps: [...c.times], os, bassin: P }))
  console.log(nom, c.times.length, 'images')
}
