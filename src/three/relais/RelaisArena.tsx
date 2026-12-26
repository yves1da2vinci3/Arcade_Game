/** Scène du Relais des Lanternes : caméra de côté qui suit le duo, lumière du crépuscule, décor, mécanismes, persos et corde. */
import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { SECTIONS, SOLIDS, vueDe } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { WarmGate, WarmUp, useWarmGate } from '../commun/WarmUp'
import { cap, monde } from './chemin'
import { Corde } from './Corde'
import { Decor } from './Decor'
import { Marques } from './Marques'
import { Mecanismes } from './Mecanismes'
import { Estampe } from './Estampe'
import { Gerbes } from './Gerbes'
import { Fixe } from './Pieces'
import { PremierPlan } from './PremierPlan'
import { nacelle, RelaisPlayer } from './RelaisPlayer'
import type { RelaisFx } from './scene'
import { THEMES, type Theme } from './themes'
import { plan } from './vues'

const FOV = 32
const LARGE = Math.tan((FOV * Math.PI) / 360)
/** Zones en 2D : la caméra recule et resserre son objectif d'autant, jusqu'à effacer la perspective. */
const SERRE = 0.19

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
 * Cadre : le milieu du duo, un peu en avance ; recule quand ils s'écartent. Entrée : travelling du but vers le départ.
 * D'une zone à l'autre, la vue bascule entre 2D et 2.5D sans coupure : la taille des persos ne change pas, le fond s'aplatit.
 */
function Camera({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const T = THEMES[sim.map]
  const papier = useMemo(() => new THREE.Color(T.papier), [T])
  const st = useMemo(() => ({ look: new THREE.Vector3(0, 1, 0), dist: 15, up: 0, key: '', bias: 0, tilt: 0, k: 0, zone: '2D', flat: { x: 4, y: 1.3 } }), [])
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
    // Au-dessus du vide d'un portique, la poulie reste dans le cadre
    const pulley = s.posts.map((p) => p.pulley?.[0]).find((x) => x !== undefined && [a, b].some((p) => p.x > x - 7.5 && p.x < x + 6.8))
    if (pulley !== undefined) {
      tx = tx * 0.4 + pulley * 0.6
      ty = 2.2
      want = Math.max(want, 19)
    }
    if (sim.phase === 'INTRO') {
      const u = Math.min(1, sim.phaseT / 4.3)
      const e = u * u * (3 - 2 * u)
      tx = goal + (s.start + 3 - goal) * e
      const [h0, h1] = [s.checkpoints[0][1], s.checkpoints[s.checkpoints.length - 1][1]]
      ty = 2.1 + h1 + (h0 - h1) * e
      want = 19 - 4 * e
      k = 7
    } else if (sim.phase === 'RESULT' || sim.phase === 'OVER') {
      want = 11 + gap * 0.9
      tx -= 1.5
    }
    // Panneau du bas de l'écran : le duo remonte dans le cadre
    if (!sim.joue && sim.phase !== 'INTRO') ty -= want * 0.075
    const [bias, tilt, near] = plan(sim.section, st.look.x)
    want *= near + (1 - near) * st.k
    const key = `${sim.section}${sim.teamTurn}`
    const cut = st.key !== key
    st.key = key
    const f = cut ? 1 : 1 - Math.exp(-dt * k)
    st.look.x += (tx - st.look.x) * f
    st.look.y += (ty - st.look.y) * f * 0.8
    st.dist += (want - st.dist) * (cut ? 1 : 1 - Math.exp(-dt * 2.4))
    // Bascule 2D / 2.5D, avec une marge pour ne pas hésiter à la frontière
    const zone = vueDe(sim.section, st.look.x)
    if (cut || (zone === vueDe(sim.section, st.look.x - 0.7) && zone === vueDe(sim.section, st.look.x + 0.7))) st.zone = zone
    const to = st.zone === '2D' ? 1 : 0
    st.k = cut ? to : st.k + Math.max(-dt / 0.95, Math.min(dt / 0.95, to - st.k))
    fx.plat = st.k * st.k * (3 - 2 * st.k)
    fx.s = st.look.x
    fx.cap = cap(fx.s)
    monde(st.look.x, st.look.y, 0, fx.focus)
    // Nacelle de l'équipe qui attend : au fond, du côté où l'on va
    st.flat.x += (st.look.x + st.dist * 0.22 - st.flat.x) * (cut ? 1 : 1 - Math.exp(-dt * 2.4))
    // En course, elle ne se laisse pas distancer : elle passerait derrière le médaillon du chrono
    st.flat.x = Math.max(st.flat.x, st.look.x + st.dist * 0.15)
    const under = SOLIDS.reduce((h, q) => (q.kind === 'sol' && st.flat.x > q.x0 - 2.5 && st.flat.x < q.x1 + 2.5 ? Math.max(h, q.top) : h), 0)
    st.flat.y += (Math.max(under + 2.5, st.look.y + st.dist * 0.075 + 0.3) - st.flat.y) * (cut ? 1 : 1 - Math.exp(-dt * 1.6))
    nacelle.cap = cap(st.flat.x)
    monde(st.flat.x, st.flat.y - 0.7 * (1 - fx.plat), -2.7 - 2.5 * (1 - fx.plat), nacelle.at)
    if (fx.view) {
      camera.fov = FOV
      camera.near = 0.5
      camera.updateProjectionMatrix()
      camera.position.set(...fx.view[0])
      camera.lookAt(...fx.view[1])
      return
    }
    const q = fx.shake * fx.shake * 0.22
    const f2 = cut ? 1 : 1 - Math.exp(-dt * 3)
    st.bias += (bias - st.bias) * f2
    st.tilt += (tilt - st.tilt) * f2
    const e = fx.plat
    const open = LARGE * SERRE ** e
    const far = (st.dist * LARGE) / open
    const back = far - st.dist
    const turn = fx.cap - st.bias * (1 - e)
    const up = st.tilt * (1 - e) + 0.02 * e
    const h = Math.cos(up) * far
    camera.position.set(fx.focus.x + Math.sin(turn) * h + (Math.random() - 0.5) * q, fx.focus.y + Math.sin(up) * far + (Math.random() - 0.5) * q, fx.focus.z + Math.cos(turn) * h)
    camera.lookAt(fx.focus)
    // Rien de ce qui passe loin devant le parcours n'entre dans la vue plate ; la brume garde sa distance au duo
    camera.fov = (Math.atan(open) * 360) / Math.PI
    camera.near = 0.5 + back + st.dist * 0.4 * e
    camera.far = 230 + back
    camera.updateProjectionMatrix()
    const fog = scene.fog as THREE.Fog | null
    if (fog) {
      // En 2D, tout ce qui est derrière le passage pâlit : le duo reste net et saturé devant
      fog.near = T.fog[0] + back + (st.dist + 1.6 - T.fog[0]) * e
      fog.far = T.fog[1] + back + (st.dist + 34 - T.fog[1]) * e
      fog.color.set(T.brume).lerp(papier, e)
    }
  }, -0.8)
  return null
}

