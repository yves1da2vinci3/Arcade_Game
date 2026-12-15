/**
 * Arène de Chat & Souris : décor de l'arène du duel (envs/), terrain de 14 × 14 m, obstacles de parkour,
 * caméra isométrique unique qui suit les deux coureurs. La simulation avance ici, à chaque image.
 */
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { HALF, SPAWNS } from '../../game/chase/arena'
import type { ChaseSim } from '../../game/chase/sim'
import type { ChaseArenaId } from '../../game/chase/types'
import { AbidjanEnv } from './envs/Abidjan'
import { CargoEnv } from './envs/Cargo'
import { DojoEnv } from './envs/Dojo'
import { StadeEnv } from './envs/Stade'
import { CAT_COLOR, ChasePlayer, MOUSE_COLOR } from './ChasePlayer'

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

/** Coins de départ marqués au sol (les couleurs ne changent pas, les rôles si). */
function SpawnRings() {
  return (
    <>
      {SPAWNS.map(([x, z], k) => (
        <mesh key={k} position={[x, 0.012, z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.7, 0.8, 40]} />
          <meshBasicMaterial color={k === 0 ? CAT_COLOR : MOUSE_COLOR} transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}

const ENVS: Record<ChaseArenaId, (p: { sim: ChaseSim }) => ReactNode> = {
  abidjan: AbidjanEnv,
  dojo: DojoEnv,
  cargo: CargoEnv,
  stade: StadeEnv,
}

/** Décor de l'arène du duel en cours : suit `sim.arenaId`, qui change entre deux duels. */
function ArenaEnv({ sim }: { sim: ChaseSim }) {
  const [id, setId] = useState<ChaseArenaId>(sim.arenaId)
  useFrame(() => {
    if (sim.arenaId !== id) setId(sim.arenaId)
  })
  const Env = ENVS[id]
  return <Env key={id} sim={sim} />
}

function Scene({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  return (
    <>
      <SimDriver sim={sim} />
      <CameraRig sim={sim} fx={fx} />
      <Shake sim={sim} fx={fx} />
      <Environment resolution={256} environmentIntensity={0.4}>
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer form="rect" intensity={2} color={CAT_COLOR} position={[-10, 3, 0]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2} color={MOUSE_COLOR} position={[10, 3, 0]} scale={[8, 2, 1]} />
      </Environment>
      <ArenaEnv sim={sim} />
      <SpawnRings />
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
      <Suspense fallback={null}>
        <Scene sim={sim} fx={fx} />
      </Suspense>
    </Canvas>
  )
}
