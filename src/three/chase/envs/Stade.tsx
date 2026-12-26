/**
 * Stade WCT : modules de parkour sur un damier bleu et noir, passerelle à garde-corps rouges, truss central ;
 * gradins pleins sur les quatre côtés, rubans LED, cube vidéo et pont de projecteurs.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { canvasTex, rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { concrete, grating, hazard, metal, plywood, speck, stripes } from '../../commun/paint'
import { BASE_MATS, bothSides, bounds, drawObstacles, plyRamp, stairs } from '../../commun/props'
import { rigStade, Rope } from '../rigs'
import { Fans, Floor, KeyLight, type Fan, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'

const ARENA = chaseArenaOf('stade')
const RED = '#c23a36'
const LEG = '#4a4f58'
const PINK = '#e0338f'
const CYAN = '#18b7c8'

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  ply: { paint: plywood('#b8905c'), bump: 0.6, rough: 0.6 },
  dark: { rough: 0.9 },
  panel: {
    paint: (g, s) => {
      plywood('#3a3232', { panels: 3 })(g, s)
      const w = s * 0.055
      stripes(g, 0, 0, s, w)
      stripes(g, 0, s - w, s, w)
      for (const x of [0, s - w]) {
        g.save()
        g.translate(x + w, 0)
        g.rotate(Math.PI / 2)
        stripes(g, 0, 0, s, w)
        g.restore()
      }
    },
    bump: 0.6,
    rough: 0.6,
  },
  hazTop: { paint: hazard, bump: 0.4, rough: 0.6 },
  grating: { paint: grating, size: 256, alpha: true, double: true, rough: 0.5, metal: 0.4 },
  seat: { rough: 0.7 },
  slab: { paint: concrete('#8f939b'), bump: 0.6, rough: 0.9 },
  spot: { emissive: '#f2f6ff', glow: 3.4, rough: 0.4 },
  alu: { paint: metal(0), size: 256, rough: 0.4, metal: 0.35 },
}

/** Tapis : bordure noire, damier bleu, carrés sombres, lignes blanches, « WCT ». */
function paintMat({ g, s, m, px, rect, line, rnd }: FloorPen) {
  g.fillStyle = '#26272c'
  g.fillRect(0, 0, s, s)
  const R = rng(13)
  const t = 1.5
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      const x = -7.5 + i * t
      const z = -7.5 + j * t
      const dark = (i > 3 && i < 8 && j < 8 && j > 5) || (j > 3 && j < 8 && i < 8 && i > 5)
      const v = R()
      g.fillStyle = dark ? (v < 0.75 ? '#33343c' : '#2b2f45') : v < 0.36 ? '#2c6ea8' : v < 0.66 ? '#2a5488' : v < 0.88 ? '#2b3f6e' : '#3f86b8'
      rect(x, z, x + t, z + t)
    }
  // Joints des dalles
  g.strokeStyle = 'rgba(8,10,16,0.45)'
  g.lineWidth = 2
  for (let v = -10.5; v <= 10.5; v += 0.75) {
    g.beginPath()
    g.moveTo(px(v), 0)
    g.lineTo(px(v), s)
    g.moveTo(0, px(v))
    g.lineTo(s, px(v))
    g.stroke()
  }
  const W = 'rgba(206,212,222,0.9)'
  line([[-7.5, -7.5], [7.5, -7.5], [7.5, 7.5], [-7.5, 7.5]], 0.11, W, true)
  line([[-7.5, 3], [7.5, 3]], 0.07, 'rgba(240,244,250,0.75)')
  line([[3, -7.5], [3, 7.5]], 0.07, 'rgba(240,244,250,0.75)')
  g.strokeStyle = W
  g.lineWidth = 0.07 * m
  g.beginPath()
  g.arc(px(7.5), px(7.5), 0.5 * m, Math.PI, Math.PI * 1.5)
  g.stroke()
  // Lettrage de la bordure, lisible depuis la caméra
  const text = (str: string, x: number, z: number, size: number, rot: number, color: string, font = 'italic 900') => {
    g.save()
    g.translate(px(x), px(z))
    g.rotate(rot)
    g.fillStyle = color
    g.font = `${font} ${size * m}px "Arial Black", Impact, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(str, 0, 0)
    g.restore()
  }
  text('WCT', 2.2, 8.75, 1.35, 0, 'rgba(196,202,212,0.9)')
  text('WCT', 8.75, 2.2, 1.35, -Math.PI / 2, 'rgba(196,202,212,0.9)')
  for (const [x, z, r] of [[-4.2, 8.75, 0], [8.75, -4.2, -Math.PI / 2]] as const) text('ARCADE PARTY', x, z, 0.46, r, 'rgba(186,192,204,0.8)', '800')
  text('★', 6, 8.8, 0.8, 0, 'rgba(224,51,143,0.85)')
  text('★', 8.8, 6, 0.8, -Math.PI / 2, 'rgba(24,183,200,0.85)')
  for (let i = 0; i < 240; i++) {
    g.strokeStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'},${rnd(0.03, 0.12)})`
    g.lineWidth = rnd(1, 5)
    const x = rnd(0, s)
    const y = rnd(0, s)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + rnd(-40, 40), y + rnd(-40, 40))
    g.stroke()
  }
  speck(g, s, 6000, 0.08)
  // Lueur des rubans LED sur le tapis : rose à gauche, cyan à droite
  for (const [x, z, c] of [[-9, 5, '224,51,143'], [5, -9, '24,183,200']] as const) {
    const k = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), 7.5 * m)
    k.addColorStop(0, `rgba(${c},0.42)`)
    k.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  }
  g.fillStyle = 'rgba(4,6,14,0.3)'
  rect(-8, -8, -3.6, 4.4)
  rect(-8, -8, 4.4, -3.6)
}

