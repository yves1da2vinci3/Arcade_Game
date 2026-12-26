/**
 * Station fantôme (docs/ref/boxe-arena-metro.jpg) : ring d'acier grillagé dans une station abandonnée, arcade de
 * brique et quai surélevé au fond à gauche, voie et rame rouillée, charpente rivetée à droite, public derrière les
 * grilles. Tout le décor est aligné sur le ring : il est monté dans son repère (x vers le fond droit, z vers l'avant
 * droit). Graffitis et panneaux sont dessinés pour le jeu.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { RING_ROT } from '../../../game/boxe/config'
import { rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { boards, concrete, corrugated, crate, grating, graffiti, masonry, metal, speck, type Paint } from '../../commun/paint'
import { FENCE_MAT } from '../../commun/props'
import { Fans, Floor, KeyLight, type Fan, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'
import { Beams, Dim, FLOOR_Y, Glows, Lift, Puffs, useHype } from '../common'
import { metroMat } from '../mats'
import { BACK, F, FRONT, H, LEFT, P, RIGHT, eachSide, pad, steps } from '../ringKit'
import type { ArenaFx, ArenaScene } from '../theme'

const DARK = '#0d0b09'
const ROPES = [0.34, 0.68, 1.02, 1.36]
const RUST = '#5b4032'
const IRON = '#3d3833'
const FONT = '"Arial Black", Impact, sans-serif'
type V3 = [number, number, number]

/** Repère du ring vers repère du monde. */
const w = (x: number, z: number): [number, number] => [(x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2]

/** Panneau de station : fond sombre, lettres allumées. */
const sign =
  (text: string, color: string): Paint =>
  (g, s) => {
    g.fillStyle = '#12161a'
    g.fillRect(0, 0, s, s)
    g.strokeStyle = '#3a4248'
    g.lineWidth = s * 0.02
    g.strokeRect(s * 0.02, s * 0.05, s * 0.96, s * 0.9)
    g.save()
    g.scale(1, 3.2)
    g.fillStyle = color
    g.font = `900 ${s * 0.15}px ${FONT}`
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText(text, s * 0.27, s * 0.16, s * 0.68)
    g.beginPath()
    g.arc(s * 0.14, s * 0.156, s * 0.075, 0, 7)
    g.fill()
    g.restore()
  }

/** Flanc de rame : tôle d'inox ternie, fenêtres, portes, rouille. */
const carSide: Paint = (g, s) => {
  const R = rng(17)
  g.fillStyle = '#85827a'
  g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += s / 46) {
    g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '20,16,12'},0.09)`
    g.fillRect(0, y, s, s / 92)
  }
  const win = (x: number, w: number, y: number, h: number) => {
    g.fillStyle = '#4c4a45'
    g.fillRect(x - 7, y - 7, w + 14, h + 14)
    const k = g.createLinearGradient(0, y, 0, y + h)
    k.addColorStop(0, '#1b1e20')
    k.addColorStop(0.5, '#2c302f')
    k.addColorStop(1, '#141413')
    g.fillStyle = k
    g.fillRect(x, y, w, h)
    g.fillStyle = 'rgba(200,210,200,0.12)'
    g.beginPath()
    g.moveTo(x + w * 0.2, y)
    g.lineTo(x + w * 0.5, y)
    g.lineTo(x + w * 0.2, y + h)
    g.lineTo(x, y + h)
    g.fill()
  }
  win(s * 0.06, s * 0.3, s * 0.24, s * 0.26)
  win(s * 0.42, s * 0.13, s * 0.24, s * 0.26)
  // Double porte
  g.fillStyle = '#6d6a63'
  g.fillRect(s * 0.64, s * 0.12, s * 0.27, s * 0.8)
  win(s * 0.67, s * 0.085, s * 0.22, s * 0.36)
  win(s * 0.795, s * 0.085, s * 0.22, s * 0.36)
  g.fillStyle = '#1c1a18'
  g.fillRect(s * 0.772, s * 0.12, 4, s * 0.8)
  for (let i = 0; i < 170; i++) {
    const [x, y, l] = [R() * s, R() * s, s * (0.02 + R() * 0.12)]
    const k = g.createLinearGradient(0, y, 0, y + l)
    k.addColorStop(0, `rgba(110,58,28,${0.2 + R() * 0.5})`)
    k.addColorStop(1, 'rgba(90,46,22,0)')
    g.fillStyle = k
    g.fillRect(x, y, 2 + R() * 9, l)
  }
  g.fillStyle = 'rgba(70,40,24,0.55)'
  g.fillRect(0, s * 0.94, s, s * 0.06)
}

/** Dalles de béton du quai, joints noirs, fissures. */
const slabs: Paint = (g, s) => {
  concrete('#8c867b', { panels: 2, streaks: 6 })(g, s)
  speck(g, s, 2400, 0.16, 3)
}

const MATS: Record<string, MatDef> = {
  brick: { paint: masonry([112, 90, 74], 12), bump: 1.8, rough: 0.95 },
  brickLight: { paint: masonry([168, 146, 112], 10), bump: 1.6, rough: 0.9 },
  concrete: { paint: slabs, bump: 1, rough: 0.95 },
  steel: { paint: metal(0.5), size: 512, rough: 0.62, metal: 0.35, bump: 0.6 },
  pad: { paint: metal(0.2), size: 256, rough: 0.8 },
  dark: { rough: 0.9 },
  wood: { paint: boards(4), bump: 1.2, rough: 0.9 },
  crate: { paint: crate, bump: 1.4, rough: 0.85 },
  grate: { paint: grating, bump: 1.6, rough: 0.6, metal: 0.4 },
  mesh: { ...FENCE_MAT, color: '#8d8578' },
  car: { paint: carSide, size: 1024, bump: 0.8, rough: 0.5, metal: 0.25 },
  roofing: { paint: corrugated(0.5), bump: 1.2, rough: 0.6, metal: 0.25 },
  glassDark: { color: '#20262a', rough: 0.2, metal: 0.2 },
  night: { emissive: '#24344c', color: '#1a2432', glow: 0.7, noShadow: true },
  bulb: { emissive: '#ffe3a8', color: '#fff2d0', glow: 2.6, noShadow: true },
  head: { emissive: '#fff0c4', color: '#ffffff', glow: 2.8, noShadow: true },
  tail: { emissive: '#ff3a20', color: '#ff6a50', glow: 1.5, noShadow: true },
  signA: { paint: sign('VOIE 2', '#ff8a70'), glowMap: true, glow: 1.2, noShadow: true },
  signB: { paint: sign('SORTIE', '#9fe0d0'), glowMap: true, glow: 1.2, noShadow: true },
  signC: { paint: sign('STATION FANTÔME', '#c8d8e0'), glowMap: true, glow: 0.9, noShadow: true },
  tagA: { paint: graffiti('ROYAL', ['#c8503c', '#8a2c50', '#d8b46a']), color: '#9b9284', blend: true, rough: 0.9 },
  tagB: { paint: graffiti('BOXE', ['#4f9aa8', '#2c5a8a', '#d0c8a8']), color: '#9b9284', blend: true, rough: 0.9 },
  tagC: { paint: graffiti('K.O.', ['#5f9a52', '#2f5f3c', '#d8c060'], 0.1), color: '#9b9284', blend: true, rough: 0.9 },
  tagD: { paint: graffiti('RING', ['#3a3630', '#1c1a18', '#8a8270'], -0.14), color: '#9b9284', blend: true, rough: 0.9 },
  poster: { paint: (g, s) => {
    g.fillStyle = '#b8a988'
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#3a2c22'
    g.font = `900 ${s * 0.22}px ${FONT}`
    g.textAlign = 'center'
    g.fillText('BOXE', s / 2, s * 0.3, s * 0.86)
    g.fillText('ROYALE', s / 2, s * 0.52, s * 0.86)
    g.fillRect(s * 0.12, s * 0.62, s * 0.76, s * 0.04)
    g.font = `900 ${s * 0.1}px ${FONT}`
    g.fillText('CE SOIR', s / 2, s * 0.8)
    speck(g, s, 1600, 0.3, 4)
  }, size: 256, rough: 0.95 },
}

// ───────────── Ring ─────────────

/** Chaîne : maillons alternés de a vers b, légèrement détendue. */
function chain(k: Kit, a: V3, b: V3, color = '#8a857c') {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const n = Math.max(3, Math.round(A.distanceTo(B) / 0.085))
  const ry = Math.atan2(B.x - A.x, B.z - A.z)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const p = A.clone().lerp(B, t)
    k.at([p.x, p.y - 0.05 * 4 * t * (1 - t), p.z], ry, () => k.torus('steel', 0, 0, 0, 0.052, 0.015, { color, ry: Math.PI / 2, rx: i % 2 ? Math.PI / 2 : 0, seg: 8 }))
  }
}

function ringBody(k: Kit) {
  k.slab('concrete', 0, -0.16, 0, 2 * H - 0.06, 0.154, 2 * H - 0.06, { color: '#4a443c' })
  k.slab('dark', 0, F, 0, 2 * H - 1.2, -F - 0.16, 2 * H - 1.2, { color: '#090807' })
  eachSide(k, (side) => {
    // Profilés en I, montants, croisillons et grillage
    k.box('steel', 0, -0.09, 0.03, 2 * H + 0.2, 0.17, 0.1, { color: '#4d453c', uv: 1.2 })
    k.box('steel', 0, -0.005, 0.05, 2 * H + 0.24, 0.02, 0.16, { color: '#5a5044' })
    k.box('steel', 0, F + 0.07, 0.03, 2 * H + 0.2, 0.14, 0.12, { color: '#453d35', uv: 1.2 })
    const n = 5
    for (let i = 0; i <= n; i++) k.slab('steel', -H + (i * 2 * H) / n, F, 0.02, 0.11, -F - 0.1, 0.13, { color: '#453d35' })
    for (let i = 0; i < n; i++) {
      const a = -H + (i * 2 * H) / n + 0.08
      const b = -H + ((i + 1) * 2 * H) / n - 0.08
      const d = i % 2 ? 1 : -1
      k.bar('steel', [a, d > 0 ? F + 0.14 : -0.18, 0], [b, d > 0 ? -0.18 : F + 0.14, 0], 0.035, { square: true, color: '#4d453c' })
      k.decal('mesh', (a + b) / 2, F / 2, -0.06, b - a, -F - 0.2, { uv: 0.55 })
    }
    if (side === 0) steps(k, 'grate', 1.3, { w: 1.9, n: 4, depth: 1.75, color: '#6a6660', side: '#3f3831', open: true })
  })
  // Poteaux d'acier aux quatre coins, chaînes vers les coussins
  for (const c of [LEFT, RIGHT] as const) {
    const q = P + 0.5
    k.slab('steel', c[0] * q, F, c[1] * q, 0.2, 1.66 - F, 0.2, { color: '#4b443c', bevel: 0.02, uv: 1 })
    k.slab('steel', c[0] * q, 1.66, c[1] * q, 0.26, 0.05, 0.26, { color: '#5d5448' })
    for (const y of ROPES) {
      for (const d of [-0.05, 0.05]) chain(k, [c[0] * (q - 0.1), y + d, c[1] * (q - 0.1)], [c[0] * (P + 0.02), y, c[1] * (P + 0.02)])
    }
  }
  k.slab('steel', FRONT[0] * (P + 0.12), F, FRONT[1] * (P + 0.12), 0.24, 1.6 - F, 0.24, { color: '#3b352f', bevel: 0.02 })
  k.slab('steel', FRONT[0] * (P + 0.12), 1.6, FRONT[1] * (P + 0.12), 0.32, 0.06, 0.32, { color: '#524a40' })
  pad(k, LEFT, '#c8c0ae', { w: 0.28 })
  pad(k, RIGHT, '#a8322a', { w: 0.28 })
  pad(k, BACK, '#cfc7b4', { y1: 1.5, w: 0.34 })
  k.slab('steel', BACK[0] * (P + 0.06), 1.5, BACK[1] * (P + 0.06), 0.16, 0.22, 0.16, { color: '#6a6052' })
  k.at([P - 0.3, 0.95, -P + 0.3], -Math.PI / 4, () => {
    for (const [a, b] of [[-1, 1], [1, -1]]) k.bar('pad', [a * 0.08, 0.1, 0], [b * 0.08, -0.1, 0], 0.012, { color: '#8a2c24' })
  })
  // Caisses, armoire électrique et câbles au pied du ring
  k.at([-H - 0.62, F, -3.1], 0.04, () => {
    k.slab('steel', 0, 0, 0, 0.7, 1.12, 0.85, { color: '#6d7168', bevel: 0.02 })
    k.box('steel', -0.36, 0.6, 0, 0.02, 0.9, 0.7, { color: '#7b7f74' })
    k.box('dark', -0.38, 0.6, 0.26, 0.03, 0.14, 0.04, { color: '#1c1a18' })
  })
  const box = (x: number, z: number, ry: number, bw: number, h: number, d: number, color: string) =>
    k.at([x, F, z], ry, () => {
      k.slab('crate', 0, 0, 0, bw, h, d, { color, uv: 'fit' })
      k.slab('steel', 0, h, 0, bw + 0.05, 0.05, d + 0.05, { color: '#5a5446' })
      for (const e of [-1, 1]) for (const f of [-1, 1]) k.slab('steel', (e * bw) / 2, 0, (f * d) / 2, 0.06, h, 0.06, { color: '#4a4438' })
      for (const e of [-1, 1]) k.box('steel', (e * bw) / 4, h * 0.72, d / 2 + 0.02, 0.09, 0.14, 0.03, { color: '#8a8270' })
    })
  box(-H - 0.72, -1.75, 0.12, 0.78, 0.62, 0.95, '#7d7256')
  box(-2.2, H + 0.95, 0.06, 1.5, 0.72, 0.85, '#6b6b44')
  box(-2.1, H + 0.92, 0.12, 0.6, 0.78, 0.4, '#6b6b44')
  box(3.75, H + 0.75, -0.1, 1.05, 0.78, 0.75, '#8a7c5c')
  k.pipe('dark', [[-H - 0.5, F + 0.2, -3.6], [-H - 1, F + 0.03, -4.4], [-H - 2, F + 0.03, -3.9], [-H - 2.3, F + 0.03, -5]], 0.025, { color: '#14110f', bend: 0.4 })
  k.pipe('dark', [[3.9, F + 0.4, H + 0.4], [4.6, F + 0.03, H + 1.2], [5.4, F + 0.03, H + 0.9]], 0.025, { color: '#14110f', bend: 0.4 })
}
const MetroRing = () => <Static mats={MATS} build={ringBody} />

// ───────────── Station (repère du ring) ─────────────

const TRENCH = { z0: -9.7, z1: -6.5, y: FLOOR_Y - 0.95 }
/** Quai surélevé de l'arcade, derrière la voie. */
const QUAY = FLOOR_Y + 0.5
const ARC_Z = -12.9
const PILLARS = [-21.2, -14.2, -7.2, -0.2, 6.8, 13.8, 20.8]
const SPRING = 3

function paintFloor({ g, s, m, px, line, rnd }: FloorPen) {
  g.fillStyle = '#6b655b'
  g.fillRect(0, 0, s, s)
  const t = 1.9 * m
  for (let y = 0; y < s; y += t)
    for (let x = 0; x < s; x += t) {
      const v = rnd(-7, 7)
      g.fillStyle = `rgb(${88 + v},${83 + v},${75 + v})`
      g.fillRect(x + 2, y + 2, t - 4, t - 4)
    }
  for (let i = 0; i < 1500; i++) {
    const r = rnd(10, 130)
    const [x, y] = [rnd(0, s), rnd(0, s)]
    const k = g.createRadialGradient(x, y, 0, x, y, r)
    const c = i % 4 ? '26,20,15' : '168,158,140'
    k.addColorStop(0, `rgba(${c},${rnd(0.06, 0.42)})`)
    k.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = k
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  for (let i = 0; i < 170; i++) {
    let [x, y, a] = [rnd(0, s), rnd(0, s), rnd(0, 6.3)]
    g.strokeStyle = `rgba(18,14,11,${rnd(0.4, 0.85)})`
    g.lineWidth = rnd(1, 3)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < rnd(8, 30); k++) {
      a += rnd(-0.6, 0.6)
      x += Math.cos(a) * 14
      y += Math.sin(a) * 14
      g.lineTo(x, y)
    }
    g.stroke()
  }
  // Bande jaune usée le long de la voie
  line([[-22, -6.95], [22, -6.95]], 0.16, '#b08a24')
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(90,82,70,${rnd(0.3, 0.9)})`
    g.fillRect(rnd(0, s), px(-6.95) + rnd(-0.1, 0.1) * m, rnd(2, 14), rnd(1, 5))
  }
  // Papiers et gravats
  for (let i = 0; i < 700; i++) {
    g.save()
    g.translate(rnd(0, s), rnd(0, s))
    g.rotate(rnd(0, 6))
    g.fillStyle = ['#a89f8c', '#57503f', '#8c8270', '#39332c'][i % 4]
    g.fillRect(0, 0, rnd(2, 9), rnd(2, 6))
    g.restore()
  }
}

