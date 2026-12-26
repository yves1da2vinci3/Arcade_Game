/**
 * Mains tenues pendant une prise à deux. Les clips sont montés sur deux corps de la taille de Blaze ; ici, chaque paume est posée
 * sur la peau de l'autre (surface.ts), à son point de prise (prises.ts), et bras et corps qui se traversent sont écartés, quelle que
 * soit la carrure des deux persos.
 */
import * as THREE from 'three'
import type { Tenue } from '../../game/chase/prises'
import { fitPalm, handRig, setHand, type HandRig } from './doigts'
import { depthIn, eachPoint, posed, skinOf, toSkin, type Posed, type Skin } from './surface'

const S = new THREE.Vector3()
const E = new THREE.Vector3()
const H = new THREE.Vector3()
const T = new THREE.Vector3()
const n = new THREE.Vector3()
const pole = new THREE.Vector3()
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const q = new THREE.Quaternion()
const w = new THREE.Quaternion()
const pw = new THREE.Quaternion()

/** Tourne un os (dans le monde) pour amener la direction `from` sur `to`. */
function aim(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  q.setFromUnitVectors(from.normalize(), to.normalize())
  bone.getWorldQuaternion(w).premultiply(q)
  bone.parent!.getWorldQuaternion(pw).invert()
  bone.quaternion.copy(pw.multiply(w))
  bone.updateWorldMatrix(false, true)
}

/** Amène la main `hand` vers `target` (monde) à deux os, le coude restant de son côté ; `k` : poids de 0 à 1. */
export function reachArm(rig: Pick<Holder, 'bones'>, hand: 'handL' | 'handR', target: THREE.Vector3, k: number, coude?: THREE.Vector3) {
  const side = hand.slice(-1)
  const sh = rig.bones[`sh${side}`]
  const el = rig.bones[`el${side}`]
  const h = rig.bones[hand]
  if (!sh || !el || !h || k <= 0.001) return
  sh.getWorldPosition(S)
  el.getWorldPosition(E)
  h.getWorldPosition(H)
  const la = S.distanceTo(E)
  const lb = E.distanceTo(H)
  T.copy(H).lerp(target, k)
  n.copy(T).sub(S)
  const d = Math.min(Math.max(n.length(), Math.abs(la - lb) + 1e-3), (la + lb) * 0.995)
  n.normalize()
  // `coude` : direction voulue du coude ; sinon il reste du côté où le geste le met
  pole.copy(E).sub(S)
  if (coude) pole.lerp(coude, k)
  pole.addScaledVector(n, -pole.dot(n))
  if (pole.lengthSq() < 1e-5) pole.set(0, -1, 0).addScaledVector(n, n.y)
  pole.normalize()
  const c = Math.min(1, Math.max(-1, (la * la + d * d - lb * lb) / (2 * la * d)))
  // Coude visé, puis avant-bras vers la main
  a.copy(E).sub(S)
  b.copy(n).multiplyScalar(la * c).addScaledVector(pole, la * Math.sqrt(1 - c * c))
  aim(sh, a, b)
  el.getWorldPosition(E)
  h.getWorldPosition(H)
  a.copy(H).sub(E)
  b.copy(S).addScaledVector(n, d).sub(E)
  aim(el, a, b)
}

const rise = (t: number, from: number, to: number) => {
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(1e-3, to - from)))
  return u * u * (3 - 2 * u)
}

interface Grip {
  p: THREE.Vector3
  n: THREE.Vector3
  /** Direction des doigts sur la peau, une fois choisie. */
  d: THREE.Vector3 | null
}

/** Un corps qui peut en tenir un autre : os, peau et mains. */
export interface Holder {
  bones: Record<string, THREE.Object3D>
  skin: Skin
  hands: Partial<Record<'L' | 'R', HandRig | null>>
  /** Rotations d'avant les corrections, rendues au mixeur à l'image suivante (il n'écrit un os que si sa valeur change). */
  undo: [THREE.Object3D, THREE.Quaternion][]
  /** Coude écarté autour de l'axe épaule-main (rad), lissé. */
  swing: { L: number; R: number }
  /** Prise en cours : point et sortie de la peau, attachés à l'os de l'autre (repère de l'os). Choisie au contact, elle ne glisse plus. */
  grip: { L: Grip | null; R: Grip | null }
  /** Pivot du poignet qui sort les doigts du corps de l'autre, lissé. */
  pivot: { L: THREE.Quaternion; R: THREE.Quaternion }
  /** Doigts tournés dans le plan de la paume (rad), lissé. */
  fan: { L: number; R: number }
  /** Correction montrée de chaque os, par-dessus la pose captée : elle suit la correction calculée sans à-coup. */
  fix: Map<THREE.Object3D, THREE.Quaternion>
  /** Décalage (m, monde) qui garde chaque main hors du corps de l'autre, lissé. */
  out: { L: THREE.Vector3; R: THREE.Vector3 }
}

