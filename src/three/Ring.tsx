import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { useSim } from '../game/SimContext'
import { RULES } from '../game/config'
import { makeMatTexture } from './textures'

/** Durée de l'enfoncement dans les cordes (simulation). */
const ROPE_IN = RULES.rope.inT

export const RING = {
  half: 4.7,
  postAt: 4.35,
  height: 1.1,
  ropeY: [0.48, 0.88, 1.28],
}

export const SIDE_COLORS = ['#ff4fd8', '#3fd0ff', '#ff9a3d', '#a04fff']

/** Corde qui encaisse un boxeur : elle se tend jusqu'à `PULL` m au point touché, puis vibre en s'amortissant. */
const PULL = 0.55
const PLUCK_LIFE = 1.3
/** Impact sur un côté du ring : position le long de la corde (m, depuis son milieu) et temps écoulé. */
interface Pluck {
  at: number
  t: number
}

function Rope({ from, to, y, color, pluck }: { from: [number, number]; to: [number, number]; y: number; color: string; pluck: Pluck }) {
  const [x1, z1] = from
  const [x2, z2] = to
  const len = Math.hypot(x2 - x1, z2 - z1)
  // Axe du cylindre (son y) le long de la corde, son x vers l'extérieur du ring : la flèche se fait en x
  const quat = useMemo(() => {
    const along = new THREE.Vector3(x2 - x1, 0, z2 - z1).normalize()
    const out = new THREE.Vector3(x1 + x2, 0, z1 + z2).normalize()
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, along, new THREE.Vector3().crossVectors(out, along)))
  }, [x1, z1, x2, z2])
  const geo = useMemo(() => new THREE.CylinderGeometry(0.038, 0.038, len, 10, 28), [len])
  const rest = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo])
  const bent = useRef(false)
  // La corde du milieu prend le dos en plein, celles du haut et du bas un peu moins
  const share = y === RING.ropeY[1] ? 1 : 0.75
  useFrame(() => {
    const on = pluck.t < PLUCK_LIFE
    if (!on && !bent.current) return
    bent.current = on
    const k = pluck.t
    const pull = !on ? 0 : PULL * share * (k < ROPE_IN ? Math.sin((Math.PI / 2) * (k / ROPE_IN)) : Math.exp(-4.2 * (k - ROPE_IN)) * Math.cos(2 * Math.PI * 5.5 * (k - ROPE_IN)))
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const s = rest[3 * i + 1]
      const u = s < pluck.at ? (s + len / 2) / (pluck.at + len / 2) : (len / 2 - s) / (len / 2 - pluck.at)
      pos.setX(i, rest[3 * i] + pull * Math.pow(Math.min(1, Math.max(0, u)), 1.25))
    }
    pos.needsUpdate = true
  })
  return (
    <mesh position={[(x1 + x2) / 2, y, (z1 + z2) / 2]} quaternion={quat} geometry={geo} frustumCulled={false}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.6} roughness={0.35} />
    </mesh>
  )
}

