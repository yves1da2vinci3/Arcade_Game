/**
 * Les Cascades (docs/ref/boxe-arena-cascades.jpg) : ring posé sur une plateforme de pierre au sommet d'un piton, entre
 * deux falaises à chute d'eau. Pont de pierre à gauche, pont suspendu à droite, tribunes de bois sous des toiles,
 * portique doré suspendu, vallée de jungle et rivière au fond.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { RING_ROT } from '../../../game/config'
import { rng } from '../../chase/envKit'
import { leafPaint, rock, JAPAN_MATS } from '../../chase/japan'
import type { Kit } from '../../chase/kit'
import { boards, flagstones, masonry, metal, speck, type Paint } from '../../chase/paint'
import { Fans, KeyLight, frondPaint, palm, type Fan } from '../../chase/scenery'
import { Static, type MatDef } from '../../chase/Static'
import { drawStand, standFans, type Stand } from '../../dodge/envs/stands'
import { Backdrop, Dim, FLOOR_Y, Glows, Lift, Puffs, useHype } from '../common'
import { cascadesMat } from '../mats'
import { BACK, F, H, LEFT, P, RIGHT, brassLamp, eachSide, pad, steps, stool, tiedPost } from '../ringKit'
import type { ArenaFx, ArenaScene } from '../theme'

const GOLD = '#c8963a'
const RED = '#c8413c'
const BLUE = '#2f62b8'
const SKY = '#a9cfe0'
/** Niveau de la rivière, au fond de la gorge. */
const RIVER = -15
const ROPES = [0.4, 0.72, 1.04, 1.36]
/** Repère du ring → monde. */
const w = (x: number, z: number): [number, number] => [(x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2]

// ───────────── Matières ─────────────

const cliffPaint: Paint = (g, s) => {
  const R = rng(19)
  const rnd = (a: number, b: number) => a + R() * (b - a)
  g.fillStyle = '#e6d8bd'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 260; i++) {
    const [x, y, l] = [rnd(0, s), rnd(-60, s), rnd(30, 190)]
    const k = g.createLinearGradient(0, y, 0, y + l)
    const c = i % 2 ? '140,108,74' : '255,250,232'
    k.addColorStop(0, `rgba(${c},0)`)
    k.addColorStop(0.5, `rgba(${c},${rnd(0.08, 0.26)})`)
    k.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = k
    g.fillRect(x, y, rnd(2, 16), l)
  }
  // Failles : grands traits verticaux, cassures horizontales
  g.lineCap = 'round'
  for (let i = 0; i < 30; i++) {
    g.strokeStyle = `rgba(92,68,48,${rnd(0.2, 0.55)})`
    g.lineWidth = rnd(1, 3)
    let [x, y] = [rnd(0, s), rnd(-40, s)]
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < rnd(3, 9); k++) g.lineTo((x += rnd(-12, 12)), (y += rnd(12, 46)))
    if (i % 3 === 0) g.lineTo(x + rnd(-70, 70), y + rnd(-10, 10))
    g.stroke()
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(92,112,52,${rnd(0.08, 0.3)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(10, 50), rnd(5, 18), 0, 0, 7)
    g.fill()
  }
  speck(g, s, 2600, 0.12)
}

const foliagePaint: Paint = (g, s) => {
  const R = rng(23)
  g.fillStyle = '#8fa06a'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 1500; i++) {
    const v = R()
    g.fillStyle = v < 0.35 ? 'rgba(40,62,30,0.5)' : v < 0.75 ? 'rgba(196,210,130,0.5)' : 'rgba(246,248,186,0.55)'
    g.save()
    g.translate(R() * s, R() * s)
    g.rotate(R() * 6.3)
    g.beginPath()
    g.ellipse(0, 0, 5 + R() * 11, 3 + R() * 5, 0, 0, 7)
    g.fill()
    g.restore()
  }
}

/** Jupe de l'estrade : turquoise, chevrons dorés. */
const apronPaint: Paint = (g, s) => {
  g.fillStyle = '#1f8a88'
  g.fillRect(0, 0, s, s)
  g.fillStyle = '#17706f'
  g.fillRect(0, 0, s, s * 0.1)
  g.fillRect(0, s * 0.93, s, s * 0.07)
  g.strokeStyle = '#c79a45'
  const n = 14
  for (const [y, h, lw] of [[0.6, 0.3, 7], [0.78, 0.3, 4]] as const) {
    g.lineWidth = lw
    g.beginPath()
    for (let i = 0; i <= n * 2; i++) g.lineTo((i / (n * 2)) * s, s * (y - (i % 2 ? h : 0) * 0.8))
    g.stroke()
  }
  g.fillStyle = '#c79a45'
  for (let i = 0; i < n; i++) {
    g.save()
    g.translate(((i + 1) / n) * s, s * 0.3)
    g.scale(0.25, 1)
    g.rotate(Math.PI / 4)
    g.fillRect(-14, -14, 28, 28)
    g.restore()
  }
  speck(g, s, 1200, 0.12)
}

/** Toile de fanion : emblème d'or (couronne et chevrons). */
const flagPaint =
  (base: string): Paint =>
  (g, s) => {
    g.clearRect(0, 0, s, s)
    g.fillStyle = base
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(s, 0)
    g.lineTo(s, s)
    g.lineTo(s / 2, s * 0.84)
    g.lineTo(0, s)
    g.fill()
    g.strokeStyle = '#eec65a'
    g.fillStyle = '#eec65a'
    g.lineWidth = s * 0.035
    g.strokeRect(s * 0.08, -s * 0.05, s * 0.84, s * 0.87)
    g.beginPath()
    for (const [x, y] of [[0.26, 0.42], [0.22, 0.2], [0.38, 0.31], [0.5, 0.14], [0.62, 0.31], [0.78, 0.2], [0.74, 0.42]]) g.lineTo(x * s, y * s)
    g.fill()
    for (const y of [0.5, 0.62]) {
      g.beginPath()
      g.moveTo(s * 0.26, s * y)
      g.lineTo(s * 0.5, s * (y + 0.12))
      g.lineTo(s * 0.74, s * y)
      g.stroke()
    }
  }

const MATS: Record<string, MatDef> = {
  stone: { paint: masonry([205, 192, 166], 4), bump: 1.6, rough: 0.95 },
  slabs: { paint: (g, s) => {
    flagstones([206, 196, 170], 5)(g, s)
    g.fillStyle = 'rgba(196,184,156,0.42)'
    g.fillRect(0, 0, s, s)
  }, bump: 1, rough: 0.95 },
  block: { paint: (g, s) => {
    g.fillStyle = '#f2ebda'
    g.fillRect(0, 0, s, s)
    speck(g, s, 5000, 0.2, 5)
  }, size: 256, bump: 1, rough: 0.95 },
  cliff: { paint: cliffPaint, bump: 2.2, rough: 0.97 },
  rock: JAPAN_MATS.rock,
  grass: { paint: foliagePaint, bump: 1.2, rough: 1 },
  foliage: { paint: foliagePaint, bump: 1, rough: 1 },
  leaf: { paint: leafPaint('#ffffff', '#c2d49a', 60, 0.1), size: 256, alpha: true, double: true, rough: 0.95 },
  frond: { paint: frondPaint, size: 256, alpha: true, double: true, rough: 0.9 },
  wood: { paint: boards(5), bump: 1.1, rough: 0.85 },
  stand: { paint: boards(5), bump: 1, rough: 0.9 },
  seat: { paint: boards(3), rough: 0.9 },
  rail: { rough: 0.9 },
  rope: { rough: 0.95 },
  brass: { paint: metal(0.3), size: 256, rough: 0.42, metal: 0.45 },
  steel: { rough: 0.4, metal: 0.5 },
  pad: { rough: 0.6 },
  dark: { rough: 0.7 },
  lamp: { emissive: '#ffc660', color: '#ffe0a0', glow: 1.9, noShadow: true },
  canvasTeal: { paint: flagPaint('#1f9a94'), size: 256, alpha: true, double: true, rough: 0.95 },
  canvasRed: { paint: flagPaint('#d0453f'), size: 256, alpha: true, double: true, rough: 0.95 },
  canvasGold: { paint: flagPaint('#dba13a'), size: 256, alpha: true, double: true, rough: 0.95 },
  apron: { paint: apronPaint, rough: 0.8 },
}

