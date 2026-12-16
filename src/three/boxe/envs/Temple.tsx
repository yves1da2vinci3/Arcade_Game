/**
 * Temple de la Lune (docs/ref/boxe-arena-temple.jpg) : estrade de bois sculpté au milieu d'une cour dallée, galeries
 * et pagode au fond, grand pavillon à droite, torii à gauche, lions de pierre, braseros, cerisiers et pleine lune.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { RING_ROT } from '../../../game/config'
import { canvasTex, rng } from '../../chase/envKit'
import { JAPAN_MATS, bambooGrove, cherry, leafPaint, rock, stoneLamp, tileRoof, timberWall as wall } from '../../chase/japan'
import type { Kit } from '../../chase/kit'
import { boards, flagstones, metal, speck, type Paint } from '../../chase/paint'
import { Fans, Floor, KeyLight, type Fan, type FloorPen } from '../../chase/scenery'
import { Static, type MatDef } from '../../chase/Static'
import { Backdrop, Dim, FLOOR_Y, Glows, Lift, useHype } from '../common'
import { Lanterns, type LanternString } from '../Lanterns'
import { templeMat } from '../mats'
import { BACK, F, FRONT, H, LEFT, P, RIGHT, eachSide, pad, steps, stool } from '../ringKit'
import type { ArenaFx, ArenaScene } from '../theme'

/** Colombages de bois brun-rouge. */
const timberWall: typeof wall = (k, x, y, z, w, h, ry, n, o = {}) => wall(k, x, y, z, w, h, ry, n, { frame: '#6b3a28', ...o })

const WOOD = '#7a4a2c'
const DARK = '#4c2d1c'
const RED = '#a8382c'
const GOLD = '#c2923c'
const ROPES = [0.45, 0.86, 1.27]
const NIGHT = '#0f1a38'
const facing = (x: number, z: number) => Math.atan2(-x, -z)

/** Panneau sculpté de l'estrade : volutes en creux dans un cadre. */
const carved: Paint = (g, s) => {
  boards(4)(g, s)
  g.fillStyle = 'rgba(40,20,10,0.35)'
  g.fillRect(s * 0.05, s * 0.1, s * 0.9, s * 0.8)
  const draw = (dx: number, c: string, lw: number) => {
    g.strokeStyle = c
    g.lineWidth = lw
    for (const [x, d] of [[0.28, 1], [0.72, -1]])
      for (let i = 0; i < 3; i++) {
        g.beginPath()
        g.arc(s * x + dx, s * (0.36 + i * 0.15) + dx, s * (0.13 - i * 0.02), d > 0 ? 0.4 : 2.7, d > 0 ? 5 : -2, d < 0)
        g.stroke()
      }
    g.beginPath()
    g.ellipse(s / 2 + dx, s / 2 + dx, s * 0.09, s * 0.24, 0, 0, 7)
    g.stroke()
    g.strokeRect(s * 0.06 + dx, s * 0.12 + dx, s * 0.88, s * 0.76)
  }
  draw(4, 'rgba(20,8,4,0.75)', s * 0.028)
  draw(0, 'rgba(255,214,160,0.75)', s * 0.018)
}

const MATS: Record<string, MatDef> = {
  ...JAPAN_MATS,
  tiles: { ...JAPAN_MATS.tiles, color: '#b9b7ad' },
  leaf: { ...JAPAN_MATS.leaf, paint: leafPaint('#ffffff', '#c9d6a0', 70, 0.13) },
  blossom: { ...JAPAN_MATS.blossom, color: '#cfc6d4', emissive: '#8d7288', glow: 0.22 },
  statue: { paint: (g, s) => {
    g.fillStyle = '#d2d4d4'
    g.fillRect(0, 0, s, s)
    speck(g, s, 2600, 0.12, 7)
  }, size: 256, bump: 0.7, rough: 0.95 },
  wood: { paint: boards(5), bump: 1.2, rough: 0.82 },
  carved: { paint: carved, bump: 2, rough: 0.8 },
  pad: { rough: 0.6 },
  dark: { rough: 0.85 },
  brass: { paint: metal(0.25), size: 256, rough: 0.4, metal: 0.4 },
  steel: { rough: 0.5, metal: 0.4 },
  skin: { paint: (g, s) => {
    g.fillStyle = '#f2ddb0'
    g.fillRect(0, 0, s, s)
    speck(g, s, 900, 0.1)
  }, size: 128, rough: 0.8 },
  ember: { emissive: '#ff7a22', color: '#ffb35a', glow: 2.6, noShadow: true },
  red: { emissive: '#ff4a22', color: '#ff6a3a', glow: 1.5, noShadow: true },
  step: { paint: flagstones([128, 132, 138], 4), bump: 1.2, rough: 0.95 },
}

// ───────────── Ring ─────────────

/** Tête de dragon dorée, au sommet d'un poteau : elle regarde vers +z. */
function dragon(k: Kit, s = 1) {
  const c = '#a8773a'
  k.box('brass', 0, 0.12 * s, 0, 0.24 * s, 0.26 * s, 0.26 * s, { color: c, bevel: 0.05 })
  k.box('brass', 0, 0.12 * s, 0.2 * s, 0.17 * s, 0.11 * s, 0.24 * s, { color: '#bb8a45', bevel: 0.03 })
  k.box('brass', 0, 0.0, 0.17 * s, 0.14 * s, 0.05 * s, 0.2 * s, { color: '#8a5c28', bevel: 0.02, rx: 0.25 })
  for (const e of [-1, 1]) {
    k.sphere('ember', e * 0.1 * s, 0.2 * s, 0.14 * s, 0.026 * s, { seg: 8 })
    k.bar('brass', [e * 0.08 * s, 0.24 * s, 0.02], [e * 0.2 * s, 0.42 * s, -0.16 * s], 0.026 * s, { color: '#d8b064', seg: 6 })
    k.bar('brass', [e * 0.2 * s, 0.42 * s, -0.16 * s], [e * 0.17 * s, 0.5 * s, -0.24 * s], 0.018 * s, { color: '#d8b064', seg: 6 })
    k.bar('brass', [e * 0.07 * s, 0.1 * s, 0.3 * s], [e * 0.2 * s, 0.02, 0.38 * s], 0.012 * s, { color: '#d8b064', seg: 5 })
    for (let i = 0; i < 3; i++) k.box('brass', e * 0.14 * s, (0.2 - i * 0.1) * s, -0.06 * s, 0.1 * s, 0.07 * s, 0.14 * s, { color: i % 2 ? '#8a5c28' : '#b98642', ry: e * 0.6, rz: e * 0.5 })
  }
  for (let i = 0; i < 3; i++) k.box('brass', 0, (0.28 - i * 0.02) * s, (-0.02 - i * 0.09) * s, 0.05 * s, 0.14 * s, 0.07 * s, { color: '#8a5c28', rx: -0.5 })
}