/** Soleil rasant : l'ombre portée suit le cadre. Une lueur chaude accompagne le duo. */
function Lumiere({ fx, T }: { fx: RelaisFx; T: Theme }) {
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
      <hemisphereLight args={T.hemi} />
      <directionalLight
        ref={sun}
        target={target}
        color={T.soleil[0]}
        intensity={T.soleil[1]}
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
      <directionalLight ref={face} target={target} color={T.face[0]} intensity={T.face[1]} />
      {/* Contre-jour */}
      <directionalLight ref={rim} target={target} color={T.contre[0]} intensity={T.contre[1]} />
      <pointLight ref={warm} color={T.lueur[0]} intensity={T.lueur[1]} distance={13} decay={1.7} />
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

/** Mémorisée : l'écran se redessine dix fois par seconde pour ses chiffres, la scène n'a pas à suivre. */
const Scene = memo(function Scene({ sim, fx, before }: { sim: RelaisSim; fx: RelaisFx; before?: (dt: number) => void }) {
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
  const T = THEMES[sim.map]
  return (
    <>
      <Driver sim={sim} before={before} />
      <Camera sim={sim} fx={fx} />
      <Lumiere fx={fx} T={T} />
      <Environment resolution={128} environmentIntensity={T.reflets[3]}>
        <Lightformer form="rect" intensity={2.4} color={T.reflets[0]} position={[-6, 5, 8]} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.4} color={T.reflets[1]} position={[8, 6, -6]} scale={[10, 8, 1]} />
        <Lightformer form="rect" intensity={1} color={T.reflets[2]} position={[0, 1, -10]} scale={[18, 3, 1]} />
      </Environment>
      <Decor sim={sim} fx={fx} />
      <Mecanismes sim={sim} fx={fx} />
      <Marques sim={sim} />
      <Gerbes sim={sim} />
      <PremierPlan sim={sim} fx={fx} />
      <Nacelle />
      {sim.players.map((p) => (
        <RelaisPlayer key={p.idx} sim={sim} fx={fx} idx={p.idx} char={p.char} />
      ))}
      <Corde sim={sim} fx={fx} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.32} darkness={T.vignette} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        <Estampe fx={fx} />
      </EffectComposer>
    </>
  )
})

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