/** Arcade de brique le long de x, façade vers +z : piliers clairs, arcs à claveaux, mur plein au-dessus. */
function arcade(k: Kit, xs: number[], z: number, y0: number, top: number, o: { tags?: boolean } = {}) {
  const T = 1.1
  for (const [i, x] of xs.entries()) {
    k.slab('brickLight', x, y0, z, 1.25, SPRING - y0, T + 0.15, { uv: 1.5, color: '#b5a68c', ao: 0.35 })
    k.slab('concrete', x, y0, z, 1.5, 0.35, T + 0.4, { uv: 1.5, color: '#8a8172' })
    k.slab('concrete', x, SPRING - 0.1, z, 1.6, 0.32, T + 0.45, { uv: 1.5, color: '#a59a84', bevel: 0.04 })
    if (o.tags) {
      const t = ['tagD', 'tagB', 'tagA', 'tagC'][i % 4]
      k.decal(t, x, y0 + 1.35, z + T / 2 + 0.09, 1.25, 1.35)
      k.decal(['tagC', 'tagD', 'tagB', 'tagA'][i % 4], x + 0.64, y0 + 1.5, z, 1, 1.1, { ry: Math.PI / 2 })
      k.decal(['tagA', 'tagC', 'tagD', 'tagB'][i % 4], x - 0.64, y0 + 1.2, z, 1, 1.1, { ry: -Math.PI / 2 })
    }
    // Applique allumée
    k.bar('steel', [x, SPRING - 0.5, z + T / 2], [x, SPRING - 0.42, z + T / 2 + 0.3], 0.025, { color: '#3a332c' })
    k.cyl('steel', x, SPRING - 0.46, z + T / 2 + 0.32, 0.15, 0.12, { r2: 0.05, color: '#4a4238' })
    k.sphere('bulb', x, SPRING - 0.6, z + T / 2 + 0.32, 0.085, { seg: 10 })
    // Nervure d'acier rivetée qui monte vers la voûte
    const rib: V3[] = []
    for (let j = 0; j <= 7; j++) {
      const a = (j / 7) * 1.25
      rib.push([x, SPRING + 0.3 + Math.sin(a) * (top - SPRING) * 1.02, z + T / 2 + 0.15 + (1 - Math.cos(a)) * 5.2])
    }
    for (let j = 0; j < 7; j++) {
      k.bar('steel', rib[j], rib[j + 1], 0.2, { square: true, color: IRON, uv: 1 })
      k.sphere('steel', rib[j][0] + 0.2, rib[j][1], rib[j][2] + 0.1, 0.045, { seg: 6, color: '#5a5046' })
    }
  }
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [xs[i] + 0.62, xs[i + 1] - 0.62]
    const c = (a + b) / 2
    const r = (b - a) / 2
    const rise = Math.min(r, 2.75)
    // Mur percé d'un arc
    const N = 16
    const sh = new THREE.Shape()
    sh.moveTo(xs[i] - c, SPRING + 0.2)
    sh.lineTo(-r, SPRING + 0.2)
    for (let j = 0; j <= N; j++) sh.lineTo(-Math.cos((j / N) * Math.PI) * r, SPRING + 0.2 + Math.sin((j / N) * Math.PI) * rise)
    sh.lineTo(xs[i + 1] - c, SPRING + 0.2)
    sh.lineTo(xs[i + 1] - c, top)
    sh.lineTo(xs[i] - c, top)
    k.add('brick', new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 1 }), [c, 0, z - T / 2], { uv: 2.4, color: '#a08e7c' })
    // Claveaux
    for (let j = 0; j < 22; j++) {
      const q = ((j + 0.5) / 22) * Math.PI
      k.box('brick', c - Math.cos(q) * (r + 0.2), SPRING + 0.2 + Math.sin(q) * (rise + 0.2), z + T / 2 + 0.03, 0.4, 0.46, 0.12, { uv: 1.1, color: j % 2 ? '#8a6a56' : '#a07c64', rz: Math.atan2(Math.sin(q) * r, -Math.cos(q) * rise) })
    }
  }
}

