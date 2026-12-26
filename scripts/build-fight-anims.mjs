/**
 * Animations de combat communes à tous les boxeurs (public/models/*.glb) : coups encaissés selon la zone touchée,
 * saisie et projection. Aucun téléchargement : tout vient d'animations déjà dans le projet ou faites main.
 *
 *   hitHead, hitBody : coups encaissés déjà cuits dans zumbi.glb (Hit Reaction) et nova.glb (Hit To Body), recadrés
 *     pour partir de l'impact ; hitLeg : jambe fauchée, fait main ;
 *   hitHeavy : gros choc et rebond dans les cordes (Stumble Backwards, coupé avant la chute, retour en garde) ;
 *   …M : les mêmes en miroir (coup venu de l'autre côté) ;
 *   grab : body slam du lanceur (Grab And Slam) : il saisit, soulève, pivote et plaque au sol, joué sur place
 *     (le bassin ne quitte pas la position de la simulation) ; slamEnd : la suite, à genou puis relevé, recalée
 *     sur le pivot (la simulation tourne le lanceur à l'impact, de `RULES.grab.turn`) ;
 *   held : la victime qui se débat, faite main ; pendant le vol, elle joue la chute `fall` (build-knockouts.mjs)
 *     et sa racine suit les mains du lanceur (`SLAM_PATH`, src/game/boxe/slam.ts, imprimé par ce script).
 * La lecture est dans `stateClip` (src/three/boxe/boxer/BoxerModel.tsx).
 *
 * Les deux FBX sont cuits sur Blaze (maillage temporaire, jeté), comme dans build-dodge-anims.mjs, puis tout est
 * transposé sur chaque perso (`transferClips`). Le script peut être relancé.
 *
 * Usage : npm run build:fight-anims (après build:knockouts ; les scripts npm de chaque boxeur l'enchaînent) ;
 * un seul perso : node scripts/build-fight-anims.mjs nova
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { Quaternion, Vector3 } from 'three'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { concatClips, keyedClip } from './models/keyed.mjs'
import { buildRigged } from './models/rigged.mjs'
import { readAnimation, removeAnimations, skeleton, transferClips, writeAnimation } from './models/transfer.mjs'

const ALL = ['titan', 'nova', 'flash', 'kobra', 'ken', 'mantis', 'lotus', 'jinsoo', 'zumbi', 'pantin']
/** Persos à mettre à jour : ceux donnés en argument, tous par défaut. */
const ONLY = process.argv.slice(2)
const bad = ONLY.filter((w) => !ALL.includes(w))
if (bad.length) throw new Error(`perso inconnu : ${bad.join(', ')} (${ALL.join(', ')})`)
const TARGETS = ONLY.length ? ONLY : ALL
const TMP = `${os.tmpdir()}/fight-anims.glb`
/** Réactions propres à un perso, déjà dans son modèle : ce script ne les remplace pas (Titan, Flash : build-<perso>-cascadeur.mjs). */
const REACTIONS = ['hitHead', 'hitHeadM', 'hitBody', 'hitBodyM']
const OWN = { titan: REACTIONS, flash: REACTIONS }
const log = (...a) => console.log('[fight-anims]', ...a)

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

// ───────────── FBX cuits sur Blaze ─────────────
const textures = {}
for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
const fbx = await fbxDocument({
  model: 'Blaze_chasing/Blaze_Idle.fbx',
  animations: [
    { file: 'Zumbi_character/Animations/Stumble Backwards.fbx', name: 'Stumble' },
    { file: 'Blaze_chasing/Animations/Grab And Slam.fbx', name: 'Slam' },
  ],
  textures,
  material: 'blaze',
  log,
})
await buildRigged({
  name: 'blaze',
  src: fbx,
  out: TMP,
  headFrac: 0.8,
  gloveBelow: 1.05,
  bootTop: 0.15,
  cutBelow: 1.1,
  texSize: { color: 64, normal: 64, metalRough: 64 },
  bakeClip: [
    // Titubation en arrière, coupée avant la chute (1,1 s) ; le recul vient de la simulation
    { from: 'Stumble', as: 'stumble', start: 0.3, end: 0.98, once: true, inPlace: { from: 0.3, to: 0.98 } },
    // Grab And Slam entier : découpé plus bas
    { from: 'Slam', as: 'slamSrc', once: true },
  ],
})
const src = await io.read(TMP)
fs.rmSync(TMP)

