import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
import { launcherOf } from '../../game/dodge/launchers'
import { FACE_CAMERA } from '../../game/dodge/view'
import type { DodgeSim, DodgePlayer as SimPlayer } from '../../game/dodge/sim'
import type { LauncherId } from '../../game/dodge/types'
import { useDodge } from './context'
import { gripBall, setHand } from '../chase/doigts'
import { clearArms, layPalm, surfaceHands } from '../chase/tenue'
import { CATCH_CLIP, coverNear, PICKUP_T, pickClip, useClipPlayer, type ClipInput } from './launcherClips'
import { palmWorld, setArm, setRot, useLauncherRig, type LauncherRig } from './launcherRig'

const SKIN = '#c98b5e'
const GREY = new THREE.Color('#5a5470')
const WHITE = new THREE.Color('#ffffff')

/** Bras : épaule (x, y, z) et coude, conventions de `setArm` (launcherRig.ts). */
type Arm4 = [number, number, number, number]

/**
 * Pose du corps entier : hauteur, buste (penché, torsion, côté), jambes (flexion de hanche, écart,
 * genou), bras, tête, bascule du corps (fauché) et rotation du corps entier (célébrations).
 */
interface Pose {
  y: number
  lean: number
  twist: number
  side: number
  hipL: number
  hipR: number
  /** Écart des jambes (abduction de hanche), positif vers l'extérieur pour les deux jambes. */
  hzL: number
  hzR: number
  kneeL: number
  kneeR: number
  /** Cheville, en plus du pied tenu à plat : > 0 pointe relevée (attaque du talon), < 0 pointe tendue (poussée). */
  ankL: number
  ankR: number
  L: Arm4
  R: Arm4
  head: number
  /** Bascule du corps entier en arrière (0 debout, ~1,3 sur le dos : fauché). */
  fall: number
  /** Rotation du corps entier autour de la verticale (tour sur soi-même). */
  spin: number
  /** Inclinaison du corps entier vers l'avant depuis les chevilles (course), sans plier la taille. */
  tilt: number
  /** Rotation du bassin (lacet) : hanche gauche vers l'avant si < 0. Le buste la compense. */
  pelvis: number
}

/** Minuteries d'animation d'un joueur, avancées par <DodgePlayer> et lues par son corps. */
interface Anim extends ClipInput {
  /** Phase de la foulée, avancée selon la distance parcourue (les pieds ne patinent pas). */
  run: number
  /** Depuis l'entrée dans le geste de lancer, et durée de son armé (jusqu'au départ de la balle). */
  throwT: number
  windup: number
  /** Depuis le départ de la balle. */
  releaseT: number
  /** Horloge de la simulation à la dernière attrape réussie (la réception suit la simulation, même si la TV rame). */
  catchAt: number
  hitT: number
  /** Accélération vers l'avant et vitesse de rotation, lissées (inclinaisons). */
  fwdPrev: number
  acc: number
  facePrev: number
  turn: number
  /** Retour vers le cap du joueur après un choc, une attrape ou un abri (s restantes). */
  settle: number
  /** Accélération au sol, lissée (repère du terrain), et vitesse de l'image d'avant : le corps se penche contre elle. */
  ax: number
  az: number
  pvx: number
  pvz: number
  /** À-coup d'un choc ou d'une attrape : bascule du corps (rad) et sa vitesse, sur un ressort (repère du terrain). */
  joltX: number
  joltZ: number
  joltVX: number
  joltVZ: number
  /** Dernière attrape : où était la balle (hauteur affichée) et sa vitesse. */
  catchPos: THREE.Vector3
  catchVel: THREE.Vector3
  /** Balle qui rejoint la main (ramassée, arrachée) : d'où elle part, et depuis quand (horloge de la simulation). */
  gainPos: THREE.Vector3
  gainAt: number
  had: number
  wasDuel: boolean
  /** Direction de la chute dans le repère du corps (avant, droite). */
  fallF: number
  fallR: number
  /** Arrêté contre un abri depuis (s), et normale de sa face. */
  stillT: number
  coverN: { nx: number; nz: number } | null
  prev: string
  /** Pose affichée (lissée vers la pose voulue). */
  pose: Pose
}

/** Balle en vol qui arrive sur ce joueur (à moins de 6 m), la plus proche, ou null. */
function incoming(sim: DodgeSim, p: SimPlayer) {
  let best: DodgeSim['balls'][number] | null = null
  let bd = 6
  for (const b of sim.balls) {
    if (b.state !== 'flying' || b.thrower === p.idx) continue
    const dx = p.x - b.x
    const dz = p.z - b.z
    const d = Math.hypot(dx, dz)
    const sp = Math.hypot(b.vx, b.vz) || 1
    // Elle vient vers lui, et passe à portée de bras
    if (d > bd || dx * b.vx + dz * b.vz < 0 || Math.abs(dx * b.vz - dz * b.vx) / sp > 1.3) continue
    best = b
    bd = d
  }
  return best
}

/** Sous cette hauteur (m), une balle s'attrape en se baissant. */
const LOW = 0.8
/** Hauteur de la balle quand elle arrivera à portée de bras (pesanteur et rebonds, comme la simulation). */
function arrivalHeight(b: DodgeSim['balls'][number], p: SimPlayer) {
  const d = Math.hypot(p.x - b.x, p.z - b.z)
  let t = Math.max(0, d - 0.9) / (Math.hypot(b.vx, b.vz) || 1)
  let y = b.y
  let vy = b.vy
  for (; t > 0; t -= 0.02) {
    y += vy * 0.02
    vy -= DODGE.gravity * 0.02
    if (y < DODGE.ballRadius && vy < 0) {
      y = DODGE.ballRadius
      vy *= -DODGE.bounce
    }
  }
  return y
}

/** Gagnant de la manche (pendant `roundEnd`) ou de la partie (pendant `matchEnd`), encore debout. */
function celebrating(sim: DodgeSim, p: SimPlayer) {
  if (p.state === 'out') return false
  return (sim.phase === 'roundEnd' && sim.roundWinner === p.idx) || (sim.phase === 'matchEnd' && sim.matchWinner === p.idx)
}

/**
 * Un lanceur sur le terrain : son modèle glTF (ou la silhouette provisoire tant qu'il charge ou s'il
 * manque). Déplacements, esquives, chutes, abri et célébrations : clips capturés (launcherClips.ts) ; charge, lancer,
 * attrape et lutte : poses codées ci-dessous, fondues par-dessus.
 * Au sol : anneau néon à la couleur de la place, comme sur la maquette.
 */
