/**
 * Stade WCT : salle de compétition. Dalles de tapis bleues et lettrage « WCT » au sol, gradins pleins de
 * spectateurs, truss lumineux au-dessus, écran géant et bandeaux néon.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { CenterRig, ChaseObstacles, type ObstaclePalette } from '../ChaseObstacles'
import { canvasTex, Crowd, drawTiles, FieldLines, rng, useTex, type Spot } from '../envKit'

const PAL: ObstaclePalette = {
  plinth: '#1d2230',
  plinthTop: '#2a3142',
  wood: '#8a6a44',
  steel: '#1b1e26',
  rail: '#c9ccd2',
  truss: '#2b2f38',
  mat: '#1c4ea8',
  rope: '#e0b46a',
}

const BLUE = '#3fa9ff'
const PINK = '#ff3fa4'

/** Lettrage « WCT » au sol, au centre (sous le portique) et dans deux coins. */
function FloorLogo() {
  const tex = useMemo(
    () =>
      canvasTex(
        512,
        (g, s) => {
          g.clearRect(0, 0, s, s)
          g.fillStyle = 'rgba(255,255,255,0.85)'
          g.font = `900 ${s * 0.32}px Impact, "Arial Black", sans-serif`
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText('WCT', s / 2, s / 2)
        },
        [1, 1],
      ),
    [],
  )
  return (
    <group position-y={0.008}>
      {[
        [-4.4, -4.4, 4],
        [4.4, 4.4, 4],
      ].map(([x, z, w], i) => (
        <mesh key={i} position={[x, 0, z]} rotation={[-Math.PI / 2, 0, i ? Math.PI : 0]}>
          <planeGeometry args={[w, w]} />
          <meshBasicMaterial map={tex} transparent opacity={0.35} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Gradins : marches en pente sur 3 côtés, garnies de spectateurs. */
function Stands() {
  const spots = useMemo(() => {
    const r = rng(9)
    const out: Spot[] = []
    const rows = 6
    for (let side = 0; side < 3; side++) {
      for (let row = 0; row < rows; row++) {
        const d = 10.2 + row * 1.05
        const y = 0.45 + row * 0.55
        for (let k = -16; k <= 16; k++) {
          if (r() < 0.18) continue
          const t = k * 0.62 + (r() - 0.5) * 0.15
          if (side === 0) out.push({ x: t, y, z: -d, rot: 0 })
          else out.push({ x: side === 1 ? -d : d, y, z: t, rot: side === 1 ? Math.PI / 2 : -Math.PI / 2 })
        }
      }
    }
    return out
  }, [])
  return (
    <group>
      {[0, 1, 2].map((side) =>
        Array.from({ length: 6 }, (_, row) => {
          const d = 10.2 + row * 1.05
          const y = row * 0.55
          const pos: [number, number, number] = side === 0 ? [0, y / 2 + 0.2, -d] : [side === 1 ? -d : d, y / 2 + 0.2, 0]
          return (
            <mesh key={`${side}-${row}`} position={pos} rotation-y={side === 0 ? 0 : Math.PI / 2} receiveShadow>
              <boxGeometry args={[22, y + 0.4, 1.05]} />
              <meshStandardMaterial color={row % 2 ? '#1a1e29' : '#151822'} roughness={0.9} />
            </mesh>
          )
        }),
      )}
      <Crowd spots={spots} energy={1.3} />
    </group>
  )
}

/** Truss au-dessus du terrain, rampe de projecteurs. */
function OverheadTruss() {
  const H = 8.5
  const beams: [number, number, number, number, number, number][] = [
    [0, H, -8, 18, 0.35, 0.35],
    [0, H, 8, 18, 0.35, 0.35],
    [-8, H, 0, 0.35, 0.35, 16],
    [8, H, 0, 0.35, 0.35, 16],
  ]
  return (
    <group>
      {beams.map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#2b2f38" metalness={0.8} roughness={0.35} wireframe={false} />
        </mesh>
      ))}
      {[-6, -2, 2, 6].map((x) =>
        [-8, 8].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, H - 0.35, z]}>
            <cylinderGeometry args={[0.22, 0.16, 0.4, 12]} />
            <meshStandardMaterial color="#ffffff" emissive="#eaf3ff" emissiveIntensity={4} toneMapped={false} />
          </mesh>
        )),
      )}
    </group>
  )
}

/** Écran géant au fond : dégradé animé et logo. */
function BigScreen() {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const tex = useTex(
    512,
    (g, s) => {
      const grd = g.createLinearGradient(0, 0, s, s)
      grd.addColorStop(0, '#0b2a6b')
      grd.addColorStop(0.5, '#3fa9ff')
      grd.addColorStop(1, '#ff3fa4')
      g.fillStyle = grd
      g.fillRect(0, 0, s, s)
      g.fillStyle = '#ffffff'
      g.font = `900 ${s * 0.22}px Impact, "Arial Black", sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('WCT', s / 2, s * 0.42)
      g.font = `800 ${s * 0.08}px "Arial Black", sans-serif`
      g.fillText('CHAT & SOURIS', s / 2, s * 0.66)
    },
    [1, 1],
  )
  useFrame(({ clock }) => {
    if (mat.current) mat.current.color.setScalar(1.1 + Math.sin(clock.elapsedTime * 2) * 0.15)
  })
  return (
    <group position={[0, 9.2, -16.5]}>
      <mesh>
        <boxGeometry args={[10.6, 5.6, 0.3]} />
        <meshStandardMaterial color="#0c0d12" roughness={0.5} />
      </mesh>
      <mesh position-z={0.16}>
        <planeGeometry args={[10, 5]} />
        <meshBasicMaterial ref={mat} map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Bandeaux néon au bas des gradins. */
function Neon() {
  return (
    <group>
      <mesh position={[0, 0.55, -9.62]}>
        <boxGeometry args={[19, 0.08, 0.05]} />
        <meshBasicMaterial color={BLUE} toneMapped={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 9.62, 0.55, 0]} rotation-y={Math.PI / 2}>
          <boxGeometry args={[19, 0.08, 0.05]} />
          <meshBasicMaterial color={s < 0 ? PINK : BLUE} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export function StadeEnv({ sim }: { sim: ChaseSim }) {
  const mat = useTex(512, drawTiles('#1f5fc4', '#1a55b4', '#123a80', 7, 4), [2, 2])
  return (
    <>
      <color attach="background" args={['#06070d']} />
      <fog attach="fog" args={['#06070d', 28, 60]} />
      <ambientLight intensity={0.35} color="#a8b8e0" />
      <hemisphereLight args={['#c8d4ff', '#0b0d14', 0.6]} />
      <directionalLight
        position={[3, 15, 5]}
        intensity={2.4}
        color="#ffffff"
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
      <pointLight position={[-7, 4, -7]} intensity={50} distance={16} color={PINK} />
      <pointLight position={[7, 4, 7]} intensity={50} distance={16} color={BLUE} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={mat} roughness={0.75} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.005} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#0d1018" roughness={0.9} />
      </mesh>
      <FieldLines color="#ffffff" />
      <FloorLogo />
      <Stands />
      <Neon />
      <OverheadTruss />
      <BigScreen />
      <ChaseObstacles list={chaseArenaOf('stade').obstacles} pal={PAL} />
      <CenterRig sim={sim} pal={PAL} />
    </>
  )
}