// ───────────── Ring ─────────────

function ringBody(k: Kit) {
  k.slab('pad', 0, F, 0, 2 * H, -F - 0.004, 2 * H, { color: '#176e6c' })
  eachSide(k, (side) => {
    k.decal('apron', 0, F / 2, 0.012, 2 * H, -F)
    k.box('pad', 0, -0.03, 0.02, 2 * H + 0.06, 0.09, 0.08, { color: '#3cb0aa', bevel: 0.02 })
    if (side === 3) steps(k, 'wood', 1.6, { w: 1.7, n: 4, depth: 1.7, color: '#c99a56', side: '#a97a3c' })
  })
  pad(k, LEFT, BLUE)
  pad(k, RIGHT, RED)
  pad(k, BACK, '#efece4', { y1: 1.62, w: 0.36 })
  tiedPost(k, LEFT, ROPES, { color: '#2c5cb0', tie: '#274f9a' })
  tiedPost(k, RIGHT, ROPES, { color: '#b83632', tie: '#8f2a28' })
  tiedPost(k, BACK, [], { color: '#274f9a', h: 1.9, gap: 0.05, tie: BLUE })
  // Coin de devant : pilier de pierre à lanternes
  const c = P + 0.42
  k.at([-c, F, c], 0, () => {
    k.slab('block', 0, -0.1, 0, 0.92, 0.5, 0.92, { color: '#a99a7c', bevel: 0.05, uv: 1 })
    k.slab('block', 0, 0.38, 0, 0.66, 2.2, 0.66, { color: '#b5a688', bevel: 0.05, uv: 1, ao: 0.2 })
    k.slab('block', 0, 2.5, 0, 0.78, 0.42, 0.78, { color: '#c3b596', bevel: 0.09, uv: 1 })
    for (const y of [0.62, 2.28]) k.slab('brass', 0, y, 0, 0.71, 0.12, 0.71, { color: GOLD, bevel: 0.02 })
    for (const [x, z] of [[-0.48, 0], [0, 0.48]]) brassLamp(k, x, 2.2, z, 0.95)
  })
  for (const [x, z] of [[-3.55, -3.9], [3.6, -3.75], [3.75, 3.55]]) stool(k, x, 0, z, { top: '#c49a58', leg: '#9a7238' })
  stool(k, -6, F, -4.4, { top: '#d6b05c', leg: '#8a6a34', h: 0.8 })
  stool(k, 2.8, F, 5.9, { top: '#d6b05c', leg: '#8a6a34', h: 0.8 })
}
const CascadesRing = () => <Static mats={MATS} build={ringBody} />

// ───────────── Relief ─────────────

const wob = (x: number, y: number, z: number) => Math.sin(x * 1.31 + z * 0.7) * 0.5 + Math.sin(x * 0.47 - z * 1.9 + y * 0.23) * 0.7 + Math.sin(z * 2.7 + y * 0.61 + x * 2.1) * 0.28

/**
 * Falaise le long d'une ligne brisée (monde), de `y0` à `y1`. Elle regarde à droite du sens du tracé ; `lean` : recul
 * par mètre de haut ; `closed` : piton fermé.
 */
function cliff(k: Kit, pts: [number, number][], y0: number, y1: number, o: { color?: string; rough?: number; lean?: number; closed?: boolean; step?: number } = {}) {
  const line = o.closed ? [...pts, pts[0]] : pts
  const step = o.step ?? 1.15
  const cols: { x: number; z: number; nx: number; nz: number }[] = []
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(L / step))
    for (let j = 0; j < n + (i === line.length - 2 ? 1 : 0); j++) cols.push({ x: a[0] + ((b[0] - a[0]) * j) / n, z: a[1] + ((b[1] - a[1]) * j) / n, nx: -(b[1] - a[1]) / L, nz: (b[0] - a[0]) / L })
  }
  const rows = Math.max(2, Math.round((y1 - y0) / (step * 1.5)))
  // Colonnes de roche de 2 à 3 pas de large, coupées de paliers : chaque bloc a sa saillie et sa teinte
  const hash = (a: number, b: number) => Math.abs(Math.sin(a * 127.1 + b * 311.7 + pts[0][0] * 7.7) * 43758.5453) % 1
  const blockOf = (i: number, j: number) => {
    const c = Math.floor((i + wob(i * 0.6, 0, j * 0.1)) / 2.4)
    return [c, Math.floor((j + hash(c, 9) * 4) / (2.2 + hash(c, 4) * 2.4))]
  }
  const at = (i: number, j: number) => {
    const c = cols[i]
    const y = y0 + ((y1 - y0) * j) / rows
    const [u, v] = blockOf(i, j)
    const d = (hash(u, v) - 0.5) * 2.1 * (o.rough ?? 0.75) + wob(c.x * 0.4, y * 0.3, c.z * 0.4) * 0.7 * (o.rough ?? 0.75) - (y - y0) * (o.lean ?? 0.06)
    const jy = j === 0 || j === rows ? 0 : wob(c.z, i * 3.1, y) * 0.35
    return [c.x + c.nx * d, y + jy, c.z + c.nz * d]
  }
  const base = new THREE.Color(o.color ?? '#b79a72')
  const tints = [1.12, 1, 0.9, 0.78]
  const pos: number[][] = tints.map(() => [])
  for (let i = 0; i < cols.length - 1; i++)
    for (let j = 0; j < rows; j++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      const [u, v] = blockOf(i, j)
      pos[Math.floor(hash(v + 3, u) * 4)].push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  pos.forEach((q, i) => {
    if (!q.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3))
    g.computeVertexNormals()
    k.add('cliff', g, [0, 0, 0], { uv: 5, color: `#${base.clone().multiplyScalar(tints[i]).getHexString()}` })
  })
}

/** Dessus plat d'un relief (herbe, dalles). */
function ground(k: Kit, mat: string, pts: [number, number][], y: number, color: string, uv = 3) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))))
  g.rotateX(-Math.PI / 2)
  k.add(mat, g, [0, y, 0], { uv, color })
}

/** Houppier : boules de feuillage cabossées, quelques feuilles qui dépassent. */
const GREENS = ['#6b8a48', '#7f9c52', '#5a7840', '#98ad5e', '#4d6a3c']
function clump(k: Kit, R: () => number, x: number, y: number, z: number, r: number, o: { n?: number; leaves?: number; tint?: number; flat?: number } = {}) {
  const n = o.n ?? 5
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28
    const d = i ? r * (0.35 + R() * 0.5) : 0
    const q = r * (i ? 0.45 + R() * 0.3 : 0.75)
    const g = new THREE.IcosahedronGeometry(q, 2)
    const p = g.getAttribute('position')
    for (let j = 0; j < p.count; j++) {
      const f = 1 + 0.2 * wob((p.getX(j) / q) * 3.4 + i, (p.getY(j) / q) * 7, (p.getZ(j) / q) * 3.4)
      p.setXYZ(j, p.getX(j) * f, p.getY(j) * f * (o.flat ?? 0.8), p.getZ(j) * f)
    }
    g.computeVertexNormals()
    k.add('foliage', g, [x + Math.cos(a) * d, y + (R() - 0.35) * r * 0.5, z + Math.sin(a) * d], { uv: Math.max(1.4, r * 0.9), color: GREENS[Math.floor(R() * 5)], ao: 0.45 })
  }
  for (let i = 0; i < (o.leaves ?? 8); i++) {
    const a = R() * 6.28
    const e = R() * 1.3
    k.decal('leaf', x + Math.cos(a) * Math.cos(e) * r * 1.05, y + Math.sin(e) * r * 0.75, z + Math.sin(a) * Math.cos(e) * r * 1.05, r * 0.75, r * 0.6, { ry: R() * 6, rx: (R() - 0.5) * 1.4, color: GREENS[i % 4] })
  }
}

