/**
 * Toit de Tokyo (docs/ref/boxe-arena-tokyo.jpg) : ring à tubes cyan et magenta sur un toit d'immeuble, gradins pleins
 * derrière des barrières, deux terrasses vitrées sous des écrans géants, portique à projecteurs et cube vidéo, tours
 * allumées. Les visuels des écrans sont dessinés pour le jeu.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { RING_ROT } from '../../../game/config'
import { BOXE_ARENAS } from '../../../game/arenas'
import { rng } from '../../chase/envKit'
import type { Kit } from '../../chase/kit'
import { boards, concrete, diamond, metal, type Paint } from '../../chase/paint'
import { Fans, Floor, KeyLight, type Fan, type FloorPen } from '../../chase/scenery'
import { Static, type MatDef } from '../../chase/Static'
import { drawStand, standFans, type Stand } from '../../dodge/envs/stands'
import { Backdrop, Beams, Dim, FLOOR_Y, Glows, Lift, useHype } from '../common'
import { Lanterns, type LanternString } from '../Lanterns'
import { tokyoMat } from '../mats'
import { BACK, F, FRONT, H, LEFT, P, RIGHT, eachSide, pad, stool, tiedPost } from '../ringKit'
import type { ArenaFx, ArenaScene } from '../theme'

const NIGHT = '#0d1528'
const CYAN = '#35e6ff'
const PINK = '#ff3fd0'
const BLUE = '#2f7bff'
const RED = '#ff3b34'
const ROPES = [0.34, 0.68, 1.02, 1.36]
const FONT = '"Arial Black", Impact, sans-serif'
const facing = (x: number, z: number) => Math.atan2(-x, -z)

/** Bureaux la nuit : trame de fenêtres, une partie allumée, blanc froid et quelques jaunes. */
const offices =
  (cols: number, rows: number, lit: number, wall: string, seed: number): Paint =>
  (g, s) => {
    const R = rng(seed)
    g.fillStyle = wall
    g.fillRect(0, 0, s, s)
    const [w, h] = [s / cols, s / rows]
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const on = R() < lit
        g.fillStyle = on ? ['#ffe2a0', '#ffd27a', '#cfe8ff', '#fff2cc'][Math.floor(R() * 4)] : '#131a2c'
        g.globalAlpha = on ? 0.55 + R() * 0.45 : 1
        g.fillRect(x * w + w * 0.12, y * h + h * 0.22, w * 0.76, h * 0.56)
        g.globalAlpha = 1
      }
  }

/** Salon vu à travers la baie : murs chauds, lampes, tables et canapés en silhouette. */
const lounge: Paint = (g, s) => {
  const R = rng(12)
  const k = g.createLinearGradient(0, 0, 0, s)
  for (const [o, c] of [[0, '#ffe0a4'], [0.35, '#f2b469'], [0.72, '#b8763c'], [1, '#6e4222']] as const) k.addColorStop(o, c)
  g.fillStyle = k
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 5; i++) {
    const x = s * (0.1 + i * 0.2)
    const b = g.createRadialGradient(x, s * 0.2, 0, x, s * 0.2, s * 0.15)
    b.addColorStop(0, 'rgba(255,250,224,1)')
    b.addColorStop(1, 'rgba(255,220,150,0)')
    g.fillStyle = b
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#3a2214'
    g.fillRect(x - 1, 0, 2, s * 0.15)
  }
  g.fillStyle = 'rgba(84,46,22,0.5)'
  for (let i = 0; i < 4; i++) g.fillRect(s * (0.04 + i * 0.25), s * 0.36, s * 0.15, s * 0.2)
  for (let i = 0; i < 6; i++) {
    const x = s * R()
    g.fillStyle = 'rgba(52,28,16,0.85)'
    g.fillRect(x, s * 0.7, s * 0.15, s * 0.03)
    g.fillRect(x + s * 0.065, s * 0.7, s * 0.02, s * 0.2)
    g.fillRect(x - s * 0.05, s * 0.75, s * 0.04, s * 0.15)
    g.fillRect(x + s * 0.16, s * 0.75, s * 0.04, s * 0.15)
  }
}

const MATS: Record<string, MatDef> = {
  stand: { paint: concrete('#d4d6da'), bump: 0.5, rough: 0.9 },
  seat: { rough: 0.55 },
  rail: { rough: 0.4, metal: 0.5 },
  concrete: { paint: concrete('#cfd2d8', { panels: 2, streaks: 12 }), bump: 0.6, rough: 0.92 },
  wood: { paint: boards(5), bump: 1, rough: 0.8 },
  plate: { paint: diamond, bump: 0.8, rough: 0.45, metal: 0.5 },
  steel: { paint: metal(0.12), size: 256, rough: 0.4, metal: 0.5 },
  dark: { rough: 0.6, metal: 0.2 },
  cloth: { rough: 0.85 },
  pad: { rough: 0.4 },
  cyan: { emissive: CYAN, color: CYAN, glow: 2.1, noShadow: true },
  pink: { emissive: PINK, color: PINK, glow: 1.9, noShadow: true },
  tubeB: { emissive: BLUE, color: BLUE, glow: 1.7, noShadow: true },
  tubeR: { emissive: RED, color: RED, glow: 1.5, noShadow: true },
  lens: { emissive: '#eaf4ff', color: '#ffffff', glow: 2.4, noShadow: true },
  beacon: { emissive: '#ff2a2a', color: '#ff5a5a', glow: 2.6, noShadow: true },
  lantern: { emissive: '#ff4a24', color: '#ff7a4a', glow: 1.4, noShadow: true },
  lounge: { paint: lounge, glowMap: true, glow: 0.75, noShadow: true },
  office: { paint: offices(9, 8, 0.34, '#4a5266', 3), glowMap: true, glow: 0.5, bump: 0.6, rough: 0.8 },
  office2: { paint: offices(7, 6, 0.5, '#3c4458', 9), glowMap: true, glow: 0.5, bump: 0.6, rough: 0.8 },
  glass: { paint: (g, s) => {
    g.fillStyle = 'rgba(150,200,230,0.13)'
    g.fillRect(0, 0, s, s)
    g.fillStyle = 'rgba(220,240,255,0.14)'
    g.beginPath()
    g.moveTo(s * 0.2, 0)
    g.lineTo(s * 0.45, 0)
    g.lineTo(s * 0.2, s)
    g.lineTo(-s * 0.05, s)
    g.fill()
  }, size: 128, blend: true, double: true, rough: 0.1 },
  leaf: { rough: 0.9, double: true },
}

