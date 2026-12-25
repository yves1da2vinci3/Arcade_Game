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
import { cap, monde } from './chemin'
import { Corde } from './Corde'
import { Decor } from './Decor'
import { Mecanismes } from './Mecanismes'
import { Fixe } from './Pieces'
import { PremierPlan } from './PremierPlan'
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

/**
 * Caméra de la section 3, selon l'endroit : biais (degrés, pour voir devant soi), plongée (degrés), recul (× la distance).
 * Basse et de biais en course, plongeante au-dessus du vide, proche pour la courte échelle, face au soleil devant le gong.
 */
const PLANS: [number, number, number, number][] = [
  [92, 24, 7, 0.92],
  [97, 20, 20, 0.98],
  [106, 16, 21, 0.98],
  [111, 26, 7, 0.95],
  [116, 22, 5, 0.8],
  [118.5, 14, 14, 0.95],
  [122, 28, 6, 0.9],
  [128, 26, 8, 0.95],
  [133, 14, 20, 1.2],
  [138, 16, 10, 1],
  [143, 20, 3, 0.86],
  [150, 20, 3, 0.86],
]
function plan(x: number) {
  let i = 0
  while (i < PLANS.length - 2 && x > PLANS[i + 1][0]) i++
  const [a, b] = [PLANS[i], PLANS[i + 1]]
  const u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  const k = u * u * (3 - 2 * u)
  return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * k)
}

/** Cadre : le milieu du duo, un peu en avance ; recule quand ils s'écartent. Entrée : travelling du but vers le départ. */
function Camera({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const camera = useThree((s) => s.camera)
  const st = useMemo(() => ({ look: new THREE.Vector3(0, 1, 0), dist: 15, up: 0, key: '', bias: 0, tilt: 0, flat: { x: 4, y: 1.3 } }), [])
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
    const virage = sim.section === 2
    const [bias, tilt, near] = virage ? plan(st.look.x) : [0, 0, 1]
    want *= near
    const key = `${sim.section}${sim.teamTurn}`
    const cut = st.key !== key
    st.key = key
    const f = cut ? 1 : 1 - Math.exp(-dt * k)
    st.look.x += (tx - st.look.x) * f
    st.look.y += (ty - st.look.y) * f * 0.8
    st.dist += (want - st.dist) * (cut ? 1 : 1 - Math.exp(-dt * 2.4))
    fx.s = st.look.x
    fx.cap = cap(fx.s)
    monde(st.look.x, st.look.y, 0, fx.focus)
    // Nacelle de l'équipe qui attend : au fond, du côté où l'on va
    st.flat.x += (st.look.x + st.dist * 0.22 - st.flat.x) * (cut ? 1 : 1 - Math.exp(-dt * 1.6))
    const under = SOLIDS.reduce((h, q) => (q.kind === 'sol' && st.flat.x > q.x0 - 2.5 && st.flat.x < q.x1 + 2.5 ? Math.max(h, q.top) : h), 0)
    st.flat.y += (Math.max(under + 2.5, st.look.y + st.dist * 0.075 + 0.3) - st.flat.y) * (cut ? 1 : 1 - Math.exp(-dt * 1.6))
    nacelle.cap = cap(st.flat.x)
    monde(st.flat.x, st.flat.y - (sim.section === 2 ? 0.7 : 0), sim.section === 2 ? -5.2 : -2.7, nacelle.at)
    if (fx.view) {
      camera.position.set(...fx.view[0])
      camera.lookAt(...fx.view[1])
      return
    }
    const q = fx.shake * fx.shake * 0.22
    if (virage) {
      const f2 = cut ? 1 : 1 - Math.exp(-dt * 3)
      st.bias += ((bias * Math.PI) / 180 - st.bias) * f2
      st.tilt += ((tilt * Math.PI) / 180 - st.tilt) * f2
      const a = fx.cap - st.bias
      const h = Math.cos(st.tilt) * st.dist
      camera.position.set(fx.focus.x + Math.sin(a) * h + (Math.random() - 0.5) * q, fx.focus.y + Math.sin(st.tilt) * st.dist + (Math.random() - 0.5) * q, fx.focus.z + Math.cos(a) * h)
      camera.lookAt(fx.focus)
      return
    }
    camera.position.set(st.look.x - 0.6 + (Math.random() - 0.5) * q, st.look.y + st.dist * 0.13 + (Math.random() - 0.5) * q, st.dist)
    camera.lookAt(st.look.x, st.look.y, 0)
  }, -0.8)
  return null
}

/** Soleil rasant : l'ombre portée suit le cadre. Une lueur chaude accompagne le duo. */
function Lumiere({ fx }: { fx: RelaisFx }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  const warm = useRef<THREE.PointLight>(null)
  const face = useRef<THREE.DirectionalLight>(null)
  const rim = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const l = sun.current
    if (!l) return
    // Par pas d'un mètre : les ombres ne scintillent pas quand la caméra glisse
    const x = Math.round(fx.focus.x)
    const z = Math.round(fx.focus.z)
    target.position.set(x, 0, z)
    target.updateMatrixWorld()
    // Le soleil tourne à moitié avec le chemin : les visages restent éclairés, les ombres glissent sans qu'on le remarque
    const a = fx.cap * 0.5
    l.position.set(x + Math.sin(a) * 13 - Math.cos(a) * 9, 15, z + Math.cos(a) * 13 + Math.sin(a) * 9)
    const [c, s] = [Math.cos(fx.cap), Math.sin(fx.cap)]
    face.current?.position.set(x + 3 * c + 16 * s, 4, z + 16 * c - 3 * s)
    rim.current?.position.set(x + 10 * c - 14 * s, 6, z - 14 * c - 10 * s)
    if (warm.current) monde(fx.s, fx.focus.y + 2.6, 1.8, warm.current.position)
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
      <directionalLight ref={face} target={target} color="#ffe2cc" intensity={1.1} />
      {/* Contre-jour du soleil couchant */}
      <directionalLight ref={rim} target={target} color="#ff8e6a" intensity={1.5} />
      <pointLight ref={warm} color="#ffb066" intensity={16} distance={13} decay={1.7} />
    </>
  )
}

/** Balcon volant de l'équipe qui attend. */
function Nacelle() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    nacelle.at.y += Math.sin(clock.elapsedTime * 1.1) * 0.05
    ref.current?.position.copy(nacelle.at)
    if (ref.current) ref.current.rotation.y = nacelle.cap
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
      <PremierPlan sim={sim} />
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
