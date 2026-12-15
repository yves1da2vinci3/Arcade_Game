/**
 * Dojo de nuit : cour de pierre et terrasse de bois au-dessus du bassin à koïs, estrade rouge laquée en V, deux
 * tours, ponts arqués vers les pavillons ; toits de tuiles, lanternes, bambous, cerisiers et brume.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { canvasTex, rng } from '../envKit'
import type { Kit } from '../kit'
import { bamboo, boards, flagstones, masonry, plaster, plywood, roofTiles, speck } from '../paint'
import { BASE_MATS, bothSides, bounds, crateBox, drawObstacles, ladder, plankDeck, plyRamp, stairs } from '../props'
import { rigDojo, Rope } from '../rigs'
import { Fans, Floor, KeyLight, rf, Sky, type Fan, type FloorPen } from '../scenery'
import { Static, type MatDef } from '../Static'

const ARENA = chaseArenaOf('dojo')
/** Niveau du jardin, sous la terrasse. */
const G = -1.35
const RED = '#a8332c'
const DARK = '#4a2e1c'

const leafPaint =
  (a: string, b: string, n: number, len: number): MatDef['paint'] =>
  (g, s) => {
    g.clearRect(0, 0, s, s)
    const R = rng(n)
    for (let i = 0; i < n; i++) {
      const x = s * (0.12 + R() * 0.76)
      const y = s * (0.12 + R() * 0.76)
      g.save()
      g.translate(x, y)
      g.rotate(R() * 6.28)
      g.fillStyle = R() < 0.5 ? a : b
      g.beginPath()
      g.ellipse(0, 0, s * len, s * len * 0.24, 0, 0, 7)
      g.fill()
      g.restore()
    }
  }

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  ply: { paint: plywood('#7d5230', { hazard: 'both', panels: 5 }), bump: 0.8, rough: 0.75 },
  stone: { paint: masonry([116, 118, 112], 4), bump: 2, rough: 0.95 },
  shoji: { paint: plaster, bump: 0.6, rough: 0.95 },
  tiles: { paint: roofTiles, bump: 2.5, rough: 0.5, metal: 0.15, double: true },
  bamboo: { paint: bamboo, bump: 1.5, rough: 0.6 },
  tatami: {
    paint: (g, s) => {
      g.fillStyle = '#f2f0d0'
      g.fillRect(0, 0, s, s)
      for (let y = 0; y < s; y += 4) {
        g.fillStyle = y % 8 ? 'rgba(90,96,30,0.18)' : 'rgba(255,255,220,0.22)'
        g.fillRect(0, y, s, 2)
      }
      speck(g, s, 1800, 0.12)
    },
    size: 256,
    bump: 0.8,
    rough: 0.9,
  },
  lamp: { emissive: '#ffb45a', glow: 1.7, color: '#ffd9a0', rough: 0.9 },
  window: {
    paint: (g, s) => {
      g.fillStyle = '#ffd08a'
      g.fillRect(0, 0, s, s)
      const k = g.createRadialGradient(s / 2, s * 0.6, 0, s / 2, s * 0.6, s * 0.75)
      k.addColorStop(0, 'rgba(255,244,210,0.9)')
      k.addColorStop(1, 'rgba(150,80,24,0.75)')
      g.fillStyle = k
      g.fillRect(0, 0, s, s)
      g.fillStyle = '#4a2712'
      for (let i = 0; i <= 4; i++) g.fillRect((i * s) / 4 - 4, 0, 8, s)
      for (let i = 0; i <= 5; i++) g.fillRect(0, (i * s) / 5 - 4, s, 8)
    },
    size: 256,
    glowMap: true,
    glow: 0.95,
    noShadow: true,
  },
  leaf: { paint: leafPaint('#ffffff', '#b9c89a', 46, 0.11), size: 256, alpha: true, double: true, rough: 0.9 },
  blossom: { paint: leafPaint('#ffffff', '#ffc4da', 170, 0.042), size: 256, alpha: true, double: true, rough: 0.9 },
  rock: { paint: (g, s) => {
    g.fillStyle = '#d6d6d0'
    g.fillRect(0, 0, s, s)
    speck(g, s, 6000, 0.3, 5)
  }, size: 256, bump: 1.5, rough: 0.95 },
}