/** Plateforme de bois : flancs de contreplaqué, cadre, dessus. */
function module(k: Kit, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, top: string, o: { uv?: number; side?: string } = {}) {
  const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0]
  k.slab('ply', x, y0, z, w - 0.06, y1 - y0 - 0.06, d - 0.06, { uv: 2, color: o.side ?? '#8d7a66', ao: 0.35, shift: x * 0.2 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.slab('pad', x + sx * (w / 2 - 0.05), y0, z + sz * (d / 2 - 0.05), 0.1, y1 - y0 - 0.05, 0.1, { color: '#2b2c32' })
  for (const s of [-1, 1]) {
    k.slab('pad', x, y0, z + s * (d / 2 - 0.04), w, 0.09, 0.08, { color: '#2b2c32' })
    k.slab('pad', x + s * (w / 2 - 0.04), y0, z, 0.08, 0.09, d, { color: '#2b2c32' })
  }
  k.slab(top, x, y1 - 0.07, z, w, 0.07, d, { uv: o.uv ?? 1.8, bevel: 0.015, color: top === 'ply' ? '#ffffff' : undefined })
}

function structures(k: Kit) {
  for (const s of ARENA.surfaces) {
    const b = bounds(s)
    const left = s.x < s.z
    if (s.skin === 'grating') {
      const [w, d] = [s.hw * 2, s.hd * 2]
      k.slab('grating', s.x, s.top - 0.03, s.z, w, 0.03, d, { uv: 0.7, color: '#8a9099' })
      for (const e of [-1, 1]) {
        k.box('steel', s.x, s.top - 0.12, s.z + e * (s.hd - 0.04), w, 0.2, 0.08, { color: LEG })
        k.box('steel', s.x + e * (s.hw - 0.04), s.top - 0.12, s.z, 0.08, 0.2, d, { color: LEG })
      }
      // Pieds contreventés
      const L = left ? d : w
      const n = Math.max(1, Math.round(L / 2.8))
      for (let i = 0; i <= n; i++) {
        const t = -L / 2 + 0.1 + ((L - 0.2) * i) / n
        for (const e of [-1, 1]) {
          const p = (y: number, u = t): [number, number, number] => (left ? [s.x + e * (s.hw - 0.08), y, s.z + u] : [s.x + u, y, s.z + e * (s.hd - 0.08)])
          k.bar('steel', p(0), p(s.top - 0.2), 0.05, { square: true, color: LEG })
          if (i < n && e < 0) {
            const t2 = t + (L - 0.2) / n
            k.bar('steel', p(0.1), p(s.top - 0.25, t2), 0.022, { color: LEG })
            k.bar('steel', p(s.top - 0.25), p(0.1, t2), 0.022, { color: LEG })
          }
        }
      }
    } else if (s.skin === 'woodModule') {
      if (s.top > 2) {
        module(k, b.x0, b.x1, b.z0, b.z1, 2.12, s.top, 'ply')
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) k.bar('steel', [s.x + sx * (s.hw - 0.1), 0, s.z + sz * (s.hd - 0.1)], [s.x + sx * (s.hw - 0.1), 2.15, s.z + sz * (s.hd - 0.1)], 0.05, { square: true, color: LEG })
        k.bar('steel', [b.x0 + 0.1, 0.1, b.z1 - 0.1], [b.x1 - 0.1, 2.1, b.z1 - 0.1], 0.025, { color: LEG })
        k.bar('steel', [b.x1 - 0.1, 0.1, b.z0 + 0.1], [b.x1 - 0.1, 2.1, b.z1 - 0.1], 0.025, { color: LEG })
      } else module(k, b.x0, b.x1, b.z0, b.z1, 0, s.top, 'ply')
    } else if (s.skin === 'hazardModule') module(k, b.x0, b.x1, b.z0, b.z1, 0, s.top, 'hazTop', { uv: 0.9 })
    else if (s.skin === 'plywood') plyRamp(k, s, { mat: 'ply', frame: s.low ? LEG : '#a07a4a', frameMat: s.low ? 'steel' : 'wood', side: s.low ? undefined : 'ply' })
    else if (s.skin === 'woodStairs') stairs(k, s, 'ply', { color: '#c79d68', nose: '#8a6238', n: 6, side: 'ply', sideColor: '#8d7a66', uv: 1.6 })
  }
  const rail = (a: [number, number, number], b: [number, number, number], color = RED, o = {}) => k.railing('steel', a, b, { color, rails: 3, every: 0.95, h: 0.95, ...o })
  rail([-7.95, 2.4, -7.95], [-7.95, 2.4, -6.6])
  rail([-7.95, 2.4, -7.95], [-6.6, 2.4, -7.95])
  bothSides((m) => {
    const r = (a: [number, number], b: [number, number], y: number, c = RED, o = {}) => {
      const [x0, z0] = m(...a)
      const [x1, z1] = m(...b)
      rail([x0, y, z0], [x1, y, z1], c, o)
    }
    r([-7.95, -6.6], [-7.95, 4.55], 2.4)
    r([-7.95, 4.55], [-6.65, 4.55], 2.4)
    r([-6.65, 0.9], [-6.65, 4.55], 2.4)
    r([-5.25, -3.85], [-5.25, -1.75], 2.4, '#a9afb7')
    r([-6.55, -3.87], [-5.25, -3.87], 2.4, '#a9afb7')
    // Échafaudage nu au fond et barres parallèles
    const [ax, az] = m(-4.6, -2.15)
    k.box('wood', ax, 1.45, az, 0.7, 0.5, 0.7, { color: '#b48a58', bevel: 0.02 })
  })
  drawObstacles(k, ARENA.obstacles, { rail: '#a9afb7' })
  rigStade(k)
}

