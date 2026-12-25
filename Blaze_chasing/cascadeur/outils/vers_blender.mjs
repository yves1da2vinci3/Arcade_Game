/**
 * vers_blender.mjs DOSSIER geste… : un geste monté (scripts/chase/) → DOSSIER/geste.json, rotations du monde de chaque os de jeu et place du
 * bassin, sur la pose de repos de Blaze_Idle.fbx. Première étape du passage dans Cascadeur (cf. tout.sh).
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from '../../../scripts/models/common.mjs'
import { fbxDocument } from '../../../scripts/models/fbx.mjs'
import { buildRigged } from '../../../scripts/models/rigged.mjs'
import { forward, sampleClip } from '../../../scripts/models/keyed.mjs'
import { readAnimation, skeleton, transferClips } from '../../../scripts/models/transfer.mjs'
import { Banc, ecrire } from '../../../scripts/chase/montage.mjs'
import * as PRISES from '../../../scripts/chase/captures.mjs'
import { gestes } from '../../../scripts/chase/parkour.mjs'

const [dir, ...noms] = process.argv.slice(2)
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const lib = await io.read('Blaze_chasing/cascadeur/bibliotheque.glb')
const banc = new Banc(lib)
const repos = `${dir}/repos.glb`
if (!fs.existsSync(repos)) {
  const M = 'Blaze_chasing/Blaze_Idle.fbx'
  const textures = {}
  for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
  await buildRigged({ name: 'blaze', src: await fbxDocument({ model: M, animations: [{ file: M, name: 'Idle' }], textures, material: 'blaze', log: () => {} }), out: repos, headFrac: 0.8, gloveBelow: 1.05, bootTop: 0.15, cutBelow: 1.1, texSize: { color: 64, normal: 64, metalRough: 64 }, bakeClip: [{ from: 'Idle', as: 'idle' }] })
}
const G = gestes(banc)
const paires = {}
for (const nom of noms) {
  const m = nom.match(/^(plaquage|ceinture|face)(Souris|Chat)$/)
  const piste = m ? (paires[m[1]] ??= PRISES[m[1]](banc))[m[2].toLowerCase()] : G[nom].piste
  ecrire(banc, lib, nom, piste, { surPlace: false })
}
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
