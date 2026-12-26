/**
 * Éléments des arènes de Chat & Souris, montés pièce par pièce dans un `Kit` : obstacles du terrain (d'après leurs
 * boîtes de collision, arena.ts), rampes, escaliers, échelles, échafaudages, conteneurs, spectateurs.
 * Matières attendues (définies par chaque arène, cf. `BASE_MATS`) : wood, ply, plyHz, crate, steel, rubber,
 * hazard, pad, dark.
 */
import * as THREE from 'three'
import { alongX, topAt, type Obstacle, type Surface } from '../../game/chase/arena'
import type { Kit, PartOpts } from './kit'
import { boards, crate, hazard, metal, plywood } from './paint'
import type { MatDef } from './Static'

export const BASE_MATS: Record<string, MatDef> = {
  wood: { paint: boards(5), bump: 1.2, rough: 0.82 },
  ply: { paint: plywood('#b98a52'), bump: 0.6, rough: 0.7 },
  plyHz: { paint: plywood('#b98a52', { hazard: 'both' }), bump: 0.6, rough: 0.7 },
  crate: { paint: crate, bump: 1.6, rough: 0.85 },
  steel: { paint: metal(0.25), size: 256, rough: 0.5, metal: 0.12 },
  rubber: { rough: 0.95 },
  hazard: { paint: hazard, size: 256, rough: 0.65 },
  pad: { paint: metal(0), size: 256, rough: 0.62 },
  dark: { rough: 0.9 },
}

const YEL = '#e8b21c'

/** Tronc de pyramide posé en y : largeurs du bas et du haut. */
export function frustum(k: Kit, mat: string, x: number, y: number, z: number, w0: number, d0: number, w1: number, d1: number, h: number, o: PartOpts = {}) {
  const g = new THREE.BoxGeometry(1, h, 1).toNonIndexed()
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0
    p.setX(i, p.getX(i) * (top ? w1 : w0))
    p.setZ(i, p.getZ(i) * (top ? d1 : d0))
  }
  g.computeVertexNormals()
  k.add(mat, g, [x, y + h / 2, z], { uv: 1, ...o })
}

export function crateBox(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, color = '#c99a5e') {
  k.at([x, y, z], ry, () => {
    k.slab('crate', 0, 0, 0, w - 0.05, h - 0.03, d - 0.05, { uv: 'fit', color, ao: 0.35 })
    // Cadre en relief
    const t = 0.07
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) k.slab('wood', (sx * (w - t)) / 2, 0, (sz * (d - t)) / 2, t, h, t, { color, bevel: 0.008, ao: 0.35, uv: 0.6 })
    for (const y1 of [0, h - t]) {
      for (const s of [-1, 1]) {
        k.slab('wood', 0, y1, (s * (d - 0.03)) / 2, w, t, 0.035, { color, bevel: 0.006, uv: 0.6 })
        k.slab('wood', (s * (w - 0.03)) / 2, y1, 0, 0.035, t, d, { color, bevel: 0.006, uv: 0.6 })
      }
    }
  })
}

export function palletStack(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, color = '#b08a58') {
  const n = Math.max(1, Math.round(h / 0.15))
  const step = h / n
  k.at([x, y, z], ry, () => {
    for (let i = 0; i < n; i++) {
      const jx = Math.sin(i * 7.3 + x) * 0.03
      const jz = Math.cos(i * 5.1 + z) * 0.03
      for (const s of [-1, 0, 1]) k.slab('wood', jx, i * step + 0.02, jz + s * (d / 2 - 0.05), w, step - 0.045, 0.08, { color, uv: 0.8, shift: i * 0.3 + s, ao: 0.3 })
      for (let b = 0; b < 6; b++) k.slab('wood', jx + -w / 2 + (w * (b + 0.5)) / 6, i * step + step - 0.026, jz, (w / 6) * 0.74, 0.026, d, { color, uv: 0.8, shift: b * 0.37 + i, bevel: 0.005 })
      for (let b = 0; b < 3; b++) k.slab('wood', jx + (b - 1) * (w / 2 - 0.07), i * step, jz, 0.11, 0.02, d, { color, uv: 0.8 })
    }
  })
}