/** Barrière de foule : arceau, barreaux, pieds ; bâche de couleur en option. */
function crowdBarrier(k: Kit, x: number, z: number, ry: number, banner?: string) {
  k.at([x, 0, z], ry, () => {
    k.pipe('alu', [[-1.05, 0.12, 0], [-1.05, 1.05, 0], [1.05, 1.05, 0], [1.05, 0.12, 0]], 0.024, { color: '#b3b9c1', bend: 0.14 })
    k.bar('alu', [-1.05, 0.22, 0], [1.05, 0.22, 0], 0.018, { color: '#b3b9c1' })
    if (banner) k.box('pad', 0, 0.63, 0.02, 2, 0.78, 0.03, { color: banner })
    else for (let i = -8; i <= 8; i++) k.bar('alu', [i * 0.12, 0.22, 0], [i * 0.12, 1.05, 0], 0.009, { seg: 5, color: '#b3b9c1' })
    for (const s of [-1, 1]) k.box('alu', s * 0.8, 0.05, 0, 0.05, 0.05, 0.6, { color: '#8b9199' })
    if (banner === PINK || banner === CYAN) k.decal('wct', 0, 0.63, 0.04, 1.5, 0.62, {})
  })
}

/** Rangs d'un gradin : distance au centre, hauteur du plancher. */
const TIERS = {
  low: { n: 10, d: 13.2, y: 0.9, dd: 0.86, dy: 0.43 },
  high: { n: 7, d: 23.4, y: 7.0, dd: 0.9, dy: 0.62 },
  front: { n: 5, d: 13.6, y: 0.35, dd: 0.86, dy: 0.4 },
}

