import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, Trail } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
import type { DodgeSim } from '../../game/dodge/sim'
import { BonusMesh } from '../bonusModels'
import { placeLabel, useDomLabels } from '../domLabels'
import { CoverPanel, Court, DodgeCrowd } from './Court'
import { BallMesh } from './BallMesh'
import { ballOf } from '../../game/dodge/balls'
import type { BallId } from '../../game/dodge/types'
import { DodgePlayer } from './DodgePlayer'
import { DodgeCtx, useDodge, type DodgeFx } from './context'
import styles from './DodgeArena.module.css'

export type { DodgeFx }


/** Vue ¾ reculée : les deux extrémités du stade (28 m) tiennent dans le 16:9. */
const CAM_POS = new THREE.Vector3(0, 18, 20)
const LOOK_AT = new THREE.Vector3(0, 0, -0.8)

function SimDriver() {
  const { sim } = useDodge()
  useFrame((_, dt) => sim.step(dt), -1)
  return null
}

function CameraRig() {
  const { fx } = useDodge()
  const camera = useThree((s) => s.camera)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    fx.shake = Math.max(0, fx.shake - dt * 2.4)
    fx.hype = Math.max(0.25, fx.hype - dt * 0.3)
    const s = fx.shake * fx.shake * 0.35
    camera.position.set(
      CAM_POS.x + Math.sin(t * 0.17) * 0.5 + (Math.random() - 0.5) * s,
      CAM_POS.y + Math.sin(t * 0.23) * 0.15 + (Math.random() - 0.5) * s,
      CAM_POS.z + (Math.random() - 0.5) * s,
    )
    camera.lookAt(LOOK_AT)
  })
  return null
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.4} color="#7a5ab8" />
      <hemisphereLight args={['#9a7bff', '#160b29', 0.75]} />
      <directionalLight
        position={[2, 14, 7]}
        intensity={2}
        color="#fff1e6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={50}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <pointLight position={[-16, 3.5, -5]} intensity={110} distance={28} color="#3fd0ff" />
      <pointLight position={[16, 3.5, -5]} intensity={110} distance={28} color="#ff4fd8" />
      <pointLight position={[0, 4, 6]} intensity={60} distance={24} color="#b48cff" />
    </>
  )
}

/** Repli pendant le chargement du modèle de balle : sphère orange. */
function BallFallback() {
  return (
    <mesh castShadow>
      <sphereGeometry args={[DODGE.ballRadius, 24, 16]} />
      <meshStandardMaterial color="#ffb21f" emissive="#ffb21f" emissiveIntensity={1.1} roughness={0.35} toneMapped={false} />
    </mesh>
  )
}

/** Balles de la partie (modèle 3D choisi au salon), plus grosses et brûlantes en Super-Tir. Traînée en vol. */
function Ball({ idx }: { idx: number }) {
  const { sim, hands, ball } = useDodge()
  const info = ballOf(ball)
  const ref = useRef<THREE.Group>(null)
  const heat = useRef(0)
  useFrame(() => {
    const b = sim.balls[idx]
    const g = ref.current
    if (!g) return
    g.visible = !!b
    if (!b) return
    // Balle tenue : dans la main du modèle s'il la donne, sinon à la position du moteur
    const hand = b.state === 'held' ? hands[b.owner] : null
    if (hand) g.position.copy(hand)
    else g.position.set(b.x, b.y, b.z)
    g.scale.setScalar(b.super ? 1.35 : 1)
    heat.current = b.super && b.state === 'flying' ? 1 : 0
    if (b.state === 'flying') g.rotation.x += 0.4
    else if (b.state === 'ground') g.rotation.z = -b.x / DODGE.ballRadius
  })
  return (
    <group ref={ref}>
      <Trail width={1.4} length={5} color={info.trail} attenuation={(w) => w * w} decay={2}>
        <group>
          <Suspense fallback={<BallFallback />}>
            {/* un peu plus grosse qu'en collision : lisible de loin sur la TV */}
            <BallMesh id={ball} heat={heat} radius={DODGE.ballRadius * 1.25} />
          </Suspense>
        </group>
      </Trail>
    </group>
  )
}

