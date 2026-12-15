/**
 * Toits d'Abidjan : toit-terrasse au coucher du soleil (béton ocre-rouge tracé de blanc, parapets, garde-corps,
 * châteaux d'eau), immeubles et lagune au loin, palmiers, voisins aux balcons.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { CenterRig, ChaseObstacles, useConcrete, type ObstaclePalette } from '../ChaseObstacles'
import { Buildings, Crowd, drawWindows, FieldLines, Palm, rng, useTex, type Building, type Spot } from '../envKit'

const PAL: ObstaclePalette = {
  plinth: '#4a4a4f',
  plinthTop: '#6b5b4b',
  wood: '#b58a55',
  steel: '#7d8189',
  rail: '#a9adb3',
  truss: '#8f949b',
  mat: '#e8e2d6',
  rope: '#c9a46a',
}

const ROOF = 9.5
const COLORS = ['#e6c9a0', '#d9b48a', '#c98e6a', '#e7d6b8', '#cfa98a', '#b9a68f', '#e0bfa0', '#d6a07a']

function Sky() {
  const tex = useTex(
    256,
    (g, s) => {
      const grad = g.createLinearGradient(0, 0, 0, s)
      grad.addColorStop(0, '#5b6fa8')
      grad.addColorStop(0.45, '#f2b47a')
      grad.addColorStop(0.62, '#ffd59a')
      grad.addColorStop(1, '#f6c58c')
      g.fillStyle = grad
      g.fillRect(0, 0, s, s)
    },
    [1, 1],
  )
  return (
    <mesh>
      <sphereGeometry args={[90, 24, 16]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} toneMapped={false} />
    </mesh>
  )
}

/** Toit-terrasse : dalle, parapets, garde-corps, châteaux d'eau. */
function Rooftop() {
  const floor = useConcrete('#a35f48', 3)
  const slab = useConcrete('#8d7766', 6)
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={floor} roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.005} receiveShadow>
        <planeGeometry args={[ROOF * 2, ROOF * 2]} />
        <meshStandardMaterial map={slab} roughness={0.95} />
      </mesh>
      <FieldLines />
      {/* Corps de l'immeuble sous le toit */}
      <mesh position-y={-10.05} receiveShadow>
        <boxGeometry args={[ROOF * 2, 20, ROOF * 2]} />
        <meshStandardMaterial color="#c99a72" roughness={0.95} />
      </mesh>
      {/* Parapets et garde-corps */}
      {[0, 1, 2, 3].map((k) => {
        const horiz = k < 2
        const s = k % 2 ? 1 : -1
        return (
          <group key={k} position={horiz ? [0, 0, s * ROOF] : [s * ROOF, 0, 0]} rotation-y={horiz ? 0 : Math.PI / 2}>
            <mesh position-y={0.45} castShadow receiveShadow>
              <boxGeometry args={[ROOF * 2 + 0.3, 0.9, 0.3]} />
              <meshStandardMaterial color="#b48e73" roughness={0.9} />
            </mesh>
            <mesh position-y={1.35}>
              <boxGeometry args={[ROOF * 2, 0.05, 0.05]} />
              <meshStandardMaterial color="#8a8f96" metalness={0.8} roughness={0.35} />
            </mesh>
            {Array.from({ length: 12 }, (_, i) => (
              <mesh key={i} position={[-ROOF + (i + 0.5) * ((ROOF * 2) / 12), 1.12, 0]}>
                <cylinderGeometry args={[0.025, 0.025, 0.45, 6]} />
                <meshStandardMaterial color="#8a8f96" metalness={0.8} roughness={0.35} />
              </mesh>
            ))}
          </group>
        )
      })}
      {[
        [-8.4, -8.4],
        [8.4, -7.6],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.75, z]} castShadow>
          <cylinderGeometry args={[0.55, 0.55, 1.5, 16]} />
          <meshStandardMaterial color={i ? '#1f4f8a' : '#2b2b30'} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/** Quartier autour, lagune et tours du Plateau au loin. */
function City() {
  const windows = useTex(64, drawWindows('#ffffff', '#5a4a46'), [1, 1])
  const list = useMemo(() => {
    const r = rng(11)
    const out: Building[] = []
    // Voisins proches, toits plus bas
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2
      const d = 13 + r() * 18
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      if (z > 8 && Math.abs(x) < 14) continue // champ de la caméra
      const h = 6 + r() * 14
      out.push({ x, z, w: 3 + r() * 5, d: 3 + r() * 5, h, y: -20 + h * 0.6 + r() * 4, color: COLORS[i % COLORS.length] })
    }
    // Tours au loin, de l'autre côté de la lagune
    for (let i = 0; i < 16; i++) out.push({ x: -40 + i * 5.5 + r() * 2, z: -62 - r() * 8, w: 3 + r() * 3, d: 3, h: 10 + r() * 22, y: -6, color: '#c9c3c0' })
    return out
  }, [])
  return (
    <group>
      <Buildings list={list} windows={windows} />
      {/* Lagune */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -6, -48]}>
        <planeGeometry args={[160, 26]} />
        <meshStandardMaterial color="#c98b62" roughness={0.15} metalness={0.6} />
      </mesh>
      {/* Pont */}
      <mesh position={[-22, -4.8, -40]}>
        <boxGeometry args={[30, 0.4, 1.2]} />
        <meshStandardMaterial color="#9c8a7d" roughness={0.8} />
      </mesh>
      {[
        [-12, -11, 0, 7],
        [11, -12, 0, 6],
        [-14, 6, -6, 8],
        [15, 3, -5, 7],
        [-5, -17, -3, 9],
      ].map(([x, z, y, h], i) => (
        <Palm key={i} x={x} z={z} y={y} h={h} rot={i} />
      ))}
    </group>
  )
}

export function AbidjanEnv({ sim }: { sim: ChaseSim }) {
  const spots = useMemo<Spot[]>(() => {
    const out: Spot[] = []
    // Voisins aux balcons, à gauche et à droite
    for (let i = 0; i < 9; i++) out.push({ x: -11.5, y: -1.5, z: -6 + i * 0.7, rot: Math.PI / 2 })
    for (let i = 0; i < 9; i++) out.push({ x: 11.5, y: -1.2, z: -4 + i * 0.7, rot: -Math.PI / 2 })
    return out
  }, [])
  return (
    <>
      <color attach="background" args={['#f2b47a']} />
      <fog attach="fog" args={['#eeb07c', 30, 95]} />
      <Sky />
      <ambientLight intensity={0.45} color="#ffd9b0" />
      <hemisphereLight args={['#ffd7a0', '#6b4a3a', 0.7]} />
      <directionalLight
        position={[-12, 7, -12]}
        intensity={3.2}
        color="#ffb468"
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
      <directionalLight position={[8, 10, 10]} intensity={0.6} color="#a9b8ff" />
      <Rooftop />
      <City />
      {/* Balcons des voisins */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 11.5, -1.6, -2.5 + s * 1]} receiveShadow>
          <boxGeometry args={[1.6, 0.15, 7]} />
          <meshStandardMaterial color="#c9a184" roughness={0.9} />
        </mesh>
      ))}
      <Crowd spots={spots} energy={0.8} />
      <ChaseObstacles list={chaseArenaOf('abidjan').obstacles} pal={PAL} />
      <CenterRig sim={sim} pal={PAL} />
    </>
  )
}