function ringBody(k: Kit) {
  k.slab('wood', 0, F, 0, 2 * H, -F - 0.004, 2 * H, { color: DARK, uv: 1.4 })
  eachSide(k, (side) => {
    // Cadre, panneaux sculptés, agrafes dorées
    k.box('wood', 0, -0.09, 0.06, 2 * H + 0.3, 0.2, 0.18, { color: '#8a5634', bevel: 0.03, uv: 1.1 })
    k.box('wood', 0, F + 0.11, 0.07, 2 * H + 0.34, 0.22, 0.22, { color: '#6a3f24', bevel: 0.03, uv: 1.1 })
    const n = 6
    for (let i = 0; i <= n; i++) k.slab('wood', -H + (i * 2 * H) / n, F + 0.1, 0.05, 0.2, -F - 0.2, 0.15, { color: '#7a4a2c', bevel: 0.02 })
    for (let i = 0; i < n; i++) k.box('carved', -H + ((i + 0.5) * 2 * H) / n, F / 2, 0.025, (2 * H) / n - 0.18, -F - 0.34, 0.05, { uv: 'fit', color: '#a06a44' })
    for (const x of [-3.9, -1.2, 1.2, 3.9]) k.box('brass', x, -0.09, 0.075, 0.28, 0.24, 0.2, { color: GOLD, bevel: 0.02 })
    // Deux larges escaliers sur les côtés visibles
    if (side === 3 || side === 0) steps(k, 'wood', side === 3 ? 0.2 : -0.2, { w: 2.9, n: 5, depth: 2.3, color: '#8f5c38', side: '#6f4428' })
  })
  for (const c of [LEFT, BACK, RIGHT, FRONT]) {
    const back = c === BACK
    const d = P + (c === LEFT || c === RIGHT ? 0.36 : 0.06)
    k.at([c[0] * d, 0, c[1] * d], Math.atan2(c[0], c[1]), () => {
      k.cyl('wood', 0, (1.5 + F) / 2, 0, 0.14, 1.5 - F, { color: '#8a5230', seg: 14 })
      for (const y of [0.3, 1.02]) k.cyl('wood', 0, y, 0, 0.155, 0.2, { color: RED, seg: 14 })
      for (const y of [0.06, 0.72, 1.46]) k.cyl('brass', 0, y, 0, 0.17, 0.1, { color: GOLD, seg: 14 })
      k.cyl('brass', 0, 1.56, 0, 0.2, 0.1, { color: GOLD, seg: 14, r2: 0.16 })
      k.at([0, 1.62, 0], back ? Math.PI : 0, () => dragon(k, 1.15))
      // Gland doré
      k.bar('brass', [0.14, 1.35, 0.1], [0.14, 0.7, 0.14], 0.02, { color: '#e0b040' })
      k.cyl('brass', 0.14, 0.6, 0.14, 0.06, 0.26, { color: '#e0b040', r2: 0.03, seg: 10 })
    })
  }
  for (const c of [LEFT, RIGHT]) {
    pad(k, c, '#b23a2c', { w: 0.28 })
    for (const y of ROPES) k.bar('steel', [c[0] * (P + 0.3), y, c[1] * (P + 0.3)], [c[0] * P, y, c[1] * P], 0.04, { color: '#4a4038' })
  }
  pad(k, BACK, '#e8dcbc', { y1: 1.42, w: 0.34 })
  k.at([P - 0.3, 0.88, -P + 0.3], -Math.PI / 4, () => {
    for (const y of [-0.28, 0, 0.28]) {
      k.torus('brass', 0, y, 0, 0.07, 0.014, { color: GOLD, seg: 14 })
      k.box('brass', 0, y, 0, 0.05, 0.05, 0.02, { color: GOLD, rz: 0.78 })
    }
  })
}
const TempleRing = () => <Static mats={MATS} build={ringBody} />

// ───────────── Cour ─────────────

/** Dalles de la cour : appareil parallèle au ring, usure, flaques de lumière des braseros. */
function paintCourt({ g, s, m, px, rnd }: FloorPen) {
  g.fillStyle = '#34373c'
  g.fillRect(0, 0, s, s)
  g.save()
  g.translate(s / 2, s / 2)
  g.rotate(-RING_ROT)
  // Rangs de dalles irrégulières, joints étroits
  const L = 31 * m
  for (let y = -L; y < L; ) {
    const h = rnd(0.62, 1.05) * m
    for (let x = -L - rnd(0, 1.4) * m; x < L; ) {
      const w = rnd(0.8, 1.75) * m
      const v = rnd(-13, 13)
      const warm = rnd(0, 9)
      const j = 0.028 * m
      g.fillStyle = `rgb(${104 + v + warm},${106 + v + warm * 0.4},${108 + v})`
      g.beginPath()
      g.moveTo(x + j + rnd(0, 4), y + j + rnd(0, 4))
      g.lineTo(x + w - j - rnd(0, 4), y + j + rnd(0, 4))
      g.lineTo(x + w - j - rnd(0, 4), y + h - j - rnd(0, 4))
      g.lineTo(x + j + rnd(0, 4), y + h - j - rnd(0, 4))
      g.closePath()
      g.fill()
      g.strokeStyle = 'rgba(210,214,220,0.13)'
      g.lineWidth = 2
      g.stroke()
      x += w
    }
    y += h
  }
  // Encadrement de longues dalles autour du ring
  const frame = (r: number, wd: number, color: string) => {
    g.strokeStyle = color
    g.lineWidth = wd * m
    g.strokeRect(-r * m, -r * m, 2 * r * m, 2 * r * m)
  }
  for (const r of [8.6, 12.4]) {
    frame(r, 0.62, '#777a7c')
    frame(r + 0.33, 0.05, 'rgba(20,24,32,0.8)')
    frame(r - 0.33, 0.05, 'rgba(20,24,32,0.8)')
    g.fillStyle = 'rgba(20,24,32,0.7)'
    for (let q = 0; q < 4; q++) {
      g.rotate(Math.PI / 2)
      for (let x = -r; x < r; x += 1.5) g.fillRect(x * m, (r - 0.31) * m, 0.05 * m, 0.62 * m)
    }
  }
  g.restore()
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(62,84,44,${rnd(0.05, 0.26)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(6, 60), rnd(3, 18), rnd(0, 3), 0, 7)
    g.fill()
  }
  const glow = (x: number, z: number, r: number, a: number) => {
    const k = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), r * m)
    k.addColorStop(0, `rgba(255,168,84,${a})`)
    k.addColorStop(1, 'rgba(255,140,60,0)')
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  }
  for (const [x, , z] of FIRES) glow(x, z, 4.2, 0.26)
  for (const [x, z] of STONE_LAMPS) glow(x, z, 2.4, 0.42)
  // Pétales tombés
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(${i % 2 ? '246,176,206' : '226,140,180'},${rnd(0.4, 0.95)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(2, 4.5), rnd(1.4, 2.6), rnd(0, 3), 0, 7)
    g.fill()
  }
}