/** Cour de pierre au fond, terrasse de bois en L devant, filet blanc. */
function paintFloor({ g, s, m, px, line, rnd }: FloorPen) {
  const tile = (paint: (g: CanvasRenderingContext2D, s: number) => void, size: number) => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    paint(c.getContext('2d')!, size)
    return c
  }
  g.fillStyle = g.createPattern(tile(flagstones([132, 132, 122], 6), 760), 'repeat')!
  g.fillRect(0, 0, s, s)
  // Lames de bois : le long du bord sur chaque aile, coupées d'onglet
  const wood = tile(boards(7), 512)
  const wing = (pts: [number, number][], turn: boolean) => {
    g.save()
    g.beginPath()
    pts.forEach(([x, z], i) => (i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z))))
    g.closePath()
    g.clip()
    const p = g.createPattern(wood, 'repeat')!
    if (turn) p.setTransform(new DOMMatrix().rotate(90))
    g.fillStyle = p
    g.fillRect(0, 0, s, s)
    g.fillStyle = 'rgba(104,62,34,0.78)'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 80; i++) {
      g.fillStyle = `rgba(${i % 2 ? '30,16,8' : '190,140,96'},${rnd(0.04, 0.16)})`
      const a = rnd(-8, 8)
      const b = rnd(2.4, 8)
      if (turn) g.fillRect(px(b), px(a), rnd(6, 30), rnd(60, 260))
      else g.fillRect(px(a), px(b), rnd(60, 260), rnd(6, 30))
    }
    g.restore()
  }
  const I = 2.7
  wing([[-9, I], [I, I], [9, 9], [-9, 9]], false)
  wing([[I, -9], [I, I], [9, 9], [9, -9]], true)
  line([[-9, I], [I, I], [I, -9]], 0.16, '#3a2212')
  line([[-9, I - 0.1], [I - 0.1, I - 0.1], [I - 0.1, -9]], 0.04, 'rgba(0,0,0,0.6)')
  line([[-3.4, 7.2], [7.2, 7.2], [7.2, -3.4]], 0.12, 'rgba(236,230,214,0.85)')
  // Nattes posées sur la terrasse, devant
  for (const [x, z, w, h] of [[4.4, 4.4, 1.5, 0.74], [4.4, 5.18, 1.5, 0.74], [5.94, 4.4, 0.74, 1.52]] as const) {
    g.fillStyle = '#9aa05a'
    g.fillRect(px(x), px(z), w * m, h * m)
    g.fillStyle = 'rgba(60,70,24,0.25)'
    for (let q = 0; q < h * m; q += 4) g.fillRect(px(x), px(z) + q, w * m, 1.5)
    g.strokeStyle = '#39461f'
    g.lineWidth = 0.06 * m
    g.strokeRect(px(x), px(z), w * m, h * m)
  }
  // Pied des structures assombri, mousse au bord des pierres
  g.fillStyle = 'rgba(10,10,16,0.35)'
  g.fillRect(px(-8), px(-8), 3.4 * m, 10 * m)
  g.fillRect(px(-8), px(-8), 10 * m, 3.4 * m)
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(62,84,34,${rnd(0.1, 0.35)})`
    g.beginPath()
    g.ellipse(px(rnd(-5, I)), px(rnd(-5, I)), rnd(3, 22), rnd(2, 8), rnd(0, 3), 0, 7)
    g.fill()
  }
}

/** Jardin : terre, herbe, allées de dalles. */
function paintGarden({ g, s, px, rnd }: FloorPen) {
  g.fillStyle = '#3c4330'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = i % 3 ? `rgba(${rnd(40, 90)},${rnd(60, 100)},${rnd(30, 50)},0.28)` : `rgba(110,92,66,${rnd(0.1, 0.35)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(3, 34), rnd(2, 14), rnd(0, 3), 0, 7)
    g.fill()
  }
  const c = document.createElement('canvas')
  c.width = c.height = 340
  flagstones([126, 128, 122], 5)(c.getContext('2d')!, 340)
  const path = (pts: [number, number][], w: number) => {
    g.save()
    g.strokeStyle = g.createPattern(c, 'repeat')!
    g.lineWidth = w * (s / 56)
    g.lineJoin = 'round'
    g.beginPath()
    pts.forEach(([r, f], i) => {
      const [x, z] = rf(r, f)
      if (i) g.lineTo(px(x), px(z))
      else g.moveTo(px(x), px(z))
    })
    g.stroke()
    g.restore()
  }
  for (const d of [-1, 1]) {
    path([[d * 6.2, 6], [d * 9.5, 7.2], [d * 17, 6.5]], 3.4)
    const [lx, lz] = rf(d * 11.3, 6.6)
    const k = g.createRadialGradient(px(lx), px(lz), 0, px(lx), px(lz), 5 * (s / 56))
    k.addColorStop(0, 'rgba(255,160,80,0.6)')
    k.addColorStop(1, 'rgba(255,140,60,0)')
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
    path([[d * 17, -2], [d * 15, -5.5], [d * 6, -11.5], [0, -14]], 3)
  }
}

/** Garde-corps laqué : poteaux à chapeau noir, trois lisses. */
function lacquerRail(k: Kit, a: [number, number, number], b: [number, number, number], h = 0.85) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.max(1, Math.round(L / 1.15))
  const ax = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2])
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    k.slab('pad', x, y, z, 0.11, h + 0.06, 0.11, { color: RED, bevel: 0.012 })
    k.slab('pad', x, y + h + 0.06, z, 0.15, 0.07, 0.15, { color: '#2a2224', bevel: 0.02 })
    k.sphere('pad', x, y + h + 0.17, z, 0.055, { color: '#2a2224', seg: 8 })
  }
  for (const y of [0.28, 0.56, h - 0.03]) k.bar('pad', [a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], y > 0.7 ? 0.045 : 0.03, { square: true, color: y > 0.7 ? '#bb3b32' : RED })
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    k.slab('pad', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.28, a[2] + (b[2] - a[2]) * t, ax ? 0.05 : 0.04, h - 0.34, ax ? 0.04 : 0.05, { color: RED })
  }
}

