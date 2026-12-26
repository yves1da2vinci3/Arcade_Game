/**
 * Arène de Dodgeball Royale : décor (envs/), joueurs, balles, abris, zone, caméra. La simulation avance ici, à chaque
 * image.
 */
import { WarmGate, WarmUp, useWarmGate } from '../commun/WarmUp'
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor, Trail } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { applyCine } from '../commun/cine'
import { DODGE } from '../../game/dodge/config'
import type { DodgeSim } from '../../game/dodge/sim'
import { BonusMesh } from '../commun/bonusModels'
import { placeLabel, useDomLabels } from '../commun/domLabels'
import { Static } from '../commun/Static'
import { GOLD_BALL, ballOf } from '../../game/dodge/balls'
import type { BallId, DodgeArenaId } from '../../game/dodge/types'
import { view } from '../../game/dodge/view'
import { BallMesh } from './BallMesh'
import { COVER_MATS, drawCovers } from './coverKit'
import { CoverPanel } from './Court'
import { DodgeContacts, DodgePlayer } from './DodgePlayer'
import { DodgeCtx, useDodge, type DodgeFx } from './context'
import { GymnaseEnv } from './envs/Gymnase'
import { NeonEnv } from './envs/Neon'
import { PlageEnv } from './envs/Plage'
import { ToitEnv } from './envs/Toit'
import { GhostFlashes, GoldMark, JamMarks } from './marks'
import styles from './DodgeArena.module.css'

export type { DodgeFx }


/**
 * Caméra fixe, en diagonale (`VIEW_YAW`) : tout le terrain sous le bandeau du haut. Plongée en jeu, et plus rasante à
 * l'annonce de la manche, comme sur les images de référence.
 */
const PITCH = (28 * Math.PI) / 180
const PITCH_WIDE = (23.5 * Math.PI) / 180
const DIST = 30.8
const FOV = 38
const LOOK_AT = new THREE.Vector3(...place(0.3, 1.1, 0))
function place(r: number, f: number, y: number): [number, number, number] {
  const [x, z] = view(r, f)
  return [x, y, z]
}

function SimDriver() {
  const { sim } = useDodge()
  const gate = useWarmGate()
  // Arrêtée tant que l'arène se prépare (rideau, WarmUp.tsx)
  useFrame((_, dt) => gate.current && sim.step(dt), -1)
  return null
}

/**
 * Caméra : vue fixe qui respire, tremble aux impacts, et glisse vers le gagnant pendant sa célébration
 * (un peu en fin de manche, nettement en fin de partie), puis revient.
 */
function CameraRig() {
  const { sim, fx } = useDodge()
  const camera = useThree((s) => s.camera)
  const st = useMemo(() => ({ k: 0, pitch: PITCH_WIDE, base: new THREE.Vector3(), focus: new THREE.Vector3(), look: new THREE.Vector3(), pos: new THREE.Vector3() }), [])
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    fx.shake = Math.max(0, fx.shake - dt * 2.4)
    fx.hype = Math.max(0.25, fx.hype - dt * 0.3)
    const s = fx.shake * fx.shake * 0.35
    const pitch = sim.phase === 'intro' && sim.phaseT < 1.2 ? PITCH_WIDE : PITCH
    st.pitch += (pitch - st.pitch) * (1 - Math.exp(-dt * 3))
    const sway = Math.sin(t * 0.17) * 0.45
    st.base.set(...place(sway, Math.cos(st.pitch) * DIST, Math.sin(st.pitch) * DIST + Math.sin(t * 0.23) * 0.12)).add(LOOK_AT)
    const wi = sim.phase === 'roundEnd' ? sim.roundWinner : sim.phase === 'matchEnd' ? sim.matchWinner : -1
    const w = sim.players[wi]
    const want = w && w.state !== 'out' ? (sim.phase === 'matchEnd' ? 0.72 : 0.38) : 0
    if (w && want > 0) st.focus.set(w.x, 0.9, w.z)
    st.k += (want - st.k) * (1 - Math.exp(-dt * (want > st.k ? 2.2 : 3)))
    st.look.copy(LOOK_AT).lerp(st.focus, st.k)
    const [bx, bz] = view(0, 10)
    st.pos.set(st.focus.x + bx, 5, st.focus.z + bz)
    st.pos.lerpVectors(st.base, st.pos, st.k)
    camera.position.set(st.pos.x + (Math.random() - 0.5) * s, st.pos.y + (Math.random() - 0.5) * s, st.pos.z + (Math.random() - 0.5) * s)
    camera.lookAt(st.look)
    applyCine(camera)
  })
  return null
}

