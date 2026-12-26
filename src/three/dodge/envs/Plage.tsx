/**
 * Plage au couchant (docs/ref/dodge-arena-plage.jpg) : terrain de rubans sur le sable, promenade de bois et
 * ganivelles, vagues, dunes et palmiers, vacanciers, soleil bas sur la mer.
 */
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { VIEW_YAW, view } from '../../../game/dodge/view'
import { canvasTex, rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { BASE_MATS, crateBox, plankDeck } from '../../commun/props'
import { Fans, Floor, KeyLight, frondPaint, palm, type Fan, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'
import { useDodge } from '../context'
import { COVER_MATS, cooler, loungerStack, surfboard } from '../coverKit'
import { D, W, arc } from './court'

const RED = '#d0353a'
const BLUE = '#3a6fc4'
const SAND = '#e8cba2'
/** Côté d'une tuile de sable (m) : le terrain peint et la plage autour partagent la même, alignée sur le monde. */
const TILE = 8
/** Ligne du rivage (z), à peine de biais. */
const SHORE = -20.5
const SHORE_TILT = 0.07

/** Tuile de sable : rides du vent, creux et traces de pas, raccordée sur ses bords. */
function sandTile(): HTMLCanvasElement {
  const s = 1024
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  const R = rng(77)
  const rnd = (a: number, b: number) => a + R() * (b - a)
  g.fillStyle = SAND
  g.fillRect(0, 0, s, s)
  const wrap = (x: number, y: number, r: number, fn: (x: number, y: number) => void) => {
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) fn(x + dx, y + dy)
  }
  const blob = (x: number, y: number, r: number, color: string) =>
    wrap(x, y, r, (X, Y) => {
      const k = g.createRadialGradient(X, Y, 0, X, Y, r)
      k.addColorStop(0, color)
      k.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = k
      g.fillRect(X - r, Y - r, r * 2, r * 2)
    })
  for (let i = 0; i < 60; i++) blob(rnd(0, s), rnd(0, s), rnd(50, 170), i % 2 ? 'rgba(255,232,190,0.22)' : 'rgba(150,100,52,0.14)')
  // Rides : crête claire et creux sombre côte à côte, peintes en petit puis agrandies (contours fondus)
  const soft = document.createElement('canvas')
  const q = 320
  soft.width = soft.height = q
  const h = soft.getContext('2d')!
  h.lineCap = 'round'
  for (let i = 0; i < 190; i++) {
    const x = rnd(0, q)
    const y = rnd(0, q)
    const L = rnd(14, 46)
    const a = -0.5 + rnd(-0.3, 0.3)
    const w = rnd(2, 5)
    const dark = rnd(0.1, 0.2)
    const light = rnd(0.16, 0.3)
    for (const dx of [-q, 0, q])
      for (const dy of [-q, 0, q])
        for (const [o, col] of [[0, `rgba(146,98,56,${dark})`], [w * 0.9, `rgba(255,244,220,${light})`]] as const) {
          const [X, Y] = [x + dx, y + dy + o]
          h.strokeStyle = col
          h.lineWidth = w
          h.beginPath()
          h.moveTo(X - Math.cos(a) * L * 0.5, Y - Math.sin(a) * L * 0.5)
          h.quadraticCurveTo(X + 2, Y + 4, X + Math.cos(a) * L * 0.5, Y + Math.sin(a) * L * 0.5)
          h.stroke()
        }
  }
  g.imageSmoothingQuality = 'high'
  g.drawImage(soft, 0, 0, s, s)
  // Traces de pas, par pistes
  for (let t = 0; t < 7; t++) {
    let x = rnd(0, s)
    let y = rnd(0, s)
    const a = rnd(0, 6.28)
    for (let i = 0; i < 9; i++) {
      x += Math.cos(a) * 62
      y += Math.sin(a) * 62
      const sd = i % 2 ? 12 : -12
      const X0 = (((x - Math.sin(a) * sd) % s) + s) % s
      const Y0 = (((y + Math.cos(a) * sd) % s) + s) % s
      wrap(X0, Y0, 24, (X, Y) => {
        g.fillStyle = 'rgba(255,240,208,0.4)'
        g.beginPath()
        g.ellipse(X + 2, Y + 3, 18, 10, a, 0, 7)
        g.fill()
        g.fillStyle = 'rgba(128,82,42,0.42)'
        g.beginPath()
        g.ellipse(X, Y, 15, 7.5, a, 0, 7)
        g.fill()
      })
    }
  }
  for (let i = 0; i < 15000; i++) {
    g.fillStyle = `rgba(${i % 2 ? '90,56,26' : '255,244,220'},${R() * 0.16})`
    g.fillRect(R() * s, R() * s, 2, 2)
  }
  return c
}

/** Terrain : rubans rouges et bleus, rond central bicolore, sable remué autour. */
const paintCourt = (tile: HTMLCanvasElement) => (p: FloorPen) => {
  const { g, m, px, line } = p
  for (let x = -16; x < 16; x += TILE) for (let z = -16; z < 16; z += TILE) g.drawImage(tile, px(x), px(z), TILE * m + 0.5, TILE * m + 0.5)
  const w = 0.17
  // Ombre du ruban, puis ruban
  for (const [o, r, b] of [[0.05, 'rgba(90,50,20,0.35)', 'rgba(90,50,20,0.35)'], [0, RED, BLUE]] as const) {
    line([[0, -D + o], [-W, -D + o], [-W, D + o], [0, D + o]], w, r)
    line([[0, -D + o], [W, -D + o], [W, D + o], [0, D + o]], w, b)
    line([[-w / 2, -D + o], [-w / 2, D + o]], w, r)
    line([[w / 2, -D + o], [w / 2, D + o]], w, b)
    arc(p, 0, o, 2.4, Math.PI / 2, Math.PI * 1.5, w, r)
    arc(p, 0, o, 2.4, -Math.PI / 2, Math.PI / 2, w, b)
  }
}

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  plastic: COVER_MATS.plastic,
  board: COVER_MATS.board,
  frond: { paint: frondPaint, size: 256, alpha: true, double: true, rough: 0.7 },
  cloth: { rough: 0.95, double: true },
  stripe: {
    paint: (g, s) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, s, s)
      g.fillStyle = 'rgba(30,30,40,0.42)'
      for (let i = 0; i < 6; i++) g.fillRect((i * s) / 6, 0, s / 12, s)
    },
    size: 128,
    double: true,
    rough: 0.95,
  },
  sand: { rough: 1 },
  grass: {
    paint: (g, s) => {
      g.clearRect(0, 0, s, s)
      for (let i = 0; i < 44; i++) {
        const x = s * (0.3 + ((i * 37) % 100) / 250)
        g.strokeStyle = ['#e8eebc', '#c8d394', '#ffffff', '#b3bf7a'][i % 4]
        g.lineWidth = s * 0.016
        g.beginPath()
        g.moveTo(x, s)
        g.quadraticCurveTo(x, s * 0.5, x + (((i * 53) % 100) / 50 - 1) * s * 0.46, s * (0.06 + ((i * 29) % 100) / 220))
        g.stroke()
      }
    },
    size: 256,
    alpha: true,
    double: true,
    rough: 1,
  },
}

