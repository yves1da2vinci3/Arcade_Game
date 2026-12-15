/**
 * Abris de la plage, du toit et du gymnase, montés pièce par pièce dans un `Kit` à partir de leur rectangle de
 * collision (cf. `Cover`, config.ts). Repère local : la longueur suit x. Hauteur dessinée : 1,3 à 1,5 m, car ils
 * arrêtent les balles. Les panneaux du stade néon sont dans Court.tsx.
 */
import * as THREE from 'three'
import type { Cover, CoverKind } from '../../game/dodge/config'
import type { Kit } from '../chase/kit'
import { metal } from '../chase/paint'
import { BASE_MATS, crateBox, frustum } from '../chase/props'
import type { MatDef } from '../chase/Static'

/** Toile plastifiée : presque unie, plis légers. */
export function fabric(g: CanvasRenderingContext2D, s: number) {
  g.fillStyle = '#f2f2f2'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.07)'
    g.lineWidth = 2 + (i % 5) * 2
    g.beginPath()
    g.moveTo((i * 83) % s, (i * 47) % s)
    g.lineTo(((i * 83) % s) + 60 - (i % 7) * 18, ((i * 47) % s) + 40)
    g.stroke()
  }
}
/** Bois verni clair, veines fines (teinté par pièce). */
export function varnish(g: CanvasRenderingContext2D, s: number) {
  g.fillStyle = '#f3ece2'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 110; i++) {
    const y = (i * 61.7) % s
    g.strokeStyle = `rgba(70,36,12,${0.05 + (i % 7) * 0.022})`
    g.lineWidth = 1 + (i % 3)
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(s * 0.3, y + (i % 9) - 4, s * 0.6, y - (i % 11) + 5, s, y)
    g.stroke()
  }
}

export const COVER_MATS: Record<string, MatDef> = {
  wood: BASE_MATS.wood,
  crate: BASE_MATS.crate,
  dark: BASE_MATS.dark,
  steel: BASE_MATS.steel,
  /** Plastique moulé (glacières, transats, planches). */
  plastic: { rough: 0.45 },
  board: { rough: 0.28 },
  varnish: { paint: varnish, rough: 0.5 },
  vinyl: { paint: fabric, size: 256, rough: 0.46 },
  paintedMetal: { paint: metal(0.35), size: 256, rough: 0.55, metal: 0.1 },
  fan: {
    paint: (g, s) => {
      g.fillStyle = '#17191d'
      g.fillRect(0, 0, s, s)
      g.translate(s / 2, s / 2)
      for (let i = 0; i < 5; i++) {
        g.rotate((Math.PI * 2) / 5)
        g.fillStyle = '#3a3f47'
        g.beginPath()
        g.moveTo(0, 0)
        g.quadraticCurveTo(s * 0.12, -s * 0.3, -s * 0.08, -s * 0.43)
        g.quadraticCurveTo(-s * 0.3, -s * 0.3, 0, 0)
        g.fill()
      }
      g.strokeStyle = '#878d95'
      g.lineWidth = s * 0.012
      for (let r = 0.08; r < 0.48; r += 0.065) {
        g.beginPath()
        g.arc(0, 0, r * s, 0, 7)
        g.stroke()
      }
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 4)
        g.beginPath()
        g.moveTo(-s * 0.47, 0)
        g.lineTo(s * 0.47, 0)
        g.stroke()
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
    },
    size: 256,
    rough: 0.6,
  },
}

/** Glacière : cuve, couvercle blanc, poignées. */
export function cooler(k: Kit, x: number, y: number, z: number, color: string, w = 0.82, h = 0.62, d = 0.56, ry = 0) {
  k.at([x, y, z], ry, () => {
    k.slab('plastic', 0, 0, 0, w, h * 0.76, d, { color, bevel: 0.035, ao: 0.3 })
    k.slab('plastic', 0, h * 0.75, 0, w + 0.05, h * 0.2, d + 0.05, { color: '#eceff0', bevel: 0.035 })
    k.slab('plastic', 0, h * 0.93, 0, w * 0.82, h * 0.07, d * 0.78, { color: '#dfe4e6', bevel: 0.02 })
    for (const s of [-1, 1]) k.box('plastic', s * (w / 2 + 0.02), h * 0.56, 0, 0.05, 0.07, d * 0.5, { color: '#e2e6e8', bevel: 0.012 })
    for (const s of [-1, 1]) k.decal('plastic', 0, h * 0.4, s * (d / 2 + 0.004), w * 0.36, h * 0.26, { ry: s > 0 ? 0 : Math.PI, color: '#f2f4f5' })
  })
}

