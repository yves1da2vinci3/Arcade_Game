/**
 * Décor du Relais des Lanternes : passerelles sur falaises, garde-corps, lanternes suspendues, et derrière, pagodes et pics dans
 * la brume du crépuscule. Tout est posé d'après les boîtes de src/game/relais/level.ts : une plateforme déplacée là-bas l'est ici.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SECTIONS, SOLIDS } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { canvasTex, rng } from '../chase/envKit'
import { bambooGrove, cherry, JAPAN_MATS } from '../chase/japan'
import { BASE_MATS } from '../chase/props'
import { Sky } from '../chase/scenery'
import { Static } from '../chase/Static'
import { cap, monde } from './chemin'
import { Fixe, type Pose } from './Pieces'
import type { RelaisFx } from './scene'

export const BRUME = '#b98aa0'

const SOLS = SOLIDS.filter((s) => s.kind === 'sol')
const near = (x: number, l: number[], d: number) => l.some((v) => Math.abs(v - x) < d)

/** Pose pensée à plat, mise à sa place le long du parcours. */
const suivre = (p: Pose): Pose => {
  const q = monde(...p.at)
  return { ...p, at: [q.x, q.y, q.z], ry: (p.ry ?? 0) + cap(p.at[0]) }
}

function terrain(): Pose[] {
  const R = rng(11)
  const out: Pose[] = []
  /** Rien devant ni derrière ces points : mécanismes et portes doivent se lire. */
  const busy = SECTIONS.flatMap((s) => [s.crank, s.lever, s.gong, s.boost, ...(s.plates ?? []), ...s.posts.map((p) => p.x)].filter((x): x is number => x !== undefined)).concat(SOLIDS.filter((s) => s.kind === 'porte' || s.kind === 'panneau').map((s) => s.x0))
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
      // Le volet de la section 3 arrive du fond : rien sur sa route
      if (Math.abs(x - 111.7) > 1.1) out.push({ id: 'rambarde', at: [x, s.top, -1.42], s: [k, 1, 1] })
    }
    // Falaises : assez serrées pour ne pas laisser de jour, chacune tournée et étirée à sa façon
    // La roche reste en retrait du bord : celui qui se hisse passe devant, pas dedans
    const inset = s.top > 1 ? 0.75 : 0.35
    const rock = w - 2 * inset
    const c = Math.max(1, Math.round(rock / 3.1))
    for (let i = 0; i < c; i++) {
      const cw = rock / c
      out.push({ id: 'falaise', at: [s.x0 + inset + (i + 0.5) * cw, s.top - 0.36, -0.1], ry: i % 2 ? Math.PI : 0, s: [Math.min(1.05, (cw + 0.3) / 4), 0.9 + R() * 0.35, 0.92], tint: ['#ffffff', '#f3e4e0', '#e6e0ee'][Math.floor(R() * 3)] })
    }
    // Lanternes de pierre au bord du fond
    for (let x = s.x0 + 1.6; x < s.x1 - 1; x += 6.3) if (!near(x, busy, 1.4)) out.push({ id: 'lanterne_pierre', at: [x, s.top, -1.12], s: 0.82, ry: 0.4 })
  }
  // Guirlandes de lanternes, tendues derrière le passage
  for (let x = -6; x < 150; x += 1.9) {
    const h = SOLS.reduce((b, s) => (x > s.x0 - 1 && x < s.x1 + 1 ? Math.max(b, s.top) : b), 0)
    if (near(x, [55.1], 2.2) || (x > 63 && x < 79)) continue
    const u = ((x + 6) / 7.6) % 1
    out.push({ id: 'lanterne', at: [x, h + 4.5 - 3 * u * (1 - u), -3.9], s: 0.92 + 0.2 * R() })
  }
  for (const y of [9]) out.push({ id: 'portique', at: [71, 0, -1.65] }, { id: 'lanterne', at: [y + 58.4, 6.1, -1.65] }, { id: 'lanterne', at: [y + 65.6, 6.1, -1.65] })
  out.push({ id: 'porte', at: [55.12, 0, 0] })
  for (const s of SOLIDS) if (s.kind === 'panneau') out.push({ id: 'panneau_cadre', at: [(s.x0 + s.x1) / 2, s.bottom, 0] })
  for (const s of SECTIONS) {
    if (s.crank) out.push({ id: 'manivelle', at: [s.crank, 0, -0.42] })
    if (s.lever) out.push({ id: 'levier', at: [s.lever, 0, 0] })
    for (const x of s.plates ?? []) out.push({ id: 'dalle', at: [x, 0, 0] })
    for (const p of s.posts) out.push({ id: 'poteau', at: [p.x + (p.x < 70 || p.x > 100 ? 0.62 : -0.62) * (p.x > 100 ? 1 : -1), s.checkpoints.reduce((h, c) => (c[0] <= p.x ? c[1] : h), 0), -0.55] })
    if (s.gong) out.push({ id: 'gong_cadre', at: [s.gong, 3.4, 0] })
  }
  return out.map(suivre)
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

/** Nappes de brume au pied des falaises, et mer de nuages au loin. */
function Brume({ fx }: { fx: RelaisFx }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        k.addColorStop(0, 'rgba(255,214,206,0.62)')
        k.addColorStop(0.5, 'rgba(236,186,200,0.26)')
        k.addColorStop(1, 'rgba(220,170,196,0)')
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [],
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
          <spriteMaterial map={tex} depthWrite={false} fog={false} opacity={0.75} />
        </sprite>
      ))}
    </group>
  )
}

