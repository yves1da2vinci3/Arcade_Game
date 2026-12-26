import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../../game/boxe/SimContext'
import { RULES } from '../../game/boxe/config'
import type { RingTheme } from './theme'
import { canvasTex } from '../commun/envKit'
import { RING } from './ringSize'

/** Durée de l'enfoncement dans les cordes (simulation). */
const ROPE_IN = RULES.rope.inT

/** Corde qui encaisse un boxeur : elle se tend jusqu'à `PULL` m au point touché, puis vibre en s'amortissant. */
const PULL = 0.55
const PLUCK_LIFE = 1.3
/** Impact sur un côté du ring : position le long de la corde (m, depuis son milieu) et temps écoulé. */
interface Pluck {
  at: number
  t: number
}
const P = RING.postAt
const CORNERS: [number, number][] = [
  [-P, -P],
  [P, -P],
  [P, P],
  [-P, P],
]

/** Flèche d'un côté touché, au point `s` de la corde (m, depuis son milieu) : 0 au repos. */
function bend(pluck: Pluck, s: number) {
  const k = pluck.t
  if (k >= PLUCK_LIFE) return 0
  const u = s < pluck.at ? (s + P) / (pluck.at + P) : (P - s) / (P - pluck.at)
  const pull = PULL * (k < ROPE_IN ? Math.sin((Math.PI / 2) * (k / ROPE_IN)) : Math.exp(-4.2 * (k - ROPE_IN)) * Math.cos(2 * Math.PI * 5.5 * (k - ROPE_IN)))
  return pull * Math.pow(Math.min(1, Math.max(0, u)), 1.25)
}
/** Les cordes du milieu prennent le dos en plein, celles du haut et du bas un peu moins. */
const shareOf = (i: number, n: number) => (i > 0 && i < n - 1 ? 1 : 0.75)

/** Repère d'un côté du ring : x vers l'extérieur, y le long de la corde. */
function sideFrame(side: number) {
  const [x1, z1] = CORNERS[side]
  const [x2, z2] = CORNERS[(side + 1) % 4]
  const along = new THREE.Vector3(x2 - x1, 0, z2 - z1).normalize()
  const out = new THREE.Vector3(x1 + x2, 0, z1 + z2).normalize()
  return { mid: new THREE.Vector3((x1 + x2) / 2, 0, (z1 + z2) / 2), along, out, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, along, new THREE.Vector3().crossVectors(out, along))) }
}

function Rope({ side, y, share, r, material, pluck }: { side: number; y: number; share: number; r: number; material: THREE.Material; pluck: Pluck }) {
  const { mid, quat } = useMemo(() => sideFrame(side), [side])
  const geo = useMemo(() => new THREE.CylinderGeometry(r, r, 2 * P, 10, 28), [r])
  useEffect(() => () => geo.dispose(), [geo])
  const rest = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo])
  const bent = useRef(false)
  useFrame(() => {
    const on = pluck.t < PLUCK_LIFE
    if (!on && !bent.current) return
    bent.current = on
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setX(i, rest[3 * i] + share * bend(pluck, rest[3 * i + 1]))
    pos.needsUpdate = true
  })
  return <mesh position={[mid.x, y, mid.z]} quaternion={quat} geometry={geo} material={material} frustumCulled={false} />
}

/** Attache verticale entre les cordes : elle suit la corde du milieu. */
function Tie({ side, s, y0, y1, color, pluck }: { side: number; s: number; y0: number; y1: number; color: string; pluck: Pluck }) {
  const { mid, along, out } = useMemo(() => sideFrame(side), [side])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    ref.current?.position.set(mid.x, (y0 + y1) / 2, mid.z).addScaledVector(along, s).addScaledVector(out, 0.9 * bend(pluck, s))
  })
  return (
    <mesh ref={ref} rotation-y={Math.atan2(out.x, out.z)} castShadow>
      <boxGeometry args={[0.07, y1 - y0 + 0.08, 0.1]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  )
}

/** Ring : tapis, cordes qui se tendent, et l'habillage de l'arène (estrade, poteaux, marches). */
export function Ring({ theme }: { theme: RingTheme }) {
  const matTex = useMemo(() => theme.mat(), [theme])
  useEffect(() => () => matTex.dispose(), [matTex])
  // Un boxeur projeté dans les cordes : le côté touché se tend puis vibre
  const sim = useSim()
  const plucks = useMemo<Pluck[]>(() => CORNERS.map(() => ({ at: 0, t: 99 })), [])
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type !== 'ropes') return
        // Côtés dans l'ordre des coins : z = -P, x = P, z = P, x = -P
        const side = Math.abs(e.x) > Math.abs(e.z) ? (e.x > 0 ? 1 : 3) : e.z > 0 ? 2 : 0
        const [a, b] = [CORNERS[side], CORNERS[(side + 1) % 4]]
        const s = ((e.x - (a[0] + b[0]) / 2) * (b[0] - a[0]) + (e.z - (a[1] + b[1]) / 2) * (b[1] - a[1])) / (2 * P)
        plucks[side].at = THREE.MathUtils.clamp(s, -P * 0.85, P * 0.85)
        plucks[side].t = 0
      }),
    [sim, plucks],
  )
  useFrame((_, dt) => {
    if (sim.superT <= 0) for (const p of plucks) p.t += Math.min(dt, 0.05) * sim.timeScale
  })
  const { ropes, ropePaint, ropeR = 0.038, ties, Body } = theme
  // Une matière par corde et par côté : le côté donne sa couleur aux tubes de la salle néon
  const mats = useMemo(() => {
    const map = ropePaint ? canvasTex(64, ropePaint, [1, 46]) : null
    return ropes.map((r) => {
      const one = (color: string) => new THREE.MeshStandardMaterial({ map, color, emissive: r.glow ? color : '#000000', emissiveIntensity: r.glow ?? 0, roughness: r.glow ? 0.35 : 0.6 })
      const cols = r.color.split(',')
      return CORNERS.map((_, i) => one(cols[i % cols.length]))
    })
  }, [ropes, ropePaint])
  useEffect(
    () => () =>
      mats.flat().forEach((m) => {
        m.map?.dispose()
        m.dispose()
      }),
    [mats],
  )

  return (
    <group>
      {/* Tapis */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[RING.half * 2 - 0.05, RING.half * 2 - 0.05]} />
        <meshStandardMaterial map={matTex} roughness={0.85} metalness={0} />
      </mesh>
      {CORNERS.map((_, i) => ropes.map((r, k) => <Rope key={`${i}-${k}`} side={i} y={r.y} share={shareOf(k, ropes.length)} r={ropeR} pluck={plucks[i]} material={mats[k][i]} />))}
      {ties && CORNERS.map((_, i) => [-P / 3, P / 3].map((s) => <Tie key={`${i}-${s}`} side={i} s={s} y0={ropes[0].y} y1={ropes[ropes.length - 1].y} color={ties} pluck={plucks[i]} />))}
      <Body />
    </group>
  )
}

/** Petit utilitaire réutilisé par la structure (poutres). */
export function segmentMatrix(a: THREE.Vector3, b: THREE.Vector3, radius: number, m = new THREE.Matrix4()) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5)
  return m.compose(mid, q, new THREE.Vector3(radius, len, radius))
}
