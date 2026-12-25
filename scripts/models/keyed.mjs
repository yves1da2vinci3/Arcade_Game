/**
 * Clips faits main et enchaînements, sur le squelette de jeu (16 os, cf. rigged.mjs) d'un boxeur déjà construit.
 * Sert aux gestes qui n'existent pas en capture (gorgée, chute de l'ivrogne de Jin-Soo : build-jinsoo.mjs).
 *
 * Repère du perso : x à sa gauche, y en haut, z devant. Les os de jeu n'ont pas de rotation de repos : un
 * décalage en degrés [x, y, z] est une rotation autour des axes du parent (x : vers l'avant pour le tronc,
 * y : vers la gauche, z : vers la droite du perso).
 *
 * `keyedClip` part d'une pose capturée (`base` : clip et instant, l'idle par exemple). Chaque clé y ajoute :
 *   - `pose` : décalages d'os en degrés, appliqués par-dessus la pose de base (q' = décalage · q) ;
 *   - `body` : décalage du bassin en mètres ;
 *   - `reach` : cibles des mains et des pieds (`handL`, `handR`, `footL`, `footR`), résolues par IK à deux
 *     os (épaule et coude, hanche et genou). Une cible est `{ to, at, pole }` : `at` décalé de l'os `to` de
 *     la pose de la clé (`'world'` : origine du clip, pour garder un pied posé), `pole` la direction du coude
 *     ou du genou.
 * Les clés sont interpolées en slerp, avec un lissage doux, et échantillonnées à 30 images par seconde. Le log
 * donne pour chaque clé la position des mains, des pieds et de la tête, pour vérifier les cibles.
 *
 * `concatClips` met des clips du document bout à bout (extrait `start` → `end` de chacun). Chaque partie part
 * de la dernière pose de la précédente, avec un fondu de 0,15 s, comme l'option `then` de `bakeClip`.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import { readAnimation, removeAnimations, skeleton, writeAnimation } from './transfer.mjs'

const FPS = 30
const FADE = 0.15
const D2R = Math.PI / 180
const smooth01 = (t) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** Chaînes de l'IK : os du segment haut, os du milieu, extrémité. */
const CHAIN = { handL: ['shL', 'elL'], handR: ['shR', 'elR'], footL: ['legL', 'kneeL'], footR: ['legR', 'kneeR'] }

/**
 * @typedef {{ rot: Map<string, Quaternion>, body: Vector3 }} Pose  rotations locales par os, position du bassin
 * @typedef {{ to: string, at: [number, number, number], pole?: [number, number, number] }} Reach
 * @typedef {{ t: number, pose?: Record<string, [number, number, number]>, body?: [number, number, number],
 *   reach?: Record<string, Reach> }} Key
 */

/** Pose d'un clip du document à l'instant t (interpolation linéaire, slerp pour les rotations). */
export function sampleClip(clip, sk, t) {
  const n = clip.times.length
  let i = 0
  while (i < n - 2 && clip.times[i + 1] <= t) i++
  const t0 = clip.times[i]
  const t1 = clip.times[Math.min(i + 1, n - 1)]
  const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0
  const j = Math.min(i + 1, n - 1)
  const rot = new Map()
  for (const b of sk) {
    const tr = clip.tracks.get(`${b.name}.rotation`)
    if (!tr) {
      rot.set(b.name, new Quaternion())
      continue
    }
    const a = new Quaternion().fromArray(tr, 4 * i)
    rot.set(b.name, a.slerp(new Quaternion().fromArray(tr, 4 * j), u))
  }
  const bt = clip.tracks.get('body.translation')
  const body = bt ? new Vector3().fromArray(bt, 3 * i).lerp(new Vector3().fromArray(bt, 3 * j), u) : new Vector3()
  return { rot, body }
}

/** Rotations et positions monde de chaque os d'une pose. */
export function forward(pose, sk) {
  const W = new Map()
  const P = new Map()
  for (const b of sk) {
    const local = pose.rot.get(b.name)
    if (!b.parent) {
      W.set(b.name, local.clone())
      P.set(b.name, pose.body.clone())
      continue
    }
    W.set(b.name, W.get(b.parent).clone().multiply(local))
    P.set(b.name, new Vector3(...b.node.getTranslation()).applyQuaternion(W.get(b.parent)).add(P.get(b.parent)))
  }
  return { W, P }
}