export function DodgePlayer({ idx, launcher }: { idx: number; launcher: LauncherId }) {
  const { sim } = useDodge()
  const root = useRef<THREE.Group>(null)
  const bodyWrap = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null)
  const aura = useRef<THREE.Mesh>(null)
  const trail = useRef<THREE.Mesh>(null)
  const trailMat = useRef<THREE.MeshBasicMaterial>(null)
  const bolt = useRef<THREE.Mesh>(null)
  const shock = useRef<THREE.Mesh>(null)
  const shockMat = useRef<THREE.MeshBasicMaterial>(null)
  const crown = useRef<THREE.Mesh>(null)
  const p0 = sim.players[idx]
  const anim = useRef<Anim>({
    run: 0,
    throwT: 9,
    windup: 0,
    releaseT: 9,
    catchT: 9,
    catchAt: -9,
    hitT: 9,
    dashEnd: 9,
    dashF: 1,
    dashR: 0,
    fwdPrev: 0,
    acc: 0,
    facePrev: p0.face,
    turn: 0,
    dispFace: p0.face,
    outT: 9,
    fallF: -1,
    fallR: 0,
    receiving: false,
    low: false,
    fromBack: false,
    hard: false,
    untouched: false,
    pickT: -1,
    pickRun: false,
    tackleT: 9,
    settle: 0,
    ax: 0,
    az: 0,
    pvx: 0,
    pvz: 0,
    joltX: 0,
    joltZ: 0,
    joltVX: 0,
    joltVZ: 0,
    catchPos: new THREE.Vector3(),
    catchVel: new THREE.Vector3(),
    gainPos: new THREE.Vector3(),
    gainAt: -9,
    had: -1,
    wasDuel: false,
    coverT: -1,
    coverTurnT: 9,
    coverUpT: -1,
    tClip: null,
    tFrom: 0,
    tWind: 0.3,
    tAfter: -1,
    tCharge: -1,
    stillT: 0,
    coverN: null,
    prev: 'idle',
    pose: mk({}),
  })
  const placeColor = useMemo(() => new THREE.Color(p0.color), [p0.color])
  const l = launcherOf(launcher)

  useEffect(
    () =>
      sim.on((e) => {
        const a = anim.current
        if (e.type === 'throw' && e.who === idx) a.releaseT = 0
        if (e.type === 'catch' && e.who === idx) {
          a.catchAt = sim.clock
          const show = e.gold ? DODGE.ballShow.gold : DODGE.ballShow.normal
          a.catchPos.set(e.ball[0], e.ball[1] - DODGE.ballRadius + show, e.ball[2])
          a.catchVel.set(e.vx, 0, e.vz)
          a.low = e.ball[1] < LOW
          a.joltVX += e.vx * 0.11
          a.joltVZ += e.vz * 0.11
        }
        if (e.type === 'hit' && e.target === idx) {
          a.hitT = 0
          a.hard = e.super
          const p = sim.players[idx]
          a.joltVX += p.pushX * (e.super ? 3.2 : 2)
          a.joltVZ += p.pushZ * (e.super ? 3.2 : 2)
        }
        if (e.type === 'tackle' && e.who === idx) a.tackleT = 0
      }),
    [sim, idx],
  )

  useFrame(({ clock }, rawDt) => {
    const p = sim.players[idx]
    const g = root.current
    if (!p || !g) return
    const dt = Math.min(rawDt, 0.05)
    const a = anim.current
    a.throwT += dt
    a.releaseT += dt
    a.catchT = sim.clock - a.catchAt
    a.hitT += dt
    a.dashEnd += dt
    a.outT += dt
    a.tackleT += dt
    a.settle = Math.max(0, a.settle - dt)

    const sp = Math.hypot(p.vx, p.vz)
    const f = p.face
    const fwd = p.vx * Math.sin(f) - p.vz * Math.cos(f)
    const right = p.vx * Math.cos(f) + p.vz * Math.sin(f)
    // Accélération vers l'avant et vitesse de rotation, lissées (inclinaisons du buste)
    const ks = 1 - Math.exp(-dt * 8)
    if (dt > 0) {
      a.acc += ((fwd - a.fwdPrev) / dt - a.acc) * ks
      a.turn += (wrap(f - a.facePrev) / dt - a.turn) * ks
    }
    a.fwdPrev = fwd
    // Élan : accélération bornée (les vitesses du jeu changent plus vite qu'un vrai corps), et ressort des chocs
    if (dt > 0) {
      const kx = clamp((p.vx - a.pvx) / dt, -22, 22)
      const kz = clamp((p.vz - a.pvz) / dt, -22, 22)
      a.ax += (kx - a.ax) * ks
      a.az += (kz - a.az) * ks
      a.joltVX += (-190 * a.joltX - 17 * a.joltVX) * dt
      a.joltVZ += (-190 * a.joltZ - 17 * a.joltVZ) * dt
      a.joltX += a.joltVX * dt
      a.joltZ += a.joltVZ * dt
    }
    a.pvx = p.vx
    a.pvz = p.vz
    // Ramassage : commence dès que la balle est à portée, avant la prise
    if (p.pickupT > 0 && p.ball < 0) {
      if (a.pickT < 0) a.pickRun = sp > 1.6
      a.pickT = p.pickupT
    } else if (p.ball >= 0 && a.pickT >= 0 && a.pickT < PICKUP_T.pickup) a.pickT += dt
    else a.pickT = -1
    a.facePrev = f
    // Foulée : la phase avance selon la distance (pas plus long en sprint, plus court en pas chassés)
    const step = stepLength(sp, fwd, right)
    if (p.state !== 'out' && p.state !== 'down' && p.state !== 'struggle') a.run += ((sp * dt) / step) * Math.PI

    // Entrées d'état : direction de l'esquive, élimination (direction de la chute = élan du coup)
    if (p.state === 'dash' && a.prev !== 'dash' && sp > 0.01) {
      a.dashF = fwd / sp
      a.dashR = right / sp
    }
    if (a.prev === 'dash' && p.state !== 'dash') a.dashEnd = 0
    const struck = p.state === 'out' || p.state === 'down' || p.state === 'stun'
    if (struck && a.prev !== p.state) {
      // Choc reçu de dos s'il pousse le corps vers l'avant
      a.fromBack = p.pushX * Math.sin(a.dispFace) - p.pushZ * Math.cos(a.dispFace) > 0.15
      a.untouched = a.hitT > 0.1
      if (a.untouched) a.hard = false
    }
    if (p.state === 'out' && a.prev !== 'out') {
      a.outT = 0
      if (sp > 0.5) {
        a.fallF = fwd / sp
        a.fallR = right / sp
      } else {
        a.fallF = -1
        a.fallR = 0
      }
    }
    // Entrée dans le geste de lancer : durée de l'armé jusqu'au départ de la balle
    if (p.state === 'throw' && a.prev !== 'throw') {
      a.throwT = 0
      a.windup = Math.max(p.throwAt, DODGE.throwWhip)
    }
    const entered = a.prev !== p.state
    a.prev = p.state
    a.receiving = p.ball >= 0 && a.catchT < RECEIVE_T

    // À couvert (visuel seulement) : arrêté contre un abri, il s'accroupit, dos à lui ; se relève dès qu'il agit
    const quiet = (p.state === 'idle' || p.state === 'move') && sp < 0.35 && sim.chargeOf(p) < 0 && sim.phase === 'play'
    const near = quiet && sim.coverDrop < 0.05 ? coverNear(sim.covers, p.x, p.z) : null
    a.stillT = near ? a.stillT + dt : 0
    a.coverTurnT += dt
    if (a.coverUpT >= 0) a.coverUpT += dt
    if (near && a.stillT > 0.3) {
      if (a.coverT < 0) a.coverT = 0
      else if (a.coverN && (a.coverN.nx !== near.nx || a.coverN.nz !== near.nz)) a.coverTurnT = 0
      a.coverT += dt
      a.coverN = near
      a.coverUpT = -1
    } else if (a.coverT >= 0) {
      a.coverT = -1
      a.coverUpT = 0
    }
    const t = clock.elapsedTime
    const out = p.state === 'out'

    // Le gagnant se tourne vers la caméra pour célébrer
    const celeb = celebrating(sim, p)
    const hide = a.coverT >= 0 && a.coverN
    // Touché, fauché, éliminé : le corps se tourne dans l'axe du choc, pour tomber exactement dans son sens
    const hurt = struck && Math.hypot(p.pushX, p.pushZ) > 0.5
    // Attrape : il fait face à la balle qui arrive, puis le temps de la réception
    const inc = p.state === 'catch' ? incoming(sim, p) : null
    if (inc) a.low = arrivalHeight(inc, p) < LOW
    else if (p.state === 'catch' && entered) a.low = false
    const taking = a.receiving && a.catchT < 0.4 && p.state !== 'throw'
    const toBall = inc ? Math.atan2(inc.x - p.x, -(inc.z - p.z)) : taking ? Math.atan2(-a.catchVel.x, a.catchVel.z) : null
    const turned = celeb || hide || a.coverUpT >= 0 || hurt || toBall !== null
    const face = celeb ? FACE_CAMERA : hide ? Math.atan2(hide.nx, -hide.nz) : hurt ? (a.fromBack ? Math.atan2(p.pushX, -p.pushZ) : Math.atan2(-p.pushX, p.pushZ)) : (toBall ?? f)
    if (turned) a.settle = 0.3
    a.dispFace += wrap(face - a.dispFace) * (turned || (a.settle > 0 && p.state !== 'throw') ? 1 - Math.exp(-dt * (celeb ? 5 : hurt || toBall !== null ? 18 : 14)) : 1)
    if (!hide && a.coverUpT > 0.3 && Math.abs(wrap(f - a.dispFace)) < 0.05 && a.coverUpT > 0.8) a.coverUpT = -1
    g.position.set(p.x, 0, p.z)
    g.rotation.y = -a.dispFace

    const charge = sim.chargeOf(p)
    // Anneau au sol : pulse en charge, éteint si éliminé
    if (ringMat.current) {
      ringMat.current.color.copy(placeColor).multiplyScalar(out ? 0.25 : 1.6 + (charge >= 0 ? charge * 2.5 : 0))
      ringMat.current.opacity = out ? 0.35 : 0.95
    }
    if (ring.current) ring.current.scale.setScalar(1 + (charge >= 0 ? Math.sin(t * 20) * 0.04 * charge : 0))
    // Halo d'attrape
    if (aura.current) {
      aura.current.visible = p.state === 'catch'
      aura.current.scale.setScalar(1 + Math.sin(t * 25) * 0.06)
    }
    // Traînée d'esquive : étirée selon la vitesse, puis qui s'efface en 0,2 s
    if (trail.current && trailMat.current) {
      const on = p.state === 'dash' || a.dashEnd < 0.2
      trail.current.visible = on
      if (on) {
        const len = 1 + Math.min(1.6, sp * 0.12)
        // Derrière le joueur, dans l'axe du dash
        const ang = Math.atan2(a.dashR, a.dashF)
        trail.current.rotation.y = -ang
        trail.current.position.set(-Math.sin(ang) * (0.35 + len * 0.7), 0.7, Math.cos(ang) * (0.35 + len * 0.7))
        trail.current.scale.set(1, 0.8, len)
        trailMat.current.opacity = p.state === 'dash' ? 0.28 : 0.28 * (1 - a.dashEnd / 0.2)
      }
    }
    // Bottes Éclair : éclair qui tourne au-dessus de la tête
    if (bolt.current) {
      bolt.current.visible = p.boots > 0
      bolt.current.rotation.y = t * 4
      bolt.current.position.y = 2.15 + Math.sin(t * 5) * 0.06
    }
    // Élimination : onde de choc au sol, à la couleur de la place
    if (shock.current && shockMat.current) {
      const on = out && a.outT < 0.7
      shock.current.visible = on
      if (on) {
        const k = a.outT / 0.7
        shock.current.scale.setScalar(0.6 + easeOut(k) * 3)
        shockMat.current.opacity = 0.9 * (1 - k)
      }
    }
    // Gagnant : anneau doré qui pulse
    if (crown.current) {
      crown.current.visible = celeb
      crown.current.scale.setScalar(1 + Math.sin(t * 6) * 0.08)
    }
    // Clignote pendant l'invulnérabilité
    if (bodyWrap.current) bodyWrap.current.visible = !(p.invuln > 0 && p.state !== 'dash' && Math.floor(t * 20) % 2 === 0)
    // Avant le corps (composant enfant, calculé sinon le premier) : il lit l'attrape et le choc de cette image, pas de la précédente
  }, -0.5)

  const placeholder = <PlaceholderBody idx={idx} accent={l.accent} trim={l.trim} anim={anim} launcher={launcher} />
  return (
    <group ref={root}>
      {/* Anneau néon au sol */}
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[0.55, 0.72, 48]} />
        <meshBasicMaterial ref={ringMat} transparent toneMapped={false} />
      </mesh>
      <mesh ref={aura} rotation-x={-Math.PI / 2} position-y={0.03} visible={false}>
        <ringGeometry args={[0.85, 1.0, 48]} />
        <meshBasicMaterial color="#6fd8a0" transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <mesh ref={shock} rotation-x={-Math.PI / 2} position-y={0.035} visible={false}>
        <ringGeometry args={[0.42, 0.55, 48]} />
        <meshBasicMaterial ref={shockMat} color={new THREE.Color(p0.color).multiplyScalar(2)} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={crown} rotation-x={-Math.PI / 2} position-y={0.04} visible={false}>
        <ringGeometry args={[0.85, 1.05, 48]} />
        <meshBasicMaterial color={new THREE.Color('#f7c548').multiplyScalar(2.2)} transparent opacity={0.9} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={trail} position={[0, 0.7, 0.9]} visible={false}>
        <boxGeometry args={[0.5, 1.2, 1.4]} />
        <meshBasicMaterial ref={trailMat} color={p0.color} transparent opacity={0.28} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={bolt} visible={false}>
        <octahedronGeometry args={[0.16]} />
        <meshBasicMaterial color="#f7c548" toneMapped={false} />
      </mesh>

      <group ref={bodyWrap}>
        {l.model ? (
          <Suspense fallback={placeholder}>
            <ModelBody idx={idx} launcher={launcher} anim={anim} />
          </Suspense>
        ) : (
          placeholder
        )}
      </group>
    </group>
  )
}