/** Grille de quai : lisses et barreaux. */
function bars(k: Kit, a: V3, b: V3, h = 1.05) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.round(L / 0.2)
  const at = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + y, a[2] + (b[2] - a[2]) * t]
  for (const y of [0.12, h - 0.12, h]) k.bar('steel', at(0, y), at(1, y), y === h ? 0.035 : 0.022, { square: true, color: '#5a4436' })
  for (let i = 0; i <= n; i++) {
    const post = i % 9 === 0 || i === n
    k.bar('steel', at(i / n, post ? 0 : 0.12), at(i / n, post ? h + 0.06 : h - 0.1), post ? 0.035 : 0.013, { square: true, color: post ? '#4a382d' : '#604a3b' })
  }
}

/** Voiture de métro le long de x, nez en x0 vers −x, longueur L ; plancher de caisse à y. */
function car(k: Kit, x0: number, L: number, z: number, y: number, nose: boolean) {
  const W = 2.75
  const hb = 2.35
  for (const s of [-1, 1]) {
    const n = Math.round(L / 3.6)
    for (let i = 0; i < n; i++) k.box('car', x0 + ((i + 0.5) * L) / n, y + hb / 2, z + (s * W) / 2, L / n, hb, 0.08, { uv: 'fit', color: '#b8b2a4' })
    k.box('steel', x0 + L / 2, y - 0.1, z + s * (W / 2 - 0.04), L, 0.22, 0.14, { color: '#4a3a2e', uv: 1.4 })
  }
  // Toit bombé
  const pts: [number, number][] = []
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI
    pts.push([-Math.cos(a) * (W / 2 + 0.05), y + hb + Math.pow(Math.sin(a), 0.7) * 0.55])
  }
  for (let i = 0; i < 12; i++) {
    const [p, q] = [pts[i], pts[i + 1]]
    const g = new THREE.PlaneGeometry(L, Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.02)
    k.add('roofing', g.rotateX(-Math.PI / 2 + 0).rotateX(Math.atan2(-(q[1] - p[1]), q[0] - p[0])), [x0 + L / 2, (p[1] + q[1]) / 2, z + (p[0] + q[0]) / 2], { uv: 1.8, color: '#8a6a54' })
  }
  for (let x = x0 + 2; x < x0 + L - 1; x += 3.4) k.slab('steel', x, y + hb + 0.5, z, 1.4, 0.14, 0.8, { color: '#6a5444', bevel: 0.03 })
  k.slab('dark', x0 + L / 2, y - 0.75, z, L - 0.8, 0.7, W - 0.7, { color: '#14110f' })
  for (const bx of [x0 + 1.8, x0 + L - 1.8])
    for (const d of [-0.75, 0.75]) for (const s of [-1, 1]) k.cyl('steel', bx + d, y - 0.55, z + s * 0.85, 0.38, 0.14, { rx: Math.PI / 2, color: '#3a322b', seg: 16 })
  if (!nose) return
  // Face avant : montants, vitres, porte, phares, girouette
  k.at([x0, y, z], -Math.PI / 2, () => {
    const c = '#a0937e'
    k.slab('steel', 0, -0.1, -0.05, W, hb + 0.2, 0.14, { color: c, uv: 1.6, bevel: 0.04 })
    for (let i = 0; i < 25; i++) {
      const u = -1 + (i + 0.5) / 12.5
      k.slab('steel', u * (W / 2) * 0.98, hb, -0.05, W / 25 + 0.01, 0.06 + 0.5 * Math.pow(Math.max(0, 1 - u * u), 0.4), 0.13, { color: '#9a7a62' })
    }
    for (const s of [-1, 1]) {
      k.box('steel', s * 0.88, 1.42, 0.03, 0.8, 0.94, 0.06, { color: '#5a5044', bevel: 0.03 })
      k.box('glassDark', s * 0.88, 1.42, 0.06, 0.66, 0.8, 0.03)
      k.cyl('steel', s * 0.95, 0.42, 0.05, 0.2, 0.08, { rx: Math.PI / 2, color: '#6a5c4c', seg: 16 })
      k.cyl('head', s * 0.95, 0.42, 0.1, 0.13, 0.03, { rx: Math.PI / 2, seg: 14 })
      k.sphere('tail', s * 1.12, 2.12, 0.05, 0.07, { seg: 8 })
      k.bar('steel', [s * 0.46, 0.2, 0.1], [s * 0.46, 1.9, 0.1], 0.025, { color: '#c0b49c' })
    }
    k.box('steel', 0, 1.02, 0.03, 0.78, 2, 0.06, { color: '#7e725f', bevel: 0.02 })
    k.box('glassDark', 0, 1.46, 0.065, 0.5, 0.76, 0.03)
    k.box('dark', 0, 2.2, 0.04, 1.3, 0.28, 0.06, { color: '#17140f' })
    k.box('bulb', 0, 2.2, 0.075, 1.1, 0.14, 0.01, { color: '#b87a3c' })
    k.slab('steel', 0, -0.5, 0.1, W - 0.3, 0.38, 0.3, { color: '#4a3a2e', bevel: 0.04 })
    k.box('steel', 0, -0.35, 0.36, 0.34, 0.26, 0.4, { color: '#3a322b' })
    for (let i = -3; i <= 3; i++) k.bar('steel', [i * 0.3, -0.55, 0.26], [i * 0.36, -0.95, 0.34], 0.03, { color: '#4a3a2e', square: true })
  })
}

