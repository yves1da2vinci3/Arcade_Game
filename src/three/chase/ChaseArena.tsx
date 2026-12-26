/**
 * Arène de Chat & Souris : décor de l'arène du duel (envs/), coureurs, caméra en diagonale. La simulation avance ici, à chaque image.
 */
import { WarmGate, WarmUp, useWarmGate } from '../commun/WarmUp'
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { applyCine } from '../commun/cine'
import { HALF, SPAWNS } from '../../game/chase/arena'
import type { ChaseSim } from '../../game/chase/sim'
import type { ChaseArenaId } from '../../game/chase/types'
import { AbidjanEnv } from './envs/Abidjan'
import { CargoEnv } from './envs/Cargo'
import { DojoEnv } from './envs/Dojo'
import { StadeEnv } from './envs/Stade'
import { CAT_COLOR, ChasePlayer, Holds, MOUSE_COLOR } from './ChasePlayer'

/** Caméra en diagonale, coin (+x, +z) au premier plan : plongée (rad) et champ, en jeu et en plan d'ensemble. */
const PITCH = (33 * Math.PI) / 180
const PITCH_WIDE = (25 * Math.PI) / 180
const FOV = 46
const DIAG = Math.SQRT1_2

/** Effets partagés : tremblement (capture). */
export interface ChaseFx {
  shake: number
  /** Outil de développement : garder le plan d'ensemble. */
  wide?: boolean
}

function SimDriver({ sim }: { sim: ChaseSim }) {
  const gate = useWarmGate()
  // Arrêtée tant que l'arène se prépare (rideau, WarmUp.tsx)
  useFrame((_, dt) => gate.current && sim.step(dt), -1)
  return null
}

/**
 * Caméra en diagonale : vise le milieu des deux coureurs (hauteur comprise), recule selon leur écart, se rapproche
 * et descend à la capture. Annonce et décompte : plan d'ensemble, l'arène entière et son horizon.
 */
function CameraRig({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  const camera = useThree((s) => s.camera)
  const st = useMemo(() => ({ look: new THREE.Vector3(), dist: 24, pitch: PITCH_WIDE, ready: false }), [])
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    fx.shake = Math.max(0, fx.shake - dt * 2.2)
    const [A, B] = sim.active
    const wide = !A || !B || sim.phase === 'versus' || (sim.phase === 'intro' && sim.phaseT < 1.6) || fx.wide
    const grab = sim.phase === 'freeze' || (sim.phase === 'roundEnd' && sim.capture !== null)
    let tx = -0.6
    let ty = 0.6
    let tz = -0.6
    let want = 22.5
    if (!wide) {
      tx = (A.x + B.x) / 2
      ty = 0.7 + (A.y + B.y) / 2
      tz = (A.z + B.z) / 2
      const gap = Math.hypot(A.x - B.x, A.z - B.z)
      // Rester dans l'arène : le cadre ne montre pas que le vide du premier plan
      const lim = HALF - 2.5
      tx = Math.max(-lim, Math.min(lim, tx)) * 0.85
      tz = Math.max(-lim, Math.min(lim, tz)) * 0.85
      want = Math.max(11.5, Math.min(18.5, 9.5 + gap * 0.85))
      if (grab) {
        want = 5.6
        tx = B.x
        tz = B.z
        ty = B.y + 1
      }
    }
    const pitch = wide ? PITCH_WIDE : grab ? (20 * Math.PI) / 180 : PITCH
    const k = st.ready ? 1 - Math.exp(-dt * (grab ? 9 : 2.6)) : 1
    st.ready = true
    st.look.x += (tx - st.look.x) * k
    st.look.y += (ty - st.look.y) * k
    st.look.z += (tz - st.look.z) * k
    st.dist += (want - st.dist) * k
    st.pitch += (pitch - st.pitch) * k
    const s = fx.shake * fx.shake * 0.3
    const flat = Math.cos(st.pitch) * st.dist
    // Léger balancement latéral : donne du relief aux plateformes
    const sway = Math.sin(clock.elapsedTime * 0.21) * 0.35
    camera.position.set(
      st.look.x + (flat + sway) * DIAG + (Math.random() - 0.5) * s,
      st.look.y + Math.sin(st.pitch) * st.dist + (Math.random() - 0.5) * s,
      st.look.z + (flat - sway) * DIAG,
    )
    camera.lookAt(st.look)
    applyCine(camera)
  })
  return null
}

function Shake({ sim, fx }: { sim: ChaseSim; fx: ChaseFx }) {
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'contact') fx.shake = 1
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
        <Lightformer form="rect" intensity={1.6} color="#fff1dc" position={[-10, 3, 0]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#dfe9ff" position={[10, 3, 0]} scale={[8, 2, 1]} />
      </Environment>
      <ArenaEnv sim={sim} />
      <SpawnRings />
      {sim.players.map((p) => (
        <ChasePlayer key={p.idx} sim={sim} idx={p.idx} char={p.char} />
      ))}
      <Holds sim={sim} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.3} darkness={0.5} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  )
}

export function ChaseArena({ sim, fx, onReady }: { sim: ChaseSim; fx: ChaseFx; onReady?: () => void }) {
  const gate = useRef(false)
  // Résolution adaptée à la machine : baisse si la cadence chute, remonte si elle tient
  const [dpr, setDpr] = useState(1.25)
  const max = Math.min(1.75, window.devicePixelRatio || 1)
  return (
    <Canvas shadows dpr={Math.min(max, dpr)} camera={{ position: [15, 10, 15], fov: FOV, near: 0.2, far: 160 }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
      <PerformanceMonitor bounds={() => [45, 57]} flipflops={4} onFallback={() => setDpr(1)} onChange={({ factor }) => setDpr(0.85 + factor * 0.9)} />
      <WarmGate.Provider value={gate}>
        <Suspense fallback={null}>
          <Scene sim={sim} fx={fx} />
          <WarmUp onReady={onReady} />
        </Suspense>
      </WarmGate.Provider>
    </Canvas>
  )
}
