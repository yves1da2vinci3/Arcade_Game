/** Matières des pièces Sculta : textures peintes au canvas, communes avec les décors de Chat & Souris. */
import * as THREE from 'three'
import { canvasTex } from '../commun/envKit'
import { boards, masonry, plaster, roofTiles, speck, type Paint } from '../commun/paint'

interface Def {
  color: string
  paint?: Paint
  size?: number
  bump?: number
  rough?: number
  metal?: number
  glow?: number
  double?: boolean
  noShadow?: boolean
}

const grit: Paint = (g, s) => {
  g.fillStyle = '#d8d6d2'
  g.fillRect(0, 0, s, s)
  speck(g, s, 5200, 0.26, 5)
}
/** Laque : grandes nappes à peine marquées, usure claire. */
const lacquer: Paint = (g, s) => {
  g.fillStyle = '#e9e4e0'
  g.fillRect(0, 0, s, s)
  speck(g, s, 900, 0.14, 7)
}
/** Corde : torons obliques. */
const twist: Paint = (g, s) => {
  g.fillStyle = '#efe3cb'
  g.fillRect(0, 0, s, s)
  g.lineWidth = s / 9
  for (let i = -8; i < 16; i++) {
    g.strokeStyle = i % 2 ? 'rgba(90,60,30,0.55)' : 'rgba(255,245,220,0.5)'
    g.beginPath()
    g.moveTo((i * s) / 8, 0)
    g.lineTo((i * s) / 8 + s * 0.55, s)
    g.stroke()
  }
}

/** Carreaux de bain, un par 33 cm, chacun à peine d'une autre teinte. */
const carreaux: Paint = (g, s) => {
  g.fillStyle = '#8f9c90'
  g.fillRect(0, 0, s, s)
  const c = s / 6
  for (let i = 0; i < 36; i++) {
    const v = 178 + ((i * 53) % 70)
    g.fillStyle = `rgb(${v - 14},${v + 4},${v})`
    g.fillRect((i % 6) * c + 4, Math.floor(i / 6) * c + 4, c - 8, c - 8)
  }
  speck(g, s, 1400, 0.16, 5)
}

