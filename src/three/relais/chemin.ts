/**
 * Tracé du parcours dans l'espace. La simulation reste sur une ligne (x) : ici, cette ligne se courbe.
 * Sections 1 et 2 droites ; la section 3 contourne la grande pagode, qui reste au centre du virage, et la caméra tourne autour.
 */
import * as THREE from 'three'

const DEG = Math.PI / 180
/** Virages : [début, fin, cap au début, cap à la fin]. Droit au pied du mur et devant le gong. */
const VIRAGES = [
  [96, 110, 0, 60],
  [121, 134, 60, 125],
] as const
const X0 = 92
const PAS = 0.125
const NB = 560

function capDe(x: number) {
  let c = 0
  for (const [a, b, from, to] of VIRAGES) {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
    if (u > 0) c = from + (to - from) * u * u * (3 - 2 * u)
  }
  return c * DEG
}
const PX = new Float64Array(NB + 1)
const PZ = new Float64Array(NB + 1)
PX[0] = X0
for (let i = 1; i <= NB; i++) {
  const c = capDe(X0 + (i - 0.5) * PAS)
  PX[i] = PX[i - 1] + Math.cos(c) * PAS
  PZ[i] = PZ[i - 1] - Math.sin(c) * PAS
}

/** Cap (rad, autour de y) à l'abscisse x : 0 = vers +x. */
export const cap = (x: number) => (x <= VIRAGES[0][0] ? 0 : capDe(x))

/** Point du parcours (x le long, y en hauteur, z vers la caméra) → espace. */
export function monde(x: number, y: number, z: number, out = new THREE.Vector3()) {
  if (x <= X0) return out.set(x, y, z)
  const c = cap(x)
  const u = Math.min(NB - 1e-6, (x - X0) / PAS)
  const i = Math.floor(u)
  const k = u - i
  return out.set(PX[i] + (PX[i + 1] - PX[i]) * k + Math.sin(c) * z, y, PZ[i] + (PZ[i + 1] - PZ[i]) * k + Math.cos(c) * z)
}

const at = new THREE.Vector3()
/** Inverse de `monde`, pour un point proche de l'abscisse `x`. */
export function aplat(v: THREE.Vector3, x: number, out = new THREE.Vector3()) {
  if (x < X0 - 6) return out.copy(v)
  const { x: vx, y: vy, z: vz } = v
  let z = 0
  for (let n = 0; n < 5; n++) {
    monde(x, 0, 0, at)
    const c = cap(x)
    const dx = vx - at.x
    const dz = vz - at.z
    x += dx * Math.cos(c) - dz * Math.sin(c)
    z = dx * Math.sin(c) + dz * Math.cos(c)
  }
  return out.set(x, vy, z)
}