// ───────────────────────── Outils de pose ─────────────────────────

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const clamp01 = (k: number) => clamp(k, 0, 1)
const smooth = (k: number) => k * k * (3 - 2 * k)
const easeOut = (k: number) => 1 - (1 - k) * (1 - k)
/** Écart d'angle le plus court (les épaules passent par-dessus la tête : x va jusqu'à ~5,5 rad). */
const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d))

/** Debout, jambes légèrement écartées, bras le long du corps. */
const BASE: Pose = {
  y: 0,
  lean: 0.08,
  twist: 0,
  side: 0,
  hipL: -0.1,
  hipR: -0.1,
  hzL: 0.08,
  hzR: 0.08,
  kneeL: 0.2,
  kneeR: 0.2,
  ankL: 0,
  ankR: 0,
  L: [0, 0, 0.14, -0.35],
  R: [0, 0, -0.14, -0.35],
  head: 0,
  fall: 0,
  spin: 0,
  tilt: 0,
  pelvis: 0,
}
/** Pose complète à partir de la pose de base. */
const mk = (o: Partial<Pose>): Pose => ({ ...BASE, L: [...BASE.L], R: [...BASE.R], ...o })

function mixArm(a: Arm4, b: Arm4, k: number, elbowK = k): Arm4 {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], elbowK)]
}

const SCALARS = ['y', 'lean', 'twist', 'side', 'hipL', 'hipR', 'hzL', 'hzR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'head', 'fall', 'spin', 'tilt', 'pelvis'] as const

function mixPose(a: Pose, b: Pose, k: number): Pose {
  const out = mk({ L: mixArm(a.L, b.L, k), R: mixArm(a.R, b.R, k) })
  for (const key of SCALARS) out[key] = lerp(a[key], b[key], k)
  return out
}

/** Miroir gauche / droite d'une pose. */
function mirror(p: Pose): Pose {
  return mk({
    ...p,
    twist: -p.twist,
    side: -p.side,
    spin: -p.spin,
    pelvis: -p.pelvis,
    hipL: p.hipR,
    hipR: p.hipL,
    hzL: p.hzR,
    hzR: p.hzL,
    kneeL: p.kneeR,
    kneeR: p.kneeL,
    ankL: p.ankR,
    ankR: p.ankL,
    L: [p.R[0], -p.R[1], -p.R[2], p.R[3]],
    R: [p.L[0], -p.L[1], -p.L[2], p.L[3]],
  })
}

/** Rapproche la pose affichée de la pose voulue (`rate` par seconde ; Infinity = tout de suite). Épaules et tour par l'écart le plus court. */
function follow(cur: Pose, want: Pose, rate: number, dt: number) {
  const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt)
  for (const key of SCALARS) {
    if (key === 'spin') cur.spin += wrap(want.spin - cur.spin) * k
    else cur[key] += (want[key] - cur[key]) * k
  }
  for (const side of ['L', 'R'] as const) {
    const c = cur[side]
    const w = want[side]
    c[0] += wrap(w[0] - c[0]) * k
    for (let n = 1; n < 4; n++) c[n] += (w[n] - c[n]) * k
  }
}

/** Boucle de clés `[temps, pose]` sur `period` secondes, transitions adoucies. La dernière clé doit tomber sur `period`. */
function evalKeys(keys: [number, Pose][], period: number, T: number): Pose {
  const u = ((T % period) + period) % period
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i]
    const [t1, p1] = keys[i + 1]
    if (u <= t1) return mixPose(p0, p1, smooth(clamp01((u - t0) / Math.max(1e-3, t1 - t0))))
  }
  return keys[keys.length - 1][1]
}

// ───────────────────────── Locomotion ─────────────────────────

/** Repos : garde athlétique, genoux fléchis, poids qui passe d'une jambe à l'autre. */
const IDLE = (t: number): Pose =>
  mk({
    y: -0.03 + Math.sin(t * 3.1) * 0.01,
    lean: 0.16 + Math.sin(t * 1.7) * 0.02,
    twist: Math.sin(t * 0.9) * 0.05,
    side: Math.sin(t * 1.6) * 0.035,
    hipL: -0.28,
    hipR: -0.22,
    hzL: 0.13,
    hzR: 0.13,
    kneeL: 0.5,
    kneeR: 0.45,
    L: [-0.4, 0, 0.22, -1.25],
    R: [-0.4, 0, -0.22, -1.25],
  })

/** 8 clés réparties sur un cycle (u = 0, 1/8, … 7/8), bouclées. */
type K8 = readonly [number, number, number, number, number, number, number, number]

/** Valeur d'une table de 8 clés en u ∈ [0, 1) : Catmull-Rom cyclique (courbe douce, sans cassure aux clés). */
function cyc(k: K8, u: number) {
  const x = (((u % 1) + 1) % 1) * 8
  const i = Math.floor(x)
  const f = x - i
  const p0 = k[(i + 7) % 8]
  const p1 = k[i]
  const p2 = k[(i + 1) % 8]
  const p3 = k[(i + 2) % 8]
  return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
}

/**
 * Cycle d'une allure, pour la jambe gauche (la droite est décalée d'un demi-cycle) et le bras gauche
 * (qui suit la jambe gauche : en arrière quand elle est devant). Clés :
 * 0 contact (attaque du talon) · 1/8 amorti · 2/8 mi-appui · 3/8 poussée · 4/8 décollage de la pointe ·
 * 5/8 retour (talon vers les fesses) · 6/8 passage (genou qui monte) · 7/8 allongement de la jambe.
 * Bassin, buste et balancement latéral : clés sur le cycle entier (deux pas).
 */
interface Gait {
  hip: K8
  knee: K8
  ank: K8
  /** Épaule (> 0 : bras en arrière) et coude (< 0 : fléchi). */
  sh: K8
  el: K8
  y: K8
  /** Buste plié à la taille, et inclinaison du corps entier depuis les chevilles. */
  lean: number
  tilt: number
  /** Rebond du buste à chaque pas : il se plie à l'amorti, se redresse en phase aérienne. */
  push: number
  /** Flexion latérale du buste vers la jambe d'appui, au plus fort à l'amorti. */
  sway: number
  /** Rotation des épaules entraînée par le balancier des bras. */
  shoulders: number
  hz: number
  /** Rotation du bassin par rapport à l'écart des hanches. */
  pelvis: number
  /** Longueur d'un pas (m) : base + pente × vitesse (m/s). */
  step: [number, number]
  /**
   * Pas (m) pour lequel le pied d'appui reste fixe au sol avec ces clés (balayage de la hanche pendant
   * l'appui × longueur de jambe ÷ part du pas passée au sol). En dessous, l'amplitude de hanche est réduite.
   */
  geo: number
}

/** Marche (charge, attrape, départs) : appui de 0 à 5/8 (double appui), pas de phase aérienne. */
const WALK: Gait = {
  hip: [-0.45, -0.3, -0.13, 0.04, 0.2, 0.32, -0.05, -0.4],
  knee: [0.05, 0.2, 0.1, 0.05, 0.12, 0.45, 0.7, 0.2],
  ank: [0.2, 0, 0, -0.05, -0.15, -0.4, 0, 0.15],
  sh: [0.3, 0.22, 0.08, -0.08, -0.22, -0.28, -0.05, 0.22],
  el: [-0.3, -0.32, -0.38, -0.45, -0.55, -0.58, -0.45, -0.35],
  y: [-0.035, -0.02, 0, -0.015, -0.035, -0.02, 0, -0.015],
  lean: 0.04,
  tilt: 0.02,
  push: 0.03,
  sway: 0.05,
  shoulders: 0.3,
  hz: 0.06,
  pelvis: 0.25,
  step: [0.35, 0.18],
  geo: 0.6,
}
/**
 * Footing : appui court (contact → décollage vers 0,3), puis phase aérienne ; la jambe libre se replie
 * (talon vers les fesses), le genou monte, la jambe s'allonge puis revient sous le corps avant le contact.
 */
