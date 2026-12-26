/**
 * Décor du Relais des Lanternes : passerelles sur falaises, garde-corps, lanternes suspendues, et derrière, pagodes et pics dans
 * la brume du crépuscule. Tout est posé d'après les boîtes de src/game/relais/level.ts : une plateforme déplacée là-bas l'est ici.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { R } from '../../game/relais/config'
import { hauteur, ile, sectionDe, SECTIONS, SOLIDS } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { canvasTex, rng } from '../chase/envKit'
import { bambooGrove, cherry, JAPAN_MATS } from '../chase/japan'
import { BASE_MATS } from '../chase/props'
import { Sky } from '../chase/scenery'
import { Static } from '../chase/Static'
import { cap, monde } from './chemin'
import { Bassin, Chute, Vapeur } from './Eau'
import { HABITS } from './habits'
import { NeigeToits } from './Neige'
import { Fixe, type Pose } from './Pieces'
import type { RelaisFx } from './scene'
import { THEMES, type Theme } from './themes'

/** Boîtes et sections d'une île. */
const DE = (k: number) => {
  const solids = SOLIDS.filter((s) => ile(sectionDe((s.x0 + s.x1) / 2)) === k)
  return { solids, sols: solids.filter((s) => s.kind === 'sol'), sections: SECTIONS.filter((_, n) => ile(n) === k) }
}
/** Rien devant ni derrière ces points : mécanismes et portes doivent se lire. */
const occupes = (k: number) =>
  DE(k)
    .sections.flatMap((s) => [s.crank, s.lever, s.gong, ...(s.boosts ?? []), ...(s.plates ?? []), ...s.posts.map((p) => p.x)].filter((x): x is number => x !== undefined))
    .concat(DE(k).solids.filter((s) => s.kind === 'porte' || s.kind === 'panneau' || s.rise).map((s) => (s.x0 + s.x1) / 2))
const poulies = (k: number) => [...new Set(DE(k).sections.flatMap((s) => s.posts.flatMap((p) => (p.pulley ? [p.pulley[0]] : []))))]
const near = (x: number, l: number[], d: number) => l.some((v) => Math.abs(v - x) < d)

/** Pose pensée à plat, mise à sa place le long du parcours. */
const suivre = (p: Pose): Pose => {
  const q = monde(...p.at)
  return { ...p, at: [q.x, q.y, q.z], ry: (p.ry ?? 0) + cap(p.at[0]) }
}

function terrain(k0: number): Pose[] {
  const R = rng(11 + k0)
  const out: Pose[] = []
  const { solids: SOL, sols: SOLS } = DE(k0)
  const busy = occupes(k0)
  const voids = poulies(k0)
  const [xa, xb] = [SOLS[0].x0, SOLS[SOLS.length - 1].x1]
  for (const s of SOLS) {
    const w = s.x1 - s.x0
    const n = Math.round(w / 2)
    const k = w / n / 2
    for (let i = 0; i < n; i++) {
      const x = s.x0 + (i + 0.5) * 2 * k
      // Dans un virage, les lattes se chevauchent un peu : pas de jour du côté extérieur
      const turn = Math.abs(cap(x + k) - cap(x - k)) > 0.02
      const kx = turn ? k * 1.24 : k
      const dy = turn && i % 2 ? -0.012 : 0
      out.push({ id: 'passerelle', at: [x, s.top + dy, 0], s: [kx, 1, 1], tint: ['#ffffff', '#ece0d4', '#f6e6d2'][Math.floor(R() * 3)] })
      // Un volet qui arrive du fond : rien sur sa route
      if (!SOL.some((q) => q.kind === 'panneau' && q.fond && Math.abs(x - q.x0 - 0.1) < 1.1)) out.push({ id: 'rambarde', at: [x, s.top, -1.42], s: [k, 1, 1] })
    }
    // Falaises : assez serrées pour ne pas laisser de jour, chacune tournée et étirée à sa façon
    // La roche reste en retrait du bord : celui qui se hisse passe devant, pas dedans
    const inset = s.top > 1 ? 0.75 : 0.35
    // Au pied d'un mur qu'on gravit, la paroi est là où les pieds marchent
    const gauche = SOLS.some((q) => Math.abs(q.x1 - s.x0) < 0.05 && q.top < s.top - 2) ? 0.34 : inset
    const rock = w - gauche - inset
    const c = Math.max(1, Math.round(rock / 3.1))
    for (let i = 0; i < c; i++) {
      const cw = rock / c
      out.push({ id: 'falaise', at: [s.x0 + gauche + (i + 0.5) * cw, s.top - 0.36, -0.1], ry: i % 2 ? Math.PI : 0, s: [Math.min(1.05, (cw + 0.3) / 4), 0.9 + R() * 0.35, 0.92], tint: ['#ffffff', '#f3e4e0', '#e6e0ee'][Math.floor(R() * 3)] })
    }
    // Lanternes de pierre au bord du fond
    for (let x = s.x0 + 1.6; x < s.x1 - 1; x += 6.3) if (!near(x, busy, 1.4)) out.push({ id: 'lanterne_pierre', at: [x, s.top, -1.12], s: 0.82, ry: 0.4 })
  }
  // Guirlandes de lanternes, tendues derrière le passage
  for (let x = xa + 2; x < xb; x += 1.9) {
    const h = SOLS.reduce((b, s) => (x > s.x0 - 1 && x < s.x1 + 1 ? Math.max(b, s.top) : b), 0)
    if (SOL.some((q) => (q.kind === 'porte' || q.rise) && Math.abs(x - (q.x0 + q.x1) / 2) < 2.2) || near(x, voids, 8)) continue
    const u = ((x - xa) / 7.6) % 1
    out.push({ id: 'lanterne', at: [x, h + 4.5 - 3 * u * (1 - u), -3.9], s: 0.92 + 0.2 * R() })
  }
  return out.concat(engins(k0)).map(suivre)
}

