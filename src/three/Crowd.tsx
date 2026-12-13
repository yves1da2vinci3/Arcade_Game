import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../game/SimContext'
import { RING_ROT } from '../game/config'
import { SIDE_COLORS } from './Ring'

const ROWS = 10
const FLOOR_Y = -1.1
const STEP_H = 0.42
const ROW_D = 0.85
const FIRST_D = 8.6

const SHIRTS = ['#e8364f', '#2aa6e6', '#f2b51d', '#2fc46f', '#8a5cff', '#ff7a2e', '#ff4fd8', '#eeeeee', '#3a3a55', '#1fb5a8', '#c2185b', '#5c6bc0']
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#d99a6c']

interface Fan {
  x: number
  y: number
  z: number
  rot: number
  phase: number
  speed: number
  cheer: boolean
  scale: number
}

/** Public en gradins (instancié) qui saute plus fort quand les coups pleuvent. */
export function Crowd() {
  const sim = useSim()
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)
  const hype = useRef(0.3)

  const { fans, cheerIdx, stands } = useMemo(() => {
    const fans: Fan[] = []
    const stands: { pos: [number, number, number]; size: [number, number, number]; rot: number }[] = []
    const c = Math.cos(RING_ROT)
    const s = Math.sin(RING_ROT)
    for (let side = 0; side < 4; side++) {
      const rot = (side * Math.PI) / 2
      const nx = Math.sin(rot)
      const nz = Math.cos(rot)
      for (let r = 0; r < ROWS; r++) {
        const d = FIRST_D + r * ROW_D
        const h = (r + 1) * STEP_H
        stands.push({ pos: [nx * (d + ROW_D / 2), FLOOR_Y + h / 2, nz * (d + ROW_D / 2)], size: [2 * (d + ROW_D), h, ROW_D], rot })
        const n = Math.floor((2 * d) / 0.5)
        for (let k = 0; k < n; k++) {
          const u = -d + (k + 0.5) * ((2 * d) / n) + (Math.random() - 0.5) * 0.12
          const px = nx * (d + 0.4) + nz * u
          const pz = nz * (d + 0.4) - nx * u
          const wx = px * c + pz * s
          const wz = -px * s + pz * c
          if (wz > 4.5 && Math.abs(wx) < 10) continue // devant la caméra : ne pas masquer le ring
          if (Math.random() < 0.06) continue // places vides
          fans.push({
            x: px,
            y: FLOOR_Y + h,
            z: pz,
            rot: rot + Math.PI + (Math.random() - 0.5) * 0.4,
            phase: Math.random() * Math.PI * 2,
            speed: 6 + Math.random() * 5,
            cheer: Math.random() < 0.38,
            scale: 0.9 + Math.random() * 0.22,
          })
        }
      }
    }
    const cheerIdx = fans.map((f, i) => (f.cheer ? i : -1)).filter((i) => i >= 0)
    return { fans, cheerIdx, stands }
  }, [])

  // Couleurs par instance
  useEffect(() => {
    const col = new THREE.Color()
    fans.forEach((_, i) => {
      bodies.current?.setColorAt(i, col.set(SHIRTS[Math.floor(Math.random() * SHIRTS.length)]))
      heads.current?.setColorAt(i, col.set(SKINS[Math.floor(Math.random() * SKINS.length)]))
    })
    cheerIdx.forEach((fi, k) => {
      const skin = SKINS[fi % SKINS.length]
      arms.current?.setColorAt(k * 2, col.set(skin))
      arms.current?.setColorAt(k * 2 + 1, col.set(skin))
    })
    ;[bodies, heads, arms].forEach((r) => {
      if (r.current?.instanceColor) r.current.instanceColor.needsUpdate = true
    })
  }, [fans, cheerIdx])

  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'hit') hype.current = Math.min(1, hype.current + (e.strong ? 0.55 : 0.12))
        if (e.type === 'ko' || (e.type === 'phase' && e.phase !== 'intro')) hype.current = 1
      }),
    [sim],
  )

  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    hype.current = Math.max(0.22, hype.current - dt * 0.35)
    const H = hype.current
    const b = bodies.current
    const h = heads.current
    const a = arms.current
    if (!b || !h || !a) return
    let k = 0
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i]
      const jump = Math.max(0, Math.sin(t * f.speed + f.phase)) * 0.16 * H + Math.sin(t * 2 + f.phase) * 0.015
      const y = f.y + jump
      dummy.position.set(f.x, y + 0.36 * f.scale, f.z)
      dummy.rotation.set(0, f.rot, 0)
      dummy.scale.setScalar(f.scale)
      dummy.updateMatrix()
      b.setMatrixAt(i, dummy.matrix)
      dummy.position.y = y + 0.82 * f.scale
      dummy.updateMatrix()
      h.setMatrixAt(i, dummy.matrix)
      if (f.cheer) {
        const wave = Math.sin(t * f.speed * 0.6 + f.phase) * 0.35 * (0.4 + H)
        for (const side of [-1, 1]) {
          dummy.position.set(f.x, y + 0.88 * f.scale, f.z)
          dummy.rotation.set(0, f.rot, side * (0.35 + wave))
          dummy.translateX(side * 0.12 * f.scale)
          dummy.translateY(0.12 * f.scale)
          dummy.updateMatrix()
          a.setMatrixAt(k++, dummy.matrix)
        }
      }
    }
    b.instanceMatrix.needsUpdate = true
    h.instanceMatrix.needsUpdate = true
    a.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {stands.map((st, i) => (
        <mesh key={i} position={st.pos} rotation-y={st.rot} receiveShadow>
          <boxGeometry args={st.size} />
          <meshStandardMaterial color="#1a0f2c" roughness={0.9} />
        </mesh>
      ))}
      {/* Barrière néon devant le premier rang */}
      {[0, 1, 2, 3].map((side) => {
        const rot = (side * Math.PI) / 2
        return (
          <group key={side} rotation-y={rot}>
            <mesh position={[0, FLOOR_Y + 0.4, FIRST_D - 0.35]}>
              <boxGeometry args={[2 * FIRST_D, 0.8, 0.08]} />
              <meshStandardMaterial color="#120a1f" roughness={0.6} metalness={0.4} />
            </mesh>
            <mesh position={[0, FLOOR_Y + 0.82, FIRST_D - 0.35]}>
              <boxGeometry args={[2 * FIRST_D, 0.04, 0.1]} />
              <meshStandardMaterial color={SIDE_COLORS[side]} emissive={SIDE_COLORS[side]} emissiveIntensity={2.4} />
            </mesh>
          </group>
        )
      })}
      <instancedMesh ref={bodies} args={[undefined, undefined, fans.length]} castShadow={false}>
        <capsuleGeometry args={[0.17, 0.36, 3, 8]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, fans.length]}>
        <sphereGeometry args={[0.13, 10, 8]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, cheerIdx.length * 2]}>
        <capsuleGeometry args={[0.045, 0.3, 3, 6]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  )
}