const JOG: Gait = {
  hip: [-0.6, -0.1, 0.45, 0.6, 0.35, -0.1, -0.55, -0.75],
  knee: [0.2, 0.5, 0.25, 0.55, 1.15, 1.35, 0.9, 0.35],
  ank: [0.15, -0.05, -0.45, -0.6, -0.35, 0, 0.15, 0.2],
  sh: [0.55, 0.15, -0.35, -0.55, -0.35, 0.05, 0.45, 0.6],
  el: [-1.2, -1.3, -1.5, -1.6, -1.5, -1.35, -1.2, -1.15],
  y: [-0.03, -0.065, -0.02, 0.02, -0.03, -0.065, -0.02, 0.02],
  lean: 0.07,
  tilt: 0.07,
  push: 0.06,
  sway: 0.05,
  shoulders: 0.42,
  hz: 0.04,
  pelvis: 0.28,
  step: [0.55, 0.18],
  geo: 1.53,
}
/** Sprint : grands balayages, talon aux fesses, genou haut, bras amples, corps plus incliné. */
const SPRINT: Gait = {
  hip: [-0.65, -0.1, 0.55, 0.75, 0.4, -0.2, -0.8, -0.95],
  knee: [0.25, 0.55, 0.25, 0.7, 1.6, 1.85, 1.2, 0.4],
  ank: [0.1, -0.1, -0.55, -0.7, -0.4, 0, 0.2, 0.2],
  sh: [0.8, 0.2, -0.5, -0.8, -0.5, 0.1, 0.65, 0.85],
  el: [-1.45, -1.5, -1.65, -1.75, -1.65, -1.55, -1.45, -1.4],
  y: [-0.03, -0.085, -0.025, 0.035, -0.03, -0.085, -0.025, 0.035],
  lean: 0.12,
  tilt: 0.13,
  push: 0.07,
  sway: 0.04,
  shoulders: 0.45,
  hz: 0.03,
  pelvis: 0.22,
  step: [0.6, 0.22],
  geo: 1.87,
}
/** Recul : appuis sur la pointe, petits pas vers l'arrière, bras en garde. */
const BACK: Gait = {
  hip: [0.15, 0.05, -0.1, -0.3, -0.4, -0.3, 0, 0.15],
  knee: [0.3, 0.45, 0.4, 0.35, 0.6, 0.85, 0.6, 0.35],
  ank: [-0.3, -0.15, 0, 0.05, -0.1, -0.25, -0.2, -0.3],
  sh: [-0.3, -0.35, -0.42, -0.5, -0.55, -0.5, -0.42, -0.35],
  el: [-1.3, -1.3, -1.32, -1.35, -1.38, -1.35, -1.32, -1.3],
  y: [-0.06, -0.08, -0.065, -0.05, -0.06, -0.08, -0.065, -0.05],
  lean: 0,
  tilt: -0.02,
  push: 0.02,
  sway: 0.03,
  shoulders: 0.15,
  hz: 0.1,
  pelvis: 0.15,
  step: [0.3, 0.12],
  geo: 0.55,
}

/**
 * Cadence : longueur de pas de chaque allure à cette vitesse, mélange marche → footing → sprint, et
 * amplitude de hanche qui garde le pied d'appui fixe au sol (pas de patinage, pas de jambes qui moulinent).
 */
function strides(sp: number) {
  const s = clamp01(sp / 5.5)
  const toJog = smooth(clamp01((s - 0.2) / 0.2))
  const toSprint = smooth(clamp01((s - 0.8) / 0.25))
  const stepOf = (g: Gait) => g.step[0] + g.step[1] * sp
  const amp = (g: Gait) => clamp(stepOf(g) / g.geo, 0.45, 1.25)
  return { s, toJog, toSprint, run: lerp(lerp(stepOf(WALK), stepOf(JOG), toJog), stepOf(SPRINT), toSprint), back: stepOf(BACK), amp }
}

/** Longueur du pas en cours (m) selon la direction du déplacement dans le repère du corps. */
function stepLength(sp: number, fwd: number, right: number) {
  const st = strides(sp)
  const inv = sp > 0.05 ? 1 / sp : 0
  const wf = Math.max(0, fwd) * inv
  const wb = Math.max(0, -fwd) * inv
  const ws = Math.abs(right) * inv
  const ahead = wf + wb > 0 ? lerp(st.run, st.back, wb / (wf + wb)) : st.back
  return lerp(ahead, 0.5, ws / (wf + wb + ws || 1))
}

/** Valeurs d'une allure en u (jambes, bras, bassin), amplitudes de hanche et de bras multipliées par `amp`. */
function gaitAt(g: Gait, u: number, amp = 1) {
  const v = (k: K8, w: number) => cyc(k, u + w)
  const hipL = v(g.hip, 0) * amp
  const hipR = v(g.hip, 0.5) * amp
  return {
    hipL,
    hipR,
    kneeL: v(g.knee, 0),
    kneeR: v(g.knee, 0.5),
    ankL: v(g.ank, 0),
    ankR: v(g.ank, 0.5),
    shL: v(g.sh, 0) * amp,
    shR: v(g.sh, 0.5) * amp,
    elL: v(g.el, 0),
    elR: v(g.el, 0.5),
    y: v(g.y, 0),
    // Rebond : le buste se plie à l'amorti de chaque pas, se redresse en l'air
    lean: g.lean + g.push * cyc([0, 1, 0.3, -0.6, 0, 1, 0.3, -0.6], u),
    tilt: g.tilt,
    // Flexion vers la jambe d'appui (gauche sur la première moitié), au plus fort à l'amorti
    side: g.sway * cyc([0.3, 1, 0.6, 0, -0.3, -1, -0.6, 0], u),
    // Épaules entraînées par les bras, avec un léger retard (le haut du corps suit)
    twist: ((v(g.sh, -0.03) - v(g.sh, 0.47)) / 2) * amp * g.shoulders,
    hz: g.hz,
    // Le bassin suit la jambe qui avance (hanche gauche devant quand la jambe gauche est devant)
    pelvis: ((hipL - hipR) / 2) * g.pelvis,
  }
}
type GaitVal = ReturnType<typeof gaitAt>

function mixGait(a: GaitVal, b: GaitVal, k: number): GaitVal {
  const out = { ...a }
  for (const key of Object.keys(a) as (keyof GaitVal)[]) out[key] = lerp(a[key], b[key], k)
  return out
}

/** Pose d'une allure : bassin qui suit les jambes, épaules à l'opposé (torsion), bras coudes fléchis. */
function gaitPose(g: GaitVal, armZ: number): Pose {
  return mk({
    y: g.y,
    lean: g.lean,
    tilt: g.tilt,
    pelvis: g.pelvis,
    twist: g.twist,
    side: g.side,
    hipL: g.hipL,
    hipR: g.hipR,
    hzL: g.hz,
    hzR: g.hz,
    kneeL: g.kneeL,
    kneeR: g.kneeR,
    ankL: g.ankL,
    ankR: g.ankR,
    // Les bras croisent un peu devant le corps quand ils passent devant
    L: [g.shL, 0, armZ - 0.18 * Math.max(0, -g.shL), g.elL],
    R: [g.shR, 0, -armZ + 0.18 * Math.max(0, -g.shR), g.elR],
  })
}

/** Pas chassés (deux pas par cycle) : la jambe d'appel s'écarte, l'autre pousse puis la rejoint, petit rebond. */
const SHUFFLE = {
  lead: [0.1, 0.28, 0.42, 0.3, 0.1, 0.28, 0.42, 0.3] as K8,
  trail: [0.12, 0.1, 0.18, 0.3, 0.12, 0.1, 0.18, 0.3] as K8,
  trailAnk: [0, -0.05, -0.2, -0.1, 0, -0.05, -0.2, -0.1] as K8,
  knee: [0.62, 0.5, 0.45, 0.55, 0.62, 0.5, 0.45, 0.55] as K8,
  y: [-0.1, -0.08, -0.05, -0.08, -0.1, -0.08, -0.05, -0.08] as K8,
}

/**
 * Locomotion selon la vitesse dans le repère du corps : course (marche, footing, sprint selon la vitesse),
 * recul et pas chassés, chacun en cycle de 8 poses clés ; mélangés par direction, puis fondus avec la garde
 * au repos. Inclinaisons : penché à l'accélération, en arrière au freinage, dans le virage.
 */
function locomotion(p: SimPlayer, a: Anim, t: number): Pose {
  const f = p.face
  const fwd = p.vx * Math.sin(f) - p.vz * Math.cos(f)
  const right = p.vx * Math.cos(f) + p.vz * Math.sin(f)
  const sp = Math.hypot(p.vx, p.vz)
  const s = clamp01(sp / 5.5)
  const idle = IDLE(t)
  const moving = clamp01(sp / 1.2)
  if (moving < 0.01) return idle
  // Phase du cycle (deux pas), avancée selon la distance parcourue
  const u = a.run / (Math.PI * 2)

  // Course : marche → footing → sprint selon la vitesse, amplitude calée sur la longueur du pas
  const st = strides(sp)
  const walk = gaitAt(WALK, u, st.amp(WALK))
  const jog = gaitAt(JOG, u, st.amp(JOG))
  const sprint = gaitAt(SPRINT, u, st.amp(SPRINT))
  const run = gaitPose(mixGait(mixGait(walk, jog, st.toJog), sprint, st.toSprint), 0.12)

  // Recul : petits pas
  const back = gaitPose(gaitAt(BACK, u, st.amp(BACK)), 0.2)

  // Pas chassés : jambe d'appel du côté du déplacement, buste penché vers le côté
  const dir = Math.sign(right) || 1
  const k = 0.6 + 0.6 * s
  const lead = cyc(SHUFFLE.lead, u) * k
  const trail = cyc(SHUFFLE.trail, u) * k
  const trailAnk = cyc(SHUFFLE.trailAnk, u)
  const knee = cyc(SHUFFLE.knee, u)
  const lateral = mk({
    y: cyc(SHUFFLE.y, u),
    lean: 0.18,
    side: -dir * 0.12,
    hipL: -0.3,
    hipR: -0.3,
    hzL: dir < 0 ? lead : trail,
    hzR: dir > 0 ? lead : trail,
    kneeL: knee,
    kneeR: knee,
    ankL: dir < 0 ? 0 : trailAnk,
    ankR: dir > 0 ? 0 : trailAnk,
    L: [-0.5, 0, 0.35, -1.2],
    R: [-0.5, 0, -0.35, -1.2],
  })

  const inv = 1 / sp
  const wf = Math.max(0, fwd) * inv
  const wb = Math.max(0, -fwd) * inv
  const ws = Math.abs(right) * inv
  let loco = wf + wb > 0 ? mixPose(run, back, wb / (wf + wb)) : back
  loco = mixPose(loco, lateral, ws / (wf + wb + ws || 1))
  const pose = mixPose(idle, loco, moving)
  // Accélération : tout le corps bascule vers l'avant (en arrière au freinage), un peu de buste en plus
  pose.tilt += clamp(a.acc * 0.022, -0.15, 0.15)
  pose.lean += clamp(a.acc * 0.012, -0.12, 0.1)
  pose.side += clamp(-a.turn * sp * 0.02, -0.25, 0.25)
  return pose
}

/** Facteur d'écrasement de la foulée (léger, à chaque appui). */
function strideOf(p: SimPlayer) {
  return p.state === 'move' ? clamp01(Math.hypot(p.vx, p.vz) / 5.5) : 0
}