/** Repli pendant le chargement du modèle de balle : sphère orange. */
function BallFallback() {
  return (
    <mesh castShadow>
      <sphereGeometry args={[DODGE.ballShow.normal, 24, 16]} />
      <meshStandardMaterial color="#ffb21f" emissive="#ffb21f" emissiveIntensity={1.1} roughness={0.35} toneMapped={false} />
    </mesh>
  )
}

/**
 * Balle de la partie (modèle 3D choisi au salon), ou balle d'or, un peu plus grosse. Brûlante en Super-Tir, traînée en vol ;
 * la chasse finale enfonce les balles normales dans le sol.
 */
/** Abris du stade néon, dessinés par `CoverPanel`. */
const NEON_KINDS = new Set(['panel', 'column', 'cube'])

const turnQ = new THREE.Quaternion()
const turnAxis = new THREE.Vector3()

function Ball({ idx }: { idx: number }) {
  const { sim, hands, drawn, ball } = useDodge()
  const gold = sim.balls[idx]?.gold ?? false
  const info = gold ? GOLD_BALL : ballOf(ball)
  const R = gold ? DODGE.ballShow.gold : DODGE.ballShow.normal
  const ref = useRef<THREE.Group>(null)
  const heat = useRef(0)
  // Rotation propre (rad/s, autour d'un axe du sol), et position d'avant
  const spin = useRef(new THREE.Vector3())
  // Départ d'un tir ou balle lâchée : écart entre la main (ou le pied) montrée et la balle du moteur, résorbé en 0,1 s
  const rel = useRef({ off: new THREE.Vector3(), t: 1, held: false })
  useFrame((_, dt) => {
    const b = sim.balls[idx]
    const g = ref.current
    if (!g) return
    g.visible = !!b && !(b.state === 'gone' && b.goneT >= DODGE.huntSink)
    if (!b || !g.visible) return
    // Balle tenue : dans la main du modèle s'il la donne, sinon à la position du moteur
    const hand = b.state === 'held' ? hands[b.owner] : null
    const r = rel.current
    if (hand) g.position.copy(hand)
    // Rayon affiché plus petit que la collision : la balle reste posée sur le sol
    else g.position.set(b.x, b.y - DODGE.ballRadius + R, b.z)
    if (r.held && !hand && (b.state === 'flying' || b.state === 'ground')) {
      r.off.copy(g.userData.last ?? g.position).sub(g.position)
      r.t = 0
    }
    r.held = !!hand
    if (r.t < 0.1 && !hand && b.state !== 'gone') {
      r.t += dt
      const k = Math.max(0, 1 - r.t / 0.1)
      g.position.addScaledVector(r.off, k * k)
    } else r.t = 1
    ;(g.userData.last ??= new THREE.Vector3()).copy(g.position)
    drawn[idx] = g.userData.last
    if (b.state === 'gone') g.position.y -= (b.goneT / DODGE.huntSink) * (b.y + R * 1.3)
    g.scale.setScalar(b.super ? 1.35 : 1)
    heat.current = b.super && b.state === 'flying' ? 1 : 0
    // Rotation : effet arrière à la sortie de la main, puis celle que donne le sol à chaque contact (elle roule sans glisser)
    const w = spin.current
    if (b.state === 'held' || b.state === 'gone') w.multiplyScalar(Math.exp(-dt * 12))
    else {
      const free = b.y > DODGE.ballRadius + 0.02
      if (!free) {
        const roll = Math.min(1, 32 / (Math.hypot(b.vx, b.vz) / R + 0.01)) / R
        w.set(b.vz * roll, 0, -b.vx * roll)
      } else if (b.state === 'flying' && b.travelled < 0.6) {
        const sp = Math.hypot(b.vx, b.vz) || 1
        w.set((-b.vz / sp) * 13, 0, (b.vx / sp) * 13)
      }
    }
    const sp = w.length()
    if (sp > 0.01) g.quaternion.premultiply(turnQ.setFromAxisAngle(turnAxis.copy(w).divideScalar(sp), sp * dt))
  })
  return (
    <group ref={ref}>
      <Trail width={gold ? 1.6 : 1} length={gold ? 7 : 5} color={info.trail} attenuation={(w) => w * w} decay={2}>
        <group>
          <Suspense fallback={<BallFallback />}>
            <BallMesh id={gold ? 'gold' : ball} heat={heat} radius={R} />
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
      {sim.covers.map((c, i) => NEON_KINDS.has(c.kind) && <CoverPanel key={i} c={c} />)}
      {sim.covers.some((c) => !NEON_KINDS.has(c.kind)) && <Static mats={COVER_MATS} build={(k) => drawCovers(k, sim.covers)} />}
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
 * « Bottes Éclair • 3s » sur le bonus. Pas de bulle d'impact : elles cachaient les joueurs.
 */
function Labels() {
  const { sim } = useDodge()
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const names = useDomLabels(sim.players.length, styles.name)
  const free = useDomLabels(DODGE.ghost.maxBalls, styles.free)
  const bonus = useDomLabels(1, styles.bonus)
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    sim.players.forEach((p, i) => {
      names[i].inner.textContent = p.name
      names[i].inner.style.setProperty('--c', p.color)
    })
    free.forEach((l) => (l.inner.textContent = 'Libre'))
    bonus[0].inner.textContent = 'Bottes Éclair • 3s'
  }, [sim, names, free, bonus])

  useFrame(() => {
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

/** Décor, lumières et brouillard de chaque arène. */
const ENVS: Record<DodgeArenaId, () => ReactNode> = { plage: PlageEnv, toit: ToitEnv, gymnase: GymnaseEnv, neon: NeonEnv }

function Scene() {
  const { sim } = useDodge()
  const neon = sim.arenaId === 'neon'
  const Env = ENVS[sim.arenaId]
  return (
    <>
      <SimDriver />
      <CameraRig />
      <Shake />
      <Env />
      {sim.players.map((p) => (
        <DodgePlayer key={p.idx} idx={p.idx} launcher={p.launcher} />
      ))}
      <DodgeContacts />
      <Covers />
      <Zone />
      <GoldMark />
      <JamMarks />
      <GhostFlashes />
      <Balls />
      <Boots />
      <Labels />
      <StruggleBars />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={neon ? 1.1 : 0.8} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.72} />
        <Vignette offset={neon ? 0.25 : 0.3} darkness={neon ? 0.7 : 0.5} />
        <ToneMapping mode={neon ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  )
}

export function DodgeArena({ sim, fx, ball = 'classic', onReady }: { sim: DodgeSim; fx: DodgeFx; ball?: BallId; onReady?: () => void }) {
  const gate = useRef(false)
  const value = useMemo(() => ({ sim, fx, ball, hands: sim.players.map(() => null), drawn: [] }), [sim, fx, ball])
  // Résolution adaptée à la machine : baisse si la cadence chute, remonte si elle tient
  const [dpr, setDpr] = useState(1.25)
  const max = Math.min(1.75, window.devicePixelRatio || 1)
  return (
    <Canvas shadows dpr={Math.min(max, dpr)} camera={{ position: place(0, 28, 16), fov: FOV, near: 0.2, far: 220 }} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}>
      <PerformanceMonitor bounds={() => [45, 57]} flipflops={4} onFallback={() => setDpr(1)} onChange={({ factor }) => setDpr(0.85 + factor * 0.9)} />
      <DodgeCtx.Provider value={value}>
        <WarmGate.Provider value={gate}>
          <Suspense fallback={null}>
            <Scene />
            <WarmUp onReady={onReady} />
          </Suspense>
        </WarmGate.Provider>
      </DodgeCtx.Provider>
    </Canvas>
  )
}