/** Voie : ballast, traverses, rails. */
function track(k: Kit, x0: number, x1: number, z: number, y: number) {
  const R = rng(61)
  for (let x = x0; x < x1; x += 0.78) k.slab('wood', x, y, z, 0.26, 0.12, 2.5, { color: ['#4a3a2c', '#54432f', '#3c2f25'][Math.floor(R() * 3)], uv: 1 })
  for (const s of [-1, 1]) {
    k.box('steel', (x0 + x1) / 2, y + 0.2, z + s * 0.75, x1 - x0, 0.07, 0.09, { color: '#8a7a68' })
    k.box('steel', (x0 + x1) / 2, y + 0.13, z + s * 0.75, x1 - x0, 0.1, 0.03, { color: '#5a4636' })
  }
  for (let i = 0; i < 260; i++) {
    const r = 0.06 + R() * 0.12
    k.add('concrete', new THREE.IcosahedronGeometry(r, 0), [x0 + R() * (x1 - x0), y + 0.03, z + (R() - 0.5) * 2.9], { color: ['#5a5348', '#453f36', '#6e6658'][i % 3] })
  }
}

/** Poteau composé riveté. */
function column(k: Kit, x: number, z: number, y0: number, y1: number) {
  for (const e of [-1, 1]) k.slab('steel', x + e * 0.3, y0, z, 0.1, y1 - y0, 0.62, { color: IRON, uv: 1.3 })
  k.slab('steel', x, y0, z, 0.56, y1 - y0, 0.14, { color: '#332e29', uv: 1.3 })
  k.slab('steel', x, y0, z, 1.05, 0.5, 1.05, { color: '#4a4037', bevel: 0.05 })
  for (let y = y0 + 0.8; y < y1; y += 0.42) for (const e of [-1, 1]) for (const f of [-1, 1]) k.sphere('steel', x + e * 0.36, y, z + f * 0.2, 0.04, { seg: 6, color: '#61554a' })
}