const FIRES: [number, number, number][] = [[-7.9, FLOOR_Y + 1.36, 0.6], [7.9, FLOOR_Y + 1.36, 0.6], [0, FLOOR_Y + 1.36, 9.2]]
const STONE_LAMPS: [number, number][] = [[-12.2, -0.4], [12.2, -0.4], [-11.3, -13.2], [-8, -17.6], [5.3, -12.4]]

/** Brasero : socle de pierre évasé, vasque cerclée, braises. */
function brazier(k: Kit, x: number, z: number) {
  k.at([x, FLOOR_Y, z], Math.PI / 4, () => {
    k.slab('statue', 0, 0, 0, 1.36, 0.16, 1.36, { color: '#6f747c', bevel: 0.04 })
    k.slab('statue', 0, 0.16, 0, 1.1, 0.12, 1.1, { color: '#7d828a', bevel: 0.03 })
    k.add('statue', new THREE.CylinderGeometry(0.58, 0.72, 0.85, 4, 1).rotateY(Math.PI / 4), [0, 0.7, 0], { color: '#767b84', uv: 1, ao: 0.3 })
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      k.at([Math.sin(a) * 0.47, 0.7, Math.cos(a) * 0.47], a, () => {
        k.box('statue', 0, 0, 0, 0.5, 0.42, 0.05, { color: '#5c6169', rx: -0.11 })
        k.torus('statue', 0, 0.02, 0.04, 0.12, 0.022, { color: '#8e939b', rx: -0.11, seg: 12 })
      })
    }
    k.slab('statue', 0, 1.12, 0, 1.02, 0.14, 1.02, { color: '#868b93', bevel: 0.04 })
    k.cyl('brass', 0, 1.5, 0, 0.4, 0.46, { r2: 0.66, color: '#7a5230', seg: 18 })
    k.torus('brass', 0, 1.74, 0, 0.66, 0.05, { rx: Math.PI / 2, color: '#a87440', seg: 22 })
    k.torus('brass', 0, 1.45, 0, 0.5, 0.035, { rx: Math.PI / 2, color: '#a87440', seg: 20 })
    k.cyl('ember', 0, 1.7, 0, 0.58, 0.06, { seg: 16 })
    for (let i = 0; i < 6; i++) k.bar('dark', [Math.cos(i) * 0.4, 1.72, Math.sin(i) * 0.4], [-Math.cos(i * 2.1) * 0.2, 1.95, -Math.sin(i * 1.7) * 0.2], 0.06, { color: '#2a1710', seg: 6 })
  }, [0.74, 0.74, 0.74])
}

/** Tambour sur pied, caisse laquée cloutée. */
function drum(k: Kit, x: number, z: number) {
  k.at([x, FLOOR_Y, z], 0.4, () => {
    k.cyl('wood', 0, 0.55, 0, 0.5, 0.36, { r2: 0.56, color: '#9a3524', seg: 22, uv: 0.8 })
    k.cyl('wood', 0, 0.87, 0, 0.56, 0.3, { r2: 0.5, color: '#9a3524', seg: 22, uv: 0.8 })
    k.cyl('skin', 0, 1.03, 0, 0.51, 0.06, { seg: 22, color: '#e6cf9c' })
    for (let i = 0; i < 20; i++) k.sphere('brass', Math.cos(i * 0.314) * 0.52, 0.97, Math.sin(i * 0.314) * 0.52, 0.022, { seg: 5, color: '#e0c070' })
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      k.bar('wood', [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.52, 0.5, Math.sin(a) * 0.52], 0.045, { square: true, color: DARK })
    }
    k.torus('wood', 0, 0.3, 0, 0.53, 0.04, { rx: Math.PI / 2, color: DARK })
  })
}

/** Lion gardien de pierre, assis sur son socle ; il regarde vers +z. */
function lion(k: Kit, x: number, z: number, ry: number) {
  const c = '#8f949c'
  const d = '#747982'
  k.at([x, FLOOR_Y, z], ry, () => {
    k.slab('statue', 0, 0, 0, 1.5, 0.22, 1.7, { color: d, bevel: 0.04 })
    k.slab('statue', 0, 0.22, 0, 1.22, 0.7, 1.42, { color: c, bevel: 0.05, ao: 0.3 })
    k.slab('statue', 0, 0.92, 0, 1.4, 0.16, 1.6, { color: d, bevel: 0.04 })
    k.sphere('statue', 0, 1.5, -0.3, 0.44, { sy: 1, seg: 14, color: c })
    k.sphere('statue', 0, 1.78, 0.06, 0.42, { sy: 1.15, seg: 14, color: c })
    for (const e of [-1, 1]) {
      k.bar('statue', [e * 0.24, 1.08, 0.42], [e * 0.2, 1.8, 0.24], 0.12, { seg: 8, color: c })
      k.sphere('statue', e * 0.25, 1.14, 0.5, 0.15, { seg: 8, sy: 0.7, color: c })
      k.sphere('statue', e * 0.38, 1.26, -0.24, 0.25, { seg: 9, color: d })
      k.box('statue', e * 0.2, 2.72, 0.06, 0.12, 0.18, 0.1, { color: d, rz: e * -0.4 })
    }
    k.sphere('statue', 0, 2.34, 0.2, 0.35, { seg: 14, color: c })
    k.box('statue', 0, 2.26, 0.52, 0.34, 0.2, 0.24, { color: c, bevel: 0.06 })
    k.box('dark', 0, 2.13, 0.55, 0.28, 0.07, 0.2, { color: '#24262b' })
    k.box('statue', 0, 2.06, 0.48, 0.28, 0.08, 0.24, { color: d, bevel: 0.03 })
    // Crinière : collerette et mèches bouclées
    k.sphere('statue', 0, 2.22, -0.1, 0.46, { seg: 14, color: d })
    for (let i = 0; i < 18; i++) {
      const a = (i / 9) * Math.PI + (i > 8 ? 0.17 : 0)
      const q = i > 8 ? 0.5 : 0.4
      k.sphere('statue', Math.sin(a) * q, 2.22 + Math.cos(a) * q * 0.95, i > 8 ? -0.08 : 0.1, 0.105, { seg: 7, color: i % 2 ? c : d })
    }
    k.sphere('statue', 0, 1.86, -0.66, 0.2, { seg: 8, sy: 1.6, color: d })
  }, [0.86, 0.86, 0.86])
}