// ───────────── Ring ─────────────

function ringBody(k: Kit) {
  k.slab('dark', 0, F, 0, 2 * H, -F - 0.004, 2 * H, { color: '#0d0e14' })
  // Tubes : [début, fin] le long du côté, vers le coin de devant
  const TUBES: [string, number, number, number][] = [
    ['pink', 0.05, 0.23, -0.2], ['cyan', 0.28, 0.61, -0.2], ['pink', 0.68, 0.95, -0.2],
    ['pink', 0.08, 0.26, -0.78], ['cyan', 0.31, 0.56, -0.78], ['pink', 0.6, 0.95, -0.86],
  ]
  eachSide(k, (side) => {
    const d = side === 3 || side === 1 ? 1 : -1
    k.box('dark', 0, -0.05, 0.04, 2 * H + 0.16, 0.14, 0.12, { color: '#1c1e28', bevel: 0.03 })
    k.box('dark', 0, F + 0.07, 0.03, 2 * H + 0.1, 0.14, 0.1, { color: '#191b24', bevel: 0.02 })
    for (let i = 0; i <= 4; i++) k.box('dark', -H + (i * H) / 2, F / 2, 0.02, 0.1, -F, 0.06, { color: '#20222d', rz: i % 4 ? d * 0.35 : 0 })
    for (const [mat, a, b, y] of TUBES) {
      const x = d * (-H + (a + b) * H)
      const w = (b - a) * 2 * H
      k.box('dark', x, y, 0.05, w + 0.12, 0.13, 0.05, { color: '#0a0b10', bevel: 0.02 })
      k.box(mat, x, y, 0.085, w, 0.05, 0.03)
    }
    // Marches de tôle près du coin de devant
    if (side === 3 || side === 0) plateSteps(k, side === 3 ? 2.85 : -2.85, 1.35)
  })
  tiedPost(k, LEFT, ROPES, { color: '#1b2c66', tie: '#1d2130', r: 0.13, h: 1.5 })
  tiedPost(k, RIGHT, ROPES, { color: '#6a1a1c', tie: '#b02a28', r: 0.13, h: 1.5 })
  for (const [c, m] of [[LEFT, 'tubeB'], [RIGHT, 'tubeR'], [FRONT, 'tubeB']] as const) {
    const q = c === FRONT ? P + 0.02 : P + 0.42
    const [y0, y1, r] = c === FRONT ? [0.18, 1.36, 0.17] : [0.15, 1.4, 0.14]
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      k.box(m, c[0] * q + Math.cos(a) * r, (y0 + y1) / 2, c[1] * q + Math.sin(a) * r, 0.05, y1 - y0, 0.05)
    }
    if (c === FRONT) k.bar('pad', [c[0] * q, F, c[1] * q], [c[0] * q, 1.5, c[1] * q], 0.16, { color: '#16275c', seg: 18 })
    k.cyl('pad', c[0] * q, 1.55, c[1] * q, r + 0.05, 0.14, { color: c === RIGHT ? '#a82a28' : '#2456c0', seg: 18 })
    k.cyl('pad', c[0] * q, 0.06, c[1] * q, r + 0.05, 0.12, { color: '#14161f', seg: 18 })
  }
  pad(k, LEFT, '#1d4fc4', { w: 0.32 })
  pad(k, RIGHT, '#d22a2a', { w: 0.32 })
  pad(k, BACK, '#eceef2', { y1: 1.5, w: 0.36 })
  k.cyl('steel', P, 1.62, -P, 0.1, 0.2, { color: '#7d8798' })
  k.at([P - 0.32, 0.95, -P + 0.32], -Math.PI / 4, () => {
    for (const y of [-0.14, 0, 0.14]) k.box('pad', 0, y, 0, 0.2, 0.08, 0.02, { color: '#c03038' })
  })
  // Table des commentateurs, côté droit de l'écran
  k.at([0.75, F, H + 1.05], 0, () => {
    k.slab('dark', 0, 0.72, 0, 2.9, 0.06, 0.82, { color: '#8a90a0', bevel: 0.015 })
    k.slab('dark', 0, 0.1, -0.36, 2.8, 0.62, 0.04, { color: '#232631' })
    for (const x of [-1.36, 1.36]) k.slab('dark', x, 0, 0, 0.06, 0.72, 0.76, { color: '#3a3f4c' })
    for (const [x, ry] of [[-0.95, 0.2], [0.15, 0], [1, -0.2]]) {
      k.at([x, 0.78, -0.16], ry, () => {
        k.slab('dark', 0, 0, 0, 0.26, 0.02, 0.18, { color: '#1a1c24' })
        k.slab('dark', 0, 0, 0, 0.05, 0.16, 0.04, { color: '#1a1c24' })
        k.box('dark', 0, 0.34, 0, 0.62, 0.38, 0.04, { color: '#14161d', bevel: 0.01 })
        k.box('cyan', 0, 0.34, 0.024, 0.56, 0.32, 0.005, { color: '#2a8fae' })
        k.box('dark', 0.02, 0.02, 0.3, 0.44, 0.025, 0.15, { color: '#2a2d38' })
      })
    }
    for (const [x, ry] of [[-0.75, 2.9], [0.75, 3.4]])
      k.at([x, 0, 0.95], ry, () => {
        for (let i = 0; i < 5; i++) k.bar('dark', [0, 0.1, 0], [Math.cos(i * 1.257) * 0.28, 0.05, Math.sin(i * 1.257) * 0.28], 0.025, { color: '#14151b' })
        k.cyl('steel', 0, 0.26, 0, 0.03, 0.36, { color: '#666b78' })
        k.slab('dark', 0, 0.44, 0, 0.5, 0.09, 0.48, { color: '#1b1d25', bevel: 0.03 })
        k.box('dark', 0, 0.86, -0.25, 0.46, 0.62, 0.08, { color: '#1b1d25', bevel: 0.03, rx: -0.1 })
        for (const e of [-1, 1]) k.bar('dark', [e * 0.27, 0.7, -0.15], [e * 0.27, 0.7, 0.16], 0.025, { color: '#14151b' })
      })
  })
  stool(k, -H - 0.75, F, -2.9, { top: '#2a62d8', leg: '#1d48a4', mat: 'pad', h: 0.72 })
  stool(k, 3.1, F, H + 0.75, { top: '#d83a34', leg: '#a32824', mat: 'pad', h: 0.72 })
  // Marches latérales, aux coins gauche et droit
  k.at([-P - 0.62, 0, -P - 0.62], (-3 * Math.PI) / 4, () => plateSteps(k, 0, 1.5))
  k.at([P + 0.62, 0, P + 0.62], Math.PI / 4, () => plateSteps(k, 0, 1.5))
}