/** Fougère : palmes basses en rosette. */
function fern(k: Kit, x: number, y: number, z: number, s: number, seed: number) {
  for (let i = 0; i < 9; i++) {
    const L = s * (0.9 + 0.2 * Math.sin(i * 2.3 + seed))
    const pts: [number, number][] = [0, 0.25, 0.5, 0.75, 1].map((u) => [u * L, L * (0.75 * u - 0.7 * u * u)])
    k.sheet('frond', pts, L * 0.5, [x, y, z], (i / 9) * 6.28 + seed, { color: i % 2 ? '#5d8f3c' : '#7aab48' })
  }
}

/** Liane : chaînette d'un point à un autre, feuilles. */
function vine(k: Kit, a: [number, number, number], b: [number, number, number], sag: number) {
  const pts: [number, number, number][] = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t])
  }
  for (let i = 0; i < 8; i++) k.bar('rope', pts[i], pts[i + 1], 0.035, { color: '#4c6a2c', seg: 5 })
  for (let i = 1; i < 8; i++) k.decal('leaf', pts[i][0], pts[i][1] - 0.12, pts[i][2], 0.55, 0.5, { ry: i * 1.9, color: GREENS[i % 4] })
}

// ───────────── Architecture ─────────────

/** Bloc de rive : pierres taillées le long d'un bord, agrafes dorées. */
function curb(k: Kit, a: [number, number], b: [number, number], y: number, o: { h?: number; t?: number; clamp?: number } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ry = -Math.atan2(b[1] - a[1], b[0] - a[0])
  const h = o.h ?? 0.5
  const t = o.t ?? 0.95
  k.at([a[0], y, a[1]], ry, () => {
    const n = Math.max(1, Math.round(L / 1.15))
    for (let i = 0; i < n; i++) {
      const c = ['#b3a587', '#a69777', '#bfb193', '#9c8e70'][(i * 7 + Math.round(L)) % 4]
      k.slab('block', ((i + 0.5) * L) / n, -h, 0, L / n - 0.05, h + 0.02 + (i % 3) * 0.02, t, { color: c, bevel: 0.07, uv: 1, ao: 0.25 })
    }
    const m = o.clamp ?? Math.round(L / 3.4)
    for (let i = 0; i < m; i++) {
      const x = ((i + 0.5) * L) / m
      k.slab('brass', x, -h * 1.5, 0, 0.42, h * 1.5 + 0.08, t + 0.06, { color: GOLD, bevel: 0.03 })
      for (const s of [-1, 1]) k.sphere('brass', x, -h * 1.1, s * (t / 2 + 0.04), 0.06, { seg: 8, color: '#8f6a26' })
    }
  })
}

/** Pilier à caméra de télévision, bras tourné vers le ring (`dir` : ±1 le long de x du monde). */
function cameraPillar(k: Kit, x: number, z: number, dir: number) {
  k.at([x, FLOOR_Y, z], 0, () => {
    k.slab('block', 0, -1.4, 0, 2, 1.75, 2, { color: '#a89878', bevel: 0.1, uv: 1.4 })
    for (let i = 0; i < 5; i++) k.slab('block', 0, 0.35 + i * 0.94, 0, 0.98 - (i % 2) * 0.05, 0.92, 0.98 - (i % 2) * 0.05, { color: i % 2 ? '#b0a080' : '#a39474', bevel: 0.06, uv: 1.2 })
    k.slab('block', 0, 5.02, 0, 1.16, 0.42, 1.16, { color: '#c0b08e', bevel: 0.1, uv: 1.2 })
    for (const y of [0.75, 3.45]) k.slab('brass', 0, y, 0, 1.06, 0.14, 1.06, { color: GOLD, bevel: 0.02 })
    for (const s of [-1, 1]) k.slab('brass', s * 0.3, 0.35, 0.52, 0.2, 0.7, 0.08, { color: GOLD, bevel: 0.03 })
    k.bar('wood', [0, 4.75, 0], [dir * 2.5, 4.75, 0.3], 0.13, { square: true, color: '#6f4a2c', uv: 1 })
    k.bar('wood', [dir * 0.45, 3.7, 0.05], [dir * 1.6, 4.7, 0.18], 0.09, { square: true, color: '#7d5633', uv: 1 })
    // Caméra
    k.at([dir * 2.1, 4.1, 0.28], dir > 0 ? -0.35 : Math.PI + 0.35, () => {
      k.bar('steel', [0, 0.25, 0], [0, 0.66, 0], 0.03, { color: '#3a3c42' })
      k.torus('steel', 0, 0.62, 0, 0.16, 0.03, { color: '#5a5c62', ry: Math.PI / 2 })
      k.box('dark', 0, 0, 0, 0.82, 0.34, 0.3, { color: '#2c2e35', bevel: 0.04, rz: -0.18 })
      k.box('dark', -0.12, 0.24, 0, 0.5, 0.12, 0.16, { color: '#1c1d22', bevel: 0.02, rz: -0.18 })
      k.cyl('dark', 0.52, -0.1, 0, 0.13, 0.34, { color: '#17181c', rz: Math.PI / 2 - 0.18, seg: 14 })
      k.cyl('dark', 0.7, -0.13, 0, 0.17, 0.08, { color: '#33363d', rz: Math.PI / 2 - 0.18, seg: 14 })
    })
    for (const s of [-1, 1]) brassLamp(k, s * 0.62, 3.1, 0.2, 1.25)
  })
}