/** Lanterne de papier : globe lumineux, coiffes noires, gland. */
function paperLamp(k: Kit, x: number, y: number, z: number, s = 1) {
  k.sphere('lamp', x, y, z, 0.2 * s, { seg: 14, sy: 1.25 })
  for (const d of [-1, 1]) k.cyl('dark', x, y + d * 0.245 * s, z, 0.1 * s, 0.05 * s, { seg: 10, color: '#1a1412' })
  for (let i = -2; i <= 2; i++) k.torus('wood', x, y + i * 0.075 * s, z, 0.2 * s * Math.sqrt(1 - Math.pow(i * 0.3, 2)) + 0.002, 0.005, { rx: Math.PI / 2, seg: 14, color: '#a0622a' })
  k.bar('dark', [x, y + 0.26 * s, z], [x, y + 0.55 * s, z], 0.008, { color: '#1a1412' })
  k.cyl('pad', x, y - 0.36 * s, z, 0.02 * s, 0.16 * s, { seg: 6, color: '#b8352c' })
}

/** Lanterne de pierre, foyer allumé. */
function stoneLamp(k: Kit, x: number, y: number, z: number, s = 1) {
  const c = '#8f928c'
  k.cyl('rock', x, y + 0.08 * s, z, 0.3 * s, 0.16 * s, { seg: 6, color: c })
  k.cyl('rock', x, y + 0.42 * s, z, 0.13 * s, 0.56 * s, { seg: 8, r2: 0.1 * s, color: c })
  k.cyl('rock', x, y + 0.75 * s, z, 0.16 * s, 0.12 * s, { seg: 6, r2: 0.27 * s, color: c })
  k.box('lamp', x, y + 0.95 * s, z, 0.24 * s, 0.24 * s, 0.24 * s)
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('rock', x + a * 0.14 * s, y + 0.95 * s, z + b * 0.14 * s, 0.06 * s, 0.28 * s, 0.06 * s, { color: c })
  k.cyl('rock', x, y + 1.18 * s, z, 0.42 * s, 0.2 * s, { seg: 6, r2: 0.09 * s, color: '#7c7f7a' })
  k.sphere('rock', x, y + 1.33 * s, z, 0.07 * s, { seg: 8, color: c })
}

/** Toit japonais à quatre pans, pentes creuses et coins relevés. */
function tileRoof(k: Kit, w: number, d: number, y: number, h: number) {
  const ridge = Math.max(0.6, w - d)
  const N = 10
  const M = 7
  const at = (side: number, u: number, v: number): THREE.Vector3 => {
    const up = h * Math.pow(v, 1.55) + 0.34 * Math.pow(Math.abs(u), 3.2) * Math.pow(1 - v, 2)
    if (side < 2) {
      const s = side ? -1 : 1
      const e = (u * w) / 2
      const r = (u * ridge) / 2
      return new THREE.Vector3((e + (r - e) * v) * s, y + up, ((d / 2) * (1 - v)) * s)
    }
    const s = side === 2 ? 1 : -1
    return new THREE.Vector3((w / 2 + (ridge / 2 - w / 2) * v) * s, y + up, ((-u * d) / 2) * (1 - v) * s)
  }
  for (let side = 0; side < 4; side++) {
    const P: number[] = []
    const U: number[] = []
    const W = side < 2 ? w : d
    const quad = (u0: number, u1: number, v0: number, v1: number) => {
      for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]]) {
        const p = at(side, u, v)
        P.push(p.x, p.y, p.z)
        U.push((u * W * (1 - v * (side < 2 ? 1 - ridge / w : 1))) / 3.2, (v * d) / 2 / 2.1)
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) quad(-1 + (2 * i) / N, -1 + (2 * (i + 1)) / N, j / M, (j + 1) / M)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
    g.computeVertexNormals()
    k.add('tiles', g, [0, 0, 0], { color: '#8d9cc0' })
    // Rive : bandeau de bois et rang de tuiles rondes
    for (let i = 0; i < N; i++) {
      const a = at(side, -1 + (2 * i) / N, 0)
      const b = at(side, -1 + (2 * (i + 1)) / N, 0)
      k.bar('wood', [a.x, a.y - 0.07, a.z], [b.x, b.y - 0.07, b.z], 0.06, { square: true, color: '#5a2a20' })
      k.bar('tiles', [a.x, a.y + 0.02, a.z], [b.x, b.y + 0.02, b.z], 0.07, { seg: 6, color: '#5a6684' })
    }
    // Arêtier
    for (let j = 0; j < M; j++) {
      const a = at(side, 1, j / M)
      const b = at(side, 1, (j + 1) / M)
      k.bar('tiles', [a.x, a.y + 0.06, a.z], [b.x, b.y + 0.06, b.z], 0.11, { seg: 6, color: '#5a6684' })
    }
  }
  k.box('tiles', 0, y + h + 0.12, 0, ridge + 0.5, 0.3, 0.26, { uv: 1, color: '#5a6684' })
  for (const s of [-1, 1]) k.sphere('tiles', s * (ridge / 2 + 0.25), y + h + 0.24, 0, 0.2, { seg: 8, color: '#4c5874' })
}