/** Corps qui tient, à partir de son modèle. */
export function holderOf(root: THREE.Object3D, bones: Holder['bones']): Holder {
  const { skin, hands: pts } = skinOf(root)
  const hands = { L: handRig(bones, 'L'), R: handRig(bones, 'R') }
  for (const s of ['L', 'R'] as const) if (hands[s]) fitPalm(hands[s], pts[s])
  return { bones, skin, hands, undo: [], swing: { L: 0, R: 0 }, grip: { L: null, R: null }, pivot: { L: new THREE.Quaternion(), R: new THREE.Quaternion() }, fan: { L: 0, R: 0 }, fix: new Map(), out: { L: new THREE.Vector3(), R: new THREE.Vector3() } }
}

const LIMB = ['sh', 'el', 'hand'] as const
/** À appeler avant les corrections d'une image. */
export function keep(h: Holder) {
  if (h.undo.length) return
  for (const s of ['L', 'R']) for (const b of LIMB) if (h.bones[b + s]) h.undo.push([h.bones[b + s], h.bones[b + s].quaternion.clone()])
}
/** À appeler avant le mixeur. */
export function restore(h: Holder) {
  for (const [b, r] of h.undo) b.quaternion.copy(r)
  h.undo.length = 0
}

const at = new THREE.Vector3()
const nor = new THREE.Vector3()
/** À la fin des corrections d'une image : passe doucement de la correction montrée à celle qui vient d'être calculée. */
export function settle(h: Holder, dt: number, rate = 30) {
  const k = 1 - Math.exp(-dt * rate)
  for (const [b, clip] of h.undo) {
    q.copy(b.quaternion).multiply(w.copy(clip).invert())
    const f = h.fix.get(b)
    if (f) f.slerp(q, k)
    else h.fix.set(b, q.clone().slerp(w.identity(), 1 - k))
    b.quaternion.copy(h.fix.get(b)!).multiply(clip)
  }
  h.undo[0]?.[0].parent?.updateWorldMatrix(false, true)
}

const at2 = new THREE.Vector3()
const P = new THREE.Vector3()
const N = new THREE.Vector3()
const D = new THREE.Vector3()
const F = new THREE.Vector3()
const G = new THREE.Vector3()
const X = new THREE.Vector3()
const m1 = new THREE.Matrix4()
const m2 = new THREE.Matrix4()
const hq = new THREE.Quaternion()
const tq = new THREE.Quaternion()
const s0 = new THREE.Quaternion()
const e0 = new THREE.Quaternion()
const h0 = new THREE.Quaternion()
/** Pli du poignet permis (rad). */
const BEND = 1.15

/**
 * Pose la paume sur le point `at` (monde) d'une surface de sortie `normal` : poignet à bonne distance, paume contre la surface, doigts
 * dans le prolongement de l'avant-bras. `gap` : jeu entre la paume et la surface. `k` : poids de 0 à 1.
 */