/** Partie fixe des mécanismes : bâtis, cadres, poteaux. La même sur toutes les maps. */
function engins(k0: number): Pose[] {
  const out: Pose[] = []
  const { solids: SOL, sections } = DE(k0)
  for (const x of poulies(k0)) out.push({ id: 'portique', at: [x, 0, -1.65] }, { id: 'lanterne', at: [x - 3.6, 6.1, -1.65] }, { id: 'lanterne', at: [x + 3.6, 6.1, -1.65] })
  for (const s of SOL) {
    const x = (s.x0 + s.x1) / 2
    if (s.kind === 'porte') out.push({ id: 'porte', at: [x, s.bottom, 0] })
    if (s.kind === 'panneau') out.push({ id: 'panneau_cadre', at: [x, s.bottom, 0] })
    if (s.rise) out.push({ id: 'monte_charge', at: [x, 0, 0] })
  }
  for (const s of sections) {
    if (s.crank) out.push({ id: 'manivelle', at: [s.crank, hauteur(s.crank), -0.42] })
    if (s.lever) out.push({ id: 'levier', at: [s.lever, hauteur(s.lever), 0] })
    for (const x of s.plates ?? []) out.push({ id: 'dalle', at: [x, hauteur(x), 0] })
    // Poteau dans le dos de celui qui s'y plante
    for (const p of s.posts)
      if (p.treuil) out.push({ id: 'treuil', at: [p.x - 0.62, hauteur(p.x), -0.85] })
      else out.push({ id: 'poteau', at: [p.x + 0.62 * Math.sign(p.x - (p.pulley?.[0] ?? p.x - 5)), hauteur(p.x), -0.55] })
    for (const w of s.roues ?? []) out.push({ id: 'pilier_moussu', at: [w.at[0], w.at[1] + 0.75, -3.2], s: [0.7, 1, 0.8] })
    for (const x of s.glacons ?? []) out.push({ id: 'auvent', at: [x, hauteur(x) + R.icicle.height + 1.08, 0], s: [1, 1.2, 1] })
    if (s.gong) out.push({ id: 'gong_cadre', at: [s.gong, 3.4, 0] })
  }
  return out
}