/** Trois marches de tôle striée. */
function plateSteps(k: Kit, u: number, w: number) {
  for (let i = 0; i < 3; i++) {
    const top = -0.27 * (i + 1)
    k.slab('steel', u, F, 0.16 + 0.42 * i + 0.2, w, top - F - 0.04, 0.42, { color: '#8b919d' })
    k.slab('plate', u, top - 0.04, 0.16 + 0.42 * i + 0.2, w + 0.05, 0.05, 0.45, { color: '#b4bac4', uv: 1.1, bevel: 0.01 })
  }
}
const TokyoRing = () => <Static mats={MATS} build={ringBody} />

// ───────────── Toit, gradins, terrasses ─────────────

function paintRoof({ g, s, m, px, rnd }: FloorPen) {
  g.fillStyle = '#4b4f59'
  g.fillRect(0, 0, s, s)
  const t = 1.7 * m
  for (let y = 0; y < s; y += t)
    for (let x = 0; x < s; x += t) {
      const v = rnd(-8, 8)
      g.fillStyle = `rgb(${78 + v},${82 + v},${93 + v})`
      g.fillRect(x + 2, y + 2, t - 4, t - 4)
    }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${i % 3 ? '16,18,26' : '170,180,200'},${rnd(0.01, 0.035)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(8, 90), rnd(6, 50), rnd(0, 3), 0, 7)
    g.fill()
  }
  // Reflets des tubes au pied du ring (repère du ring)
  const glow = (x: number, z: number, r: number, c: string) => {
    const k = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), r * m)
    k.addColorStop(0, c)
    k.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  }
  g.globalCompositeOperation = 'lighter'
  for (const d of [-1, 1])
    for (const [u, c] of [[-3.3, 'rgba(190,30,150,0.42)'], [-0.5, 'rgba(10,130,160,0.5)'], [3, 'rgba(190,30,150,0.42)']] as const) {
      glow(d * (H + 0.5), d < 0 ? u : -u, 2.3, c)
      glow(d > 0 ? -u : u, d * (H + 0.5), 2.3, c)
    }
  g.globalCompositeOperation = 'source-over'
}

const FAR: Stand[] = [-1, 1].map((s) => ({ x: s * 9.1, z: -8.6, ry: -s * 1, w: 11.4, rows: 5, aisles: [s * 2.2], y0: 0.2 }))
const NEAR: Stand[] = [-1, 1].map((s) => ({ x: s * 8.5, z: 5.3, ry: -s * 2.27, w: 12.4, rows: 6, aisles: [s * 1.4], y0: 0.1 }))
const REAR: Stand[] = [{ x: 0, z: 16, ry: Math.PI, w: 8.4, rows: 4, y0: 0.3 }]

/** Barrière de foule : cadre de tube et bâche sombre. */
function crowdBarrier(k: Kit, a: [number, number], b: [number, number]) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.round(L / 2.1))
  const ry = -Math.atan2(b[1] - a[1], b[0] - a[0])
  const w = L / n
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    k.at([a[0] + (b[0] - a[0]) * t, FLOOR_Y, a[1] + (b[1] - a[1]) * t], ry, () => {
      const q = w / 2 - 0.05
      k.pipe('steel', [[-q, 0, 0], [-q, 1.02, 0], [q, 1.02, 0], [q, 0, 0]], 0.028, { color: '#6d7380', bend: 0.14 })
      k.slab('cloth', 0, 0.14, 0, w - 0.16, 0.82, 0.03, { color: '#2a2d38', bevel: 0.012 })
      for (const e of [-1, 1]) k.box('steel', e * (q - 0.2), 0.02, 0, 0.06, 0.03, 0.6, { color: '#555b68' })
    })
  }
}

function roof(k: Kit) {
  k.at([0, FLOOR_Y, 0], 0, () => {
    for (const s of FAR) drawStand(k, s, { step: '#4a4e5a', seat: '#333947', rail: '#4a505e', stairs: '#6a6f7c', flank: '#2b2e39' })
    for (const s of NEAR) drawStand(k, s, { step: '#8d929d', seat: '#2359b4', rail: '#4a505e', stairs: '#a3a8b2', flank: '#3a3e4a' })
    for (const s of REAR) drawStand(k, s, { step: '#6a6f7c', seat: '#2359b4', rail: '#4a505e', stairs: '#8a8f9a' })
  })
  for (const s of [-1, 1]) {
    crowdBarrier(k, [s * 11.3, -0.9], [s * 4.9, -11.2])
    crowdBarrier(k, [s * 4.9, -11.2], [s * 3.2, -12.4])
    crowdBarrier(k, [s * 11.3, -0.7], [s * 3.9, 8.4])
  }
  // Podium du fond et enceintes
  k.slab('dark', 0, FLOOR_Y, -16.6, 5.4, 0.5, 3.4, { color: '#2a2d38', bevel: 0.03 })
  for (const s of [-1, 1]) {
    k.slab('dark', s * 2, FLOOR_Y + 0.5, -17.2, 0.8, 1.3, 0.7, { color: '#1b1d26', bevel: 0.03 })
    for (const y of [0.4, 0.95]) k.cyl('steel', s * 2, FLOOR_Y + 0.5 + y, -16.84, 0.24, 0.04, { rx: Math.PI / 2, color: '#3d4250', seg: 18 })
  }
  // Rebord du toit et garde-corps vitré
  k.at([0, FLOOR_Y, 0], RING_ROT, () => {
    const R = 17
    for (let i = 0; i < 4; i++)
      k.at([Math.sin((i * Math.PI) / 2) * R, 0, Math.cos((i * Math.PI) / 2) * R], (i * Math.PI) / 2, () => {
        k.slab('concrete', 0, -1.6, 0, 2 * R + 0.4, 1.95, 0.4, { uv: 3, color: '#7b818f' })
        for (let x = -R; x <= R; x += 2) k.slab('steel', x, 0.35, 0, 0.06, 1, 0.06, { color: '#8d95a5' })
        k.bar('steel', [-R, 1.38, 0], [R, 1.38, 0], 0.035, { color: '#a5adbc' })
        k.box('glass', 0, 0.86, 0, 2 * R, 0.9, 0.02, { uv: 2 })
      })
    k.slab('concrete', 0, -26, 0, 2 * R, 25.9, 2 * R, { uv: 6, color: '#3b4152' })
  })
}

