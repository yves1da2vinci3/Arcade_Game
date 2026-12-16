/**
 * Éléments d'architecture et de jardin japonais, montés dans un `Kit` : toits de tuiles, murs à colombages, lanternes,
 * bambous, cerisiers, rochers. Partagés par le Dojo de Chat & Souris et le Temple de Boxe Royale.
 */
import * as THREE from 'three'
import { rng } from './envKit'
import type { Kit } from './kit'
import { bamboo, masonry, plaster, roofTiles, speck } from './paint'
import { rf } from './scenery'
import type { MatDef } from './Static'

export const leafPaint =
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

export const JAPAN_MATS: Record<string, MatDef> = {
  stone: { paint: masonry([116, 118, 112], 4), bump: 2, rough: 0.95 },
  shoji: { paint: plaster, bump: 0.6, rough: 0.95 },
  tiles: { paint: roofTiles, bump: 2.5, rough: 0.5, metal: 0.15, double: true },
  bamboo: { paint: bamboo, bump: 1.5, rough: 0.6 },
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

/** Lanterne de papier : globe lumineux, coiffes noires, gland. */
export function paperLamp(k: Kit, x: number, y: number, z: number, s = 1) {
  k.sphere('lamp', x, y, z, 0.2 * s, { seg: 14, sy: 1.25 })
  for (const d of [-1, 1]) k.cyl('dark', x, y + d * 0.245 * s, z, 0.1 * s, 0.05 * s, { seg: 10, color: '#1a1412' })
  for (let i = -2; i <= 2; i++) k.torus('wood', x, y + i * 0.075 * s, z, 0.2 * s * Math.sqrt(1 - Math.pow(i * 0.3, 2)) + 0.002, 0.005, { rx: Math.PI / 2, seg: 14, color: '#a0622a' })
  k.bar('dark', [x, y + 0.26 * s, z], [x, y + 0.55 * s, z], 0.008, { color: '#1a1412' })
  k.cyl('pad', x, y - 0.36 * s, z, 0.02 * s, 0.16 * s, { seg: 6, color: '#b8352c' })
}

/** Lanterne de pierre, foyer allumé. */
export function stoneLamp(k: Kit, x: number, y: number, z: number, s = 1) {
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
export function tileRoof(k: Kit, w: number, d: number, y: number, h: number) {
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

/** Mur blanc à colombages, rouges par défaut. */
export function timberWall(k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number, n: number, o: { lit?: number[]; door?: number; frame?: string } = {}) {
  const frame = o.frame ?? '#7c2a22'
  k.at([x, y, z], ry, () => {
    k.slab('shoji', 0, 0, -0.05, w, h, 0.1, { uv: 3, color: '#d9cdb4', ao: 0.25 })
    for (let i = 0; i <= n; i++) k.slab('wood', -w / 2 + (i * w) / n, 0, 0, 0.14, h, 0.16, { color: frame, uv: 0.8, bevel: 0.01 })
    for (const t of [0.06, h * 0.62, h - 0.07]) k.box('wood', 0, t, 0.005, w, 0.12, 0.14, { color: frame, uv: 0.8 })
    const c = w / n
    for (const i of o.lit ?? []) k.box('window', -w / 2 + (i + 0.5) * c, h * 0.42, 0.03, c * 0.66, h * 0.46, 0.04, { uv: 'fit' })
    if (o.door !== undefined) k.box('window', -w / 2 + (o.door + 0.5) * c, h * 0.36, 0.035, c * 0.9, h * 0.72, 0.04, { uv: 'fit', color: '#ffe0b0' })
  })
}

/** Bosquet de bambous autour de (r, f), repère de la caméra ; `y` : niveau du sol. */
export function bambooGrove(k: Kit, r: number, f: number, n: number, seed: number, spread = 2.4, y = -1.35, at: (r: number, f: number) => [number, number] = rf) {
  const R = rng(seed)
  for (let i = 0; i < n; i++) {
    const [x, z] = at(r + (R() - 0.5) * spread * 2, f + (R() - 0.5) * spread)
    const h = 5.5 + R() * 4
    const lx = (R() - 0.5) * 1.1
    const lz = (R() - 0.5) * 1.1
    const c = ['#5e7c34', '#6f8c3c', '#4d6a2c', '#86984a'][i % 4]
    for (let s = 0; s < 4; s++) k.bar('pad', [x + lx * (s / 4) ** 2, y + (h * s) / 4, z + lz * (s / 4) ** 2], [x + lx * ((s + 0.98) / 4) ** 2, y + (h * (s + 0.97)) / 4, z + lz * ((s + 0.98) / 4) ** 2], 0.05 - s * 0.006, { seg: 6, color: c })
    for (let l = 0; l < 7; l++) {
      const t = 0.35 + R() * 0.65
      k.decal('leaf', x + lx * t * t + (R() - 0.5) * 0.9, y + h * t, z + lz * t * t + (R() - 0.5) * 0.9, 1.5, 1.1, { ry: R() * 6, rx: (R() - 0.5) * 0.8, color: ['#4f7a30', '#6a9440', '#3f6428'][l % 3] })
    }
  }
}

/** Cerisier en fleurs. */
export function cherry(k: Kit, x: number, y: number, z: number, s: number, seed: number) {
  const R = rng(seed)
  k.bar('wood', [x, y, z], [x + 0.2 * s, y + 1.5 * s, z], 0.16 * s, { seg: 7, color: '#3c2a26' })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + R()
    const e: [number, number, number] = [x + 0.2 * s + Math.cos(a) * 1.5 * s, y + (2.3 + R() * 0.9) * s, z + Math.sin(a) * 1.5 * s]
    k.bar('wood', [x + 0.2 * s, y + 1.4 * s, z], e, 0.06 * s, { seg: 5, color: '#3c2a26' })
    for (let j = 0; j < 13; j++) k.decal('blossom', e[0] + (R() - 0.5) * 1.7 * s, e[1] + (R() - 0.4) * 1.1 * s, e[2] + (R() - 0.5) * 1.7 * s, 1.15 * s, 1.15 * s, { ry: R() * 6, rx: (R() - 0.5) * 1.6, color: ['#f0a2c0', '#e88ab0', '#f7bcd2'][j % 3] })
  }
}

/** Rocher arrondi. */
export function rock(k: Kit, x: number, y: number, z: number, s: number, R: () => number) {
  const g = new THREE.IcosahedronGeometry(s, 1)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const n = 1 + 0.16 * Math.sin(p.getX(i) * 9.1 / s + p.getZ(i) * 5.3 / s + x * 3)
    p.setXYZ(i, p.getX(i) * n * 1.15, p.getY(i) * n * 0.62, p.getZ(i) * n)
  }
  g.computeVertexNormals()
  k.add('rock', g, [x, y, z], { ry: R() * 6, uv: 1, color: ['#80847e', '#6c716c', '#93958c'][Math.floor(R() * 3)], ao: 0.35 })
}

