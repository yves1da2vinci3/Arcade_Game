/**
 * Habillage du terrain pour les maps Neige, Bains et Canyon : sols, façades, falaises, et tout ce qui se tient derrière.
 * Les poses sont pensées à plat, le long du parcours ; Decor.tsx les met en place dans les virages.
 */
import { SECTIONS } from '../../game/relais/level'
import { dessus, type SolidDef } from '../../game/relais/terrain'
import { cap } from './chemin'
import type { RelaisMap } from '../../game/relais/types'
import { rng } from '../commun/envKit'
import type { Pose } from './Pieces'

interface Lieu {
  k: number
  solids: SolidDef[]
  sols: SolidDef[]
  /** Points où rien ne doit gêner la lecture. */
  busy: number[]
  voids: number[]
}
interface Habit {
  /** Suit le parcours, avec ombres. */
  pres: Pose[]
  /** Suit le parcours, sans ombre. */
  loin: Pose[]
  /** Chutes d'eau du fond : [abscisse, haut, profondeur, largeur, hauteur]. */
  chutes?: [number, number, number, number, number][]
  bambous?: [number, number, number][]
}
/** Vrai si `x` est à moins de `d` d'un des points. */
export const near = (x: number, l: number[], d: number) => l.some((v) => Math.abs(v - x) < d)
const pick = <T,>(l: readonly T[], u: number) => l[Math.floor(u * l.length) % l.length]

/** Modules de `pas` mètres posés bout à bout sur un sol, inclinés avec lui. */
function carreler(s: SolidDef, pas: number, put: (x: number, y: number, k: number, rz: number, i: number) => void) {
  const w = s.x1 - s.x0
  const n = Math.max(1, Math.round(w / pas))
  const slope = (s.pente ?? 0) / w
  for (let i = 0; i < n; i++) {
    const x = s.x0 + ((i + 0.5) * w) / n
    // Dans un virage, les modules se chevauchent un peu : pas de jour du côté extérieur
    const half = w / n / 2
    const turn = Math.abs(cap(x + half) - cap(x - half))
    put(x, dessus(s, x) - (turn > 0.02 && i % 2 ? 0.012 : 0), (w / n / pas) * Math.hypot(1, slope) * (1 + turn * 1.9), Math.atan(slope), i)
  }
}
/** Un volet qui arrive du fond : rien sur sa route. */
const libre = (l: Lieu, x: number) => !l.solids.some((q) => q.kind === 'panneau' && q.fond && Math.abs(x - q.x0 - 0.1) < 1.4)

function guirlande(out: Pose[], x0: number, x1: number, y: number, z: number, sag: number) {
  const n = Math.max(3, Math.round((x1 - x0) / 0.62))
  for (let i = 0; i <= n; i++) {
    const u = i / n
    out.push({ id: 'ampoule', at: [x0 + (x1 - x0) * u, y - sag * 4 * u * (1 - u), z], s: 1.15 })
  }
}