/** Portique rouge à linteau relevé, corde tressée et papiers pliés. */
function torii(k: Kit, x: number, z: number, ry: number) {
  k.at([x, FLOOR_Y, z], ry, () => {
    for (const e of [-1, 1]) {
      k.bar('wood', [e * 2.15, 0, 0], [e * 1.95, 5.2, 0], 0.26, { seg: 16, color: '#96382c', uv: 1 })
      k.cyl('dark', e * 2.14, 0.35, 0, 0.36, 0.7, { seg: 16, color: '#24242a' })
      k.slab('rock', e * 2.14, -0.02, 0, 1, 0.12, 1, { color: '#7d828a', bevel: 0.03 })
    }
    k.box('wood', 0, 3.9, 0, 5.3, 0.36, 0.26, { color: '#8c3429', bevel: 0.03, uv: 1 })
    for (const e of [-1, 1]) k.box('wood', e * 1.98, 3.9, 0, 0.14, 0.5, 0.5, { color: '#8c2c22' })
    // Linteau courbe : segments relevés aux extrémités
    const n = 12
    const y = (u: number) => 5.3 + 0.42 * Math.pow(Math.abs(u), 2.4)
    for (let i = 0; i < n; i++) {
      const [a, b] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n]
      k.bar('wood', [a * 3.2, y(a), 0], [b * 3.2, y(b), 0], 0.2, { square: true, color: '#8c3429', uv: 1 })
      k.bar('tiles', [a * 3.45, y(a) + 0.3, 0], [b * 3.45, y(b) + 0.3, 0], 0.27, { square: true, color: '#5a6684' })
    }
    k.box('wood', 0, 4.6, 0.05, 0.62, 0.95, 0.16, { color: '#3a2a20', bevel: 0.03 })
    k.box('brass', 0, 4.6, 0.14, 0.42, 0.72, 0.02, { color: GOLD })
    for (const dy of [0.18, -0.16]) k.box('dark', 0, 4.6 + dy, 0.16, 0.22, 0.2, 0.02, { color: '#33231a' })
    for (let i = 0; i < 10; i++) {
      const q = (t: number): [number, number, number] => [-1.9 + 3.8 * t, 3.55 - 1.3 * t * (1 - t) * 1.6, 0.2]
      k.bar('wood', q(i / 10), q((i + 1) / 10), 0.1 + 0.05 * Math.sin((i / 9) * Math.PI), { color: i % 2 ? '#cdb27a' : '#b89a60', seg: 8 })
    }
    for (const t of [0.22, 0.5, 0.78]) for (let j = 0; j < 4; j++) k.box('skin', -1.9 + 3.8 * t + (j % 2 ? 0.07 : -0.03), 2.78 - j * 0.17, 0.22, 0.18, 0.2, 0.015, { color: '#f4f0e4' })
  }, [0.84, 0.76, 0.84])
}

/** Garde-corps de bois à deux lisses. */
function woodRail(k: Kit, a: [number, number, number], b: [number, number, number], h = 0.8) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.max(1, Math.round(L / 1.5))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    k.slab('wood', x, y, z, 0.13, h + 0.1, 0.13, { color: WOOD, bevel: 0.012 })
    k.sphere('brass', x, y + h + 0.16, z, 0.075, { seg: 8, color: '#7a8a5a' })
  }
  for (const y of [0.18, h * 0.6, h]) k.bar('wood', [a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], y === h ? 0.055 : 0.035, { square: true, color: '#8a5636' })
}

/** Galerie : soubassement de pierre, plancher, poteaux, mur à panneaux, toit de tuiles. Façade vers +z. */
function gallery(k: Kit, L: number, o: { lit?: number[] } = {}) {
  const n = Math.round(L / 2.3)
  k.slab('stone', 0, 0, -1.2, L, 0.95, 4.2, { uv: 2, color: '#7f868f', ao: 0.3 })
  k.slab('wood', 0, 0.95, -1.1, L, 0.14, 4.3, { color: '#6f472c', uv: 1.4 })
  woodRail(k, [-L / 2, 1.08, 0.9], [L / 2, 1.08, 0.9], 0.7)
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i * L) / n
    k.slab('wood', x, 1.08, 0.75, 0.2, 2.3, 0.2, { color: '#743f2a', bevel: 0.02 })
    k.slab('rock', x, 0, 1.05, 0.4, 0.5, 0.4, { color: '#868b93', bevel: 0.04 })
  }
  timberWall(k, 0, 1.08, -1.4, L, 2.4, 0, n, { lit: o.lit })
  k.box('wood', 0, 3.4, 0.75, L + 0.2, 0.22, 0.24, { color: '#7a3a28' })
  roofSlab(k, L + 0.8, 5.8, 3.5, 1.6, -1.2)
}

/** Toit à deux pans creux, pour les galeries : tuiles, rive, faîtage. */
function roofSlab(k: Kit, L: number, D: number, y: number, h: number, z0: number) {
  const N = 6
  const up = (v: number) => h * Math.pow(v, 1.4)
  for (const s of [-1, 1]) {
    const pts: [number, number][] = []
    for (let i = 0; i <= N; i++) pts.push([(-D / 2) * (1 - i / N), up(i / N)])
    const pos: number[] = []
    const uv: number[] = []
    for (let i = 0; i < N; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      for (const [x, p, v] of [[-1, a, i], [1, a, i], [1, b, i + 1], [-1, a, i], [1, b, i + 1], [-1, b, i + 1]] as [number, [number, number], number][]) {
        pos.push((x * s * L) / 2, p[1], -p[0] * s)
        uv.push((x * L) / 6.4, (v / N) * (D / 4.2))
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    k.add('tiles', g, [0, y, z0], { color: '#7f8fb8' })
    k.bar('tiles', [-L / 2, y + 0.03, z0 + (s * D) / 2], [L / 2, y + 0.03, z0 + (s * D) / 2], 0.09, { color: '#5a6684', seg: 7 })
    k.bar('wood', [-L / 2, y - 0.09, z0 + (s * (D - 0.14)) / 2], [L / 2, y - 0.09, z0 + (s * (D - 0.14)) / 2], 0.06, { square: true, color: '#6a3424' })
  }
  k.box('tiles', 0, y + h + 0.1, z0, L + 0.1, 0.34, 0.3, { uv: 1, color: '#53608a' })
}

/** Pagode à deux étages sur l'angle des galeries, flèche de bronze. */
function pagoda(k: Kit) {
  k.slab('stone', 0, 0, 0, 4.8, 0.8, 4.8, { uv: 2, color: '#7f868f' })
  for (const [y, s, h, w, r] of [[0.8, 3.7, 1.7, 0, 0], [2.6, 3, 1.25, 5.9, 0.75], [4.55, 2.4, 0.9, 5.3, 1.25]] as const) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      timberWall(k, Math.sin(a) * (s / 2), y, Math.cos(a) * (s / 2), s, h, a, 3, { lit: y > 2 ? [1] : [] })
    }
    k.slab('wood', 0, y - 0.1, 0, s + 0.9, 0.12, s + 0.9, { color: '#6f472c', uv: 1.4 })
    for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1]]) woodRail(k, [(a * (s + 0.8)) / 2, y, (b * (s + 0.8)) / 2], [(c * (s + 0.8)) / 2, y, (d * (s + 0.8)) / 2], 0.42)
    if (w) tileRoof(k, w, w - 0.1, y + h + 0.05, r)
  }
  k.cyl('brass', 0, 7.5, 0, 0.05, 1.9, { seg: 8, color: '#8a8f82' })
  for (let i = 0; i < 6; i++) k.torus('brass', 0, 7.1 + i * 0.19, 0, 0.2 - i * 0.022, 0.03, { rx: Math.PI / 2, color: '#9da288', seg: 14 })
  k.sphere('brass', 0, 8.45, 0, 0.08, { seg: 8, color: '#b9bda2' })
}

