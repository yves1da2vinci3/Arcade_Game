/**
 * Dojo de nuit : cour en dalles de pierre bordée d'un plancher, bassin à koïs, lanternes, pavillons aux toits
 * de tuiles, bambous et cerisiers en fleurs.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { CenterRig, ChaseObstacles, type ObstaclePalette } from '../ChaseObstacles'
import { Crowd, drawPlanks, drawTiles, FieldLines, rng, useTex, type Spot } from '../envKit'

const PAL: ObstaclePalette = {
  plinth: '#9a6a3c',
  plinthTop: '#b9854f',
  wood: '#8a5a32',
  steel: '#55585e',
  rail: '#7b7f86',
  truss: '#4a3a2c',
  mat: '#b9c27a',
  rope: '#c4a066',
}

const DECK = 9

function Ground() {
  const stone = useTex(512, drawTiles('#6c6e72', '#76787c', '#3f4044', 7, 4), [2, 2])
  const deck = useTex(256, drawPlanks('#6e4a2c', 8), [8, 8])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={stone} roughness={0.85} />
      </mesh>
      {/* Plancher autour de la cour */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[DECK * 2, DECK * 2]} />
        <meshStandardMaterial map={deck} roughness={0.8} />
      </mesh>
      <mesh position-y={-0.45}>
        <boxGeometry args={[DECK * 2, 0.8, DECK * 2]} />
        <meshStandardMaterial color="#3c2a1c" roughness={0.9} />
      </mesh>
      <FieldLines color="#e9e2d0" opacity={0.6} />
      {/* Tatamis près des coins de départ */}
      {[
        [-5, -5],
        [5, 5],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.015, z]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[1.8, 1.8]} />
          <meshStandardMaterial color="#b6bd78" roughness={0.9} />
        </mesh>
      ))}
      {/* Garde-corps rouges au fond du plancher */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * DECK, 0, -2]} rotation-y={Math.PI / 2}>
          <mesh position-y={0.9}>
            <boxGeometry args={[12, 0.1, 0.1]} />
            <meshStandardMaterial color="#9b2a26" roughness={0.6} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[-6 + i * 1.5, 0.45, 0]} castShadow>
              <boxGeometry args={[0.12, 0.9, 0.12]} />
              <meshStandardMaterial color="#9b2a26" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/** Bassin autour, nénuphars et koïs qui tournent. */