function lointain(): Pose[] {
  const R = rng(5)
  const out: Pose[] = []
  // Îlots à pagode, à mi-distance
  for (const [x, y, z, s] of [[5, -3.2, -17, 0.95], [27, -4.5, -21, 1.2], [47, -2.4, -16, 0.85], [71, -5, -24, 1.35], [91, -3.4, -23, 1.75]] as const) {
    out.push({ id: 'pagode', at: [x, y, z], s, ry: (R() - 0.5) * 0.7, tint: '#d8c4d6' })
    for (const [dx, dz, k] of [[0, 0, 2.1], [-4.5, 1.5, 1.3], [4.7, 0.5, 1.5]]) out.push({ id: 'falaise', at: [x + dx * s, y + 0.05 - Math.abs(dx) * 0.12, z + dz * s], s: [k * s, 1.4 * s, k * 1.3 * s], ry: R() * 6, tint: '#c2b2d0' })
    // Pas de petit pont sous la grande pagode : le chemin passe là
    if (x < 90) out.push({ id: 'ponceau', at: [x + 11 * s, y - 0.2, z], s: 0.95 * s, tint: '#d2c0d2' })
  }
  // Pics de l'horizon, sur trois rangs
  for (let i = 0; i < 34; i++) {
    const r = i % 3
    const x = -34 + i * 6.2 + R() * 3
    const z = -[34, 47, 62][r] - R() * 5
    // La section 3 passe par là
    if (x > 74 && x < 146 && z > -72) continue
    out.push({ id: 'pic', at: [x, -9 - R() * 3, z], s: [1 + R() * 0.7, 0.75 + R() * 0.7 + r * 0.22, 1], ry: R() * 6, tint: ['#e2c6d8', '#ddd0ee', '#ffe2dc'][r] })
  }
  // Anneau de pics autour du virage, derrière la grande pagode vue de chaque côté
  for (let i = 0; i < 40; i++) {
    const a = ((-12 + i * 4.1 + R() * 2) * Math.PI) / 180
    const d = 62 + (i % 3) * 13 + R() * 6
    const x = 106 - Math.sin(a) * d
    const z = -20 - Math.cos(a) * d
    // Jamais entre la caméra et les sections 1 et 2
    if (x < 92 && z > -34 && z < 44) continue
    out.push({ id: 'pic', at: [x, -9 - R() * 3, z], s: [1.1 + R() * 0.7, 0.8 + R() * 0.8 + (i % 3) * 0.2, 1.1], ry: R() * 6, tint: ['#e2c6d8', '#ddd0ee', '#ffe2dc'][i % 3] })
  }
  return out
}

/** Fond d'une île seule : une grande pagode au creux du virage, deux petites, et des pics tout autour. */
function lointainIle(k: number): Pose[] {
  const R = rng(50 + k)
  const s = SECTIONS[k]
  const out: Pose[] = []
  const mid = (s.start + s.end) / 2
  const pagode = (x: number, y: number, z: number, size: number) => {
    const p = monde(x, y, z)
    out.push({ id: 'pagode', at: [p.x, y, p.z], s: size, ry: cap(x) + (R() - 0.5) * 0.5, tint: '#d8c4d6' })
    for (const [dx, dz, w] of [[0, 0, 2.1], [-4.5, 1.5, 1.3], [4.7, 0.5, 1.5]]) out.push({ id: 'falaise', at: [p.x + dx * size, y + 0.05 - Math.abs(dx) * 0.12, p.z + dz * size], s: [w * size, 1.4 * size, w * 1.3 * size], ry: R() * 6, tint: '#c2b2d0' })
  }
  const turn = Math.abs(cap(s.end) - cap(s.start))
  if (turn > 2) pagode(mid, -2.6, -14.5, 1.2)
  else {
    pagode(mid - 3, -3.4 + s.checkpoints[s.checkpoints.length - 1][1] * 0.4, -23, 1.5)
    pagode(s.start - 3, -2.8, -19, 0.95)
    pagode(s.end + 5, -3.4 + s.checkpoints[s.checkpoints.length - 1][1] * 0.6, turn > 0.3 ? -24 : -19, 1.05)
  }
  const c = monde(mid, 0, turn > 2 ? -13 : 0)
  for (let i = 0; i < 48; i++) {
    const a = ((i * 7.5 + R() * 4) * Math.PI) / 180
    const d = [58, 70, 84][i % 3] + R() * 5
    out.push({ id: 'pic', at: [c.x + Math.cos(a) * d, -9 - R() * 3, c.z + Math.sin(a) * d], s: [1.1 + R() * 0.7, 0.85 + R() * 0.8 + (i % 3) * 0.2, 1.1], ry: R() * 6, tint: ['#e2c6d8', '#ddd0ee', '#ffe2dc'][i % 3] })
  }
  return out
}
/** Arbres d'une île seule, derrière le passage, là où rien ne se joue : [abscisse, hauteur, bambou ?]. */
function bosquets(k: number): [number, number, boolean][] {
  const { sols } = DE(k)
  const busy = occupes(k).filter((x) => !SECTIONS[k].plates?.includes(x))
  const out: [number, number, boolean][] = []
  let last = -99
  for (const s of sols)
    for (let x = s.x0 + 1.6; x < s.x1 - 1; x += 0.8)
      if (x - last > 6.4 && !near(x, busy, 2)) {
        out.push([x, s.top - 0.7, out.length % 2 === 1])
        last = x
      }
  return out
}