/** Mur blanc à colombages rouges. */
function timberWall(k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number, n: number, o: { lit?: number[]; door?: number } = {}) {
  k.at([x, y, z], ry, () => {
    k.slab('shoji', 0, 0, -0.05, w, h, 0.1, { uv: 3, color: '#d9cdb4', ao: 0.25 })
    for (let i = 0; i <= n; i++) k.slab('wood', -w / 2 + (i * w) / n, 0, 0, 0.14, h, 0.16, { color: '#7c2a22', uv: 0.8, bevel: 0.01 })
    for (const t of [0.06, h * 0.62, h - 0.07]) k.box('wood', 0, t, 0.005, w, 0.12, 0.14, { color: '#7c2a22', uv: 0.8 })
    const c = w / n
    for (const i of o.lit ?? []) k.box('window', -w / 2 + (i + 0.5) * c, h * 0.42, 0.03, c * 0.66, h * 0.46, 0.04, { uv: 'fit' })
    if (o.door !== undefined) k.box('window', -w / 2 + (o.door + 0.5) * c, h * 0.36, 0.035, c * 0.9, h * 0.72, 0.04, { uv: 'fit', color: '#ffe0b0' })
  })
}

function structures(k: Kit) {
  for (const s of ARENA.surfaces) {
    const b = bounds(s)
    const [w, d] = [s.hw * 2, s.hd * 2]
    const left = s.x < s.z
    if (s.skin === 'redDeck') {
      plankDeck(k, b.x0, b.x1, b.z0, b.z1, s.top, '#a83a30', { alongZ: left, w: 0.26, t: 0.07 })
      // Rives laquées et pilotis
      for (const e of [-1, 1]) {
        k.box('pad', s.x, s.top - 0.17, s.z + e * (s.hd - 0.05), w, 0.2, 0.12, { color: '#6e211d', bevel: 0.012 })
        k.box('pad', s.x + e * (s.hw - 0.05), s.top - 0.17, s.z, 0.12, 0.2, d, { color: '#6e211d', bevel: 0.012 })
      }
      const nx = Math.max(1, Math.round(w / 1.7))
      const nz = Math.max(1, Math.round(d / 1.7))
      for (let i = 0; i <= nx; i++)
        for (let j = 0; j <= nz; j++) {
          if (i && i < nx && j && j < nz) continue
          k.slab('wood', b.x0 + 0.1 + ((w - 0.2) * i) / nx, 0, b.z0 + 0.1 + ((d - 0.2) * j) / nz, 0.17, s.top - 0.07, 0.17, { color: '#6a241d', uv: 0.8, bevel: 0.015, ao: 0.4 })
        }
      k.slab('dark', s.x, 0.02, s.z, w - 0.5, s.top - 0.3, d - 0.5, { color: '#0d0a0c' })
    } else if (s.skin === 'dojoTower') {
      k.slab('shoji', s.x, 0, s.z, w - 0.1, s.top - 0.1, d - 0.1, { uv: 3, color: '#d8cbb0', ao: 0.4 })
      for (const sx of [-1, 0, 1])
        for (const sz of [-1, 0, 1]) {
          if (!sx && !sz) continue
          k.slab('wood', s.x + sx * (s.hw - 0.07), 0, s.z + sz * (s.hd - 0.07), 0.17, s.top, 0.17, { color: '#96302a', uv: 0.8, bevel: 0.015, ao: 0.3 })
        }
      for (const y of [0.1, 0.95, 1.65, s.top - 0.16])
        for (const e of [-1, 1]) {
          k.box('wood', s.x, y, s.z + e * (s.hd - 0.05), w, 0.14, 0.13, { color: '#96302a', uv: 0.8 })
          k.box('wood', s.x + e * (s.hw - 0.05), y, s.z, 0.13, 0.14, d, { color: '#96302a', uv: 0.8 })
        }
      // Claustra de bambou au soubassement
      for (const e of [-1, 1]) for (let i = 0; i < 12; i++) {
        k.slab('bamboo', b.x0 + 0.15 + (i * (w - 0.3)) / 11, 0.2, s.z + e * (s.hd - 0.02), 0.05, 0.66, 0.04, { color: '#c9b27c' })
        k.slab('bamboo', s.x + e * (s.hw - 0.02), 0.2, b.z0 + 0.15 + (i * (d - 0.3)) / 11, 0.04, 0.66, 0.05, { color: '#c9b27c' })
      }
      plankDeck(k, b.x0 - 0.06, b.x1 + 0.06, b.z0 - 0.06, b.z1 + 0.06, s.top, '#8d6440', { alongZ: left, w: 0.24, t: 0.08 })
      if (left) k.box('hazard', b.x1 + 0.065, s.top - 0.05, s.z, 0.03, 0.14, d, { uv: 0.4 })
      else k.box('hazard', s.x, s.top - 0.05, b.z1 + 0.065, w, 0.14, 0.03, { uv: 0.4 })
    } else if (s.skin === 'planks') plyRamp(k, s, { mat: 'ply', frame: '#5a3822', lip: false })
    else if (s.skin === 'stoneStairs') stairs(k, s, 'stone', { color: '#d4d6cc', n: 4, uv: 1.6 })
  }
  bothSides((m, side) => {
    const rail = (a: [number, number], b: [number, number], y: number, h?: number) => {
      const [x0, z0] = m(...a)
      const [x1, z1] = m(...b)
      lacquerRail(k, [x0, y, z0], [x1, y, z1], h)
    }
    rail([-7.92, 4.12], [-6.2, 4.12], 2.4, 0.75)
    rail([-7.92, 3.5], [-7.92, 4.12], 2.4, 0.75)
    rail([-7.92, 1.68], [-6.7, 1.68], 2.4, 0.75)
    rail([-3.08, 2.9], [-3.08, 4.1], 1.2, 0.62)
    rail([-7.92, -7.9], [-7.92, -5.4], 1.2)
    const [lx, lz] = m(-5.52, 3.9)
    ladder(k, lx, 1.2, lz, 1.2, side ? 0 : Math.PI / 2, '#6d4527', 'wood')
    if (!side) {
      crateBox(k, -5.28, 1.2, 2.55, 0.6, 0.58, 0.6, 0.12, '#a87a48')
      crateBox(k, -5.3, 1.78, 2.5, 0.5, 0.48, 0.5, 0.5, '#96683a')
    }
    // Pont arqué, de la tour au pavillon
    const A = m(-7.2, 2.95)
    const B = m(-15.2, 1.2)
    bridge(k, [A[0] + (side ? 0 : -0.8), 2.4, A[1] + (side ? -0.8 : 0)], [B[0], 2.75, B[1]], 1.5)
  })
  drawObstacles(k, ARENA.obstacles, { crate: '#a87a48', rail: '#5c626b', wood: '#80532f' })
  rigDojo(k)
}

