/**
 * Arène de Chat & Souris : entrepôt sombre, sol de 14 × 14 m, obstacles de parkour (bords jaunes, rayures),
 * caméra isométrique unique qui suit les deux coureurs. La simulation avance ici, à chaque image.
 */
import { Suspense, useEffect, useMemo } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Edges, Environment, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { HALF, OBSTACLES, SPAWNS, SWING_H, SWING_HALF, type Obstacle } from '../../game/chase/arena'
import type { ChaseSim } from '../../game/chase/sim'
import { CAT_COLOR, ChasePlayer, MOUSE_COLOR } from './ChasePlayer'

const YELLOW = '#ffd21f'
/** Plongée de la caméra iso (rad). */
const PITCH = (42 * Math.PI) / 180

/** Effets partagés : tremblement (capture). */
export interface ChaseFx {
  shake: number
}

function SimDriver({ sim }: { sim: ChaseSim }) {
  useFrame((_, dt) => sim.step(dt), -1)
  return null
}

/**
 * Caméra iso : vise le milieu des deux coureurs (gardé dans l'arène), recule selon leur écart, tremble à la
 * capture et se rapproche pendant l'image figée.
 */
function CameraRig({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  const camera = useThree((s) => s.camera)
  const st = useMemo(() => ({ look: new THREE.Vector3(0, 0, 0), dist: 15, ready: false }), [])
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    fx.shake = Math.max(0, fx.shake - dt * 2.2)
    const [A, B] = sim.active
    let tx = 0
    let tz = 0
    let gap = 10
    if (A && B && sim.phase !== 'versus') {
      tx = (A.x + B.x) / 2
      tz = (A.z + B.z) / 2
      gap = Math.hypot(A.x - B.x, A.z - B.z)
    }
    const lim = HALF - 3.2
    tx = Math.max(-lim, Math.min(lim, tx)) * 0.75
    tz = Math.max(-lim, Math.min(lim, tz)) * 0.75
    let want = Math.max(11, Math.min(17, 9.5 + gap * 0.75))
    if (sim.phase === 'freeze' || sim.phase === 'roundEnd') want -= 2.5
    if (sim.phase === 'versus') want = 18
    const k = st.ready ? 1 - Math.exp(-dt * 2.5) : 1
    st.ready = true
    st.look.x += (tx - st.look.x) * k
    st.look.z += (tz - st.look.z) * k
    st.dist += (want - st.dist) * k
    const s = fx.shake * fx.shake * 0.35
    const t = clock.elapsedTime
    camera.position.set(
      st.look.x + Math.sin(t * 0.21) * 0.3 + (Math.random() - 0.5) * s,
      st.look.y + Math.sin(PITCH) * st.dist + (Math.random() - 0.5) * s,
      st.look.z + Math.cos(PITCH) * st.dist,
    )
    camera.lookAt(st.look.x, 0.6, st.look.z)
  })
  return null
}

function Shake({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'capture') fx.shake = 1
        else if (e.type === 'stumble') fx.shake = Math.max(fx.shake, 0.35)
      }),
    [sim, fx],
  )
  return null
}