// ───────────────────────── Esquive ─────────────────────────

/** Fente latérale vers la droite : jambe d'appel écartée et fléchie, l'autre tendue, buste penché du côté. */
const LUNGE_R = mk({
  y: -0.2,
  lean: 0.2,
  side: -0.32,
  hipR: -0.35,
  kneeR: 0.95,
  hzR: 0.6,
  hipL: -0.05,
  kneeL: 0.08,
  hzL: 0.28,
  R: [-0.3, 0, -0.95, -0.5],
  L: [-1.0, 0, 0.15, -1.1],
  head: 0.1,
})
/** Fente avant explosive : bas, jambe avant fléchie, jambe arrière qui pousse, bras opposés. */
const LUNGE_F = mk({
  y: -0.18,
  lean: 0.55,
  hipL: -0.9,
  kneeL: 1.0,
  hipR: 0.4,
  kneeR: 0.3,
  hzL: 0.06,
  hzR: 0.06,
  L: [0.6, 0, 0.15, -1.3],
  R: [-1.0, 0, -0.15, -1.4],
  head: -0.25,
})
/** Bond arrière : pieds joints, genoux fléchis, bras devant pour l'équilibre. */
const HOP_B = mk({
  y: 0.06,
  lean: -0.12,
  hipL: -0.45,
  hipR: -0.45,
  kneeL: 0.65,
  kneeR: 0.65,
  hzL: 0.12,
  hzR: 0.12,
  L: [-1.0, 0, 0.25, -0.5],
  R: [-1.0, 0, -0.25, -0.5],
  head: 0.1,
})
/** Réception après l'esquive : on amortit. */
const LAND = mk({
  y: -0.12,
  lean: 0.3,
  hipL: -0.5,
  hipR: -0.45,
  kneeL: 0.8,
  kneeR: 0.75,
  hzL: 0.16,
  hzR: 0.16,
  L: [-0.5, 0, 0.45, -0.9],
  R: [-0.5, 0, -0.45, -0.9],
})

function dodgePose(df: number, dr: number): Pose {
  const lunge = dr >= 0 ? LUNGE_R : mirror(LUNGE_R)
  const ws = Math.abs(dr)
  const wl = Math.max(0, df)
  const wb = Math.max(0, -df)
  const ahead = wl >= wb ? LUNGE_F : HOP_B
  return mixPose(ahead, lunge, ws / (ws + Math.max(wl, wb) || 1))
}

// ───────────────────────── Chute (élimination) ─────────────────────────

/** Choc : buste et tête projetés en arrière, bras qui partent vers le haut et l'extérieur. */
const IMPACT = mk({ lean: -0.45, twist: 0.15, hipL: -0.1, hipR: -0.1, kneeL: 0.3, kneeR: 0.3, hzL: 0.1, hzR: 0.1, L: [-2.2, 0, 0.9, -0.4], R: [-2.2, 0, -0.9, -0.4], head: -0.5 })
/** Les genoux cèdent pendant la bascule. */
const BUCKLE = mk({ y: -0.22, lean: -0.2, hipL: -0.7, hipR: -0.6, kneeL: 1.3, kneeR: 1.2, hzL: 0.15, hzR: 0.12, L: [-1.6, 0, 1.1, -0.3], R: [-1.6, 0, -1.1, -0.3], head: -0.3 })
/** Au sol : membres relâchés, écartés. */
const LIE = mk({ y: 0.15, lean: 0, twist: 0.1, hipL: -0.3, hipR: -0.05, kneeL: 0.4, kneeR: 0.15, hzL: 0.3, hzR: 0.18, L: [-0.2, 0, 1.35, -0.3], R: [-0.5, 0, -1.2, -0.6], head: 0.25 })

function deathPose(T: number): Pose {
  if (T < 0.12) return IMPACT
  if (T < 0.47) return mixPose(BUCKLE, LIE, smooth((T - 0.12) / 0.35))
  return LIE
}

/** Bascule du corps (rad) depuis l'élimination : léger recul au choc, chute accélérée, petit rebond au sol. */
function deathFall(T: number) {
  if (T < 0.12) return 0.15 * (T / 0.12)
  if (T < 0.47) {
    const k = (T - 0.12) / 0.35
    return 0.15 + 1.3 * k * k
  }
  if (T < 0.62) return 1.45 - 0.1 * Math.sin((Math.PI * (T - 0.47)) / 0.15)
  return 1.45
}

// ───────────────────────── Célébrations ─────────────────────────

const UP_L: Arm4 = [-2.95, 0, 0.45, -0.1]
const UP_R: Arm4 = [-2.95, 0, -0.45, -0.1]
const BICEPS_L: Arm4 = [-1.57, 0, 1.45, -1.7]
const BICEPS_R: Arm4 = [-1.57, 0, -1.45, -1.7]
const CROUCH: Partial<Pose> = { y: -0.1, lean: 0.2, hipL: -0.4, hipR: -0.4, kneeL: 0.6, kneeR: 0.6 }

/** Blaze : fist pumps, puis saut bras en V et rugissement. */
function blazeKeys(): [number, Pose][] {
  const down = mk({ ...CROUCH, R: [-0.9, 0, -0.3, -2.0], L: [-0.7, 0, 0.2, -2.1] })
  const up = mk({ lean: -0.05, R: [-2.9, 0, -0.25, -0.15], L: [-0.7, 0, 0.2, -2.1], head: -0.2 })
  const gather = mk({ ...CROUCH, y: -0.14, R: [-0.9, 0, -0.3, -2.0], L: [-0.9, 0, 0.3, -2.0] })
  const jump = mk({ y: 0.3, lean: -0.25, hipL: -0.5, hipR: -0.5, kneeL: 0.5, kneeR: 0.5, L: UP_L, R: UP_R, head: -0.45 })
  const roar = mk({ ...CROUCH, lean: -0.2, hzL: 0.22, hzR: 0.22, L: UP_L, R: UP_R, head: -0.35 })
  return [
    [0, down],
    [0.3, up],
    [0.6, down],
    [0.9, up],
    [1.2, gather],
    [1.55, jump],
    [1.9, roar],
    [2.4, down],
  ]
}

/** Vortex : tour complet bras écartés, puis doigt pointé vers le public. */
function vortexKeys(): [number, Pose][] {
  const T = Math.PI * 2
  const arms = { L: [0, 0, 1.5, -0.1] as Arm4, R: [0, 0, -1.5, -0.1] as Arm4 }
  const point = { R: [-2.1, 0, -0.25, 0] as Arm4, L: [0.35, 0, 0.75, -1.8] as Arm4, side: -0.08, twist: 0.25, head: -0.15 }
  return [
    [0, mk({ ...arms })],
    [0.25, mk({ ...arms, y: 0.05 })],
    [0.95, mk({ ...arms, y: 0.08, lean: -0.05, side: 0.1, spin: T })],
    [1.25, mk({ ...point, spin: T })],
    [1.6, mk({ ...point, y: -0.04, kneeL: 0.4, kneeR: 0.4, spin: T })],
    [1.95, mk({ ...point, spin: T })],
    [2.6, mk({ ...arms, spin: T })],
  ]
}

/** Spark : sauts en étoile et saut groupé. */
function sparkKeys(): [number, Pose][] {
  const crouch = mk({ ...CROUCH, y: -0.12, kneeL: 0.75, kneeR: 0.75, hipL: -0.5, hipR: -0.5, L: [-0.4, 0, 0.1, -0.5], R: [-0.4, 0, -0.1, -0.5] })
  const star = mk({ y: 0.38, hzL: 0.45, hzR: 0.45, hipL: 0, hipR: 0, kneeL: 0.1, kneeR: 0.1, L: [-2.6, 0, 0.9, 0], R: [-2.6, 0, -0.9, 0], head: -0.3 })
  const land = mk({ ...CROUCH, y: -0.1, kneeL: 0.65, kneeR: 0.65 })
  const tuck = mk({ y: 0.3, hipL: -0.8, hipR: -0.8, kneeL: 1.0, kneeR: 1.0, L: UP_L, R: UP_R, head: -0.25 })
  return [
    [0, crouch],
    [0.35, star],
    [0.65, land],
    [0.8, crouch],
    [1.15, tuck],
    [1.45, land],
    [1.6, crouch],
  ]
}

/** Tank : double biceps, frappes sur la poitrine, piétinement. */
function tankKeys(): [number, Pose][] {
  const wide = { hzL: 0.25, hzR: 0.25, kneeL: 0.4, kneeR: 0.4, hipL: -0.3, hipR: -0.3, y: -0.08 }
  const beatL = { L: [-0.6, 0, 0.25, -2.3] as Arm4, R: [-0.9, 0, -0.2, -1.9] as Arm4, twist: 0.15 }
  const beatR = { R: [-0.6, 0, -0.25, -2.3] as Arm4, L: [-0.9, 0, 0.2, -1.9] as Arm4, twist: -0.15 }
  const flex = mk({ ...wide, lean: 0.05, L: BICEPS_L, R: BICEPS_R })
  return [
    [0, flex],
    [0.5, mk({ ...wide, y: -0.1, kneeL: 0.5, kneeR: 0.5, lean: 0.15, side: 0.05, L: BICEPS_L, R: BICEPS_R })],
    [0.9, mk({ ...wide, ...beatL })],
    [1.15, mk({ ...wide, ...beatR })],
    [1.4, mk({ ...wide, ...beatL })],
    [1.65, mk({ ...wide, ...beatR })],
    [2.0, mk({ ...wide, y: 0, hipL: -0.95, kneeL: 1.3, side: -0.1, L: BICEPS_L, R: BICEPS_R })],
    [2.3, mk({ ...wide, y: -0.12, hipL: -0.2, kneeL: 0.4, L: BICEPS_L, R: BICEPS_R })],
    [2.8, flex],
  ]
}

const CELEBRATIONS: Record<LauncherId, { period: number; keys: [number, Pose][] }> = {
  blaze: { period: 2.4, keys: blazeKeys() },
  vortex: { period: 2.6, keys: vortexKeys() },
  spark: { period: 1.6, keys: sparkKeys() },
  tank: { period: 2.8, keys: tankKeys() },
}