/** Touffe d'oyat : trois plans croisés. */
function tuft(k: Kit, x: number, y: number, z: number, s: number, color = '#a9ab5c') {
  for (let i = 0; i < 3; i++) k.decal('grass', x, y + s * 0.44, z, s * 1.2, s, { ry: (i * Math.PI) / 3 + x, color })
}

/** Ganivelle : lattes de châtaignier inégales, fils, gros piquets. */
function picket(k: Kit, a: [number, number], b: [number, number], h = 1.15) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ry = -Math.atan2(b[1] - a[1], b[0] - a[0])
  k.at([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], ry, () => {
    const n = Math.round(L / 0.2)
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n
      const j = Math.sin(i * 12.9 + a[0])
      k.slab('wood', x, 0, 0, 0.085, h * (0.9 + j * 0.07), 0.03, { color: j > 0.2 ? '#a77a50' : j > -0.5 ? '#946a44' : '#7f5939', rz: j * 0.04, ao: 0.25 })
    }
    const m = Math.max(1, Math.round(L / 2.2))
    for (let i = 0; i <= m; i++) k.cyl('wood', -L / 2 + (L * i) / m, h * 0.56, 0.05, 0.07, h * 1.12, { seg: 8, color: '#7b5638', ao: 0.3 })
    for (const y of [0.3, 0.8]) k.box('dark', 0, h * y, 0.02, L, 0.022, 0.05, { color: '#5b4632' })
  })
}