const PICS: Record<string, string[]> = { neige: ['#8fa6d6', '#a9bfe8', '#7f98cc'], canyon: ['#a8c8a4', '#bcd8b8', '#94b8a0'] }
/** Horizon des autres maps : des pics tout autour, sauf dans la grotte. */
function horizon(k: number, map: string): Pose[] {
  const tints = PICS[map]
  if (!tints) return []
  const H = rng(150 + k)
  const s = SECTIONS[k]
  const c = monde((s.start + (s.gong ?? s.end)) / 2, 0, 0)
  return Array.from({ length: 45 }, (_, i) => {
    const a = ((i * 8 + H() * 4) * Math.PI) / 180
    const d = [50, 64, 80][i % 3] + H() * 5
    return { id: 'pic', at: [c.x + Math.cos(a) * d, -11 - H() * 2, c.z + Math.sin(a) * d], s: [1.5 + H() * 0.9, 0.5 + H() * 0.45 + (i % 3) * 0.16, 1.4], ry: H() * 6, tint: tints[i % 3] }
  })
}
/** Dans un virage, le fond d'un bout du parcours ne doit pas tomber sur l'autre bout. */
function degager(poses: Pose[], k: number): Pose[] {
  const { sols } = DE(k)
  const way: [number, number, number][] = []
  for (let x = sols[0].x0; x < sols[sols.length - 1].x1; x += 1) {
    const p = monde(x, 0, 0)
    way.push([x, p.x, p.z])
  }
  return poses.filter((p) => {
    const q = monde(...p.at)
    const room = Math.min(7, Math.abs(p.at[2]) * 0.75)
    return !way.some(([x, wx, wz]) => Math.abs(x - p.at[0]) > 4 && Math.hypot(wx - q.x, wz - q.z) < room)
  })
}

/** Nappes de brume au pied des falaises, et mer de nuages au loin. */
function Brume({ fx, T }: { fx: RelaisFx; T: Theme }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        k.addColorStop(0, `rgba(${T.nappes[0]},0.62)`)
        k.addColorStop(0.5, `rgba(${T.nappes[1]},0.26)`)
        k.addColorStop(1, `rgba(${T.nappes[1]},0)`)
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [T],
  )
  const puffs = useMemo(() => {
    const R = rng(3)
    return Array.from({ length: 30 }, (_, i) => ({ dx: ((i * 37) % 60) - 30, y: -5.8 - R() * 2 - (i % 3 === 0 ? 0 : 0.8), z: [3, -5, -12, -26][i % 4] - R() * 3, s: 13 + R() * 9, v: 0.15 + R() * 0.3 }))
  }, [])
  useFrame(({ clock }) => {
    if (ref.current) {
      monde(fx.s, 0, 0, ref.current.position)
      ref.current.rotation.y = fx.cap
    }
    ref.current?.children.forEach((c, i) => {
      const p = puffs[i]
      const x = p.dx + clock.elapsedTime * p.v
      // Les nappes accompagnent la caméra sans qu'on les voie sauter : elles reviennent hors cadre
      c.position.set((((x - fx.s * 0.9 + 32) % 64) + 64) % 64 - 32, p.y + Math.sin(clock.elapsedTime * 0.25 + i) * 0.25, p.z)
    })
  })
  return (
    <group ref={ref}>
      {puffs.map((p, i) => (
        <sprite key={i} scale={[p.s, p.s * 0.36, 1]}>
          <spriteMaterial map={tex} depthWrite={false} fog={false} opacity={T.nappes[2]} />
        </sprite>
      ))}
    </group>
  )
}