/** Pont de planches, dos d'âne, garde-corps rouges. */
function bridge(k: Kit, a: [number, number, number], b: [number, number, number], w: number) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const L = Math.hypot(B.x - A.x, B.z - A.z)
  const ry = Math.atan2(B.x - A.x, B.z - A.z)
  const n = Math.round(L / 0.3)
  const yAt = (t: number) => a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * 0.55
  k.at([A.x, 0, A.z], ry, () => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      k.box('wood', 0, yAt(t) - 0.05, t * L, w, 0.07, L / n - 0.02, { color: i % 3 ? '#8a6140' : '#785236', uv: 1.1, shift: i * 0.3, rx: -Math.atan((Math.cos(t * Math.PI) * Math.PI * 0.55) / L) })
    }
    const S = 6
    for (const s of [-1, 1])
      for (let i = 0; i < S; i++) {
        lacquerRail(k, [(s * w) / 2, yAt(i / S), (i / S) * L], [(s * w) / 2, yAt((i + 1) / S), ((i + 1) / S) * L], 0.72)
        k.bar('wood', [s * (w / 2 - 0.12), yAt(i / S) - 0.2, (i / S) * L], [s * (w / 2 - 0.12), yAt((i + 1) / S) - 0.2, ((i + 1) / S) * L], 0.11, { square: true, color: '#6a241d' })
      }
    for (const t of [0.3, 0.7]) for (const s of [-1, 1]) k.slab('wood', s * (w / 2 - 0.12), G, t * L, 0.2, yAt(t) - G - 0.2, 0.2, { color: '#4f2c1a', uv: 0.8 })
  })
}

function bambooGrove(k: Kit, r: number, f: number, n: number, seed: number, spread = 2.4) {
  const R = rng(seed)
  for (let i = 0; i < n; i++) {
    const [x, z] = rf(r + (R() - 0.5) * spread * 2, f + (R() - 0.5) * spread)
    const h = 5.5 + R() * 4
    const lx = (R() - 0.5) * 1.1
    const lz = (R() - 0.5) * 1.1
    const c = ['#5e7c34', '#6f8c3c', '#4d6a2c', '#86984a'][i % 4]
    for (let s = 0; s < 4; s++) k.bar('pad', [x + lx * (s / 4) ** 2, G + (h * s) / 4, z + lz * (s / 4) ** 2], [x + lx * ((s + 0.98) / 4) ** 2, G + (h * (s + 0.97)) / 4, z + lz * ((s + 0.98) / 4) ** 2], 0.05 - s * 0.006, { seg: 6, color: c })
    for (let l = 0; l < 7; l++) {
      const t = 0.35 + R() * 0.65
      k.decal('leaf', x + lx * t * t + (R() - 0.5) * 0.9, G + h * t, z + lz * t * t + (R() - 0.5) * 0.9, 1.5, 1.1, { ry: R() * 6, rx: (R() - 0.5) * 0.8, color: ['#4f7a30', '#6a9440', '#3f6428'][l % 3] })
    }
  }
}

function cherry(k: Kit, x: number, y: number, z: number, s: number, seed: number) {
  const R = rng(seed)
  k.bar('wood', [x, y, z], [x + 0.2 * s, y + 1.5 * s, z], 0.16 * s, { seg: 7, color: '#3c2a26' })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + R()
    const e: [number, number, number] = [x + 0.2 * s + Math.cos(a) * 1.5 * s, y + (2.3 + R() * 0.9) * s, z + Math.sin(a) * 1.5 * s]
    k.bar('wood', [x + 0.2 * s, y + 1.4 * s, z], e, 0.06 * s, { seg: 5, color: '#3c2a26' })
    for (let j = 0; j < 13; j++) k.decal('blossom', e[0] + (R() - 0.5) * 1.7 * s, e[1] + (R() - 0.4) * 1.1 * s, e[2] + (R() - 0.5) * 1.7 * s, 1.15 * s, 1.15 * s, { ry: R() * 6, rx: (R() - 0.5) * 1.6, color: ['#f0a2c0', '#e88ab0', '#f7bcd2'][j % 3] })
  }
}