/** Pile de chaises longues en plastique blanc. */
export function loungerStack(k: Kit, x: number, y: number, z: number, n: number, L = 1.6, W = 0.72) {
  const step = 0.125
  for (let i = 0; i < n; i++) {
    const y0 = y + 0.3 + i * step
    const o = { color: i % 2 ? '#e6e8e8' : '#f5f6f5', bevel: 0.012 }
    const dx = Math.sin(i * 4.7) * 0.02
    for (const s of [-1, 1]) {
      k.box('plastic', x + dx, y0, z + s * (W / 2 - 0.03), L, 0.07, 0.06, o)
      for (const e of [-0.36, 0.36]) k.bar('plastic', [x + dx + e * L, y0, z + s * (W / 2 - 0.03)], [x + dx + e * L * 1.12, y0 - 0.27, z + s * (W / 2)], 0.03, { square: true, color: o.color })
    }
    const slats = i === n - 1 ? 13 : 5
    for (let j = 0; j < slats; j++) k.box('plastic', x + dx - L / 2 + (L * (j + 0.5)) / slats, y0 + 0.03, z, (L / slats) * 0.78, 0.022, W - 0.06, o)
  }
  // Dossier relevé de la chaise du dessus
  const top = y + 0.3 + (n - 1) * step
  k.box('plastic', x - L / 2 + 0.16, top + 0.12, z, 0.46, 0.035, W, { rz: -0.5, color: '#fafafa', bevel: 0.012 })
}

/** Planche de surf dressée (bande centrale d'une autre teinte). */
export function surfboard(k: Kit, x: number, y: number, z: number, h: number, color: string, stripe: string, lean = 0.1, ry = 0) {
  k.at([x, y, z], ry, () => {
    k.at([0, h / 2, 0], 0, () => k.sphere('board', 0, 0, 0, 1, { seg: 18, color, rx: lean }), [0.25, h / 2, 0.055])
    k.at([0, h / 2, 0.006], 0, () => k.sphere('board', 0, 0, 0, 1, { seg: 14, color: stripe, rx: lean }), [0.05, h / 2 - 0.02, 0.06])
  })
}

/** Râtelier en bois et ses planches de surf. */
export function surfRack(k: Kit, half: number, colors: [string, string][]) {
  const c = '#8a5f3a'
  for (const s of [-1, 1]) {
    k.slab('wood', s * (half - 0.05), 0, 0, 0.09, 0.95, 0.09, { color: c, bevel: 0.01, ao: 0.3 })
    k.slab('wood', s * (half - 0.05), 0, 0, 0.1, 0.09, 0.78, { color: c, bevel: 0.01 })
    k.bar('wood', [s * (half - 0.05), 0.06, 0.32], [s * (half - 0.05), 0.62, 0.02], 0.03, { square: true, color: c })
  }
  for (const [y, z] of [[0.82, 0.07], [0.82, -0.12], [0.3, 0.1], [0.3, -0.12]]) k.box('wood', 0, y, z, half * 2, 0.08, 0.05, { color: c, bevel: 0.008, uv: 0.8 })
  const n = colors.length
  colors.forEach(([a, b], i) => surfboard(k, (i - (n - 1) / 2) * ((half * 1.7) / n), 0.04, -0.02, 1.95 - (i % 2) * 0.1, a, b, 0.03))
}

/** Climatiseur de toit : caisson, ventilateur dessus et en façade, grille d'ailettes. */
export function acUnit(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, o: { color?: string; front?: boolean } = {}) {
  const color = o.color ?? '#c9c8c0'
  k.at([x, y, z], 0, () => {
    for (const s of [-1, 1]) k.slab('wood', 0, 0, s * (d / 2 - 0.1), w + 0.06, 0.09, 0.1, { color: '#5b5148' })
    k.slab('paintedMetal', 0, 0.09, 0, w, h - 0.09, d, { color, bevel: 0.025, ao: 0.4 })
    k.slab('paintedMetal', 0, h - 0.06, 0, w + 0.03, 0.07, d + 0.03, { color, bevel: 0.015 })
    const r = Math.min(w, d) * 0.4
    k.cyl('paintedMetal', 0, h + 0.025, 0, r + 0.04, 0.05, { seg: 26, color: '#6f757c' })
    k.add('fan', discGeo(r), [0, h + 0.054, 0], { rx: -Math.PI / 2 })
    for (const s of [-1, 1]) {
      if (o.front !== false) {
        const R = Math.min(w, h) * 0.34
        k.cyl('paintedMetal', -w * 0.1, h * 0.52, s * (d / 2 + 0.006), R + 0.03, 0.03, { rx: Math.PI / 2, seg: 26, color: '#6f757c' })
        k.add('fan', discGeo(R), [-w * 0.1, h * 0.52, s * (d / 2 + 0.024)], { ry: s > 0 ? 0 : Math.PI })
      } else for (let i = 0; i < 9; i++) k.box('dark', 0, 0.22 + (i * (h - 0.36)) / 8, s * (d / 2 + 0.004), w * 0.8, 0.035, 0.02, { color: '#3b4047' })
      for (let i = 0; i < 9; i++) k.box('dark', s * (w / 2 + 0.004), 0.22 + (i * (h - 0.36)) / 8, 0, 0.02, 0.035, d * 0.8, { color: '#4a5058' })
    }
  })
}
/** Disque plat dont la texture couvre tout (ventilateur). */
const discGeo = (r: number) => new THREE.CircleGeometry(r, 28)