/** IK à deux os : tourne le segment haut et le milieu pour que l'extrémité `end` atteigne `target`. */
export function solveReach(pose, sk, end, target, poleDir) {
  const [up, mid] = CHAIN[end]
  const byName = new Map(sk.map((b) => [b.name, b]))
  const { W, P } = forward(pose, sk)
  const S = P.get(up)
  const a = P.get(mid).distanceTo(S)
  const b = P.get(end).distanceTo(P.get(mid))
  const toT = target.clone().sub(S)
  const d = Math.min(Math.max(toT.length(), Math.abs(a - b) + 1e-3), a + b - 1e-3)
  const n = toT.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const pole = poleDir.clone().sub(n.clone().multiplyScalar(n.dot(poleDir))).normalize()
  const E = S.clone().add(n.clone().multiplyScalar(a * cosA)).add(pole.multiplyScalar(a * Math.sqrt(Math.max(0, 1 - cosA * cosA))))
  const T = S.clone().add(n.clone().multiplyScalar(d))
  // Segment haut : de sa direction actuelle vers le coude (genou) visé
  const dirUp = P.get(mid).clone().sub(S).normalize()
  const wUp = new Quaternion().setFromUnitVectors(dirUp, E.clone().sub(S).normalize()).multiply(W.get(up))
  // Milieu : sa direction une fois le haut tourné, vers la cible
  const wMid0 = wUp.clone().multiply(pose.rot.get(mid))
  const dirMid = new Vector3(...byName.get(end).node.getTranslation()).applyQuaternion(wMid0).normalize()
  const wMid = new Quaternion().setFromUnitVectors(dirMid, T.clone().sub(E).normalize()).multiply(wMid0)
  pose.rot.set(up, W.get(byName.get(up).parent).clone().invert().multiply(wUp))
  pose.rot.set(mid, wUp.clone().invert().multiply(wMid))
}

/** Pose d'une clé : base, décalages, bassin, puis cibles des membres. */
function keyPose(base, sk, key) {
  const pose = { rot: new Map([...base.rot].map(([k, q]) => [k, q.clone()])), body: base.body.clone() }
  for (const [bone, deg] of Object.entries(key.pose ?? {})) {
    if (!pose.rot.has(bone)) throw new Error(`os inconnu : ${bone}`)
    const off = new Quaternion().setFromEuler(new Euler(deg[0] * D2R, deg[1] * D2R, deg[2] * D2R, 'YXZ'))
    pose.rot.set(bone, off.multiply(pose.rot.get(bone)))
  }
  if (key.body) pose.body.add(new Vector3(...key.body))
  // Cibles relatives aux os de la pose du tronc (avant que les membres ne bougent)
  const { P } = forward(pose, sk)
  const targets = Object.entries(key.reach ?? {}).map(([end, r]) => {
    if (!CHAIN[end]) throw new Error(`extrémité inconnue : ${end}`)
    const origin = r.to === 'world' ? new Vector3() : P.get(r.to)
    if (!origin) throw new Error(`os inconnu : ${r.to}`)
    const pole = r.pole ?? (end.startsWith('hand') ? [end === 'handL' ? 1 : -1, -1, -0.5] : [0, 0, 1])
    return [end, origin.clone().add(new Vector3(...r.at)), new Vector3(...pole)]
  })
  for (const [end, target, pole] of targets) solveReach(pose, sk, end, target, pole)
  return pose
}