function Pond() {
  const koi = useRef<THREE.Group>(null)
  const fish = useMemo(() => {
    const r = rng(5)
    return Array.from({ length: 10 }, () => ({ r: DECK + 1.5 + r() * 4, a: r() * Math.PI * 2, s: (0.08 + r() * 0.1) * (r() < 0.5 ? 1 : -1), c: r() < 0.6 ? '#ff6a2a' : '#f2f0ea' }))
  }, [])
  useFrame((_, dt) => {
    const g = koi.current
    if (!g) return
    g.children.forEach((m, i) => {
      const f = fish[i]
      f.a += f.s * dt
      m.position.set(Math.cos(f.a) * f.r, -0.55, Math.sin(f.a) * f.r)
      m.rotation.y = -f.a + (f.s > 0 ? 0 : Math.PI)
    })
  })
  const pads = useMemo(() => {
    const r = rng(9)
    return Array.from({ length: 30 }, () => {
      const a = r() * Math.PI * 2
      const d = DECK + 1 + r() * 6
      return [Math.cos(a) * d, Math.sin(a) * d, 0.2 + r() * 0.25] as const
    })
  }, [])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.6}>
        <ringGeometry args={[DECK * 1.05, DECK + 9, 48]} />
        <meshStandardMaterial color="#123033" roughness={0.08} metalness={0.4} />
      </mesh>
      {pads.map(([x, z, r], i) => (
        <mesh key={i} position={[x, -0.58, z]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[r, 10]} />
          <meshStandardMaterial color="#3e7a3a" roughness={0.7} />
        </mesh>
      ))}
      <group ref={koi}>
        {fish.map((f, i) => (
          <mesh key={i} scale={[0.12, 0.06, 0.35]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color={f.c} emissive={f.c} emissiveIntensity={0.25} roughness={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Pavillon : socle, murs clairs, toit de tuiles sombre. */
function Pavilion({ x, z, rot = 0, w = 7 }: { x: number; z: number; rot?: number; w?: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position-y={0.4}>
        <boxGeometry args={[w + 0.6, 0.8, 4.6]} />
        <meshStandardMaterial color="#5a5a5e" roughness={0.9} />
      </mesh>
      <mesh position-y={2.4} castShadow>
        <boxGeometry args={[w, 3.2, 4]} />
        <meshStandardMaterial color="#e8dcc4" emissive="#ffcf8a" emissiveIntensity={0.08} roughness={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 2.4, s * 2.02]}>
          <planeGeometry args={[w * 0.9, 2.6]} />
          <meshStandardMaterial color="#ffd89a" emissive="#ffb85c" emissiveIntensity={0.5} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      <mesh position-y={4.6} rotation-y={Math.PI / 4} scale={[w * 0.82, 1, 4.1]} castShadow>
        <coneGeometry args={[0.95, 1.8, 4]} />
        <meshStandardMaterial color="#25282f" roughness={0.6} flatShading />
      </mesh>
    </group>
  )
}

function Lantern({ x, z, h = 1.6, light = false }: { x: number; z: number; h?: number; light?: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={h / 2}>
        <cylinderGeometry args={[0.06, 0.08, h, 6]} />
        <meshStandardMaterial color="#5b5d62" roughness={0.8} />
      </mesh>
      <mesh position-y={h + 0.2}>
        <cylinderGeometry args={[0.2, 0.2, 0.4, 10]} />
        <meshStandardMaterial color="#ffd38a" emissive="#ffae4a" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      {light && <pointLight position-y={h + 0.3} intensity={9} distance={9} color="#ffb05c" />}
    </group>
  )
}

function Bamboo({ x, z, n = 9 }: { x: number; z: number; n?: number }) {
  const stems = useMemo(() => {
    const r = rng(Math.round(x * 13 + z * 7) + 99)
    return Array.from({ length: n }, () => [x + (r() - 0.5) * 2.4, z + (r() - 0.5) * 2.4, 5 + r() * 4] as const)
  }, [x, z, n])
  return (
    <group>
      {stems.map(([sx, sz, h], i) => (
        <mesh key={i} position={[sx, h / 2 - 0.6, sz]}>
          <cylinderGeometry args={[0.05, 0.06, h, 6]} />
          <meshStandardMaterial color="#4e7a35" roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

function Sakura({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, -0.6, z]}>
      <mesh position-y={1.5}>
        <cylinderGeometry args={[0.12, 0.2, 3, 7]} />
        <meshStandardMaterial color="#4a3428" roughness={0.9} />
      </mesh>
      {[
        [0, 3.4, 0, 1.4],
        [0.9, 3.0, 0.3, 1.0],
        [-0.8, 3.1, -0.2, 1.1],
      ].map(([px, py, pz, r], i) => (
        <mesh key={i} position={[px, py, pz]}>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color="#f0a7c4" emissive="#f08ab4" emissiveIntensity={0.15} roughness={0.8} flatShading />
        </mesh>
      ))}
    </group>
  )
}

export function DojoEnv({ sim }: { sim: ChaseSim }) {
  const spots = useMemo<Spot[]>(
    () => [
      ...Array.from({ length: 5 }, (_, i) => ({ x: -9 + i * 0.8, y: 0.8, z: -17.2, rot: 0 })),
      ...Array.from({ length: 5 }, (_, i) => ({ x: 6 + i * 0.8, y: 0.8, z: -17.2, rot: 0 })),
    ],
    [],
  )
  return (
    <>
      <color attach="background" args={['#0d1222']} />
      <fog attach="fog" args={['#0d1222', 24, 52]} />
      <ambientLight intensity={0.35} color="#7d8cc9" />
      <hemisphereLight args={['#5a6cb0', '#1a1410', 0.55]} />
      <directionalLight
        position={[6, 14, 4]}
        intensity={1.4}
        color="#b7c6ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <Ground />
      <Pond />
      <Pavilion x={-8} z={-19} />
      <Pavilion x={8} z={-19} />
      <Pavilion x={-19} z={-4} rot={Math.PI / 2} w={8} />
      <Pavilion x={19} z={-4} rot={-Math.PI / 2} w={8} />
      <Crowd spots={spots} energy={0.4} />
      <Lantern x={-8.4} z={-8.4} light />
      <Lantern x={8.4} z={-8.4} light />
      <Lantern x={-8.4} z={8.4} light />
      <Lantern x={8.4} z={8.4} light />
      <Lantern x={0} z={-8.6} light />
      <Lantern x={-8.6} z={0} />
      <Lantern x={8.6} z={0} />
      <Bamboo x={-14} z={-13} />
      <Bamboo x={14} z={-13} />
      <Bamboo x={-3} z={-21} n={12} />
      <Bamboo x={3.5} z={-21} n={12} />
      <Sakura x={-15} z={6} />
      <Sakura x={15} z={7} />
      <Sakura x={-12} z={-15} />
      <ChaseObstacles list={chaseArenaOf('dojo').obstacles} pal={PAL} />
      <CenterRig sim={sim} pal={PAL} />
    </>
  )
}