/** Chilienne : cadre de bois en X, toile rayée tendue. */
function deckChair(k: Kit, x: number, z: number, ry: number, color: string) {
  k.at([x, 0, z], ry, () => {
    const c = '#a5754a'
    for (const s of [-0.33, 0.33]) {
      k.bar('wood', [s, 0, 0.62], [s, 1.12, -0.58], 0.026, { square: true, color: c })
      k.bar('wood', [s * 0.9, 0, -0.5], [s * 0.9, 0.46, 0.62], 0.026, { square: true, color: c })
    }
    for (const [y, d] of [[1.1, -0.56], [0.45, 0.6], [0.03, 0.6], [0.03, -0.48]]) k.bar('wood', [-0.34, y, d], [0.34, y, d], 0.024, { color: c })
    k.sheet('stripe', [[-0.56, 1.1], [-0.34, 0.72], [-0.1, 0.44], [0.16, 0.34], [0.4, 0.36], [0.6, 0.45]], 0.6, [0, 0, 0], 0, { color })
  })
}

/** Parasol penché : mât, toile à pans, pointe. */
function parasol(k: Kit, x: number, z: number, color = '#ead0a4') {
  k.bar('wood', [x, 0, z], [x + 0.22, 2.5, z + 0.1], 0.035, { color: '#c8a070' })
  const g = new THREE.ConeGeometry(1.55, 0.62, 10, 1, true).toNonIndexed()
  g.computeVertexNormals()
  k.add('cloth', g, [x + 0.22, 2.42, z + 0.1], { rz: -0.1, rx: 0.04, color })
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2
    k.box('cloth', x + 0.25 + Math.cos(a) * 1.46, 2.06 - Math.cos(a) * 0.14, z + 0.1 + Math.sin(a) * 1.46, 0.02, 0.17, 0.92, { ry: -a, color: i % 2 ? '#f4e6c8' : color })
  }
  k.sphere('wood', x + 0.26, 2.78, z + 0.1, 0.06, { seg: 8, color: '#b88a5c' })
}

/** Serviette : bandes de couleur, coin replié par le vent. */
function towel(k: Kit, x: number, z: number, w: number, d: number, ry: number, colors: string[]) {
  k.at([x, 0.015, z], ry, () => {
    const n = colors.length
    colors.forEach((c, i) => k.slab('cloth', -w / 2 + (w * (i + 0.5)) / n, 0, 0, w / n + 0.002, 0.03, d, { color: c }))
  })
}