function rock(k: Kit, x: number, y: number, z: number, s: number, R: () => number) {
  const g = new THREE.IcosahedronGeometry(s, 1)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const n = 1 + 0.16 * Math.sin(p.getX(i) * 9.1 / s + p.getZ(i) * 5.3 / s + x * 3)
    p.setXYZ(i, p.getX(i) * n * 1.15, p.getY(i) * n * 0.62, p.getZ(i) * n)
  }
  g.computeVertexNormals()
  k.add('rock', g, [x, y, z], { ry: R() * 6, uv: 1, color: ['#80847e', '#6c716c', '#93958c'][Math.floor(R() * 3)], ao: 0.35 })
}

const PONDS: [number, number, number, number][] = [
  [0, 11.6, 12.5, 4.6],
  [-13.4, 1.6, 3.6, 3],
  [13.4, 1.6, 3.6, 3],
]

function garden(k: Kit) {
  const R = rng(77)
  // Dessous de la terrasse : poutre de rive, pilotis
  k.slab('wood', 0, -0.36, 8.12, 16.5, 0.34, 0.24, { color: '#5b3820', uv: 1.2 })
  k.slab('wood', 8.12, -0.36, 0, 0.24, 0.34, 16.5, { color: '#5b3820', uv: 1.2 })
  k.slab('stone', -8.1, G, 0, 0.3, -G, 16.4, { uv: 1.7, color: '#b8bcb4' })
  k.slab('stone', 0, G, -8.1, 16.4, -G, 0.3, { uv: 1.7, color: '#b8bcb4' })
  for (let u = -7.8; u <= 8; u += 2.6) {
    for (const [x, z] of [[u, 7.95], [7.95, u]]) {
      k.slab('wood', x, G, z, 0.26, -G - 0.02, 0.26, { color: '#4a2c19', uv: 0.8 })
      k.cyl('rock', x, G + 0.08, z, 0.3, 0.24, { seg: 8, color: '#7a7d78' })
    }
  }
  bothSides((m, side) => {
    // Marches vers le jardin
    const [sx, sz] = m(-1.4, 8.25)
    k.at([sx, 0, sz], side ? Math.PI / 2 : 0, () => {
      for (let i = 0; i < 5; i++) {
        k.box('wood', 0, -0.14 - i * 0.25, 0.2 + i * 0.34, 3.2, 0.08, 0.36, { color: i % 2 ? '#77502f' : '#6b4527', uv: 1.1 })
        k.box('dark', 0, -0.26 - i * 0.25, 0.06 + i * 0.34, 3.1, 0.2, 0.03, { color: '#1c110a' })
      }
      for (const s of [-1, 1]) k.bar('wood', [s * 1.62, -0.06, 0], [s * 1.62, G + 0.05, 1.75], 0.09, { square: true, color: '#5b3820' })
    })
    // Pavillon : socle de pierre, galerie, murs à colombages, toit
    const [px, pz] = m(-19, 0.2)
    k.at([px, 0, pz], side ? 0 : Math.PI / 2, () => {
      k.slab('stone', 0, G, 0, 11, 2.2, 8, { uv: 2.2, color: '#a4aaa4', ao: 0.2 })
      k.slab('wood', 0, 2.5, 0.4, 12, 0.22, 8.6, { color: '#7a4f30', uv: 1.4 })
      for (let x = -5.6; x <= 5.7; x += 1.6) k.slab('wood', x, 0.8, 4.45, 0.2, 1.7, 0.2, { color: '#6a241d', uv: 0.8 })
      lacquerRail(k, [-5.8, 2.72, 4.6], [side ? 0.6 : -2.2, 2.72, 4.6])
      lacquerRail(k, [side ? 2.2 : -0.6, 2.72, 4.6], [5.8, 2.72, 4.6])
      for (const s of [-1, 1]) lacquerRail(k, [s * 5.8, 2.72, 4.6], [s * 5.8, 2.72, 0])
      timberWall(k, 0, 2.72, 2.4, 10, 2.9, 0, 5, { lit: [0, 1, 3], door: 2 })
      for (const s of [-1, 1]) timberWall(k, s * 5, 2.72, -0.6, 6, 2.9, (s * Math.PI) / 2, 3, { lit: [1] })
      for (let x = -5.6; x <= 5.7; x += 2.8) k.slab('wood', x, 2.72, 4.3, 0.2, 3, 0.2, { color: '#8f2f27', uv: 0.8, bevel: 0.02 })
      k.box('wood', 0, 5.65, 4.3, 12, 0.2, 0.2, { color: '#7c2a22' })
      tileRoof(k, 14.4, 11.6, 5.7, 2.7)
      for (const x of [-4.2, 0, 4.2]) paperLamp(k, x, 4.95, 4.75, 1.25)
    })
    // Toit du premier plan, lanterne au coin
    const d = side ? 1 : -1
    const [hx, hz] = rf(d * 15.8, 7.4)
    k.at([hx, 0, hz], side ? 0 : Math.PI / 2, () => {
      k.slab('shoji', 0, G, 0, 5.4, 1.9, 4, { uv: 3, color: '#cbbd9e' })
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.slab('wood', a * 2.7, G, b * 2, 0.2, 2.1, 0.2, { color: '#6a3a24', uv: 0.8 })
      tileRoof(k, 8.4, 6.6, 0.6, 1.9)
    })
    const [gx, gz] = rf(d * 11.3, 6.6)
    paperLamp(k, gx, 0.35, gz, 1.5)
    k.bar('wood', [gx, G, gz], [gx, 1.2, gz], 0.05, { color: DARK })
    // Mur d'enceinte au fond, coiffé de tuiles
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = m(-14.5, -15 + i * 4.2)
      k.at([wx, 0, wz], side ? 0 : Math.PI / 2, () => {
        k.slab('shoji', 0, G, 0, 4.2, 3.2, 0.4, { uv: 3, color: '#9b9484', ao: 0.4 })
        for (const x of [-2.1, 0]) k.slab('wood', x, G, 0.2, 0.16, 3.2, 0.12, { color: '#4a2e1f', uv: 0.8 })
        k.box('wood', 0, G + 1, 0.21, 4.2, 0.14, 0.08, { color: '#4a2e1f' })
        for (const s of [-1, 1]) k.box('tiles', 0, G + 3.42, s * 0.36, 4.24, 0.08, 0.9, { rx: s * 0.5, uv: 1.6, color: '#7c8bb0' })
        k.bar('tiles', [-2.1, G + 3.66, 0], [2.1, G + 3.66, 0], 0.13, { color: '#5a6684' })
        if (i % 2) paperLamp(k, 1.1, G + 2.5, 0.5, 1.1)
      })
    }
    for (const [r, f, s] of [[10.6, 3.9, 1.15], [13.4, -3.2, 1.2], [4.6, -13.4, 1.1]] as const) {
      const [x, z] = rf(d * r, f)
      stoneLamp(k, x, G, z, s)
    }
    bambooGrove(k, d * 17.4, 1.5, 16, side ? 5 : 8, 1.6)
    bambooGrove(k, d * 5.6, -20.5, 20, side ? 12 : 15, 3)
    bambooGrove(k, d * 11, -23, 14, side ? 22 : 25, 3)
    const [cx, cz] = rf(d * 10.4, -15.8)
    cherry(k, cx, G, cz, 1.7, side ? 3 : 9)
    const [ox, oz] = rf(d * 14.6, 4.3)
    cherry(k, ox, G - 0.6, oz, side ? 1 : 0.8, side ? 14 : 17)
    // Buissons
    for (let i = 0; i < 7; i++) {
      const [bx, bz] = rf(d * (9.5 + R() * 7), -8 + R() * 14)
      for (let j = 0; j < 10; j++) k.decal('leaf', bx + (R() - 0.5) * 1.1, G + 0.25 + R() * 0.5, bz + (R() - 0.5) * 1.1, 0.9, 0.9, { ry: R() * 6, rx: (R() - 0.5), color: ['#33521f', '#466a2a', '#2b4519'][j % 3] })
    }
  })
  // Pierres des bassins, pierres de gué, nénuphars
  for (const [r, f, a, b] of PONDS) {
    const n = Math.round((a + b) * 3.6)
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.283
      const [x, z] = rf(r + Math.cos(t) * a, f + Math.sin(t) * b)
      if (Math.abs(x) < 8.3 && Math.abs(z) < 8.3) continue
      rock(k, x, G + 0.06, z, 0.34 + R() * 0.22, R)
    }
    for (let i = 0; i < 34; i++) {
      const t = R() * 6.28
      const q = 0.5 + R() * 0.42
      const [x, z] = rf(r + Math.cos(t) * a * q, f + Math.sin(t) * b * q)
      if (Math.abs(x) < 8.4 && Math.abs(z) < 8.4) continue
      k.cyl('leafpad', x, G + 0.1, z, 0.13 + R() * 0.12, 0.012, { seg: 9, color: i % 2 ? '#56803a' : '#3f6a30' })
    }
  }
  for (const d of [-1, 1]) for (let i = 0; i < 5; i++) {
    const [x, z] = rf(d * (4.6 + i * 1.05), 9.2 + Math.sin(i * 2) * 0.35 - i * 0.2)
    if (Math.abs(x) < 8.5 && Math.abs(z) < 8.5) continue
    k.cyl('rock', x, G + 0.08, z, 0.4, 0.26, { seg: 9, color: '#8b8f88' })
  }
}

