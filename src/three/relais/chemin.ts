/**
 * Tracé du parcours dans l'espace. La simulation reste sur une ligne (x) : ici, cette ligne se courbe.
 * Les sections 1 à 3 partagent une île ; chaque autre section a la sienne, loin des autres. Les zones en 2D sont toujours droites.
 */
import * as THREE from 'three'
import { ile, sectionDe } from '../../game/relais/level'

const DEG = Math.PI / 180
const PAS = 0.125

/** Virage : [début, fin, cap au début, cap à la fin]. */
type Virage = readonly [number, number, number, number]
interface Trace {
  x0: number
  nb: number
  virages: readonly Virage[]
  px: Float64Array
  pz: Float64Array
}

function capDe(virages: readonly Virage[], x: number) {
  let c = 0
  for (const [a, b, from, to] of virages) {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
    if (u > 0) c = from + (to - from) * u * u * (3 - 2 * u)
  }
  return c * DEG
}
function tracer(x0: number, x1: number, ox: number, oz: number, virages: readonly Virage[]): Trace {
  const nb = Math.round((x1 - x0) / PAS)
  const px = new Float64Array(nb + 1)
  const pz = new Float64Array(nb + 1)
  px[0] = ox
  pz[0] = oz
  for (let i = 1; i <= nb; i++) {
    const c = capDe(virages, x0 + (i - 0.5) * PAS)
    px[i] = px[i - 1] + Math.cos(c) * PAS
    pz[i] = pz[i - 1] - Math.sin(c) * PAS
  }
  return { x0, nb, virages, px, pz }
}

/** Par île (rang de section, 0 pour les trois premières). Droit au pied des murs, sous les portiques et devant le gong. */
const TRACES: Record<number, Trace> = {
  0: tracer(92, 170, 92, 0, [[96, 110, 0, 60], [121, 134, 60, 125]]),
  3: tracer(170, 270, 0, -400, [[202, 246, 0, 170]]),
  4: tracer(270, 370, 0, -800, []),
  5: tracer(370, 470, 0, -1200, [[413.5, 424.5, 0, 50]]),
  6: tracer(470, 570, 0, -1600, [[509.5, 518.5, 0, 45]]),
  7: tracer(570, 670, 0, -2000, []),
  8: tracer(670, 790, 0, -2400, [[713.5, 726, 0, 60]]),
}
const trace = (x: number) => TRACES[ile(sectionDe(x))]

/** Cap (rad, autour de y) à l'abscisse x : 0 = vers +x. */
export const cap = (x: number) => capDe(trace(x).virages, x)

/** Point du parcours (x le long, y en hauteur, z vers la caméra) → espace. */
export function monde(x: number, y: number, z: number, out = new THREE.Vector3()) {
  const t = trace(x)
  if (t === TRACES[0] && x <= t.x0) return out.set(x, y, z)
  const c = capDe(t.virages, x)
  const u = Math.max(0, Math.min(t.nb - 1e-6, (x - t.x0) / PAS))
  const i = Math.floor(u)
  const k = u - i
  return out.set(t.px[i] + (t.px[i + 1] - t.px[i]) * k + Math.sin(c) * z, y, t.pz[i] + (t.pz[i + 1] - t.pz[i]) * k + Math.cos(c) * z)
}

const at = new THREE.Vector3()
/** Inverse de `monde`, pour un point proche de l'abscisse `x`. */
export function aplat(v: THREE.Vector3, x: number, out = new THREE.Vector3()) {
  if (x < TRACES[0].x0 - 6) return out.copy(v)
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