function platform(k: Kit) {
  const S = 6.5
  k.at([0, 0, 0], RING_ROT, () => {
    k.slab('slabs', 0, F - 0.6, 0, 2 * S, 0.6, 2 * S, { uv: 4.4, color: '#b3a588' })
    const c: [number, number][] = [[-S, -S], [S, -S], [S, S], [-S, S]]
    for (let i = 0; i < 4; i++) curb(k, c[i], c[(i + 1) % 4], F + 0.06, { h: 0.62 })
    // Dessous : ceinture de bois, corbeaux
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      k.at([Math.sin(a) * S, 0, Math.cos(a) * S], a, () => {
        k.slab('wood', 0, F - 1.05, -0.1, 2 * S - 0.4, 0.42, 0.5, { color: '#6b4a2e', uv: 1.6 })
        k.slab('stone', 0, F - 2.3, -0.55, 2 * S - 1, 1.3, 0.6, { uv: 2.4, color: '#a3957a' })
        for (const x of [-4.4, -1.5, 1.5, 4.4]) k.slab('brass', x, F - 1.15, 0.14, 0.3, 0.62, 0.1, { color: GOLD, bevel: 0.03 })
        for (let u = -5.5; u < 6; u += 1.9) vine(k, [u, F - 0.8, 0.3], [u + 1.5, F - 0.9, 0.3], 1 + 0.6 * Math.abs(Math.sin(u * 2.1)))
      })
    }
    for (const [x, z] of c) {
      k.slab('block', x * 0.97, F - 1.9, z * 0.97, 1.9, 1.5, 1.9, { color: '#a59678', bevel: 0.12, uv: 1.5 })
      k.slab('block', x * 0.92, F - 2.7, z * 0.92, 1.4, 0.9, 1.4, { color: '#93856a', bevel: 0.12, uv: 1.5 })
    }
    // Pont de pierre, devant à gauche : tablier, parapets bas, arche
    k.slab('slabs', -9.6, F - 0.6, 2.2, 6.4, 0.58, 5, { uv: 4.4, color: '#b9ac8c' })
    for (const z of [-0.3, 4.7]) curb(k, [-12.9, z], [-S - 0.4, z], F + 0.16, { h: 0.6, t: 0.7, clamp: 2 })
    for (const z of [-0.15, 4.55]) {
      const pts: [number, number][] = [[-3.4, -0.5], [3.4, -0.5], [3.4, -5.4]]
      for (let i = 0; i <= 12; i++) pts.push([2.7 * Math.cos((i / 12) * Math.PI), -5.4 + 4 * Math.sin((i / 12) * Math.PI)])
      pts.push([-3.4, -5.4])
      k.profile('stone', pts, 0.5, [-9.8, F, z], Math.PI / 2, { uv: 2.2, color: '#a89a7e' })
    }
    k.slab('stone', -6.7, F - 9, 2.2, 1, 8.6, 4.6, { uv: 2.2, color: '#95876c' })
    // Pont suspendu, devant à droite
    const n = 22
    const y = (t: number) => F - 0.1 - 0.9 * t - Math.sin(Math.PI * t) * 1.1
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      k.box('wood', 0.4, y(t), S + 0.5 + t * 5, 1.5, 0.07, 0.2, { color: i % 3 ? '#8d643c' : '#77522f', uv: 1, shift: i * 0.3 })
    }
    for (const s of [-0.78, 0.78]) {
      for (let i = 0; i < 10; i++) {
        const [a, b] = [i / 10, (i + 1) / 10]
        const q = (t: number, dy: number): [number, number, number] => [0.4 + s, y(t) + dy, S + 0.5 + t * 5]
        k.bar('rope', q(a, 0.95), q(b, 0.95), 0.035, { color: '#a98a5a' })
        k.bar('rope', q(a, 0.05), q(b, 0.05), 0.035, { color: '#8d7148' })
        k.bar('rope', q(a, 0), q(a, 0.95), 0.016, { color: '#a98a5a' })
        k.bar('rope', q((a + b) / 2, 0), q(a, 0.95), 0.012, { color: '#a98a5a' })
      }
      for (const [z, y0] of [[S + 0.4, F], [S + 5.6, F - 1]] as const) k.slab('wood', 0.4 + s, y0 - 0.3, z, 0.2, 1.5, 0.2, { color: '#6b4a2e', bevel: 0.02 })
    }
  })
  for (const s of [-1, 1]) cameraPillar(k, s * 9.1, -0.2, -s)
}

/** Voile tendue entre quatre mâts. */
function sail(k: Kit, mat: string, x: number, y: number, z: number, ry: number, W: number, D: number) {
  k.at([x, y, z], ry, () => {
    const N = 8
    const h = (u: number, v: number) => 0.9 * (u * u + v * v) * 0.5 + (u * v > 0 ? 0.35 : -0.15) * Math.abs(u * v) - 0.35 * v
    const pos: number[] = []
    const uv: number[] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++)
        for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) {
          const [u, v] = [((i + a) / N) * 2 - 1, ((j + b) / N) * 2 - 1]
          const pinch = 1 - 0.1 * (1 - Math.abs(u * v))
          pos.push((u * W * pinch) / 2, h(u, v), (v * D * pinch) / 2)
          uv.push((u + 1) / 2, 0.22 + (1 - (v + 1) / 2) * 0.7)
        }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    k.add(mat, g)
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar('wood', [(a * W) / 2, -3.6, (b * D) / 2], [(a * W) / 2, h(a, b) + 0.25, (b * D) / 2], 0.07, { color: '#5e4128' })
  })
}

/** Mât à fanion vertical. */
function pennant(k: Kit, mat: string, x: number, y: number, z: number, ry: number, h = 3.6) {
  k.at([x, y, z], ry, () => {
    k.bar('wood', [0, 0, 0], [0, h, 0], 0.055, { color: '#6d4c30' })
    k.bar('wood', [-0.08, h - 0.15, 0], [0.85, h - 0.15, 0], 0.035, { color: '#6d4c30' })
    k.decal(mat, 0.45, h - 1.05, 0.02, 0.7, 1.7)
  })
}

const facing = (x: number, z: number) => Math.atan2(-x, -z)
const STANDS: Stand[] = [
  { x: -14.2, z: -4.6, ry: facing(-14.2, -4.6), w: 9, rows: 5, aisles: [0.5], y0: 0.2 },
  { x: -14.4, z: 4.2, ry: facing(-14.4, 4.2) - 0.1, w: 6, rows: 4, y0: -0.3 },
  { x: 14.6, z: -5.2, ry: facing(14.6, -5.2), w: 9, rows: 5, aisles: [-0.5], y0: 0.2 },
  { x: 16.6, z: 3.6, ry: facing(16.6, 3.6), w: 6.4, rows: 4, y0: -0.3 },
]

function tribunes(k: Kit) {
  const wood = { step: '#a87a4c', rail: '#7a5432', seat: '#8f6238', stairs: '#b98b5a', flank: '#8a6340' }
  for (const s of STANDS) {
    k.at([0, FLOOR_Y, 0], 0, () => drawStand(k, s, wood))
    k.at([s.x, FLOOR_Y, s.z], s.ry, () => {
      // Ponton de planches devant, garde-corps, soubassement
      k.slab('wood', 0, -0.25, 0.9, s.w + 0.6, 0.26, 2.2, { color: '#9a6d42', uv: 1.6 })
      k.railing('wood', [-s.w / 2, 0, 1.9], [s.w / 2, 0, 1.9], { h: 0.85, every: 0.8, rails: 2, r: 0.045, color: '#8d633c' })
      for (let x = -s.w / 2; x <= s.w / 2; x += 1.5) k.bar('wood', [x, -2.4, 0.4], [x, -0.2, 1.7], 0.1, { square: true, color: '#6b4a2e' })
      k.slab('stone', 0, -0.1, -4.6, s.w + 1.6, s.rows * 0.4 + 0.9, 0.7, { uv: 2.4, color: '#b5a78a' })
    })
  }
  // Terrasse du public debout, devant à droite
  k.at([0, 0, 0], RING_ROT, () => {
    k.slab('wood', 3.6, F - 1.28, 14.4, 13.4, 0.28, 5.4, { color: '#a3754a', uv: 1.7 })
    k.railing('wood', [-3, F - 1, 11.8], [-0.5, F - 1, 11.8], { h: 0.9, every: 0.8, rails: 2, r: 0.05, color: '#8d633c' })
    k.railing('wood', [1.3, F - 1, 11.8], [10.2, F - 1, 11.8], { h: 0.9, every: 0.8, rails: 2, r: 0.05, color: '#8d633c' })
    k.railing('wood', [-3, F - 1, 11.8], [-3, F - 1, 17], { h: 0.9, every: 0.8, rails: 2, r: 0.05, color: '#8d633c' })
    for (let x = -2.8; x < 10.4; x += 1.8) k.bar('wood', [x, F - 4.4, 13.4], [x, F - 1.2, 12], 0.12, { square: true, color: '#6b4a2e' })
    pennant(k, 'canvasTeal', 1.9, F - 1, 11.9, -0.9, 3)
  })
  sail(k, 'canvasTeal', -16.4, 4.4, -5.4, 1.25, 5.6, 4.6)
  sail(k, 'canvasTeal', -16.6, 2.5, 4.4, 1.7, 4.8, 4)
  sail(k, 'canvasGold', 17, 4.5, -6, -1.2, 5.6, 4.6)
  sail(k, 'canvasRed', 18.6, 2.5, 3.6, -1.7, 4.8, 4)
  pennant(k, 'canvasTeal', -12.7, FLOOR_Y, -8.4, 0.5, 4.8)
  pennant(k, 'canvasTeal', -10.9, FLOOR_Y, -7, 0.5, 4)
  pennant(k, 'canvasRed', 11.6, FLOOR_Y, -7, -0.6, 3.8)
  pennant(k, 'canvasGold', 13.3, FLOOR_Y, -9, -0.6, 4.9)
}