/** Immeuble à terrasse vitrée, salon éclairé sur deux niveaux. Repère local : angle avant côté ring à l'origine, `s` : sens. */
function terrace(k: Kit, s: number) {
  const W = 13
  const slabTo = (y: number, h: number, over: number, color: string) => k.slab('concrete', s * (-W / 2 + over / 2), y, -4.4 + over / 2, W + over, h, 8.8 + over, { uv: 3, color })
  // Niveaux : salle basse, balcon, salon haut, acrotère
  slabTo(2.9, 0.32, 0, '#5d6474')
  slabTo(5.15, 0.75, -0.9, '#596070')
  for (const [y, h] of [[0, 2.9], [3.22, 1.95]]) {
    k.box('lounge', s * (-W / 2 - 0.9), y + h / 2, -2, W - 1.8, h, 0.04, { uv: 'fit' })
    k.box('lounge', s * -1.8, y + h / 2, -5.2, 0.04, h, 6.4, { uv: 'fit' })
    for (let x = -1.8; x >= -W; x -= 1.55) k.slab('dark', s * x, y, -1.97, 0.07, h, 0.08, { color: '#1d2029' })
    for (let z = -2; z >= -8.4; z -= 1.6) k.slab('dark', s * -1.77, y, z, 0.08, h, 0.07, { color: '#1d2029' })
    for (const dy of [0.06, h * 0.68, h - 0.05]) {
      k.box('dark', s * (-W / 2 - 0.9), y + dy, -1.96, W - 1.8, 0.07, 0.07, { color: '#1d2029' })
      k.box('dark', s * -1.76, y + dy, -5.2, 0.07, 0.07, 6.4, { color: '#1d2029' })
    }
  }
  k.slab('concrete', s * -1.5, 0, -1.7, 0.5, 2.9, 0.5, { uv: 2, color: '#6a7080' })
  // Garde-corps vitré du balcon
  k.box('glass', s * (-W / 2), 3.65, -0.08, W, 0.84, 0.02, { uv: 2 })
  k.box('glass', s * -0.08, 3.65, -4.4, 0.02, 0.84, 8.8, { uv: 2 })
  k.bar('steel', [0, 4.1, -0.08], [s * -W, 4.1, -0.08], 0.035, { color: '#a5adbc' })
  k.bar('steel', [s * -0.08, 4.1, 0], [s * -0.08, 4.1, -8.8], 0.035, { color: '#a5adbc' })
  for (let x = 0; x >= -W; x -= 1.6) k.slab('steel', s * x, 3.22, -0.08, 0.05, 0.9, 0.05, { color: '#7c8494' })
  // Canapés, table basse, plantes
  for (const x of [-4.6, -8.6]) {
    k.slab('cloth', s * x, 3.22, -1.3, 1.7, 0.34, 0.6, { color: '#d5cdc0', bevel: 0.06 })
    k.slab('cloth', s * x, 3.5, -1.55, 1.7, 0.4, 0.18, { color: '#e0d8cb', bevel: 0.06 })
  }
  for (const [x, y, z] of [[-0.8, 3.22, -0.9], [-2.4, 3.22, -1.5], [-2.5, 0, -0.9], [-7, 0, -1.2]] as const) {
    k.cyl('pad', s * x, y + 0.2, z, 0.18, 0.4, { r2: 0.24, color: '#3a3f4b', seg: 12 })
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4
      const r = 0.2 + (i % 4) * 0.1
      k.bar('leaf', [s * x, y + 0.4, z], [s * x + Math.cos(a) * r, y + 0.85 + (i % 5) * 0.12, z + Math.sin(a) * r], 0.035, { color: i % 2 ? '#3f7a44' : '#2e5f38', seg: 4 })
    }
  }
  for (const x of [-2.6, -4.2, -5.8]) k.sphere('lantern', s * x, 2.35, -1.2, 0.15, { seg: 10, sy: 1.2 })
  // Édicules du toit et pieds de l'écran
  k.slab('concrete', s * -2.4, 5.9, -4, 1.5, 0.8, 1.6, { uv: 2, color: '#6d7484' })
  for (let x = -1.8; x > -7; x -= 1.4) k.bar('steel', [s * x, 5.7, -1.8], [s * x, 8.9, -1.35], 0.05, { color: '#3c4250' })
  k.box('dark', s * -4.2, 7.35, -1.22, 6.1, 3.3, 0.3, { color: '#171a24', bevel: 0.04 })
  k.slab('concrete', s * (-W / 2), -26, -4.6, W - 1, 25.9, 8, { uv: 6, color: '#3b4152' })
}
const TERRACE: { s: number; at: [number, number, number]; ry: number }[] = [
  { s: 1, at: [-11.2, FLOOR_Y, -5.1], ry: 0.5 },
  { s: -1, at: [11.2, FLOOR_Y, -5.1], ry: -0.5 },
]

/** Immeubles voisins, sous le niveau des gradins. */
function neighbours(k: Kit) {
  const block = (x: number, z: number, w: number, top: number, d: number, ry: number, mat = 'office', color = '#aab2c6') => {
    k.at([x, 0, z], ry, () => {
      k.slab(mat, 0, -30, 0, w, top + 30, d, { uv: 7, color })
      k.slab('concrete', 0, top, 0, w + 0.3, 0.5, d + 0.3, { uv: 4, color: '#7a8194' })
      k.slab('concrete', w * 0.18, top + 0.5, -d * 0.1, w * 0.34, 1.1, d * 0.4, { uv: 3, color: '#6a7184' })
      for (let i = 0; i < 4; i++) k.slab('steel', -w * 0.34 + i * w * 0.14, top + 0.5, d * 0.2, w * 0.1, 0.7, 0.9, { color: '#8a92a4' })
      k.bar('steel', [w * 0.3, top + 1.6, 0], [w * 0.3, top + 3.2, 0], 0.04, { color: '#6a7184' })
      k.sphere('beacon', w * 0.3, top + 3.3, 0, 0.1, { seg: 8 })
    })
  }
  block(-14.6, -25, 6.6, 0.2, 7, 0.5)
  block(-8.2, -31, 5, -1.6, 7, 0.3, 'office2')
  block(13.6, -26, 7, 0.3, 7, -0.4, 'office2')
  block(20.6, -22, 5.6, 1.2, 7, -0.5)
  block(6.4, -35, 5.4, -2.6, 7, -0.1)
  block(-1.4, -39, 5, -4, 7, 0.1, 'office2')
  block(-29, -18, 8, 1.6, 9, 0.8, 'office2')
  block(30, -17, 8, 1.4, 9, -0.8)
  for (const [x, z, w, t, ry] of [[-24, 22, 10, 5, 0.8], [-10, 31, 11, 3, 0.2], [4, 34, 10, 6, 0], [17, 30, 10, 2, -0.4], [28, 18, 10, 5, -0.9]]) block(x, z, w, t, 10, ry, t > 4 ? 'office' : 'office2')
  // Pylône radio
  k.truss('steel', [22.4, 1, -24], [22.4, 8.2, -24], 0.5, { r: 0.04, color: '#5a6274' })
  k.sphere('beacon', 22.4, 8.4, -24, 0.12, { seg: 8 })
}