export function tire(k: Kit, x: number, y: number, z: number, r: number, flat = true, ry = 0, lean = 0.2) {
  const w = r * 0.36
  k.at([x, y + (flat ? w : r), z], ry, () => {
    const o: PartOpts = flat ? { rx: Math.PI / 2 } : { rx: -lean }
    k.torus('rubber', 0, 0, 0, r - w, w, { ...o, seg: 26, color: '#202023' })
    k.torus('rubber', 0, 0, 0, r - w * 0.35, w * 0.55, { ...o, seg: 26, color: '#2c2c30' })
    // Sculptures de la bande de roulement
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2
      const cx = Math.cos(a) * (r * 0.97)
      const cy = Math.sin(a) * (r * 0.97)
      if (flat) k.box('rubber', cx, 0, cy, 0.035, w * 1.1, 0.035, { ry: -a, color: '#161618' })
      else k.box('rubber', cx, cy * Math.cos(lean), cy * -Math.sin(lean), 0.035, 0.035, w * 1.1, { rz: a, color: '#161618' })
    }
  })
}

export function barrel(k: Kit, x: number, y: number, z: number, color: string, r = 0.3, h = 0.88) {
  k.cyl('steel', x, y + h / 2, z, r, h, { seg: 20, color, ao: 0.4 })
  for (const t of [0.02, 0.34, 0.66, 0.98]) k.torus('steel', x, y + h * t, z, r, 0.018, { rx: Math.PI / 2, seg: 20, color })
}

/** Arceau en tube cintré (barre à glisser dessous), platines au sol. */
export function hoop(k: Kit, x: number, y: number, z: number, half: number, axisX: boolean, h: number, color: string, r = 0.04) {
  k.at([x, y, z], axisX ? 0 : Math.PI / 2, () => {
    const e = half + 0.09
    k.pipe('steel', [[-e, 0, 0], [-e, h, 0], [e, h, 0], [e, 0, 0]], r, { color, bend: 0.16, seg: 10 })
    for (const s of [-1, 1]) {
      k.slab('steel', s * e, 0, 0, 0.2, 0.025, 0.2, { color, bevel: 0.006 })
      for (const a of [-0.07, 0.07]) for (const b of [-0.07, 0.07]) k.cyl('steel', s * e + a, 0.035, b, 0.012, 0.025, { seg: 6, color: '#55595f' })
    }
  })
}

/** Barrière à rayures sur deux pieds en A. */
export function barrier(k: Kit, x: number, y: number, z: number, half: number, axisX: boolean, h: number) {
  k.at([x, y, z], axisX ? 0 : Math.PI / 2, () => {
    const e = half + 0.09
    k.box('hazard', 0, h, 0, e * 2 + 0.16, 0.2, 0.07, { uv: 0.4, bevel: 0.01 })
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) k.bar('steel', [s * e, 0.02, d * 0.2], [s * e, h + 0.06, d * 0.02], 0.028, { square: true, color: '#33363c' })
      k.slab('steel', s * e, 0, 0, 0.1, 0.05, 0.56, { color: '#26282d', bevel: 0.01 })
      k.box('steel', s * e, h * 0.45, 0, 0.04, 0.05, 0.22, { color: '#33363c' })
    }
  })
}

/** Cube aux 12 arêtes habillées (rayures ou cornières). */
function trimmedBox(k: Kit, o: Obstacle, body: string, bodyColor: string, trim: string, trimColor: string, t = 0.07) {
  const w = o.hw * 2
  const d = o.hd * 2
  k.at([o.x, o.y, o.z], 0, () => {
    k.slab(body, 0, 0.01, 0, w - 0.02, o.h - 0.02, d - 0.02, { color: bodyColor, ao: 0.3, uv: 0.9 })
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.slab(trim, (sx * (w - t)) / 2, 0, (sz * (d - t)) / 2, t + 0.012, o.h, t + 0.012, { uv: 0.3, color: trimColor, bevel: 0.006 })
    for (const y of [0, o.h - t]) {
      for (const s of [-1, 1]) {
        k.slab(trim, 0, y, (s * (d - t)) / 2, w, t + 0.006, t + 0.012, { uv: 0.3, color: trimColor, bevel: 0.006 })
        k.slab(trim, (s * (w - t)) / 2, y, 0, t + 0.012, t + 0.006, d, { uv: 0.3, color: trimColor, bevel: 0.006 })
      }
    }
    for (const s of [-1, 1]) {
      k.box('dark', 0, o.h * 0.72, (s * d) / 2, 0.26, 0.07, 0.03, { color: '#0b0b0d' })
      k.box('dark', (s * w) / 2, o.h * 0.72, 0, 0.03, 0.07, 0.26, { color: '#0b0b0d' })
    }
  })
}