export function layPalm(h: Holder, side: 'L' | 'R', at: THREE.Vector3, normal: THREE.Vector3, gap: number, k: number, body: Posed[] = [], dt = 1, limb: THREE.Vector3 | null = null, held: { d: THREE.Vector3 | null; bone: THREE.Object3D; rate: number } | null = null) {
  const rig = h.hands[side]
  const hand = h.bones['hand' + side]
  const el = h.bones['el' + side]
  if (!hand || !el || k <= 0.001) return
  if (!rig) return reachArm(h, `hand${side}`, F.copy(at).addScaledVector(normal, 0.05 + gap), k)
  const sh = h.bones['sh' + side]
  s0.copy(sh.quaternion)
  e0.copy(el.quaternion)
  h0.copy(hand.quaternion)
  // Avant-bras et main se règlent l'un sur l'autre : trois passes, puis fondu avec la pose du clip
  for (let pass = 0; pass < 3; pass++) {
    hand.getWorldPosition(D).sub(el.getWorldPosition(F)).normalize()
    // Doigts : l'avant-bras couché sur la surface, sans plier le poignet au-delà de BEND
    X.copy(D).addScaledVector(normal, -D.dot(normal))
    if (X.lengthSq() < 0.02) X.set(0, 1, 0).addScaledVector(normal, -normal.y)
    X.normalize()
    // Les doigts tournent dans le plan de la paume pour ne pas buter dans une autre partie du corps
    if (pass === 0) {
      let best = 0
      let least = Infinity
      for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
        at2.copy(X).applyAxisAngle(normal, a)
        // Autour d'un bras ou d'une jambe : les doigts en travers, pour se refermer dessus
        let cost = Math.abs(a) * 0.012 + (limb ? Math.abs(at2.dot(limb)) * 0.06 : 0)
        for (const r of [0.05, 0.1]) cost += Math.max(0, depthIn(body, at2.copy(X).applyAxisAngle(normal, a).multiplyScalar(r).add(at).addScaledVector(normal, 0.02), nor))
        if (cost < least) {
          least = cost
          best = a
        }
      }
      h.fan[side] += (best - h.fan[side]) * (1 - Math.exp(-dt * 5))
    }
    X.applyAxisAngle(normal, h.fan[side])
    // Direction gardée dans le repère de l'os tenu : la main ne tourne pas d'un coup quand l'avant-bras passe face à la surface
    if (held) {
      if (pass === 0) {
        held.bone.getWorldQuaternion(pw).invert()
        at2.copy(X).applyQuaternion(pw)
        if (held.d) held.d.lerp(at2, 1 - Math.exp(-dt * held.rate)).normalize()
        else held.d = at2.clone()
      }
      X.copy(held.d!).applyQuaternion(held.bone.getWorldQuaternion(pw))
      X.addScaledVector(normal, -X.dot(normal)).normalize()
    }
    const bend = D.angleTo(X)
    G.copy(normal).negate()
    if (bend > BEND) {
      q.setFromAxisAngle(F.crossVectors(X, D).normalize(), bend - BEND)
      X.applyQuaternion(q)
      G.applyQuaternion(q)
    }
    m1.makeBasis(X, G, F.crossVectors(X, G))
    m2.makeBasis(rig.dir, rig.normal, F.crossVectors(rig.dir, rig.normal))
    tq.setFromRotationMatrix(m1.multiply(m2.transpose()))
    // Poignet : la paume tombe sur le point
    F.copy(rig.palm).applyQuaternion(tq)
    F.negate().add(at).addScaledVector(normal, gap)
    reachArm(h, `hand${side}`, F, 1)
  }
  hand.parent!.getWorldQuaternion(pw).invert()
  hand.quaternion.copy(pw.multiply(tq))
  if (k < 0.999) {
    sh.quaternion.copy(s0.slerp(sh.quaternion, k))
    el.quaternion.copy(e0.slerp(el.quaternion, k))
    hand.quaternion.copy(h0.slerp(hand.quaternion, k))
  }
  sh.updateWorldMatrix(false, true)
}

const from = new THREE.Vector3()
/** De combien tourner le point de prise autour de l'os pour qu'il regarde l'épaule et soit à portée : le bras ne traverse pas le corps. */
function bestTurn(who: Holder, body: Posed[], os: string, p: THREE.Vector3, side: 'L' | 'R') {
  who.bones['sh' + side].getWorldPosition(S)
  const reach = S.distanceTo(who.bones['el' + side].getWorldPosition(E)) + E.distanceTo(who.bones['hand' + side].getWorldPosition(H))
  let best = 0
  let least = Infinity
  for (let i = -12; i <= 12; i++) {
    const a = (i / 12) * Math.PI
    if (!toSkin(body, os, at.copy(p), nor, a)) return 0
    from.copy(S).sub(at)
    const d = from.length()
    const cost = Math.abs(a) * 0.25 + Math.max(0, d - reach) * 6 + Math.max(0, 0.3 - from.dot(nor) / d) * 1.6
    if (cost < least) {
      least = cost
      best = a
    }
  }
  return best
}