function neige(l: Lieu): Habit {
  const R = rng(70 + l.k)
  const pres: Pose[] = []
  const loin: Pose[] = []
  const s = SECTIONS[l.k]
  for (const q of l.sols) {
    carreler(q, 2, (x, y, k, rz, i) => pres.push({ id: 'toit_neige', at: [x, y, 0], s: [k, 1, 1], rz, tint: pick(['#ffffff', '#eef2ff', '#e6ecfa'], R() + i * 0.01) }))
    // Façades en retrait sous l'avant-toit, une par 4 m
    const w = q.x1 - q.x0
    const n = Math.max(1, Math.round(w / 4))
    const low = Math.min(q.top, q.top + (q.pente ?? 0))
    for (let i = 0; i < n; i++) {
      const x = q.x0 + ((i + 0.5) * w) / n
      for (const f of [0, 1]) pres.push({ id: 'facade_neige', at: [x, low - 0.5 - f * 6.9, 1.35], s: [w / n / 4, 1, 1], tint: f ? '#8a93b8' : pick(['#ffffff', '#efe4dc'], R()) })
    }
    // Bouts de faîtage aux sommets, guirlandes sous l'avant-toit
    if (q.pente && Math.abs(q.pente) > 0.9) pres.push({ id: 'faitage', at: [q.pente > 0 ? q.x1 : q.x0, Math.max(q.top, q.top + q.pente) - 0.05, -1.35] })
    if (w > 2.6) for (let i = 0; i < Math.max(1, Math.round(w / 5)); i++) guirlande(pres, q.x0 + (i * w) / Math.max(1, Math.round(w / 5)) + 0.2, q.x0 + ((i + 1) * w) / Math.max(1, Math.round(w / 5)) - 0.2, low - 1.05, 2.35, 0.5)
    for (let x = q.x0 + 2.2; x < q.x1 - 1.4; x += 6.8) if (!near(x, l.busy, 1.3) && libre(l, x)) pres.push({ id: 'lanterne_pierre', at: [x, dessus(q, x) - 0.02, -1.25], s: 0.78, ry: 0.4, tint: '#c4d0ee' })
    // Glaçons au bord
    for (let x = q.x0 + 0.5; x < q.x1; x += 0.9 + R() * 2.2) pres.push({ id: 'glacon', at: [x, low - 1.35 - R() * 0.35, 2.42], s: 0.45 + R() * 0.4 })
  }
  // Lanternes tendues derrière le passage
  const [xa, xb] = [l.sols[0].x0, l.sols[l.sols.length - 1].x1]
  for (let x = xa + 2; x < xb; x += 3.4) {
    const h = l.sols.reduce((b, q) => (x > q.x0 - 1 && x < q.x1 + 1 ? Math.max(b, dessus(q, x)) : b), 0)
    if (!near(x, l.voids, 8) && !near(x, l.busy, 1.6)) loin.push({ id: 'lanterne', at: [x, h + 4.2 + 0.5 * Math.sin(x), -4.4], s: 1.05 })
  }
  for (let x = xa; x < xb; x += 7) guirlande(loin, x, x + 7, 4.6 + (x > (s.gong ?? 1e9) - 28 ? 3.4 : 0), -4.4, 1)
  // Toits voisins, plus bas, puis sapins et pagodes
  for (let x = xa - 6, i = 0; x < xb + 8; x += 9 + R() * 4, i++) {
    const [y, z] = [-3.6 - R() * 1.8, -8.5 - R() * 2.5]
    for (const dx of [-3, -1, 1, 3]) loin.push({ id: 'toit_neige', at: [x + dx * 1.3, y, z], s: [1.32, 1.3, 1.3], tint: '#c6d2ee' })
    for (const dx of [-2.6, 2.6]) loin.push({ id: 'facade_neige', at: [x + dx, y - 0.7, z + 1.9], s: [1.3, 1.2, 1], tint: '#c8c4d8' })
    loin.push({ id: 'sapin', at: [x + 6 + R() * 2, -4.2 - R(), -13.6 - R() * 3], s: 1 + R() * 0.45, ry: R() * 6, tint: '#d4e0ff' })
    if (i % 2 === 0) loin.push({ id: 'pagode_neige', at: [x + 3, -5.2 - R() * 1.5, -19 - R() * 6], s: 0.9 + R() * 0.25, ry: (R() - 0.5) * 0.6, tint: '#a9bce4' })
    loin.push({ id: 'sapin', at: [x + R() * 5, -6, -17 - R() * 6], s: 1.1 + R() * 0.45, ry: R() * 6, tint: '#8fa8d8' })
  }
  return { pres, loin }
}

function bains(l: Lieu): Habit {
  const R = rng(90 + l.k)
  const pres: Pose[] = []
  const loin: Pose[] = []
  for (const q of l.sols) {
    carreler(q, 2, (x, y, k) => {
      pres.push({ id: 'dallage', at: [x, y, 0], s: [k, 1, 1], tint: pick(['#ffffff', '#f1ecdc', '#dfe6d8'], R()) })
      for (let f = 0; f < Math.max(1, Math.ceil((y + 5) / 5)); f++) pres.push({ id: 'bassin', at: [x, y - f * 4.95, 0], s: [k, 1, 1] })
    })
    for (let x = q.x0 + 1.8; x < q.x1 - 1.2; x += 6.6) if (!near(x, l.busy, 1.4) && libre(l, x)) pres.push({ id: 'lanterne_pierre', at: [x, dessus(q, x), -1.22], s: 0.9, ry: 0.4, tint: '#cfd8b8' })
  }
  const [xa, xb] = [l.sols[0].x0, l.sols[l.sols.length - 1].x1]
  const top = Math.max(...l.sols.map((q) => q.top))
  // Mur du fond, arches, toits, échafaudages, colonnes
  for (let x = xa - 9, i = 0; x < xb + 12; x += 5.7, i++) {
    loin.push({ id: 'mur_grotte', at: [x, -4 + (i % 2) * 0.02, -8.6], tint: pick(['#ffffff', '#e4ece4', '#f4ead6'], R()) })
    if (top > 5) loin.push({ id: 'mur_grotte', at: [x, 7.9, -8.7], tint: '#a9bcb8' })
  }
  for (let x = xa + 1, i = 0; x < xb + 6; x += 10.5, i++) {
    const h = l.sols.reduce((b, q) => (x > q.x0 - 1 && x < q.x1 + 1 ? Math.max(b, dessus(q, x)) : b), 0)
    loin.push({ id: 'arche', at: [x, h - 0.6, -7.6], s: 1.05 })
    if (i % 2) loin.push({ id: 'toit_bain', at: [x, h + 5.3, -7.5] })
    loin.push({ id: 'echafaudage', at: [x + 5.4, h - 0.8, -6.9], s: 1.1 })
    loin.push({ id: 'banniere', at: [x + 3.4, h + 5.4, -6.9], s: 1.15, tint: pick(['#ffffff', '#ffb09a', '#cfe8d8'], R()) })
    for (const dx of [-1, 1]) loin.push({ id: 'dallage', at: [x + dx * 2.6, h - 0.62, -6.4], s: [2.62, 1, 0.8], tint: '#dfe2d0' })
    if (!near(x - 4.6, l.voids, 8)) loin.push({ id: 'colonne', at: [x - 4.6, h - 5.2, -3.9], s: [1.1, 1.35, 1.1] })
    loin.push({ id: 'baquet', at: [x + 7.6, -0.55, -4.2], s: 0.8 + R() * 0.3, ry: R() * 6 })
  }
  // Lanternes pendues à des perches
  for (let x = xa + 1.5, i = 0; x < xb; x += 3.7, i++) {
    const h = l.sols.reduce((b, q) => (x > q.x0 - 1 && x < q.x1 + 1 ? Math.max(b, dessus(q, x)) : b), 0)
    if (!near(x, l.busy, 1.5) && !near(x, l.voids, 7.5)) loin.push({ id: 'lanterne', at: [x, h + 4.4 + (i % 3) * 0.55, -3.3 - (i % 2)], s: 1.25 })
  }
  return { pres, loin }
}

