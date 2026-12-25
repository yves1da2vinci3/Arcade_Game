/**
 * Abris de la plage, du toit et du gymnase, montés pièce par pièce dans un `Kit` à partir de leur rectangle de
 * collision (cf. `Cover`, config.ts). Repère local : la longueur suit x. Hauteur dessinée : 1,3 à 1,5 m, car ils
 * arrêtent les balles. Les panneaux du stade néon sont dans Court.tsx.
 */
import * as THREE from 'three'
import type { Cover, CoverKind } from '../../game/dodge/config'
import type { Kit } from '../chase/kit'
import { metal } from '../chase/paint'
import { BASE_MATS, crateBox, frustum, palletStack, tire } from '../chase/props'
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
  rubber: BASE_MATS.rubber,
  /** Plastique moulé (glacières, transats, planches). */
  plastic: { rough: 0.45 },
  board: { rough: 0.28 },
  varnish: { paint: varnish, rough: 0.5 },
  sand: { rough: 1 },
  cable: { rough: 0.6 },
  /** Coque de barque : l'intérieur se voit. */
  hull: { rough: 0.55, double: true },
  /** Vitrage de verrière : sombre et brillant (opaque, pas de tri de transparence). */
  glass: { rough: 0.08, metal: 0.55 },
  foam: { rough: 0.85 },
  cloth: { rough: 0.95, double: true },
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

/** Touret de câble debout (axe le long de z) ; `r` : rayon des joues (1,02 m pour le décor du toit). */
export function cableReel(k: Kit, x: number, z: number, ry: number, r = 1.02) {
  const s = r / 1.02
  k.at(
    [x, 1.05 * s, z],
    ry,
    () => {
      for (const e of [-1, 1]) {
        k.cyl('wood', 0, 0, e * 0.5, 1.02, 0.09, { rx: Math.PI / 2, seg: 26, color: '#a77c4e', uv: 1 })
        k.torus('wood', 0, 0, e * 0.5, 1, 0.05, { seg: 26, color: '#8a633c' })
        k.cyl('dark', 0, 0, e * 0.56, 0.2, 0.03, { rx: Math.PI / 2, seg: 14, color: '#2a2224' })
      }
      for (let i = 0; i < 9; i++) k.torus('cable', 0, 0, -0.4 + i * 0.1, 0.7, 0.062, { seg: 24, color: i % 2 ? '#2d2b30' : '#232227' })
      for (const e of [-1, 1]) k.slab('wood', e * 0.62, -1.05, 0, 0.3, 0.16, 1.2, { color: '#7d5936' })
    },
    [s, s, s],
  )
}

/** Barque à l'endroit sur deux cales : coque en demi-ellipsoïde, plat-bord, bancs et avirons. */
function boat(k: Kit, w: number, d: number) {
  const L = w - 0.05
  const B = d - 0.08
  const top = 1.26
  const half = (r: number) => new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
  k.at([0, top, 0], 0, () => k.add('hull', half(1), [0, 0, 0], { color: '#f4f1ea' }), [L, 0.98, B])
  k.at([0, top - 0.02, 0], 0, () => k.add('hull', half(1), [0, 0, 0], { color: '#2f6fa8' }), [L * 1.004, 0.42, B * 1.004])
  k.at([0, top, 0], 0, () => k.torus('wood', 0, 0, 0, 1, 0.035, { rx: Math.PI / 2, seg: 40, color: '#8a5a32' }), [L, 1, B])
  k.at([0, top - 0.62, 0], 0, () => k.cyl('wood', 0, 0, 0, 1, 0.03, { seg: 28, color: '#9b6b40' }), [L * 0.72, 1, B * 0.62])
  for (const x of [-0.45, 0.4]) k.box('wood', x * L, top - 0.18, 0, 0.22, 0.05, B * 1.6 * Math.sqrt(1 - x * x), { color: '#a87448', bevel: 0.01 })
  for (const e of [-1, 1]) {
    k.slab('wood', e * L * 0.5, 0, 0, 0.26, 0.32, B * 1.5, { color: '#7d5936', ao: 0.3 })
    k.bar('wood', [-L * 0.55, top + 0.05, e * B * 0.55], [L * 0.75, top - 0.05, e * B * 0.2], 0.03, { color: '#c49a68' })
    k.box('wood', L * 0.72, top - 0.06, e * B * 0.22, 0.32, 0.02, 0.12, { color: '#c49a68' })
  }
  k.torus('plastic', -L * 0.25, top - 0.25, 0, 0.2, 0.06, { rx: Math.PI / 2 - 0.2, seg: 18, color: '#f07a2c' })
}