/** Grand pavillon : perron, véranda, portes ouvertes sur la lumière, toit double et pignon courbe. */
function pavilion(k: Kit) {
  const W = 12
  k.slab('stone', 0, 0, 0, W + 1.4, 1.5, 8.6, { uv: 2.2, color: '#7a818b', ao: 0.3 })
  k.slab('wood', 0, 1.5, 0.4, W + 1, 0.18, 8.6, { color: '#74492d', uv: 1.5 })
  // Escalier central et rampes
  for (let i = 0; i < 6; i++) k.slab('wood', 0, 0, 4.9 + (5 - i) * 0.38, 3.2, 0.26 * (i + 1), 0.38, { color: i % 2 ? '#8f5e3a' : '#7f5232', uv: 1 })
  for (const s of [-1, 1]) {
    woodRail(k, [s * 1.75, 1.6, 4.7], [s * 1.75, 0.1, 7.2])
    woodRail(k, [s * 1.75, 1.66, 4.6], [s * (W / 2 + 0.4), 1.66, 4.6])
    woodRail(k, [s * (W / 2 + 0.4), 1.66, 4.6], [s * (W / 2 + 0.4), 1.66, -3])
  }
  timberWall(k, 0, 1.66, 2.2, W - 1, 3, 0, 7, { lit: [1, 5], door: 3 })
  for (const s of [-1, 1]) timberWall(k, s * (W / 2 - 0.5), 1.66, -0.8, 6, 3, (s * Math.PI) / 2, 3, { lit: [1] })
  k.box('window', 0, 2.9, 2.26, 1.5, 2.3, 0.05, { uv: 'fit', color: '#ffdca0' })
  for (let i = 0; i <= 6; i++) {
    const x = -W / 2 + 0.2 + (i * (W - 0.4)) / 6
    if (i !== 3) k.slab('wood', x, 1.66, 4.1, 0.26, 3, 0.26, { color: '#8a3c2a', bevel: 0.02 })
  }
  k.box('wood', 0, 4.6, 4.1, W, 0.3, 0.3, { color: '#7a3424' })
  tileRoof(k, W + 4.4, 12, 4.8, 2.5)
  // Étage et grand toit
  k.slab('shoji', 0, 6, -0.6, W - 4, 1.9, 4.6, { uv: 3, color: '#b3a688' })
  for (let i = 0; i <= 6; i++) k.slab('wood', -(W - 4) / 2 + (i * (W - 4)) / 6, 6, 1.75, 0.18, 1.9, 0.16, { color: '#6f3626' })
  k.box('wood', 0, 7.2, 1.95, 2.2, 0.9, 0.16, { color: '#3a2a20', bevel: 0.04 })
  for (const x of [-0.6, 0, 0.6]) k.box('brass', x, 7.2, 2.05, 0.36, 0.5, 0.03, { color: GOLD })
  tileRoof(k, W + 1.4, 9.4, 7.9, 3)
  for (const s of [-1, 1]) k.bar('brass', [s * 2.9, 11, 0], [s * 3.3, 11.9, 0], 0.14, { color: '#55628a', seg: 8 })
  // Pignon courbe au-dessus des marches
  for (let i = 0; i < 12; i++) {
    const q = (t: number): [number, number] => [t * 2.5, 5.75 + 0.75 * Math.cos(t * Math.PI * 0.95) + 0.25 * t * t]
    const [a, b] = [q(-1 + i / 6), q(-1 + (i + 1) / 6)]
    k.bar('wood', [a[0], a[1], 6.1], [b[0], b[1], 6.1], 0.15, { square: true, color: '#8a4a30' })
    for (let z = 0; z < 4; z++) k.bar('tiles', [a[0], a[1] + 0.22, 6.2 - z * 0.55], [b[0], b[1] + 0.22, 6.2 - z * 0.55], 0.3, { square: true, color: z % 2 ? '#4c587c' : '#5a6890' })
  }
}

const BENCHES: { x: number; z: number; ry: number; n: number }[] = [
  { x: -3.1, z: -14.4, ry: 0.3, n: 6 },
  { x: 2.9, z: -14.4, ry: -0.3, n: 5 },
  { x: -11.7, z: -4.6, ry: facing(-11.7, -4.6), n: 4 },
  { x: 11.8, z: -4.4, ry: facing(11.8, -4.4), n: 5 },
]

function court(k: Kit) {
  for (const [x, , z] of FIRES) brazier(k, x, z)
  for (const [x, z] of [[-6, 2.7], [6.1, 2.7], [1.8, 7.8]]) drum(k, x, z)
  for (const [x, z] of [[-6.8, 2], [6.9, 2], [-1.8, 7.8], [-2.7, 6.7], [2.8, 6.9]]) stool(k, x, FLOOR_Y, z, { top: '#8f5c38', leg: '#6f4428', square: true })
  lion(k, -10.4, -7.9, 0.75)
  lion(k, -5.9, -12.6, 0.5)
  lion(k, 9.7, -7.6, -0.75)
  for (const [x, z] of STONE_LAMPS) stoneLamp(k, x, FLOOR_Y, z, 1.45)
  for (const b of BENCHES)
    k.at([b.x, FLOOR_Y, b.z], b.ry, () => {
      k.slab('wood', 0, 0.36, 0, b.n * 0.78 + 0.3, 0.1, 0.62, { color: '#7a4c2e', uv: 1, bevel: 0.015 })
      k.slab('wood', 0, 0, 0, b.n * 0.78, 0.36, 0.44, { color: '#55331f', uv: 1 })
    })
  // Terrasses de pierre autour de la cour et leurs marches
  k.slab('stone', 0, FLOOR_Y, -22, 60, 0.7, 12, { uv: 2.4, color: '#6f767f' })
  k.slab('step', 0, FLOOR_Y + 0.7, -22, 60, 0.04, 12, { uv: 4, color: '#8b929c' })
  for (let i = 0; i < 3; i++) k.slab('step', -9.2, FLOOR_Y, -15.9 + i * 0.4, 6.4, 0.6 - i * 0.2, 0.42, { uv: 2, color: '#7f858e', bevel: 0.02 })
  for (let i = 0; i < 3; i++) k.slab('step', 7.4, FLOOR_Y, -15.9 + i * 0.4, 4.6, 0.6 - i * 0.2, 0.42, { uv: 2, color: '#7f858e', bevel: 0.02 })
  for (const s of [-1, 1]) {
    // Terrasses latérales, derrière les bancs
    k.at([s * 12.5, FLOOR_Y, -5.1], facing(s * 12.5, -5.1), () => {
      k.slab('stone', 0, 0, -7, 11, 0.7, 14, { uv: 2, color: '#757b80' })
      k.slab('step', 0, 0.7, -6.95, 11.1, 0.05, 14.1, { uv: 3, color: '#8b9094' })
    })
    k.slab('stone', s * 25, FLOOR_Y, -4, 14, 0.68, 22, { uv: 2.4, color: '#6f767f' })
    // Tribune basse du premier plan : plancher, marches de pierre, garde-corps
    k.slab('wood', s * 14.6, FLOOR_Y, 3.9, 11, 0.62, 4, { color: '#6b452c', uv: 1.6 })
    for (let i = 0; i < 4; i++) k.slab('step', s * 14.1, FLOOR_Y, 6.1 + i * 0.62, 12.6, 0.56 - i * 0.14, 0.64, { uv: 2.2, color: i % 2 ? '#a2a7aa' : '#b4b9bb', bevel: 0.025 })
    woodRail(k, [s * 10.6, FLOOR_Y + 0.6, 1.95], [s * 19, FLOOR_Y + 0.6, 1.95], 0.75)
    woodRail(k, [s * 8.6, FLOOR_Y, 9.6], [s * 13, FLOOR_Y, 9.6], 0.75)
    woodRail(k, [s * 8.6, FLOOR_Y, 9.6], [s * 9.4, FLOOR_Y, 14], 0.75)
  }
}