/** Rotations et bassin d'une suite de poses, à écrire dans le document. */
export function framesOut(sk, poses) {
  const n = poses.length
  const rot = new Map(sk.map((b) => [b.name, new Float32Array(n * 4)]))
  const bodyT = new Float32Array(n * 3)
  poses.forEach((p, f) => {
    for (const b of sk) {
      const q = p.rot.get(b.name)
      const out = rot.get(b.name)
      // Continuité d'une image à l'autre (q et -q sont la même rotation)
      if (f > 0 && out[4 * f - 4] * q.x + out[4 * f - 3] * q.y + out[4 * f - 2] * q.z + out[4 * f - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      out.set([q.x, q.y, q.z, q.w], 4 * f)
    }
    bodyT.set(p.body.toArray(), 3 * f)
  })
  return { rot, bodyT }
}

const fmt = (v) => `(${v.toArray().map((x) => x.toFixed(2)).join(', ')})`

/**
 * Ajoute au document un clip posé à la main (remplace celui du même nom).
 * @param {import('@gltf-transform/core').Document} doc
 * @param {{ as: string, base: { clip: string, t: number }, keys: Key[], log?: (...a: unknown[]) => void }} o
 */
export function keyedClip(doc, { as, base, keys, log }) {
  const sk = skeleton(doc)
  const src = readAnimation(doc, base.clip)
  if (!src) throw new Error(`clip de base absent : ${base.clip}`)
  const basePose = sampleClip(src, sk, base.t)
  const sorted = [...keys].sort((a, b) => a.t - b.t)
  const poses = sorted.map((k) => keyPose(basePose, sk, k))
  sorted.forEach((k, i) => {
    const { P } = forward(poses[i], sk)
    const rel = (name) => fmt(P.get(name).clone().sub(new Vector3(P.get('body').x, 0, P.get('body').z)))
    log?.(`${as} ${k.t.toFixed(2)} s : tête ${rel('head')}, mains G ${rel('handL')} D ${rel('handR')}, pieds G ${rel('footL')} D ${rel('footR')}`)
  })
  const end = sorted[sorted.length - 1].t
  const frames = []
  const times = []
  for (let f = 0; f <= Math.round(end * FPS); f++) {
    const t = Math.min(end, f / FPS)
    let i = 0
    while (i < sorted.length - 2 && sorted[i + 1].t <= t) i++
    const a = poses[i]
    const b = poses[Math.min(i + 1, poses.length - 1)]
    const span = sorted[Math.min(i + 1, sorted.length - 1)].t - sorted[i].t
    const u = span > 0 ? smooth01((t - sorted[i].t) / span) : 0
    frames.push({
      rot: new Map(sk.map((s) => [s.name, a.rot.get(s.name).clone().slerp(b.rot.get(s.name), u)])),
      body: a.body.clone().lerp(b.body, u),
    })
    times.push(t)
  }
  const { rot, bodyT } = framesOut(sk, frames)
  removeAnimations(doc, [as])
  writeAnimation(doc, as, times, rot, bodyT)
  log?.(`${as} : ${sorted.length} clés, ${end.toFixed(2)} s`)
}

/**
 * Met des clips du document bout à bout en un clip `as` (remplace celui du même nom, qui peut être une des
 * parties). Renvoie le début de chaque partie dans le clip produit (s).
 * @param {import('@gltf-transform/core').Document} doc
 * @param {string} as
 * @param {{ clip: string, start?: number, end?: number }[]} parts
 * @param {(...a: unknown[]) => void} [log]
 */
export function concatClips(doc, as, parts, log) {
  const sk = skeleton(doc)
  const srcs = parts.map((p) => {
    const c = readAnimation(doc, p.clip)
    if (!c) throw new Error(`clip absent : ${p.clip}`)
    const last = c.times[c.times.length - 1]
    return { c, start: p.start ?? 0, end: Math.min(p.end ?? last, last) }
  })
  const frames = []
  const times = []
  const starts = []
  let t0 = 0
  let prev = null
  for (const { c, start, end } of srcs) {
    starts.push(t0)
    const n = Math.round((end - start) * FPS)
    for (let f = 0; f <= n; f++) {
      const local = Math.min(end - start, f / FPS)
      const pose = sampleClip(c, sk, start + local)
      // Fondu depuis la dernière pose de la partie précédente
      const w = prev ? smooth01(local / FADE) : 1
      if (w < 1) {
        for (const b of sk) pose.rot.set(b.name, prev.rot.get(b.name).clone().slerp(pose.rot.get(b.name), w))
        pose.body = prev.body.clone().lerp(pose.body, w)
      }
      frames.push(pose)
      times.push(t0 + local)
    }
    prev = frames[frames.length - 1]
    t0 += end - start + 1 / FPS
  }
  const { rot, bodyT } = framesOut(sk, frames)
  removeAnimations(doc, [as])
  writeAnimation(doc, as, times, rot, bodyT)
  const total = times[times.length - 1]
  log?.(`${as} : ${parts.map((p, i) => `${p.clip} à ${starts[i].toFixed(2)} s`).join(', ')} ; ${total.toFixed(2)} s`)
  return starts
}
