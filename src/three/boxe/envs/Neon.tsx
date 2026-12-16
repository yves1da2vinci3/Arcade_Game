/** Salle néon, l'arène d'origine : murs sombres, enseignes, écrans géants, sol miroir, cordes et liserés lumineux. */
import { Environment, Lightformer, MeshReflectorMaterial, RoundedBox } from '@react-three/drei'
import { RING_ROT } from '../../../game/config'
import { Crowd } from '../../Crowd'
import { RING } from '../../ringSize'
import { Rig, SIDE_COLORS, Venue } from '../../Stage'
import { makeMatTexture } from '../../textures'
import { Dim, FLOOR_Y } from '../common'
import type { ArenaFx, ArenaScene } from '../theme'

const ENV_INTENSITY = 0.45

function Floor() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y, 0]} receiveShadow>
      <planeGeometry args={[60, 60]} />
      <MeshReflectorMaterial
        blur={[400, 120]}
        resolution={512}
        mixBlur={1}
        mixStrength={2.2}
        roughness={0.85}
        depthScale={0.8}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.2}
        color="#120a1f"
        metalness={0.55}
        mirror={0.5}
      />
    </mesh>
  )
}

function NeonEnv({ fx }: { fx: ArenaFx }) {
  return (
    <>
      <color attach="background" args={['#0b0614']} />
      <fog attach="fog" args={['#0b0614', 18, 42]} />
      <Dim fx={fx}>
        <ambientLight intensity={0.35} color="#7a5ab8" />
        <hemisphereLight args={['#8f74ff', '#1a0f2e', 0.7]} />
        <directionalLight
          position={[3, 13, 6]}
          intensity={2.2}
          color="#fff1e6"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
          shadow-camera-near={1}
          shadow-camera-far={30}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />
        <pointLight position={[-7, 3, -6]} intensity={60} distance={18} color="#ff4fd8" />
        <pointLight position={[7, 3, -6]} intensity={60} distance={18} color="#3fd0ff" />
        <pointLight position={[0, 2.5, 7]} intensity={25} distance={12} color="#b48cff" />
      </Dim>
      <Environment resolution={256} environmentIntensity={ENV_INTENSITY}>
        <Lightformer form="rect" intensity={3} color="#ff4fd8" position={[-6, 4, -4]} scale={[8, 1.5, 1]} />
        <Lightformer form="rect" intensity={3} color="#3fd0ff" position={[6, 4, -4]} scale={[8, 1.5, 1]} />
        <Lightformer form="circle" intensity={4} color="#ffffff" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={4} />
        <Lightformer form="rect" intensity={1.5} color="#ff9a3d" position={[0, 2, 8]} scale={[10, 1, 1]} />
      </Environment>
      <Floor />
      <Venue />
      <group rotation-y={RING_ROT}>
        <Rig />
        <Crowd />
      </group>
    </>
  )
}

const P = RING.postAt
const CORNERS: [number, number][] = [
  [-P, -P],
  [P, -P],
  [P, P],
  [-P, P],
]
const PADS = ['#3fd0ff', '#ff4fd8', '#ff9a3d', '#a04fff']

function NeonRing() {
  return (
    <group>
      {/* Plateforme */}
      <mesh position={[0, -RING.height / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[RING.half * 2, RING.height, RING.half * 2]} />
        <meshStandardMaterial color="#1b1030" roughness={0.7} metalness={0.2} />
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
      {CORNERS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.8, 0]} castShadow>
            <cylinderGeometry args={[0.085, 0.1, 1.9, 16]} />
            <meshStandardMaterial color="#2a2340" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.78, 0]}>
            <sphereGeometry args={[0.11, 16, 12]} />
            <meshStandardMaterial color={PADS[i]} emissive={PADS[i]} emissiveIntensity={3} />
          </mesh>
          <RoundedBox
            args={[0.26, 1.15, 0.26]}
            radius={0.07}
            position={[-Math.sign(x) * 0.12, 0.88, -Math.sign(z) * 0.12]}
            castShadow
          >
            <meshStandardMaterial color={PADS[i]} roughness={0.45} emissive={PADS[i]} emissiveIntensity={0.25} />
          </RoundedBox>
        </group>
      ))}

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

/** Couleurs des quatre côtés, décalées de deux pour la corde du milieu. */
const sides = (shift: number) => SIDE_COLORS.map((_, i) => SIDE_COLORS[(i + shift) % 4]).join(',')

export const NEON: ArenaScene = {
  Env: NeonEnv,
  ring: {
    mat: makeMatTexture,
    ropes: [
      { y: 0.48, color: sides(0), glow: 2.6 },
      { y: 0.88, color: sides(2), glow: 2.6 },
      { y: 1.28, color: sides(0), glow: 2.6 },
    ],
    Body: NeonRing,
  },
  envIntensity: ENV_INTENSITY,
  bloom: 1.15,
  vignette: 0.75,
  wide: { pos: [0, 10.6, 17.4], look: [0, 0.9, -1], fov: 46 },
}
