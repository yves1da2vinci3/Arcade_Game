/** Gradins : marches, allées, garde-corps, et leur public assis. Repère local : le premier rang regarde vers +z. */
import { rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import type { Fan } from '../../commun/scenery'

export interface Stand {
  /** Milieu du bord avant, orientation du public (0 : vers +z), largeur, nombre de rangs. */
  x: number
  z: number
  ry: number
  w: number
  rows: number
  /** Allées (escaliers) : positions le long du gradin. */
  aisles?: number[]
  /** Hauteur du premier rang. */
  y0?: number
}
const DEPTH = 0.82
const RISE = 0.4
const AISLE = 1.1

const world = (s: Stand, u: number, v: number): [number, number] => [s.x + u * Math.cos(s.ry) + v * Math.sin(s.ry), s.z - u * Math.sin(s.ry) + v * Math.cos(s.ry)]

export function drawStand(k: Kit, s: Stand, o: { step?: string; rail?: string; seat?: string; stairs?: string; flank?: string } = {}) {
  const y0 = s.y0 ?? 0.35
  const rail = { color: o.rail ?? '#23252b', r: 0.024 }
  k.at([s.x, 0, s.z], s.ry, () => {
    for (let i = 0; i < s.rows; i++) {
      const h = y0 + i * RISE
      k.slab('stand', 0, 0, -DEPTH * (i + 0.5), s.w, h, DEPTH, { uv: 2.5, color: o.step ?? '#565862', ao: i ? 0 : 0.4 })
      // Assises, coupées par les allées
      const cuts = [-s.w / 2, ...(s.aisles ?? []).flatMap((a) => [a - AISLE / 2, a + AISLE / 2]), s.w / 2]
      for (let c = 0; c < cuts.length; c += 2) {
        const len = cuts[c + 1] - cuts[c]
        if (len > 0.3) k.slab('seat', (cuts[c] + cuts[c + 1]) / 2, h, -DEPTH * (i + 0.62), len - 0.1, 0.07, 0.36, { color: o.seat ?? '#33363f', bevel: 0.015 })
      }
      // Demi-marches des allées
      for (const a of s.aisles ?? []) k.slab('stand', a, 0, -DEPTH * i + 0.14, AISLE, h - RISE / 2, 0.3, { uv: 2.5, color: o.stairs ?? '#7b7e88' })
    }
    const L = DEPTH * s.rows
    const top = y0 + (s.rows - 1) * RISE
    // Flancs et garde-corps
    for (const e of [-1, 1]) {
      const x = (e * s.w) / 2
      k.profile('stand', [[0, 0], [0, y0 + 0.05], [-L, top + 0.1], [-L, 0]].map(([a, b]) => [a, b] as [number, number]), 0.1, [x, 0, 0], 0, { color: o.flank ?? '#2f3138', uv: 2 })
      for (let i = 0; i <= s.rows; i += 1) {
        const y = Math.min(top, y0 + i * RISE)
        k.bar('rail', [x, y, -DEPTH * i], [x, y + 0.95, -DEPTH * i], 0.018, rail)
      }
      for (const dy of [0.95, 0.5]) k.bar('rail', [x, y0 + dy, 0], [x, top + dy + RISE * 0.9, -L], 0.024, rail)
    }
    k.railing('rail', [-s.w / 2, top, -L], [s.w / 2, top, -L], { h: 0.95, every: 1.6, rails: 2, ...rail })
    for (const a of s.aisles ?? []) {
      for (let i = 1; i < s.rows; i += 2) k.bar('rail', [a, y0 + (i - 1) * RISE, -DEPTH * i], [a, y0 + (i - 1) * RISE + 0.95, -DEPTH * i], 0.016, rail)
      k.bar('rail', [a, y0 + 0.95, -DEPTH], [a, top + 0.75, -L + DEPTH], 0.022, rail)
    }
  })
}

/** Public assis : la silhouette debout s'enfonce dans l'assise jusqu'aux hanches. */
export function standFans(stands: Stand[], seed: number, empty = 0.1, step = 0.56): Fan[] {
  const R = rng(seed)
  const out: Fan[] = []
  for (const s of stands)
    for (let i = 0; i < s.rows; i++)
      for (let u = -s.w / 2 + 0.4; u < s.w / 2 - 0.3; u += step) {
        if (R() < empty || s.aisles?.some((a) => Math.abs(a - u) < AISLE / 2 + 0.22)) continue
        const [x, z] = world(s, u + (R() - 0.5) * 0.1, -DEPTH * (i + 0.58))
        out.push({ x, y: (s.y0 ?? 0.35) + i * RISE - 0.5, z, rot: s.ry + (R() - 0.5) * 0.3, up: R() < 0.3, s: 0.92 + R() * 0.14 })
      }
  return out
}
