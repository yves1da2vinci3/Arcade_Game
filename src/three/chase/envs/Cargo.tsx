/**
 * Cargo Dock : quai de port industriel la nuit, sous la pluie. Asphalte mouillé à lignes jaunes, grillages,
 * conteneurs empilés, projecteurs sur mâts, grues et cargos au loin.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { CenterRig, ChaseObstacles, useConcrete, type ObstaclePalette } from '../ChaseObstacles'
import { drawCorrugated, FieldLines, rng, useTex } from '../envKit'

const PAL: ObstaclePalette = {
  plinth: '#4b4f56',
  plinthTop: '#62666d',
  wood: '#a37a4a',
  steel: '#4c5560',
  rail: '#a3a9b0',
  truss: '#5d6168',
  mat: '#cfc8b8',
  rope: '#c9a46a',
}

const CONTAINER_COLORS = ['#8c2f25', '#2c4f7c', '#b0702a', '#3e6b48', '#6d6f73', '#7a2a3a', '#2f6f7a']

/** Conteneurs empilés tout autour (instanciés). */
function Stacks() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const tex = useTex(128, drawCorrugated('#ffffff'), [3, 1])
  const list = useMemo(() => {
    const r = rng(21)
    const out: { x: number; y: number; z: number; rot: number; c: string }[] = []
    const add = (x: number, z: number, rot: number, levels: number) => {
      for (let l = 0; l < levels; l++) out.push({ x, y: 1.3 + l * 2.6, z, rot, c: CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)] })
    }
    for (let i = 0; i < 6; i++) add(-16 + i * 6.4, -14 - r() * 2, 0, 1 + Math.floor(r() * 3))
    for (let i = 0; i < 4; i++) add(-15 - r() * 2, -8 + i * 6.2, Math.PI / 2, 1 + Math.floor(r() * 3))
    for (let i = 0; i < 4; i++) add(15 + r() * 2, -8 + i * 6.2, Math.PI / 2, 1 + Math.floor(r() * 3))
    return out
  }, [])
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    list.forEach((b, i) => {
      d.position.set(b.x, b.y, b.z)
      d.rotation.set(0, b.rot, 0)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.set(b.c))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [list])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length]} castShadow receiveShadow frustumCulled={false}>
      <boxGeometry args={[6, 2.6, 2.4]} />
      <meshStandardMaterial map={tex} roughness={0.55} metalness={0.35} />
    </instancedMesh>
  )
}

/** Grillage : plan transparent à mailles. */
function Fence() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    g.strokeStyle = 'rgba(190,200,210,0.9)'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(64, 64)
    g.moveTo(64, 0)
    g.lineTo(0, 64)
    g.stroke()
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(40, 4)
    return t
  }, [])
  const F = 10.5
  return (
    <group>
      {[0, 2, 3].map((k) => {
        const horiz = k < 2
        const s = k % 2 ? 1 : -1
        return (
          <mesh key={k} position={horiz ? [0, 1.1, s * F] : [s * F, 1.1, 0]} rotation-y={horiz ? 0 : Math.PI / 2}>
            <planeGeometry args={[F * 2, 2.2]} />
            <meshStandardMaterial map={tex} transparent alphaTest={0.3} side={THREE.DoubleSide} metalness={0.6} roughness={0.4} />
          </mesh>
        )
      })}
    </group>
  )
}

/** Mât de projecteur : poteau, rampe de lampes, lumière. */
function Floodlight({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={5}>
        <cylinderGeometry args={[0.1, 0.14, 10, 8]} />
        <meshStandardMaterial color="#6d7177" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position-y={10.1} lookAt={[-x, 0, -z]}>
        <boxGeometry args={[1.6, 0.8, 0.15]} />
        <meshStandardMaterial color="#ffffff" emissive="#eef4ff" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      <pointLight position-y={9.5} intensity={140} distance={30} color="#dfe8ff" />
    </group>
  )
}

/** Grue portique au loin. */
function Crane({ x, z }: { x: number; z: number }) {
  const mat = <meshStandardMaterial color="#c08a24" roughness={0.6} metalness={0.4} />
  return (
    <group position={[x, -1, z]}>
      {[-3, 3].map((s) => (
        <mesh key={s} position={[s, 8, 0]}>
          <boxGeometry args={[0.6, 16, 0.6]} />
          {mat}
        </mesh>
      ))}
      <mesh position={[0, 16, -4]}>
        <boxGeometry args={[7, 0.8, 22]} />
        {mat}
      </mesh>
    </group>
  )
}

/** Pluie : traits qui tombent en boucle. */
function Rain() {
  const ref = useRef<THREE.LineSegments>(null)
  const N = 900
  const geo = useMemo(() => {
    const r = rng(3)
    const pos = new Float32Array(N * 6)
    for (let i = 0; i < N; i++) {
      const x = (r() - 0.5) * 30
      const y = r() * 14
      const z = (r() - 0.5) * 30
      pos.set([x, y, z, x + 0.03, y - 0.35, z], i * 6)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    const l = ref.current
    if (!l) return
    const a = l.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = a.array as Float32Array
    const fall = dt * 13
    for (let i = 0; i < N; i++) {
      const k = i * 6
      arr[k + 1] -= fall
      arr[k + 4] -= fall
      if (arr[k + 4] < 0) {
        arr[k + 1] += 14
        arr[k + 4] += 14
      }
    }
    a.needsUpdate = true
  })
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#9fb4d0" transparent opacity={0.35} />
    </lineSegments>
  )
}

export function CargoEnv({ sim }: { sim: ChaseSim }) {
  const asphalt = useConcrete('#2b2e33', 3)
  const outer = useConcrete('#24272b', 8)
  return (
    <>
      <color attach="background" args={['#0a0e16']} />
      <fog attach="fog" args={['#0a0e16', 26, 62]} />
      <ambientLight intensity={0.3} color="#8090b0" />
      <hemisphereLight args={['#6f80a8', '#101216', 0.5]} />
      <directionalLight
        position={[-5, 15, 6]}
        intensity={1.6}
        color="#dfe8ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      {/* Asphalte mouillé : reflets */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={asphalt} roughness={0.32} metalness={0.25} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.005} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial map={outer} roughness={0.4} metalness={0.2} />
      </mesh>
      <FieldLines color="#f2c21f" />
      <FieldLines color="#f2c21f" half={8.4} w={0.14} />
      {/* Quai et mer */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -1.4, -50]}>
        <planeGeometry args={[200, 50]} />
        <meshStandardMaterial color="#0c1a26" roughness={0.1} metalness={0.7} />
      </mesh>
      <Stacks />
      <Fence />
      <Floodlight x={-10} z={-10} />
      <Floodlight x={10} z={-10} />
      <Floodlight x={0} z={-12} />
      <Crane x={-14} z={-34} />
      <Crane x={8} z={-38} />
      {/* Cargo au large */}
      <mesh position={[22, 0.5, -44]}>
        <boxGeometry args={[26, 4, 5]} />
        <meshStandardMaterial color="#20252c" roughness={0.7} emissive="#ffcf8a" emissiveIntensity={0.03} />
      </mesh>
      <Rain />
      <ChaseObstacles list={chaseArenaOf('cargo').obstacles} pal={PAL} />
      <CenterRig sim={sim} pal={PAL} />
    </>
  )
}