/** Point de prise d'une main dans la pose du moment (monde), mis dans P et N. */
function findGrip(who: Holder, body: Posed[], os: string, main: 'handL' | 'handR', side: 'L' | 'R') {
  if (!toSkin(body, os, P, N, bestTurn(who, body, os, P, side))) N.copy(who.bones['el' + side].getWorldPosition(F)).sub(P).normalize()
  // Une cuisse ou un bras peut recouvrir ce point : on sort de tout le corps
  who.bones['sh' + side].getWorldPosition(S)
  const reach = 0.94 * (S.distanceTo(who.bones['el' + side].getWorldPosition(E)) + E.distanceTo(who.bones[main].getWorldPosition(H)))
  for (let i = 0; i < 6; i++) {
    // Trop loin pour le bras : on prend plus près, le long du corps
    const far = from.copy(P).sub(S).length() - reach
    if (far > 0) P.addScaledVector(from.normalize(), -far)
    const d = depthIn(body, P, nor)
    if (d < 0.004) break
    P.addScaledVector(nor, d)
    N.lerp(nor, 0.7).normalize()
  }
}

/** Mains de `who` sur la peau de `other`, à l'instant `t` de la prise. */
export function holdBody(who: Holder, other: Holder & { size: number }, tenues: Tenue[], t: number, dt: number) {
  const body = posed(other.skin, other.bones)
  for (const h of tenues) {
    const k = rise(t, h.w[0], h.w[1]) * (1 - rise(t, h.w[2], h.w[3]))
    const bone = other.bones[h.os]
    const side = h.main.slice(-1) as 'L' | 'R'
    if (k <= 0 || !bone) {
      who.grip[side] = null
      continue
    }
    const g = who.grip[side]
    // Cherchée pendant l'approche, puis tenue : elle ne suit plus que lentement les corps qui tournent
    bone.localToWorld(P.set(...h.at).multiplyScalar(other.size))
    findGrip(who, body, h.os, h.main, side)
    bone.worldToLocal(P)
    N.applyQuaternion(bone.getWorldQuaternion(pw).invert())
    if (!g) who.grip[side] = { p: P.clone(), n: N.clone(), d: null }
    else {
      const r = 1 - Math.exp(-dt * (t < h.w[1] ? 9 : 2.5))
      g.p.lerp(P, r)
      g.n.lerp(N, r).normalize()
    }
    const { p, n: sortie } = who.grip[side]!
    P.copy(p)
    bone.localToWorld(P)
    N.copy(sortie).applyQuaternion(bone.getWorldQuaternion(pw))
    // Toujours sur la peau, même si l'autre plie le corps
    const d = depthIn(body, P, nor)
    if (d > 0) P.addScaledVector(N, d)
    const b = /^(sh|el|leg|knee)/.test(h.os) ? body.find((x) => x.p.name === h.os) : null
    const limb = b ? b.p.u.clone().transformDirection(b.m) : null
    const held = { d: who.grip[side]!.d, bone, rate: t < h.w[1] ? 9 : 2.5 }
    layPalm(who, side, P.clone(), N.clone(), 0.014, k, body, dt, limb, held)
    who.grip[side]!.d = held.d
  }
}

const wrist = new THREE.Vector3()

/** Profondeur de l'avant-bras et du coude sous la peau de l'autre. */
function armDepth(who: Holder, body: Posed[], side: 'L' | 'R') {
  who.bones['el' + side].getWorldPosition(E)
  who.bones['hand' + side].getWorldPosition(H)
  let worst = 0
  for (const u of [0, 0.35, 0.7]) worst = Math.max(worst, depthIn(body, at.copy(E).lerp(H, u), nor) + 0.045)
  // Haut du bras : l'épaule elle-même ne bouge pas, on regarde à partir du milieu
  who.bones['sh' + side].getWorldPosition(S)
  for (const u of [0.45, 0.75]) worst = Math.max(worst, depthIn(body, at.copy(S).lerp(E, u), nor) + 0.05)
  return worst
}
/** Fait tourner le coude autour de l'axe épaule-main, main en place. */
function swivel(who: Holder, side: 'L' | 'R', angle: number) {
  const sh = who.bones['sh' + side]
  const hand = who.bones['hand' + side]
  sh.getWorldPosition(S)
  hand.getWorldPosition(H)
  hand.getWorldQuaternion(hq)
  q.setFromAxisAngle(n.copy(H).sub(S).normalize(), angle)
  sh.getWorldQuaternion(w).premultiply(q)
  sh.parent!.getWorldQuaternion(pw).invert()
  sh.quaternion.copy(pw.multiply(w))
  sh.updateWorldMatrix(false, true)
  hand.parent!.getWorldQuaternion(pw).invert()
  hand.quaternion.copy(pw.multiply(hq))
  hand.updateWorldMatrix(false, true)
}