// ───────────── Clips repris des boxeurs ─────────────
const borrow = async (who, clips) => {
  const doc = await io.read(`public/models/${who}.glb`)
  removeAnimations(doc, doc.getRoot().listAnimations().map((a) => a.getName()).filter((n) => !clips[n]))
  for (const a of doc.getRoot().listAnimations()) a.setName(clips[a.getName()])
  transferClips(doc, Object.values(clips), src, { label: who })
}
await borrow('zumbi', { hit: 'zumbiHit' })
await borrow('nova', { hit: 'novaHit' })
await borrow('lotus', { fall: 'fall' })

concatClips(src, 'hitHead', [{ clip: 'zumbiHit', start: 0.2, end: 1.35 }], log)
concatClips(src, 'hitBody', [{ clip: 'novaHit', start: 0.12, end: 1.05 }], log)
// Gros choc : titubation, puis retour en garde
concatClips(src, 'hitHeavy', [{ clip: 'stumble' }, { clip: 'novaHit', start: 0.8, end: 1.1 }], log)

// ───────────── Clips faits main ─────────────
// Repère : x à la gauche du perso, y en haut, z devant ; cibles `world` au sol sous le perso
const base = { clip: 'novaHit', t: 0 }
const foot = (x, y, z) => ({ to: 'world', at: [x, y, z], pole: [x >= 0 ? 0.3 : -0.3, 0.2, 1] })
const hand = (x, y, z, pole = [x >= 0 ? 1 : -1, -0.8, -0.3]) => ({ to: 'world', at: [x, y, z], pole })
// Appuis de la pose de base : les pieds restent où ils sont, à plat
const STAND = { footL: foot(0.26, 0.16, 0.24), footR: foot(-0.07, 0.16, -0.3) }

// Coup dans la jambe avant : le genou cède, le buste plonge du même côté, puis il se redresse
keyedClip(src, {
  as: 'hitLeg',
  base,
  log,
  keys: [
    { t: 0 },
    { t: 0.1, body: [0.05, -0.15, -0.02], pose: { torso: [16, 0, -8], chest: [8, 0, 0], head: [-6, 0, 6] }, reach: { footL: foot(0.18, 0.21, 0.08), footR: foot(-0.07, 0.15, -0.3), handL: hand(0.36, 0.92, 0.3) } },
    { t: 0.28, body: [0.07, -0.21, 0], pose: { torso: [24, 0, -10], chest: [10, 0, 0], head: [-14, 0, 8] }, reach: { footL: foot(0.2, 0.18, 0.1), footR: foot(-0.07, 0.15, -0.3), handL: hand(0.34, 0.76, 0.28) } },
    { t: 0.5, body: [0.03, -0.1, 0], pose: { torso: [12, 0, -4], chest: [4, 0, 0], head: [-6, 0, 3] }, reach: { footL: foot(0.24, 0.16, 0.2), footR: foot(-0.07, 0.16, -0.3) } },
    { t: 0.72 },
  ],
})