function station(k: Kit) {
  const { y, z0, z1 } = TRENCH
  // Fosse de la voie, muret du quai
  k.slab('concrete', 0, y - 0.2, (z0 + z1) / 2, 44, 0.2, z1 - z0, { uv: 3, color: '#4a443b' })
  k.box('concrete', 0, (y + FLOOR_Y) / 2, z1 + 0.06, 44, FLOOR_Y - y, 0.12, { uv: 2, color: '#6a6256' })
  k.slab('concrete', 0, FLOOR_Y - 0.14, z1 + 0.1, 44, 0.155, 0.36, { uv: 2, color: '#8e8678', bevel: 0.02 })
  track(k, -21.5, 21.5, (z0 + z1) / 2, y)
  k.slab('concrete', 0, y, z0 - 4.6, 44, QUAY - y, 9.2, { uv: 2.6, color: '#7a7264' })
  k.slab('concrete', 0, QUAY - 0.12, z0 - 0.1, 44, 0.16, 0.5, { uv: 2, color: '#989080', bevel: 0.03 })
  k.bar('steel', [-21, y + 0.55, z0 + 0.06], [21, y + 0.55, z0 + 0.06], 0.05, { color: RUST })
  for (const x of [-4.6, 8]) for (let i = 0; i < 4; i++) k.bar('steel', [x - 0.25, y + 0.2 + i * 0.36, z0 + 0.12], [x + 0.25, y + 0.2 + i * 0.36, z0 + 0.12], 0.02, { color: '#8a6a50' })
  // Arcade du quai, seconde voie et sa rame
  arcade(k, PILLARS, ARC_Z, QUAY, 12.6, { tags: true })
  for (let i = 0; i < PILLARS.length - 1; i++) bars(k, [PILLARS[i] + 0.7, QUAY, ARC_Z + 0.4], [PILLARS[i + 1] - 0.7, QUAY, ARC_Z + 0.4])
  car(k, -20, 11.4, -19.2, QUAY + 0.12, false)
  car(k, -8.3, 11.4, -19.2, QUAY + 0.12, false)
  k.slab('brick', 0, QUAY - 1, -22, 44, 13.6, 0.5, { uv: 2.4, color: '#6f6052' })
  k.slab('brickLight', 13, QUAY, -18.2, 17, 4, 0.5, { uv: 1.6, color: '#9a8c74' })
  k.decal('poster', 9.2, QUAY + 2, -17.92, 1.1, 1.6)
  k.decal('poster', 11.4, QUAY + 1.9, -17.92, 1, 1.4, { rz: 0.03 })
  k.decal('tagB', 14.4, QUAY + 1.8, -17.9, 3, 2.2)
  k.decal('tagA', 6.4, QUAY + 1.5, -17.9, 2.4, 1.8)
  // Tuyaux et câbles le long du mur
  for (const [py, r, c] of [[7.3, 0.13, RUST], [7.65, 0.09, '#4a4038'], [6.95, 0.06, '#6a4c3a']] as const) k.bar('steel', [-21, py, ARC_Z + 0.82], [21, py, ARC_Z + 0.82], r, { color: c, uv: 1.2 })
  // Panneaux suspendus et projecteurs de l'arcade
  for (const [m, x] of [['signA', 1.4], ['signB', 8.6], ['signC', -5.4]] as const) {
    const sw = m === 'signC' ? 2.6 : 1.7
    k.box('dark', x, 4.35, ARC_Z + 1.1, sw + 0.1, 0.56, 0.14, { color: '#15130f' })
    k.box(m, x, 4.35, ARC_Z + 1.18, sw, 0.48, 0.02, { uv: 'fit' })
    for (const e of [-1, 1]) k.bar('steel', [x + e * 0.6, 4.6, ARC_Z + 1.1], [x + e * 0.6, 7, ARC_Z + 0.9], 0.018, { color: '#2a2520' })
  }
  for (const x of SPOTS) {
    k.bar('steel', [x, 6.9, ARC_Z + 0.8], [x, 6.2, ARC_Z + 1.2], 0.03, { color: '#2a2520' })
    k.cyl('dark', x, 6.1, ARC_Z + 1.35, 0.16, 0.4, { r2: 0.2, rx: 0.9, color: '#23201c', seg: 12 })
    k.sphere('head', x, 5.98, ARC_Z + 1.52, 0.13, { seg: 10 })
  }
  // Rame arrêtée au fond de la voie
  car(k, 14.2, 12, (z0 + z1) / 2, FLOOR_Y + 0.02, true)
  // Charpente rivetée du côté droit : poteaux, poutres, goussets, verrière noire
  const X = 13.2
  for (const z of [-11.2, 4.4, 19]) column(k, X, z, FLOOR_Y, 12.6)
  for (const [gy, h] of [[5.5, 0.66], [9.4, 0.5]] as const) {
    for (const e of [-1, 1]) k.box('steel', X, gy + (e * h) / 2, 4, 0.56, 0.09, 31, { color: IRON, uv: 1.4 })
    k.box('steel', X, gy, 4, 0.1, h, 31, { color: '#352f29', uv: 1.4 })
    for (let z = -10.5; z < 19; z += 0.62) k.sphere('steel', X - 0.08, gy - h * 0.3, z, 0.045, { seg: 6, color: '#61554a' })
  }
  for (const [a, b] of [[-11.2, 4.4], [4.4, 19]])
    for (const [p, d] of [[a, 1], [b, -1]]) {
      for (let i = 0; i < 6; i++) {
        const q = (t: number): V3 => [X, 2.6 + Math.sin(t * 1.57) * 2.6, p + d * (0.3 + (1 - Math.cos(t * 1.57)) * 2.2)]
        k.bar('steel', q(i / 6), q((i + 1) / 6), 0.1, { square: true, color: IRON })
      }
      k.torus('steel', X, 4.55, p + d * 0.85, 0.36, 0.05, { ry: Math.PI / 2, color: IRON, seg: 16 })
    }
  for (let z = -10; z < 18; z += 3.8) {
    k.bar('steel', [X, 5.8, z], [X, 9.2, z + 1.9], 0.07, { square: true, color: IRON })
    k.bar('steel', [X, 9.2, z + 1.9], [X, 5.8, z + 3.8], 0.07, { square: true, color: IRON })
  }
  k.box('night', X + 1, 7.6, 4, 0.05, 3.4, 30)
  for (const [py, r, c] of [[6.25, 0.17, '#6a3c2c'], [6.7, 0.1, '#4a4038']] as const) k.bar('steel', [X - 0.5, py, -11], [X - 0.5, py, 19], r, { color: c, uv: 1.2 })
  // Quai droit, grilles, mur du fond
  k.slab('concrete', X + 4.4, FLOOR_Y, 6.6, 10.4, 0.36, 25.6, { uv: 2.6, color: '#7d7566' })
  bars(k, [X - 0.6, FLOOR_Y + 0.36, -5.6], [X - 0.6, FLOOR_Y + 0.36, 3.8])
  bars(k, [X - 0.6, FLOOR_Y + 0.36, 5], [X - 0.6, FLOOR_Y + 0.36, 13])
  bars(k, [X - 0.6, FLOOR_Y + 0.36, -5.6], [X + 1.6, FLOOR_Y + 0.36, -5.9])
  k.at([20.6, 0, 4], -Math.PI / 2, () => arcade(k, [-16.4, -9.4, -2.4, 4.6, 11.6], 0, FLOOR_Y + 0.3, 12.6, { tags: true }))
  k.slab('brick', 22.4, FLOOR_Y, 4, 0.5, 13.7, 34, { uv: 2.4, color: '#5a4d42' })
  k.slab('brick', 17.6, FLOOR_Y, -12.6, 9, 13.7, 0.8, { uv: 2.4, color: '#6f6052' })
  // Grilles du premier plan, bancs
  bars(k, [-8, FLOOR_Y, -5.4], [-8, FLOOR_Y, 4.4])
  bars(k, [-8, FLOOR_Y, 4.4], [-9.6, FLOOR_Y, 7.4])
  bars(k, [-4.4, FLOOR_Y, 8], [11.4, FLOOR_Y, 8])
  bars(k, [-4.4, FLOOR_Y, 8], [-7.4, FLOOR_Y, 9.6])
  for (const [x, z, ry] of [[-10.6, 2, Math.PI / 2], [1.4, 10.8, 0]] as const)
    k.at([x, FLOOR_Y, z], ry, () => {
      for (let i = 0; i < 4; i++) k.slab('wood', 0, 0.44, -0.21 + i * 0.14, 2.6, 0.05, 0.12, { color: i % 2 ? '#7a5a3c' : '#8a6844', uv: 1 })
      for (const e of [-1, 1]) for (const f of [-1, 1]) k.bar('steel', [e * 1.1, 0, f * 0.2], [e * 1.1, 0.44, f * 0.16], 0.025, { color: '#2a2520' })
    })
  // Barrières mobiles et banc près de la rame
  for (const [a, b] of [[[8.1, 4.4], [8.9, 2.5]], [[9, 5.4], [11.2, 5.9]], [[8.8, -5.6], [10.4, -4.6]]] as [number, number][][]) {
    const n = 11
    k.pipe('steel', [[a[0], FLOOR_Y, a[1]], [a[0], FLOOR_Y + 1.1, a[1]], [b[0], FLOOR_Y + 1.1, b[1]], [b[0], FLOOR_Y, b[1]]], 0.026, { color: '#9a968c', bend: 0.14 })
    k.bar('steel', [a[0], FLOOR_Y + 0.22, a[1]], [b[0], FLOOR_Y + 0.22, b[1]], 0.02, { color: '#9a968c' })
    for (let i = 1; i < n; i++) k.bar('steel', [a[0] + ((b[0] - a[0]) * i) / n, FLOOR_Y + 0.22, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * i) / n, FLOOR_Y + 1.08, a[1] + ((b[1] - a[1]) * i) / n], 0.011, { color: '#8a867c', seg: 5 })
  }
  k.slab('wood', 10.6, FLOOR_Y + 0.4, -2.4, 0.5, 0.08, 2.6, { color: '#6a4c34' })
  for (const z of [-3.4, -1.4]) k.slab('wood', 10.6, FLOOR_Y, z, 0.4, 0.4, 0.1, { color: '#4a3626' })
  // Derrière la caméra : arcade et mur, filmés pendant les entrées
  k.at([-19.5, 0, 4], Math.PI / 2, () => arcade(k, [-18.2, -11.2, -4.2, 2.8, 9.8, 16.8], 0, FLOOR_Y, 12.6, { tags: true }))
  k.slab('brick', -23, FLOOR_Y - 1, 2, 0.5, 14.7, 46, { uv: 2.4, color: '#5a4d42' })
  k.at([0, 0, 21], Math.PI, () => arcade(k, PILLARS, 0, FLOOR_Y, 12.6, { tags: true }))
  k.slab('brick', 0, FLOOR_Y, 24.4, 46, 13.7, 0.5, { uv: 2.4, color: '#5a4d42' })
  // Voûte
  k.slab('brick', 0, 12.6, 1, 46, 0.3, 47, { uv: 3, color: '#3e342c' })
  for (const x of PILLARS) k.box('steel', x, 12.35, 1, 0.4, 0.5, 44, { color: '#2c2723', uv: 1.6 })
}
const SPOTS = [-3.3, 3.3]