const DEFS: Record<string, Def> = {
  wood: { color: '#a8744a', paint: boards(5), bump: 1.2, rough: 0.82 },
  wood_dark: { color: '#5a3a28', paint: boards(5), bump: 1, rough: 0.85 },
  wood_warm: { color: '#c98a4c', paint: boards(4), bump: 1, rough: 0.7 },
  wood_pale: { color: '#cbb08a', paint: boards(5), bump: 1.6, rough: 0.95 },
  lacquer: { color: '#b8382c', paint: lacquer, size: 256, rough: 0.42 },
  stone: { color: '#a9a5a2', paint: masonry([150, 148, 146], 4), bump: 1.6, rough: 0.95 },
  stone_light: { color: '#c9c2b6', paint: grit, size: 256, bump: 1.2, rough: 0.92 },
  rock: { color: '#857a80', paint: grit, size: 256, bump: 2, rough: 0.98 },
  rock_dark: { color: '#57506a', paint: grit, size: 256, bump: 2, rough: 1 },
  moss: { color: '#6f8f42', paint: grit, size: 256, bump: 2.4, rough: 1 },
  tiles: { color: '#5d6a94', paint: roofTiles, bump: 2, rough: 0.55, metal: 0.1, double: true },
  iron: { color: '#40424c', rough: 0.5, metal: 0.65 },
  brass: { color: '#dca54c', rough: 0.32, metal: 0.8 },
  bronze: { color: '#c08542', rough: 0.36, metal: 0.8 },
  rope: { color: '#d6b482', paint: twist, size: 64, rough: 0.95 },
  paper: { color: '#f3e8d2', rough: 0.95 },
  plaster: { color: '#d8c8b0', paint: plaster, bump: 0.5, rough: 0.95 },
  shoji: { color: '#ffd9a0', glow: 0.75, rough: 0.95, noShadow: true },
  lamp: { color: '#ffb65e', glow: 1.75, rough: 0.9, noShadow: true },
  glow: { color: '#ffb84a', glow: 2.3, rough: 0.6, noShadow: true },
  glow_red: { color: '#ff4a36', glow: 1.9, rough: 0.6, noShadow: true },
  orb: { color: '#ffd873', glow: 2.6, rough: 0.5, noShadow: true },
  petal: { color: '#ffb0c6', glow: 0.35, rough: 0.7 },
  // Toits enneigés
  snow: { color: '#e6efff', rough: 0.82 },
  ice: { color: '#cfe8ff', rough: 0.12, metal: 0.05, glow: 0.18 },
  tiles_dark: { color: '#4a5876', paint: roofTiles, bump: 1.4, rough: 0.5, metal: 0.12, double: true },
  tiles_blue: { color: '#6c80a8', rough: 0.5 },
  fenetre: { color: '#ffc065', glow: 1.05, rough: 0.9, noShadow: true },
  pine: { color: '#2f5a58', paint: grit, size: 256, bump: 2, rough: 1 },
  // Bains de pierre et canyon
  stone_warm: { color: '#a5a598', paint: grit, size: 256, bump: 2, rough: 0.94 },
  stone_dark: { color: '#6a716c', paint: masonry([150, 148, 140], 4), bump: 1.6, rough: 0.96 },
  stone_moss: { color: '#71894a', paint: grit, size: 256, bump: 2.2, rough: 0.98 },
  carreau: { color: '#86b8b4', paint: carreaux, size: 512, bump: 0.8, rough: 0.3 },
  tiles_teal: { color: '#4d8a8c', paint: roofTiles, bump: 1.6, rough: 0.5, metal: 0.08, double: true },
  ombre: { color: '#1f3b44', rough: 1, noShadow: true },
  bamboo: { color: '#b59a52', rough: 0.6 },
  cloth: { color: '#5e8a86', rough: 0.98, double: true },
  cloth_pale: { color: '#d8d0b0', rough: 0.98 },
  grass: { color: '#6d8f42', paint: grit, size: 256, bump: 2.6, rough: 1 },
  leaf_mat: { color: '#567f35', rough: 0.9 },
  rock_green: { color: '#8b978a', paint: grit, size: 256, bump: 2.4, rough: 1 },
  corde_or: { color: '#ffc04a', paint: twist, size: 64, glow: 1.35, rough: 0.6 },
  // Anneau d'arrivée
  or_vif: { color: '#ffc24a', glow: 1.7, noShadow: true },
  far: { color: '#6a628e', rough: 1, noShadow: true },
  default: { color: '#999999' },
}

const cache = new Map<string, THREE.MeshStandardMaterial>()
/** Matière partagée par toutes les pièces qui portent ce nom ; gardée tant que la page vit. */
export function matiere(name: string): THREE.MeshStandardMaterial {
  let m = cache.get(name)
  if (m) return m
  const d = DEFS[name] ?? DEFS.default
  const map = d.paint ? canvasTex(d.size ?? 512, d.paint) : null
  if (map) map.wrapS = map.wrapT = THREE.RepeatWrapping
  m = new THREE.MeshStandardMaterial({
    color: d.color,
    map,
    bumpMap: d.bump ? map : null,
    bumpScale: d.bump ?? 1,
    roughness: d.rough ?? 0.85,
    metalness: d.metal ?? 0,
    vertexColors: true,
    side: d.double ? THREE.DoubleSide : THREE.FrontSide,
    emissive: d.glow ? d.color : '#000000',
    emissiveIntensity: d.glow ?? 0,
  })
  m.name = name
  cache.set(name, m)
  return m
}
export const sansOmbre = (name: string) => !!DEFS[name]?.noShadow