// Saisi : tiré par les épaules, il se débat, décolle, bascule
keyedClip(src, {
  as: 'heldUp',
  base,
  log,
  keys: [
    { t: 0, body: [0, 0, 0.04], pose: { torso: [12, 0, 0], head: [-12, 0, 0] }, reach: { ...STAND, handL: hand(0.26, 1.32, 0.42), handR: hand(-0.26, 1.32, 0.42) } },
    { t: 0.1, body: [0, -0.04, -0.03], pose: { torso: [-12, 8, 0], chest: [-6, 0, 0], head: [-10, 0, 0] }, reach: { ...STAND, handL: hand(0.2, 1.42, 0.44), handR: hand(-0.2, 1.42, 0.44) } },
    { t: 0.22, body: [0, -0.07, 0.04], pose: { torso: [8, -12, 0], chest: [4, 0, 0], head: [-8, 8, 0] }, reach: { ...STAND, handL: hand(0.22, 1.28, 0.44), handR: hand(-0.18, 1.34, 0.46) } },
    { t: 0.34, body: [0, 0.22, 0.02], pose: { torso: [-14, 0, 6], chest: [-6, 0, 0], head: [-16, 0, 0] }, reach: { footL: foot(0.18, 0.42, 0.28), footR: foot(-0.14, 0.3, -0.22), handL: hand(0.34, 1.6, 0.36), handR: hand(-0.3, 1.5, 0.4) } },
    { t: 0.44, body: [0.12, 0.34, 0], pose: { body: [0, 0, -26], torso: [-6, 0, 10], head: [-10, 0, 10] }, reach: { handL: { to: 'torso', at: [0.55, 0.5, 0.2], pole: [1, -0.4, -0.3] }, handR: { to: 'torso', at: [-0.5, 0.4, 0.25], pole: [-1, -0.6, -0.3] } } },
  ],
})
concatClips(src, 'held', [{ clip: 'heldUp' }, { clip: 'fall', start: 0.48, end: 0.7 }], log)

// ───────────── Body slam du lanceur ─────────────
// Instants de Grab And Slam : mains tendues (1,25), prise tenue devant (→ 1,85) ; mains basses devant (2,95),
// soulevé au-dessus de l'épaule (3,25), pivot et impact au sol (3,57) ; à genou (→ 3,9)
const SLAM = { reach: 1.25, hold: 1.85, lift: 2.95, impact: 3.57, kneel: 3.9 }
concatClips(src, 'grab', [{ clip: 'slamSrc', start: SLAM.reach, end: SLAM.hold }, { clip: 'slamSrc', start: SLAM.lift, end: SLAM.impact }], log)
concatClips(src, 'slamKneel', [{ clip: 'slamSrc', start: SLAM.impact, end: SLAM.kneel }], log)

const sk = skeleton(src)
const Y = new Vector3(0, 1, 0)
/** Positions (repère du clip) des os à l'image i. */
function fk(c, i) {
  const W = new Map()
  const P = new Map()
  for (const b of sk) {
    const tr = c.tracks.get(`${b.name}.rotation`)
    const q = tr ? new Quaternion().fromArray(tr, 4 * i) : new Quaternion()
    if (!b.parent) {
      W.set(b.name, q)
      P.set(b.name, new Vector3().fromArray(c.tracks.get('body.translation'), 3 * i))
      continue
    }
    W.set(b.name, W.get(b.parent).clone().multiply(q))
    P.set(b.name, new Vector3(...b.node.getTranslation()).applyQuaternion(W.get(b.parent)).add(P.get(b.parent)))
  }
  return { W, P }
}
const yawOf = (q) => {
  const v = new Vector3(0, 0, 1).applyQuaternion(q)
  return Math.atan2(v.x, v.z)
}
/**
 * Sur place : le bassin (os `torso`) garde la position horizontale `hip` ; `turn` : rotation retirée (rad), autour
 * de l'origine du clip, pour repartir face à la nouvelle orientation de la simulation.
 */