function relief(k: Kit) {
  const R = rng(91)
  // Piton du ring
  const spire: [number, number][] = Array.from({ length: 10 }, (_, i) => {
    const a = (-i / 10) * 6.283
    const r = 5.9 + (i % 3) * 0.5
    return [Math.sin(a) * r, Math.cos(a) * r]
  })
  cliff(k, spire.slice().reverse(), RIVER - 1, F - 2, { closed: true, lean: 0.1, rough: 0.9, color: '#a58a66' })
  // Falaise de gauche (derrière le ring), chute de gauche dans son creux
  cliff(k, [[-46, -2], [-31, -13], [-21.5, -16], [-19, -19.5], [-13.4, -19.5], [-11.6, -17.2], [-5.6, -19], [-4, -25], [-6, -40]], RIVER, 6.4, { color: '#b79b73', lean: 0.05, rough: 1 })
  cliff(k, [[-12.4, -19], [-7, -20.6], [-6, -30], [-10, -44]], 4, 9.6, { color: '#b3966c', rough: 0.9 })
  ground(k, 'grass', [[-60, 0], [-31, -14], [-21.5, -17], [-19, -20], [-13.4, -20], [-11.6, -18.5], [-6.4, -20.5], [-7, -31], [-24, -33], [-60, -30]], 5.6, '#6f9647', 4)
  // Falaise de droite, plus loin et plus basse
  cliff(k, [[13, -44], [14.5, -26], [16.4, -20.6], [17.6, -19.6], [22.4, -19.6], [24, -17.5], [32, -14], [50, -4]], RIVER, 3.2, { color: '#b0946c', lean: 0.05, rough: 1 })
  ground(k, 'grass', [[16, -30], [14.8, -27], [16.6, -21.4], [22.4, -20.6], [24.4, -18.6], [32, -15], [60, -2], [60, -24], [34, -30]], 2.5, '#7aa04c', 4)
  // Terres des tribunes et du pont, de part et d'autre
  const left: [number, number][] = [[-9.4, -9.5], [-10.9, -2], [-10.6, 4.4], [-5.2, 10.4], [-4.6, 13.6], [-9, 19], [-20, 24], [-40, 18], [-40, -8], [-24, -14]]
  cliff(k, left.slice(0, 8).reverse(), RIVER, FLOOR_Y - 0.1, { color: '#a58a66', lean: 0.02, rough: 0.6 })
  ground(k, 'grass', left, FLOOR_Y - 0.06, '#86a650')
  const right: [number, number][] = [[10.6, -10], [12.4, -2], [13.4, 4], [12, 9], [10.4, 14], [14, 22], [40, 20], [40, -6], [24, -14]]
  cliff(k, right.slice(0, 7), RIVER, FLOOR_Y - 1.1, { color: '#a58a66', lean: 0.02, rough: 0.6 })
  ground(k, 'grass', right, FLOOR_Y - 1, '#7d9d4b')
  cliff(k, [[12.4, -12], [13.1, -2], [14.3, 4.8], [16, 9]], FLOOR_Y - 1.4, FLOOR_Y - 0.1, { color: '#a58a66', rough: 0.4 })
  ground(k, 'grass', [[12.6, -11], [13.3, -2], [14.4, 4.6], [16.2, 9], [40, 12], [40, -8], [24, -14]], FLOOR_Y - 0.08, '#7d9d4b')
  // Lèvre d'herbe entre la falaise et la terrasse droite, et ses buissons
  ground(k, 'grass', [[11.7, -6], [11.8, -2], [12.5, 1.5], [12.7, 4], [14.2, 4], [13.6, -6]], FLOOR_Y - 1.06, '#7d9d4b')
  for (const [x, z] of [[12.4, -0.4], [12.9, 1.2], [13.2, 2.8]]) clump(k, R, x, FLOOR_Y - 0.8, z, 0.6, { n: 3, leaves: 6 })
  // Sentier de terre vers le pont
  ground(k, 'block', [[-8.9, 5.6], [-5.6, 9], [-7.8, 12.6], [-13, 15], [-17, 12.4], [-12.4, 8.8]], FLOOR_Y - 0.03, '#c79f62')
  // Lit des chutes, rochers
  for (const [x, z, n, y] of [[-16.2, -16.4, 9, RIVER], [20, -16.6, 9, RIVER], [-16.4, -21, 7, 5.8], [20, -21, 7, 2.8]] as const) for (let i = 0; i < n; i++) rock(k, x + (R() - 0.5) * 8, y, z + (R() - 0.5) * 2.4, 0.7 + R() * 0.8, R)
  for (let i = 0; i < 12; i++) {
    const [x, z] = w(-12.4 - R() * 2.4, i % 2 ? 5.4 + R() * 2 : -1.4 - R() * 1.6)
    rock(k, x, FLOOR_Y, z, 0.3 + R() * 0.45, R)
  }
  // Jungle : crêtes, pied des falaises, bords des terres
  const along = (pts: [number, number][], y: number, n: number, r: number, back = 2, leaves = 6) => {
    for (let i = 0; i < n; i++) {
      const t = ((i + R() * 0.6) / n) * (pts.length - 1)
      const j = Math.min(pts.length - 2, Math.floor(t))
      const f = t - j
      clump(k, R, pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f + (R() - 0.5) * back, y + R() * 0.4 * r, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f - R() * back, r * (0.7 + R() * 0.6), { leaves })
    }
  }
  along([[-40, -8], [-31, -15], [-22, -18]], 6.4, 14, 1.9, 4)
  along([[-13.4, -20.4], [-8, -22]], 9.6, 9, 1.4, 4)
  along([[-13, -23], [-9, -26], [-10, -38]], 10.6, 8, 2, 5)
  along([[24, -19.5], [34, -15], [46, -8]], 3.6, 14, 2, 5)
  along([[15, -30], [16, -22.5], [17.4, -21.4]], 2.8, 7, 1.2, 3)
  along([[20, -24], [27, -23], [38, -18]], 3.8, 11, 1.8, 6)
  along([[-30, -24], [-18, -27], [-8, -30]], 8, 12, 3, 6)
  // Lisière au fond des plateaux
  along([[16, -29], [26, -29.5], [46, -27]], 2.8, 15, 2, 4)
  along([[-8, -31], [-24, -32], [-44, -30]], 6, 14, 2.4, 4)
  // Buissons accrochés aux parois
  for (const [x, y, z, r] of [[-10.6, 2.6, -16.8, 1.3], [-8.4, -1.6, -17.4, 1.5], [-5.2, 2.2, -18.2, 1.2], [-20.6, -1, -15.6, 1.5], [-24, 2.4, -14.8, 1.4], [23.4, -0.8, -17.4, 1.3], [26, -3, -16, 1.6], [16, -2.6, -21, 1.5], [-3.6, -6, -24, 2], [-9.6, -7, -17.6, 2], [14.6, -8, -25, 2.4]] as const) clump(k, R, x, y, z, r, { n: 4 })
  along([[-11, -9], [-12, -2.6]], FLOOR_Y + 0.2, 5, 0.9, 1.2, 8)
  along([[12.6, -9.5], [13.6, -2]], FLOOR_Y, 5, 0.9, 1.2, 8)
  along([[-18, 16], [-11, 17], [-6, 15]], FLOOR_Y + 0.1, 7, 1, 1.6, 10)
  // Vallée : collines de jungle de part et d'autre de la rivière
  for (const [x, z, rx, h, rz] of [[-5, -46, 12, 10, 10], [30, -52, 16, 11, 14], [-12, -70, 20, 10, 14], [48, -72, 26, 13, 16], [3, -90, 18, 6, 12], [28, -92, 18, 7, 12], [-40, -60, 24, 18, 18], [15, -37, 5, 4, 4]]) {
    const g = new THREE.SphereGeometry(1, 26, 14, 0, 6.2832, 0, 1.6)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const f = 1 + 0.1 * wob(p.getX(i) * 5 + x, p.getY(i) * 6, p.getZ(i) * 5)
      p.setXYZ(i, p.getX(i) * rx * f, p.getY(i) * h * f, p.getZ(i) * rz * f)
    }
    g.computeVertexNormals()
    k.add('foliage', g, [x, RIVER, z], { uv: 5, color: '#5f8a44' })
    for (let i = 0; i < 20; i++) {
      const a = R() * 3.14
      const e = 0.2 + R() * 1.2
      clump(k, R, x + Math.cos(a) * Math.cos(e) * rx, RIVER + Math.sin(e) * h, z + Math.sin(a) * Math.cos(e) * rz, 1.9 + R() * 1.6, { n: 3, leaves: 0 })
    }
  }
}