function arenaHall(k: Kit) {
  bothSides((m, side) => {
    const box = (mat: string, u: number, y: number, d: number, w: number, h: number, t: number, o = {}) => {
      const [x, z] = m(-d, u)
      k.slab(mat, x, y, z, side ? w : t, h, side ? t : w, o)
    }
    for (const [name, T] of Object.entries(TIERS)) {
      const front = name === 'front'
      const sgn = front ? -1 : 1
      const span = front ? 15 : 46
      const mid = front ? -5.5 : 0
      for (let i = 0; i < T.n; i++) {
        const d = T.d + i * T.dd
        box('slab', mid, T.y + i * T.dy - (i === 0 ? T.y : 0.5), sgn * (d + T.dd / 2), span, i === 0 ? T.y : 0.5, T.dd, { uv: 3, color: '#5f646e' })
        // Sièges bleus, par blocs séparés d'escaliers
        for (let u = -span / 2; u < span / 2; u += 7.4) box('seat', mid + u + 3.2, T.y + i * T.dy + 0.02, sgn * (d + T.dd * 0.78), 6.1, 0.42, 0.1, { color: name === 'high' ? '#1d2c52' : '#213a72' })
      }
      if (!front) {
        box('slab', 0, T.y - (name === 'high' ? 1.3 : 0.9), sgn * (T.d - 0.15), span, name === 'high' ? 0.4 : 0.9, 0.3, { uv: 3, color: '#3c404a' })
        const [ax, az] = m(-(T.d - 0.1), -span / 2)
        const [bx, bz] = m(-(T.d - 0.1), span / 2)
        k.railing('alu', [ax, T.y, az], [bx, T.y, bz], { h: 0.7, every: 2, rails: 2, color: '#8b9199' })
      }
    }
    // Fond de salle et sous-face du balcon
    box('dark', 0, 0, 30.5, 64, 20, 0.5, { color: '#0c0e15' })
    box('dark', 0, 5.4, 25, 60, 0.3, 5.4, { color: '#0e1018' })
    // Barrières, devant et sur les côtés
    const cols = [undefined, '#24408c', undefined, PINK, undefined, CYAN, undefined, '#24408c']
    for (let i = 0; i < 8; i++) {
      const [x, z] = m(-11 + i * 2.2, 11.9)
      crowdBarrier(k, x, z, side ? Math.PI / 2 : 0, cols[(i + side * 3) % 8])
    }
    for (let i = 0; i < 9; i++) {
      const [x, z] = m(-11.9, -8.8 + i * 2.2)
      crowdBarrier(k, x, z, side ? 0 : Math.PI / 2, cols[(i + 2) % 8])
    }
  })
  // Pont de projecteurs, en carré, coin vers la caméra
  const c = -6.1
  const R = 7.2
  const H = 7
  const q: [number, number][] = [[c - R, c - R], [c + R, c - R], [c + R, c + R], [c - R, c + R]]
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i], q[(i + 1) % 4]]
    k.truss('steel', [a[0], H, a[1]], [b[0], H, b[1]], 0.5, { color: '#5b616b', r: 0.04 })
    k.bar('steel', [a[0], H, a[1]], [a[0], 20, a[1]], 0.02, { color: '#33373f' })
    for (let j = 1; j < 7; j++) {
      const t = j / 7
      lampHead(k, a[0] + (b[0] - a[0]) * t, H - 0.45, a[1] + (b[1] - a[1]) * t)
    }
  }
  // Suspension du cube vidéo
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar('steel', [CUBE[0] + a * 1.6, CUBE[1] + 2, CUBE[2] + b * 1.6], [CUBE[0] + a * 1.6, 22, CUBE[2] + b * 1.6], 0.03, { color: '#33373f' })
}