/**
 * Balles de la manche : la liste suit le moteur (nouvelle manche, balle réapparue au centre en cours de jeu).
 */
function Balls() {
  const { sim } = useDodge()
  const [key, setKey] = useState(`${sim.round}:${sim.balls.length}`)
  useFrame(() => {
    const k = `${sim.round}:${sim.balls.length}`
    if (k !== key) setKey(k)
  })
  const round = key.split(':')[0]
  return (
    <>
      {sim.balls.map((b) => (
        <Ball key={`${round}-${b.idx}`} idx={b.idx} />
      ))}
    </>
  )
}

/** Abris du layout de la manche ; ils rentrent dans le sol quand la fin de manche approche (`coverDrop`). */
function Covers() {
  const { sim } = useDodge()
  const [round, setRound] = useState(sim.round)
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (sim.round !== round) setRound(sim.round)
    const g = ref.current
    if (!g) return
    const k = 1 - sim.coverDrop
    g.scale.y = Math.max(0.001, k * k * (3 - 2 * k))
    g.visible = k > 0.01
  })
  return (
    <group ref={ref} key={round}>
      {sim.covers.map((c, i) => (
        <CoverPanel key={i} c={c} />
      ))}
    </group>
  )
}

/** Rayures diagonales (zone interdite) : texture partagée. */
function stripeTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 64, 64)
  g.fillStyle = 'rgba(255,255,255,1)'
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
  return tex
}

/** Dégradé vertical (opaque en bas, transparent en haut) pour les rideaux de la zone. */
function curtainTexture() {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 64, 0, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 4, 64)
  return new THREE.CanvasTexture(c)
}

/**
 * Zone qui se resserre (T ≤ 30 s) : bandes rayées violet / rouge au sol depuis chaque extrémité jusqu'au front,
 * rideau lumineux sur chaque front. Tout est lu sur `sim.safeHalf` chaque image.
 */
function Zone() {
  const { sim } = useDodge()
  const bands = useRef<(THREE.Mesh | null)[]>([])
  const curtains = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(() => {
    const stripes = stripeTexture()
    const curtain = curtainTexture()
    return {
      band: new THREE.MeshBasicMaterial({ map: stripes, color: new THREE.Color('#ff2b6e').multiplyScalar(1.4), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }),
      curtain: new THREE.MeshBasicMaterial({ map: curtain, color: new THREE.Color('#b44bff').multiplyScalar(1.8), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    }
  }, [])
  useEffect(() => () => {
    mats.band.map?.dispose()
    mats.curtain.map?.dispose()
    mats.band.dispose()
    mats.curtain.dispose()
  }, [mats])
  useFrame(({ clock }) => {
    const W = DODGE.halfW + 0.6
    const on = sim.safeHalf < DODGE.halfW - 0.01 && (sim.phase === 'play' || sim.phase === 'roundEnd')
    const width = Math.max(0.01, W - sim.safeHalf)
    const t = clock.elapsedTime
    mats.band.opacity = 0.32 + Math.sin(t * 6) * 0.12
    mats.band.map!.offset.x = -t * 0.6
    mats.band.map!.repeat.set(width / 1.2, (DODGE.halfD * 2 + 1.2) / 1.2)
    mats.curtain.opacity = 0.55 + Math.sin(t * 9) * 0.15
    ;[-1, 1].forEach((s, i) => {
      const b = bands.current[i]
      if (b) {
        b.visible = on
        b.scale.x = width
        b.position.x = s * (sim.safeHalf + width / 2)
      }
      const c = curtains.current[i]
      if (c) {
        c.visible = on
        c.position.x = s * sim.safeHalf
      }
    })
  })
  return (
    <group>
      {[0, 1].map((i) => (
        <mesh key={`b${i}`} ref={(m) => (bands.current[i] = m)} rotation-x={-Math.PI / 2} position-y={0.02} material={mats.band} visible={false}>
          <planeGeometry args={[1, DODGE.halfD * 2 + 1.2]} />
        </mesh>
      ))}
      {[0, 1].map((i) => (
        <mesh key={`c${i}`} ref={(m) => (curtains.current[i] = m)} rotation-y={Math.PI / 2} position-y={1.1} material={mats.curtain} visible={false}>
          <planeGeometry args={[DODGE.halfD * 2 + 1.2, 2.2]} />
        </mesh>
      ))}
    </group>
  )
}

/** Barre de lutte au-dessus de chaque duo : part d'effort du voleur (sa couleur) contre celle du porteur. */
function StruggleBars() {
  const { sim } = useDodge()
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const bars = useDomLabels(3, styles.struggle)
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    bars.forEach((l) => {
      l.inner.innerHTML = `<span class="${styles.struggleTitle}">LUTTE !</span><span class="${styles.struggleTrack}"><i></i><b></b></span>`
    })
  }, [bars])
  useFrame(() => {
    bars.forEach((l, i) => {
      const s = sim.struggles[i]
      if (!s || sim.phase !== 'play') {
        l.wrap.style.visibility = 'hidden'
        return
      }
      const a = sim.players[s.thief]
      const b = sim.players[s.carrier]
      const tot = s.eThief + s.eCarrier
      const k = tot > 0 ? s.eThief / tot : 0.5
      const fill = l.inner.querySelector('i') as HTMLElement
      const rest = l.inner.querySelector('b') as HTMLElement
      fill.style.width = `${(k * 100).toFixed(1)}%`
      fill.style.background = a.color
      rest.style.background = b.color
      l.inner.style.setProperty('--left', `${Math.max(0, 1 - s.t / DODGE.struggleTime)}`)
      placeLabel(l.wrap, v.set((a.x + b.x) / 2, 2.9, (a.z + b.z) / 2), camera, size.width, size.height, { top: 120, bottom: 20 })
    })
  })
  return null
}

