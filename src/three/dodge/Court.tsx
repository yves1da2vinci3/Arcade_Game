import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
import { useDodge } from './context'

const W = DODGE.halfW
const D = DODGE.halfD
const LINE = 0.07
const CYAN = '#3fd0ff'
const PINK = '#ff4fd8'
const VIOLET = '#9b5cff'

/** Bande néon posée au sol, de (x1, z1) à (x2, z2). */
function Line({ a, b, color, w = LINE }: { a: [number, number]; b: [number, number]; color: string; w?: number }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  return (
    <mesh position={[(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2]} rotation={[-Math.PI / 2, 0, -ang]}>
      <planeGeometry args={[len, w]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

function Arc({ x, z, r, start, length, color }: { x: number; z: number; r: number; start: number; length: number; color: string }) {
  return (
    <mesh position={[x, 0.012, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - LINE / 2, r + LINE / 2, 64, 1, start, length]} />
      <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/** Panier lumineux derrière une ligne de fond (décor). */
function Hoop({ side }: { side: 1 | -1 }) {
  return (
    <group position={[side * (W + 1.6), 0, -0.4]} rotation-y={(-side * Math.PI) / 2}>
      <mesh position={[0, 1.6, 0]}>
        <boxGeometry args={[0.12, 3.2, 0.12]} />
        <meshStandardMaterial color="#20123a" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.3, 0.1]}>
        <boxGeometry args={[1.8, 1.05, 0.06]} />
        <meshStandardMaterial color="#1a0f2e" transparent opacity={0.75} roughness={0.2} />
      </mesh>
      <mesh position={[0, 3.3, 0.14]}>
        <ringGeometry args={[0.5, 0.56, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={side > 0 ? CYAN : PINK} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.95, 0.45]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.28, 0.025, 8, 32]} />
        <meshBasicMaterial color="#ff8a2e" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Terrain : parquet violet, lignes néon, murets lumineux, paniers. */
export function Court() {
  const floorMat = useMemo(() => {
    // Parquet : lattes légèrement contrastées (texture procédurale)
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const g = c.getContext('2d')!
    for (let i = 0; i < 32; i++) {
      const l = 22 + Math.random() * 6
      g.fillStyle = `hsl(268, 52%, ${l}%)`
      g.fillRect(i * 16, 0, 16, 256)
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.fillRect(i * 16, 0, 1, 256)
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(3, 2)
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.15 })
  }, [])
  return (
    <group>
      {/* Sol du gymnase */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[60, 40]} />
        <meshStandardMaterial color="#120a22" roughness={0.6} />
      </mesh>
      {/* Parquet du terrain */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={floorMat}>
        <planeGeometry args={[W * 2 + 1.2, D * 2 + 1.2]} />
      </mesh>
      {/* Lignes */}
      <Line a={[-W, -D]} b={[W, -D]} color={CYAN} w={0.1} />
      <Line a={[-W, D]} b={[W, D]} color={CYAN} w={0.1} />
      <Line a={[-W, -D]} b={[-W, D]} color={PINK} w={0.1} />
      <Line a={[W, -D]} b={[W, D]} color={PINK} w={0.1} />
      <Line a={[0, -D]} b={[0, D]} color={CYAN} />
      <Arc x={0} z={0} r={1.5} start={0} length={Math.PI * 2} color={CYAN} />
      <Arc x={0} z={0} r={0.45} start={0} length={Math.PI * 2} color={VIOLET} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Line a={[s * W, -1.6]} b={[s * (W - 2.6), -1.6]} color={PINK} />
          <Line a={[s * W, 1.6]} b={[s * (W - 2.6), 1.6]} color={PINK} />
          <Line a={[s * (W - 2.6), -1.6]} b={[s * (W - 2.6), 1.6]} color={PINK} />
          <Arc x={s * (W - 2.6)} z={0} r={1.6} start={s > 0 ? Math.PI / 2 : -Math.PI / 2} length={Math.PI} color={PINK} />
          <Arc x={s * W} z={0} r={D * 0.92} start={s > 0 ? Math.PI / 2 : -Math.PI / 2} length={Math.PI} color={VIOLET} />
        </group>
      ))}
      {/* Murets néon (pas devant la caméra) */}
      {[
        { p: [0, 0.3, -D - 0.75] as const, s: [W * 2 + 1.6, 0.6, 0.16] as const, c: CYAN },
        { p: [-W - 0.75, 0.3, 0] as const, s: [0.16, 0.6, D * 2 + 1.5] as const, c: PINK },
        { p: [W + 0.75, 0.3, 0] as const, s: [0.16, 0.6, D * 2 + 1.5] as const, c: PINK },
      ].map((m, i) => (
        <group key={i}>
          <mesh position={[m.p[0], m.p[1], m.p[2]]}>
            <boxGeometry args={[m.s[0], m.s[1], m.s[2]]} />
            <meshStandardMaterial color="#160c28" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[m.p[0], 0.62, m.p[2]]}>
            <boxGeometry args={[m.s[0], 0.05, m.s[2] + 0.02]} />
            <meshBasicMaterial color={m.c} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Hoop side={1} />
      <Hoop side={-1} />
    </group>
  )
}

const SHIRTS = ['#ff4fd8', '#3fd0ff', '#f7c548', '#6fd8a0', '#b79bff', '#ff9f6b', '#e8e8f0', '#2a2440']
const SKINS = ['#f1c7a0', '#d9a074', '#a9714b', '#7a4a2c', '#5a3520']

/** Public en gradins derrière et sur les côtés du terrain, qui saute quand ça tape. */
export function DodgeCrowd() {
  const { fx } = useDodge()
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const fans = useMemo(() => {
    const list: { x: number; y: number; z: number; rot: number; phase: number; speed: number }[] = []
    for (let row = 0; row < 5; row++) {
      const h = 0.5 + row * 0.55
      // Fond
      const zb = -D - 2 - row * 0.9
      for (let x = -W - 3; x <= W + 3; x += 0.55) if (Math.random() > 0.08) list.push({ x: x + (Math.random() - 0.5) * 0.15, y: h, z: zb, rot: 0, phase: Math.random() * 6.28, speed: 6 + Math.random() * 5 })
      // Côtés
      for (const s of [-1, 1]) {
        const xs = s * (W + 3.2 + row * 0.9)
        for (let z = -D - 1.5; z <= D - 0.5; z += 0.55)
          if (Math.random() > 0.08) list.push({ x: xs, y: h, z: z + (Math.random() - 0.5) * 0.15, rot: (-s * Math.PI) / 2, phase: Math.random() * 6.28, speed: 6 + Math.random() * 5 })
      }
    }
    return list
  }, [])
  const stands = useMemo(
    () =>
      Array.from({ length: 5 }, (_, row) => ({
        back: { pos: [0, (0.5 + row * 0.55) / 2, -D - 2 - row * 0.9] as [number, number, number], size: [W * 2 + 7, 0.5 + row * 0.55, 0.9] as [number, number, number] },
        side: [-1, 1].map((s) => ({ pos: [s * (W + 3.2 + row * 0.9), (0.5 + row * 0.55) / 2, -0.7] as [number, number, number], size: [0.9, 0.5 + row * 0.55, D * 2 + 1.6] as [number, number, number] })),
      })),
    [],
  )

  useEffect(() => {
    const c = new THREE.Color()
    fans.forEach((_, i) => {
      bodies.current?.setColorAt(i, c.set(SHIRTS[i % SHIRTS.length]))
      heads.current?.setColorAt(i, c.set(SKINS[(i * 7) % SKINS.length]))
    })
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true
  }, [fans])

  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const H = fx.hype
    const b = bodies.current
    const h = heads.current
    if (!b || !h) return
    fans.forEach((f, i) => {
      const y = f.y + Math.max(0, Math.sin(t * f.speed + f.phase)) * 0.18 * H
      dummy.position.set(f.x, y + 0.36, f.z)
      dummy.rotation.set(0, f.rot, 0)
      dummy.updateMatrix()
      b.setMatrixAt(i, dummy.matrix)
      dummy.position.y = y + 0.82
      dummy.updateMatrix()
      h.setMatrixAt(i, dummy.matrix)
    })
    b.instanceMatrix.needsUpdate = true
    h.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {stands.map((r, i) => (
        <group key={i}>
          <mesh position={r.back.pos}>
            <boxGeometry args={r.back.size} />
            <meshStandardMaterial color="#1a0f2c" roughness={0.9} />
          </mesh>
          {r.side.map((s, k) => (
            <mesh key={k} position={s.pos}>
              <boxGeometry args={s.size} />
              <meshStandardMaterial color="#1a0f2c" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      <instancedMesh ref={bodies} args={[undefined, undefined, fans.length]}>
        <capsuleGeometry args={[0.17, 0.36, 3, 8]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, fans.length]}>
        <sphereGeometry args={[0.13, 10, 8]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  )
}