function buildings(k: Kit) {
  const Y = FLOOR_Y + 0.7
  const g: [number, number, number] = [0.72, 0.72, 0.72]
  k.at([0, Y, -25], Math.PI / 4, () => pagoda(k))
  k.at([-5.6, Y, -23], 0.38, () => gallery(k, 11, { lit: [0, 2] }), g)
  k.at([5.6, Y, -23], -0.38, () => gallery(k, 11, { lit: [2, 4] }), g)
  k.at([12.9, Y, -17.6], -0.72, () => pavilion(k), [0.68, 0.68, 0.68])
  k.at([19.4, Y, -7.5], -1.15, () => gallery(k, 11, { lit: [1, 3] }), g)
  // Pavillon de gauche
  k.at([-19, Y, -12.2], 0.85, () => {
    k.slab('stone', 0, 0, 0, 9, 1, 7, { uv: 2.2, color: '#7a818b' })
    k.slab('wood', 0, 1, 0.3, 9.4, 0.16, 7.4, { color: '#74492d', uv: 1.5 })
    timberWall(k, 0, 1.16, 2, 8, 2.6, 0, 5, { lit: [1, 3] })
    timberWall(k, 4, 1.16, -0.8, 5.6, 2.6, Math.PI / 2, 3, {})
    woodRail(k, [-4.6, 1.16, 3.9], [4.6, 1.16, 3.9])
    for (let i = 0; i <= 4; i++) k.slab('wood', -4.4 + i * 2.2, 1.16, 3.6, 0.22, 2.7, 0.22, { color: '#743f2a' })
    tileRoof(k, 12.4, 10.4, 3.9, 2.2)
    timberWall(k, 0, 5.4, 1.2, 5, 1.6, 0, 4, {})
    tileRoof(k, 8.6, 7.4, 6.9, 2.4)
  }, [0.7, 0.7, 0.7])
  k.at([-24, Y, -0.5], Math.PI / 2, () => gallery(k, 14, { lit: [2, 4] }), g)
  // Mur d'enceinte coiffé de tuiles, de part et d'autre du portique
  for (const [x, z, w] of [[-15.6, -19.6, 5], [-8.2, -21.6, 3.4]] as const)
    k.at([x, Y, z], 0.45, () => {
      k.slab('shoji', 0, 0, 0, w, 1.5, 0.3, { uv: 2.4, color: '#a39a88', ao: 0.4 })
      roofSlab(k, w + 0.2, 0.9, 1.5, 0.35, 0)
    })
  // Derrière la caméra : galerie d'entrée, filmée pendant les entrées et la victoire
  k.at([-9, FLOOR_Y, 27], Math.PI, () => gallery(k, 18, { lit: [1, 3, 5] }))
  k.at([9, FLOOR_Y, 27], Math.PI, () => gallery(k, 18, { lit: [2, 4, 6] }))
  torii(k, -11.1, -16.9, 0.42)
}

function garden(k: Kit) {
  const R = rng(44)
  const same = (a: number, b: number): [number, number] => [a, b]
  // Bambous ramenés à l'échelle des toits
  const grove = (x: number, z: number, n: number, seed: number, spread: number, y = FLOOR_Y + 0.5) =>
    k.at([x, y, z], 0, () => bambooGrove(k, 0, 0, n, seed, spread, 0, same), [1, 0.74, 1])
  grove(-15.6, -18, 22, 5, 1.8)
  grove(-8.1, -19.4, 17, 8, 1.1)
  grove(-17.4, -5.4, 11, 12, 1)
  grove(17.2, -3.6, 12, 15, 0.9)
  for (const [x, z, s, i] of [[-5.9, -29, 1.45, 3], [8.2, -29.5, 1.5, 9], [-15.8, -2.6, 1.05, 5], [17.6, -10.4, 1.7, 7], [17.4, -5.6, 1.15, 4], [-15.6, 21, 1.7, 6], [15.6, 21, 1.7, 2]] as const) cherry(k, x, FLOOR_Y + 0.5, z, s, i)
  // Arbres sombres derrière les toits
  for (const [x, z, r, y] of [[-22, -27, 3.2, 1.2], [-15, -31, 2.8, 0.2], [4.8, -33, 2.4, 1.6], [21.5, -26, 3.6, 2], [26, -20, 3.6, 2]] as const)
    for (let j = 0; j < 46; j++) {
      const [a, e] = [R() * 6.28, R() * 2 - 0.7]
      k.decal('leaf', x + Math.cos(a) * r * R(), y + e * r * 0.55, z + Math.sin(a) * r * 0.6, 2.1, 1.9, { ry: (R() - 0.5) * 1.6, rx: (R() - 0.5) * 0.8, color: ['#22382c', '#2c4632', '#1b2e28'][j % 3] })
    }
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1
    const [x, z] = [s * (14.8 + R() * 5), -11 + R() * 12]
    for (let j = 0; j < 8; j++) k.decal('leaf', x + (R() - 0.5) * 1.5, FLOOR_Y + 0.8 + R() * 0.7, z + (R() - 0.5) * 1.5, 1, 0.9, { ry: R() * 6, rx: R() - 0.5, color: ['#33522c', '#42683a', '#284526'][j % 3] })
  }
  for (let i = 0; i < 12; i++) rock(k, (i % 2 ? 1 : -1) * (14.6 + R() * 3), FLOOR_Y + 0.7, -9 + R() * 8, 0.4 + R() * 0.4, R)
}