/** Rayures jaunes et noires (danger) : texture partagée. */
function hazardTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#111'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = YELLOW
  for (let i = -64; i < 128; i += 32) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + 16, 0)
    g.lineTo(i + 16 + 64, 64)
    g.lineTo(i + 64, 64)
    g.closePath()
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Sol béton quadrillé, tracé des bords et coins de départ. */
function gridTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#2a2a31'
  g.fillRect(0, 0, 512, 512)
  // grain du béton
  for (let i = 0; i < 2600; i++) {
    const v = 30 + Math.random() * 30
    g.fillStyle = `rgba(${v},${v},${v + 6},0.35)`
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2)
  }
  g.strokeStyle = 'rgba(255,255,255,0.07)'
  g.lineWidth = 2
  for (let i = 0; i <= 512; i += 512 / 14) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, 512)
    g.moveTo(0, i)
    g.lineTo(512, i)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function Floor() {
  const tex = useMemo(gridTexture, [])
  const hazard = useMemo(hazardTexture, [])
  const W = HALF * 2
  return (
    <group>
      {/* Dalle de l'entrepôt, autour du terrain */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#141218" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[W, W]} />
        <meshStandardMaterial map={tex} roughness={0.85} metalness={0.05} />
      </mesh>
      {/* Bordure basse à rayures, de chaque côté */}
      {[0, 1, 2, 3].map((k) => {
        const horiz = k < 2
        const sign = k % 2 ? 1 : -1
        const t = hazard.clone()
        t.repeat.set(W * 1.5, 1)
        t.needsUpdate = true
        return (
          <mesh key={k} position={horiz ? [0, 0.15, sign * (HALF + 0.12)] : [sign * (HALF + 0.12), 0.15, 0]} rotation-y={horiz ? 0 : Math.PI / 2} castShadow receiveShadow>
            <boxGeometry args={[W + 0.48, 0.3, 0.24]} />
            <meshStandardMaterial map={t} roughness={0.6} />
          </mesh>
        )
      })}
      {/* Coins de départ : Chat et Souris (les couleurs ne changent pas, les rôles si) */}
      {SPAWNS.map(([x, z], k) => (
        <mesh key={k} position={[x, 0.012, z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.7, 0.8, 40]} />
          <meshBasicMaterial color={k === 0 ? CAT_COLOR : MOUSE_COLOR} transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function VaultBox({ o }: { o: Obstacle }) {
  return (
    <mesh position={[o.x, o.h / 2, o.z]} castShadow receiveShadow>
      <boxGeometry args={[o.hw * 2, o.h, o.hd * 2]} />
      <meshStandardMaterial color="#3a3d46" roughness={0.7} metalness={0.15} />
      <Edges color={YELLOW} lineWidth={2.5} />
    </mesh>
  )
}

function LowBar({ o, hazard }: { o: Obstacle; hazard: THREE.Texture }) {
  const tex = useMemo(() => {
    const t = hazard.clone()
    t.repeat.set(o.hw * 4, 1)
    t.needsUpdate = true
    return t
  }, [hazard, o.hw])
  return (
    <mesh position={[o.x, o.h, o.z]} rotation-z={Math.PI / 2} castShadow>
      <cylinderGeometry args={[0.06, 0.06, o.hw * 2 + 0.2, 16]} />
      <meshStandardMaterial map={tex} roughness={0.5} metalness={0.3} />
    </mesh>
  )
}

function Post({ o }: { o: Obstacle }) {
  return (
    <mesh position={[o.x, o.h / 2, o.z]} castShadow>
      <boxGeometry args={[o.hw * 2, o.h, o.hd * 2]} />
      <meshStandardMaterial color="#55595f" roughness={0.45} metalness={0.6} />
    </mesh>
  )
}

function WallRunWall({ o, hazard }: { o: Obstacle; hazard: THREE.Texture }) {
  const tex = useMemo(() => {
    const t = hazard.clone()
    t.repeat.set(o.hd * 3, 0.5)
    t.needsUpdate = true
    return t
  }, [hazard, o.hd])
  const face = Math.sign(o.x) * -(o.hw + 0.005)
  return (
    <group position={[o.x, 0, o.z]}>
      <mesh position-y={o.h / 2} castShadow receiveShadow>
        <boxGeometry args={[o.hw * 2, o.h, o.hd * 2]} />
        <meshStandardMaterial color="#2c2f37" roughness={0.8} />
        <Edges color={YELLOW} lineWidth={2.5} />
      </mesh>
      {/* Bandeau à rayures côté terrain, en bas du mur */}
      <mesh position={[face, 0.25, 0]} rotation-y={Math.sign(o.x) > 0 ? -Math.PI / 2 : Math.PI / 2}>
        <planeGeometry args={[o.hd * 2, 0.5]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
      {/* Néon en haut du mur */}
      <mesh position={[face, o.h - 0.08, 0]} rotation-y={Math.sign(o.x) > 0 ? -Math.PI / 2 : Math.PI / 2}>
        <planeGeometry args={[o.hd * 2, 0.06]} />
        <meshBasicMaterial color={YELLOW} toneMapped={false} />
      </mesh>
    </group>
  )
}

function SwingBar() {
  return (
    <group>
      <mesh position={[0, SWING_H, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.045, 0.045, SWING_HALF * 2 + 0.5, 16]} />
        <meshStandardMaterial color="#c9ccd2" roughness={0.25} metalness={0.9} />
      </mesh>
      {/* Couloir du portique, marqué au sol */}
      <mesh position={[0, 0.011, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[SWING_HALF * 2, 1.6]} />
        <meshBasicMaterial color={YELLOW} transparent opacity={0.08} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Obstacles() {
  const hazard = useMemo(hazardTexture, [])
  return (
    <>
      {OBSTACLES.map((o, i) =>
        o.kind === 'vault' ? (
          <VaultBox key={i} o={o} />
        ) : o.kind === 'lowBar' ? (
          <LowBar key={i} o={o} hazard={hazard} />
        ) : o.kind === 'wallRun' ? (
          <WallRunWall key={i} o={o} hazard={hazard} />
        ) : (
          <Post key={i} o={o} />
        ),
      )}
      <SwingBar />
    </>
  )
}

/** Entrepôt : murs du fond, poutres, suspensions. */
function Warehouse() {
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={`w${s}`} position={[s * 16, 5, -4]} rotation-y={-s * Math.PI / 2} receiveShadow>
          <planeGeometry args={[40, 10]} />
          <meshStandardMaterial color="#17161c" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 5, -15]} receiveShadow>
        <planeGeometry args={[40, 10]} />
        <meshStandardMaterial color="#1a1920" roughness={0.95} />
      </mesh>
      {/* Suspensions au-dessus du terrain */}
      {[-4, 0, 4].map((x) =>
        [-4, 4].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 7.5, z]}>
            <boxGeometry args={[1.6, 0.08, 0.3]} />
            <meshBasicMaterial color="#fff6e0" toneMapped={false} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.35} color="#8f8aa8" />
      <hemisphereLight args={['#c8c4e0', '#141218', 0.6]} />
      <directionalLight
        position={[4, 14, 6]}
        intensity={2.4}
        color="#fff3e2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <pointLight position={[-7, 4, -7]} intensity={60} distance={18} color={CAT_COLOR} />
      <pointLight position={[7, 4, 7]} intensity={60} distance={18} color={MOUSE_COLOR} />
    </>
  )
}

function Scene({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  return (
    <>
      <SimDriver sim={sim} />
      <CameraRig sim={sim} fx={fx} />
      <Shake sim={sim} fx={fx} />
      <Lights />
      <Environment resolution={256} environmentIntensity={0.4}>
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={2} color={CAT_COLOR} position={[-10, 3, 0]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2} color={MOUSE_COLOR} position={[10, 3, 0]} scale={[8, 2, 1]} />
      </Environment>
      <Warehouse />
      <Floor />
      <Obstacles />
      {sim.players.map((p) => (
        <ChasePlayer key={p.idx} sim={sim} idx={p.idx} char={p.char} />
      ))}
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.25} darkness={0.7} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

export function ChaseArena({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 11, 12], fov: 42, near: 0.1, far: 120 }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
      <color attach="background" args={['#0d0c11']} />
      <fog attach="fog" args={['#0d0c11', 26, 48]} />
      <Suspense fallback={null}>
        <Scene sim={sim} fx={fx} />
      </Suspense>
    </Canvas>
  )
}