// ───────────── Portique ─────────────

const RIG_Y = 7.45
const RIG_H = 5.15
function rig(k: Kit) {
  k.at([0, RIG_Y, 0], RING_ROT, () => {
    const c: [number, number][] = [[-RIG_H, -RIG_H], [RIG_H, -RIG_H], [RIG_H, RIG_H], [-RIG_H, RIG_H]]
    for (let i = 0; i < 4; i++) {
      const [a, b] = [c[i], c[(i + 1) % 4]]
      k.truss('steel', [a[0], 0, a[1]], [b[0], 0, b[1]], 0.5, { r: 0.045, step: 0.6, color: '#3a404e' })
      k.box('steel', a[0], 0, a[1], 0.62, 0.62, 0.62, { color: '#333947', bevel: 0.03 })
      k.bar('steel', [a[0], 0.3, a[1]], [a[0], 30, a[1]], 0.04, { color: '#20242e' })
      k.at([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], -Math.atan2(b[1] - a[1], b[0] - a[0]), () => {
        for (const x of [-4.1, -2.1, 0.1, 2.4, 4.4]) spot(k, x)
      })
    }
    for (const [x, z] of [[-1.4, -1.4], [1.4, 1.4], [1.4, -1.4], [-1.4, 1.4]]) k.bar('steel', [x, 0.7, z], [x, 30, z], 0.035, { color: '#20242e' })
    // Caisson du cube vidéo
    k.add('dark', new THREE.CylinderGeometry(2.32, 1.72, 1.9, 4, 1).rotateY(Math.PI / 4), [0, -0.35, 0], { color: '#0d0f16' })
    k.slab('dark', 0, 0.58, 0, 3.5, 0.2, 3.5, { color: '#171a24', bevel: 0.03 })
    k.slab('dark', 0, -1.42, 0, 2.6, 0.14, 2.6, { color: '#171a24', bevel: 0.03 })
  })
}
/** Projecteur accroché sous le portique, tourné vers le ring (côté +z local). */
function spot(k: Kit, x: number) {
  for (const e of [-1, 1]) k.bar('steel', [x + e * 0.2, -0.28, 0], [x + e * 0.2, -0.62, 0], 0.022, { color: '#22262f' })
  k.at([x, -0.66, 0], 0, () => {
    k.cyl('dark', 0, 0, 0, 0.2, 0.48, { r2: 0.15, rx: -0.75, color: '#1a1d26', seg: 16 })
    k.cyl('dark', 0, -0.15, 0.15, 0.23, 0.1, { rx: -0.75, color: '#2b2f3b', seg: 16 })
    k.cyl('lens', 0, -0.2, 0.19, 0.18, 0.02, { rx: -0.75, seg: 16 })
  })
}

/** Cube vidéo : quatre écrans inclinés qui montrent le ring. */
function VideoCube() {
  const tex = useTexture(BOXE_ARENAS.tokyo.image)
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const [a, b, y0, y1] = [1.52, 1.14, -1.2, 0.5]
    // Quatre faces, du bas (étroit) vers le haut
    const P: number[] = []
    const U: number[] = []
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().makeRotationY((i * Math.PI) / 2)
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const h = v ? a : b
        const p = new THREE.Vector3((u * 2 - 1) * h, v ? y1 : y0, (v ? 1.66 : 1.25) + 0.03).applyMatrix4(m)
        P.push(p.x, p.y, p.z)
        U.push(0.14 + u * 0.72, 0.06 + v * 0.8)
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position-y={RIG_Y} rotation-y={RING_ROT}>
      <meshBasicMaterial map={tex} color={[1.5, 1.5, 1.6]} toneMapped={false} fog={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

// ───────────── Écrans géants ─────────────

type Pen = (g: CanvasRenderingContext2D, w: number, h: number) => void

/** Silhouette de boxeur en garde, traits épais et arrondis. `d` : sens du regard. */
function boxer(g: CanvasRenderingContext2D, x: number, y: number, s: number, d: number, skin: string, kit: string, glove: string, kick = false) {
  g.save()
  g.translate(x, y)
  g.scale(s * d, s)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const limb = (pts: [number, number][], w: number, c: string) => {
    g.strokeStyle = c
    g.lineWidth = w
    g.beginPath()
    pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)))
    g.stroke()
  }
  if (kick) {
    limb([[-8, 30], [-26, 64], [-18, 100]], 20, skin)
    limb([[-6, 26], [34, 18], [86, -14]], 19, skin)
    limb([[84, -13], [98, -24]], 17, glove)
  } else {
    limb([[-10, 34], [-26, 72], [-30, 116]], 22, skin)
    limb([[10, 34], [30, 68], [26, 116]], 22, skin)
  }
  limb([[-14, 26], [12, 28]], 40, kit)
  limb([[-6, -26], [0, 20]], 46, skin)
  limb([[-6, -34], [-2, 8]], 34, kit)
  limb([[-24, -32], [-30, 4], [0, -18]], 17, skin)
  limb([[16, -34], [44, -18], [56, -46]], 17, skin)
  for (const [a, b, r] of [[6, -22, 15], [60, -54, 16]]) {
    g.fillStyle = glove
    g.beginPath()
    g.arc(a, b, r, 0, 7)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.beginPath()
    g.arc(a - 4, b - 5, r * 0.35, 0, 7)
    g.fill()
  }
  g.fillStyle = skin
  g.beginPath()
  g.ellipse(6, -66, 17, 21, 0.1, 0, 7)
  g.fill()
  g.fillStyle = '#1a1030'
  g.beginPath()
  g.ellipse(2, -78, 19, 12, -0.15, 0, 7)
  g.fill()
  g.restore()
}