/**
 * Sort les bras de `who` du corps de `other` : la main repoussée sur la peau, puis le coude écarté du plus petit angle qui dégage
 * l'avant-bras. `only` : os de l'autre pris en compte.
 */
export function clearArms(who: Holder, other: Holder, dt: number, only?: (n: string) => boolean) {
  const body = posed(other.skin, other.bones, only)
  for (const side of ['L', 'R'] as const) {
    const hand = who.bones['hand' + side]
    if (!hand) continue
    const rig = who.hands[side]
    for (let pass = 0; pass < 7 && !who.grip[side]; pass++) {
      // Dos de la main, paume et phalanges
      let worst = 0
      hand.getWorldPosition(wrist)
      for (let i = 0; i < 4; i++) {
        if (!rig || i === 0) at.copy(wrist)
        else {
          at.copy(rig.palm).multiplyScalar(i === 1 ? 1 : i === 2 ? 1.4 : 0.6)
          hand.localToWorld(at)
        }
        const d = depthIn(body, at, nor) + (i === 0 ? 0.04 : 0.01)
        if (d > worst) {
          worst = d
          N.copy(nor)
        }
      }
      if (worst < 0.003) break
      hand.getWorldQuaternion(tq)
      reachArm(who, `hand${side}`, F.copy(wrist).addScaledVector(N, worst), 1)
      hand.parent!.getWorldQuaternion(pw).invert()
      hand.quaternion.copy(pw.multiply(tq))
      hand.updateWorldMatrix(false, true)
    }
    // Coude : on cherche autour de l'angle de l'image d'avant
    let best = 0
    let least = Infinity
    let turned = 0
    for (let i = 0; i <= 8; i++)
      for (const s of i ? [1, -1] : [1]) {
        const a0 = i * s * 0.2
        swivel(who, side, a0 - turned)
        turned = a0
        const cost = armDepth(who, body, side) + Math.abs(a0) * 0.012 + Math.abs(a0 - who.swing[side]) * 0.03
        if (cost < least) {
          least = cost
          best = a0
        }
      }
    who.swing[side] += (best - who.swing[side]) * (1 - Math.exp(-dt * 11))
    swivel(who, side, who.swing[side] - turned)
  }
}

const tip = new THREE.Vector3()
/** Doigts posés : chaque main se ferme jusqu'à toucher la peau de l'autre, le pouce à part. */
export function wrapFingers(who: Holder, other: Holder, side: 'L' | 'R', max: number, k: number) {
  const h = who.hands[side]
  if (!h) return
  const body = posed(other.skin, other.bones)
  const old = [h.curl, h.spread, h.thumb]
  const close = (thumb: boolean) => {
    let c = thumb ? -1.5 : -0.7
    for (; c < max; c += 0.1) {
      if (thumb) setHand(h, h.curl, h.spread, 1, c + 0.1)
      else setHand(h, c + 0.1, 0.3, 1, h.thumb)
      h.hand.updateWorldMatrix(false, true)
      let deep = 0
      let n = 0
      for (const d of h.digits) {
        if (d.thumb !== thumb) continue
        n++
        // Bout du doigt et dernière articulation, à une demi-épaisseur de doigt de la peau
        d.bones[2].localToWorld(tip.copy(d.bones[2].position).multiplyScalar(0.7))
        deep = Math.max(deep, depthIn(body, tip, nor) + 0.015, depthIn(body, d.bones[2].getWorldPosition(tip), nor) + 0.015, depthIn(body, d.bones[1].getWorldPosition(tip), nor) + 0.012)
      }
      if (!n || deep > 0.004) break
    }
    return c
  }
  const thumb0 = close(true)
  const curl = close(false)
  ;[h.curl, h.spread, h.thumb] = old
  setHand(h, curl, 0.3, k, thumb0)
  h.hand.updateWorldMatrix(false, true)
  // Doigts encore dans le corps, même ouverts : la main pivote au poignet pour les sortir
  const hand = h.hand
  const start = hand.quaternion.clone()
  let turned = 0
  for (let pass = 0; pass < 6 && turned < 1.1; pass++) {
    let worst = 0.004
    for (const d of h.digits)
      for (const u of [0, 0.8]) {
        d.bones[2].localToWorld(tip.copy(d.bones[2].position).multiplyScalar(u))
        const x = depthIn(body, tip, nor) + (d.thumb ? 0.004 : 0.01)
        if (x <= worst) continue
        worst = x
        P.copy(tip)
        N.copy(nor)
      }
    X.crossVectors(D.copy(P).sub(hand.getWorldPosition(H)), N)
    const lever = X.length()
    if (worst <= 0.004 || lever < 0.03) break
    const a = Math.min(0.35, worst / lever)
    turned += a
    hand.getWorldQuaternion(hq).premultiply(q.setFromAxisAngle(X.normalize(), a))
    hand.parent!.getWorldQuaternion(pw).invert()
    hand.quaternion.copy(pw.multiply(hq))
    hand.updateWorldMatrix(false, true)
  }
  q.copy(start).invert().multiply(hand.quaternion)
  who.pivot[side].slerp(q, k)
  hand.quaternion.copy(start).multiply(who.pivot[side])
  hand.updateWorldMatrix(false, true)
}