// ───────────── Animations ─────────────

/** Guirlandes de lanternes rouges. */
const STRINGS: LanternString[] = [
  { a: [-16.4, 1.95, -4.6], b: [-11.9, 2.5, -14], n: 6, sag: 0.45 },
  { a: [-7.9, 1.75, -20.6], b: [-0.9, 2.15, -22.4], n: 5, sag: 0.14 },
  { a: [0.9, 2.15, -22.4], b: [7.9, 1.75, -20.6], n: 6, sag: 0.14 },
  { a: [7.3, 2.35, -16.6], b: [12.4, 2.2, -13], n: 2, sag: 0.1 },
  { a: [12.4, 2.4, -12.4], b: [16.6, 1.9, -3.8], n: 5, sag: 0.5 },
  { a: [-17, 2.4, 23.6], b: [0, 2.8, 23.6], n: 7, sag: 0.6 },
  { a: [0, 2.8, 23.6], b: [17, 2.4, 23.6], n: 7, sag: 0.6 },
]

/** Flamme d'un brasero : deux nappes croisées, bruit qui monte ; lumière qui vacille. */
function Fire({ at, seed }: { at: [number, number, number]; seed: number }) {
  const light = useRef<THREE.PointLight>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uT: { value: seed * 10 } },
        vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT; varying vec2 vU;
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            float y = vU.y;
            float x = (vU.x - 0.5) * 2.0 + (n(vec2(y * 3.0 - uT * 1.4, uT * 0.6)) - 0.5) * 0.7 * y;
            float f = n(vec2(x * 3.0, y * 3.2 - uT * 2.6)) * 0.6 + n(vec2(x * 7.0, y * 6.5 - uT * 4.2)) * 0.4;
            float body = 1.0 - abs(x) / (0.78 * (1.0 - y * 0.75) + 0.02);
            float v = body * 1.25 - y * 0.95 + (f - 0.5) * 1.5 * (0.35 + y);
            float a = smoothstep(0.08, 0.32, v) * smoothstep(0.0, 0.06, y);
            vec3 c = mix(vec3(1.0, 0.24, 0.04), vec3(1.0, 0.56, 0.12), smoothstep(0.15, 0.5, v));
            c = mix(c, vec3(1.0, 0.92, 0.55), smoothstep(0.5, 0.95, v));
            gl_FragColor = vec4(c * 1.55, a);
          }`,
      }),
    [seed],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((_, dt) => {
    const u = mat.uniforms.uT
    u.value += Math.min(dt, 0.05)
    const l = light.current
    if (!l) return
    l.userData.full = 19 * (0.88 + 0.1 * Math.sin(u.value * 11) + 0.08 * Math.sin(u.value * 17.3 + seed))
    l.intensity = l.userData.full
  })
  return (
    <group position={at} scale={0.8}>
      {[0.4, 0.4 + Math.PI / 2, 0].map((ry, i) => (
        <mesh key={i} material={mat} rotation-y={ry} position-y={0.62}>
          <planeGeometry args={[1.25, 1.7]} />
        </mesh>
      ))}
      <pointLight ref={light} position-y={0.8} color="#ff9a48" intensity={19} distance={12} decay={1.7} />
    </group>
  )
}

/** Pétales de cerisier qui tombent en tournoyant au-dessus de la cour, jamais devant l'objectif. */
function Petals() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 150
  const list = useMemo(() => {
    const R = rng(71)
    return Array.from({ length: N }, () => ({ x: (R() - 0.5) * 36, z: -22 + R() * 28, v: 0.35 + R() * 0.4, t: R() * 30, p: R() * 6.28, s: 0.7 + R() * 0.6 }))
  }, [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    list.forEach((f, i) => {
      const y = 8 - (((t + f.t) * f.v) % 9.1)
      o.position.set(f.x + Math.sin(t * 0.7 + f.p) * 0.8 + (8 - y) * 0.35, y, f.z + Math.cos(t * 0.5 + f.p) * 0.6)
      o.rotation.set(t * 1.3 + f.p, t * 0.9 + f.p * 2, f.p)
      o.scale.setScalar(f.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <circleGeometry args={[0.065, 6]} />
      <meshStandardMaterial color="#ffc2da" emissive="#d06a94" emissiveIntensity={0.45} side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

/** Nuit étoilée, pleine lune à gauche, montagnes et forêt en silhouettes. */
function paintNight(g: CanvasRenderingContext2D, W: number, Hh: number) {
  const R = rng(33)
  const sky = g.createLinearGradient(0, 0, 0, Hh)
  for (const [o, c] of [[0, NIGHT], [0.36, '#16274a'], [0.54, '#2a4670'], [0.64, '#47678c'], [1, '#22344e']] as const) sky.addColorStop(o, c)
  g.fillStyle = sky
  g.fillRect(0, 0, W, Hh)
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(230,240,255,${0.2 + R() * 0.8})`
    const s = R() < 0.06 ? 3 : 1 + R()
    g.fillRect(R() * W, R() * Hh * 0.58, s, s * 2)
  }
  for (let i = 0; i < 130; i++) {
    const b = Math.floor(R() * 13)
    const [x, y, a, c] = [((b * 331) % W) + (R() - 0.5) * 320, Hh * (0.3 + ((b * 29) % 24) / 100) + (R() - 0.5) * 22, 40 + R() * 110, 4 + R() * 9]
    g.fillStyle = `rgba(140,170,215,${0.03 + R() * 0.08})`
    for (const d of [-W, 0, W]) {
      g.beginPath()
      g.ellipse(x + d, y, a, c, 0, 0, 7)
      g.fill()
    }
  }
  const ridge = (y: number, amp: number, color: string, f: number, seed: number, rough: number) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, Hh)
    for (let x = 0; x <= W; x += 4) {
      const a = (x / W) * 6.2832
      g.lineTo(x, Hh * y - Hh * amp * (0.5 + 0.5 * Math.sin(a * f + seed)) * (0.6 + 0.4 * Math.sin(a * (2 * f + 1) + seed * 3)) - rough * Math.abs(Math.sin(a * 190 + seed) + 0.6 * Math.sin(a * 331)))
    }
    g.lineTo(W, Hh)
    g.fill()
  }
  ridge(0.63, 0.14, '#3a5a80', 9, 1.2, 0)
  ridge(0.645, 0.1, '#2b4766', 12, 3, 1)
  ridge(0.67, 0.055, '#1e3644', 16, 0.5, 7)
  ridge(0.69, 0.04, '#162b30', 21, 2, 11)
}