/** Pétales, flocons ou feuilles qui dérivent ; la rafale du piège les emporte vers la gauche. */
function Vol({ sim, fx, T }: { sim: RelaisSim; fx: RelaisFx; T: Theme }) {
  const V = T.vol
  const N = V.n
  const ref = useRef<THREE.InstancedMesh>(null)
  const st = useMemo(() => {
    const R = rng(9)
    return { gust: 0, o: new THREE.Object3D(), list: Array.from({ length: N }, () => ({ x: R() * 30 - 15, y: R() * 9 - 2, z: R() * 9 - 6.5, a: R() * 6, v: 0.6 + R() * 0.8 })) }
  }, [N])
  useFrame(({ clock }, raw) => {
    const m = ref.current
    if (!m) return
    const dt = Math.min(raw, 0.05)
    monde(fx.s, 0, 0, m.position)
    m.rotation.y = fx.cap
    const t = sim.trap
    const want = t.id === 'vent' ? (t.step === 'on' ? 1 : t.step === 'warn' ? 0.35 : 0) : 0
    st.gust += (want - st.gust) * Math.min(1, dt * 5)
    st.list.forEach((p, i) => {
      p.x += (-V.drift - st.gust * 17 * p.v + Math.sin(clock.elapsedTime + p.a) * 0.3) * dt
      p.y += (-V.fall * p.v * (1 - st.gust) + Math.sin(clock.elapsedTime * 1.7 + p.a) * 0.25) * dt
      const rx = ((((p.x - fx.s + 16) % 32) + 32) % 32) - 16
      const ry = ((((p.y - fx.focus.y + 5) % 10) + 10) % 10) - 5
      p.x = fx.s + rx
      p.y = fx.focus.y + ry
      st.o.position.set(rx, p.y, p.z)
      if (!V.rond) st.o.rotation.set(clock.elapsedTime * p.v + p.a, p.a, clock.elapsedTime * 0.8 * p.v)
      const size = V.rond ? (0.45 + p.v * 0.75) * (1 - 0.35 * fx.plat) : 1
      st.o.scale.set(size * (1 + st.gust * 2.2), size, 1)
      st.o.updateMatrix()
      m.setMatrixAt(i, st.o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      {V.rond ? <circleGeometry args={[V.size[0] / 2, 8]} /> : <planeGeometry args={V.size} />}
      <meshBasicMaterial color={V.color} side={THREE.DoubleSide} toneMapped={false} transparent opacity={0.9} />
    </instancedMesh>
  )
}

/** Direction du soleil : au bout du virage, il se découvre en tournant. */
const couchant = (s: (typeof SECTIONS)[number]) => cap(s.gong ?? s.end) + 0.1

/** Couleur du disque et de son halo : [part du rayon, rgba]. */
const ASTRES: Record<Theme['astre'], [number, string][]> = {
  soleil: [[0, 'rgba(255,226,170,0.95)'], [0.13, 'rgba(255,206,150,0.9)'], [0.16, 'rgba(255,178,128,0.42)'], [0.5, 'rgba(255,150,120,0.13)'], [1, 'rgba(255,140,120,0)']],
  lune: [[0, 'rgba(255,252,236,1)'], [0.19, 'rgba(238,242,255,1)'], [0.205, 'rgba(170,200,255,0.42)'], [0.5, 'rgba(130,170,250,0.13)'], [1, 'rgba(120,160,250,0)']],
  puits: [[0, 'rgba(220,250,240,0.5)'], [0.5, 'rgba(150,220,215,0.14)'], [1, 'rgba(150,220,215,0)']],
  halo: [[0, 'rgba(255,255,236,0.95)'], [0.25, 'rgba(255,252,214,0.5)'], [0.6, 'rgba(246,250,210,0.16)'], [1, 'rgba(240,250,210,0)']],
}
/** Astre bas dans la brume, et son halo : suivent la caméra de loin. */
function Astre({ sim, fx, T }: { sim: RelaisSim; fx: RelaisFx; T: Theme }) {
  const ref = useRef<THREE.Group>(null)
  const halo = useMemo(
    () =>
      canvasTex(256, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        for (const [at, c] of ASTRES[T.astre]) k.addColorStop(at, c)
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
        // Mers de la lune
        if (T.astre === 'lune')
          for (const [x, y, r] of [[0.46, 0.45, 0.035], [0.53, 0.47, 0.03], [0.49, 0.54, 0.04], [0.56, 0.54, 0.02]]) {
            const m = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s)
            m.addColorStop(0, 'rgba(150,172,214,0.5)')
            m.addColorStop(1, 'rgba(150,172,214,0)')
            g.fillStyle = m
            g.fillRect(0, 0, s, s)
          }
      }),
    [T],
  )
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const e = fx.plat
    const a = couchant(sim.sec)
    const [x, y, z] = [fx.focus.x - Math.sin(a) * 92 + (a < 0.2 ? 14 : 0), 12, fx.focus.z - Math.cos(a) * 92]
    const side = T.astre === 'lune' ? -5.6 : 5.2
    // Vue plate : ramené dans le cadre, à la taille d'un disque d'estampe
    monde(fx.s, 0, 0, g.position)
    const [c, n] = [Math.cos(fx.cap), Math.sin(fx.cap)]
    g.position.set(x + (g.position.x + side * c - 88 * n - x) * e, y + (fx.focus.y + (T.astre === 'lune' ? 2.5 : 3) - y) * e, z + (g.position.z - side * n - 88 * c - z) * e)
    g.scale.setScalar(1 - 0.8 * e)
  })
  return (
    <group ref={ref}>
      <sprite scale={[62, 62, 1]} renderOrder={-1}>
        <spriteMaterial map={halo} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

/** Rais de lumière tombés de la voûte, derrière le passage. */
function Rais({ fx }: { fx: RelaisFx }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        g.clearRect(0, 0, s, s)
        for (let x = 0; x < s; x++) {
          const u = x / s
          const a = Math.sin(u * Math.PI) ** 2 * (0.55 + 0.45 * Math.sin(u * 23 + 1) * Math.sin(u * 9))
          const k = g.createLinearGradient(0, 0, 0, s)
          k.addColorStop(0, `rgba(214,250,240,${0.6 * a})`)
          k.addColorStop(0.6, `rgba(190,238,230,${0.28 * a})`)
          k.addColorStop(1, 'rgba(190,238,230,0)')
          g.fillStyle = k
          g.fillRect(x, 0, 1, s)
        }
      }),
    [],
  )
  useFrame(({ clock }) =>
    ref.current?.children.forEach((c, i) => {
      // Un rai tous les 17 m, fixe dans la grotte
      const x = (Math.round(fx.s / 17) + i - 1) * 17 + 5
      monde(x, 4.6, -5.6, c.position)
      c.rotation.set(0, cap(x), -0.24)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (0.5 + 0.08 * Math.sin(clock.elapsedTime * 0.5 + x)) * (1 - 0.6 * fx.plat)
    }),
  )
  return (
    <group ref={ref}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} renderOrder={3}>
          <planeGeometry args={[6.5, 15]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </group>
  )
}