/** Projecteur orienté vers le terrain. */
function lampHead(k: Kit, x: number, y: number, z: number) {
  const ry = Math.atan2(-x, -z)
  k.bar('steel', [x, y + 0.25, z], [x, y + 0.45, z], 0.03, { color: '#22252c' })
  k.at([x, y, z], ry, () => {
    k.cyl('pad', 0, 0, 0, 0.17, 0.42, { rx: -0.95, seg: 12, color: '#16181d' })
    k.cyl('spot', 0, -0.135, 0.185, 0.135, 0.02, { rx: -0.95, seg: 14 })
  })
}

const CUBE: [number, number, number] = [-4.8, 8.6, -4.8]

/** Cube vidéo : l'arène à l'écran, bandeau LED dessous. */
function VideoCube() {
  const base = useTexture(ARENA.image)
  const tex = useMemo(() => {
    const t = base.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }, [base])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={CUBE}>
      <mesh>
        <boxGeometry args={[4.7, 3.1, 4.7]} />
        <meshStandardMaterial color="#0b0c11" roughness={0.6} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation-y={(i * Math.PI) / 2} position={[Math.sin((i * Math.PI) / 2) * 2.36, 0.05, Math.cos((i * Math.PI) / 2) * 2.36]}>
          <planeGeometry args={[4.5, 2.6]} />
          <meshBasicMaterial map={tex} color={[1.25, 1.25, 1.35]} toneMapped={false} fog={false} />
        </mesh>
      ))}
      <Ribbon pts={[[-2.4, 2.4], [2.4, 2.4], [2.4, -2.4], [-2.4, -2.4], [-2.4, 2.4]]} y={-1.85} h={0.5} rep={0.16} />
    </group>
  )
}