/** Plantes proches et végétation qui donne l'échelle. */
/** Grand arbre du premier plan à gauche : sa branche et ses lianes encadrent le plan large. */
function frameTree(k: Kit) {
  const R = rng(91)
  const b: [number, number, number][] = [[-19, -3, 3.5], [-18.4, 4, 3.2], [-16, 7.2, 3], [-13, 8.5, 2.6], [-10.2, 9.3, 2]]
  for (let i = 0; i < 4; i++) k.bar('wood', b[i], b[i + 1], 0.62 - i * 0.14, { color: '#5a4230', seg: 9, uv: 1 })
  k.bar('wood', b[2], [-14.2, 6.2, 1], 0.18, { color: '#5a4230', seg: 7 })
  for (const [x, y, z, r] of [[-14, 9.3, 2, 1.4], [-11.2, 9.7, 1.8, 1.1], [-9.4, 9.6, 2, 0.8], [-15.6, 8.4, 1, 1.3], [-17, 7, 2.6, 1.3]]) clump(k, R, x, y, z, r, { n: 4, leaves: 16, flat: 0.6 })
  vine(k, [-14.4, 7.8, 2.6], [-10.8, 8.9, 2.2], 1.3)
  vine(k, [-12.2, 8.6, 2.3], [-9.3, 9.3, 1.9], 0.7)
  for (const [x, z, h] of [[-13.6, 2.5, 2.6], [-12.2, 2.3, 1.5], [-15, 2, 2]]) k.bar('rope', [x, 8.4, z], [x + 0.1, 8.4 - h, z], 0.03, { color: '#4c6a2c', seg: 5 })
}

function plants(k: Kit) {
  frameTree(k)
  palm(k, -10.9, FLOOR_Y - 0.4, 2, 3.1, 1)
  palm(k, 12.4, FLOOR_Y - 0.9, 2.4, 2.8, 2)
  palm(k, 27, 2.4, -20, 5, 3)
  palm(k, 23.5, 2.4, -23, 5.4, 4)
  palm(k, 31, 2.4, -22, 5, 6)
  palm(k, -7, 10.2, -24, 5, 5)
  palm(k, -10, 10.4, -25, 4.6, 7)
  palm(k, -25, 5.6, -20, 5, 8)
  for (const [x, z, s, i] of [[-9.2, 13.2, 1.5, 1], [-7.2, 14.4, 1.2, 2], [-12.4, 15.4, 1.9, 3], [-16, 10.6, 1.3, 4], [-11.4, 7.6, 0.9, 5], [-17, 14, 1.7, 6], [-10.6, 4.4, 0.8, 7]] as const) fern(k, x, FLOOR_Y, z, s, i)
  for (const [x, z, s, i] of [[12, 13.4, 1.5, 1], [14.6, 14.6, 1.9, 2], [17, 11, 1.6, 3], [12.4, 5.2, 0.9, 5]] as const) fern(k, x, FLOOR_Y - 1, z, s, i)
  // Grand arbre à gauche, branche et lianes au-dessus des tribunes
  k.bar('wood', [-25, 4, -14], [-23, 10, -12], 0.9, { color: '#5b4230', seg: 10, uv: 1.5 })
  k.bar('wood', [-23, 9.6, -12], [-17.4, 11.2, -10], 0.42, { color: '#5b4230', seg: 8, uv: 1.5 })
  const R = rng(5)
  for (const [x, y, z, r] of [[-23, 12, -12, 3], [-19, 12.4, -10.6, 2.2], [-27, 11, -13, 2.8]] as const) clump(k, R, x, y, z, r, { leaves: 26 })
  vine(k, [-22, 10, -11.6], [-17.6, 10.8, -10], 2.4)
  vine(k, [-20, 10.4, -11], [-16.8, 10.6, -10], 1.6)
  vine(k, [-9.4, 4.8, -16.6], [-7.6, 3.6, -16.9], 1.8)
}

