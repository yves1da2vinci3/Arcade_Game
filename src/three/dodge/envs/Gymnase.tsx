/**
 * Grand gymnase (docs/ref/dodge-arena-gymnase.jpg) : parquet verni aux bordures rouges et bleues, gradins pleins,
 * paniers de basket, cube d'affichage, néons rose et cyan sur les murs.
 */
import { useMemo } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { speck } from '../../commun/paint'
import { BASE_MATS } from '../../commun/props'
import { Fans, Floor, KeyLight, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'
import { useDodge } from '../context'
import { benchStack, fabric, varnish } from '../coverKit'
import { D, W, arc, basketHalf, campBand } from './court'
import { drawStand, standFans, type Stand } from './stands'

const RED = '#8e2232'
const BLUE = '#1f4c93'
const PINK = '#ff5fb8'
const CYAN = '#3fe3f2'

/** Murs : côté fond (−z) et côté camp bleu (+x). */
const WZ = -17.6
const WX = 23.6
const WALL_H = 11

const FAR: Stand[] = [
  { x: -15, z: -10.9, ry: 0, w: 15, rows: 7, aisles: [-3.4, 2.6] },
  { x: 2.2, z: -11.2, ry: 0, w: 14, rows: 7, aisles: [-3.6, 2.8] },
  { x: 17, z: -8.2, ry: -Math.PI / 2, w: 8.4, rows: 7, aisles: [0.2] },
  { x: 17, z: 4, ry: -Math.PI / 2, w: 10.5, rows: 7, aisles: [0.6] },
]
/** Tribune du premier plan, à droite : elle ne couvre pas le terrain. */
const NEAR: Stand[] = [
  { x: 13.5, z: 11.6, ry: Math.PI, w: 9, rows: 6, aisles: [0] },
  { x: 3.2, z: 12.6, ry: Math.PI, w: 8.6, rows: 5, aisles: [0.4], y0: 0.2 },
]

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  varnish: { paint: varnish, rough: 0.5 },
  stand: { rough: 0.85 },
  seat: { rough: 0.6 },
  rail: { rough: 0.5, metal: 0.3 },
  wall: { paint: block, rough: 0.92 },
  flat: { rough: 0.85 },
  truss: { rough: 0.7, noShadow: true },
  vinyl: { paint: fabric, size: 256, rough: 0.46 },
  glass: { paint: (g, s) => { g.fillStyle = 'rgba(214,232,240,0.28)'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = s * 0.045; g.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96); g.strokeRect(s * 0.34, s * 0.42, s * 0.32, s * 0.36) }, size: 256, blend: true, double: true, rough: 0.2 },
  net: { paint: (g, s) => { g.clearRect(0, 0, s, s); g.strokeStyle = '#f4f2ee'; g.lineWidth = s * 0.03; for (let i = -6; i < 12; i++) { g.beginPath(); g.moveTo((i * s) / 6, 0); g.lineTo((i * s) / 6 + s, s); g.moveTo((i * s) / 6 + s, 0); g.lineTo((i * s) / 6, s); g.stroke() } }, size: 128, alpha: true, double: true },
  window: {
    paint: (g, s) => {
      const k = g.createLinearGradient(0, 0, 0, s)
      k.addColorStop(0, '#0d1730')
      k.addColorStop(1, '#23395f')
      g.fillStyle = k
      g.fillRect(0, 0, s, s)
      for (let i = 0; i < 40; i++) {
        g.fillStyle = i % 3 ? 'rgba(255,214,140,0.55)' : 'rgba(150,190,255,0.5)'
        g.fillRect((i * 67) % s, s * 0.55 + ((i * 31) % (s * 0.42)), 5, 7)
      }
    },
    size: 256,
    glowMap: true,
    glow: 0.75,
    rough: 0.3,
  },
  pink: { emissive: PINK, color: PINK, glow: 2.6 },
  cyan: { emissive: CYAN, color: CYAN, glow: 2.2 },
  exit: { emissive: '#35e07a', color: '#35e07a', glow: 1.5 },
  lamp: { emissive: '#fff0cf', glow: 3 },
  score: { paint: scoreFace, size: 512, glowMap: true, glow: 0.9, rough: 0.6 },
}

