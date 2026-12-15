/**
 * Toit de la ville (docs/ref/dodge-arena-toit.jpg) : terrain de basket peint sur le goudron d'un immeuble de brique,
 * grillages, climatiseurs, escaliers de secours, quartier aux fenêtres allumées et horizon au crépuscule.
 */
import { useMemo } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { VIEW_YAW } from '../../../game/dodge/view'
import { rng } from '../../chase/envKit'
import type { Kit } from '../../chase/kit'
import { concrete, masonry, metal, speck } from '../../chase/paint'
import { BASE_MATS, FENCE_MAT, barrel, crateBox } from '../../chase/props'
import { Fans, Floor, Horizon, KeyLight, type Fan, type FloorPen } from '../../chase/scenery'
import { Static, type MatDef } from '../../chase/Static'
import { useDodge } from '../context'
import { COVER_MATS, acUnit, ventBox } from '../coverKit'
import { D, W, arc, basketHalf, campBand } from './court'

const RED = '#a5303a'
const BLUE = '#34679f'
/** Bords du toit, et niveau de la rue. */
const X0 = -15.4
const X1 = 17.2
const Z0 = -11.6
const Z1 = 9.6
const STREET = -26

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  paintedMetal: COVER_MATS.paintedMetal,
  fan: COVER_MATS.fan,
  fence: FENCE_MAT,
  brick: { paint: masonry([232, 206, 196], 14), bump: 0.7, rough: 0.95 },
  stone: { paint: concrete('#c9c2b8', { streaks: 6 }), bump: 0.5, rough: 0.95 },
  roof: { paint: concrete('#b9b4b2'), rough: 0.95 },
  flat: { rough: 0.9 },
  iron: { paint: metal(0.5), size: 256, rough: 0.7, metal: 0.2 },
  cable: { rough: 0.6 },
  lit: { emissive: '#ffc46a', color: '#ffc46a', glow: 1.15, noShadow: true },
  lit2: { emissive: '#ffe2a0', color: '#ffe2a0', glow: 0.8, noShadow: true },
  pane: { rough: 0.25, metal: 0.2 },
  red: { emissive: '#ff4a3a', color: '#ff4a3a', glow: 2.5 },
}