function Boots() {
  const { sim } = useDodge()
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const b = sim.bonus
    g.visible = !!b && sim.phase === 'play'
    if (!b) return
    g.position.set(b.x, 0.55 + Math.sin(clock.elapsedTime * 3) * 0.12, b.z)
    g.rotation.y = clock.elapsedTime * 1.6
  })
  return (
    <group ref={ref}>
      <Suspense fallback={null}>
        <BonusMesh type="boots" size={0.75} />
      </Suspense>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.5}>
        <ringGeometry args={[0.45, 0.6, 40]} />
        <meshBasicMaterial color="#f7c548" toneMapped={false} transparent opacity={0.8} />
      </mesh>
    </group>
  )
}

/**
 * Étiquettes DOM : pseudo au-dessus de chaque joueur, « Libre » sur les balles au sol,
 * « Bottes Éclair • 3s » sur le bonus, et « POW ! » à chaque impact.
 */
function Labels() {
  const { sim } = useDodge()
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const names = useDomLabels(sim.players.length, styles.name)
  const free = useDomLabels(5, styles.free)
  const bonus = useDomLabels(1, styles.bonus)
  const pows = useDomLabels(4, styles.pow)
  const powState = useRef(pows.map(() => ({ x: 0, z: 0, t: -1 })))
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    sim.players.forEach((p, i) => {
      names[i].inner.textContent = p.name
      names[i].inner.style.setProperty('--c', p.color)
    })
    free.forEach((l) => (l.inner.textContent = 'Libre'))
    bonus[0].inner.textContent = 'Bottes Éclair • 3s'
  }, [sim, names, free, bonus])

  useEffect(() => {
    let k = 0
    return sim.on((e) => {
      if (e.type !== 'hit' && e.type !== 'catch') return
      const slot = k++ % pows.length
      const words = e.type === 'catch' ? ['ATTRAPÉ !', 'INTERCEPTÉ !'] : e.super ? ['BOOM !', 'KABOOM !'] : ['POW !', 'BAM !', 'PAF !']
      const l = pows[slot]
      l.inner.textContent = words[Math.floor(Math.random() * words.length)]
      l.inner.style.setProperty('--tilt', `${(Math.random() - 0.5) * 16}deg`)
      l.inner.classList.remove(styles.powPlay)
      void l.inner.offsetWidth
      l.inner.classList.add(styles.powPlay)
      powState.current[slot] = { x: e.x, z: e.z, t: 0 }
    })
  }, [sim, pows])

  useFrame((_, dt) => {
    const pad = { top: 120, bottom: 20 }
    sim.players.forEach((p, i) => {
      const l = names[i]
      l.wrap.style.opacity = p.state === 'out' ? '0.35' : '1'
      placeLabel(l.wrap, v.set(p.x, 2.35, p.z), camera, size.width, size.height, pad)
    })
    // « Libre » seulement pour une balle au sol loin de tout joueur actif (sinon, elle va être ramassée)
    const active = sim.players.filter((p) => p.state !== 'out' && !p.gone)
    const lonely = (b: { x: number; z: number }) => active.every((p) => Math.hypot(p.x - b.x, p.z - b.z) > 2.5)
    const grounds = sim.phase === 'play' ? sim.balls.filter((b) => b.state === 'ground' && lonely(b)) : []
    free.forEach((l, i) => {
      const b = grounds[i]
      if (!b) {
        l.wrap.style.visibility = 'hidden'
        return
      }
      placeLabel(l.wrap, v.set(b.x, 0.75, b.z), camera, size.width, size.height, pad)
    })
    const bo = sim.bonus
    if (bo && sim.phase === 'play') placeLabel(bonus[0].wrap, v.set(bo.x, 1.45, bo.z), camera, size.width, size.height, pad)
    else bonus[0].wrap.style.visibility = 'hidden'
    pows.forEach((l, i) => {
      const s = powState.current[i]
      if (s.t < 0) {
        l.wrap.style.visibility = 'hidden'
        return
      }
      s.t += dt
      if (s.t > 0.9) s.t = -1
      placeLabel(l.wrap, v.set(s.x, 2 + s.t * 0.8, s.z), camera, size.width, size.height, pad)
    })
  })
  return null
}

