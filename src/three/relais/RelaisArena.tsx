/** Scène du Relais des Lanternes : caméra de côté qui suit le duo, lumière du crépuscule, décor, mécanismes, persos et corde. */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { SECTIONS, SOLIDS } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { WarmGate, WarmUp, useWarmGate } from '../WarmUp'
import { Corde } from './Corde'
import { Decor } from './Decor'
import { Mecanismes } from './Mecanismes'
import { Fixe } from './Pieces'
import { nacelle, RelaisPlayer } from './RelaisPlayer'
import type { RelaisFx } from './scene'

const FOV = 32

function Driver({ sim, before }: { sim: RelaisSim; before?: (dt: number) => void }) {
  const gate = useWarmGate()
  useFrame((_, dt) => {
    if (!gate.current) return
    before?.(dt)
    sim.step(dt)
  }, -1)
  return null
}

/** Cadre : le milieu du duo, un peu en avance ; recule quand ils s'écartent. Entrée : travelling du but vers le départ. */
function Camera({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const camera = useThree((s) => s.camera)
  const st = useMemo(() => ({ look: new THREE.Vector3(0, 1, 0), dist: 15, up: 0, key: '' }), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    fx.shake = Math.max(0, fx.shake - dt * 2.4)
    const [a, b] = sim.duo
    const s = SECTIONS[sim.section]
    const goal = s.gong ?? s.end
    const gap = Math.abs(a.x - b.x)
    let tx = (a.x + b.x) / 2 + 1.5
    let ty = (Math.max(-2.5, a.y) + Math.max(-2.5, b.y)) / 2 + 1.35
    let want = Math.max(12.5, Math.min(29, 9.6 + gap * 1.02 + Math.abs(a.y - b.y) * 0.7))
    let k = 3.2
    // Au-dessus du vide du portique, la poulie reste dans le cadre
    if (sim.section === 1 && [a, b].some((p) => p.x > 63.5 && p.x < 77.8)) {
      tx = tx * 0.4 + 71 * 0.6
      ty = 2.2
      want = Math.max(want, 19)
    }
    if (sim.phase === 'INTRO') {
      const u = Math.min(1, sim.phaseT / 4.3)
      const e = u * u * (3 - 2 * u)
      tx = goal + (s.start + 3 - goal) * e
      ty = 2.1 + (s.n === 3 ? 2 * (1 - e) : 0)
      want = 19 - 4 * e
      k = 7
    } else if (sim.phase === 'RESULT' || sim.phase === 'OVER') {
      want = 11 + gap * 0.9
      tx -= 1.5
    }
    // Panneau du bas de l'écran : le duo remonte dans le cadre
    if (sim.phase !== 'ACTING' && sim.phase !== 'INTRO') ty -= want * 0.075
    const key = `${sim.section}${sim.teamTurn}`
    const cut = st.key !== key
    st.key = key
    const f = cut ? 1 : 1 - Math.exp(-dt * k)
    st.look.x += (tx - st.look.x) * f
    st.look.y += (ty - st.look.y) * f * 0.8
    st.dist += (want - st.dist) * (cut ? 1 : 1 - Math.exp(-dt * 2.4))
    fx.focus.copy(st.look)
    // Nacelle de l'équipe qui attend : au fond, du côté où l'on va
    nacelle.x += (st.look.x + st.dist * 0.22 - nacelle.x) * (cut ? 1 : 1 - Math.exp(-dt * 1.6))
    const under = SOLIDS.reduce((h, q) => (q.kind === 'sol' && nacelle.x > q.x0 - 2.5 && nacelle.x < q.x1 + 2.5 ? Math.max(h, q.top) : h), 0)
    nacelle.y += (Math.max(under + 2.5, st.look.y + st.dist * 0.075 + 0.3) - nacelle.y) * (cut ? 1 : 1 - Math.exp(-dt * 1.6))
    nacelle.z = -2.7
    if (fx.view) {
      camera.position.set(...fx.view[0])
      camera.lookAt(...fx.view[1])
      return
    }
    const q = fx.shake * fx.shake * 0.22
    camera.position.set(st.look.x - 0.6 + (Math.random() - 0.5) * q, st.look.y + st.dist * 0.13 + (Math.random() - 0.5) * q, st.dist)
    camera.lookAt(st.look.x, st.look.y, 0)
  }, -0.8)
  return null
}