/** Perdant encore debout à la fin : mains sur les genoux, essoufflé. */
const TIRED = (t: number): Pose =>
  mk({
    y: -0.1 + Math.sin(t * 5) * 0.01,
    lean: 0.75 + Math.sin(t * 5) * 0.04,
    hipL: -0.55,
    hipR: -0.55,
    hzL: 0.15,
    hzR: 0.15,
    kneeL: 0.55,
    kneeR: 0.55,
    L: [-0.75, 0, 0.15, -0.35],
    R: [-0.75, 0, -0.15, -0.35],
    head: -0.5,
  })

// ───────────────────────── Lancer et attrape ─────────────────────────

/*
 * Lancer par-dessus l'épaule, bras droit. L'épaule tourne vers l'arrière puis par-dessus la tête :
 * x = 2,45 (armé, gant derrière la tête) → 4,45 (départ, bras devant un peu au-dessus de l'horizontale)
 * → 5,45 (accompagnement, bras devant vers le bas, en travers du corps).
 * Poids sur la jambe arrière à l'armé, transféré sur la jambe avant au départ ; les hanches et le buste
 * tournent avant le bras, le coude se déplie en dernier (fouetté).
 */
const COCK = (c: number): Pose =>
  mk({
    y: -0.04,
    lean: -0.06,
    twist: -0.7 - 0.2 * c,
    side: -0.06,
    hipL: -0.45,
    hipR: 0.25,
    hzL: 0.12,
    hzR: 0.1,
    kneeL: 0.25,
    kneeR: 0.45 + 0.1 * c,
    L: [-1.45, 0, 0.2, -0.15],
    R: [2.45 + 0.25 * c, 0, -0.45, -1.35],
  })
const RELEASE = mk({
  y: -0.07,
  lean: 0.28,
  twist: 0.35,
  side: 0.04,
  hipL: -0.35,
  hipR: 0.4,
  hzL: 0.12,
  hzR: 0.1,
  kneeL: 0.45,
  kneeR: 0.3,
  L: [-0.35, 0, 0.12, -1.4],
  R: [4.45, 0, -0.2, -0.12],
})
const FOLLOW = mk({
  y: -0.06,
  lean: 0.5,
  twist: 0.6,
  side: 0.06,
  hipL: -0.25,
  hipR: -0.05,
  hzL: 0.12,
  hzR: 0.1,
  kneeL: 0.55,
  kneeR: 0.65,
  L: [0.25, 0, 0.18, -1.0],
  R: [5.45, 0, 0.4, -0.45],
})

/** Fouetté (k de 0 à 1, de l'armé au départ) : hanches et buste d'abord, épaule ensuite, coude en dernier. */
function whip(c: number, k: number): Pose {
  const from = COCK(c)
  const p = mixPose(from, RELEASE, smooth(k))
  p.twist = lerp(from.twist, RELEASE.twist, easeOut(k))
  p.hipL = lerp(from.hipL, RELEASE.hipL, easeOut(k))
  p.hipR = lerp(from.hipR, RELEASE.hipR, easeOut(k))
  p.R = mixArm(from.R, RELEASE.R, smooth(k), Math.pow(k, 2.5))
  p.L = mixArm(from.L, RELEASE.L, easeOut(k))
  return p
}

/*
 * Attrape : garde basse (genoux fléchis, buste en avant, bras devant écartés, mains ouvertes), puis réception :
 * les avant-bras se referment sur la balle contre le ventre, le buste encaisse et recule, puis la balle
 * passe dans la main droite.
 */
const READY = (t: number): Pose =>
  mk({
    y: -0.1,
    lean: 0.32,
    side: Math.sin(t * 7) * 0.02,
    hipL: -0.42,
    hipR: -0.42,
    hzL: 0.16,
    hzR: 0.16,
    kneeL: 0.75,
    kneeR: 0.75,
    L: [-1.2, 0, 0.3, -0.4],
    R: [-1.2, 0, -0.3, -0.4],
    head: -0.08,
  })
const ABSORB = mk({
  y: -0.12,
  lean: 0.02,
  hipL: -0.3,
  hipR: 0.12,
  hzL: 0.14,
  hzR: 0.12,
  kneeL: 0.55,
  kneeR: 0.65,
  L: [-0.6, 0, -0.12, -1.95],
  R: [-0.6, 0, 0.12, -1.95],
  head: 0.22,
})
/** Durée de la réception (la balle reste entre les deux mains). */
const ABSORB_T = 0.12
/** Réception d'une attrape : balle entre les deux mains, geste du gardien (clip `catch`). */
const RECEIVE_T = CATCH_CLIP.receive

// ───────────────────────── Pose voulue ─────────────────────────

/**
 * Pose voulue pour l'image en cours, et vitesse à laquelle la pose affichée la rejoint.
 * Commune au modèle glTF et à la silhouette provisoire.
 */