/** Ruban LED défilant le long d'une ligne brisée (vue du côté du centre ou de l'extérieur). */
function Ribbon({ pts, y, h, rep = 0.07, speed = 0.02 }: { pts: [number, number][]; y: number; h: number; rep?: number; speed?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 2048
    c.height = 96
    const g = c.getContext('2d')!
    const k = g.createLinearGradient(0, 0, 2048, 0)
    for (const [o, col] of [[0, PINK], [0.22, '#5b2b8c'], [0.45, CYAN], [0.7, '#16407e'], [1, PINK]] as const) k.addColorStop(o, col)
    g.fillStyle = k
    g.fillRect(0, 0, 2048, 96)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + (i % 4) * 0.03})`
      g.beginPath()
      const x = (i * 397) % 2048
      g.moveTo(x, 0)
      g.lineTo(x + 30, 0)
      g.lineTo(x - 30, 96)
      g.lineTo(x - 60, 96)
      g.fill()
    }
    g.fillStyle = '#ffffff'
    g.font = 'italic 900 50px "Arial Black", Impact, sans-serif'
    g.textBaseline = 'middle'
    ;['WCT', 'ARCADE PARTY', 'WCT', 'CHAT & SOURIS'].forEach((t, i) => g.fillText(t, 60 + i * 512, 50))
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }, [])
  const geo = useMemo(() => {
    const P: number[] = []
    const U: number[] = []
    let L = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [u0, u1] = [L * rep, (L + l) * rep]
      L += l
      for (const [p, v, u] of [[a, 0, u0], [b, 0, u1], [b, 1, u1], [a, 0, u0], [b, 1, u1], [a, 1, u0]] as [[number, number], number, number][]) {
        P.push(p[0], y + v * h, p[1])
        U.push(u, v)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(
    () => () => {
      tex.dispose()
      geo.dispose()
    },
    [tex, geo],
  )
  useFrame((_, dt) => {
    tex.offset.x = (tex.offset.x + dt * speed) % 1
  })
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial map={tex} color={[1.15, 1.15, 1.15]} toneMapped={false} fog={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/** Faisceaux des projecteurs dans la brume. */
function Beams() {
  const tex = useMemo(
    () =>
      canvasTex(64, (g, s) => {
        const k = g.createLinearGradient(0, 0, 0, s)
        k.addColorStop(0, 'rgba(215,230,255,0.9)')
        k.addColorStop(0.25, 'rgba(190,215,255,0.35)')
        k.addColorStop(1, 'rgba(170,200,255,0)')
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [],
  )
  const ref = useRef<THREE.Group>(null)
  const list = useMemo(() => {
    const out: { p: [number, number, number]; q: THREE.Quaternion }[] = []
    const c = -6.1
    const R = 7.2
    for (const [x, z] of [[c - R, c + 2], [c + 2, c - R], [c - R, c - 4], [c - 4, c - R], [c + R, c - 2], [c - 2, c + R]]) {
      const d = new THREE.Vector3(-x * 0.55, -7, -z * 0.55).normalize()
      out.push({ p: [x + d.x * 3.4, 6.5 + d.y * 3.4, z + d.z * 3.4], q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d) })
    }
    return out
  }, [])
  useFrame(({ clock }) => {
    ref.current?.children.forEach((m, i) => (((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.11 + 0.03 * Math.sin(clock.elapsedTime * 0.8 + i * 1.7)))
  })
  return (
    <group ref={ref}>
      {list.map((b, i) => (
        <mesh key={i} position={b.p} quaternion={b.q}>
          <cylinderGeometry args={[0.16, 1.5, 6.8, 20, 1, true]} />
          <meshBasicMaterial map={tex} transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
        </mesh>
      ))}
    </group>
  )
}

export function StadeEnv({ sim }: { sim: ChaseSim }) {
  const fans = useMemo(() => {
    const near: Fan[] = []
    const rest: Fan[] = []
    const R = rng(88)
    for (const side of [0, 1])
      for (const [name, T] of Object.entries(TIERS)) {
        const front = name === 'front'
        const sgn = front ? 1 : -1
        const step = name === 'high' ? 0.78 : 0.64
        for (let i = 0; i < T.n; i++) {
          const d = sgn * (T.d + i * T.dd + 0.38)
          const span = front ? 15 : 46
          const mid = front ? -5.5 : 0
          for (let u = -span / 2 + 0.4; u < span / 2 - 0.3; u += step) {
            // Allées d'escalier entre les blocs, quelques sièges vides
            const a = (((u + span / 2) % 7.4) + 7.4) % 7.4
            if (a > 6.2 || R() < 0.1) continue
            const v = mid + u + (R() - 0.5) * 0.12
            const [x, z] = side ? [v, d] : [d, v]
            if (!front && (x < -24 || z < -24) && x < -13 && z < -13 && x + z < -44) continue
            ;(front ? near : rest).push({ x, y: T.y + i * T.dy, z, rot: Math.atan2(-x, -z), up: R() < 0.4, s: 0.9 + R() * 0.16 })
          }
        }
      }
    return { near, far: rest }
  }, [])
  return (
    <>
      <color attach="background" args={['#0b0d15']} />
      <fog attach="fog" args={['#10131d', 34, 78]} />
      <hemisphereLight args={['#b9c8ea', '#2a2c38', 1.25]} />
      <KeyLight from={[-6, 18, -2]} color="#f1f5ff" intensity={2.6} />
      <directionalLight position={[12, 10, 9]} intensity={1} color="#e6ecff" />
      <Floor half={10.4} paint={paintMat} bump={0.5} rough={0.5} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <meshStandardMaterial color="#4a4e58" roughness={0.42} metalness={0.1} />
      </mesh>
      <Static mats={MATS} build={structures} />
      <Static mats={{ ...MATS, wct: { paint: bannerPaint, size: 512, blend: true, rough: 0.8 } }} build={arenaHall} shadow={false} />
      <Ribbon pts={[[-23.2, 24], [-23.2, -23.2], [24, -23.2]]} y={5.75} h={0.85} rep={0.045} />
      <Ribbon pts={[[-12.95, 16], [-12.95, -12.95], [16, -12.95]]} y={0.06} h={0.72} rep={0.06} speed={-0.015} />
      <VideoCube />
      <Beams />
      <Rope sim={sim} top={4.05} hook />
      <Fans list={fans.far} sim={sim} calm={0.35} dim={0.62} mute={0.4} far />
      <Fans list={fans.near} sim={sim} calm={0.35} dim={0.62} mute={0.3} />
    </>
  )
}

const bannerPaint = (g: CanvasRenderingContext2D, s: number) => {
  g.clearRect(0, 0, s, s)
  g.fillStyle = '#ffffff'
  g.font = `italic 900 ${s * 0.34}px "Arial Black", Impact, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.save()
  g.translate(s / 2, s / 2)
  g.scale(1, 1.9)
  g.fillText('WCT', 0, 0)
  g.restore()
}