function canyon(l: Lieu): Habit {
  const R = rng(110 + l.k)
  const pres: Pose[] = []
  const loin: Pose[] = []
  const bambous: [number, number, number][] = []
  const chutes: Habit['chutes'] = []
  for (const q of l.sols) {
    carreler(q, 2, (x, y, k, _, i) => {
      pres.push({ id: 'herbe', at: [x, y, 0], s: [k * 1.02, 1, 1], ry: i % 2 ? 0 : 0, tint: pick(['#ffffff', '#f0ffe0', '#fff6dc'], R()) })
      if (libre(l, x) && !near(x, l.busy, 1)) pres.push({ id: 'piquet', at: [x, y, -1.42], s: [k, 1, 1] })
    })
    const w = q.x1 - q.x0
    const n = Math.max(1, Math.round(w / 3.4))
    for (let i = 0; i < n; i++) pres.push({ id: 'falaise', at: [q.x0 + ((i + 0.5) * w) / n, dessus(q, q.x0 + ((i + 0.5) * w) / n) - 0.14, -0.1], ry: i % 2 ? Math.PI : 0, s: [Math.min(1.05, (w / n + 0.1) / 4.1), 1 + R() * 0.3, 0.86], tint: pick(['#c4dcb0', '#b4ccae', '#d0d8b4'], R()) })
    for (let x = q.x0 + 1.4; x < q.x1 - 0.8; x += 5.2 + R() * 2) if (!near(x, l.busy, 2)) bambous.push([x, dessus(q, x) - 0.9, -4.6])
  }
  const [xa, xb] = [l.sols[0].x0, l.sols[l.sols.length - 1].x1]
  // Deux rangs de falaises, chutes d'eau entre elles, roues et ponts au loin
  for (let x = xa - 8, i = 0; x < xb + 10; x += 7.4 + R() * 1.6, i++) {
    const y = 0.6 + R() * 3.4
    loin.push({ id: 'falaise_canyon', at: [x, y, -9.5 - R() * 2], s: [0.8, 1, 1], ry: R() * 0.8 - 0.4, tint: '#d2e0c8' })
    bambous.push([x + 1.2, y - 0.6, -9])
    if (i % 2 === 0) loin.push({ id: 'falaise_canyon', at: [x + 4, y + 3 + R() * 3, -21 - R() * 4], s: [1.25, 1.4, 1.4], ry: R() * 6, tint: '#c4dcc8' })
    if (i % 2) chutes.push([x + 3.9, y + 3.2, -11.2, 2 + R() * 0.8, 17])
    if (i % 3 === 1) loin.push({ id: 'roue', at: [x + 3.6, -2.6 + R() * 3, -6.4], s: 0.8, tint: '#c8d4b4' })
    if (i % 3 === 2) loin.push({ id: 'pont_fond', at: [x + 3.8, y + 1.8, -9], s: [0.75, 0.9, 0.8] })
  }
  for (let x = xa + 2; x < xb; x += 3.2) {
    const h = l.sols.reduce((b, q) => (x > q.x0 - 1 && x < q.x1 + 1 ? Math.max(b, dessus(q, x)) : b), 0)
    const u = ((x - xa) / 12.8) % 1
    if (!near(x, l.voids, 8) && !near(x, l.busy, 1.4)) loin.push({ id: 'lanterne', at: [x, h + 5.2 - 4 * u * (1 - u), -3.6], s: 1.15 })
  }
  return { pres, loin, chutes, bambous }
}

export const HABITS: Record<Exclude<RelaisMap, 'crepuscule'>, (l: Lieu) => Habit> = { neige, bains, canyon }