/** Poste de secours : coffre rouge à croix blanche, bouée, planche de sauvetage, mât et drapeau. */
function lifeguard(k: Kit, w: number, d: number) {
  k.slab('wood', 0, 0, 0, w * 2, 0.12, d * 2, { color: '#9a7048', ao: 0.3 })
  k.slab('paintedMetal', 0, 0.12, 0, w * 2 - 0.16, 1.05, d * 2 - 0.2, { color: '#c8302c', bevel: 0.03, ao: 0.3 })
  k.slab('paintedMetal', 0, 1.15, 0, w * 2 - 0.08, 0.07, d * 2 - 0.12, { color: '#e9e4da', bevel: 0.02 })
  for (const s of [-1, 1]) {
    k.box('plastic', 0, 0.68, s * (d - 0.09), 0.44, 0.13, 0.02, { color: '#f6f4ef' })
    k.box('plastic', 0, 0.68, s * (d - 0.09), 0.13, 0.44, 0.02, { color: '#f6f4ef' })
  }
  k.torus('plastic', w - 0.07, 0.68, 0, 0.22, 0.065, { ry: Math.PI / 2, seg: 20, color: '#f4f2ea' })
  for (let i = 0; i < 4; i++) k.torus('plastic', w - 0.07, 0.68, 0, 0.22, 0.068, { ry: Math.PI / 2, rx: (i * Math.PI) / 2, seg: 4, color: '#d9342d' })
  k.at([-0.1, 1.22, 0], 0, () => k.sphere('plastic', 0, 0, 0, 1, { seg: 16, color: '#ef6a22' }), [0.5, 0.08, 0.13])
  k.cyl('steel', -w + 0.12, 1.4, -d + 0.14, 0.025, 2.5, { seg: 8, color: '#d9dde2' })
  k.box('cloth', -w + 0.42, 2.38, -d + 0.14, 0.56, 0.36, 0.015, { color: '#d9342d' })
  k.box('cloth', -w + 0.42, 2.26, -d + 0.15, 0.56, 0.12, 0.016, { color: '#f2c230' })
}

/** Château de sable géant : deux étages tronqués, quatre tours crénelées, donjon, seau et pelle. */
function sandcastle(k: Kit, w: number) {
  const c = '#d8b886'
  frustum(k, 'sand', 0, 0, 0, w * 2, w * 2, w * 1.65, w * 1.65, 0.55, { color: c, ao: 0.25 })
  frustum(k, 'sand', 0, 0.55, 0, w * 1.4, w * 1.4, w * 1.2, w * 1.2, 0.4, { color: '#dcbd8c' })
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = sx * w * 0.72
    const z = sz * w * 0.72
    k.cyl('sand', x, 0.5, z, 0.2, 1, { r2: 0.16, seg: 14, color: '#d4b27e' })
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      k.box('sand', x + Math.cos(a) * 0.13, 1.04, z + Math.sin(a) * 0.13, 0.08, 0.1, 0.08, { ry: -a, color: '#d4b27e' })
    }
  }
  k.cyl('sand', 0, 1.06, 0, 0.3, 0.32, { r2: 0.24, seg: 16, color: '#dabb8a' })
  k.cyl('sand', 0, 1.3, 0, 0.17, 0.18, { r2: 0.12, seg: 14, color: '#d4b27e' })
  k.cyl('wood', 0, 1.5, 0, 0.012, 0.3, { seg: 6, color: '#7a5a3a' })
  k.box('cloth', 0.09, 1.6, 0, 0.16, 0.1, 0.01, { color: '#e2483e' })
  for (let i = 0; i < 7; i++) k.box('sand', -w * 0.55 + i * w * 0.18, 0.3, w + 0.004 - 0.17, 0.07, 0.1, 0.02, { color: '#bf9d6c' })
  k.cyl('plastic', w * 0.82, 0.13, -w * 0.15, 0.12, 0.26, { r2: 0.15, seg: 14, color: '#e9473a' })
  k.bar('plastic', [w * 0.6, 0.02, w * 0.4], [w * 0.9, 0.3, w * 0.55], 0.018, { color: '#2a8ad1' })
}

