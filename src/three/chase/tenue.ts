/**
 * Mains tenues pendant une prise à deux. Les clips sont montés sur deux corps de la taille de Blaze ; ici, chaque main est ramenée
 * sur son point du corps de l'autre (prises.ts), quelle que soit la carrure des deux persos.
 */
import * as THREE from 'three'
import type { Tenue } from '../../game/chase/prises'
import type { ChaseRig } from './chaseRig'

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
export function reachArm(rig: Pick<ChaseRig, 'bones'>, hand: 'handL' | 'handR', target: THREE.Vector3, k: number) {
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
  pole.copy(E).sub(S)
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
const P = new THREE.Vector3()

/** Mains de `who` sur `other`, à l'instant `t` de la prise. */
export function holdBody(who: ChaseRig, other: ChaseRig, tenues: Tenue[], t: number) {
  for (const h of tenues) {
    const k = rise(t, h.w[0], h.w[1]) * (1 - rise(t, h.w[2], h.w[3]))
    const bone = other.bones[h.os]
    if (k <= 0 || !bone) continue
    P.set(...h.at).multiplyScalar(other.size)
    reachArm(who, h.main, bone.localToWorld(P), k)
  }
}