function inPlace(name, hip, turn = 0) {
  const c = readAnimation(src, name)
  const q = new Quaternion().setFromAxisAngle(Y, -turn)
  const bodyT = Float32Array.from(c.tracks.get('body.translation'))
  const bodyR = Float32Array.from(c.tracks.get('body.rotation'))
  for (let i = 0; i < c.times.length; i++) {
    const t = fk(c, i).P.get('torso')
    bodyT[3 * i] -= t.x - hip.x
    bodyT[3 * i + 2] -= t.z - hip.z
    const p = new Vector3().fromArray(bodyT, 3 * i).applyQuaternion(q)
    p.toArray(bodyT, 3 * i)
    new Quaternion().fromArray(bodyR, 4 * i).premultiply(q).toArray(bodyR, 4 * i)
  }
  const rot = new Map([...c.tracks].filter(([k]) => k.endsWith('.rotation')).map(([k, v]) => [k.split('.')[0], v]))
  rot.set('body', bodyR)
  removeAnimations(src, [name])
  writeAnimation(src, name, c.times, rot, bodyT)
}
{
  const g = readAnimation(src, 'grab')
  const hip = fk(g, 0).P.get('torso')
  inPlace('grab', hip)
  const last = readAnimation(src, 'grab')
  const n = last.times.length - 1
  // Pivot à l'impact : écart de cap du bassin entre le début du clip et l'impact (`RULES.grab.turn`)
  const turn = yawOf(fk(last, n).W.get('body')) - yawOf(fk(last, 0).W.get('body'))
  inPlace('slamKneel', hip, turn)
  log(`pivot à l'impact (RULES.grab.turn) : ${turn.toFixed(3)} rad (${((turn * 180) / Math.PI).toFixed(0)}°)`)
  // Trajectoire des mains pendant le soulevé (SLAM_PATH) : de la reprise (2,95) à l'impact, repère du lanceur au début
  const k0 = last.times.findIndex((t) => t >= SLAM.hold - SLAM.reach + 0.02)
  const rows = []
  for (let k = 0; k <= 6; k++) {
    const i = Math.round(k0 + ((n - k0) * k) / 6)
    const { P } = fk(last, i)
    const h = P.get('handL').clone().add(P.get('handR')).multiplyScalar(0.5)
    rows.push(`[${h.x.toFixed(2)}, ${h.y.toFixed(2)}, ${h.z.toFixed(2)}]`)
  }
  log(`mains pendant le soulevé (SLAM_PATH, x à gauche, y, z devant) : [${rows.join(', ')}]`)
}
// À genou, puis retour en garde (début du clip : garde de Grab And Slam)
concatClips(src, 'slamEnd', [{ clip: 'slamKneel' }, { clip: 'slamSrc', start: 0, end: 0.35 }], log)

// ───────────── Miroirs ─────────────
for (const name of ['hitHead', 'hitBody', 'hitHeavy', 'hitLeg']) {
  const c = readAnimation(src, name)
  const rot = new Map()
  let bodyT = null
  for (const [k, v] of c.tracks) {
    const [bone, path] = k.split('.')
    const other = /[LR]$/.test(bone) && bone !== 'body' ? bone.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) : bone
    if (path === 'rotation') rot.set(other, Float32Array.from(v, (x, i) => (i % 4 === 1 || i % 4 === 2 ? -x : x)))
    else bodyT = Float32Array.from(v, (x, i) => (i % 3 === 0 ? -x : x))
  }
  removeAnimations(src, [`${name}M`])
  writeAnimation(src, `${name}M`, c.times, rot, bodyT)
}

// ───────────── Transposition sur chaque boxeur ─────────────
const CLIPS = ['hitHead', 'hitHeadM', 'hitBody', 'hitBodyM', 'hitLeg', 'hitLegM', 'hitHeavy', 'hitHeavyM', 'grab', 'slamEnd', 'held']
for (const n of CLIPS) log(`${n} : ${readAnimation(src, n).times.at(-1).toFixed(2)} s`)
for (const who of TARGETS) {
  const file = `public/models/${who}.glb`
  const doc = await io.read(file)
  const before = fs.statSync(file).size
  const clips = CLIPS.filter((n) => !OWN[who]?.includes(n))
  const r = transferClips(src, clips, doc, { label: 'Blaze' })
  await io.write(file, doc)
  log(`${who} : ${clips.length} clips ; hanche ×${r.scale.toFixed(2)}, épaule ${r.shoulder.toFixed(0)}° ; ${(before / 1024).toFixed(0)} → ${(fs.statSync(file).size / 1024).toFixed(0)} Ko`)
}
