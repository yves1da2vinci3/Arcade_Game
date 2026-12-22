/**
 * Bras hors du corps : mesure et correction, sur le squelette de jeu (cf. rigged.mjs).
 *
 * Une animation capturée sur un autre corps ne connaît pas le volume du perso : avant-bras avalés par le ventre,
 * coude dans le flanc. Le volume du tronc est lu sur le maillage du perso au repos : un rayon par tranche de hauteur et
 * par secteur d'angle, autour de l'axe du tronc. Chaque tranche suit son os (bassin, buste, poitrine).
 *
 * `armGauge` donne la profondeur des bras dans ce volume pour une pose. `clearClip` corrige un clip : le coude
 * s'écarte, la main ne bouge que si elle (ou l'avant-bras près d'elle) est dans le corps. Longueurs d'os gardées. La
 * correction est lissée dans le temps, et les images déjà propres, loin d'un défaut, ne changent pas.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { forward } from './keyed.mjs'
import { readAnimation, removeAnimations, skeleton, writeAnimation } from './transfer.mjs'

const SLICE = 0.03 // m
const SECTORS = 24
/** Part du bras, depuis l'épaule, qui touche le tronc naturellement : non mesurée. */
const ARMPIT = 0.5
/** Espace visé entre la peau du bras et le tronc (m). */
const MARGIN = 0.012
/** Lissage de la correction (écart type, s). */
const SMOOTH = 0.07

/** Volume du tronc et points de peau des bras, lus au repos. */
export function armGauge(doc) {
  const sk = skeleton(doc)
  const at = new Map(sk.map((b) => [b.name, b.at]))
  const skin = doc.getRoot().listSkins()[0]
  const names = skin.listJoints().map((j) => j.getName())
  const rest = skin.listJoints().map((j, i) => new Matrix4().fromArray(j.getWorldMatrix()).multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, []))))
  const low = at.get('legL').y - 0.06
  const high = at.get('shL').y - 0.1
  const axis = at.get('torso')
  const cell = (x, y, z) => `${Math.floor((y - low) / SLICE)}_${Math.floor(((Math.atan2(x - axis.x, z - axis.z) + Math.PI) / (2 * Math.PI)) * SECTORS) % SECTORS}`
  const cells = new Map()
  const arms = { L: [], R: [] }
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((s) => prim.getAttribute(s))
    if (!J) continue
    for (let i = 0; i < P.getCount(); i++) {
      const j = J.getElement(i, [])
      const w = W.getElement(i, [])
      const k = w.indexOf(Math.max(...w))
      const bone = names[j[k]]
      const p = new Vector3(...P.getElement(i, [])).applyMatrix4(rest[j[k]])
      if (/^(torso|chest|body|leg.)$/.test(bone)) {
        if (p.y > low && p.y < high) {
          const c = cell(p.x, p.y, p.z)
          if (!cells.has(c)) cells.set(c, [])
          cells.get(c).push(Math.hypot(p.x - axis.x, p.z - axis.z))
        }
        continue
      }
      const side = bone.slice(-1)
      if (!/^(sh|el|hand|dig\w+)[LR]$/.test(bone) || i % 9) continue
      const [S, E, H] = ['sh', 'el', 'hand'].map((n) => at.get(n + side))
      const upper = bone.startsWith('sh')
      const [a, b] = upper ? [S, E] : [E, H]
      const u = p.clone().sub(a).dot(b.clone().sub(a)) / b.distanceToSquared(a)
      if (upper && u < 0.25) continue
      // Main et doigts : portés par la main ; bras et avant-bras : par leur os
      const own = upper ? 'sh' : bone.startsWith('el') ? 'el' : 'hand'
      arms[side].push({ own: own + side, local: p.sub(at.get(own + side)), along: upper ? Math.min(1, u) : 1 + Math.min(1, Math.max(0, own === 'hand' ? 1 : u)) })
    }
  }
  const radius = new Map([...cells].map(([c, r]) => [c, r.sort((x, y) => x - y)[Math.floor(r.length * 0.6)]]))
  const chestY = at.get('chest').y
  const torsoY = at.get('torso').y
  const bones = { chest: at.get('chest'), torso: at.get('torso'), body: at.get('body') }

  /** Points du bras `side` dans le tronc : profondeur, direction de sortie (monde), place le long du bras (0 à 2). */
  const probe = ({ W, P }, side, margin = 0, from = ARMPIT) => {
    const inv = Object.fromEntries(Object.keys(bones).map((b) => [b, W.get(b).clone().invert()]))
    const toRest = (p, b) => p.clone().sub(P.get(b)).applyQuaternion(inv[b]).add(bones[b])
    const out = []
    for (const a of arms[side]) {
      if (a.along < from) continue
      const p = a.local.clone().applyQuaternion(W.get(a.own)).add(P.get(a.own))
      let frame = 'chest'
      let q = toRest(p, frame)
      if (q.y < chestY) q = toRest(p, (frame = 'torso'))
      if (q.y < torsoY) q = toRest(p, (frame = 'body'))
      if (q.y < low || q.y > high) continue
      const r = radius.get(cell(q.x, q.y, q.z))
      if (r === undefined) continue
      const x = q.x - axis.x
      const z = q.z - axis.z
      const d = Math.hypot(x, z)
      const depth = r + margin - d
      if (depth <= 0) continue
      // Près de la peau : sortie au plus court. Au cœur du tronc : du côté du bras, sinon il ressortirait de l'autre
      const deep = Math.min(1, Math.max(0, depth - margin) / 0.06)
      const dir = new Vector3(x, 0, z).divideScalar(Math.max(d, 1e-4)).multiplyScalar(1 - 0.8 * deep)
      dir.x += (side === 'L' ? 1 : -1) * deep
      out.push({ depth, dir: dir.normalize().applyQuaternion(W.get(frame)), along: a.along })
    }
    return out
  }
  return { sk, probe }
}