/** Carpes koï : tournent lentement dans les bassins. */
function Koi() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const fish = useMemo(() => {
    const R = rng(31)
    return Array.from({ length: 16 }, (_, i) => {
      const p = PONDS[i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0]
      return { p, a: R() * 6.28, q: 0.45 + R() * 0.4, v: (0.1 + R() * 0.12) * (R() < 0.5 ? 1 : -1), s: 0.8 + R() * 0.5 }
    })
  }, [])
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.1, 10, 6)
    g.scale(1, 0.5, 2.9)
    const p = g.getAttribute('position')
    // Queue pincée et aplatie
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.12) p.setX(i, p.getX(i) * Math.max(0.15, 1 + (p.getZ(i) + 0.12) * 5))
    return g
  }, [])
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        g.fillStyle = '#fff4ea'
        g.fillRect(0, 0, s, s)
        g.fillStyle = '#e8552a'
        for (const [x, y, r] of [[20, 40, 26], [80, 70, 30], [110, 20, 18], [50, 110, 20]]) {
          g.beginPath()
          g.arc(x, y, r, 0, 7)
          g.fill()
        }
      }),
    [],
  )
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    fish.forEach((f, i) => {
      const t = f.a + clock.elapsedTime * f.v
      const [x, z] = rf(f.p[0] + Math.cos(t) * f.p[2] * f.q, f.p[1] + Math.sin(t) * f.p[3] * f.q)
      const e = 0.02 * Math.sign(f.v)
      const [x2, z2] = rf(f.p[0] + Math.cos(t + e) * f.p[2] * f.q, f.p[1] + Math.sin(t + e) * f.p[3] * f.q)
      o.position.set(x, G + 0.09, z)
      o.rotation.y = Math.atan2(x2 - x, z2 - z) + Math.sin(clock.elapsedTime * 5 + i) * 0.12
      o.scale.setScalar(f.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, fish.length]} frustumCulled={false}>
      <meshStandardMaterial map={tex} roughness={0.4} emissive="#4a2a1a" emissiveIntensity={0.5} />
    </instancedMesh>
  )
}