const TRUNK = ['body', 'torso', 'chest', 'head']
const THIGHS = ['legL', 'legR']

/**
 * Distance (m, au plus `max`) dont `a` doit reculer selon `dir` pour sortir du corps de `b`, avec `gap` entre les deux bustes.
 * `shins` : au sol, épaules de l'un et tibias de l'autre comptent aussi.
 */
export function backOff(a: Holder, b: Holder, dir: THREE.Vector3, gap: number, max: number, shins = false) {
  const pts: { p: THREE.Vector3; slack: number }[] = []
  // Cuisses : elles se croisent en courant, on tolère un frottement
  eachPoint(a.skin, a.bones, shins ? [...TRUNK, 'shL', 'shR'] : [...TRUNK, ...THIGHS], (p, name) => pts.push({ p: p.clone(), slack: name.startsWith('leg') ? 0.05 : 0.01 - gap }))
  const body = posed(b.skin, b.bones, (n) => TRUNK.includes(n) || THIGHS.includes(n) || (shins && n.startsWith('knee')))
  let s = 0
  for (const { p, slack } of pts) while (s < max && depthIn(body, at.copy(p).addScaledVector(dir, s), nor) > slack) s += 0.015
  return s
}

const deep = new THREE.Vector3()
/** Dernière sécurité, une fois les mains montrées : chaque main encore sous la peau de l'autre en sort d'un bloc, sans à-coup. */
export function surfaceHands(who: Holder, other: Holder, dt: number, only?: 'L' | 'R') {
  const body = posed(other.skin, other.bones)
  for (const side of only ? [only] : (['L', 'R'] as const)) {
    const hand = who.bones['hand' + side]
    const rig = who.hands[side]
    if (!hand || !rig) continue
    const out = who.out[side]
    const start = hand.getWorldPosition(wrist).clone()
    const goal = new THREE.Vector3()
    // Points de la main par rapport au poignet, avec leur demi-épaisseur
    const pts: [THREE.Vector3, number][] = [[new THREE.Vector3(), 0.03], [hand.localToWorld(at.copy(rig.palm).multiplyScalar(0.7)).clone().sub(start), 0.022], [hand.localToWorld(at.copy(rig.palm)).clone().sub(start), 0.015]]
    for (const d of rig.digits) for (const u of [0, 0.7]) pts.push([d.bones[2].localToWorld(at.copy(d.bones[2].position).multiplyScalar(u)).clone().sub(start), 0.013])
    for (let pass = 0; pass < 6; pass++) {
      let worst = 0.002
      for (const [p, r] of pts) {
        const d = depthIn(body, at.copy(start).add(goal).add(p), nor) + r
        if (d <= worst) continue
        worst = d
        deep.copy(nor)
      }
      if (worst <= 0.002) break
      goal.addScaledVector(deep, worst)
    }
    if (goal.length() > 0.14) goal.setLength(0.14)
    out.lerp(goal, 1 - Math.exp(-dt * (goal.length() > out.length() ? 60 : 6)))
    if (out.lengthSq() < 1e-6) continue
    hand.getWorldQuaternion(tq)
    reachArm(who, `hand${side}`, F.copy(start).add(out), 1)
    hand.parent!.getWorldQuaternion(pw).invert()
    hand.quaternion.copy(pw.multiply(tq))
    hand.updateWorldMatrix(false, true)
  }
}
