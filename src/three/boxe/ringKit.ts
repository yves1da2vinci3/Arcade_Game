/**
 * Pièces des rings de Boxe Royale, montées dans un `Kit`, repère du ring : tapis à y = 0, sol à −RING.height.
 * Coins vus de la caméra : gauche (−, −), fond (+, −), droite (+, +), devant (−, +). Les côtés visibles sont
 * x = −RING.half (à gauche) et z = +RING.half (à droite).
 */
import type { Kit } from '../commun/kit'
import { RING } from './ringSize'

/** Orientation d'un objet posé en (x, z), tourné vers le centre du ring. */
export const facing = (x: number, z: number) => Math.atan2(-x, -z)

export const P = RING.postAt
export const H = RING.half
export const F = -RING.height
export const LEFT: [number, number] = [-1, -1]
export const BACK: [number, number] = [1, -1]
export const RIGHT: [number, number] = [1, 1]
export const FRONT: [number, number] = [-1, 1]

/** Dessine une face de l'estrade dans son repère : x le long du côté, z vers l'extérieur, origine au bord du tapis. */
export function eachSide(k: Kit, fn: (side: number) => void) {
  // 0 : droite de l'écran (z = +H), 1 : fond droit, 2 : fond gauche, 3 : gauche de l'écran (x = −H)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    k.at([Math.sin(a) * H, 0, Math.cos(a) * H], a, () => fn(i))
  }
}

/** Coussin de coin, tourné vers le centre du ring. */
export function pad(k: Kit, [sx, sz]: [number, number], color: string, o: { mat?: string; w?: number; y0?: number; y1?: number } = {}) {
  const w = o.w ?? 0.3
  const y0 = o.y0 ?? 0.3
  const y1 = o.y1 ?? 1.5
  k.at([sx * (P - 0.1), y0, sz * (P - 0.1)], Math.atan2(-sx, -sz), () => {
    k.slab(o.mat ?? 'pad', 0, 0, 0, w, y1 - y0, 0.2, { color, bevel: 0.05 })
  })
}

/** Poteau extérieur et ses tendeurs vers le coussin, un par corde. */
export function tiedPost(k: Kit, [sx, sz]: [number, number], ropes: number[], o: { color: string; mat?: string; h?: number; r?: number; gap?: number; square?: boolean; tie: string; y0?: number }) {
  const d = P + (o.gap ?? 0.42)
  const h = o.h ?? 1.75
  const y0 = o.y0 ?? F
  k.bar(o.mat ?? 'pad', [sx * d, y0, sz * d], [sx * d, h, sz * d], o.r ?? 0.11, { color: o.color, seg: 16, square: o.square })
  for (const y of ropes) {
    const a: [number, number, number] = [sx * (d - 0.06), y, sz * (d - 0.06)]
    const b: [number, number, number] = [sx * (P + 0.02), y, sz * (P + 0.02)]
    k.bar('steel', a, b, 0.022, { color: '#8d8f96' })
    k.bar('pad', [a[0] * 0.75 + b[0] * 0.25, y, a[2] * 0.75 + b[2] * 0.25], [a[0] * 0.25 + b[0] * 0.75, y, a[2] * 0.25 + b[2] * 0.75], 0.045, { color: o.tie, seg: 10 })
  }
}

/** Tabouret de coin. */
export function stool(k: Kit, x: number, y: number, z: number, o: { top: string; leg: string; square?: boolean; h?: number; mat?: string }) {
  const h = o.h ?? 0.62
  const m = o.mat ?? 'wood'
  if (o.square) k.slab(m, x, y + h - 0.07, z, 0.5, 0.07, 0.5, { color: o.top, bevel: 0.015 })
  else k.cyl(m, x, y + h - 0.035, z, 0.23, 0.07, { color: o.top, seg: 18 })
  const t = o.square ? 0.19 : 0.12
  const b = o.square ? 0.21 : 0.2
  for (const a of [-1, 1])
    for (const c of [-1, 1]) {
      k.bar(m, [x + a * b, y, z + c * b], [x + a * t, y + h - 0.06, z + c * t], 0.024, { color: o.leg, square: o.square })
      if (a < 0) k.bar(m, [x - b * 0.9, y + h * 0.35, z + c * b * 0.9], [x + b * 0.9, y + h * 0.35, z + c * b * 0.9], 0.016, { color: o.leg })
      else k.bar(m, [x + c * b * 0.9, y + h * 0.35, z - b * 0.9], [x + c * b * 0.9, y + h * 0.35, z + b * 0.9], 0.016, { color: o.leg })
    }
}

/** Escalier droit : du bord de l'estrade (repère de `eachSide`) vers l'extérieur. */
export function steps(k: Kit, mat: string, u: number, o: { w: number; n: number; depth: number; color: string; side?: string; rail?: string; open?: boolean }) {
  const run = o.depth / o.n
  const rise = RING.height / (o.n + 1)
  for (let i = 0; i < o.n; i++) {
    const top = -rise * (i + 1)
    if (o.open) k.slab(mat, u, top - 0.06, run * (i + 0.5), o.w, 0.06, run * 0.92, { color: o.color, uv: 0.8, bevel: 0.01 })
    else k.slab(mat, u, F, run * (i + 0.5), o.w, top - F, run, { color: o.color, uv: 0.9, bevel: 0.015, shift: i * 0.21 })
  }
  if (o.side)
    for (const s of [-1, 1]) {
      const x = u + s * (o.w / 2 + 0.07)
      if (o.open) {
        k.bar(mat, [x, -rise * 0.6, 0], [x, F + 0.04, o.depth + 0.1], 0.06, { square: true, color: o.side })
      } else {
        k.profile(mat, [[0, F], [0, -rise * 0.35], [o.depth * 0.12, -rise * 0.35], [o.depth * 1.02, F + rise * 0.9], [o.depth * 1.12, F + rise * 0.9], [o.depth * 1.12, F]], 0.16, [x, 0, 0], 0, { color: o.side, uv: 1 })
      }
    }
}

/** Lanterne de laiton à verre allumé (matières `brass`, `lamp`), suspendue au point donné. */
export function brassLamp(k: Kit, x: number, y: number, z: number, s = 1) {
  k.cyl('lamp', x, y - 0.3 * s, z, 0.1 * s, 0.3 * s, { seg: 8, r2: 0.13 * s })
  k.cyl('brass', x, y - 0.1 * s, z, 0.18 * s, 0.1 * s, { seg: 8, r2: 0.05 * s })
  k.cyl('brass', x, y - 0.48 * s, z, 0.07 * s, 0.07 * s, { seg: 8, r2: 0.13 * s })
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4
    k.bar('brass', [x + Math.cos(a) * 0.15 * s, y - 0.14 * s, z + Math.sin(a) * 0.15 * s], [x + Math.cos(a) * 0.12 * s, y - 0.46 * s, z + Math.sin(a) * 0.12 * s], 0.014 * s)
  }
  k.bar('brass', [x, y - 0.06 * s, z], [x, y + 0.02, z], 0.015)
}