/** Parpaings peints en blanc cassé, joints à peine visibles. */
function block(g: CanvasRenderingContext2D, s: number) {
  g.fillStyle = '#e9e4e2'
  g.fillRect(0, 0, s, s)
  const h = s / 10
  for (let j = 0; j < 10; j++)
    for (let i = -1; i < 6; i++) {
      g.fillStyle = `rgba(90,74,80,${0.02 + ((i * 7 + j * 13 + 20) % 5) * 0.014})`
      g.fillRect((i + (j % 2) / 2) * h * 2 + 1, j * h + 1, h * 2 - 2, h - 2)
      g.strokeStyle = 'rgba(80,64,72,0.16)'
      g.strokeRect((i + (j % 2) / 2) * h * 2, j * h, h * 2, h)
    }
}

function scoreFace(g: CanvasRenderingContext2D, s: number) {
  g.fillStyle = '#0d0e12'
  g.fillRect(0, 0, s, s)
  g.strokeStyle = '#e6e8ee'
  g.lineWidth = 7
  g.strokeRect(16, 16, s - 32, s - 32)
  for (const x of [0.1, 0.6]) {
    g.strokeRect(x * s, s * 0.12, s * 0.3, s * 0.2)
    g.fillStyle = '#ff5a4a'
    g.font = `900 ${s * 0.17}px "Courier New", monospace`
    g.textAlign = 'center'
    g.fillText(x < 0.5 ? '02' : '01', (x + 0.15) * s, s * 0.275)
  }
  g.textAlign = 'center'
  g.fillStyle = '#f4f6fb'
  g.font = `800 ${s * 0.085}px "Arial Black", Impact, sans-serif`
  g.fillText('ARCADE PARTY', s / 2, s * 0.5)
  g.fillStyle = '#23262e'
  for (let i = 0; i < 4; i++) g.fillRect(s * (0.1 + i * 0.21), s * 0.6, s * 0.17, s * 0.28)
  g.fillStyle = '#ffc45a'
  g.font = `900 ${s * 0.15}px "Courier New", monospace`
  ;['3', '7', '1', '5'].forEach((c, i) => g.fillText(c, s * (0.185 + i * 0.21), s * 0.79))
}

/** Parquet : lames le long du terrain, bordures de camp, lignes de basket et de badminton, reflets des néons. */
function paintFloor(p: FloorPen) {
  const { g, m, s, px, rect, line, rnd } = p
  g.fillStyle = '#c4935c'
  g.fillRect(0, 0, s, s)
  const b = 0.14
  for (let z = -22; z < 22; z += b) {
    let x = -22 + rnd(-2, 0)
    while (x < 22) {
      const L = rnd(1.2, 2.8)
      const v = rnd(0, 1)
      g.fillStyle = v < 0.3 ? `rgba(94,52,20,${rnd(0.05, 0.2)})` : `rgba(255,214,150,${rnd(0.02, 0.16)})`
      rect(x, z, x + L, z + b)
      g.fillStyle = 'rgba(62,32,12,0.35)'
      rect(x, z, x + 0.02, z + b)
      x += L
    }
    g.fillStyle = 'rgba(62,32,12,0.3)'
    rect(-22, z, 22, z + 0.016)
  }
  campBand(p, W, D, W + 1.5, D + 1.5, RED, BLUE)
  // Lignes fines de badminton, sous le tracé principal
  const thin = 'rgba(38,74,140,0.8)'
  for (const x of [-5.4, 5.4]) line([[x, -D], [x, D]], 0.055, thin)
  for (const z of [-3.7, 3.7]) line([[-5.4, z], [5.4, z]], 0.055, thin)
  const white = 'rgba(246,242,234,0.95)'
  basketHalf(p, -1, { key: '#9c2433', line: white })
  basketHalf(p, 1, { key: '#23549d', line: white })
  line([[-W, -D], [W, -D], [W, D], [-W, D]], 0.11, white, true)
  line([[0, -D], [0, D]], 0.1, white)
  arc(p, 0, 0, 1.8, 0, Math.PI * 2, 0.1, white)
  for (const z of [-D, D]) for (const x of [-4, 4]) line([[x, z - 0.2], [x, z + 0.2]], 0.07, white)
  // Reflets diffus : rose au fond à gauche, cyan vers le camp bleu, chaud au centre
  for (const [x, z, r, c] of [[-13, -9, 8, '255,95,184,0.2'], [8, -8, 6, '255,120,190,0.16'], [13, 4, 7, '70,200,240,0.14'], [0, 0, 9, '255,220,160,0.16']] as const) {
    const k = g.createRadialGradient(px(x), px(z), 0, px(x), px(z), r * m)
    k.addColorStop(0, `rgba(${c})`)
    k.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  }
  speck(g, s, 3000, 0.06)
}