/** Pile de caisses : une grosse, une plus petite tournée dessus, une caissette au pied. */
function crates(k: Kit, w: number, _d: number, i: number) {
  const s = i % 2 ? -1 : 1
  crateBox(k, 0, 0, 0, w * 2 - 0.12, 0.72, w * 2 - 0.12, 0.04 * s, '#b07c45')
  crateBox(k, 0.08 * s, 0.72, -0.05, w * 2 - 0.42, 0.6, w * 2 - 0.4, -0.3 * s, '#c2915a')
  crateBox(k, -w * 0.62 * s, 0, w * 0.75, 0.38, 0.32, 0.34, 0.5, '#9c6d3c')
}

/** Tuyaux empilés sur trois lits de madriers, bouchons de couleur, sangle. */
function pipes(k: Kit, w: number, d: number) {
  const r = 0.2
  let y = 0
  for (let row = 0; row < 3; row++) {
    for (const x of [-w * 0.7, w * 0.7]) k.slab('wood', x, y, 0, 0.14, 0.09, d * 2, { color: '#8b6a44', ao: row ? 0 : 0.3 })
    y += 0.09
    for (const z of [-(d - r - 0.02), d - r - 0.02]) {
      const jx = Math.sin(row * 3.1 + z * 5) * 0.08
      k.cyl('steel', jx, y + r, z, r, w * 2 - 0.1, { rz: Math.PI / 2, seg: 18, color: row === 1 ? '#7d858c' : '#8e969c' })
      for (const e of [-1, 1]) {
        k.cyl('dark', jx + e * (w - 0.04), y + r, z, r * 0.78, 0.02, { rz: Math.PI / 2, seg: 16, color: '#1c1d20' })
        k.torus('plastic', jx + e * (w - 0.055), y + r, z, r * 0.88, 0.03, { ry: Math.PI / 2, seg: 16, color: row === 2 ? '#e0662a' : '#2b6fb3' })
      }
    }
    y += 2 * r
  }
  for (const x of [-w * 0.35, w * 0.35])
    for (const e of [-1, 1]) k.box('plastic', x, y / 2, e * (d + 0.005), 0.05, y, 0.012, { color: '#e8b21c' })
}

/** Verrière de toit : muret de béton, prisme vitré à arêtes de métal. */
function skylight(k: Kit, w: number, d: number) {
  k.slab('paintedMetal', 0, 0, 0, w * 2, 0.52, d * 2, { color: '#a7a39b', bevel: 0.03, ao: 0.35 })
  k.slab('paintedMetal', 0, 0.5, 0, w * 2 + 0.04, 0.06, d * 2 + 0.04, { color: '#8f8b84', bevel: 0.015 })
  const h = 0.86
  const e = d - 0.06
  k.profile('glass', [[-e, 0], [e, 0], [0, h]], w * 2 - 0.12, [0, 0.56, 0], 0, { color: '#4b6c84', uv: undefined })
  const ang = Math.atan2(h, e)
  const len = Math.hypot(h, e)
  for (let i = 0; i <= 5; i++) {
    const x = -w + 0.06 + (i * (w * 2 - 0.12)) / 5
    for (const s of [-1, 1]) k.box('steel', x, 0.56 + h / 2, (s * e) / 2, 0.04, len, 0.04, { rx: s * (Math.PI / 2 - ang), color: '#cfd3d6' })
  }
  k.box('steel', 0, 0.56 + h, 0, w * 2 - 0.08, 0.05, 0.06, { color: '#cfd3d6' })
  for (const s of [-1, 1]) k.box('steel', 0, 0.58, s * e, w * 2 - 0.1, 0.04, 0.04, { color: '#cfd3d6' })
}

/** Barils sur palette (deux debout, un pneu posé sur l'un). */
function barrels(k: Kit, w: number, d: number, i: number) {
  const s = i % 2 ? -1 : 1
  palletStack(k, 0, 0, 0, w * 2, 0.14, d * 2, 0, '#a98552')
  const c = ['#2f6aa6', '#c4432f', '#3f8a52']
  for (const [j, x] of [-1, 1].entries()) {
    k.cyl('steel', x * (w - 0.36), 0.14 + 0.55, 0, 0.34, 1.1, { seg: 22, color: c[(i + j) % 3], ao: 0.3 })
    for (const t of [0.02, 0.34, 0.66, 0.98]) k.torus('steel', x * (w - 0.36), 0.14 + 1.1 * t, 0, 0.34, 0.02, { rx: Math.PI / 2, seg: 22, color: c[(i + j) % 3] })
    k.cyl('steel', x * (w - 0.36), 1.25, 0, 0.32, 0.02, { seg: 22, color: '#5b6168' })
  }
  tire(k, s * (w - 0.36), 1.24, 0, 0.32)
}