export interface ObstacleColors {
  crate?: string
  pallet?: string
  plinth?: string
  rail?: string
  steel?: string
  wood?: string
  /** Hauteur dessinée des murs de course en contreplaqué. */
  wallH?: number
}

/** Dessine tous les obstacles du terrain (le portique est propre à chaque arène). */
export function drawObstacles(k: Kit, list: Obstacle[], c: ObstacleColors = {}) {
  for (const o of list) {
    const w = o.hw * 2
    const d = o.hd * 2
    const ax = alongX(o)
    if (o.kind === 'lowBar') {
      if (o.skin === 'barrier') barrier(k, o.x, o.y, o.z, ax ? o.hw : o.hd, ax, o.h)
      else hoop(k, o.x, o.y, o.z, ax ? o.hw : o.hd, ax, o.h, c.rail ?? '#b4b9c0')
      continue
    }
    if (o.kind === 'post') continue
    if (o.kind === 'wallRun') {
      wallPanel(k, c.wallH ? { ...o, h: c.wallH } : o)
      continue
    }
    switch (o.skin) {
      case 'crate':
        crateBox(k, o.x, o.y, o.z, w, o.h, d, 0, c.crate)
        break
      case 'pallets':
        palletStack(k, o.x, o.y, o.z, w, o.h, d, 0, c.pallet)
        break
      case 'plinth': {
        // Plinthe de parkour : flancs inclinés, poignées, dessus rembourré
        const col = c.plinth ?? '#45434a'
        frustum(k, 'pad', o.x, o.y, o.z, w, d, w * 0.8, d * 0.62, o.h - 0.1, { color: col, ao: 0.4 })
        k.slab('pad', o.x, o.y + o.h - 0.11, o.z, w * 0.84, 0.11, d * 0.68, { color: '#5b555a', bevel: 0.03 })
        for (const s of [-1, 1]) {
          const tilt = Math.atan2(d * 0.19, o.h)
          k.box('dark', o.x, o.y + o.h * 0.62, o.z + s * (d / 2 - d * 0.19 * 0.62 + 0.004), 0.28, 0.075, 0.02, { color: '#09090b', rx: s * -tilt })
          k.box('steel', o.x + s * (w / 2 - 0.05), o.y + 0.08, o.z, 0.06, 0.12, d * 0.92, { color: '#8a4a22' })
        }
        break
      }
      case 'woodPlinth': {
        // Plinthe de gymnase : caissons de bois empilés, dessus de cuir
        const n = 5
        const hh = (o.h - 0.14) / n
        for (let i = 0; i < n; i++) {
          const f0 = 1 - i * 0.07
          const f1 = 1 - (i + 1) * 0.07 + 0.012
          frustum(k, 'wood', o.x, o.y + i * hh, o.z, w * f0, d * f0, w * f1, d * f1, hh - 0.016, { color: i % 2 ? '#a5683a' : '#b3743f', uv: 0.9, shift: i * 0.21, ao: i ? 0 : 0.3 })
          for (const s of [-1, 1]) {
            k.box('dark', o.x, o.y + (i + 0.5) * hh, o.z + s * ((d * (f0 + f1)) / 4 + 0.001), 0.24, 0.05, 0.02, { color: '#1c0e06' })
            k.box('dark', o.x + s * ((w * (f0 + f1)) / 4 + 0.001), o.y + (i + 0.5) * hh, o.z, 0.02, 0.05, 0.2, { color: '#1c0e06' })
          }
        }
        k.slab('pad', o.x, o.y + o.h - 0.15, o.z, w * 0.7, 0.15, d * 0.7, { color: '#b87a46', bevel: 0.045 })
        break
      }
      case 'wedge': {
        // Muret incliné du stade : contreplaqué noir, arête rayée
        const g0 = ax ? [w, d] : [w, d]
        const top = ax ? [w * 0.92, d * 0.3] : [w * 0.3, d * 0.92]
        frustum(k, 'pad', o.x, o.y, o.z, g0[0], g0[1], top[0], top[1], o.h - 0.02, { color: '#26272d', ao: 0.35 })
        const band = 0.16
        const f = 1 - band / o.h
        frustum(k, 'hazard', o.x, o.y + o.h - band, o.z, g0[0] + (top[0] - g0[0]) * f + 0.02, g0[1] + (top[1] - g0[1]) * f + 0.02, top[0] + 0.02, top[1] + 0.02, band + 0.004, { uv: 0.36 })
        break
      }
      case 'tires': {
        const r = Math.min(o.hw, o.hd) * 0.98
        tire(k, o.x, o.y, o.z, r, true)
        tire(k, o.x + 0.04, o.y + r * 0.7, o.z - 0.05, r, true, 0.5)
        tire(k, o.x - r * 1.35, o.y, o.z + r * 0.9, r * 0.92, true, 0.9)
        break
      }
      case 'steel':
        trimmedBox(k, o, 'steel', c.steel ?? '#5d6a7a', 'steel', '#7e7469', 0.06)
        break
      case 'bench':
        k.slab('wood', o.x, o.y, o.z, w, o.h, d, { color: c.wood ?? '#7a5233', uv: 0.9, bevel: 0.025, ao: 0.3 })
        for (const s of [-1, 1]) k.slab('wood', o.x + (ax ? s * (o.hw - 0.05) : 0), o.y - 0.001, o.z + (ax ? 0 : s * (o.hd - 0.05)), ax ? 0.1 : w + 0.05, o.h + 0.02, ax ? d + 0.05 : 0.1, { color: '#5e3c22', uv: 0.9, bevel: 0.012 })
        break
      default:
        trimmedBox(k, o, 'pad', '#25262c', 'hazard', '#ffffff')
    }
  }
}