/** Panier mobile : socle, bras, panneau de verre, arceau (tourné vers +x local). */
function hoopStand(k: Kit, x: number, z: number, ry: number, color: string) {
  k.at([x, 0, z], ry, () => {
    k.slab('vinyl', -1.7, 0, 0, 1.9, 0.42, 1.25, { color, bevel: 0.04, ao: 0.3 })
    k.slab('vinyl', -2.05, 0.42, 0, 0.95, 0.75, 1.0, { color, bevel: 0.06 })
    for (const s of [-1, 1]) {
      k.bar('steel', [-1.5, 0.5, s * 0.2], [-1.15, 2.6, s * 0.16], 0.055, { square: true, color: '#c9ced6' })
      k.bar('steel', [-1.15, 2.6, s * 0.16], [-0.12, 3.35, s * 0.3], 0.045, { square: true, color: '#c9ced6' })
    }
    k.slab('vinyl', -1.28, 0.5, 0, 0.3, 1.5, 0.5, { color, bevel: 0.05 })
    backboard(k, 0, 3.5, 0)
  })
}
function backboard(k: Kit, x: number, y: number, z: number) {
  k.box('glass', x, y, z, 0.04, 1.05, 1.7, { uv: 'fit' })
  k.box('vinyl', x, y - 0.54, z, 0.07, 0.08, 1.74, { color: '#a82a35' })
  k.torus('steel', x + 0.33, y - 0.38, z, 0.23, 0.018, { rx: Math.PI / 2, color: '#e0502e', seg: 20 })
  k.cyl('net', x + 0.33, y - 0.6, z, 0.14, 0.42, { r2: 0.23, open: true, seg: 14 })
}

/** Tapis pliant en accent circonflexe, le long de x. */
function foldMat(k: Kit, x: number, z: number, ry: number, color: string, n = 2) {
  k.at([x, 0, z], ry, () => {
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) k.box('vinyl', (i - (n - 1) / 2) * 1.75, 0.44, s * 0.17, 1.7, 0.96, 0.07, { rx: s * -0.34, color, bevel: 0.025, ao: 0.25 })
  })
}

function lowBench(k: Kit, x: number, z: number, ry: number) {
  k.at([x, 0, z], ry, () => {
    k.slab('vinyl', 0, 0.42, 0, 2.6, 0.08, 0.36, { color: '#234f96', bevel: 0.02 })
    for (const s of [-1.1, 0, 1.1]) {
      for (const d of [-0.13, 0.13]) k.bar('rail', [s, 0, d * 1.4], [s, 0.43, d], 0.02, { color: '#1c1f26' })
    }
  })
}

function cone(k: Kit, x: number, z: number, color: string) {
  k.slab('vinyl', x, 0, z, 0.34, 0.03, 0.34, { color, bevel: 0.01 })
  k.cyl('vinyl', x, 0.25, z, 0.13, 0.45, { r2: 0.025, seg: 14, color })
}