/** Portique doré suspendu : treillis carré, lanternes, projecteurs, fanions. */
const RIG_H = 5.3
const RIG_Y = 7.4
function rig(k: Kit) {
  k.at([0, RIG_Y, 0], RING_ROT, () => {
    const c: [number, number][] = [[-RIG_H, -RIG_H], [RIG_H, -RIG_H], [RIG_H, RIG_H], [-RIG_H, RIG_H]]
    for (let i = 0; i < 4; i++) {
      const [a, b] = [c[i], c[(i + 1) % 4]]
      k.truss('brass', [a[0], 0, a[1]], [b[0], 0, b[1]], 0.56, { r: 0.055, step: 0.62, color: '#b98a3c' })
      k.box('brass', a[0], 0, a[1], 0.92, 0.82, 0.92, { color: '#b5832f', bevel: 0.05 })
      for (const s of [-1, 1]) for (const u of [-1, 1]) k.sphere('brass', a[0] + s * 0.3, u * 0.24, a[1] + 0.47, 0.06, { seg: 8, color: '#6e4e1c' })
      k.bar('steel', [a[0], 0.4, a[1]], [a[0], 30, a[1]], 0.05, { color: '#4c4a48' })
      k.torus('steel', a[0], 0.6, a[1], 0.22, 0.05, { color: '#6a6660' })
      k.at([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => {
        for (const x of [-4.3, -1.15, 1.15, 4.3]) brassLamp(k, x, -0.3, 0, 1.3)
        for (const x of [-2.2, 2.9]) {
          k.bar('dark', [x, -0.28, 0], [x, -0.55, 0], 0.03, { color: '#2a2a2e' })
          k.cyl('dark', x, -0.72, 0, 0.17, 0.36, { color: '#26272c', rx: 0.5, seg: 12 })
        }
      })
    }
  })
}

// ───────────── Animations ─────────────

/** Fanions du portique : ils battent doucement. */
function Pennants() {
  const ref = useRef<THREE.Group>(null)
  const { tex, list } = useMemo(() => {
    const make = (c: string) => {
      const cv = document.createElement('canvas')
      cv.width = cv.height = 256
      flagPaint(c)(cv.getContext('2d')!, 256)
      const t = new THREE.CanvasTexture(cv)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    }
    const list: { p: [number, number, number]; ry: number; c: number }[] = []
    for (let i = 0; i < 4; i++)
      for (const [j, u] of [-3.2, 2].entries()) {
        const a = (i * Math.PI) / 2
        list.push({ p: [Math.sin(a) * RIG_H + Math.cos(a) * u, -0.35, Math.cos(a) * RIG_H - Math.sin(a) * u], ry: a, c: (i + j) % 3 })
      }
    return { tex: ['#1f9a94', '#c23a3a', '#d9a13a'].map(make), list }
  }, [])
  useEffect(() => () => tex.forEach((t) => t.dispose()), [tex])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current?.children.forEach((g, i) => g.rotation.set(Math.sin(t * 1.3 + i * 1.7) * 0.12, list[i].ry, Math.sin(t * 0.9 + i) * 0.03, 'YXZ'))
  })
  return (
    <group position-y={RIG_Y} rotation-y={RING_ROT}>
      <group ref={ref}>
        {list.map((f, i) => (
          <group key={i} position={f.p}>
            <mesh position-y={-0.85}>
              <planeGeometry args={[0.86, 1.7]} />
              <meshStandardMaterial map={tex[f.c]} alphaTest={0.4} side={THREE.DoubleSide} roughness={0.95} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

const NOISE = `
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1 + 7.0) * 0.3 + n(p * 4.3 + 3.0) * 0.15; }`

/** Chute d'eau : la rivière du plateau bascule puis tombe ; filets qui défilent, bords déchirés, pied dans l'écume. */
function Fall({ fx, x, z, width, top, bottom }: { fx: ArenaFx; x: number; z: number; width: number; top: number; bottom: number }) {
  const L = top - bottom
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 14, 44)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2
      const v = 0.5 - p.getY(i)
      // 15 % de rivière à plat, une courbe, puis la chute
      const s = v < 0.15 ? -(0.15 - v) * 46 : 0
      const f = Math.max(0, (v - 0.15) / 0.85)
      p.setXYZ(i, u * (width / 2) * (1 + f * 0.22 - (v < 0.15 ? (0.15 - v) * 0.6 : 0)) + Math.sin(v * 9) * 0.15, top - f * L - (f > 0 ? 0 : 0) - 0.15 * (v > 0.1 ? 1 : 0), s + 1.5 * Math.pow(Math.min(1, f * 5), 0.6) + f * 1.1 - u * u * 0.5)
    }
    return g
  }, [width, top, L])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uT: { value: 0 }, uK: { value: 1 }, uL: { value: L }, uW: { value: width } },
        vertexShader: 'varying vec2 vU; void main() { vU = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT, uK, uL, uW; varying vec2 vU; ${NOISE}
          void main() {
            float d = vU.y * uL; float x = vU.x * uW;
            float fall = smoothstep(0.12, 0.22, vU.y);
            float fine = fbm(vec2(x * 5.0, d * 0.55 - uT * 5.2));
            float wide = fbm(vec2(x * 1.5 + 4.0, d * 0.22 - uT * 3.4));
            float foam = smoothstep(0.28, 0.72, fine * 0.55 + wide * 0.6);
            foam = mix(smoothstep(0.5, 0.75, fbm(vec2(x * 2.0, d * 1.3 - uT * 2.2))), foam, fall);
            vec3 c = mix(vec3(0.33, 0.62, 0.64), vec3(0.97, 1.0, 1.0), clamp(foam + vU.y * 0.25, 0.0, 1.0));
            float e = min(vU.x, 1.0 - vU.x) * uW;
            float a = smoothstep(0.0, 0.5, e - (fbm(vec2(vU.x * 3.0, d * 0.9 - uT * 4.0)) - 0.35) * 0.9);
            a *= 1.0 - smoothstep(0.9, 1.0, vU.y);
            gl_FragColor = vec4(c * uK, a * 0.96);
            #include <colorspace_fragment>
          }`,
      }),
    [L, width],
  )
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat])
  useFrame((_, dt) => {
    mat.uniforms.uT.value += Math.min(dt, 0.05)
    mat.uniforms.uK.value = 1 - 0.78 * fx.dim
  })
  return <mesh geometry={geo} material={mat} position={[x, 0, z]} renderOrder={1} />
}

/** Rivière au fond de la gorge : turquoise, rides et écume au pied des chutes, fondue dans la brume au loin. */
function River({ fx }: { fx: ArenaFx }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uK: { value: 1 } },
        vertexShader: 'varying vec3 vP; void main() { vec4 q = modelMatrix * vec4(position, 1.0); vP = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
        fragmentShader: `uniform float uT, uK; varying vec3 vP; ${NOISE}
          void main() {
            vec2 p = vP.xz;
            float a = fbm(p * vec2(0.5, 0.8) + vec2(uT * 0.25, uT * 0.5));
            float b = fbm(p * 1.7 - vec2(uT * 0.4, -uT * 0.7) + a);
            vec3 c = mix(vec3(0.16, 0.42, 0.43), vec3(0.42, 0.68, 0.64), a);
            c = mix(c, vec3(0.86, 0.95, 0.93), smoothstep(0.62, 0.74, b) * 0.6);
            float f = min(length((p - vec2(-16.2, -14.0)) * vec2(0.8, 1.0)), length((p - vec2(20.0, -14.6)) * vec2(0.8, 1.0)));
            c = mix(c, vec3(0.97), (1.0 - smoothstep(3.0, 15.0, f + (b - 0.5) * 9.0)) * 0.92);
            c = mix(c, vec3(0.68, 0.82, 0.84), smoothstep(30.0, 110.0, length(p)));
            gl_FragColor = vec4(c * uK, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((_, dt) => {
    mat.uniforms.uT.value += Math.min(dt, 0.05)
    mat.uniforms.uK.value = 1 - 0.78 * fx.dim
  })
  return (
    <mesh position-y={RIVER} rotation-x={-Math.PI / 2} material={mat}>
      <planeGeometry args={[260, 260]} />
    </mesh>
  )
}

/** Arc-en-ciel dans les embruns de la chute de gauche. */
function Rainbow({ fx }: { fx: ArenaFx }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0.42 } },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uA; varying vec2 vP;
          void main() {
            float r = (length(vP) - 11.0) / 2.0; float an = atan(vP.y, vP.x);
            vec3 c = clamp(abs(mod((1.0 - r) * 4.6 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
            float a = smoothstep(0.0, 0.2, r) * (1.0 - smoothstep(0.8, 1.0, r)) * smoothstep(0.15, 0.6, an) * (1.0 - smoothstep(1.5, 2.1, an));
            gl_FragColor = vec4(mix(c, vec3(1.0), 0.35), a * uA);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    mat.uniforms.uA.value = 0.42 * (1 - fx.dim)
  })
  return (
    <mesh material={mat} position={[-18.4, -10.4, -12.6]} renderOrder={3}>
      <ringGeometry args={[11, 13, 64, 1, 0, Math.PI * 0.75]} />
    </mesh>
  )
}

/** Ciel voilé, montagnes bleutées, collines de jungle. */
function paintValley(g: CanvasRenderingContext2D, W: number, Hh: number) {
  const R = rng(61)
  const sky = g.createLinearGradient(0, 0, 0, Hh)
  for (const [o, c] of [[0, SKY], [0.4, '#a3cce0'], [0.6, '#c3dfe6'], [0.72, '#f1efd8'], [1, '#dfe6cf']] as const) sky.addColorStop(o, c)
  g.fillStyle = sky
  g.fillRect(0, 0, W, Hh)
  // Soleil voilé, à droite du ring
  const sx = W * 0.585
  const sun = g.createRadialGradient(sx, Hh * 0.62, 0, sx, Hh * 0.62, Hh * 0.45)
  sun.addColorStop(0, 'rgba(255,252,226,0.95)')
  sun.addColorStop(0.2, 'rgba(255,246,206,0.55)')
  sun.addColorStop(1, 'rgba(255,240,190,0)')
  g.fillStyle = sun
  g.fillRect(0, 0, W, Hh)
  for (let i = 0; i < 260; i++) {
    const b = Math.floor(R() * 22)
    g.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.12})`
    const [x, y, a, c] = [((b * 197) % W) + (R() - 0.5) * 260, Hh * (0.3 + ((b * 37) % 34) / 100) + (R() - 0.5) * 34, 30 + R() * 90, 9 + R() * 20]
    for (const d of [-W, 0, W]) {
      g.beginPath()
      g.ellipse(x + d, y, a, c, 0, 0, 7)
      g.fill()
    }
  }
  const ridge = (y: number, amp: number, color: string, f: number, seed: number, tufts = 0) => {
    const at = (x: number) => Hh * y - Hh * amp * (0.5 + 0.5 * Math.sin((x / W) * 6.2832 * f + seed)) * (0.62 + 0.38 * Math.sin((x / W) * 6.2832 * (f * 2 + 1) + seed * 2.3)) - Hh * 0.012 * Math.sin((x / W) * 6.2832 * 41 + seed)
    const k = g.createLinearGradient(0, Hh * (y - amp), 0, Hh * (y + 0.2))
    k.addColorStop(0, color)
    k.addColorStop(1, '#c9dcc6')
    g.fillStyle = k
    g.beginPath()
    g.moveTo(0, Hh)
    for (let x = 0; x <= W; x += 6) g.lineTo(x, at(x))
    g.lineTo(W, Hh)
    g.fill()
    for (let i = 0; i < tufts; i++) {
      const x = R() * W
      g.fillStyle = i % 2 ? 'rgba(60,100,50,0.28)' : 'rgba(196,214,130,0.25)'
      g.beginPath()
      g.ellipse(x, at(x) + R() * R() * Hh * 0.28, 6 + R() * 16, 4 + R() * 9, 0, 0, 7)
      g.fill()
    }
  }
  ridge(0.72, 0.15, '#93b7c8', 7, 1.1)
  ridge(0.755, 0.13, '#86afae', 9, 2.4)
  ridge(0.79, 0.09, '#7ba487', 8, 4, 900)
  ridge(0.83, 0.09, '#6c9a5c', 11, 0.6, 2600)
  ridge(0.89, 0.08, '#5d8a49', 13, 3.3, 3000)
}

/** Vêtements d'été, teintes douces de l'image. */
const SHIRTS = ['#4f8f8a', '#c08a54', '#b86a52', '#d8cdb0', '#5f7f9c', '#c9a64e', '#8aa060', '#e2dccb', '#9c5c50', '#6f8f9a']
const PANTS = ['#4a4438', '#3c4654', '#6a5a44', '#54504a']

function CascadesEnv({ fx }: { fx: ArenaFx }) {
  const hype = useHype()
  const fans = useMemo<Fan[]>(() => {
    const out = standFans(STANDS, 17, 0.16, 0.62).map((f) => ({ ...f, y: f.y + FLOOR_Y + (f.up ? 0.42 : 0) }))
    const R = rng(8)
    // Terrasse de droite : debout, trois rangs
    for (let r = 0; r < 4; r++)
      for (let x = -2.4; x < 10; x += 0.72) {
        if (R() < 0.18) continue
        const [X, Z] = w(x + R() * 0.3, 12.4 + r * 0.85 + R() * 0.25)
        out.push({ x: X, y: F - 1, z: Z, rot: facing(X, Z) + (R() - 0.5) * 0.4, up: R() < 0.5, s: 0.94 + R() * 0.12 })
      }
    // Le long des pontons
    for (const s of STANDS)
      for (let u = -s.w / 2 + 0.5; u < s.w / 2; u += 0.85) {
        if (R() < 0.4) continue
        out.push({ x: s.x + u * Math.cos(s.ry) + 1.4 * Math.sin(s.ry), y: FLOOR_Y, z: s.z - u * Math.sin(s.ry) + 1.4 * Math.cos(s.ry), rot: s.ry, up: R() < 0.5, s: 0.95 + R() * 0.1 })
      }
    return out
  }, [])
  const lamps = useMemo<[number, number, number][]>(() => {
    const out: [number, number, number][] = []
    for (const s of [-1, 1]) for (const d of [-1, 1]) out.push([s * 9.1 + d * 0.62, FLOOR_Y + 2.76, 0.1])
    const [fx0, fz] = w(-(P + 0.42), P + 0.42)
    out.push([fx0 - 0.34, FLOOR_Y + 1.9, fz + 0.34], [fx0 + 0.34, FLOOR_Y + 1.9, fz + 0.34])
    return out
  }, [])
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={['#cfe0d6', 34, 150]} />
      <Dim fx={fx}>
        <hemisphereLight args={['#e4f0fa', '#a08f6c', 1.15]} />
        {/* Soleil haut, au fond à droite ; contre-jour doux rattrapé côté caméra */}
        <KeyLight from={[12, 20, -3]} color="#ffeac4" intensity={2.15} range={15} />
        <directionalLight position={[-6, 9, 16]} intensity={0.8} color="#fff3e2" />
        <Lift fx={fx} rest={8}>
          <Backdrop paint={paintValley} radius={128} y={-40} h={112} ch={1400} />
        </Lift>
      </Dim>
      <Environment resolution={128} environmentIntensity={0.5}>
        <color attach="background" args={['#b9d2d4']} />
        <Lightformer form="rect" intensity={2.4} color="#fff2d0" position={[8, 8, -4]} scale={[8, 6, 1]} target={[0, 0, 0]} />
      </Environment>
      <River fx={fx} />
      <Fall fx={fx} x={-16.2} z={-19.2} width={5.2} top={6.2} bottom={RIVER} />
      <Fall fx={fx} x={20} z={-19.2} width={4.6} top={3} bottom={RIVER} />
      <Static mats={MATS} build={platform} />
      <Static mats={MATS} build={relief} shadow={false} />
      <Static mats={MATS} build={tribunes} />
      <Static mats={MATS} build={plants} shadow={false} />
      <Lift fx={fx} rest={8}>
        <Static mats={MATS} build={rig} shadow={false} />
        <Pennants />
      </Lift>
      <Rainbow fx={fx} />
      <Puffs color="#f4fbfb" size={9} opacity={0.5} rise={4} life={7} at={[[-19, -13, -14], [-15, -13, -13], [-12, -14, -12], [-17, -11, -13.6], [17.6, -13, -14], [21, -13, -13.4], [23, -14, -13], [19.6, -11, -14], [-10, -14.6, -8], [14, -14.6, -8], [0, -15, -14]]} />
      <Glows at={lamps} color="#ffc060" size={1.5} opacity={0.4} />
      <Fans list={fans} energy={() => (hype.current - 0.22) * 1.1} calm={0.14} mute={0.12} dim={0.9} shirts={SHIRTS} pants={PANTS} />
    </>
  )
}

export const CASCADES: ArenaScene = {
  Env: CascadesEnv,
  ring: {
    mat: cascadesMat,
    ropes: [
      { y: ROPES[0], color: '#c8413c' },
      { y: ROPES[1], color: '#2f62b8' },
      { y: ROPES[2], color: '#5fb4dc' },
      { y: ROPES[3], color: '#c8413c' },
    ],
    ropeR: 0.042,
    ties: '#8a6234',
    Body: CascadesRing,
  },
  envIntensity: 0.5,
  bloom: 0.5,
  vignette: 0.35,
  wide: { pos: [0, 12.5, 25.7], look: [0, 1.54, 0], fov: 37 },
}
