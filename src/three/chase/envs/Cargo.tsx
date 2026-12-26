/**
 * Cargo Dock : terrain de conteneurs sur un quai mouillé, la nuit. Passerelles métalliques en V, grand portique
 * rouillé, mâts à projecteurs, grillages barbelés, piles de conteneurs ; grues et navires à l'horizon, sous la pluie.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { canvasTex, rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { concrete, containerDoor, corrugated, diamond, grating, metal, plywood, speck } from '../../commun/paint'
import { BASE_MATS, barrel, bothSides, bounds, crateBox, drawObstacles, FENCE_MAT, fence, hoop, ladder, palletStack, plyRamp, tire } from '../../commun/props'
import { rigCargo, Rope } from '../rigs'
import { Fans, Floor, Horizon, KeyLight, rf, Sky, type Fan, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'

const ARENA = chaseArenaOf('cargo')
const TINT: Record<string, string> = { red: '#9c5246', blue: '#4c6c86', ochre: '#ab8c50', grey: '#97a3a2', green: '#5f7a6c' }
const PIPE = '#8e959d'

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  plyHz: { paint: plywood('#9a8468', { hazard: 'both' }), bump: 0.6, rough: 0.6 },
  corr: { paint: corrugated(10, 0.8), bump: 3, rough: 0.48, metal: 0.25 },
  door: { paint: containerDoor, bump: 1.6, rough: 0.5, metal: 0.2 },
  rust: { paint: metal(0.75), bump: 1, rough: 0.6, metal: 0.25 },
  diamond: { paint: diamond, bump: 1.6, rough: 0.35, metal: 0.4 },
  grating: { paint: grating, size: 256, alpha: true, double: true, rough: 0.5, metal: 0.4 },
  canvas: {
    paint: (g, s) => {
      g.fillStyle = '#e8e2d4'
      g.fillRect(0, 0, s, s)
      speck(g, s, 2500, 0.16)
    },
    size: 256,
    rough: 0.8,
  },
  mesh: FENCE_MAT,
  flood: { emissive: '#eaf3ff', glow: 3.2, rough: 0.4 },
}

/** Quai : dalles de bitume et de béton, flaques, marquage jaune. */
function paintDock({ g, s, m, px, line, rnd }: FloorPen) {
  concrete('#54565a')(g, s)
  // Dalles de teintes différentes
  const n = 4.4
  for (let x = -28; x < 28; x += n)
    for (let z = -28; z < 28; z += n) {
      g.fillStyle = `rgba(${rnd(0, 1) < 0.5 ? '20,22,28' : '150,150,146'},${rnd(0.02, 0.17)})`
      g.fillRect(px(x), px(z), n * m, n * m)
      g.strokeStyle = 'rgba(14,15,18,0.6)'
      g.lineWidth = 2
      g.strokeRect(px(x), px(z), n * m, n * m)
    }
  for (let i = 0; i < 60; i++) {
    let x = rnd(0, s)
    let y = rnd(0, s)
    let a = rnd(0, 6)
    g.strokeStyle = `rgba(12,13,16,${rnd(0.35, 0.7)})`
    g.lineWidth = rnd(1, 2.4)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 22; k++) {
      a += rnd(-0.7, 0.7)
      x += Math.cos(a) * 11
      y += Math.sin(a) * 11
      g.lineTo(x, y)
    }
    g.stroke()
  }
  for (const [x, z, r] of PUDDLES) puddle(g, px(x), px(z), r * m, 'rgba(22,27,36,0.72)')
  // Reflets des projecteurs, étirés vers la caméra
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (const [r, f, l, a] of [[0, 4.6, 3.4, 0.5], [-5.5, 2.2, 2.6, 0.34], [5.8, 2.4, 2.6, 0.34], [-11.5, 3, 4, 0.4], [11.5, 3, 4, 0.4], [1.5, 8.6, 2.6, 0.3], [-9, -10, 3, 0.3], [9, -10, 3, 0.3]] as const) {
    const [x, z] = rf(r, f)
    g.save()
    g.translate(px(x), px(z))
    g.rotate(Math.PI / 4)
    g.scale(l * m, 0.85 * m)
    const k = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    k.addColorStop(0, `rgba(170,195,225,${a})`)
    k.addColorStop(0.4, `rgba(120,145,180,${a * 0.4})`)
    k.addColorStop(1, 'rgba(90,110,140,0)')
    g.fillStyle = k
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  g.restore()
  const Y = 'rgba(214,172,52,0.9)'
  line([[-7.6, 7.6], [7.6, 7.6], [7.6, -7.6]], 0.14, Y)
  line([[-7.6, 7.6], [-7.6, 5.2]], 0.14, Y)
  line([[7.6, -7.6], [5.2, -7.6]], 0.14, Y)
  for (const d of [-1, 1]) {
    for (const [a, b] of [
      [[-13, -6], [-22, -6]],
      [[-13, -2], [-22, -2]],
      [[-10.6, 14.6], [16, 14.6]],
      [[-13, 2], [-22, 2]],
    ] as [number, number][][]) line([a, b].map(([x, z]) => (d < 0 ? [x, z] : [z, x]) as [number, number]), 0.13, 'rgba(206,164,44,0.75)')
  }
  // Usure du marquage
  for (let i = 0; i < 900; i++) {
    const t = rnd(-8, 8)
    g.fillStyle = `rgba(84,86,90,${rnd(0.3, 0.8)})`
    if (i % 2) g.fillRect(px(t), px(7.6 + rnd(-0.1, 0.1)), rnd(1, 7), rnd(1, 3))
    else g.fillRect(px(7.6 + rnd(-0.1, 0.1)), px(t), rnd(1, 3), rnd(1, 7))
  }
  g.fillStyle = 'rgba(8,9,14,0.4)'
  g.fillRect(px(-8.2), px(-8.2), 2.9 * m, 13.4 * m)
  g.fillRect(px(-8.2), px(-8.2), 13.4 * m, 2.9 * m)
}