function targetPose(sim: DodgeSim, p: SimPlayer, a: Anim, t: number, launcher: LauncherId): { pose: Pose; rate: number } {
  if (p.state === 'out') return { pose: deathPose(a.outT), rate: a.outT < 0.5 ? 30 : 8 }

  // Fin de manche / de partie : le gagnant célèbre, les autres soufflent
  if (celebrating(sim, p)) {
    const c = CELEBRATIONS[launcher]
    return { pose: evalKeys(c.keys, c.period, sim.phaseT), rate: 18 }
  }
  if ((sim.phase === 'roundEnd' || sim.phase === 'matchEnd') && p.state !== 'down') return { pose: TIRED(t), rate: 5 }

  const hitWobble = a.hitT < 0.4 ? Math.sin(a.hitT * 40) * (0.4 - a.hitT) : 0
  // Touché : le buste part en arrière, la tête suit, puis tout revient
  const hitPush = a.hitT < 0.35 ? (1 - a.hitT / 0.35) ** 2 : 0

  const base = locomotion(p, a, t)
  base.lean -= hitWobble * 0.6 + hitPush * 0.55
  base.head -= hitPush * 0.45
  // Balle tenue : calée dans la main droite, avant-bras vers l'avant
  if (p.ball >= 0) base.R = [-0.45 + 0.15 * Math.sin(a.run) * strideOf(p), 0, -0.22, -1.45]

  // Fauché : chute sur le dos (0,15 s), au sol, puis relevé par un passage à genoux (0,2 s)
  if (p.state === 'down') {
    const T = p.stateT
    const up = DODGE.downTime - 0.2
    const flat = mk({ y: 0.12, lean: -0.1, hipL: -0.5, hipR: -0.2, hzL: 0.2, hzR: 0.15, kneeL: 0.5, kneeR: 0.3, L: [-0.4, 0, 1.25, -0.2], R: [-0.4, 0, -1.25, -0.2], head: 0.3, fall: 1.3 })
    if (p.ball >= 0) flat.R = [-0.9, 0, -0.4, -1.2]
    if (T < 0.15) return { pose: flat, rate: 30 }
    if (T < up) return { pose: flat, rate: 14 }
    // À genoux : bassin bas, buste en avant
    const knees = mk({ y: -0.42, lean: 0.35, hipL: -1.3, hipR: -0.3, kneeL: 1.4, kneeR: 1.9, L: base.L, R: base.R })
    return { pose: T < up + 0.1 ? knees : base, rate: 24 }
  }
  // Lutte : bras tendus vers la balle disputée, buste qui tire en arrière au rythme de l'effort
  if (p.state === 'struggle') {
    const tug = Math.sin(t * 15)
    return {
      pose: mk({
        y: -0.1,
        lean: -0.22 + tug * 0.08,
        twist: tug * 0.06,
        side: Math.sin(t * 7) * 0.06,
        hipL: -0.55,
        hipR: 0.25,
        hzL: 0.15,
        hzR: 0.12,
        kneeL: 0.7,
        kneeR: 0.45,
        L: [-1.4, 0, -0.08, -0.25 + tug * 0.1],
        R: [-1.4, 0, 0.08, -0.25 - tug * 0.1],
        head: 0.1,
      }),
      rate: 20,
    }
  }

  if (p.state === 'stun') {
    base.side = Math.sin(t * 9) * 0.15
    base.lean -= 0.2
    base.y -= 0.06
    base.L[2] += 0.6
    base.R[2] -= 0.6
    return { pose: base, rate: 20 }
  }
  // Esquive : fente selon sa direction, puis réception
  if (p.state === 'dash') return { pose: dodgePose(a.dashF, a.dashR), rate: 28 }
  if (a.dashEnd < 0.15 && (p.state === 'idle' || p.state === 'move' || p.state === 'recover')) return { pose: LAND, rate: 20 }

  // Lancer et charge : le geste vient des clips (launcherClips) ; en course, ces poses codées ne servent qu'aux jambes,
  // qui gardent la foulée
  const moving = Math.hypot(p.vx, p.vz) > 0.5
  const runLegs = (pose: Pose): Pose => {
    if (!moving) return pose
    for (const k of ['y', 'hipL', 'hipR', 'hzL', 'hzR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'pelvis', 'tilt'] as const) pose[k] = base[k]
    return pose
  }
  if (p.state === 'throw') {
    const c = Math.max(0, p.throwCharge)
    if (a.releaseT < a.throwT) {
      // Balle partie : accompagnement, puis tenue de la fin du geste
      if (a.releaseT < 0.15) return { pose: runLegs(mixPose(RELEASE, FOLLOW, easeOut(a.releaseT / 0.15))), rate: Infinity }
      return { pose: runLegs({ ...FOLLOW }), rate: 12 }
    }
    const whipStart = Math.max(0, a.windup - DODGE.throwWhip)
    // Armé rapide (tir sans charge), puis fouetté jusqu'au départ de la balle
    if (a.throwT < whipStart) return { pose: runLegs(COCK(c)), rate: 45 }
    return { pose: runLegs(whip(c, clamp01((a.throwT - whipStart) / Math.max(0.001, a.windup - whipStart)))), rate: Infinity }
  }
  const charge = Math.max(sim.chargeOf(p), sim.footChargeOf(p))
  if (charge >= 0) {
    // Charge : le bras s'arme derrière la tête, le poids recule ; les jambes continuent de marcher
    const pose = COCK(charge)
    pose.y += base.y * 0.5
    pose.hipL = lerp(pose.hipL, base.hipL, 0.6)
    pose.hipR = lerp(pose.hipR, base.hipR, 0.6)
    pose.kneeL = lerp(pose.kneeL, base.kneeL, 0.6)
    pose.kneeR = lerp(pose.kneeR, base.kneeR, 0.6)
    return { pose: runLegs(pose), rate: 16 }
  }

  // Attrape
  if (p.state === 'catch') return { pose: runLegs(READY(t)), rate: 22 }
  if (p.ball >= 0 && a.catchT < RECEIVE_T) {
    if (a.catchT < ABSORB_T) {
      // Choc : les bras se referment, le buste encaisse (recul bref au milieu)
      const k = easeOut(a.catchT / ABSORB_T)
      const pose = mixPose(READY(t), ABSORB, k)
      pose.lean -= Math.sin(Math.PI * k) * 0.2
      return { pose: runLegs(pose), rate: Infinity }
    }
    return { pose: runLegs({ ...ABSORB }), rate: 30 }
  }
  // Attrape ratée (recover) et fin de réception : les bras retombent en douceur
  // En mouvement, la pose rejoint vite les clés du cycle (le lissage n'écrase pas les extrêmes)
  return { pose: base, rate: p.state === 'recover' || a.catchT < RECEIVE_T + 0.25 || a.releaseT < 0.6 ? 9 : p.state === 'move' ? 28 : 16 }
}

/** Bascule du corps et sa direction (repère du corps : avant, droite). */
function fallOf(p: SimPlayer, a: Anim, P: Pose) {
  if (p.state === 'out') return { amt: deathFall(a.outT), f: a.fallF, r: a.fallR }
  return { amt: P.fall, f: -1, r: 0 }
}

const at = new THREE.Vector3()
const away = new THREE.Vector3()
/** Paume posée sur une balle, du côté `away` (monde, depuis son centre), doigts refermés dessus. */
function palmOn(rig: LauncherRig, side: 'L' | 'R', ball: THREE.Vector3, r: number, k: number) {
  away.normalize()
  layPalm(rig, side, at.copy(ball).addScaledVector(away, r).clone(), away.clone(), 0.004, k)
  gripBall(rig.hands[side], ball, r, 0.35 * k)
}
/**
 * Les deux mains de chaque côté d'une balle (`c`, `s` : cosinus et sinus du cap affiché). `up` et `back` : mains vers le dessus et
 * vers soi, pour laisser la place à celles de l'autre.
 */
function bothHands(rig: LauncherRig, ball: THREE.Vector3, r: number, c: number, s: number, k: number, up = 0, back = 0.35) {
  if (k <= 0.001) return
  for (const side of ['L', 'R'] as const) {
    const q = side === 'R' ? 1 : -1
    away.set(c * q - s * back, up, s * q + c * back)
    palmOn(rig, side, ball, r, k)
  }
}
/** La main droite sur le dessus d'une balle. */
function oneHand(rig: LauncherRig, ball: THREE.Vector3, r: number, k: number) {
  if (k <= 0.001) return
  // Du côté de l'épaule : le poignet ne se casse pas
  rig.armR.sh.getWorldPosition(away).sub(ball).normalize()
  away.y += 0.5
  palmOn(rig, 'R', ball, r, k)
}

/** Modèles présents dans chaque partie, pour les contacts entre joueurs. */
const RIGS = new WeakMap<DodgeSim, Map<number, LauncherRig>>()
const NEAR = 1.6
/** Lutte, fauchage, joueurs qui se frôlent : aucune main ne reste sous la peau d'un autre. À monter une fois par partie. */
export function DodgeContacts() {
  const { sim } = useDodge()
  useFrame((_, rawDt) => {
    const rigs = RIGS.get(sim)
    if (!rigs) return
    const dt = Math.min(rawDt, 0.05)
    for (const [i, rig] of rigs) {
      const p = sim.players[i]
      if (!p || p.gone) continue
      let near: LauncherRig | null = null
      let least = NEAR
      for (const [j, o] of rigs) {
        const q = sim.players[j]
        const d = j === i || !q || q.gone ? Infinity : Math.hypot(q.x - p.x, q.z - p.z)
        if (d < least) {
          least = d
          near = o
        }
      }
      if (near) {
        if (p.state === 'struggle') clearArms(rig, near, dt, (n) => !/^(sh|el|hand)/.test(n))
        surfaceHands(rig, near, dt, p.ball >= 0 && p.state !== 'struggle' ? 'L' : undefined)
      } else for (const s of ['L', 'R'] as const) rig.out[s].set(0, 0, 0)
    }
  }, -0.3)
  return null
}
/** Balle au sol à portée de ramassage (même règle que la simulation), ou null. */
const nearestGround = (sim: DodgeSim, p: SimPlayer) => sim.balls.find((b) => b.state === 'ground' && Math.hypot(b.x - p.x, b.z - p.z) < DODGE.pickupRadius) ?? null

/**
 * Corps glTF. Le modèle regarde vers +z : on le retourne pour qu'il regarde vers -z, la face du joueur
 * (rotation.y = -face sur le groupe parent). Sa main droite est donc du côté où le moteur tient la balle.
 */
function ModelBody({ idx, launcher, anim }: { idx: number; launcher: LauncherId; anim: RefObject<Anim> }) {
  const { sim, hands, drawn } = useDodge()
  const rig = useLauncherRig(launcher)
  const clips = useClipPlayer(launcher, rig)
  const wrapRef = useRef<THREE.Group>(null)
  const palm = useMemo(() => new THREE.Vector3(), [])
  const palmL = useMemo(() => new THREE.Vector3(), [])
  const shown = useMemo(() => new THREE.Vector3(), [])
  const lean = useRef(0)
  useEffect(
    () => {
      const m = RIGS.get(sim) ?? new Map<number, LauncherRig>()
      RIGS.set(sim, m.set(idx, rig))
      return () => {
        m.delete(idx)
        hands[idx] = null
      }
    },
    [sim, rig, hands, idx],
  )

  useFrame(({ clock }, rawDt) => {
    const p = sim.players[idx]
    const w = wrapRef.current
    if (!p || !w) return
    const dt = Math.min(rawDt, 0.05)
    const a = anim.current
    const t = clock.elapsedTime + idx * 1.7
    const want = targetPose(sim, p, a, t, launcher)
    const P = a.pose
    follow(P, want.pose, want.rate, dt)
    const out = p.state === 'out'

    // Bassin (os racine : hanches et jambes), le buste le compense puis ajoute la torsion des épaules
    setRot(rig.body, 0, P.pelvis, 0)
    setRot(rig.torso, P.lean * 0.5, P.twist * 0.4 - P.pelvis, P.side)
    setRot(rig.chest, P.lean * 0.5, P.twist * 0.6, P.side * 0.5)
    // la tête compense le buste : le regard reste vers l'avant (sursaut à la réception)
    // La tête garde le regard devant malgré la torsion et la flexion du buste
    setRot(rig.head, -(P.lean + P.tilt) * 0.6 + P.head, -P.twist * 0.8, -P.side * 0.6)
    // Jambe gauche du côté +x du modèle : z > 0 l'écarte ; jambe droite : z < 0
    setRot(rig.legL, P.hipL, 0, P.hzL)
    setRot(rig.legR, P.hipR, 0, -P.hzR)
    setRot(rig.kneeL, P.kneeL)
    setRot(rig.kneeR, P.kneeR)
    // pieds à plat
    setRot(rig.footL, -(P.hipL + P.kneeL) * 0.6 + P.ankL, 0, -P.hzL * 0.8)
    setRot(rig.footR, -(P.hipR + P.kneeR) * 0.6 + P.ankR, 0, P.hzR * 0.8)
    setArm(rig.armL, P.L[0], P.L[1], P.L[2], P.L[3])
    setArm(rig.armR, P.R[0], P.R[1], P.R[2], P.R[3])

    // Clip capturé dessous, pose codée fondue par groupe d'os
    clips.update(pickClip(sim, p, a, celebrating(sim, p), launcher, t, dt), dt)

    // Poids du corps (pivot aux pieds) : il se penche dans l'accélération, le freinage et le virage, et encaisse les chocs
    const s = Math.sin(a.dispFace)
    const c = Math.cos(a.dispFace)
    const stand = p.state === 'idle' || p.state === 'move' || p.state === 'recover' || p.state === 'catch' || p.state === 'throw' ? 1 : 0
    lean.current += (stand - lean.current) * (1 - Math.exp(-dt * 10))
    const lx = a.ax * 0.011 * lean.current + (p.state === 'down' ? 0 : a.joltX)
    const lz = a.az * 0.011 * lean.current + (p.state === 'down' ? 0 : a.joltZ)
    w.rotation.set(-clamp(lx * s - lz * c, -0.3, 0.3), 0, -clamp(lx * c + lz * s, -0.3, 0.3))

    // Grisé progressivement une fois au sol, flash blanc au touché
    rig.mat.color.copy(WHITE).lerp(GREY, out ? 0.75 * clamp01((a.outT - 0.3) / 0.9) : 0)
    rig.mat.emissive.copy(WHITE).multiplyScalar(a.hitT < 0.18 ? (0.18 - a.hitT) * 4 : 0)

    // Balle et mains : la balle ne saute jamais, les mains vont la chercher
    const ball = p.ball >= 0 ? sim.balls[p.ball] : null
    const duel = p.state === 'struggle'
    if (ball && (a.had !== p.ball || a.wasDuel) && !duel && a.catchT > 0.05) {
      // Ramassée ou arrachée : elle part de là où on l'a vue
      a.gainPos.copy(drawn[p.ball] ?? palm.set(ball.x, ball.y, ball.z))
      a.gainAt = sim.clock
    }
    a.had = p.ball
    a.wasDuel = duel
    w.updateWorldMatrix(true, true)
    // Doigts : détendus, à demi fermés en course, ouverts pour attraper, ramasser ou se rattraper ; la balle les règle ensuite
    const wide = p.state === 'catch' || p.state === 'down' || a.pickT >= 0 || (p.state === 'throw' && !ball)
    const running = Math.hypot(p.vx, p.vz) > 2
    for (const side of ['L', 'R'] as const) if (side === 'L' || !ball || wide) setHand(rig.hands[side], wide ? -0.2 : running ? 0.45 : 0.15, wide ? 0.8 : 0, 1 - Math.exp(-dt * 14))
    const r = ball?.gold ? DODGE.ballShow.gold : DODGE.ballShow.normal
    if (duel) {
      // Quatre mains sur la même balle, chacun de son côté : celles du voleur vers le dessus, celles du porteur vers le dessous
      const o = sim.players[p.duel]
      const b = sim.balls[p.ball >= 0 ? p.ball : (o?.ball ?? -1)]
      if (b) {
        const R = b.gold ? DODGE.ballShow.gold : DODGE.ballShow.normal
        const g = clamp01(p.stateT / 0.15)
        palm.set(b.x, b.y - DODGE.ballRadius + R, b.z)
        // La balle suit celui qui tire : à mi-chemin des deux bustes, à portée des quatre mains
        const rival = RIGS.get(sim)?.get(p.duel)
        if (rival) {
          rig.chest.getWorldPosition(shown).add(rival.chest.getWorldPosition(palmL)).multiplyScalar(0.5)
          palm.x += (shown.x - palm.x) * g
          palm.z += (shown.z - palm.z) * g
        }
        bothHands(rig, palm, R, c, s, g, p.ball >= 0 ? -0.75 : 0.75, 0.6)
      }
      hands[idx] = ball ? palm : null
    } else if (ball) {
      palmWorld(rig.armR, r, palm)
      const T = a.catchT
      if (T < 0.75) {
        // Attrape : la balle finit sa course dans les mains, qui la ramènent contre la poitrine, puis passe à droite
        palmWorld(rig.armL, r, palmL).add(palm).multiplyScalar(0.5)
        // Le gardien monte la balle au visage : ici elle ne remonte pas plus haut qu'elle n'est arrivée
        palmL.y = Math.min(palmL.y, Math.max(a.catchPos.y, 1.15))
        const span = a.low ? 0.24 : 0.14
        const u = clamp01(T / span)
        const u2 = u * u
        const u3 = u2 * u
        shown.copy(a.catchPos).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(a.catchVel, (u3 - 2 * u2 + u) * span * 0.6).addScaledVector(palmL, 3 * u2 - 2 * u3)
        const k = a.low ? smooth(clamp01((T - 0.2) / 0.25)) : smooth(clamp01((T - 0.45) / 0.28))
        bothHands(rig, shown, r, c, s, 1 - k)
        if (k > 0) shown.lerp(palmWorld(rig.armR, r, palm), k)
        hands[idx] = palm.copy(shown)
      } else {
        const g = sim.clock - a.gainAt
        if (g < 0.34) {
          // La main droite descend sur la balle, puis la ramène, en passant devant les cuisses et non dedans
          const k = smooth(clamp01(g / 0.32))
          shown.copy(a.gainPos).lerp(palm, k)
          const arc = 1.1 * k * (1 - k)
          shown.x += s * arc
          shown.z -= c * arc
          oneHand(rig, shown, r, 1 - k)
          palm.copy(shown)
        } else gripBall(rig.hands.R, palm, r, 1 - Math.exp(-dt * 14))
        hands[idx] = palm
      }
      if (p.state === 'throw' && p.foot && p.throwAt >= 0) {
        rig.footR.getWorldPosition(palmL)
        palmL.x += Math.sin(p.face) * 0.2
        palmL.z -= Math.cos(p.face) * 0.2
        palmL.y = Math.max(r, palmL.y + 0.05)
        const u = clamp01(p.stateT / (p.throwAt * 0.7 + 0.001))
        palm.lerp(palmL, u * u * (3 - 2 * u))
      }
    } else {
      hands[idx] = null
      if (p.state === 'catch') {
        // Les mains se présentent sur la trajectoire, à la hauteur où la balle arrive
        const b = incoming(sim, p)
        if (b) {
          const d = Math.hypot(b.x - p.x, b.z - p.z)
          const reach = Math.min(d, 0.62)
          shown.set(p.x + ((b.x - p.x) / (d || 1)) * reach, clamp(b.y, 0.35, 1.95), p.z + ((b.z - p.z) / (d || 1)) * reach)
          bothHands(rig, shown, 0.16, c, s, smooth(clamp01((4.5 - d) / 3)))
        }
      } else if (a.pickT >= 0) {
        // Ramassage : la main va vers la balle avant de la prendre
        const b = nearestGround(sim, p)
        if (b) oneHand(rig, shown.set(b.x, b.y - DODGE.ballRadius + r, b.z), r, smooth(clamp01(a.pickT / 0.14)))
      }
    }
  }, -0.4)

  return (
    <group ref={wrapRef}>
      {/* un peu plus grand que nature : lisible de loin, à la taille de la silhouette provisoire */}
      <group rotation-y={Math.PI} scale={1.08}>
        <primitive object={rig.root} />
      </group>
    </group>
  )
}

/**
 * Silhouette provisoire : athlète stylisé aux couleurs du lanceur (maillot, short). Sert tant que le
 * modèle glTF charge, ou pour un lanceur sans modèle.
 */
function PlaceholderBody({ idx, accent, trim, anim, launcher }: { idx: number; accent: string; trim: string; anim: RefObject<Anim>; launcher: LauncherId }) {
  const { sim } = useDodge()
  const body = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)

  const mats = useMemo(
    () => ({
      jersey: new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55, emissive: accent, emissiveIntensity: 0.12 }),
      shorts: new THREE.MeshStandardMaterial({ color: trim, roughness: 0.6 }),
      skin: new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 }),
      shoes: new THREE.MeshStandardMaterial({ color: '#f4f0ff', roughness: 0.4, emissive: accent, emissiveIntensity: 0.25 }),
      band: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.9, toneMapped: false }),
    }),
    [accent, trim],
  )
  const colors = useMemo(() => ({ jersey: new THREE.Color(accent), shorts: new THREE.Color(trim), skin: new THREE.Color(SKIN) }), [accent, trim])

  useFrame(({ clock }, rawDt) => {
    const p = sim.players[idx]
    const b = body.current
    if (!p || !b) return
    const dt = Math.min(rawDt, 0.05)
    const a = anim.current
    const t = clock.elapsedTime
    const want = targetPose(sim, p, a, t, launcher)
    const P = a.pose
    follow(P, want.pose, want.rate, dt)
    const out = p.state === 'out'
    const fall = fallOf(p, a, P)

    // Même pose que le modèle, sur les pivots simplifiés (rotation.x > 0 : membre vers l'avant)
    // Ici rotation.x > 0 bascule en arrière, < 0 penche en avant
    b.rotation.set(-fall.f * fall.amt - P.lean * 0.6 - P.tilt, P.twist * 0.5 + P.spin, P.side - fall.r * fall.amt)
    b.position.y = P.y
    legL.current!.rotation.set(-P.hipL, 0, -P.hzL)
    legR.current!.rotation.set(-P.hipR, 0, P.hzR)
    armL.current!.rotation.set(-P.L[0], 0, -0.15 - Math.max(0, P.L[2] - 0.14) * 0.5)
    armR.current!.rotation.set(-P.R[0], 0, 0.15 + Math.max(0, -P.R[2] - 0.14) * 0.5)

    // Couleurs : grisé une fois au sol
    const grey = out ? clamp01((a.outT - 0.3) / 0.9) : 0
    mats.jersey.color.copy(colors.jersey).lerp(GREY, 0.8 * grey)
    mats.shorts.color.copy(colors.shorts).lerp(GREY, 0.8 * grey)
    mats.skin.color.copy(colors.skin).lerp(GREY, 0.6 * grey)
  })

  return (
    <group ref={body}>
      {/* Jambes */}
      <group ref={legL} position={[-0.14, 0.82, 0]}>
        <mesh position-y={-0.38} castShadow material={mats.skin}>
          <capsuleGeometry args={[0.085, 0.55, 4, 8]} />
        </mesh>
        <mesh position={[0, -0.78, -0.06]} castShadow material={mats.shoes}>
          <boxGeometry args={[0.16, 0.12, 0.3]} />
        </mesh>
      </group>
      <group ref={legR} position={[0.14, 0.82, 0]}>
        <mesh position-y={-0.38} castShadow material={mats.skin}>
          <capsuleGeometry args={[0.085, 0.55, 4, 8]} />
        </mesh>
        <mesh position={[0, -0.78, -0.06]} castShadow material={mats.shoes}>
          <boxGeometry args={[0.16, 0.12, 0.3]} />
        </mesh>
      </group>
      {/* Short */}
      <mesh position-y={0.86} castShadow material={mats.shorts}>
        <cylinderGeometry args={[0.24, 0.27, 0.3, 14]} />
      </mesh>
      {/* Maillot */}
      <mesh position-y={1.26} castShadow material={mats.jersey}>
        <capsuleGeometry args={[0.25, 0.42, 4, 12]} />
      </mesh>
      {/* Tête + bandeau */}
      <mesh position-y={1.84} castShadow material={mats.skin}>
        <sphereGeometry args={[0.2, 18, 14]} />
      </mesh>
      <mesh position-y={1.9} material={mats.band}>
        <torusGeometry args={[0.2, 0.035, 8, 24]} />
      </mesh>
      {/* Bras (pivots aux épaules) */}
      <group ref={armL} position={[-0.34, 1.52, 0]}>
        <mesh position-y={-0.3} castShadow material={mats.skin}>
          <capsuleGeometry args={[0.07, 0.48, 4, 8]} />
        </mesh>
      </group>
      <group ref={armR} position={[0.34, 1.52, 0]}>
        <mesh position-y={-0.3} castShadow material={mats.skin}>
          <capsuleGeometry args={[0.07, 0.48, 4, 8]} />
        </mesh>
      </group>
    </group>
  )
}