function hall(k: Kit) {
  // Murs du fond et de droite : soubassement, bandeau bleu, brique claire, piliers, fenêtres, néons
  const wall = (fn: (u: (a: number, d: number) => [number, number], ry: number) => void) => {
    fn((a, d) => [a, WZ + d], 0)
    fn((a, d) => [WX - d, a], -Math.PI / 2)
  }
  wall((at, ry) => {
    const L = 46
    const mid = ry ? 4 : 1
    const put = (mat: string, a: number, y: number, d: number, w: number, h: number, t: number, o = {}) => {
      const [x, z] = at(a, d)
      k.at([x, y, z], ry, () => k.slab(mat, 0, 0, 0, w, h, t, o))
    }
    put('wall', mid, 0, -0.2, L, WALL_H, 0.4, { uv: 4, color: '#a79ea6' })
    put('flat', mid, 0, 0.02, L, 1.9, 0.06, { color: ry ? '#6b2a3a' : '#2d4a72', ao: 0.4 })
    put('flat', mid, 2.9, 0.02, L, 1.0, 0.06, { color: '#3f6ea0' })
    put('cyan', mid, 4.75, 0.14, L, 0.09, 0.07)
    put('pink', mid, 5.3, 0.14, L, 0.09, 0.07)
    for (let a = -20; a <= 24; a += 7.4) {
      put('flat', a, 0, 0.2, 0.7, WALL_H, 0.5, { color: '#8f868f', ao: 0.3 })
      put('window', a + 3.7, 7, 0.06, 5.4, 1.7, 0.08, { uv: 5 })
      for (let i = 0; i <= 4; i++) put('flat', a + 1 + i * 1.35, 7, 0.1, 0.07, 1.7, 0.08, { color: '#22252d' })
      put('flat', a + 3.7, 7.8, 0.1, 5.5, 0.07, 0.08, { color: '#22252d' })
    }
    // Portes et sorties de secours
    for (const a of ry ? [-3.6, 11.4, -13] : [-6.3, 10.6, -24]) {
      put('flat', a, 0, 0.06, 1.7, 2.5, 0.1, { color: '#2b3d55' })
      put('flat', a, 0, 0.1, 1.5, 2.38, 0.1, { color: ry ? '#6f2430' : '#3a5577' })
      put('flat', a, 0, 0.14, 0.04, 2.38, 0.1, { color: '#1c2430' })
      put('exit', a, 2.72, 0.1, 0.55, 0.22, 0.08)
    }
  })
  // Espalier dans l'angle
  for (let i = 0; i < 11; i++) k.box('varnish', 13.6, 0.35 + i * 0.24, WZ + 0.35, 2.2, 0.05, 0.05, { color: '#8c5a34' })
  for (const s of [-1, 0, 1]) k.slab('varnish', 13.6 + s * 1.1, 0, WZ + 0.3, 0.08, 2.9, 0.14, { color: '#7a4b2a' })
  k.slab('vinyl', 10.4, 0, WZ + 1.8, 2.6, 0.3, 1.3, { color: '#264f94', bevel: 0.05 })

  for (const s of [...FAR, ...NEAR]) drawStand(k, s, { seat: NEAR.includes(s) ? '#22427e' : undefined })

  // Paniers : deux mobiles derrière les lignes de fond, deux suspendus au-dessus des gradins
  hoopStand(k, -16.4, 0.6, 0, '#8a2230')
  hoopStand(k, 15.4, -1.4, Math.PI, '#21498f')
  for (const [x, z, ry] of [[-6.2, WZ + 2.4, -Math.PI / 2], [WX - 2.6, 4.6, Math.PI]] as const)
    k.at([x, 6.3, z], ry, () => {
      backboard(k, 0, 0, 0)
      for (const s of [-1, 1]) {
        k.bar('rail', [-0.1, 0.3, s * 0.5], [-2.4, 1.6, s * 0.3], 0.04, { color: '#22242b' })
        k.bar('rail', [-0.1, -0.4, s * 0.5], [-2.4, 0.2, s * 0.3], 0.04, { color: '#22242b' })
      }
    })

  // Cube d'affichage, suspendu derrière le terrain
  k.at([9.6, 6.6, -10.4], Math.PI / 4 - 0.02, () => {
    k.box('flat', 0, 0, 0, 3.3, 2.5, 3.3, { color: '#101116' })
    for (let i = 0; i < 4; i++) k.at([0, 0, 0], (i * Math.PI) / 2, () => k.decal('score', 0, 0, 1.67, 3.1, 2.3))
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar('rail', [a, 1.2, b], [a, 6, b], 0.03, { color: '#22242b' })
  })

  // Charpente
  for (const z of [-13, -6.5]) k.truss('truss', [-22, 10, z], [24, 10, z], 1, { color: '#1d1f26', r: 0.07, step: 1.4 })
  for (const x of [-10, 2, 14]) k.truss('truss', [x, 11, WZ], [x, 11, 4], 0.8, { color: '#1a1c22', r: 0.06, step: 1.4 })
  for (const [x, z] of [[-14, -13], [-2, -13], [10, -13], [18, -6.5]]) {
    k.cyl('truss', x, 9.3, z, 0.34, 0.28, { r2: 0.16, seg: 14, color: '#2b2d34' })
    k.cyl('lamp', x, 9.14, z, 0.3, 0.03, { seg: 14 })
  }

  // Bord du terrain : table de marque, bancs, tapis pliants, plots
  k.at([1.4, 0, -9.3], 0, () => {
    for (const s of [-1, 1]) {
      k.slab('varnish', s * 1.02, 0, 0, 1.98, 0.74, 0.7, { color: '#b5875a', ao: 0.3, uv: 1.4 })
      k.slab('varnish', s * 1.02, 0.74, 0, 2.02, 0.05, 0.78, { color: '#c99a68' })
    }
    for (const s of [-1.2, -0.2, 0.9]) {
      k.slab('flat', s, 0.42, -0.8, 0.46, 0.06, 0.44, { color: '#1f222a' })
      k.slab('flat', s, 0.5, -1.0, 0.46, 0.5, 0.05, { color: '#1f222a' })
      k.cyl('rail', s, 0.2, -0.8, 0.03, 0.42, { color: '#1f222a' })
    }
    for (const s of [-0.4, 0.7]) k.box('dark', s, 0.84, 0, 0.26, 0.1, 0.18, { color: '#15171c' })
  })
  for (const x of [-9.6, -6.6, 5.6, 8.4]) lowBench(k, x, -9.1, 0)
  for (const [x, z, c] of [[-11.4, -9, '#1f7a4a'], [4, -9.1, '#1f7a4a']] as const) k.cyl('vinyl', x, 0.2, z, 0.13, 0.4, { seg: 12, color: c })
  foldMat(k, 14.8, -6.2, Math.PI / 2, '#2358a8')
  foldMat(k, 14.9, 3.6, Math.PI / 2, '#2358a8')
  foldMat(k, 11, 9.6, 0, '#2358a8')
  foldMat(k, 15, 9.4, 0.06, RED)
  foldMat(k, -3.2, 9.8, 0, RED)
  foldMat(k, -8.4, 10, 0, '#2358a8')
  foldMat(k, -15.4, 6.4, Math.PI / 2, '#2358a8')
  foldMat(k, -15.8, -4.8, Math.PI / 2, RED)
  const R = rng(9)
  for (const [x, z] of [[-9.6, -8.15], [4.6, -8.3], [-11.6, 8.3], [9.4, 8.2]]) for (let i = 0; i < 4; i++) cone(k, x + (i % 2) * 0.55 + R() * 0.15, z + Math.floor(i / 2) * 0.42 - 0.2, i % 3 === 1 ? '#e7b41f' : '#e2502a')
  benchStack(k, -18.4, 0, -8.6, 2.4, 2)
}