const PUDDLES: [number, number, number][] = (() => {
  const R = rng(19)
  const out: [number, number, number][] = [[3.4, 3.2, 1.7], [6.3, 1.6, 1.2], [1.4, 6.6, 1.5], [5.4, 7.0, 1.4], [-3.4, 6.4, 1.2], [6.2, -3.4, 1.2], [2.6, 0.6, 0.8], [0.4, 3.1, 0.9]]
  for (let i = 0; i < 46; i++) out.push([(R() - 0.5) * 52, (R() - 0.5) * 52, 0.6 + R() * 1.8])
  return out
})()

function puddle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color
  g.beginPath()
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * 6.2832
    const k = r * (0.75 + 0.2 * Math.sin(a * 3 + x) + 0.13 * Math.sin(a * 5 + y))
    const X = x + Math.cos(a) * k * 1.25
    const Y = y + Math.sin(a) * k * 0.8
    if (i) g.lineTo(X, Y)
    else g.moveTo(X, Y)
  }
  g.fill()
}

/** Rugosité : sol humide, flaques presque miroir. */
function paintWet({ g, s, m, px, rnd }: FloorPen) {
  g.fillStyle = 'rgb(130,130,130)'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${rnd(0, 1) < 0.6 ? '70,70,70' : '190,190,190'},${rnd(0.05, 0.3)})`
    g.beginPath()
    g.ellipse(rnd(0, s), rnd(0, s), rnd(4, 40), rnd(3, 18), rnd(0, 3), 0, 7)
    g.fill()
  }
  for (const [x, z, r] of PUDDLES) puddle(g, px(x), px(z), r * m, 'rgb(14,14,14)')
}

/** Conteneur : tôle ondulée, longerons, coins moulés, portes ; `open` : bout ouvert, intérieur sombre. */
function container(k: Kit, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, tint: string, o: { doors?: 'x' | 'z'; open?: boolean; detail?: boolean } = {}) {
  const c = TINT[tint] ?? tint
  const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0]
  const h = y1 - y0
  k.slab('corr', x, y0 + 0.05, z, w - 0.1, h - 0.08, d - 0.1, { uv: 2.6, color: c, ao: 0.25, shift: x * 0.1 })
  if (o.detail === false) return
  const t = 0.13
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [px, pz] = [x + (sx * (w - t)) / 2, z + (sz * (d - t)) / 2]
      k.slab('rust', px, y0, pz, t, h, t, { color: c, uv: 1 })
      for (const y of [y0, y1 - 0.14]) k.slab('steel', px, y, pz, t + 0.05, 0.14, t + 0.05, { color: '#8b8076', bevel: 0.015 })
    }
  for (const y of [y0 + 0.02, y1 - 0.12])
    for (const s of [-1, 1]) {
      k.slab('rust', x, y, z + (s * (d - t)) / 2, w, 0.12, t, { color: c, uv: 1 })
      k.slab('rust', x + (s * (w - t)) / 2, y, z, t, 0.12, d, { color: c, uv: 1 })
    }
  if (o.doors) {
    const ax = o.doors === 'x'
    const L = (ax ? d : w) - 0.22
    k.at(ax ? [x1 + 0.005, y0, z] : [x, y0, z1 + 0.005], ax ? Math.PI / 2 : 0, () => {
      if (o.open) {
        k.box('dark', 0, h / 2, 0, L, h - 0.26, 0.03, { color: '#07090c' })
        for (const s of [-1, 1]) k.box('corr', s * (L / 2 - 0.1), h / 2, 0.012, 0.2, h - 0.26, 0.02, { color: '#33475a', uv: 2 })
        k.box('diamond', 0, 0.16, 0.02, L, 0.08, 0.03, { color: '#707880' })
        return
      }
      k.box('door', 0, h / 2, 0, L, h - 0.24, 0.04, { uv: 'fit', color: c })
      for (const u of [-0.36, -0.13, 0.13, 0.36]) {
        k.bar('steel', [u * L, 0.12, 0.06], [u * L, h - 0.12, 0.06], 0.022, { color: '#c6ccd0' })
        for (const y of [0.35, h * 0.5, h - 0.35]) k.box('steel', u * L, y, 0.045, 0.1, 0.07, 0.04, { color: '#6d7277' })
        k.box('steel', u * L + 0.09, h * 0.42, 0.075, 0.22, 0.035, 0.02, { color: '#c6ccd0' })
      }
    })
  }
}

function structures(k: Kit) {
  for (const s of ARENA.surfaces) {
    const b = bounds(s)
    const left = s.x < s.z
    if (s.skin === 'container') {
      const front = left ? b.z1 > 4 : b.x1 > 4
      container(k, b.x0, b.x1, b.z0, b.z1, 0, s.top, s.tint ?? 'grey', { doors: front ? (left ? 'z' : 'x') : s.tint === 'ochre' ? undefined : left ? 'x' : 'z', open: front && !left })
    } else if (s.skin === 'grating' || s.skin === 'steelDeck') {
      const solid = s.skin === 'steelDeck'
      const [w, d] = [s.hw * 2, s.hd * 2]
      k.slab(solid ? 'diamond' : 'grating', s.x, s.top - 0.03, s.z, w, 0.03, d, { uv: solid ? 1.2 : 0.8, color: '#aab0b6' })
      for (const e of [-1, 1]) {
        k.box('steel', s.x, s.top - 0.1, s.z + e * (s.hd - 0.03), w, 0.16, 0.06, { color: '#6d737b' })
        k.box('steel', s.x + e * (s.hw - 0.03), s.top - 0.1, s.z, 0.06, 0.16, d, { color: '#6d737b' })
      }
      if (solid)
        for (const a of [-1, 1])
          for (const c of [-1, 1]) {
            const [px, pz] = [s.x + a * (s.hw - 0.12), s.z + c * (s.hd - 0.12)]
            k.slab('steel', px, 0, pz, 0.11, s.top - 0.1, 0.11, { color: '#6d737b' })
            k.bar('steel', [px, s.top - 0.5, pz], [px - a * 0.4, s.top - 0.14, pz], 0.025, { color: '#6d737b' })
          }
    } else if (s.skin === 'diamond') {
      plyRamp(k, s, { mat: 'diamond', frame: '#6d737b', frameMat: 'steel', lip: false })
      for (const u of [-0.8, 0.8])
        for (const v of [-0.85, 0.85]) k.slab('steel', s.x + (left ? u * s.hw : v * s.hw), 0, s.z + (left ? v * s.hd : u * s.hd), 0.08, 1.2, 0.08, { color: '#6d737b' })
    } else if (s.skin === 'plywood') plyRamp(k, s, { mat: 'plyHz', frame: '#4f545b', frameMat: 'steel' })
    else if (s.skin === 'pallets') palletStack(k, s.x, 0, s.z, s.hw * 2, s.top, s.hd * 2, 0, '#a5804e')
  }
  k.railing('steel', [-7.95, 2.4, -7.95], [-7.95, 2.4, -5.5], { color: PIPE })
  k.railing('steel', [-7.95, 2.4, -7.95], [-5.5, 2.4, -7.95], { color: PIPE })
  bothSides((m, side) => {
    const rail = (a: [number, number], b: [number, number], y: number, o = {}) => {
      const [x0, z0] = m(...a)
      const [x1, z1] = m(...b)
      k.railing('steel', [x0, y, z0], [x1, y, z1], { color: PIPE, ...o })
    }
    rail([-7.4, -5.5], [-7.4, -3.9], 2.4)
    rail([-6.1, -5.5], [-6.1, -3.9], 2.4)
    rail([-7.95, -3.9], [-7.95, 4.95], 2.4)
    rail([-7.95, 4.95], [-6.6, 4.95], 2.4)
    rail([-4.36, -3], [-4.36, -1.7], 1.2, { h: 0.8 })
    // Cadres de barres sur les conteneurs du fond
    const [hx, hz] = m(-6.75, -3.3)
    hoop(k, hx, 2.4, hz, 1.0, !side, 1.5, '#a6adb5', 0.036)
    const [lx, lz] = m(-6.1, 5.04)
    ladder(k, lx, 0, lz, 2.4, side ? Math.PI / 2 : 0, '#69707a')
    if (!side) {
      const [cx, cz] = m(-7.35, -0.4)
      crateBox(k, cx, 2.4, cz, 0.62, 0.6, 0.62, 0.2, '#b58548')
      crateBox(k, cx + 0.62, 2.4, cz + 0.15, 0.56, 0.54, 0.56, -0.1, '#a5753c')
      crateBox(k, cx + 0.25, 3.0, cz, 0.52, 0.5, 0.52, 0.4, '#b58548')
    }
  })
  tire(k, 8.35, 0, 8.2, 0.5, true)
  tire(k, 8.9, 0, 7.2, 0.5, false, 0.8)
  drawObstacles(k, ARENA.obstacles, { crate: '#b58548', pallet: '#a5804e', rail: '#a3aab2', steel: '#5f7183', wallH: 1.7 })
  rigCargo(k)
}

/** Mât à huit projecteurs. */
function floodMast(k: Kit, x: number, z: number, h: number) {
  k.slab('slab', x, 0, z, 0.9, 0.5, 0.9, { uv: 2, color: '#8f9194', bevel: 0.04 })
  k.slab('hazard', x, 0.1, z, 0.93, 0.26, 0.93, { uv: 0.4 })
  k.cyl('steel', x, h / 2, z, 0.11, h, { r2: 0.07, color: '#8a9098' })
  k.at([x, h, z], Math.PI / 4, () => {
    k.box('steel', 0, 0, 0, 2, 0.08, 0.08, { color: '#5c6168' })
    k.box('steel', 0, 0.55, 0, 2, 0.08, 0.08, { color: '#5c6168' })
    for (let i = 0; i < 4; i++)
      for (const y of [0, 0.55]) {
        k.box('steel', -0.75 + i * 0.5, y, 0.1, 0.42, 0.42, 0.16, { color: '#2b2e33', rx: 0.35 })
        k.box('flood', -0.75 + i * 0.5, y - 0.02, 0.19, 0.35, 0.35, 0.02, { rx: 0.35 })
      }
  })
}

const MASTS: [number, number, number][] = [[-15.2, -4.5, 7.2], [15.2, -4.5, 7.2], [0.6, -19, 7.6]]

/** Grillage incliné à trois rangs de barbelés. */
function barbed(k: Kit, a: [number, number], b: [number, number], out: [number, number]) {
  fence(k, a, b, 0, 2.2, '#8a9098')
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.round(L / 2)
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n
    const z = a[1] + ((b[1] - a[1]) * i) / n
    k.bar('steel', [x, 2.2, z], [x + out[0] * 0.4, 2.65, z + out[1] * 0.4], 0.025, { color: '#8a9098' })
  }
  for (const t of [0.25, 0.6, 1]) k.bar('steel', [a[0] + out[0] * 0.4 * t, 2.2 + 0.45 * t, a[1] + out[1] * 0.4 * t], [b[0] + out[0] * 0.4 * t, 2.2 + 0.45 * t, b[1] + out[1] * 0.4 * t], 0.009, { seg: 4, color: '#a4a9b0' })
}

function dock(k: Kit) {
  const R = rng(61)
  const tints = ['red', 'blue', 'ochre', 'grey', 'red', 'blue', 'green', 'red']
  // Piles de conteneurs derrière le terrain
  const stack = (r: number, f: number, n: number, ax: boolean, seed: number) => {
    const [x, z] = rf(r, f)
    for (let y = 0; y < n; y++) {
      const j = (R() - 0.5) * 0.25
      const [w, d] = ax ? [6.1, 2.44] : [2.44, 6.1]
      container(k, x - w / 2 + j, x + w / 2 + j, z - d / 2, z + d / 2, y * 2.5, y * 2.5 + 2.45, tints[(seed + y * 3) % tints.length], { doors: ax ? 'x' : 'z' })
    }
  }
  for (const d of [-1, 1]) {
    stack(d * 17.5, -8.5, 2, d < 0, 1 + d)
    stack(d * 21.2, -6.5, 2, d < 0, 3)
    stack(d * 20.5, -11.5, 3, d > 0, 5 + d)
    stack(d * 9, -22, 2, d > 0, 2 + d)
    stack(d * 14, -20.5, 2, d > 0, 4)
    stack(d * 25.5, -10, 3, d > 0, 7)
    stack(d * 20, -18.5, 3, d < 0, 8 + d)
  }
  for (const [r, f, h] of MASTS) floodMast(k, ...rf(r, f), h)
  bothSides((m, side) => {
    barbed(k, m(-15.5, 12.2), m(3.5, 12.2), side ? [0.7, 0] : [0, 0.7])
    barbed(k, m(-13.5, -13.5), m(-13.5, 8), side ? [0, -0.7] : [-0.7, 0])
  })
  // Premier plan : conteneur bleu à gauche, caisse à droite
  const [ax, az] = rf(-15.4, 6.6)
  k.at([ax, 0, az], 0, () => container(k, -3, 3, -1.3, 1.3, 0, 2.5, 'blue', { doors: 'x' }))
  const [bx, bz] = rf(15.4, 5)
  crateBox(k, bx, 0, bz, 2.3, 1.5, 2.3, 0.2, '#b58548')
  const [ex, ez] = rf(17.6, 1.5)
  crateBox(k, ex, 0, ez, 1.5, 1.6, 1.5, 0.1, '#7f8a92')
  for (const [r, f, c] of [[-17.2, -1.6, '#b23a2c'], [-14, -2.3, '#356a9c'], [13.2, -2.6, '#b23a2c']] as const) {
    const [x, z] = rf(r, f)
    barrel(k, x, 0, z, c)
  }
  for (const [r, f] of [[-15.9, -1.9], [12.6, 0.2], [17.3, -1.6]] as const) {
    const [x, z] = rf(r, f)
    palletStack(k, x, 0, z, 1.1, 0.9, 1.1, 0.5, '#a5804e')
  }
  // Bord du quai : bittes, défense rayée
  const [qx, qz] = rf(0, -27.5)
  k.at([qx, 0, qz], Math.PI / 4, () => {
    k.slab('hazard', 0, 0, 0, 90, 0.35, 0.5, { uv: 1 })
    for (let i = -6; i <= 6; i++) {
      k.cyl('rust', i * 6, 0.55, 1.2, 0.3, 0.7, { seg: 12, color: '#4a4d52' })
      k.cyl('rust', i * 6, 0.95, 1.2, 0.42, 0.16, { seg: 12, color: '#4a4d52' })
    }
  })
}

/** Pluie fine, en traits. */
function Rain() {
  const ref = useRef<THREE.LineSegments>(null)
  const N = 900
  const geo = useMemo(() => {
    const r = rng(3)
    const pos = new Float32Array(N * 6)
    for (let i = 0; i < N; i++) {
      const x = (r() - 0.5) * 30
      const y = r() * 14
      const z = (r() - 0.5) * 30
      pos.set([x, y, z, x + 0.03, y - 0.35, z], i * 6)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    const l = ref.current
    if (!l) return
    const a = l.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = a.array as Float32Array
    const fall = dt * 13
    for (let i = 0; i < N; i++) {
      const k = i * 6
      arr[k + 1] -= fall
      arr[k + 4] -= fall
      if (arr[k + 4] < 0) {
        arr[k + 1] += 14
        arr[k + 4] += 14
      }
    }
    a.needsUpdate = true
  })
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#9fb4d0" transparent opacity={0.35} />
    </lineSegments>
  )
}

/** Halo des projecteurs dans la pluie. */
function Halos() {
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        k.addColorStop(0, 'rgba(205,225,255,0.85)')
        k.addColorStop(0.25, 'rgba(150,185,235,0.3)')
        k.addColorStop(1, 'rgba(120,160,220,0)')
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [],
  )
  return (
    <>
      {MASTS.map(([r, f, h], i) => {
        const [x, z] = rf(r, f + 0.4)
        return (
          <sprite key={i} position={[x, h + 0.3, z]} scale={[9, 7, 1]}>
            <spriteMaterial map={tex} blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.55} fog={false} />
          </sprite>
        )
      })}
    </>
  )
}

export function CargoEnv({ sim }: { sim: ChaseSim }) {
  const fans = useMemo<Fan[]>(() => {
    // Dockers derrière le grillage et sur les piles du fond
    const out: Fan[] = []
    const R = rng(4)
    for (let i = 0; i < 12; i++)
      for (const s of [0, 1]) {
        const u = -10 + i * 1.5 + R() * 0.5
        const [x, z] = s ? [u, -14.3] : [-14.3, u]
        out.push({ x, y: 0, z, rot: Math.atan2(-x, -z), up: R() < 0.6 })
      }
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
      const [x, z] = rf(d * (16.4 + i * 0.75), -8.4 + d * (i % 2) * 0.4)
      out.push({ x, y: 4.95, z, rot: Math.atan2(-x, -z), up: true })
    }
    return out
  }, [])
  return (
    <>
      <color attach="background" args={['#1c2a3a']} />
      <fog attach="fog" args={['#22303f', 30, 95]} />
      <Sky
        stops={[
          [0, '#0c141f'],
          [0.42, '#1b2938'],
          [0.5, '#2a3b4b'],
          [1, '#22303f'],
        ]}
      />
      <Horizon src={`${import.meta.env.BASE_URL}chase/arenas/cargo-horizon.jpg`} y={2.2} h={12.4} tint="#dfe8f2" />
      <hemisphereLight args={['#a9bdd6', '#3a3a3e', 1.15]} />
      <KeyLight from={[4, 17, -9]} color="#dfeaff" intensity={2.5} />
      <directionalLight position={[-12, 9, 8]} intensity={0.9} color="#bcd2f5" />
      <directionalLight position={[13, 8, 9]} intensity={0.7} color="#e8dcc8" />
      <Floor half={28} paint={paintDock} roughPaint={paintWet} metal={0.12} res={4096} />
      <Static mats={MATS} build={structures} />
      <Static mats={{ ...MATS, slab: { paint: concrete('#a8a8a6'), rough: 0.9 } }} build={dock} shadow={false} />
      {/* Eau du port */}
      <mesh rotation-x={-Math.PI / 2} position={[-36, -1.5, -36]} rotation-z={Math.PI / 4}>
        <planeGeometry args={[170, 48]} />
        <meshStandardMaterial color="#1d3142" roughness={0.16} metalness={0.5} />
      </mesh>
      <Halos />
      <Rain />
      <Rope sim={sim} top={4.25} />
      <Fans list={fans} sim={sim} calm={0.35} dim={0.8} />
    </>
  )
}