/** Cheval d'arçons : corps de cuir, deux arçons, pieds réglables écartés. */
function pommel(k: Kit, w: number, d: number) {
  const y = 1.02
  const L = w * 2 - 0.36
  k.cyl('vinyl', 0, y, 0, 0.17, L, { rz: Math.PI / 2, seg: 20, color: '#7b4a2b' })
  for (const e of [-1, 1]) k.sphere('vinyl', e * (L / 2), y, 0, 0.17, { seg: 18, color: '#7b4a2b' })
  k.box('vinyl', 0, y + 0.02, 0, L * 0.98, 0.012, 0.35, { color: '#6a3e22' })
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.09, 0.09]) k.bar('plastic', [x + (x > 0 ? 0.05 : -0.05), y + 0.15, z], [x, y + 0.28, z], 0.022, { color: '#efe3c8' })
    k.bar('plastic', [x - 0.0, y + 0.28, -0.09], [x, y + 0.28, 0.09], 0.024, { color: '#efe3c8' })
  }
  for (const e of [-1, 1]) {
    const x = e * L * 0.32
    k.cyl('steel', x, y / 2, 0, 0.05, y - 0.1, { seg: 12, color: '#c9ced3' })
    k.cyl('steel', x, 0.26, 0, 0.065, 0.36, { seg: 12, color: '#3a3d42' })
    for (const s of [-1, 1]) k.bar('steel', [x, 0.08, 0], [x + e * 0.12, 0.03, s * (d - 0.04)], 0.035, { color: '#3a3d42' })
    for (const s of [-1, 1]) k.cyl('rubber', x + e * 0.12, 0.02, s * (d - 0.04), 0.05, 0.04, { seg: 10, color: '#1b1b1e' })
  }
}

/** Chariot à ballons : cage de métal sur roulettes, pleine de ballons de couleur. */
function ballCart(k: Kit, w: number, d: number, i: number) {
  const W = w * 2 - 0.08
  const D = d * 2 - 0.08
  const H = 1.0
  const c = '#c9ced3'
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.bar('steel', [(sx * W) / 2, 0.12, (sz * D) / 2], [(sx * W) / 2, H, (sz * D) / 2], 0.018, { color: c })
      k.cyl('rubber', (sx * W) / 2, 0.06, (sz * D) / 2, 0.06, 0.04, { rx: Math.PI / 2, seg: 12, color: '#1b1b1e' })
    }
  for (const y of [0.14, 0.57, H])
    for (const s of [-1, 1]) {
      k.bar('steel', [-W / 2, y, (s * D) / 2], [W / 2, y, (s * D) / 2], 0.014, { color: c })
      k.bar('steel', [(s * W) / 2, y, -D / 2], [(s * W) / 2, y, D / 2], 0.014, { color: c })
    }
  for (let j = 1; j < 6; j++)
    for (const s of [-1, 1]) k.bar('steel', [-W / 2 + (j * W) / 6, 0.14, (s * D) / 2], [-W / 2 + (j * W) / 6, H, (s * D) / 2], 0.008, { color: c })
  k.bar('steel', [-W / 2 - 0.02, H, -D / 2], [-W / 2 - 0.18, H + 0.12, -D / 2], 0.016, { color: c })
  k.bar('steel', [-W / 2 - 0.02, H, D / 2], [-W / 2 - 0.18, H + 0.12, D / 2], 0.016, { color: c })
  k.bar('steel', [-W / 2 - 0.18, H + 0.12, -D / 2], [-W / 2 - 0.18, H + 0.12, D / 2], 0.02, { color: '#2a2c30' })
  const col = ['#e44b3a', '#f0a32a', '#3b8fd6', '#47b36a', '#f4efe6', '#9a5bd6']
  const r = 0.11
  let n = i * 3
  for (let y = 0.14 + r; y < H + 0.26; y += r * 1.7)
    for (let x = -W / 2 + r + 0.02; x < W / 2 - r; x += r * 2.05)
      for (let z = -D / 2 + r + 0.02; z < D / 2 - r; z += r * 2.05) {
        const top = y > H - 0.05
        if (top && Math.abs(x) + Math.abs(z) > (H + 0.32 - y) * 1.6) continue
        if (!top && y < H - 0.3 && Math.abs(x) < W / 2 - r * 1.2 && Math.abs(z) < D / 2 - r * 1.2) continue
        n++
        k.sphere('plastic', x + Math.sin(n * 2.7) * 0.02, y, z + Math.cos(n * 1.9) * 0.02, r, { seg: 10, color: col[n % col.length] })
      }
}