/** Goudron usé : plaques, fissures, flaques sèches ; tracé de basket et bordures de camp. */
function paintRoof(p: FloorPen) {
  const { g, m, s, px, rect, line, rnd } = p
  g.fillStyle = '#5c5858'
  g.fillRect(0, 0, s, s)
  const blot = (x: number, z: number, r: number, c: string) => {
    const k = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), r * m)
    k.addColorStop(0, c)
    k.addColorStop(0.7, c.replace(/[\d.]+\)$/, (a) => `${parseFloat(a) * 0.6})`))
    k.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = k
    g.fillRect(px(x - r), px(z - r), r * 2 * m, r * 2 * m)
  }
  for (let i = 0; i < 90; i++) blot(rnd(-18, 18), rnd(-18, 18), rnd(0.8, 3.4), i % 3 ? `rgba(22,18,20,${rnd(0.08, 0.3)})` : `rgba(150,138,132,${rnd(0.05, 0.16)})`)
  // Lés de bitume
  for (let z = -18; z < 18; z += 2.1) {
    g.fillStyle = 'rgba(18,14,16,0.3)'
    rect(-18, z, 18, z + 0.04)
  }
  campBand(p, W, D, W + 0.85, D + 0.85, RED, BLUE)
  const white = 'rgba(232,226,218,0.9)'
  basketHalf(p, -1, { key: RED, line: white })
  basketHalf(p, 1, { key: BLUE, line: white })
  // Rond central bicolore
  for (const [c, a] of [[RED, Math.PI / 2], [BLUE, -Math.PI / 2]] as const) {
    g.fillStyle = c
    g.beginPath()
    g.arc(px(0), px(0), 2 * m, a, a + Math.PI)
    g.fill()
  }
  arc(p, 0, 0, 2, 0, Math.PI * 2, 0.11, white)
  line([[0, -D], [0, D]], 0.11, white)
  line([[-W, -D], [W, -D], [W, D], [-W, D]], 0.1, white, true)
  const o = 0.85
  line([[-W - o, -D - o], [W + o, -D - o], [W + o, D + o], [-W - o, D + o]], 0.1, white, true)
  // Usure par-dessus la peinture : éclats, fissures, taches d'eau
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(62,57,58,${rnd(0.15, 0.6)})`
    const w = rnd(1, 7)
    g.fillRect(rnd(0, s), rnd(0, s), w, rnd(1, 4))
  }
  for (let i = 0; i < 34; i++) blot(rnd(-13, 13), rnd(-8, 8), rnd(0.5, 1.8), `rgba(24,20,24,${rnd(0.12, 0.32)})`)
  for (let i = 0; i < 46; i++) {
    let x = rnd(-17, 17)
    let z = rnd(-13, 13)
    let a = rnd(0, 6.28)
    const pts: [number, number][] = [[x, z]]
    for (let k = 0; k < rnd(5, 16); k++) {
      a += rnd(-0.7, 0.7)
      x += Math.cos(a) * 0.32
      z += Math.sin(a) * 0.32
      pts.push([x, z])
    }
    line(pts, 0.03, 'rgba(16,12,14,0.6)')
  }
  speck(g, s, 9000, 0.12)
}

/** Grillage : poteaux, lisses, mailles, sur un muret. */
function meshFence(k: Kit, a: [number, number], b: [number, number], y: number, h: number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ry = -Math.atan2(b[1] - a[1], b[0] - a[0])
  k.at([(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], ry, () => {
    k.decal('fence', 0, h / 2, 0, L, h, { uv: 1.1, color: '#8d8a8c' })
    const n = Math.max(1, Math.round(L / 2.6))
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n
      k.bar('iron', [x, -0.1, 0], [x, h + 0.06, 0], 0.05, { color: '#6d6c70' })
      k.sphere('iron', x, h + 0.08, 0, 0.06, { seg: 8, color: '#7b7a7e' })
    }
    for (const t of [0.03, h]) k.bar('iron', [-L / 2, t, 0], [L / 2, t, 0], 0.028, { color: '#6d6c70' })
  })
}

/** Muret de pierre du bord du toit. */
function parapet(k: Kit, a: [number, number], b: [number, number], h = 0.62) {
  const x = Math.abs(b[0] - a[0])
  const z = Math.abs(b[1] - a[1])
  const c: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  k.slab('stone', c[0], 0, c[1], Math.max(0.42, x), h - 0.08, Math.max(0.42, z), { uv: 2.5, color: '#9c948e', ao: 0.35 })
  k.slab('stone', c[0], h - 0.1, c[1], Math.max(0.6, x + 0.18), 0.12, Math.max(0.6, z + 0.18), { uv: 2.5, color: '#b7aea6', bevel: 0.02 })
}

/** Escalier ou palier métallique : marches, limons, rampes. `dir` : sens de la descente (local +z). */
function ironStairs(k: Kit, x: number, z: number, ry: number, y0: number, n: number, w = 1.5) {
  k.at([x, y0, z], ry, () => {
    const c = '#57555b'
    const [dz, dy] = [0.3, 0.24]
    for (let i = 0; i < n; i++) k.slab('iron', 0, -dy * (i + 1), dz * (i + 0.5), w, 0.05, dz, { color: c })
    for (const s of [-1, 1]) {
      const e = (s * w) / 2
      k.bar('iron', [e, -0.05, 0], [e, -dy * n - 0.05, dz * n], 0.07, { square: true, color: '#45434a' })
      for (const h of [0.55, 1]) k.bar('iron', [e, h, 0], [e, h - dy * n, dz * n], 0.026, { color: '#45434a' })
      for (let i = 0; i <= n; i += 2) k.bar('iron', [e, -dy * i, dz * i], [e, 1 - dy * i, dz * i], 0.02, { color: '#45434a' })
    }
  })
}

/** Château d'eau : cuve de bois cerclée, toit conique, pieds contreventés. */
function waterTower(k: Kit, x: number, y: number, z: number, s = 1) {
  k.at([x, y, z], 0.4, () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        k.bar('iron', [a * 1.35, 0, b * 1.35], [a * 0.95, 3, b * 0.95], 0.08, { square: true, color: '#4a3a36' })
        k.bar('iron', [a * 1.35, 0.3, b * 1.35], [-a * 1, 2.8, b * 1], 0.035, { color: '#4a3a36' })
        k.bar('iron', [a * 1.35, 0.3, b * 1.35], [a * 1, 2.8, -b * 1], 0.035, { color: '#4a3a36' })
      }
    k.slab('wood', 0, 3, 0, 3, 0.14, 3, { color: '#5d4636' })
    k.cyl('wood', 0, 4.4, 0, 1.4, 2.6, { seg: 22, r2: 1.32, uv: 1.4, color: '#8a6248', ao: 0.3 })
    for (const t of [3.4, 4.1, 4.8, 5.4]) k.torus('iron', 0, t, 0, 1.4, 0.03, { rx: Math.PI / 2, seg: 22, color: '#3a302e' })
    k.cyl('wood', 0, 6.2, 0, 1.6, 1, { seg: 22, r2: 0.06, color: '#6b4b3a' })
  }, [s, s, s])
}

const BRICKS = ['#93655a', '#85594f', '#9c7566', '#7b5c56', '#a78475']
/** Immeuble : brique, chaînages, corniche, fenêtres sur les deux façades vues (−x et +z), toit et édicule. */
function building(k: Kit, R: () => number, x: number, z: number, w: number, d: number, top: number, o: { color?: string; floor?: number; lit?: number; tower?: boolean; detail?: boolean } = {}) {
  const color = o.color ?? BRICKS[Math.floor(R() * BRICKS.length)]
  const h = top - STREET
  k.slab(o.detail === false ? 'flat' : 'brick', x, STREET, z, w, h, d, { uv: 3.4, color, ao: 0 })
  k.slab('roof', x, top, z, w - 0.5, 0.06, d - 0.5, { uv: 5, color: '#7d7577' })
  for (const s of [-1, 1]) {
    k.slab('stone', x, top - 0.35, z + (s * (d - 0.35)) / 2, w + 0.4, 0.95, 0.4, { uv: 3, color: '#978b83' })
    k.slab('stone', x + (s * (w - 0.35)) / 2, top - 0.35, z, 0.4, 0.95, d + 0.4, { uv: 3, color: '#978b83' })
  }
  k.slab('stone', x, top - 1.1, z, w + 0.24, 0.16, d + 0.24, { uv: 3, color: '#8a7d76' })
  const fl = o.floor ?? 2.5
  const floors = Math.min(7, Math.floor((h - 2) / fl))
  const face = (L: number, put: (u: number, y: number, mat: string, color: string) => void) => {
    const n = Math.max(2, Math.round(L / 2))
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const u = -L / 2 + (L * (i + 0.5)) / n
        const r = R()
        const lit = r < (o.lit ?? 0.24)
        put(u, top - 2.5 - f * fl, lit ? (r < 0.1 ? 'lit2' : 'lit') : 'pane', lit ? '#ffffff' : r > 0.7 ? '#3b3d4c' : '#282a36')
      }
  }
  face(d, (u, y, mat, c) => {
    const X = x - w / 2
    k.box('flat', X - 0.005, y, z + u, 0.06, 1.62, 1.06, { color: '#3a2c2a' })
    k.box(mat, X - 0.03, y, z + u, 0.06, 1.45, 0.9, { color: c })
    k.box('flat', X - 0.05, y, z + u, 0.06, 0.06, 0.9, { color: '#3a2c2a' })
    k.slab('stone', X - 0.06, y - 0.95, z + u, 0.22, 0.13, 1.3, { color: '#a3968c' })
    k.slab('stone', X - 0.03, y + 0.82, z + u, 0.14, 0.2, 1.24, { color: '#a3968c' })
  })
  face(w, (u, y, mat, c) => {
    const Z = z + d / 2
    k.box('flat', x + u, y, Z + 0.005, 1.06, 1.62, 0.06, { color: '#3a2c2a' })
    k.box(mat, x + u, y, Z + 0.03, 0.9, 1.45, 0.06, { color: c })
    k.box('flat', x + u, y, Z + 0.05, 0.9, 0.06, 0.06, { color: '#3a2c2a' })
    k.slab('stone', x + u, y - 0.95, Z + 0.06, 1.3, 0.13, 0.22, { color: '#a3968c' })
    k.slab('stone', x + u, y + 0.82, Z + 0.03, 1.24, 0.2, 0.14, { color: '#a3968c' })
  })
  // Sur le toit : édicule d'escalier, conduits, ventilations
  if (w > 5) {
    const ex = x + (R() - 0.5) * w * 0.35
    const ez = z + (R() - 0.5) * d * 0.3
    k.slab('stone', ex, top, ez, 2.8, 2.3, 2.4, { uv: 3, color: '#8f857f', ao: 0.3 })
    k.slab('stone', ex, top + 2.3, ez, 3.1, 0.16, 2.7, { color: '#a1968d' })
    k.slab('flat', ex, top, ez + 1.21, 0.95, 1.8, 0.06, { color: '#3f5a55' })
    k.slab('paintedMetal', x + w * 0.3, top, z + d * 0.28, 1.4, 0.8, 1, { color: '#8b9090' })
    for (let i = 0; i < 3; i++) k.cyl('iron', x - w * 0.32 + i * 0.7, top + 0.6, z + d * 0.3, 0.11, 1.2, { seg: 8, color: '#5d5658' })
  }
  if (o.tower) waterTower(k, x + w * 0.12, top, z - d * 0.2, 1.05)
}

/** Touret de câble, couché sur la tranche. */
function cableReel(k: Kit, x: number, z: number, ry: number) {
  k.at([x, 1.05, z], ry, () => {
    for (const s of [-1, 1]) {
      k.cyl('wood', 0, 0, s * 0.5, 1.02, 0.09, { rx: Math.PI / 2, seg: 26, color: '#a77c4e', uv: 1 })
      k.torus('wood', 0, 0, s * 0.5, 1, 0.05, { seg: 26, color: '#8a633c' })
      k.cyl('dark', 0, 0, s * 0.56, 0.2, 0.03, { rx: Math.PI / 2, seg: 14, color: '#2a2224' })
    }
    for (let i = 0; i < 9; i++) k.torus('cable', 0, 0, -0.4 + i * 0.1, 0.7, 0.062, { seg: 24, color: i % 2 ? '#2d2b30' : '#232227' })
    for (const s of [-1, 1]) k.slab('wood', s * 0.62, -1.05, 0, 0.3, 0.16, 1.2, { color: '#7d5936' })
  })
}

/** Armoire électrique vert-de-gris. */
function cabinet(k: Kit, x: number, z: number, w: number, h: number, d: number, ry = 0) {
  k.at([x, 0, z], ry, () => {
    k.slab('paintedMetal', 0, 0.08, 0, w, h, d, { color: '#65796f', bevel: 0.02, ao: 0.4 })
    k.slab('paintedMetal', 0, h + 0.06, 0, w + 0.1, 0.07, d + 0.1, { color: '#74887d', bevel: 0.015 })
    for (const s of [-1, 1]) {
      k.box('dark', s * w * 0.25, h / 2 + 0.06, d / 2 + 0.005, w * 0.44, h * 0.82, 0.015, { color: '#566a61' })
      k.box('dark', s * 0.07, h / 2, d / 2 + 0.03, 0.04, 0.2, 0.03, { color: '#23282a' })
    }
    for (const s of [-1, 1]) k.slab('dark', s * (w / 2 - 0.15), 0, 0, 0.14, 0.09, d, { color: '#2c2a2c' })
  })
}

function rooftop(k: Kit) {
  // L'immeuble : façades de brique sous le toit (vues au premier plan)
  const cx = (X0 + X1) / 2
  const cz = (Z0 + Z1) / 2
  k.slab('brick', cx, STREET, cz, X1 - X0 + 0.3, -STREET - 0.05, Z1 - Z0 + 0.3, { uv: 3.4, color: '#8d5c50' })
  k.slab('stone', cx, -0.7, cz, X1 - X0 + 0.6, 0.4, Z1 - Z0 + 0.6, { uv: 3, color: '#a1968c' })
  for (let f = 0; f < 3; f++)
    for (let i = 0; i < 9; i++) {
      const y = -2.6 - f * 3
      const lit = (i * 5 + f * 3) % 7 < 2
      const x = X0 + 2 + i * 3.6
      k.box('flat', x, y, Z1 + 0.16, 1.5, 2, 0.06, { color: '#3a2c2a' })
      k.box(lit ? 'lit' : 'pane', x, y, Z1 + 0.19, 1.28, 1.8, 0.06, { color: lit ? '#ffffff' : '#2c2e3a' })
      k.slab('stone', x, y - 1.2, Z1 + 0.22, 1.8, 0.16, 0.3, { color: '#a3968c' })
      if (i < 6) {
        const z = Z0 + 2 + i * 3.5
        k.box(lit ? 'lit2' : 'pane', X0 - 0.19, y, z, 0.06, 1.8, 1.28, { color: lit ? '#ffffff' : '#2c2e3a' })
        k.slab('stone', X0 - 0.22, y - 1.2, z, 0.3, 0.16, 1.8, { color: '#a3968c' })
      }
    }

  // Murets et grillages : hauts au fond, bas au premier plan (le terrain reste lisible)
  parapet(k, [X0, Z0], [X1, Z0])
  parapet(k, [X1, Z0], [X1, Z1])
  parapet(k, [X0, Z0], [X0, Z1])
  parapet(k, [X0, Z1], [X1, Z1])
  meshFence(k, [X0, Z0], [-6.4, Z0], 0.6, 2.2)
  meshFence(k, [-2.2, Z0], [X1, Z0], 0.6, 2.2)
  meshFence(k, [X1, Z0], [X1, Z1], 0.6, 2.2)
  meshFence(k, [X0, Z0], [X0, -5.4], 0.6, 2.2)
  meshFence(k, [X0, -3], [X0, Z1], 0.6, 1.15)
  meshFence(k, [X0, Z1], [7.6, Z1], 0.6, 1.15)
  meshFence(k, [11.4, Z1], [X1, Z1], 0.6, 1.5)

  // Matériel du toit
  cabinet(k, -7.6, -9.9, 2.6, 1.25, 1)
  cabinet(k, 6.6, -10.2, 1.9, 1.3, 1)
  cabinet(k, 14.6, 7.6, 1.2, 1.6, 1.2, -Math.PI / 2)
  cableReel(k, -13.2, -8.6, 0.75)
  cableReel(k, 15.1, 2.6, -0.9)
  for (let i = 0; i < 5; i++) k.torus('cable', 10.6, 0.16 + i * 0.27, -10, 0.56, 0.135, { rx: Math.PI / 2, seg: 22, color: i % 2 ? '#36333a' : '#2a282e' })
  crateBox(k, -11.2, 0, -9.8, 0.9, 0.5, 0.7, 0.2, '#b98446')
  crateBox(k, 15.6, 0, -0.6, 0.8, 0.5, 0.7, 0.3, '#b98446')
  acUnit(k, 15, 0, -8.4, 1.1, 1.1, 1)
  ventBox(k, 12.9, 0, -10.2, 1.2, 0.9, 0.9)
  for (const [x, z] of [[-4.2, -10.6], [12.2, -9.6], [-9.6, -10.6]]) {
    k.cyl('paintedMetal', x, 0.16, z, 0.13, 0.3, { seg: 12, color: '#a8453a' })
    k.sphere('paintedMetal', x, 0.32, z, 0.13, { seg: 10, color: '#b04c40' })
    k.bar('paintedMetal', [x - 0.24, 0.2, z], [x + 0.24, 0.2, z], 0.05, { color: '#a8453a' })
  }
  // Câbles qui courent au sol
  for (const [pts, r] of [
    [[[10.6, 0.05, -9.4], [8.4, 0.05, -9.2], [7.6, 0.05, -9.9]], 0.04],
    [[[12.3, 0.05, -9.2], [14, 0.05, -5], [15.6, 0.05, -3.4], [15.4, 0.05, 1.4]], 0.035],
    [[[-12, 0.05, -8.8], [-10, 0.05, -9], [-8.8, 0.05, -9.5]], 0.04],
  ] as [[number, number, number][], number][])
    k.pipe('cable', pts, r, { color: '#1d1b20', bend: 0.7, seg: 6 })

  // Palier et escalier de secours, à droite ; escalier vers le toit voisin, à gauche
  k.slab('stone', 9.5, -0.3, Z1 + 1.9, 4, 0.3, 3.6, { uv: 3, color: '#9c948e' })
  k.slab('brick', 9.5, STREET, Z1 + 1.9, 3.8, -STREET - 0.3, 3.4, { uv: 3.4, color: '#87584d' })
  k.railing('iron', [7.6, 0, Z1 + 3.6], [11.4, 0, Z1 + 3.6], { h: 1, every: 0.22, rails: 1, r: 0.018, color: '#39373d' })
  k.railing('iron', [7.6, 0, Z1 + 0.3], [7.6, 0, Z1 + 3.6], { h: 1, every: 0.22, rails: 1, r: 0.018, color: '#39373d' })
  ironStairs(k, 11.4, Z1 + 1.4, Math.PI / 2, 0, 8, 1.6)
  ironStairs(k, X0, -4.2, -Math.PI / 2, 0.3, 10, 1.9)
}

/** Quartier : toits voisins au premier plan, immeubles autour. */
function city(k: Kit) {
  const R = rng(31)
  // Toit voisin à gauche (bas de l'escalier) et à droite
  k.slab('brick', -23.6, STREET, -1, 13, -STREET - 2.3, 17, { uv: 3.4, color: '#73463b' })
  k.slab('roof', -23.6, -2.32, -1, 13, 0.08, 17, { uv: 5, color: '#777074' })
  barrel(k, -18.2, -2.24, 1.6, '#8a4034', 0.4, 1.1)
  cabinetAt(k, -18.4, -2.24, 3.6)
  cabinetAt(k, -18.6, -2.24, 5)
  k.slab('brick', 10.6, STREET, Z1 + 9, 16, -STREET - 1.95, 10.4, { uv: 3.4, color: '#875c51' })
  k.slab('roof', 10.6, -1.97, Z1 + 9, 15.6, 0.08, 10, { uv: 5, color: '#8d8484' })
  k.slab('brick', 15.4, STREET, Z1 + 2.1, 6.4, -STREET - 1.95, 3.8, { uv: 3.4, color: '#875c51' })
  k.slab('roof', 15.4, -1.97, Z1 + 2.1, 6.4, 0.08, 3.8, { uv: 5, color: '#8d8484' })
  k.slab('stone', 2.7, -2, Z1 + 9, 0.5, 0.75, 10.6, { uv: 3, color: '#a3978f' })
  k.slab('stone', 7.3, -2, Z1 + 3.9, 9.6, 0.75, 0.45, { uv: 3, color: '#a3978f' })
  acUnit(k, 6.6, -1.9, Z1 + 8, 1.5, 1, 1.2)
  ventBox(k, 10.4, -1.9, Z1 + 7.4, 1.4, 0.8, 1)

  // Îlots : rue derrière chaque façade, toits un peu plus bas ou plus hauts que le terrain
  const B = (x: number, z: number, w: number, d: number, top: number, o = {}) => building(k, R, x, z, w, d, top - 3.4, o)
  B(-27, -23, 13, 11, 1.6, { color: '#8f6054' })
  B(-12, -27, 9, 10, -2.2, { color: '#7b5348' })
  B(0, -25.5, 10.5, 10, 2.4, { color: '#96776a' })
  B(13, -31, 9, 9, 2, { color: '#90645a' })
  B(26, -27, 11, 9, 0.4, { color: '#7d5549', tower: true })
  B(33, -12, 11, 12.5, 2.4, { color: '#9c7161' })
  B(31, 6, 11.5, 13, 2.2, { color: '#8f6257', tower: true })
  B(35, 24, 12, 12, 0.4, { color: '#7d5146' })
  B(-14, -42, 12, 9, 1.4, { tower: true })
  B(-34, -40, 12, 12, 2.4, { color: '#7a4a40' })
  B(3, -42, 11, 9, 1, {})
  B(20, -45, 12, 9, 3.4, {})
  B(39, -40, 12, 11, 2, {})
  B(50, -22, 10, 12, 3, {})
  B(51, -2, 11, 13, 0.6, {})
  // Au loin : volumes simples, sous la brume
  for (let i = 0; i < 26; i++) {
    const a = -2.55 + (i / 25) * 2.5
    const r = 62 + (i % 3) * 5
    B(Math.cos(a) * r, Math.sin(a) * r, 8 + R() * 5, 8 + R() * 4, -5 + R() * 5, { detail: false, lit: 0.3 })
  }
  k.slab('flat', 0, STREET - 0.2, 0, 200, 0.1, 200, { color: '#3a3238' })
}
const cabinetAt = (k: Kit, x: number, y: number, z: number) => k.at([0, y, 0], 0, () => cabinet(k, x, z, 0.9, 1.1, 0.9, 0.2))

export function ToitEnv() {
  const { fx } = useDodge()
  const fans = useMemo<Fan[]>(() => {
    const f = (x: number, z: number, y = 0, up = false): Fan => ({ x, y, z, rot: Math.atan2(-x * 0.4, -z), up, s: 1.02 })
    return [
      f(-4.9, -9.9), f(-4.1, -9.8, 0, true), f(2.4, -10.2), f(3.2, -10), f(11.8, -8.9, 0, true), f(15.4, -2), f(15.2, 4.8, 0, true),
      f(9, Z1 + 1.4, 0, true), f(10.1, Z1 + 1, 0), f(8.4, Z1 + 2.6),
      f(4.2, Z1 + 4.9, -1.9, true), f(5.9, Z1 + 4.7, -1.9), f(7.4, Z1 + 5, -1.9, true), f(11.8, Z1 + 4.8, -1.9), f(14.2, Z1 + 3.4, -1.9, true),
      f(X0 - 0.9, -4.5, -0.35), f(X0 - 2.2, -3.8, -1.4, true), f(-19.6, 0.4, -2.24),
    ]
  }, [])
  return (
    <>
      <color attach="background" args={['#7d5566']} />
      <fog attach="fog" args={['#a07a74', 50, 150]} />
      <hemisphereLight args={['#e8dadb', '#97807a', 2.05]} />
      {/* Soleil bas, à droite : lumière rasante dorée, ombres longues */}
      <KeyLight from={[17, 12, -7]} color="#ffc492" intensity={2.7} range={21} />
      <directionalLight position={[-12, 9, 14]} intensity={0.75} color="#c8b3e6" />
      <Environment resolution={256} environmentIntensity={0.4}>
        <Lightformer form="rect" intensity={2.4} color="#ffb27a" position={[9, 3, -4]} rotation-y={-Math.PI / 2} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#b59ad6" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
      </Environment>
      <Horizon src={`${import.meta.env.BASE_URL}dodge/arenas/toit-horizon.jpg`} y={-0.6} h={14.4} radius={84} arc={1.6} dir={Math.PI - VIEW_YAW} />
      <mesh position-y={-36.2}>
        <cylinderGeometry args={[84, 84, 57, 40, 1, true]} />
        <meshBasicMaterial color="#7d5763" side={1} fog={false} />
      </mesh>
      <Floor half={18} area={[X0, Z0, X1, Z1]} paint={paintRoof} rough={0.82} bump={0.8} />
      <Static mats={MATS} build={rooftop} />
      <Static mats={MATS} build={city} shadow={false} />
      <Fans list={fans} energy={() => (fx.hype - 0.25) * 1.1} calm={0.1} dim={0.95} mute={0.15} />
    </>
  )
}