function Shake() {
  const { sim, fx } = useDodge()
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'hit') {
          fx.shake = Math.max(fx.shake, e.super ? 0.9 : 0.45)
          fx.hype = Math.min(1, fx.hype + (e.super ? 0.5 : 0.2))
        } else if (e.type === 'out' || e.type === 'catch') {
          fx.shake = Math.max(fx.shake, 0.7)
          fx.hype = 1
        } else if (e.type === 'phase' && e.phase !== 'intro') fx.hype = 1
      }),
    [sim, fx],
  )
  return null
}

function Scene() {
  const { sim } = useDodge()
  return (
    <>
      <SimDriver />
      <CameraRig />
      <Shake />
      <Lights />
      <Environment resolution={256} environmentIntensity={0.45}>
        <Lightformer form="rect" intensity={3} color="#3fd0ff" position={[-10, 4, -5]} scale={[12, 1.5, 1]} />
        <Lightformer form="rect" intensity={3} color="#ff4fd8" position={[10, 4, -5]} scale={[12, 1.5, 1]} />
        <Lightformer form="circle" intensity={4} color="#ffffff" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={5} />
      </Environment>
      <Court />
      <DodgeCrowd />
      {sim.players.map((p) => (
        <DodgePlayer key={p.idx} idx={p.idx} launcher={p.launcher} />
      ))}
      <Covers />
      <Zone />
      <Balls />
      <Boots />
      <Labels />
      <StruggleBars />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={1.1} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.75} />
        <Vignette offset={0.25} darkness={0.7} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

/** Stade néon de Dodgeball Royale, vue ¾. La simulation avance ici, à chaque image. */
export function DodgeArena({ sim, fx, ball = 'classic' }: { sim: DodgeSim; fx: DodgeFx; ball?: BallId }) {
  const value = useMemo(() => ({ sim, fx, ball, hands: sim.players.map(() => null) }), [sim, fx, ball])
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: CAM_POS.toArray(), fov: 42, near: 0.1, far: 120 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
    >
      <color attach="background" args={['#0b0614']} />
      {/* Le brouillard fait reculer la foule ; le terrain (36 m de la caméra au plus) reste net */}
      <fog attach="fog" args={['#0b0614', 36, 58]} />
      <DodgeCtx.Provider value={value}>
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </DodgeCtx.Provider>
    </Canvas>
  )
}