function beach(k: Kit) {
  // Promenade de bois, parallèle au terrain, et ganivelles derrière
  plankDeck(k, -34, 24, -13.3, -11.1, 0.16, '#a97f55', { w: 0.34, alongZ: true })
  for (const z of [-13.25, -11.15]) k.slab('wood', -5, 0, z, 58, 0.14, 0.1, { color: '#7d5a3a' })
  picket(k, [-30, -14.4], [-9.4, -14.4])
  picket(k, [-3.4, -14.4], [10.4, -14.4])
  picket(k, [17.6, -10.4], [17.6, 12.4])
  picket(k, [19.2, 13.6], [12.4, 13.6], 1.05)
  picket(k, [9.6, 13.6], [-3.4, 13.6], 1.05)

  // Réserves de la buvette, côté mer (les mêmes objets que sur le terrain)
  const kit = (x: number, z: number) => {
    cooler(k, x, 0, z, '#2a5fae')
    cooler(k, x + 0.95, 0, z + 0.06, '#bb3036', 0.8, 0.6, 0.56)
    cooler(k, x + 0.4, 0.62, z, '#2a5fae', 0.86, 0.62, 0.58, 0.06)
    crateBox(k, x + 2, 0, z - 0.1, 0.95, 0.92, 0.9, 0.06, '#9b6b3c')
  }
  kit(-8.6, -9.2)
  parasol(k, -9.6, -9.6)
  crateBox(k, -10.6, 0, -8.9, 0.8, 0.45, 0.6, 0.1, '#a3713f')
  crateBox(k, 0.4, 0, -9.4, 1, 0.9, 0.9, 0.05, '#9b6b3c')
  loungerStack(k, 2.2, 0, -9.4, 6, 1.7, 0.8)
  for (const [i, c] of [['#48b7ad', '#f4f2ea'], ['#e9cf52', '#f4f2ea'], ['#e8715a', '#f6e3cf']].entries()) surfboard(k, 4.4 + i * 0.6, 0, -9.5, 2, c[0], c[1], -0.12)
  for (const y of [0.35, 0.95]) k.box('wood', 5, y, -9.7, 2.1, 0.08, 0.06, { color: '#8a5f3a' })
  for (const s of [-1, 1]) k.slab('wood', 5 + s, 0, -9.6, 0.1, 1.1, 0.1, { color: '#8a5f3a' })
  parasol(k, 14.8, 7.6)
  crateBox(k, 15.9, 0, 8.8, 0.9, 0.5, 0.7, 0.3, '#a3713f')
  for (const [x, z, s] of [[13.6, -10.1, 1], [14.4, -10.1, 1]] as const) {
    k.slab('paint', x, 0, z, 0.72, 1.15 * s, 0.72, { color: '#5f7064', bevel: 0.03, ao: 0.3 })
    k.slab('paint', x, 1.15, z, 0.78, 0.1, 0.78, { color: '#4d5c52', bevel: 0.02 })
  }

  // Chiliennes et serviettes
  deckChair(k, -12.4, -9, 0.5, '#4a86d6')
  deckChair(k, -19.6, -6.8, 0.9, '#e0626a')
  deckChair(k, -18.4, -9.2, 0.8, '#e6b25e')
  deckChair(k, 9.2, -9.6, 0.1, '#4a86d6')
  deckChair(k, 11.4, -9.4, -0.25, '#d9515c')
  deckChair(k, 15.6, -1.4, -1.4, '#8a5fb0')
  deckChair(k, 15.7, 1, -1.5, '#4a86d6')
  deckChair(k, 15.6, 3.6, -1.7, '#4a86d6')
  deckChair(k, 7.4, 15.2, 2.7, '#4a86d6')
  deckChair(k, 4.6, 15.8, 2.9, '#e0626a')
  deckChair(k, 14.6, 15.4, 2.5, '#4a86d6')
  cooler(k, 16, 0, -0.2, '#3f7fb8', 0.6, 0.45, 0.4, 0.2)
  cooler(k, 15.2, 0, 5.2, '#e2a93a', 0.9, 0.4, 0.6, 0.4)
  towel(k, 14.6, -5.2, 1.5, 2.6, 0.2, ['#e58a8f', '#f3c3b9', '#e58a8f', '#f3c3b9'])
  towel(k, -17, 1.6, 3.2, 2.5, 0.3, ['#4c9fb5', '#bfe0df', '#3d86a8', '#bfe0df', '#4c9fb5', '#e7f1ea'])
  towel(k, -10.6, 10.6, 3.3, 2.6, 0.05, ['#d9744f', '#e8b06a', '#c9563f', '#e8b06a', '#d9744f'])
  towel(k, -7.4, 10.5, 2.7, 2.5, -0.06, ['#efe0bd', '#e7cf9d', '#efe0bd', '#e7cf9d'])
  towel(k, -2.4, -16.2, 1.4, 2.4, 1.3, ['#d95a6a', '#f0a7a2', '#d95a6a'])
  k.sphere('cloth', -8.6, 0.22, 10.2, 0.26, { sy: 0.75, seg: 10, color: '#4f8f94' })

  // Palmiers
  for (const [x, z, h, s] of [
    [-19.8, -8.4, 6.4, 1], [9.4, -14.2, 6.2, 2], [12.8, -12.4, 5.8, 3.4], [20.6, 6.6, 6, 4.4], [22.4, 0.4, 6.8, 5.2], [23.6, -6.6, 6, 6.1], [27, -12, 7.6, 7.3], [31, -5, 8, 8.5], [34, -16, 7, 9.2],
    [30, 3, 7.6, 10.4], [38, -22, 7.6, 11.2], [26, -19.4, 5.8, 12.6], [37, -9, 8.6, 13.1], [26.6, 10, 7, 14.8],
  ])
    palm(k, x, 0, z, h, s)
  palm(k, -18.6, -1.6, 9.4, 4.2, 2.8)

  // Dunes et oyats, derrière la ganivelle de droite
  const R = rng(17)
  for (const [x, z, r, h] of [[23, -9, 4.6, 1.2], [27, -3, 5.4, 1.7], [24, 5, 4.6, 1.2], [31, 4, 6, 2], [33, -13, 6.5, 1.8], [27, -16, 5, 1.1], [39, -5, 8, 2.8], [24.5, 13, 5, 1.3], [42, -20, 9, 2.6]]) {
    k.at([x, 0, z], 0, () => k.sphere('sand', 0, 0, 0, 1, { seg: 26, color: '#ddbd92' }), [r, h, r * 0.72])
    for (let i = 0; i < 9; i++) {
      const a = R() * 6.28
      const q = Math.sqrt(R()) * 0.8
      tuft(k, x + Math.cos(a) * r * q, h * Math.sqrt(Math.max(0, 1 - q * q)) * 0.86 - 0.1, z + Math.sin(a) * r * 0.72 * q, 0.8 + R() * 0.7, R() < 0.5 ? '#a9ab5c' : '#8f9a4c')
    }
  }
  for (const [x, z] of [[-21, -7.6], [-17.8, -10.4], [8.2, -10.4], [12.6, -10.6], [18.6, 9], [18.4, -8], [17, 12.8], [-1.6, 14.2], [10.8, 14.4], [-24, -10], [19, 2.4]]) for (let i = 0; i < 3; i++) tuft(k, x + R() * 0.9, 0, z + R() * 0.7, 0.6 + R() * 0.4)
  // Buissons au pied des palmiers du fond
  for (let i = 0; i < 26; i++) k.sphere('cloth', 34 + R() * 14, 0.6 + R() * 0.6, -14 + R() * 22, 0.8 + R() * 0.9, { seg: 8, sy: 0.8, color: ['#5f7a35', '#6f8a3c', '#4f6a30'][i % 3] })
}