/** Blocs de mousse colorés : deux pavés, un cube, un rouleau, un prisme. */
function foam(k: Kit, w: number, _d: number, i: number) {
  const s = i % 2 ? -1 : 1
  const o = (color: string) => ({ color, bevel: 0.05, ao: 0.2 })
  k.slab('foam', 0, 0, -w / 2 + 0.02, w * 2 - 0.04, 0.48, w - 0.06, o('#2f7fd0'))
  k.slab('foam', 0, 0, w / 2 - 0.02, w * 2 - 0.04, 0.48, w - 0.06, o('#3fb36a'))
  k.slab('foam', s * -w * 0.42, 0.48, 0.05, 0.6, 0.6, 0.62, o('#e5443a'))
  k.cyl('foam', s * w * 0.45, 0.48 + 0.25, -0.12, 0.25, 0.58, { rx: Math.PI / 2, seg: 20, color: '#f2c12e' })
  k.profile('foam', [[-0.3, 0], [0.3, 0], [0, 0.32]], 0.56, [s * -w * 0.42, 1.08, 0.05], Math.PI / 2, { color: '#f07b2c', uv: undefined })
  k.slab('foam', s * w * 0.45, 0.98, 0.2, 0.42, 0.3, 0.42, o('#9a5bd6'))
}

/** Tapis roulés debout, serrés par deux sangles. */
function rolledMats(k: Kit, w: number, d: number, i: number) {
  const n = 5
  const r = 0.23
  const col = ['#2c5698', '#3b8f5a', '#3263ab', '#c4433a', '#2c5698']
  for (let j = 0; j < n; j++) {
    const x = -w + r + 0.02 + (j * (w * 2 - 2 * r - 0.04)) / (n - 1)
    const z = (j % 2 ? 1 : -1) * (d - r - 0.03) * 0.55
    const h = 1.28 + ((j + i) % 3) * 0.07
    const c = col[(j + i) % n]
    k.cyl('vinyl', x, h / 2, z, r, h, { seg: 22, color: c, ao: 0.25 })
    for (let q = 0; q < 4; q++) k.torus('vinyl', x, h + 0.002, z, r * (0.25 + q * 0.2), 0.012, { rx: Math.PI / 2, seg: 18, color: '#16305e' })
    for (const y of [0.3, h - 0.3]) k.torus('plastic', x, y, z, r + 0.008, 0.018, { rx: Math.PI / 2, seg: 22, color: '#1d1f24' })
  }
}

const BOARDS: [string, string][][] = [
  [['#f09a35', '#c9402f'], ['#f2f1ea', '#3b8fb0'], ['#48b7ad', '#f4f2ea']],
  [['#58bfc0', '#f4f2ea'], ['#e9cf52', '#f4f2ea'], ['#e8715a', '#f6e3cf']],
]

const DRAW: Record<Exclude<CoverKind, 'panel' | 'column' | 'cube'>, (k: Kit, hw: number, hd: number, i: number) => void> = {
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
  boat: (k, w, d) => boat(k, w, d),
  lifeguard: (k, w, d) => lifeguard(k, w, d),
  sandcastle: (k, w) => sandcastle(k, w),
  crates,
  pipes: (k, w, d) => pipes(k, w, d),
  reel: (k) => cableReel(k, 0, 0, 0, 0.68),
  skylight: (k, w, d) => skylight(k, w, d),
  pallets: (k, w, _d, i) => {
    palletStack(k, 0, 0, 0, w * 2 - 0.06, 0.9, w * 2 - 0.06, 0.05 * (i % 2 ? -1 : 1))
    palletStack(k, 0.05, 0.9, -0.03, w * 2 - 0.16, 0.45, w * 2 - 0.2, -0.12 * (i % 2 ? -1 : 1), '#a37e4e')
  },
  barrels,
  pommel: (k, w, d) => pommel(k, w, d),
  ballCart,
  foam,
  rolledMats,
}

/** Dessine les abris d'un layout (hors panneaux néon). */
export function drawCovers(k: Kit, list: Cover[]) {
  list.forEach((c, i) => {
    if (c.kind === 'panel' || c.kind === 'column' || c.kind === 'cube') return
    const draw = DRAW[c.kind]
    const turn = c.hd > c.hw && c.kind !== 'plinth'
    k.at([c.x, 0, c.z], turn ? Math.PI / 2 : 0, () => draw(k, turn ? c.hd : c.hw, turn ? c.hw : c.hd, i))
  })
}