/** Affiche de duel : deux boxeurs face à face, éclair et « VS ». */
const duel =
  (a: string, b: string, c: string, kick: boolean): Pen =>
  (g, w, h) => {
    const k = g.createLinearGradient(0, 0, w, h * 0.3)
    for (const [o, col] of [[0, a], [0.46, b], [0.54, c], [1, '#0d4d78']] as const) k.addColorStop(o, col)
    g.fillStyle = k
    g.fillRect(0, 0, w, h)
    // Rayons depuis le centre
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(255,255,255,${i % 2 ? 0.05 : 0.12})`
      const q = (i / 26) * 6.283
      g.beginPath()
      g.moveTo(w / 2, h / 2)
      g.lineTo(w / 2 + Math.cos(q) * w, h / 2 + Math.sin(q) * w)
      g.lineTo(w / 2 + Math.cos(q + 0.13) * w, h / 2 + Math.sin(q + 0.13) * w)
      g.fill()
    }
    g.fillStyle = 'rgba(255,255,255,0.92)'
    g.beginPath()
    ;[[0.56, 0], [0.49, 0.42], [0.54, 0.42], [0.44, 1], [0.48, 0.54], [0.43, 0.54], [0.52, 0]].forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)))
    g.fill()
    boxer(g, w * 0.21, h * 0.5, h / 235, 1, '#e8a07c', '#5b2bd0', '#ff3f74')
    boxer(g, w * 0.8, h * 0.5, h / 235, -1, '#8fe0d8', '#0c6a9a', '#ffd23f', kick)
    g.font = `italic 900 ${h * 0.4}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = h * 0.06
    g.strokeStyle = '#2a0f5a'
    g.strokeText('VS', w / 2, h * 0.52)
    g.fillStyle = '#ffe14a'
    g.fillText('VS', w / 2, h * 0.52)
  }

/** Panneau publicitaire du jeu : formes et titre. */
const poster =
  (title: string, a: string, b: string, seed: number): Pen =>
  (g, w, h) => {
    const R = rng(seed)
    const k = g.createLinearGradient(0, 0, w, h)
    k.addColorStop(0, a)
    k.addColorStop(1, b)
    g.fillStyle = k
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 22; i++) {
      g.fillStyle = [`rgba(255,255,255,0.28)`, 'rgba(255,90,200,0.6)', 'rgba(60,230,255,0.6)', 'rgba(255,220,80,0.5)', 'rgba(60,40,160,0.5)'][i % 5]
      const [x, y, r] = [R() * w, R() * h, w * (0.06 + R() * 0.2)]
      g.beginPath()
      g.moveTo(x, y - r)
      g.lineTo(x + r * 0.9, y + r * (R() - 0.2))
      g.lineTo(x - r * R(), y + r)
      g.fill()
    }
    if (title) {
      g.fillStyle = '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      title.split(' ').forEach((t, i, l) => {
        g.font = `italic 900 ${Math.min(h / (l.length * 1.3), w * 0.23)}px ${FONT}`
        g.fillText(t, w / 2, h * ((i + 0.5) / l.length), w * 0.92)
      })
    }
  }