/** Mur de course : panneau incliné sur ses jambes de force, palissade de bambou ou panneau noir du stade. */
function wallPanel(k: Kit, o: Obstacle) {
  const ax = alongX(o)
  const len = (ax ? o.hw : o.hd) * 2
  // La face jouée regarde l'intérieur du terrain (+) ; les jambes de force sont derrière
  const inward = ax ? (o.z < 0 ? 0 : Math.PI) : o.x < 0 ? Math.PI / 2 : -Math.PI / 2
  k.at([o.x, o.y, o.z], inward, () => {
    if (o.skin === 'bamboo') {
      k.slab('bamboo', 0, 0.08, 0, len, o.h - 0.2, 0.09, { uv: 1.1 })
      for (const y of [0.35, o.h * 0.5, o.h - 0.3]) for (const s of [-1, 1]) k.box('wood', 0, y, s * 0.06, len, 0.06, 0.03, { color: '#4a2f1a' })
      for (let i = 0; i <= 3; i++) {
        k.slab('wood', -len / 2 + (i * len) / 3, 0, 0, 0.11, o.h, 0.15, { color: '#5a3820', bevel: 0.012 })
        k.slab('wood', -len / 2 + (i * len) / 3, o.h, 0, 0.16, 0.05, 0.2, { color: '#4a2f1a', bevel: 0.012 })
      }
      return
    }
    const black = o.skin === 'panel'
    const lean = black ? 0.1 : 0.13
    const g = new THREE.BoxGeometry(len, o.h, 0.07).toNonIndexed()
    g.translate(0, o.h / 2, 0)
    k.add(black ? 'panel' : 'plyHz', g, [0, 0, o.y > 0 || black ? 0.1 : 0.12], { uv: 'fit', rx: -lean })
    const back = -0.12
    for (let i = 0; i <= 2; i++) {
      const x = -len / 2 + 0.06 + (i * (len - 0.12)) / 2
      k.bar(black ? 'steel' : 'wood', [x, 0.02, 0.05], [x, o.h * 0.98, back - 0.1], 0.045, { square: true, color: black ? '#2a2c33' : '#8f6436' })
      if (o.y === 0) {
        k.bar(black ? 'steel' : 'wood', [x, o.h * 0.85, back], [x, 0.04, back - 0.75], 0.035, { square: true, color: black ? '#2a2c33' : '#8f6436' })
        k.bar(black ? 'steel' : 'wood', [x, 0.04, 0.05], [x, 0.04, back - 0.78], 0.035, { square: true, color: black ? '#2a2c33' : '#8f6436' })
      }
    }
  })
}