// ───────────── Lampes, étincelles ─────────────

/** Suspensions du plan large, repère du monde : position et taille. */
const LAMPS: [number, number, number, number][] = [
  [0, 5.95, 0, 1.15],
  [-5.2, 6.3, -5.4, 1],
  [5.6, 6.1, -5, 1],
  [10.6, 6.4, -3.6, 0.9],
  [2, 7.2, -11, 0.9],
]
function lamps(k: Kit) {
  for (const [x, y, z, s] of LAMPS) {
    k.cyl('steel', x, y, z, 0.62 * s, 0.34 * s, { r2: 0.2 * s, color: '#4a453c', seg: 22, open: true })
    k.cyl('steel', x, y + 0.28 * s, z, 0.2 * s, 0.26 * s, { r2: 0.1 * s, color: '#3a352e', seg: 14 })
    k.torus('steel', x, y - 0.17 * s, z, 0.62 * s, 0.03 * s, { rx: Math.PI / 2, color: '#6a6254', seg: 24 })
    k.sphere('bulb', x, y - 0.12 * s, z, 0.3 * s, { seg: 14, sy: 0.75 })
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4
      k.bar('steel', [x - Math.cos(a) * 0.6 * s, y - 0.2 * s, z - Math.sin(a) * 0.6 * s], [x + Math.cos(a) * 0.6 * s, y - 0.2 * s, z + Math.sin(a) * 0.6 * s], 0.014, { color: '#2c2822' })
    }
    for (let i = 0; i < 12; i++) k.torus('steel', x, y + 0.5 * s + i * 0.16, z, 0.06, 0.016, { color: '#2c2822', ry: i % 2 ? Math.PI / 2 : 0, seg: 8 })
    k.bar('dark', [x, y + 2.3, z], [x, y + 16, z], 0.02, { color: '#14110f' })
  }
}