/** Pleine lune et son halo, au-dessus du portique. */
function Moon() {
  const tex = useMemo(
    () =>
      canvasTex(512, (g, s) => {
        const c = s / 2
        const halo = g.createRadialGradient(c, c, s * 0.08, c, c, c)
        for (const [o, a] of [[0, 0.7], [0.22, 0.3], [0.5, 0.1], [1, 0]]) halo.addColorStop(o, `rgba(170,206,255,${a})`)
        g.fillStyle = halo
        g.fillRect(0, 0, s, s)
        g.beginPath()
        g.arc(c, c, s * 0.1, 0, 7)
        g.fillStyle = '#eef3fb'
        g.fill()
        g.clip()
        const R = rng(8)
        for (let i = 0; i < 26; i++) {
          g.fillStyle = `rgba(128,152,186,${0.1 + R() * 0.22})`
          g.beginPath()
          g.arc(c + (R() - 0.5) * s * 0.19, c + (R() - 0.5) * s * 0.19, s * (0.006 + R() * 0.026), 0, 7)
          g.fill()
        }
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-33.5, -0.4, -112]} userData={{ dim: true }} renderOrder={-1}>
      <planeGeometry args={[25, 25]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  )
}

const ROBES = ['#7a3a26', '#7d5a3c', '#4a4f5c', '#3d4660', '#6a4a34', '#8a7a5c', '#5a3a4a', '#39414a', '#8f6238']

function TempleEnv({ fx }: { fx: ArenaFx }) {
  const hype = useHype()
  const fans = useMemo<Fan[]>(() => {
    const R = rng(14)
    const out: Fan[] = []
    const sit = -0.42
    for (const b of BENCHES)
      for (let i = 0; i < b.n; i++) {
        const u = (i - (b.n - 1) / 2) * 0.78
        out.push({ x: b.x + u * Math.cos(b.ry), y: FLOOR_Y + sit, z: b.z - u * Math.sin(b.ry), rot: b.ry + (R() - 0.5) * 0.3, up: false, s: 0.97 + R() * 0.08 })
      }
    // Moines sur les terrasses du fond et de droite
    for (const [x, z] of [[-5.2, -17.2], [-4.2, -17.6], [3.4, -17.4], [5, -17.1], [6.2, -17.5], [13.2, -7], [13.9, -5.9], [14.4, -4.6], [14.9, -3.4]]) out.push({ x, y: FLOOR_Y + 0.74 - 0.78, z, rot: facing(x, z), s: 1 })
    // Tribune basse et dalles du premier plan
    for (const s of [-1, 1]) {
      for (let r = 0; r < 3; r++)
        for (let x = 9.7; x < 15.5; x += 0.92) if (R() > 0.16) out.push({ x: s * (x + (r % 2) * 0.4 + R() * 0.2), y: FLOOR_Y + 0.62 - 0.74, z: 5.4 - r * 1.25 + (R() - 0.5) * 0.3, rot: facing(s * x, 4 - r) + (R() - 0.5) * 0.3, up: R() < 0.2, s: 0.96 + R() * 0.1 })
      for (const [x, z] of [[4.1, 10.4], [5.2, 9.9], [6.1, 9.4], [7.1, 8.9], [5.3, 11.2], [6.5, 10.6], [7.5, 10.1]]) out.push({ x: s * x, y: FLOOR_Y - 0.74, z, rot: facing(s * x, z) + (R() - 0.5) * 0.3, up: R() < 0.2, s: 1 })
    }
    // Galerie d'entrée, derrière la caméra
    for (let x = -15; x <= 15; x += 1.5) if (R() > 0.25) out.push({ x, y: FLOOR_Y, z: 21.6 + R(), rot: Math.PI, up: R() < 0.2, s: 1 })
    return out
  }, [])
  const halos = useMemo<[number, number, number][]>(() => [...STONE_LAMPS.map(([x, z]): [number, number, number] => [x, FLOOR_Y + 1.62, z]), ...FIRES.map(([x, y, z]): [number, number, number] => [x, y + 0.5, z])], [])
  return (
    <>
      <color attach="background" args={[NIGHT]} />
      <fog attach="fog" args={['#22375a', 30, 120]} />
      <Dim fx={fx}>
        <hemisphereLight args={['#a9b6d6', '#54443a', 1.3]} />
        {/* Clair de lune, de face-gauche, et chaleur des braseros */}
        <KeyLight from={[-7, 17, 8]} color="#dfe4f2" intensity={1.6} range={15} />
        <directionalLight position={[8, 7, 14]} intensity={0.75} color="#ffcf9a" />
        {/* Contre-jour : visages éclairés quand la caméra filme vers l'avant */}
        <directionalLight position={[-5, 8, -14]} intensity={1.1} color="#c9d4f2" />
        {FIRES.map((at, i) => (
          <Fire key={i} at={at} seed={i + 1} />
        ))}
        <pointLight position={[10.6, 1.8, -13.6]} color="#ffa050" intensity={34} distance={12} decay={1.7} />
        <pointLight position={[0, 2, -19.6]} color="#ff8a4a" intensity={60} distance={18} decay={1.6} />
        <pointLight position={[-14, 2, -9]} color="#ff8a4a" intensity={36} distance={13} decay={1.7} />
        <Lift fx={fx} rest={15}>
          <Backdrop paint={paintNight} radius={118} y={-44} h={100} ch={1400} />
          <Moon />
        </Lift>
      </Dim>
      <Environment resolution={128} environmentIntensity={0.45}>
        <Lightformer form="rect" intensity={1.6} color="#9ab4ff" position={[-5, 7, 3]} scale={[8, 5, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.2} color="#ff9a50" position={[5, 1.5, 6]} scale={[6, 2, 1]} target={[0, 0, 0]} />
      </Environment>
      <Floor half={30} res={4096} paint={paintCourt} y={FLOOR_Y} bump={1.2} rough={0.9} />
      <Static mats={MATS} build={court} />
      <Static mats={MATS} build={buildings} shadow={false} />
      <Static mats={MATS} build={garden} shadow={false} />
      <Lanterns strings={STRINGS} />
      <Petals />
      <Glows at={halos} color="#ff9a3c" size={3} opacity={0.4} />
      <Fans list={fans} energy={() => (hype.current - 0.22) * 0.8} calm={0.05} shirts={ROBES} pants={ROBES} dim={0.9} />
    </>
  )
}

export const TEMPLE: ArenaScene = {
  Env: TempleEnv,
  ring: {
    mat: templeMat,
    ropes: [
      { y: ROPES[0], color: '#b8322a' },
      { y: ROPES[1], color: '#d0a042' },
      { y: ROPES[2], color: '#b8322a' },
    ],
    ropeR: 0.048,
    ropePaint: (g, s) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, s, s)
      g.strokeStyle = 'rgba(50,14,6,0.55)'
      g.lineWidth = s * 0.16
      for (let i = -1; i < 3; i++) {
        g.beginPath()
        g.moveTo(0, i * s * 0.5)
        g.lineTo(s, (i + 1) * s * 0.5)
        g.stroke()
      }
    },
    ties: GOLD,
    Body: TempleRing,
  },
  envIntensity: 0.45,
  bloom: 0.75,
  vignette: 0.55,
  wide: { pos: [0, 9.65, 26], look: [0, 1.45, 0], fov: 32 },
}