// ───────────── Surfaces ─────────────

/** Repère d'une rampe : longueur, largeur, orientation (avance vers le haut), profil. */
export function rampFrame(s: Surface, steps = 14) {
  const ax = s.axis === 'x'
  const len = (ax ? s.hw : s.hd) * 2
  const width = (ax ? s.hd : s.hw) * 2
  const ry = ax ? (s.dir === 1 ? Math.PI / 2 : -Math.PI / 2) : s.dir === 1 ? 0 : Math.PI
  const pts: [number, number][] = []
  const n = (s.curve ?? 1) === 1 ? 1 : steps
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const dx = ax ? (s.dir === 1 ? -s.hw + u * len : s.hw - u * len) : 0
    const dz = ax ? 0 : s.dir === 1 ? -s.hd + u * len : s.hd - u * len
    pts.push([-len / 2 + u * len, topAt(s, s.x + dx, s.z + dz)])
  }
  return { len, width, ry, pts }
}

/** Rampe en contreplaqué (droite ou quarter-pipe) : nappe, flancs ajourés en chevrons, tôle au pied. */
export function plyRamp(k: Kit, s: Surface, o: { mat?: string; frame?: string; frameMat?: string; side?: string; lip?: boolean } = {}) {
  const { len, width, ry, pts } = rampFrame(s)
  const frame = o.frame ?? '#8f6436'
  const fm = o.frameMat ?? 'wood'
  const low = s.low ?? 0
  k.at([s.x, 0, s.z], ry, () => {
    const up = pts.map(([z, y]) => [z, y + 0.012] as [number, number])
    k.sheet(o.mat ?? 'plyHz', up, width, [0, 0, 0], 0)
    k.sheet('dark', pts.map(([z, y]) => [z, y - 0.05] as [number, number]).reverse(), width, [0, 0, 0], 0, { color: '#2c1d10' })
    for (const sx of [-1, 1]) {
      const x = sx * (width / 2 - 0.04)
      // Rive qui suit la courbe
      for (let i = 0; i < pts.length - 1; i++) k.bar(fm, [x, pts[i][1] - 0.045, pts[i][0]], [x, pts[i + 1][1] - 0.045, pts[i + 1][0]], 0.045, { square: true, color: frame })
      if (o.side) k.profile(o.side, [[-len / 2, low], ...pts, [len / 2, low]], 0.03, [x * 0.96, 0, 0], 0, { color: frame })
      else {
        k.box(fm, x, low + 0.04, 0, 0.08, 0.08, len, { color: frame })
        const n = Math.max(2, Math.round(len / 0.55))
        for (let i = 1; i <= n; i++) {
          const z = -len / 2 + (i * len) / n - (i === n ? 0.05 : 0)
          const j = Math.min(pts.length - 2, Math.floor(((z + len / 2) / len) * (pts.length - 1)))
          const t = (z - pts[j][0]) / (pts[j + 1][0] - pts[j][0])
          const y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t - 0.06
          if (y - low > 0.12) k.bar(fm, [x, low, z], [x, y, z], 0.04, { square: true, color: frame })
          if (i > 1 && y - low > 0.3) k.bar(fm, [x, low + 0.06, z - len / n], [x, y - 0.05, z], 0.024, { square: true, color: frame })
        }
      }
    }
    // Tôle d'attaque au pied
    if (o.lip !== false) k.sheet('steel', [[-len / 2 - 0.14, low + 0.004], [-len / 2 + 0.16, pts[0][1] + (pts.length > 2 ? 0.022 : ((pts[1][1] - pts[0][1]) * 0.16) / len + 0.022)]], width, [0, 0, 0], 0, { color: '#8d9299' })
  })
}