export function Ring() {
  const matTex = useMemo(() => makeMatTexture(), [])
  const P = RING.postAt
  const corners: [number, number][] = [
    [-P, -P],
    [P, -P],
    [P, P],
    [-P, P],
  ]
  // Un boxeur projeté dans les cordes : le côté touché se tend puis vibre
  const sim = useSim()
  const plucks = useMemo<Pluck[]>(() => corners.map(() => ({ at: 0, t: 99 })), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type !== 'ropes') return
        // Côtés dans l'ordre des coins : z = -P, x = P, z = P, x = -P
        const side = Math.abs(e.x) > Math.abs(e.z) ? (e.x > 0 ? 1 : 3) : e.z > 0 ? 2 : 0
        const [a, b] = [corners[side], corners[(side + 1) % 4]]
        const s = ((e.x - (a[0] + b[0]) / 2) * (b[0] - a[0]) + (e.z - (a[1] + b[1]) / 2) * (b[1] - a[1])) / (2 * P)
        plucks[side].at = THREE.MathUtils.clamp(s, -P * 0.85, P * 0.85)
        plucks[side].t = 0
      }),
    [sim, plucks], // eslint-disable-line react-hooks/exhaustive-deps
  )
  useFrame((_, dt) => {
    if (sim.superT <= 0) for (const p of plucks) p.t += Math.min(dt, 0.05) * sim.timeScale
  })
  const padColors = ['#3fd0ff', '#ff4fd8', '#ff9a3d', '#a04fff']

  return (
    <group>
      {/* Plateforme */}
      <mesh position={[0, -RING.height / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[RING.half * 2, RING.height, RING.half * 2]} />
        <meshStandardMaterial color="#1b1030" roughness={0.7} metalness={0.2} />
      </mesh>
      {/* Tapis */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} receiveShadow>
        <planeGeometry args={[RING.half * 2 - 0.05, RING.half * 2 - 0.05]} />
        <meshStandardMaterial map={matTex} roughness={0.85} metalness={0} />
      </mesh>

      {/* Liserés néon de la plateforme */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2
        const color = SIDE_COLORS[i]
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0, -0.04, RING.half + 0.01]}>
              <boxGeometry args={[RING.half * 2 + 0.02, 0.05, 0.04]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={3} />
            </mesh>
            <mesh position={[0, -RING.height + 0.05, RING.half + 0.01]}>
              <boxGeometry args={[RING.half * 2 + 0.02, 0.035, 0.04]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} />
            </mesh>
            {/* Lignes au sol autour du ring */}
            <mesh position={[0, -RING.height + 0.01, RING.half + 1.4]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[RING.half * 2 + 2.8, 0.07]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <mesh position={[0, -RING.height + 0.01, RING.half + 2.6]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[RING.half * 2 + 5.2, 0.05]} />
              <meshBasicMaterial color={SIDE_COLORS[(i + 1) % 4]} toneMapped={false} />
            </mesh>
          </group>
        )
      })}

      {/* Poteaux + coussins */}
      {corners.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.8, 0]} castShadow>
            <cylinderGeometry args={[0.085, 0.1, 1.9, 16]} />
            <meshStandardMaterial color="#2a2340" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.78, 0]}>
            <sphereGeometry args={[0.11, 16, 12]} />
            <meshStandardMaterial color={padColors[i]} emissive={padColors[i]} emissiveIntensity={3} />
          </mesh>
          <RoundedBox
            args={[0.26, 1.15, 0.26]}
            radius={0.07}
            position={[-Math.sign(x) * 0.12, 0.88, -Math.sign(z) * 0.12]}
            castShadow
          >
            <meshStandardMaterial color={padColors[i]} roughness={0.45} emissive={padColors[i]} emissiveIntensity={0.25} />
          </RoundedBox>
        </group>
      ))}

      {/* Cordes */}
      {corners.map((c, i) => {
        const next = corners[(i + 1) % 4]
        return RING.ropeY.map((y, k) => (
          <Rope key={`${i}-${k}`} from={c} to={next} y={y} pluck={plucks[i]} color={k === 1 ? SIDE_COLORS[(i + 2) % 4] : SIDE_COLORS[i]} />
        ))
      })}

      {/* Marches d'accès */}
      {[
        [P + 0.95, P + 0.95, Math.PI / 4],
        [-P - 0.95, -P - 0.95, Math.PI + Math.PI / 4],
      ].map(([x, z, r], i) => (
        <group key={i} position={[x, -RING.height, z]} rotation-y={r}>
          {[0, 1, 2].map((s) => (
            <mesh key={s} position={[0, 0.17 + s * 0.3, 0.45 - s * 0.32]} castShadow receiveShadow>
              <boxGeometry args={[1.1, 0.34 + s * 0.3, 0.34]} />
              <meshStandardMaterial color="#231538" roughness={0.6} metalness={0.3} />
            </mesh>
          ))}
        </group>
      ))}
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