/** Gerbes d'étincelles de câbles dénudés : elles jaillissent par à-coups et retombent. */
function Sparks({ at }: { at: V3[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 26
  const list = useMemo(() => {
    const R = rng(37)
    return at.flatMap((p, c) => Array.from({ length: N }, () => ({ p, c, a: R() * 6.28, v: 0.7 + R() * 2, up: 1 + R() * 2.4, d: R() * 0.25 })))
  }, [at])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    list.forEach((s, i) => {
      // Une gerbe toutes les 2,2 s par câble, décalées entre elles
      const t = ((clock.elapsedTime + s.c * 0.9) % 2.2) - s.d
      const on = t > 0 && t < 0.75
      const y = s.up * t - 4.6 * t * t
      o.position.set(s.p[0] + Math.cos(s.a) * s.v * t, Math.max(FLOOR_Y + 0.02, s.p[1] + y), s.p[2] + Math.sin(s.a) * s.v * t)
      o.rotation.set(0, -s.a, Math.atan2(s.up - 9.2 * t, s.v))
      o.scale.set(on ? 1 - t : 0, on ? 1 : 0, on ? 1 : 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length]} frustumCulled={false}>
      <boxGeometry args={[0.13, 0.016, 0.016]} />
      <meshBasicMaterial color={[3.4, 1.7, 0.6]} toneMapped={false} fog={false} />
    </instancedMesh>
  )
}

/** Poussière en suspension dans la lumière de la lampe centrale. */
function Dust() {
  const ref = useRef<THREE.Points>(null)
  const geo = useMemo(() => {
    const R = rng(19)
    const p = new Float32Array(260 * 3)
    for (let i = 0; i < 260; i++) p.set([(R() - 0.5) * 18, R() * 6.5, (R() - 0.7) * 14], i * 3)
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3))
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current?.position.set(Math.sin(t * 0.11) * 0.7, Math.sin(t * 0.17) * 0.35, Math.cos(t * 0.09) * 0.6)
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#ffe6b8" size={0.035} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

const SHIRTS = ['#4a4640', '#5c3a34', '#3c4650', '#6a5a44', '#2e2c2a', '#4c5a48', '#7a6a54', '#54384a', '#3a3f46', '#8a7c66']
const PANTS = ['#23262c', '#2c3038', '#33302a', '#1e1f22', '#3a4250']
const onSpot = ([x, z]: [number, number], y: number): V3 => [x, y, z]
const BEAMS = [
  { from: [0, 5.8, 0] as V3, to: [0, -0.6, 0] as V3, r: 4.6, color: '#ffe6b4' },
  { from: [-5.2, 6.1, -5.4] as V3, to: [-5.2, -0.6, -5.4] as V3, r: 2.6, color: '#ffd89a' },
  { from: [5.6, 5.9, -5] as V3, to: [5.6, -0.6, -5] as V3, r: 2.6, color: '#ffd89a' },
  { from: [10.6, 6.2, -3.6] as V3, to: [10.6, -0.6, -3.6] as V3, r: 2.4, color: '#ffd89a' },
]
const WALL_BEAMS = SPOTS.map((x) => ({ from: onSpot(w(x, ARC_Z + 1.55), 5.95), to: onSpot(w(x + 2.6, ARC_Z + 7.5), FLOOR_Y), r: 1.7, color: '#f2efe2', sway: 0.02 }))
const SPARKS: V3[] = [onSpot(w(-H - 2.3, -5), FLOOR_Y + 0.1), onSpot(w(5.4, H + 0.9), FLOOR_Y + 0.1), onSpot(w(14.4, -6.6), 2.4)]
const SMOKE: V3[] = [[15, -9.4], [17, -7], [20, -8], [13, -11], [4, -11.4], [-6, -10.6]].map(([x, z]) => onSpot(w(x, z), 1.2))

function MetroEnv({ fx }: { fx: ArenaFx }) {
  const hype = useHype()
  const fans = useMemo<Fan[]>(() => {
    const R = rng(29)
    const out: Fan[] = []
    const add = (rx: number, rz: number, y: number) => {
      const [x, z] = w(rx + (R() - 0.5) * 0.24, rz + (R() - 0.5) * 0.24)
      out.push({ x, y, z, rot: Math.atan2(-x, -z) + (R() - 0.5) * 0.5, up: R() < 0.32, s: 0.92 + R() * 0.16 })
    }
    // Quai de l'arcade, entre les piliers
    for (let i = 0; i < PILLARS.length - 1; i++)
      for (let r = 0; r < 4; r++)
        for (let x = PILLARS[i] + 1.1; x < PILLARS[i + 1] - 0.9; x += 0.62) if (R() > 0.2 + r * 0.06) add(x, ARC_Z - 0.2 - r * 0.72, QUAY)
    // Quai droit
    for (let r = 0; r < 4; r++) for (let z = -5.2; z < 13; z += 0.62) if (Math.abs(z - 4.4) > 0.8 && R() > 0.18 + r * 0.08) add(13.3 + r * 0.74, z, FLOOR_Y + 0.36)
    // Premier plan, derrière les grilles
    for (let r = 0; r < 3; r++) {
      for (let z = -5; z < 5; z += 0.78) if (R() > 0.16 + r * 0.22 && !(r === 2 && z > 0.4 && z < 3.6)) add(-8.7 - r * 0.95, z, FLOOR_Y)
      for (let x = -3.6; x < 11; x += 0.78) if (R() > 0.16 + r * 0.22 && !(r === 2 && x > -0.2 && x < 3)) add(x, 8.7 + r * 0.95, FLOOR_Y)
    }
    // Gardiens près des barrières, spectateurs sur le banc
    for (const [x, z] of [[9.4, 3.8], [10, 3], [10.4, 4.6]]) add(x, z, FLOOR_Y)
    for (const z of [-3.3, -2.5, -1.7]) add(10.6, z, FLOOR_Y - 0.36)
    add(9.6, -4, FLOOR_Y)
    // Galeries derrière la caméra
    for (let x = -14; x < 14; x += 0.9) if (R() > 0.3) add(x, 19.4 + R() * 1.6, FLOOR_Y)
    for (let z = -6; z < 15; z += 0.9) if (R() > 0.3) add(-18 - R() * 1.6, z, FLOOR_Y)
    return out
  }, [])
  const wall = useMemo<V3[]>(() => [...PILLARS.slice(1, 6).map((x) => onSpot(w(x, ARC_Z + 0.9), SPRING - 0.6)), ...SPOTS.map((x) => onSpot(w(x, ARC_Z + 1.6), 5.95))], [])
  const high = useMemo<V3[]>(() => LAMPS.map(([x, y, z, s]) => [x, y - 0.15 * s, z]), [])
  const heads = useMemo<V3[]>(() => [-0.95, 0.95].map((d) => onSpot(w(14, (TRENCH.z0 + TRENCH.z1) / 2 + d), FLOOR_Y + 0.44)), [])
  const arc = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    // Éclair bref des étincelles
    const l = arc.current
    if (!l) return
    const t = clock.elapsedTime % 2.2
    l.userData.full = t < 0.35 ? 16 * (1 - t / 0.35) * (0.6 + 0.4 * Math.sin(t * 90)) : 0
    l.intensity = l.userData.full
  })
  return (
    <>
      <color attach="background" args={[DARK]} />
      <fog attach="fog" args={['#1a1611', 24, 74]} />
      <Dim fx={fx}>
        <hemisphereLight args={['#b8a98c', '#3a2f26', 0.95]} />
        <KeyLight from={[1.5, 15, 5]} color="#ffe9c4" intensity={1.9} range={15} />
        <directionalLight position={[-4, 8, -13]} intensity={0.9} color="#d8dcd0" />
        <pointLight position={onSpot(w(-3.7, -11), 4.4)} color="#ffcf8a" intensity={60} distance={15} decay={1.6} />
        <pointLight position={onSpot(w(4.5, -11), 4.4)} color="#ffcf8a" intensity={60} distance={15} decay={1.6} />
        <pointLight position={onSpot(w(11.4, 0), 4.6)} color="#ffcf8a" intensity={55} distance={14} decay={1.6} />
        <pointLight position={onSpot(w(11.5, -8), 1)} color="#fff0cc" intensity={16} distance={9} decay={1.6} />
        <pointLight position={onSpot(w(-11, -17), 3.6)} color="#ffc070" intensity={30} distance={13} decay={1.6} />
        <pointLight position={onSpot(w(17, 5), 4.2)} color="#ffcf8a" intensity={70} distance={16} decay={1.6} />
        <pointLight position={onSpot(w(-11.5, 12.5), 5)} color="#ffd29a" intensity={130} distance={26} decay={1.5} />
        <pointLight ref={arc} position={SPARKS[0]} color="#ffb060" intensity={0} distance={7} decay={1.6} />
      </Dim>
      <Environment resolution={128} environmentIntensity={0.4}>
        <Lightformer form="circle" intensity={3.4} color="#ffe2b0" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={4} />
        <Lightformer form="rect" intensity={1.2} color="#ffc98a" position={[-6, 3, -4]} scale={[8, 1.5, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1} color="#c8d4e0" position={[6, 3, -4]} scale={[8, 1.5, 1]} target={[0, 0, 0]} />
      </Environment>
      <group rotation-y={RING_ROT}>
        <Floor half={22} area={[-22, TRENCH.z1, 22, 22]} res={4096} paint={paintFloor} y={FLOOR_Y} rough={0.9} bump={0.8} />
        <Static mats={MATS} build={station} shadow={false} />
      </group>
      <Lift fx={fx} rest={7}>
        <Static mats={MATS} build={lamps} shadow={false} />
        <Glows at={high} color="#ffd58c" size={2.8} opacity={0.6} />
        <Beams list={BEAMS} opacity={0.1} />
      </Lift>
      <Beams list={WALL_BEAMS} opacity={0.26} />
      <Glows at={wall} color="#ffcf86" size={1.7} opacity={0.55} />
      <Glows at={heads} color="#fff0c8" size={1.5} opacity={0.7} />
      <Puffs at={SMOKE} color="#8a7c68" size={5} opacity={0.14} rise={2.6} life={9} />
      <Sparks at={SPARKS} />
      <Dust />
      <Fans list={fans} energy={() => hype.current} calm={0.2} shirts={SHIRTS} pants={PANTS} dim={0.85} mute={0.2} />
    </>
  )
}

export const METRO: ArenaScene = {
  Env: MetroEnv,
  ring: {
    mat: metroMat,
    ropes: ROPES.map((y) => ({ y, color: '#b3a68c' })),
    ropeR: 0.036,
    ropePaint: (g, s) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, s, s)
      g.strokeStyle = 'rgba(40,30,20,0.6)'
      g.lineWidth = s * 0.14
      for (let i = -1; i < 4; i++) {
        g.beginPath()
        g.moveTo(0, i * s * 0.34)
        g.lineTo(s, (i + 1) * s * 0.34)
        g.stroke()
      }
    },
    ties: '#3a342d',
    Body: MetroRing,
  },
  envIntensity: 0.4,
  bloom: 0.7,
  vignette: 0.7,
  wide: { pos: [0, 9, 21.9], look: [0, 1.33, 0], fov: 34 },
}