/** Escalier : marches pleines, nez marqué. */
export function stairs(k: Kit, s: Surface, mat: string, o: { color?: string; nose?: string; n?: number; side?: string; sideColor?: string; uv?: number } = {}) {
  const { len, width, ry } = rampFrame(s)
  const low = s.low ?? 0
  const n = o.n ?? Math.round((s.top - low) / 0.2)
  const rise = (s.top - low) / n
  const run = len / n
  k.at([s.x, low, s.z], ry, () => {
    for (let i = 0; i < n; i++) {
      const z = -len / 2 + (i + 0.5) * run
      const y = (i + 0.5) * rise
      k.slab(mat, 0, 0, z, width, y + rise * 0.5, run, { color: o.color, uv: o.uv ?? 1, shift: i * 0.17, bevel: 0.015, ao: 0.25 })
      if (o.nose) k.box(mat, 0, y + rise * 0.5 - 0.02, z - run / 2 - 0.012, width + 0.02, 0.05, 0.05, { color: o.nose, uv: o.uv ?? 1 })
    }
    if (o.side) for (const sx of [-1, 1]) k.profile(o.side, [[-len / 2 - 0.05, 0], [-len / 2 - 0.05, rise * 0.8], [len / 2, s.top - low + 0.06], [len / 2, 0]], 0.06, [sx * (width / 2 + 0.03), 0, 0], 0, { color: o.sideColor })
  })
}

/** Échelle à crosses, plaquée contre un bord : pied en (x, z), face vers `ry`. */
export function ladder(k: Kit, x: number, y: number, z: number, h: number, ry: number, color = '#4f545b', mat = 'steel') {
  k.at([x, y, z], ry, () => {
    for (const s of [-1, 1]) k.pipe(mat, [[s * 0.2, 0, 0.09], [s * 0.2, h + 0.55, 0.09], [s * 0.2, h + 0.55, -0.32], [s * 0.2, h, -0.32]], 0.022, { color, bend: 0.16 })
    for (let r = 0.22; r < h + 0.1; r += 0.27) k.bar(mat, [-0.2, r, 0.09], [0.2, r, 0.09], 0.016, { color })
  })
}

/** Échafaudage tubulaire : montants, lisses, croix ; `levels` = hauteurs des planchers. */
export function scaffold(k: Kit, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, o: { color?: string; floors?: number[]; cross?: boolean; plank?: string } = {}) {
  const c = o.color ?? '#7b8087'
  const nx = Math.max(1, Math.round((x1 - x0) / 1.4))
  const nz = Math.max(1, Math.round((z1 - z0) / 1.4))
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      if (i !== 0 && i !== nx && j !== 0 && j !== nz) continue
      const x = x0 + ((x1 - x0) * i) / nx
      const z = z0 + ((z1 - z0) * j) / nz
      k.bar('steel', [x, y0, z], [x, y1, z], 0.03, { color: c })
      for (const f of o.floors ?? []) k.cyl('steel', x, f - 0.12, z, 0.05, 0.09, { seg: 8, color: '#5c6067' })
    }
  for (const y of [...(o.floors ?? []).flatMap((f) => [f - 0.1, f + 0.48, f + 0.92]), y0 + 0.2]) {
    if (y > y1) continue
    for (const z of [z0, z1]) k.bar('steel', [x0, y, z], [x1, y, z], 0.024, { color: c })
    for (const x of [x0, x1]) k.bar('steel', [x, y, z0], [x, y, z1], 0.024, { color: c })
  }
  if (o.cross !== false) {
    const tops = [y0, ...(o.floors ?? [])]
    for (let f = 0; f < tops.length - 1; f++) {
      const [a, b] = [tops[f], tops[f + 1] - 0.1]
      for (const z of [z0, z1])
        for (let i = 0; i < nx; i++) {
          const [p, q] = [x0 + ((x1 - x0) * i) / nx, x0 + ((x1 - x0) * (i + 1)) / nx]
          k.bar('steel', [p, a, z], [q, b, z], 0.018, { color: c })
          k.bar('steel', [q, a, z], [p, b, z], 0.018, { color: c })
        }
      for (const x of [x0, x1])
        for (let j = 0; j < nz; j++) {
          const [p, q] = [z0 + ((z1 - z0) * j) / nz, z0 + ((z1 - z0) * (j + 1)) / nz]
          k.bar('steel', [x, a, p], [x, b, q], 0.018, { color: c })
          k.bar('steel', [x, a, q], [x, b, p], 0.018, { color: c })
        }
    }
  }
  for (const f of o.floors ?? []) plankDeck(k, x0, x1, z0, z1, f, o.plank ?? '#a97a48')
}