const posesOf = (clip, sk) =>
  Array.from(clip.times, (_, f) => ({
    rot: new Map(sk.map((b) => [b.name, clip.tracks.has(`${b.name}.rotation`) ? new Quaternion().fromArray(clip.tracks.get(`${b.name}.rotation`), 4 * f).normalize() : new Quaternion()])),
    body: clip.tracks.has('body.translation') ? new Vector3().fromArray(clip.tracks.get('body.translation'), 3 * f) : new Vector3(),
  }))

/** Profondeur maximale (m) des bras dans le tronc, instant (0 à 1) et part du clip au-delà de `limit`. */
export function clipDepth(gauge, clip, limit = 0.015) {
  let worst = 0
  let when = 0
  let over = 0
  const poses = posesOf(clip, gauge.sk)
  poses.forEach((pose, f) => {
    const now = forward(pose, gauge.sk)
    const d = Math.max(0, ...['L', 'R'].flatMap((s) => gauge.probe(now, s).map((h) => h.depth)))
    if (d > limit) over++
    if (d > worst) [worst, when] = [d, f / Math.max(1, poses.length - 1)]
  })
  return { worst, when, over: over / poses.length }
}

/** Pose dont le bras `side` passe par le coude et la main donnés (monde). */
function aimArm(pose, sk, side, E, H) {
  const now = forward(pose, sk)
  const [sh, el, hand] = ['sh', 'el', 'hand'].map((n) => n + side)
  const parent = sk.find((b) => b.name === sh).parent
  const S = now.P.get(sh)
  const turn = (from, to, q) => new Quaternion().setFromUnitVectors(from.normalize(), to.normalize()).multiply(q)
  const wS = turn(now.P.get(el).clone().sub(S), E.clone().sub(S), now.W.get(sh))
  const carried = wS.clone().multiply(pose.rot.get(el))
  const fore = new Vector3(...sk.find((b) => b.name === hand).node.getTranslation())
  const wE = turn(fore.applyQuaternion(carried), H.clone().sub(E), carried)
  const rot = new Map(pose.rot)
  rot.set(sh, now.W.get(parent).clone().invert().multiply(wS))
  rot.set(el, wS.clone().invert().multiply(wE))
  return { rot, body: pose.body }
}

/** Lissage gaussien d'une suite de vecteurs dans le temps ; `loop` : la fin rejoint le début. */
function smoothed(times, list, loop) {
  const span = times[times.length - 1] - times[0]
  return list.map((_, i) => {
    const sum = new Vector3()
    let total = 0
    list.forEach((v, k) => {
      let dt = Math.abs(times[k] - times[i])
      if (loop) dt = Math.min(dt, span - dt)
      const w = Math.exp(-0.5 * (dt / SMOOTH) ** 2)
      sum.addScaledVector(v, w)
      total += w
    })
    return sum.divideScalar(total)
  })
}

/**
 * Sort les bras du tronc dans l'animation `name`, réécrite dans le document. Renvoie la profondeur avant et après.
 * `margin` : espace voulu entre bras et tronc (m) ; `from` : part du haut du bras laissée contre le tronc.
 * `reach` : `{ L: { hand: [écart, avant], elbow: [écart, avant] } }`, distances minimales à la poitrine (m), vers le
 * côté du bras et vers l'avant. Pour un bras propre mais caché derrière le corps. Ce sont des minimums : rejouer la
 * passe ne les ajoute pas deux fois.
 */