/** Mer : rouleaux qui avancent vers le rivage, écume, reflets du couchant. Le plan penche pour poser l'horizon dans le cadre. */
function Sea() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uT: { value: 0 } },
        vertexShader: `
          uniform float uT; varying vec2 vP; varying float vC;
          float crest(float d, float x) {
            float c = 0.0;
            for (int i = 0; i < 4; i++) {
              float p = mod(float(i) * 11.0 - uT * 1.5 + sin(x * 0.06 + float(i) * 1.7) * 2.2, 44.0) + 2.0;
              float w = 1.5 + p * 0.035;
              float a = smoothstep(1.5, 8.0, p) * (1.0 - smoothstep(26.0, 44.0, p)) * (0.75 + 0.35 * sin(x * 0.13 + float(i) * 2.0));
              float q = (d - p) / w;
              c = max(c, a * exp(-q * q * (q < 0.0 ? 2.6 : 0.8)));
            }
            return c;
          }
          void main() {
            vec3 p = position; float d = p.y; vP = vec2(p.x, d);
            vC = crest(d, p.x);
            vec3 w = vec3(p.x, vC * 1.15 + 0.09 - max(0.0, d - 5.0) * 0.056 + sin(p.x * 0.4 + uT) * 0.03, -d);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
          }`,
        fragmentShader: `
          uniform float uT; varying vec2 vP; varying float vC;
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1 + 7.0) * 0.3 + n(p * 4.3 + 3.0) * 0.15; }
          void main() {
            float x = vP.x, d = vP.y;
            float f = fbm(vec2(x * 0.55, d * 1.1 + uT * 0.5));
            float edge = 1.5 + sin(uT * 0.55 + x * 0.09) * 1.1 + (f - 0.5) * 2.2;
            if (d < edge - 0.9) discard;
            vec3 shallow = vec3(0.66, 0.72, 0.60), teal = vec3(0.20, 0.50, 0.49), deep = vec3(0.30, 0.36, 0.45);
            vec3 c = mix(shallow, teal, smoothstep(1.0, 9.0, d));
            c = mix(c, deep, smoothstep(10.0, 42.0, d));
            c += (fbm(vec2(x * 0.28, d * 1.9 - uT * 0.8)) - 0.5) * 0.16;
            c = mix(c, vec3(0.28, 0.66, 0.62), smoothstep(0.25, 0.9, vC) * 0.75);
            float sun = exp(-pow((x - 16.0 - d * 0.75) / (9.0 + d * 0.2), 2.0));
            c = mix(c, vec3(0.98, 0.68, 0.42), smoothstep(16.0, 78.0, d) * 0.62);
            c += vec3(1.0, 0.72, 0.36) * sun * (0.16 + 0.75 * pow(n(vec2(x * 2.4, d * 3.2 - uT * 1.6)), 5.0));
            float foam = smoothstep(0.62, 0.95, vC + (f - 0.5) * 0.7) * (1.0 - smoothstep(14.0, 30.0, d));
            foam = max(foam, smoothstep(0.52, 0.72, fbm(vec2(x * 0.8, d * 1.5 + uT * 0.9))) * (1.0 - smoothstep(3.0, 10.0, d)));
            foam = max(foam, 1.0 - smoothstep(0.0, 0.8, abs(d - edge)));
            c = mix(c, vec3(1.0, 0.95, 0.87), foam * 0.88);
            gl_FragColor = vec4(c, smoothstep(edge - 0.9, edge, d));
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((_, dt) => {
    mat.uniforms.uT.value += Math.min(dt, 0.05)
  })
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(220, 92, 150, 130)
    g.translate(20, 46, 0)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return <mesh geometry={geo} material={mat} position={[0, 0.03, SHORE]} rotation-y={SHORE_TILT} frustumCulled={false} />
}

/** Ciel du couchant : dégradé, soleil bas à droite, nuages roses, pointe de terre. */
function SunsetSky() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 2048
    c.height = 512
    const g = c.getContext('2d')!
    const k = g.createLinearGradient(0, 0, 0, 512)
    for (const [o, col] of [[0, '#c98a84'], [0.4, '#eea673'], [0.72, '#f9bf78'], [0.9, '#ffd88f'], [1, '#ffdf9e']] as const) k.addColorStop(o, col)
    g.fillStyle = k
    g.fillRect(0, 0, 2048, 512)
    const sx = 1420
    const sun = g.createRadialGradient(sx, 400, 0, sx, 400, 620)
    for (const [o, col] of [[0, 'rgba(255,250,214,1)'], [0.05, 'rgba(255,244,190,0.95)'], [0.16, 'rgba(255,224,140,0.6)'], [1, 'rgba(255,200,110,0)']] as const) sun.addColorStop(o, col)
    g.fillStyle = sun
    g.fillRect(0, 0, 2048, 512)
    const R = rng(5)
    for (let i = 0; i < 150; i++) {
      const bank = Math.floor(R() * 7)
      const x = 80 + bank * 300 + (R() - 0.5) * 340
      const y = 90 + ((bank * 137) % 260) + (R() - 0.5) * 34
      g.fillStyle = i % 3 ? 'rgba(206,120,108,0.1)' : 'rgba(255,214,160,0.13)'
      g.beginPath()
      g.ellipse(x, y, 50 + R() * 130, 7 + R() * 13, 0, 0, 7)
      g.fill()
    }
    // Pointe de terre, à droite
    g.fillStyle = '#c08a5e'
    g.beginPath()
    g.moveTo(1360, 512)
    for (let x = 1360; x <= 2048; x += 12) g.lineTo(x, 512 - Math.max(0, Math.min(1, (x - 1360) / 260)) * 44 - Math.sin(x * 0.013) * 9 - Math.sin(x * 0.041) * 4)
    g.lineTo(2048, 512)
    g.fill()
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.repeat.x = -1
    t.offset.x = 1
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const arcW = 2.3
  return (
    <mesh position-y={8.6}>
      <cylinderGeometry args={[106, 106, 27, 60, 1, true, Math.PI - VIEW_YAW - arcW / 2, arcW]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} toneMapped={false} />
    </mesh>
  )
}

export function PlageEnv() {
  const { fx } = useDodge()
  const tile = useMemo(sandTile, [])
  const ground = useMemo(() => canvasTex(1024, (g, s) => g.drawImage(tile, 0, 0, s, s)), [tile])
  // La plage s'arrête sous la première vague, le long du rivage
  const land = useMemo(() => {
    const edge = (x: number) => -(SHORE - 4.2 - x * Math.tan(SHORE_TILT))
    const g = new THREE.ShapeGeometry(new THREE.Shape([[-80, -80], [100, -80], [100, edge(100)], [-80, edge(-80)]].map(([x, y]) => new THREE.Vector2(x, y))))
    const p = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / TILE, p.getY(i) / TILE)
    return g
  }, [])
  useEffect(
    () => () => {
      ground.dispose()
      land.dispose()
    },
    [ground, land],
  )
  const fans = useMemo<Fan[]>(() => {
    const f = (x: number, z: number, y = 0, up = false, s = 1, rot = Math.atan2(-x * 0.5, -z)): Fan => ({ x, y, z, rot, up, s })
    const sit = -0.5
    return [
      f(-14.6, -13.9, 0, true), f(-13.6, -13.8, 0, false, 0.98), f(-15.6, -13.7, 0, false, 0.72), f(3.4, -15.2, 0, false, 1, 2.8),
      f(14.4, -5.6, sit), f(14.9, -4.3, sit, true), f(15.5, -1.4, sit + 0.22), f(15.6, 1, sit + 0.22, true), f(15.5, 3.6, sit + 0.22),
      f(-17.4, 1.2, sit), f(-16.2, 1.9, 0, true, 0.66), f(-16.9, 2.6, 0, false, 0.6), f(7.4, 15.1, sit + 0.22), f(4.6, 15.7, sit + 0.22, true), f(14.6, 15.3, sit + 0.22),
    ]
  }, [])
  // Soleil au fond à droite : ombres longues vers la caméra
  const [sx, sz] = view(9, -16)
  return (
    <>
      <color attach="background" args={['#f0ad78']} />
      <fog attach="fog" args={['#f3bd88', 58, 150]} />
      <hemisphereLight args={['#fff0e2', '#d3b48e', 1.6]} />
      <KeyLight from={[sx, 11, sz]} color="#ffddb0" intensity={2.3} range={22} />
      <directionalLight position={[-12, 12, 16]} intensity={0.7} color="#ffe3cf" />
      <Environment resolution={256} environmentIntensity={0.4}>
        <Lightformer form="rect" intensity={2.6} color="#ffc98a" position={[sx, 4, sz]} scale={[12, 5, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.5} color="#ffe9d2" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
      </Environment>
      <SunsetSky />
      <Sea />
      {/* Sable mouillé le long du rivage */}
      <mesh position={[10, 0.012, SHORE + 0.4]} rotation={[-Math.PI / 2, 0, SHORE_TILT]}>
        <planeGeometry args={[200, 5]} />
        <meshStandardMaterial color="#a77a4c" transparent opacity={0.6} roughness={0.3} depthWrite={false} />
      </mesh>
      <Floor half={16} res={3072} paint={paintCourt(tile)} rough={1} bump={1.5} y={0.002} />
      <mesh geometry={land} rotation-x={-Math.PI / 2} receiveShadow position-y={-0.004}>
        <meshStandardMaterial map={ground} bumpMap={ground} bumpScale={1.5} roughness={1} />
      </mesh>
      <Static mats={{ ...MATS, paint: { rough: 0.7 } }} build={beach} />
      <Fans list={fans} energy={() => (fx.hype - 0.25) * 1.1} calm={0.08} mute={0.1} />
    </>
  )
}