/** Plancher de planches posées, chants visibles. */
export function plankDeck(k: Kit, x0: number, x1: number, z0: number, z1: number, top: number, color: string, o: { t?: number; alongZ?: boolean; mat?: string; w?: number } = {}) {
  const t = o.t ?? 0.06
  const L = o.alongZ ? x1 - x0 : z1 - z0
  const n = Math.max(1, Math.round(L / (o.w ?? 0.24)))
  const b = new THREE.Color(color)
  for (let i = 0; i < n; i++) {
    const v = 0.86 + 0.22 * Math.abs(Math.sin(i * 12.9 + x0 * 3 + z0))
    const c = `#${b.clone().multiplyScalar(v).getHexString()}`
    const p = (i + 0.5) / n
    if (o.alongZ) k.slab(o.mat ?? 'wood', x0 + L * p, top - t, (z0 + z1) / 2, (L / n) * 0.94, t, z1 - z0 + 0.04, { color: c, uv: 1.3, shift: i * 0.41, bevel: 0.008 })
    else k.slab(o.mat ?? 'wood', (x0 + x1) / 2, top - t, z0 + L * p, x1 - x0 + 0.04, t, (L / n) * 0.94, { color: c, uv: 1.3, shift: i * 0.41, bevel: 0.008 })
  }
}

export const bounds = (s: { x: number; z: number; hw: number; hd: number }) => ({ x0: s.x - s.hw, x1: s.x + s.hw, z0: s.z - s.hd, z1: s.z + s.hd })

/** Échange x ↔ z : répète un dessin du côté droit de l'écran (miroir par rapport à la diagonale). */
export function bothSides(draw: (m: (x: number, z: number) => [number, number], side: 0 | 1) => void) {
  draw((x, z) => [x, z], 0)
  draw((x, z) => [z, x], 1)
}

/** Grillage : poteaux, lisses, maille (matière `mesh`, transparente). */
export function fence(k: Kit, a: [number, number], b: [number, number], y: number, h: number, color = '#7d838a') {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.round(len / 2))
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n
    const z = a[1] + ((b[1] - a[1]) * i) / n
    k.bar('steel', [x, y, z], [x, y + h, z], 0.03, { color })
  }
  for (const t of [0.04, 1]) k.bar('steel', [a[0], y + h * t, a[1]], [b[0], y + h * t, b[1]], 0.022, { color })
  k.decal('mesh', (a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2, len, h, { ry: -Math.atan2(b[1] - a[1], b[0] - a[0]), uv: 0.5 })
}
export const FENCE_MAT: MatDef = {
  paint: (g, s) => {
    g.clearRect(0, 0, s, s)
    g.strokeStyle = '#b9c0c8'
    g.lineWidth = s / 26
    const n = 5
    for (let i = -n; i <= n * 2; i++) {
      g.beginPath()
      g.moveTo((i * s) / n, 0)
      g.lineTo((i * s) / n + s, s)
      g.moveTo((i * s) / n, 0)
      g.lineTo((i * s) / n - s, s)
      g.stroke()
    }
  },
  size: 256,
  alpha: true,
  double: true,
  rough: 0.5,
  metal: 0.6,
}

/** Corniche / bandeau jaune de sécurité. */
export const SAFETY = YEL