const VEG = { ...BASE_MATS, ...JAPAN_MATS }

const ARBRES0: [number, number, number][] = [[1.5, -0.6, 1.25], [13, -0.7, 1.05], [33, -0.5, 1.3], [43.5, -0.8, 1.5], [62, -0.7, 1.1], [84, -0.5, 1.45], [94, -0.8, 1.1], [114.5, -0.6, 1.1], [126, 3.1, 1.2], [147.5, 2.6, 1.6]]
const BAMBOUS0: [number, number][] = [[6.5, -1.4], [38.5, -1.4], [49, -1.4], [81, -1.4], [91, -1.4], [117, -1.4], [122, 2], [140, 1.6]]

/** Terrain, végétation et fond d'une île ; cachée quand on joue ailleurs. */
function Ile({ sim, k }: { sim: RelaisSim; k: number }) {
  const ref = useRef<THREE.Group>(null)
  const d = useMemo(() => {
    if (sim.map !== 'crepuscule') {
      const l = DE(k)
      const h = HABITS[sim.map]({ k, solids: l.solids, sols: l.sols, busy: occupes(k), voids: poulies(k) })
      const far = degager(h.loin, k).map(suivre).concat(horizon(k, sim.map))
      return { cherries: [], bamboos: h.bambous ?? [], terrain: h.pres.concat(engins(k)).map(suivre), far, chutes: h.chutes ?? [], sols: l.sols }
    }
    const wild = k ? bosquets(k) : []
    const cherries: [number, number, number][] = k ? wild.filter((w) => !w[2]).map(([x, y], i) => [x, y, 1.1 + (i % 3) * 0.12]) : ARBRES0
    const bamboos: [number, number, number][] = k ? wild.filter((w) => w[2]).map(([x, y]) => [x, y - 0.6, -4.6]) : BAMBOUS0.map(([x, y]) => [x, y, -4.6])
    const islets = k ? wild.map(([x, y]) => [x, y - 0.05]) : [1.5, 6.5, 13, 33, 38.5, 43.5, 49, 62, 81, 84, 91, 94, 114.5, 117, 122, 126, 140, 147.5].map((x) => [x, x > 119 && x < 131 ? 3 : x > 137 ? 2.5 : -0.75])
    return { cherries, bamboos, chutes: [], sols: [], terrain: terrain(k), far: (k ? lointainIle(k) : lointain()).concat(islets.map(([x, y], i) => suivre({ id: 'falaise', at: [x, y, -4.1], s: [1.05, 1.1, 1], ry: i * 1.3, tint: '#d9cbd8' }))) }
  }, [k, sim])
  useFrame(() => void (ref.current && (ref.current.visible = ile(sim.section) === k)))
  return (
    <group ref={ref}>
      <Fixe poses={d.terrain} />
      <Fixe poses={d.far} shadow={false} />
      {sim.map === 'neige' && <NeigeToits sols={d.sols} />}
      {/* Arbres accrochés derrière le passage, jamais devant */}
      <Static
        mats={VEG}
        shadow={false}
        build={(kit) => {
          d.cherries.forEach(([x, y, s], i) => {
            const q = monde(x, y, -3.4 - (i % 3) * 0.5)
            cherry(kit, q.x, y, q.z, s, i + 2 + k)
          })
          d.bamboos.forEach(([x, y, z], i) =>
            bambooGrove(kit, x, z, 9, i + 20 + k, 1.2, y, (r, f) => {
              const q = monde(r, 0, f)
              return [q.x, q.z]
            }),
          )
        }}
      />
      {d.chutes.map(([x, y, z, w, h]) => (
        <group key={x} position={monde(x, y - h / 2, z)} rotation-y={cap(x)}>
          <Chute w={w} h={h} alpha={0.8} />
        </group>
      ))}
    </group>
  )
}

export function Decor({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const iles = useMemo(() => [...new Set(sim.rangs.map(ile))], [sim])
  const sky = useRef<THREE.Group>(null)
  useFrame(() => {
    // Vue plate : la caméra ne voit qu'une fente de ciel, le dégradé est tassé pour y tenir en entier
    sky.current?.position.set(fx.focus.x, fx.plat * (fx.focus.y - 1.5), fx.focus.z)
    sky.current?.scale.set(1, 1 - 0.91 * fx.plat, 1)
  })
  const T = THEMES[sim.map]
  return (
    <>
      <color attach="background" args={[T.brume]} />
      <fog attach="fog" args={[T.brume, ...T.fog]} />
      <group ref={sky}>
        <Sky radius={150} stops={T.ciel} />
      </group>
      <Astre sim={sim} fx={fx} T={T} />
      {iles.map((k) => (
        <Ile key={k} sim={sim} k={k} />
      ))}
      {T.vapeur && (
        <>
          <Bassin sim={sim} fx={fx} />
          <Vapeur sim={sim} fx={fx} />
          <Rais fx={fx} />
        </>
      )}
      <Brume fx={fx} T={T} />
      <Vol sim={sim} fx={fx} T={T} />
    </>
  )
}