/** Nappes de brume qui dérivent au ras du jardin. */
function Mist() {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        k.addColorStop(0, 'rgba(170,190,225,0.5)')
        k.addColorStop(1, 'rgba(170,190,225,0)')
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [],
  )
  useFrame(({ clock }) => {
    ref.current?.children.forEach((c, i) => (c.position.y = -0.3 + Math.sin(clock.elapsedTime * 0.2 + i) * 0.25))
  })
  return (
    <group ref={ref}>
      {[[-9, -12], [9, -12], [0, -15], [-15, -5], [15, -5], [-5, -18], [6, -19]].map(([r, f], i) => {
        const [x, z] = rf(r, f)
        return (
          <sprite key={i} position={[x, 0, z]} scale={[14, 4.2, 1]}>
            <spriteMaterial map={tex} depthWrite={false} opacity={0.42} fog={false} />
          </sprite>
        )
      })}
    </group>
  )
}

export function DojoEnv({ sim }: { sim: ChaseSim }) {
  const fans = useMemo<Fan[]>(() => {
    const out: Fan[] = []
    for (const s of [0, 1])
      for (const [i, u] of [-4.9, -3.9, -3.4, 2.6, 3.3, 4.6, 5.2].entries()) {
        const [x, z] = s ? [u, -14.9] : [-14.9, -u]
        out.push({ x, y: 2.72, z, rot: Math.atan2(-x, -z), up: i % 3 === 1, s: 0.96 + (i % 3) * 0.04 })
      }
    return out
  }, [])
  return (
    <>
      <color attach="background" args={['#131b2e']} />
      <fog attach="fog" args={['#1a2438', 26, 62]} />
      <Sky
        stops={[
          [0, '#070b18'],
          [0.35, '#101a30'],
          [0.5, '#24324c'],
          [1, '#1a2438'],
        ]}
      />
      <hemisphereLight args={['#8ea6dc', '#3a3026', 1.15]} />
      <KeyLight from={[-5, 17, 9]} color="#b9c8f2" intensity={1.9} />
      <directionalLight position={[12, 8, 10]} intensity={0.55} color="#ffd8b0" />
      {/* Lumière chaude des galeries ; les autres lanternes ont leur lueur peinte au sol (paintGarden) */}
      {(
        [
          [rf(-13, -5), 4.2, 60, 16],
          [rf(13, -5), 4.2, 60, 16],
        ] as const
      ).map(([[x, z], y, i, d], n) => (
        <pointLight key={n} position={[x, y, z]} color="#ff9a44" intensity={i} distance={d} decay={1.8} />
      ))}
      <Floor half={8} paint={paintFloor} bump={1.4} rough={0.85} />
      <Floor half={28} paint={paintGarden} y={G} bump={1} rough={1} />
      <Static mats={MATS} build={structures} />
      <Static mats={{ ...MATS, leafpad: { rough: 0.8 } }} build={garden} shadow={false} />
      {PONDS.map(([r, f, a, b], i) => {
        const [x, z] = rf(r, f)
        return (
          <mesh key={i} position={[x, G + 0.07 + i * 0.001, z]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} scale={[a, b, 1]}>
            <circleGeometry args={[1, 48]} />
            <meshStandardMaterial color="#12303f" roughness={0.08} metalness={0.55} transparent opacity={0.82} />
          </mesh>
        )
      })}
      <Koi />
      <Mist />
      <Rope sim={sim} top={4.1} />
      <Fans list={fans} sim={sim} calm={0.1} />
    </>
  )
}