/** Caisson de ventilation bleu-vert à ailettes. */
export function ventBox(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, color = '#6d8583') {
  k.slab('paintedMetal', x, y, z, w, h, d, { color, bevel: 0.02, ao: 0.4 })
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      k.box('paintedMetal', x, y + 0.16 + (i * (h - 0.3)) / 7, z + s * (d / 2 + 0.012), w * 0.84, 0.05, 0.035, { rx: s * 0.5, color: '#4f6462' })
      k.box('paintedMetal', x + s * (w / 2 + 0.012), y + 0.16 + (i * (h - 0.3)) / 7, z, 0.035, 0.05, d * 0.84, { rz: -s * 0.5, color: '#4f6462' })
    }
}

/** Plinth : caissons de bois empilés en tronc de pyramide, dessus rembourré. */
export function plinth(k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, taper = 0.14, n = 4) {
  const H = h - 0.12
  for (let i = 0; i < n; i++) {
    const t0 = 1 - taper * (i / n)
    const t1 = 1 - taper * ((i + 1) / n)
    frustum(k, 'varnish', x, y + (H * i) / n + 0.008, z, w * t0, d * t0, w * t1, d * t1, H / n - 0.016, { color: i % 2 ? '#b9814c' : '#c8925c', ao: 0.15 })
    for (const s of [-1, 1]) k.box('dark', x, y + (H * (i + 0.62)) / n, z + (s * d * (t0 + t1)) / 4, w * 0.22, 0.05, 0.03, { color: '#2b180c', rx: (-s * taper * d) / (2 * H) })
  }
  const t = 1 - taper
  k.slab('vinyl', x, y + H, z, w * t + 0.05, 0.12, d * t + 0.05, { color: '#b07440', bevel: 0.035 })
}

/** Pile de tapis bleus, dessus légèrement froissé. */
export function matPile(k: Kit, x: number, y: number, z: number, w: number, d: number, n: number, t = 0.22) {
  for (let i = 0; i < n; i++) {
    const j = Math.sin(i * 5.3 + x) * 0.025
    k.slab('vinyl', x + j, y + i * t, z - j, w, t - 0.012, d, { color: i % 2 ? '#2c5698' : '#3263ab', bevel: 0.04, ao: i ? 0 : 0.35 })
    for (const s of [-1, 1]) k.box('vinyl', x + j, y + (i + 0.5) * t, z - j + s * (d / 2 + 0.002), w * 0.94, 0.018, 0.012, { color: '#173a75' })
  }
}

/** Bancs de gymnastique empilés tête-bêche. */
export function benchStack(k: Kit, x: number, y: number, z: number, L: number, n: number) {
  const h = 0.42
  for (let i = 0; i < n; i++) {
    const y0 = y + i * h
    for (const s of i === n - 1 ? [-0.24, 0.02, 0.26] : [-0.22, 0.22]) k.slab('varnish', x, y0 + h - 0.06, z + s, L, 0.055, 0.22, { color: '#b87f48', bevel: 0.012, shift: i * 0.3 + s })
    for (const e of [-1, 1]) {
      k.slab('varnish', x + e * (L / 2 - 0.16), y0, z, 0.07, h - 0.06, 0.6, { color: '#8e5c30', bevel: 0.01, ao: 0.2 })
    }
    k.slab('varnish', x, y0 + 0.1, z, L - 0.3, 0.07, 0.05, { color: '#8e5c30' })
  }
}

