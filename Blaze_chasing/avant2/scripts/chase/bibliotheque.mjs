/**
 * Bibliothèque de captures de Chat & Souris et du Dodgeball : Blaze_chasing/cascadeur/bibliotheque.glb.
 *
 * Chaque FBX est cuit en entier sur le squelette de jeu de Blaze, avec son vrai déplacement (rien n'est retiré) :
 * c'est la matière des gestes montés par `gestes.mjs`. Les captures qui viennent d'un autre corps que Blaze
 * (Agent Zéro, Lotus, Jin-Soo) passent par leur propre squelette (`mannequinClips`).
 *
 * Usage : node scripts/chase/bibliotheque.mjs [--tout]
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createIO } from '../models/common.mjs'
import { fbxDocument, loadFbx } from '../models/fbx.mjs'
import { mannequinClips } from '../models/mannequin.mjs'
import { buildRigged } from '../models/rigged.mjs'
import { transferClips, removeAnimations } from '../models/transfer.mjs'

const DIR = 'Blaze_chasing'
export const LIB = `${DIR}/cascadeur/bibliotheque.glb`
const Z = '../agent-zero'
/** Captures sur le squelette de Blaze. */
const BLAZE = fs.readdirSync(`${DIR}/Animations`).filter((f) => f.endsWith('.fbx')).map((f) => ({ file: `${DIR}/Animations/${f}`, name: f.replace('.fbx', '') }))
/** Captures sur un autre corps : [nom, fichier]. */
const AUTRES = [
  ['Diagonal Wall Run', `${Z}/Ghost_Possible_ANimation/Diagonal Wall Run.fbx`],
  ['Ghost Wall Run', `${Z}/Ghost_Possible_ANimation/Wall Run.fbx`],
  ['Freehang Climb', `${Z}/Climbing/Freehang Climb.fbx`],
  ['Braced Hang', `${Z}/Ghost_Possible_ANimation/Braced Hang.fbx`],
  ['Idle To Braced Hang', `${Z}/Ghost_Possible_ANimation/Idle To Braced Hang.fbx`],
  ['Climb Jumping Down', `${Z}/Climbing/Jumping Down.fbx`],
  ['Walk To Stop', `${Z}/Carrying/Walk To Stop.fbx`],
  ['Carry', `${Z}/Carrying/Running_Carring_somebody.fbx`],
  ['Being Carried', `${Z}/Carrying/Being Carried.fbx`],
  ['Stealth doer', `${Z}/Stealth/Stealth Assassination_doer.fbx`],
  ['Stealth receiver', `${Z}/Stealth/Stealth Assassination_reciever.fbx`],
  ['Jog Strafe Left', 'Lotus/animations/Jog Strafe Left.fbx'],
  ['Jog Strafe Right', 'Lotus/animations/Jog Strafe Right.fbx'],
  ['Getting Up', 'Lotus/animations/Getting Up.fbx'],
  ['Knocked Out', 'Lotus/animations/Knocked Out.fbx'],
  ['Standing Death Left', 'Lotus/animations/Standing Death Left 02.fbx'],
  ['Victory Idle', 'Lotus/animations/Victory Idle.fbx'],
  ['Stand To Roll', 'Jinsoo/Animations/Stand To Roll.fbx'],
  ['Dodging Back', 'Jinsoo/Animations/Dodging Back.fbx'],
  // Dodgeball
  ['Goalkeeper Catch', 'Goalkeeper Catch.fbx'],
  ['Gathering Objects', `${Z}/Ghost_Possible_ANimation/Gathering Objects.fbx`],
  ['Grabbing Ammo', `${Z}/Ghost_character/animation/Grabbing Ammo.fbx`],
  ['Hit Reaction', 'Zumbi_character/Animations/Hit Reaction.fbx'],
  ['Stumble Backwards', 'Zumbi_character/Animations/Stumble Backwards.fbx'],
  ['Hit To Body', 'Nova/Animations/Hit To Body.fbx'],
  ['Nova Knocked Out', 'Nova/Animations/Knocked Out.fbx'],
  ['Kip Up', 'Ken_character/Animations/Inverted Double Kick To Kip Up.fbx'],
]
/** Sans `--tout`, seules les captures absentes du fichier sont ajoutées. */
const DEJA = fs.existsSync(LIB) && !process.argv.includes('--tout')

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const log = (...a) => console.log('[biblio]', ...a)
const textures = {}
for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
const petit = { headFrac: 0.8, gloveBelow: 1.05, bootTop: 0.15, cutBelow: 1.1, texSize: { color: 64, normal: 64, metalRough: 64 } }
/** Durée d'un FBX (s) et nom de son animation. */
const duree = async (f) => Math.max(...(await loadFbx(f)).animations.map((a) => a.duration))

const MODEL = `${DIR}/Blaze_Idle.fbx`
const tmp = `${os.tmpdir()}/biblio-blaze.glb`
const anims = [{ file: MODEL, name: 'Idle' }, ...BLAZE]
const clips = []
let cible
if (DEJA) cible = await io.read(LIB)
else {
for (const a of anims) clips.push({ from: a.name, as: a.name, start: 0, end: (await duree(a.file)) - 1e-3, once: true })
await buildRigged({ name: 'blaze', src: await fbxDocument({ model: MODEL, animations: anims, textures, material: 'blaze', log: () => {} }), out: tmp, ...petit, bakeClip: clips })

cible = await io.read('public/models/dodge/blaze.glb')
removeAnimations(cible, cible.getRoot().listAnimations().map((a) => a.getName()))
transferClips(await io.read(tmp), clips.map((c) => c.as), cible, { label: 'Blaze' })
fs.rmSync(tmp)
}
const presentes = new Set(cible.getRoot().listAnimations().map((a) => a.getName()))
for (const [name, file] of AUTRES) {
  if (presentes.has(name)) continue
  if (!fs.existsSync(file)) {
    log('ABSENT', file)
    continue
  }
  try {
    await mannequinClips({ target: cible, animations: [{ file, name }], bakeClip: [{ from: name, as: name, start: 0, end: (await duree(file)) - 1e-3, once: true }], textures, name: 'biblio', rename: (n) => n.replace(/^mixamorig\d*:?/, ''), trunk: false, proxyMesh: true, log: () => {} })
  } catch (e) {
    log('ÉCHEC', name, String(e.message).slice(0, 200))
  }
}
fs.mkdirSync(path.dirname(LIB), { recursive: true })
await io.write(LIB, cible)
log(LIB, cible.getRoot().listAnimations().length, 'captures', (fs.statSync(LIB).size / 1e6).toFixed(1), 'Mo')