/** Pétales qui dérivent ; la rafale du piège les emporte vers la gauche. */
function Petales({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const N = 150
  const ref = useRef<THREE.InstancedMesh>(null)
  const st = useMemo(() => {
    const R = rng(9)
    return { gust: 0, o: new THREE.Object3D(), list: Array.from({ length: N }, () => ({ x: R() * 30 - 15, y: R() * 9 - 2, z: R() * 9 - 6.5, a: R() * 6, v: 0.6 + R() * 0.8 })) }
  }, [])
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
      p.x += (-0.5 - st.gust * 17 * p.v + Math.sin(clock.elapsedTime + p.a) * 0.3) * dt
      p.y += (-0.45 * p.v * (1 - st.gust) + Math.sin(clock.elapsedTime * 1.7 + p.a) * 0.25) * dt
      const rx = ((((p.x - fx.s + 16) % 32) + 32) % 32) - 16
      const ry = ((((p.y - fx.focus.y + 5) % 10) + 10) % 10) - 5
      p.x = fx.s + rx
      p.y = fx.focus.y + ry
      st.o.position.set(rx, p.y, p.z)
      st.o.rotation.set(clock.elapsedTime * p.v + p.a, p.a, clock.elapsedTime * 0.8 * p.v)
      st.o.scale.set(1 + st.gust * 2.2, 1, 1)
      st.o.updateMatrix()
      m.setMatrixAt(i, st.o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <planeGeometry args={[0.085, 0.06]} />
      <meshBasicMaterial color="#ffc2d2" side={THREE.DoubleSide} toneMapped={false} transparent opacity={0.9} />
    </instancedMesh>
  )
}

const COUCHANT = cap(144) + 0.1

/** Soleil bas, dans la brume, et son halo : suivent la caméra comme un astre lointain. */
function Soleil({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const ref = useRef<THREE.Group>(null)
  const halo = useMemo(
    () =>
      canvasTex(256, (g, s) => {
        const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
        k.addColorStop(0, 'rgba(255,226,170,0.95)')
        k.addColorStop(0.13, 'rgba(255,206,150,0.9)')
        k.addColorStop(0.16, 'rgba(255,178,128,0.42)')
        k.addColorStop(0.5, 'rgba(255,150,120,0.13)')
        k.addColorStop(1, 'rgba(255,140,120,0)')
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    [],
  )
  useFrame(() => {
    // Section 3 : il attend au bout du virage, derrière le gong, et se découvre en tournant
    if (sim.section === 2) ref.current?.position.set(fx.focus.x - Math.sin(COUCHANT) * 92, 13, fx.focus.z - Math.cos(COUCHANT) * 92)
    else ref.current?.position.set(fx.focus.x * 0.93 + 9, 9, -92)
  })
  return (
    <group ref={ref}>
      <sprite scale={[62, 62, 1]} renderOrder={-1}>
        <spriteMaterial map={halo} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

const VEG = { ...BASE_MATS, ...JAPAN_MATS }

export function Decor({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const T = useMemo(terrain, [])
  const L = useMemo(lointain, [])
  const sky = useRef<THREE.Group>(null)
  useFrame(() => sky.current?.position.set(fx.focus.x, 0, fx.focus.z))
  return (
    <>
      <color attach="background" args={[BRUME]} />
      <fog attach="fog" args={[BRUME, 20, 92]} />
      <group ref={sky}>
        <Sky
          radius={150}
          stops={[
            [0, '#2b2556'],
            [0.3, '#5a3f7c'],
            [0.42, '#a9608a'],
            [0.485, '#ee9a7e'],
            [0.51, '#ffc792'],
            [0.56, '#c98fa0'],
            [1, '#8a6a90'],
          ]}
        />
      </group>
      <Soleil sim={sim} fx={fx} />
      <Fixe poses={T} />
      <Fixe poses={L} shadow={false} />
      {/* Arbres accrochés derrière le passage, jamais devant */}
      <Static
        mats={VEG}
        shadow={false}
        build={(k) => {
          for (const [i, [x, y, s]] of ([[1.5, -0.6, 1.25], [13, -0.7, 1.05], [33, -0.5, 1.3], [43.5, -0.8, 1.5], [62, -0.7, 1.1], [84, -0.5, 1.45], [94, -0.8, 1.1], [114.5, -0.6, 1.1], [126, 3.1, 1.2], [147.5, 2.6, 1.6]] as const).entries()) {
            const q = monde(x, y, -3.4 - (i % 3) * 0.5)
            cherry(k, q.x, y, q.z, s, i + 2)
          }
          for (const [i, [x, y]] of ([[6.5, -1.4], [38.5, -1.4], [49, -1.4], [81, -1.4], [91, -1.4], [117, -1.4], [122, 2], [140, 1.6]] as const).entries()) bambooGrove(k, x, -4.6, 9, i + 20, 1.2, y, (r, f) => {
              const q = monde(r, 0, f)
              return [q.x, q.z]
            })
        }}
      />
      {/* Îlots sous les arbres */}
      <Fixe
        shadow={false}
        poses={[1.5, 6.5, 13, 33, 38.5, 43.5, 49, 62, 81, 84, 91, 94, 114.5, 117, 122, 126, 140, 147.5].map((x, i) => suivre({ id: 'falaise', at: [x, x > 119 && x < 131 ? 3 : x > 137 ? 2.5 : -0.75, -4.1], s: [1.05, 1.1, 1], ry: i * 1.3, tint: '#d9cbd8' }))}
      />
      <Brume fx={fx} />
      <Petales sim={sim} fx={fx} />
    </>
  )
}