/** Malle de transport : panneaux bleu-gris, cornières et coins d'aluminium. */
export function flightCase(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number) {
  k.slab('vinyl', x, y + 0.08, z, w - 0.03, h - 0.08, d - 0.03, { color: '#3d5c86', ao: 0.3 })
  const a = '#aab2bc'
  const t = 0.045
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.slab('steel', x + (sx * (w - t)) / 2, y + 0.08, z + (sz * (d - t)) / 2, t, h - 0.08, t, { color: a })
      k.sphere('steel', x + (sx * w) / 2, y + h - 0.02, z + (sz * d) / 2, 0.045, { seg: 8, color: '#d5dbe2' })
      k.cyl('dark', x + sx * (w / 2 - 0.12), y + 0.045, z + sz * (d / 2 - 0.1), 0.045, 0.06, { rx: Math.PI / 2, seg: 10, color: '#17181b' })
    }
  for (const y1 of [0.08, h * 0.68, h - t])
    for (const s of [-1, 1]) {
      k.slab('steel', x, y + y1, z + (s * (d - t)) / 2, w, t, t + 0.01, { color: a })
      k.slab('steel', x + (s * (w - t)) / 2, y + y1, z, t + 0.01, t, d, { color: a })
    }
  for (const s of [-1, 1]) {
    k.box('dark', x - w * 0.2, y + h * 0.42, z + s * (d / 2), 0.2, 0.11, 0.03, { color: '#1a1c20' })
    k.box('dark', x + w * 0.2, y + h * 0.42, z + s * (d / 2), 0.2, 0.11, 0.03, { color: '#1a1c20' })
    k.box('steel', x, y + h * 0.68, z + s * (d / 2 + 0.01), 0.1, 0.12, 0.03, { color: '#dfe4ea' })
  }
}

const BOARDS: [string, string][][] = [
  [['#f09a35', '#c9402f'], ['#f2f1ea', '#3b8fb0'], ['#48b7ad', '#f4f2ea']],
  [['#58bfc0', '#f4f2ea'], ['#e9cf52', '#f4f2ea'], ['#e8715a', '#f6e3cf']],
]

const DRAW: Record<Exclude<CoverKind, 'panel'>, (k: Kit, hw: number, hd: number, i: number) => void> = {
  coolers: (k, w, _d, i) => {
    const s = i % 2 ? -1 : 1
    crateBox(k, s * (w - 0.44), 0, 0, 0.86, 0.9, 0.86, 0.05, '#a3713f')
    cooler(k, s * -0.72, 0, 0.1, '#2a5fae', 0.84, 0.68, 0.66)
    cooler(k, s * 0.0 + s * -0.02, 0, -0.1, '#bb3036', 0.62, 0.66, 0.66, 0.05)
    cooler(k, s * -0.46, 0.68, 0, '#2a5fae', 0.9, 0.7, 0.64, -0.06)
  },
  loungers: (k, w, _d, i) => {
    const s = i % 2 ? -1 : 1
    loungerStack(k, s * -0.42, 0, 0, 9, 1.62, 0.84)
    crateBox(k, s * (w - 0.42), 0, 0, 0.82, 1.12, 0.86, -0.04, '#a3713f')
  },
  surf: (k, w, _d, i) => surfRack(k, w, BOARDS[i % 2]),
  acCrate: (k, w, _d, i) => {
    const s = i % 2 ? -1 : 1
    acUnit(k, s * (-w + 0.58), 0, 0, 1.12, 1.28, 0.98)
    crateBox(k, s * (w - 0.46), 0, 0, 0.9, 1.22, 0.94, 0.03, '#c08a4c')
  },
  acVent: (k, w, _d, i) => {
    const s = i % 2 ? -1 : 1
    ventBox(k, s * (-w + 0.36), 0, 0, 0.7, 1.12, 0.92)
    acUnit(k, s * 0.08, 0, 0, 0.98, 1.4, 0.98)
    crateBox(k, s * (w - 0.35), 0, 0, 0.68, 0.96, 0.78, 0.05, '#b98446')
  },
  matsVault: (k, w, d, i) => {
    const s = i % 2 ? -1 : 1
    matPile(k, s * (-w + 0.78), 0, 0, 1.54, d * 2, 5, 0.235)
    k.at([s * (w - 0.5), 0, 0], Math.PI / 2, () => plinth(k, 0, 0, 0, d * 2, 0.94, 1.45, 0.08))
  },
  benchCase: (k, w, d, i) => {
    const s = i % 2 ? -1 : 1
    benchStack(k, s * (-w + 0.75), 0, 0, 1.5, 3)
    flightCase(k, s * (w - 0.47), 0, 0, 0.92, 1.36, d * 2)
  },
  plinth: (k, w, d) => plinth(k, 0, 0, 0, w * 2, d * 2, 1.42, 0.22),
}

/** Dessine les abris d'un layout (hors panneaux néon). */
export function drawCovers(k: Kit, list: Cover[]) {
  list.forEach((c, i) => {
    if (c.kind === 'panel') return
    const draw = DRAW[c.kind]
    const turn = c.hd > c.hw && c.kind !== 'plinth'
    k.at([c.x, 0, c.z], turn ? Math.PI / 2 : 0, () => draw(k, turn ? c.hd : c.hw, turn ? c.hw : c.hd, i))
  })
}