/** Écran à diodes : trame de lignes, reflet qui passe, léger scintillement. */
function Screen({ paint, w, h, at, ry, gain = 1.25 }: { paint: Pen; w: number; h: number; at: [number, number, number]; ry: number; gain?: number }) {
  const mat = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = w > h ? 1024 : 512
    c.height = Math.round((c.width * h) / w)
    paint(c.getContext('2d')!, c.width, c.height)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return new THREE.ShaderMaterial({
      uniforms: { uMap: { value: t }, uT: { value: at[0] }, uG: { value: gain }, uL: { value: h * 26 } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uT, uG, uL; varying vec2 vU;
        void main() {
          float band = step(0.992, fract(sin(floor(uT * 3.0) * 12.9) * 43758.5)) * step(0.4, vU.y) * step(vU.y, 0.46);
          vec3 c = texture2D(uMap, vU + vec2(band * 0.03, 0.0)).rgb;
          float line = 0.86 + 0.14 * sin(vU.y * uL * 6.2832);
          float sh = smoothstep(0.12, 0.0, abs(fract(uT * 0.09) * 2.4 - 0.7 - vU.x - vU.y * 0.25));
          gl_FragColor = vec4(c * line * uG * (0.96 + 0.04 * sin(uT * 7.0)) + sh * 0.16, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(
    () => () => {
      ;(mat.uniforms.uMap.value as THREE.Texture).dispose()
      mat.dispose()
    },
    [mat],
  )
  useFrame((_, dt) => {
    mat.uniforms.uT.value += Math.min(dt, 0.05)
  })
  return (
    <mesh position={at} rotation-y={ry} material={mat}>
      <planeGeometry args={[w, h]} />
    </mesh>
  )
}

// ───────────── Ciel, drones ─────────────

/** Ville de nuit : brume bleue et violette, tours allumées à liserés, balises rouges. */
function paintCity(g: CanvasRenderingContext2D, W: number, Hh: number) {
  const R = rng(52)
  const sky = g.createLinearGradient(0, 0, 0, Hh)
  for (const [o, c] of [[0, '#0b1124'], [0.3, '#121d38'], [0.46, '#1f3a5c'], [0.58, '#37597a'], [0.75, '#27405f'], [1, '#131d36']] as const) sky.addColorStop(o, c)
  g.fillStyle = sky
  g.fillRect(0, 0, W, Hh)
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(220,235,255,${0.15 + R() * 0.5})`
    g.fillRect(R() * W, R() * Hh * 0.4, 2, 2)
  }
  for (const [u, c] of [[0.43, '210,70,200'], [0.5, '60,180,230'], [0.57, '200,80,220'], [0.08, '60,180,230'], [0.92, '210,70,200'], [0.25, '90,120,230'], [0.75, '90,120,230']] as const) {
    const k = g.createRadialGradient(u * W, Hh * 0.62, 0, u * W, Hh * 0.62, 620)
    k.addColorStop(0, `rgba(${c},0.17)`)
    k.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = k
    g.fillRect(u * W - 640, 0, 1280, Hh)
  }
  const tower = (x: number, w: number, top: number, color: string, lit: number, neon?: string, cap?: string) => {
    g.fillStyle = color
    g.fillRect(x - w / 2, top, w, Hh - top)
    g.fillStyle = 'rgba(8,12,30,0.35)'
    g.fillRect(x + w * 0.18, top, w * 0.32, Hh - top)
    const [cw, ch] = [7, 9]
    for (let y = top + 10; y < Hh * 0.82; y += ch)
      for (let q = x - w / 2 + 5; q < x + w / 2 - 6; q += cw) {
        if (R() > lit) continue
        g.fillStyle = R() < 0.6 ? `rgba(255,226,160,${0.35 + R() * 0.6})` : `rgba(170,220,255,${0.3 + R() * 0.6})`
        g.fillRect(q, y, 4, 4.5)
      }
    if (neon) {
      g.shadowColor = neon
      g.shadowBlur = 14
      g.fillStyle = neon
      g.fillRect(x - w / 2, top, 3, 260)
      g.fillRect(x + w / 2 - 3, top, 3, 260)
      g.fillRect(x - w / 2, top, w, 4)
      g.shadowBlur = 0
    }
    if (cap) {
      g.shadowColor = cap
      g.shadowBlur = 18
      g.fillStyle = cap
      g.fillRect(x - w / 2, top + 10, w, 11)
      g.fillRect(x - w / 2, top + 28, w, 4)
      g.shadowBlur = 0
    }
    g.fillStyle = color
    g.fillRect(x - w * 0.2, top - 16, w * 0.4, 16)
    g.fillRect(x - 1.5, top - 46, 3, 32)
    g.shadowColor = '#ff3030'
    g.shadowBlur = 12
    g.fillStyle = '#ff5a50'
    for (const [bx, by, r] of [[x, top - 48, 3.4], [x - w / 2 + 4, top - 3, 2.2], [x + w / 2 - 4, top - 3, 2.2]]) {
      g.beginPath()
      g.arc(bx, by, r, 0, 7)
      g.fill()
    }
    g.shadowBlur = 0
  }
  for (let i = 0; i < 190; i++) tower(R() * W, 34 + R() * 64, Hh * (0.5 + R() * 0.1), '#2b4464', 0.16)
  for (let i = 0; i < 120; i++) tower(R() * W, 44 + R() * 70, Hh * (0.53 + R() * 0.11), '#1e3049', 0.26, undefined, R() < 0.08 ? CYAN : undefined)
  // Tours repérées sur l'image, et autant derrière la caméra
  for (const [u, w, top, neon, cap] of [[0.433, 108, 0.43, CYAN, ''], [0.464, 58, 0.45, '', CYAN], [0.5226, 46, 0.42, '', ''], [0.534, 62, 0.36, CYAN, CYAN], [0.5725, 100, 0.42, '', ''], [0.559, 44, 0.48, '', ''], [0.415, 50, 0.5, '', ''], [0.06, 90, 0.4, CYAN, ''], [0.955, 80, 0.44, '', CYAN], [0.99, 110, 0.47, PINK, ''], [0.12, 70, 0.46, '', CYAN], [0.88, 96, 0.43, PINK, '']] as const)
    tower(u * W, w, Hh * top, '#17243a', 0.42, neon || undefined, cap || undefined)
  const haze = g.createLinearGradient(0, Hh * 0.5, 0, Hh * 0.8)
  haze.addColorStop(0, 'rgba(52,86,124,0)')
  haze.addColorStop(1, 'rgba(44,68,104,0.75)')
  g.fillStyle = haze
  g.fillRect(0, Hh * 0.5, W, Hh * 0.5)
}

/** Deux drones de tournage, phare allumé, qui tournent au-dessus du toit. */
function Drones() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current?.children.forEach((d, i) => {
      const s = i ? 1 : -1
      d.position.set(s * (6.6 + Math.sin(t * 0.22 + i) * 1.6), 7.9 + Math.sin(t * 0.7 + i * 2) * 0.25, -27 + Math.cos(t * 0.19 + i) * 2)
      d.rotation.set(0.1, -s * 0.5 + Math.sin(t * 0.3) * 0.2, Math.sin(t * 0.9 + i) * 0.08)
    })
  })
  return (
    <group ref={ref}>
      {[1, -1].map((s) => (
        <group key={s} scale={0.6}>
          <mesh>
            <boxGeometry args={[0.7, 0.18, 0.5]} />
            <meshStandardMaterial color="#39415a" />
          </mesh>
          {[-1, 1].map((e) => (
            <mesh key={e} position={[e * 0.75, 0.1, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.05, 14]} />
              <meshStandardMaterial color="#59637e" />
            </mesh>
          ))}
          <mesh position={[0, -0.12, 0.26]}>
            <sphereGeometry args={[0.13, 10, 8]} />
            <meshBasicMaterial color={[2.2, 2.4, 2.8]} toneMapped={false} />
          </mesh>
          <Beams list={[{ from: [0, -0.1, 0.2], to: [s * 18, -5.6, 8], r: 2.4, color: '#9fd0ff', sway: 0.06 }]} opacity={0.3} />
        </group>
      ))}
    </group>
  )
}

const SHIRTS = ['#46566e', '#6a3f4c', '#878c98', '#3f636c', '#8f8676', '#343a4a', '#96504a', '#b4b7c0', '#586c4c', '#564a70']
const PANTS = ['#1e2433', '#2b3040', '#252a36', '#39415a']
const STRINGS: LanternString[] = [-1, 1].map((s) => ({ a: [s * 18, 4.9, -2.2], b: [s * 8.8, 6.5, -9], n: 8, sag: 0.7 }))
const BEAMS = [-1, 1].flatMap((s) => [
  { from: [s * 3.4, RIG_Y - 0.8, -3.6] as [number, number, number], to: [s * 1.4, 0, 0.6] as [number, number, number], r: 1.5, color: '#bfe0ff', sway: 0.05 },
  { from: [s * 5.6, RIG_Y - 0.8, -1.4] as [number, number, number], to: [s * 2.2, 0, 0.8] as [number, number, number], r: 1.4, color: '#bfe0ff', sway: 0.05 },
])
const SKY_BEAMS = [[-17, 9, -10], [-9, 22, -9], [8, 20, -10], [16, 10, -9]].map(([x, dx, dz]) => ({ from: [x, -6, -46] as [number, number, number], to: [x + dx * 0.4 * Math.sign(x || 1), 26, -46 + dz] as [number, number, number], r: 3, color: '#6fb8ff', sway: 0.12 }))

function TokyoEnv({ fx }: { fx: ArenaFx }) {
  const hype = useHype()
  const fans = useMemo<Fan[]>(() => {
    const R = rng(23)
    const out = [...standFans(FAR, 4, 0.06), ...standFans(NEAR, 9, 0.12, 0.62), ...standFans(REAR, 2, 0.1, 0.62)].map((f) => ({ ...f, y: f.y + FLOOR_Y }))
    const add = (x: number, z: number, y = FLOOR_Y) => out.push({ x, y, z, rot: facing(x, z) + (R() - 0.5) * 0.5, up: R() < 0.2, s: 0.95 + R() * 0.1 })
    // Podium du fond, abords des terrasses, balcons
    for (const x of [-0.95, 0.95]) add(x, -16.4, FLOOR_Y + 0.5)
    for (const s of [-1, 1]) {
      for (const [x, z] of [[13.2, -2.1], [14.1, -2.7], [12.6, -1], [15, -1.6], [13.6, -0.4]]) add(s * x, z)
    }
    for (const t of TERRACE)
      for (const u of [-0.5, -2.8, -3.5, -5.6, -6.6, -7.3, -9.6]) {
        const [x, z] = [t.s * u, -0.55 - R() * 0.3]
        add(t.at[0] + x * Math.cos(t.ry) + z * Math.sin(t.ry), t.at[2] - x * Math.sin(t.ry) + z * Math.cos(t.ry), FLOOR_Y + 3.22)
      }
    return out
  }, [])
  const lit = useMemo<[number, number, number][]>(
    () => [-1, 1].flatMap((s) => [-3.9, -1.7, 0.5, 2.8].map((u): [number, number, number] => [s * (RIG_H + u) * Math.SQRT1_2, RIG_Y - 0.85, (u - RIG_H) * Math.SQRT1_2])),
    [],
  )
  return (
    <>
      <color attach="background" args={[NIGHT]} />
      <fog attach="fog" args={['#1f3350', 34, 130]} />
      <Dim fx={fx}>
        <hemisphereLight args={['#8fa8e6', '#2c2a44', 1.15]} />
        <KeyLight from={[2, 15, 6]} color="#eef3ff" intensity={1.75} range={15} />
        <directionalLight position={[-4, 8, -13]} intensity={1.1} color="#9fc4ff" />
        <pointLight position={[-6.6, 0.6, 3.6]} color={CYAN} intensity={14} distance={9} decay={1.7} />
        <pointLight position={[6.6, 0.6, 3.6]} color={PINK} intensity={14} distance={9} decay={1.7} />
        <pointLight position={[-13, 1, -2.6]} color="#ffb866" intensity={30} distance={11} decay={1.7} />
        <pointLight position={[13, 1, -2.6]} color="#ffb866" intensity={30} distance={11} decay={1.7} />
        <pointLight position={[0, 4, -14]} color="#86c4ff" intensity={50} distance={18} decay={1.6} />
        <Lift fx={fx} rest={18}>
          <Backdrop paint={paintCity} radius={118} y={-40} h={70} w={8192} ch={1024} />
        </Lift>
      </Dim>
      <Environment resolution={128} environmentIntensity={0.5}>
        <Lightformer form="rect" intensity={2.4} color={CYAN} position={[-6, 3, -3]} scale={[7, 1.4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.4} color={PINK} position={[6, 3, -3]} scale={[7, 1.4, 1]} target={[0, 0, 0]} />
        <Lightformer form="circle" intensity={3} color="#ffffff" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={4} />
        <Lightformer form="rect" intensity={1} color="#ffb866" position={[0, 2, 8]} scale={[10, 1, 1]} target={[0, 0, 0]} />
      </Environment>
      <group rotation-y={RING_ROT}>
        <Floor half={17} res={2048} paint={paintRoof} y={FLOOR_Y} rough={0.62} />
      </group>
      <Static mats={MATS} build={roof} />
      <Static
        mats={MATS}
        shadow={false}
        build={(k) => {
          for (const t of TERRACE) k.at(t.at, t.ry, () => terrace(k, t.s))
          neighbours(k)
          for (const s of STRINGS) k.bar('steel', [s.b[0], FLOOR_Y, s.b[2]], [s.b[0], s.b[1] + 0.1, s.b[2]], 0.06, { color: '#3c4250' })
        }}
      />
      {TERRACE.map((t, i) => (
        <group key={i} position={t.at} rotation-y={t.ry}>
          <Screen paint={i ? duel('#ff5aa8', '#c23ad0', '#ff9a5a', false) : duel('#ff4f7e', '#8a3ad8', '#2fd0d8', true)} w={5.8} h={3} at={[t.s * -4.2, 7.35, -1.05]} ry={0} />
        </group>
      ))}
      {/* Panneaux des immeubles voisins */}
      <Screen paint={duel('#ff8ad0', '#5ad0ff', '#3a6ad8', true)} w={3.4} h={2.1} at={[-12.2, 2, -21.4]} ry={0.5} />
      <Screen paint={poster('', '#5ad8ff', '#d04fff', 3)} w={2.4} h={4.2} at={[14.4, -1, -21.4]} ry={-0.4} />
      <Screen paint={poster('BOXE ROYALE', '#4a1a7a', '#ff3fa0', 8)} w={2.2} h={1.5} at={[7.4, -0.9, -30.6]} ry={-0.2} />
      <Screen paint={poster('K.O. ROYAL', '#ff7a3a', '#ff3f8a', 14)} w={1.8} h={1.4} at={[-6.9, -1.3, -27]} ry={0.3} gain={1} />
      <Screen paint={poster('R O Y A L E', '#ff3fc0', '#7a2ad0', 5)} w={0.5} h={3} at={[-11.4, -1.2, -19.6]} ry={0.5} />
      <Lift fx={fx} rest={8}>
        <Static mats={MATS} build={rig} shadow={false} />
        <VideoCube />
        <Beams list={BEAMS} opacity={0.16} />
        <Glows at={lit} color="#cfe6ff" size={1.5} opacity={0.5} />
      </Lift>
      <Beams list={SKY_BEAMS} opacity={0.16} />
      <Drones />
      <Lanterns strings={STRINGS} mixed size={0.33} />
      <Fans list={fans} energy={() => hype.current} calm={0.2} shirts={SHIRTS} pants={PANTS} dim={0.95} />
    </>
  )
}

export const TOKYO: ArenaScene = {
  Env: TokyoEnv,
  ring: {
    mat: tokyoMat,
    ropes: [
      { y: ROPES[0], color: '#dfe3ea' },
      { y: ROPES[1], color: '#2a5ad0' },
      { y: ROPES[2], color: '#dfe3ea' },
      { y: ROPES[3], color: '#d4322e' },
    ],
    ropeR: 0.042,
    ties: '#1a1c24',
    Body: TokyoRing,
  },
  envIntensity: 0.5,
  bloom: 0.8,
  vignette: 0.5,
  wide: { pos: [0, 10.9, 26.8], look: [0, 2.45, 0], fov: 34 },
}