export function GymnaseEnv() {
  const { fx } = useDodge()
  const fans = useMemo(() => ({ far: standFans(FAR, 71), near: standFans(NEAR, 23, 0.14, 0.6) }), [])
  const energy = () => (fx.hype - 0.25) * 1.2
  return (
    <>
      <color attach="background" args={['#14121a']} />
      <fog attach="fog" args={['#1c1822', 46, 90]} />
      <hemisphereLight args={['#efe4ee', '#7a5f52', 1.05]} />
      <KeyLight from={[-5, 20, 2]} color="#fff3e2" intensity={1.9} range={17} />
      <directionalLight position={[-14, 9, 16]} intensity={0.7} color="#ffd9b8" />
      <pointLight position={[-10, 5, WZ + 2]} intensity={34} distance={16} color={PINK} />
      <pointLight position={[6, 5, WZ + 2]} intensity={30} distance={16} color={PINK} />
      <pointLight position={[WX - 2, 5, 0]} intensity={30} distance={16} color={CYAN} />
      <Environment resolution={256} environmentIntensity={0.38}>
        {[-6, 0, 6].map((x) => (
          <Lightformer key={x} form="rect" intensity={3.4} color="#fff0d8" position={[x, 9, 0]} rotation-x={Math.PI / 2} scale={[1.6, 9, 1]} />
        ))}
        <Lightformer form="rect" intensity={2} color={PINK} position={[-3, 3, -10]} scale={[16, 0.8, 1]} />
        <Lightformer form="rect" intensity={2} color={CYAN} position={[10, 3, 0]} rotation-y={-Math.PI / 2} scale={[16, 0.8, 1]} />
      </Environment>
      <Floor half={22} res={3072} paint={paintFloor} rough={0.34} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[110, 110]} />
        <meshStandardMaterial color="#b58550" roughness={0.42} />
      </mesh>
      {/* Bandes lumineuses posées sur les bordures */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 5.9, 0.02, sz * (D + 0.72)]}>
            <boxGeometry args={[9.6, 0.03, 0.13]} />
            <meshBasicMaterial color={sx < 0 ? [2.3, 0.5, 0.75] : [0.5, 1.9, 2.2]} toneMapped={false} />
          </mesh>
        )),
      )}
      <Static mats={MATS} build={hall} />
      <Fans list={fans.far} energy={energy} calm={0.15} dim={0.78} mute={0.5} far />
      <Fans list={fans.near} energy={energy} calm={0.15} dim={0.74} mute={0.45} />
    </>
  )
}