export function clearClip(doc, gauge, name, { loop = false, margin = MARGIN, from = ARMPIT, reach = {} } = {}) {
  const { sk, probe } = gauge
  const clip = readAnimation(doc, name)
  if (!clip) throw new Error(`animation absente : ${name}`)
  const before = clipDepth(gauge, clip)
  const source = posesOf(clip, sk)
  let poses = source
  for (const side of ['L', 'R']) {
    const base = source.map((p) => forward(p, sk))
    const [S, E0, H0] = ['sh', 'el', 'hand'].map((n) => base.map((b) => b.P.get(n + side)))
    // Décalages du coude et de la main, dans le repère de la poitrine (ils suivent le buste)
    const chest = base.map((b) => b.W.get('chest'))
    let dE = source.map(() => new Vector3())
    let dH = source.map(() => new Vector3())
    const fit = (f, e, h) => {
      const a = E0[f].distanceTo(S[f])
      const b = H0[f].distanceTo(E0[f])
      const E = E0[f].clone().add(e.clone().applyQuaternion(chest[f]))
      const H = H0[f].clone().add(h.clone().applyQuaternion(chest[f]))
      // Longueurs d'os : la main garde sa place tant que le bras peut l'atteindre
      for (let i = 0; i < 12; i++) {
        E.sub(S[f]).setLength(a).add(S[f])
        const gap = E.clone().sub(H)
        const err = gap.length() - b
        gap.normalize()
        E.addScaledVector(gap, -err * 0.8)
        H.addScaledVector(gap, err * 0.2)
      }
      E.sub(S[f]).setLength(a).add(S[f])
      H.sub(E).setLength(b).add(E)
      return { E, H }
    }
    const store = (f, { E, H }) => {
      const inv = chest[f].clone().invert()
      dE[f] = E.sub(E0[f]).applyQuaternion(inv)
      dH[f] = H.sub(H0[f]).applyQuaternion(inv)
    }
    const push = (f, steps) => {
      for (let i = 0; i < steps; i++) {
        const { E, H } = fit(f, dE[f], dH[f])
        const hits = probe(forward(aimArm(poses[f], sk, side, E, H), sk), side, margin, from)
        const inv = chest[f].clone().invert()
        let short = false
        for (const [key, v] of [['elbow', E], ['hand', H]]) {
          const min = reach[side]?.[key]
          if (!min) continue
          const at = v.clone().sub(base[f].P.get('chest')).applyQuaternion(inv)
          const out = side === 'L' ? 1 : -1
          const add = new Vector3(out * Math.max(0, min[0] - out * at.x), 0, Math.max(0, min[1] - at.z))
          if (add.length() < 2e-3) continue
          short = true
          v.add(add.multiplyScalar(0.6).applyQuaternion(chest[f]))
        }
        if (!hits.length && !short) return
        const move = { e: new Vector3(), h: new Vector3(), ed: 0, hd: 0 }
        for (const { depth, dir, along } of hits) {
          // Au bras : le coude. Entre coude et main : partagé, le coude d'abord
          const hw = along <= 1 ? 0 : Math.max(0, (along - 1.35) / 0.65)
          const ew = along <= 1 ? 1 : Math.min(1, 1.6 - 1.4 * (along - 1))
          if (ew * depth > move.ed) [move.ed, move.e] = [ew * depth, dir]
          if (hw * depth > move.hd) [move.hd, move.h] = [hw * depth, dir]
        }
        E.addScaledVector(move.e, Math.min(0.03, move.ed * 0.7))
        H.addScaledVector(move.h, Math.min(0.03, move.hd * 0.7))
        store(f, fit(f, E.sub(E0[f]).applyQuaternion(inv), H.sub(H0[f]).applyQuaternion(inv)))
      }
    }
    for (let round = 0; round < 6; round++) {
      source.forEach((_, f) => push(f, round ? 6 : 40))
      if (!dE.some((v) => v.lengthSq() > 1e-8) && !dH.some((v) => v.lengthSq() > 1e-8)) break
      dE = smoothed(clip.times, dE, loop)
      dH = smoothed(clip.times, dH, loop)
    }
    poses = poses.map((p, f) => {
      if (dE[f].length() < 5e-4 && dH[f].length() < 5e-4) return p
      const { E, H } = fit(f, dE[f], dH[f])
      return aimArm(p, sk, side, E, H)
    })
  }
  const rot = new Map(sk.filter((b) => clip.tracks.has(`${b.name}.rotation`)).map((b) => [b.name, new Float32Array(poses.length * 4)]))
  for (const [bone, out] of rot)
    poses.forEach((p, f) => {
      const q = p.rot.get(bone).clone()
      if (f && q.x * out[4 * f - 4] + q.y * out[4 * f - 3] + q.z * out[4 * f - 2] + q.w * out[4 * f - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      out.set(q.toArray(), 4 * f)
    })
  const after = clipDepth(gauge, { ...clip, tracks: new Map([...clip.tracks, ...[...rot].map(([b, v]) => [`${b}.rotation`, v])]) })
  if (poses.some((p, f) => p !== source[f])) {
    const bodyT = clip.tracks.get('body.translation')
    const times = Array.from(clip.times)
    removeAnimations(doc, [name])
    writeAnimation(doc, name, times, rot, bodyT ? Float32Array.from(bodyT) : null)
  }
  return { before, after }
}