/** Soleil rasant : l'ombre portée suit le cadre. Une lueur chaude accompagne le duo. */
function Lumiere({ fx }: { fx: RelaisFx }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  const warm = useRef<THREE.PointLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const l = sun.current
    if (!l) return
    // Par pas d'un mètre : les ombres ne scintillent pas quand la caméra glisse
    const x = Math.round(fx.focus.x)
    target.position.set(x, 0, 0)
    target.updateMatrixWorld()
    l.position.set(x - 9, 15, 13)
    warm.current?.position.set(fx.focus.x, fx.focus.y + 2.6, 1.8)
  })
  return (
    <>
      <hemisphereLight args={['#b9a4ee', '#6a4660', 1.25]} />
      <directionalLight
        ref={sun}
        target={target}
        color="#ffd2a4"
        intensity={2.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={14}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={50}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <primitive object={target} />
      {/* De face, sans ombre : les tenues sombres se détachent du fond */}
      <directionalLight position={[3, 4, 16]} color="#ffe2cc" intensity={1.1} />
      {/* Contre-jour du soleil couchant */}
      <directionalLight position={[10, 6, -14]} color="#ff8e6a" intensity={1.5} />
      <pointLight ref={warm} color="#ffb066" intensity={16} distance={13} decay={1.7} />
    </>
  )
}

/** Balcon volant de l'équipe qui attend. */
function Nacelle() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    nacelle.y += Math.sin(clock.elapsedTime * 1.1) * 0.0012
    ref.current?.position.copy(nacelle)
  }, -0.7)
  return (
    <group ref={ref}>
      <Fixe
        poses={[
          { id: 'passerelle', at: [-0.75, 0, 0], s: [0.75, 1, 0.75] },
          { id: 'passerelle', at: [0.75, 0, 0], s: [0.75, 1, 0.75] },
          { id: 'rambarde', at: [-0.75, 0, -1.05], s: [0.75, 0.9, 1] },
          { id: 'rambarde', at: [0.75, 0, -1.05], s: [0.75, 0.9, 1] },
          { id: 'lanterne', at: [-1.35, -0.3, 0.9], s: 0.8 },
          { id: 'lanterne', at: [1.35, -0.3, 0.9], s: 0.8 },
        ]}
      />
    </group>
  )
}

function Scene({ sim, fx, before }: { sim: RelaisSim; fx: RelaisFx; before?: (dt: number) => void }) {
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'gong') {
          fx.gongT = 0
          fx.shake = 1
        } else if (e.type === 'tug' || e.type === 'sync') fx.shake = Math.max(fx.shake, 0.5)
        else if (e.type === 'phase' && e.phase !== 'RESULT') fx.gongT = -1
      }),
    [sim, fx],
  )
  return (
    <>
      <Driver sim={sim} before={before} />
      <Camera sim={sim} fx={fx} />
      <Lumiere fx={fx} />
      <Environment resolution={128} environmentIntensity={0.5}>
        <Lightformer form="rect" intensity={2.4} color="#ffd6b0" position={[-6, 5, 8]} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#a78ae0" position={[8, 6, -6]} scale={[10, 8, 1]} />
        <Lightformer form="rect" intensity={1} color="#ff9c7c" position={[0, 1, -10]} scale={[18, 3, 1]} />
      </Environment>
      <Decor sim={sim} fx={fx} />
      <Mecanismes sim={sim} fx={fx} />
      <Nacelle />
      {sim.players.map((p) => (
        <RelaisPlayer key={p.idx} sim={sim} fx={fx} idx={p.idx} char={p.char} />
      ))}
      <Corde sim={sim} fx={fx} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.32} darkness={0.42} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  )
}

export function RelaisArena({ sim, fx, before, onReady }: { sim: RelaisSim; fx: RelaisFx; before?: (dt: number) => void; onReady?: () => void }) {
  const gate = useRef(false)
  const [dpr, setDpr] = useState(1.25)
  const max = Math.min(1.75, window.devicePixelRatio || 1)
  return (
    <Canvas shadows dpr={Math.min(max, dpr)} camera={{ position: [0, 3, 16], fov: FOV, near: 0.5, far: 220 }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
      <PerformanceMonitor bounds={() => [45, 57]} flipflops={4} onFallback={() => setDpr(1)} onChange={({ factor }) => setDpr(0.85 + factor * 0.9)} />
      <WarmGate.Provider value={gate}>
        <Suspense fallback={null}>
          <Scene sim={sim} fx={fx} before={before} />
          <WarmUp onReady={onReady} />
        </Suspense>
      </WarmGate.Provider>
    </Canvas>
  )
}
