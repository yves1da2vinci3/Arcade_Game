import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
import { launcherOf } from '../../game/dodge/launchers'
import type { DodgePlayer as SimPlayer } from '../../game/dodge/sim'
import type { LauncherId } from '../../game/dodge/types'
import { useDodge } from './context'
import { palmWorld, setArm, setRot, useLauncherRig } from './launcherRig'

const SKIN = '#c98b5e'
const GREY = new THREE.Color('#5a5470')
const WHITE = new THREE.Color('#ffffff')

/** Bras : épaule (x, y, z) et coude, conventions de `setArm` (launcherRig.ts). */
type Arm4 = [number, number, number, number]

/** Pose du corps entier : hauteur, buste (penché, torsion, côté), jambes, bras, sursaut de la tête. */
interface Pose {
  y: number
  lean: number
  twist: number
  side: number
  hipL: number
  hipR: number
  kneeL: number
  kneeR: number
  L: Arm4
  R: Arm4
  head: number
  /** Bascule du corps entier en arrière (0 debout, ~1,3 sur le dos : fauché). */
  fall: number
}

/** Minuteries d'animation d'un joueur, avancées par <DodgePlayer> et lues par son corps. */
interface Anim {
  /** Phase de la foulée. */
  run: number
  /** Depuis l'entrée dans le geste de lancer, et durée de son armé (jusqu'au départ de la balle). */
  throwT: number
  windup: number
  /** Depuis le départ de la balle. */
  releaseT: number
  catchT: number
  hitT: number
  /** Vitesse lissée (détection des freinages) ; temps restant de la posture de freinage. */
  vs: number
  brake: number
  /** Depuis la fin du dernier dash (traînée qui s'efface). */
  dashEnd: number
  prev: string
  /** Pose affichée (lissée vers la pose voulue). */
  pose: Pose
}

/**
 * Un lanceur sur le terrain : son modèle glTF (ou la silhouette provisoire tant qu'il charge ou s'il
 * manque), animé en course, charge, lancer, attrape, dash, stun.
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
  const anim = useRef<Anim>({ run: 0, throwT: 9, windup: 0, releaseT: 9, catchT: 9, hitT: 9, vs: 0, brake: 0, dashEnd: 9, prev: 'idle', pose: neutral() })
  const p0 = sim.players[idx]
  const placeColor = useMemo(() => new THREE.Color(p0.color), [p0.color])
  const l = launcherOf(launcher)

  useEffect(
    () =>
      sim.on((e) => {
        const a = anim.current
        if (e.type === 'throw' && e.who === idx) a.releaseT = 0
        if (e.type === 'catch' && e.who === idx) a.catchT = 0
        if (e.type === 'hit' && e.target === idx) a.hitT = 0
      }),
    [sim, idx],
  )

  useFrame(({ clock }, dt) => {
    const p = sim.players[idx]
    const g = root.current
    if (!p || !g) return
    const a = anim.current
    a.throwT += dt
    a.releaseT += dt
    a.catchT += dt
    a.hitT += dt
    a.dashEnd += dt
    if (a.prev === 'dash' && p.state !== 'dash') a.dashEnd = 0
    // Freinage : la vitesse s'effondre alors que le joueur courait (arrêt du joystick)
    const sp = Math.hypot(p.vx, p.vz)
    a.brake = Math.max(0, a.brake - dt)
    if (a.vs > 3 && sp < a.vs * 0.55 && (p.state === 'idle' || p.state === 'move')) a.brake = 0.14
    a.vs += (sp - a.vs) * (1 - Math.exp(-dt * 10))
    // Entrée dans le geste de lancer : durée de l'armé jusqu'au départ de la balle
    if (p.state === 'throw' && a.prev !== 'throw') {
      a.throwT = 0
      a.windup = Math.max(p.throwAt, DODGE.throwWhip)
    }
    a.prev = p.state
    const t = clock.elapsedTime
    const out = p.state === 'out'
    a.run += dt * (4 + Math.hypot(p.vx, p.vz) * 2.4)

    g.position.set(p.x, 0, p.z)
    g.rotation.y = -p.face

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
    // Traînée de dash : étirée selon la vitesse, puis qui s'efface en 0,2 s
    if (trail.current && trailMat.current) {
      const on = p.state === 'dash' || a.dashEnd < 0.2
      trail.current.visible = on
      const len = 1 + Math.min(1.6, sp * 0.12)
      trail.current.scale.set(1, 0.8, len)
      trail.current.position.set(0, 0.7, 0.35 + len * 0.7)
      trailMat.current.opacity = p.state === 'dash' ? 0.3 : 0.3 * (1 - a.dashEnd / 0.2)
    }
    // Bottes Éclair : éclair qui tourne au-dessus de la tête
    if (bolt.current) {
      bolt.current.visible = p.boots > 0
      bolt.current.rotation.y = t * 4
      bolt.current.position.y = 2.15 + Math.sin(t * 5) * 0.06
    }
    // Clignote pendant l'invulnérabilité
    if (bodyWrap.current) bodyWrap.current.visible = !(p.invuln > 0 && p.state !== 'dash' && Math.floor(t * 20) % 2 === 0)
  })

  const placeholder = <PlaceholderBody idx={idx} accent={l.accent} trim={l.trim} anim={anim} />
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
      <mesh ref={trail} position={[0, 0.7, 0.9]} visible={false}>
        <boxGeometry args={[0.55, 1.2, 1.4]} />
        <meshBasicMaterial ref={trailMat} color={p0.color} transparent opacity={0.3} toneMapped={false} depthWrite={false} />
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

const neutral = (): Pose => ({ y: 0, lean: 0.1, twist: 0, side: 0, hipL: -0.12, hipR: -0.12, kneeL: 0.25, kneeR: 0.25, L: [0, 0, 0.14, -0.45], R: [0, 0, -0.14, -0.45], head: 0, fall: 0 })

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const clamp01 = (k: number) => Math.max(0, Math.min(1, k))
const smooth = (k: number) => k * k * (3 - 2 * k)
const easeOut = (k: number) => 1 - (1 - k) * (1 - k)
/** Écart d'angle le plus court (les épaules passent par-dessus la tête : x va jusqu'à ~5,5 rad). */
const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d))

function mixArm(a: Arm4, b: Arm4, k: number, elbowK = k): Arm4 {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], elbowK)]
}

function mixPose(a: Pose, b: Pose, k: number): Pose {
  return {
    y: lerp(a.y, b.y, k),
    lean: lerp(a.lean, b.lean, k),
    twist: lerp(a.twist, b.twist, k),
    side: lerp(a.side, b.side, k),
    hipL: lerp(a.hipL, b.hipL, k),
    hipR: lerp(a.hipR, b.hipR, k),
    kneeL: lerp(a.kneeL, b.kneeL, k),
    kneeR: lerp(a.kneeR, b.kneeR, k),
    L: mixArm(a.L, b.L, k),
    R: mixArm(a.R, b.R, k),
    head: lerp(a.head, b.head, k),
    fall: lerp(a.fall, b.fall, k),
  }
}

/** Rapproche la pose affichée de la pose voulue (`rate` par seconde ; Infinity = tout de suite). Épaules par l'écart le plus court. */
function follow(cur: Pose, want: Pose, rate: number, dt: number) {
  const k = rate === Infinity ? 1 : 1 - Math.exp(-rate * dt)
  const keys = ['y', 'lean', 'twist', 'side', 'hipL', 'hipR', 'kneeL', 'kneeR', 'head', 'fall'] as const
  for (const key of keys) cur[key] += (want[key] - cur[key]) * k
  for (const side of ['L', 'R'] as const) {
    const c = cur[side]
    const w = want[side]
    c[0] += wrap(w[0] - c[0]) * k
    for (let n = 1; n < 4; n++) c[n] += (w[n] - c[n]) * k
  }
}

/*
 * Lancer par-dessus l'épaule, bras droit. L'épaule tourne vers l'arrière puis par-dessus la tête :
 * x = 2,45 (armé, gant derrière la tête) → 4,45 (départ, bras devant un peu au-dessus de l'horizontale)
 * → 5,45 (accompagnement, bras devant vers le bas, en travers du corps).
 * Poids sur la jambe arrière à l'armé, transféré sur la jambe avant au départ ; les hanches et le buste
 * tournent avant le bras, le coude se déplie en dernier (fouetté).
 */
const COCK = (c: number): Pose => ({
  y: -0.04,
  lean: -0.06,
  twist: -0.7 - 0.2 * c,
  side: -0.06,
  hipL: -0.45,
  hipR: 0.25,
  kneeL: 0.25,
  kneeR: 0.45 + 0.1 * c,
  L: [-1.45, 0, 0.2, -0.15],
  R: [2.45 + 0.25 * c, 0, -0.45, -1.35],
  head: 0,
  fall: 0,
})
const RELEASE: Pose = {
  y: -0.07,
  lean: 0.28,
  twist: 0.35,
  side: 0.04,
  hipL: -0.35,
  hipR: 0.4,
  kneeL: 0.45,
  kneeR: 0.3,
  L: [-0.35, 0, 0.12, -1.4],
  R: [4.45, 0, -0.2, -0.12],
  head: 0,
  fall: 0,
}
const FOLLOW: Pose = {
  y: -0.06,
  lean: 0.5,
  twist: 0.6,
  side: 0.06,
  hipL: -0.25,
  hipR: -0.05,
  kneeL: 0.55,
  kneeR: 0.65,
  L: [0.25, 0, 0.18, -1.0],
  R: [5.45, 0, 0.4, -0.45],
  head: 0,
  fall: 0,
}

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
const READY = (t: number): Pose => ({
  y: -0.1,
  lean: 0.32,
  twist: 0,
  side: Math.sin(t * 7) * 0.02,
  hipL: -0.42,
  hipR: -0.42,
  kneeL: 0.75,
  kneeR: 0.75,
  L: [-1.2, 0, 0.3, -0.4],
  R: [-1.2, 0, -0.3, -0.4],
  head: -0.08,
  fall: 0,
})
const ABSORB: Pose = {
  y: -0.12,
  lean: 0.02,
  twist: 0,
  side: 0,
  hipL: -0.3,
  hipR: 0.12,
  kneeL: 0.55,
  kneeR: 0.65,
  L: [-0.6, 0, -0.12, -1.95],
  R: [-0.6, 0, 0.12, -1.95],
  head: 0.22,
  fall: 0,
}
/** Durée de la réception (la balle reste entre les deux mains). */
const ABSORB_T = 0.12
const RECEIVE_T = 0.3

/**
 * Pose voulue pour l'image en cours, et vitesse à laquelle la pose affichée la rejoint.
 * Commune au modèle glTF et à la silhouette provisoire.
 */
function targetPose(sim: { chargeOf(p: SimPlayer): number }, p: SimPlayer, a: Anim, t: number): { pose: Pose; rate: number } {
  const speed = Math.hypot(p.vx, p.vz)
  const stride = Math.min(1, speed / 4)
  const sw = Math.sin(a.run) * stride
  const cs = Math.cos(a.run)
  const breathe = Math.sin(t * 2.2)
  const hitWobble = a.hitT < 0.4 ? Math.sin(a.hitT * 40) * (0.4 - a.hitT) : 0
  // Touché : le buste part en arrière, la tête suit, puis tout revient
  const hitPush = a.hitT < 0.35 ? (1 - a.hitT / 0.35) ** 2 : 0

  if (p.state === 'out') {
    return { pose: { y: 0.18, lean: 0, twist: 0, side: 0, hipL: 0, hipR: 0, kneeL: 0.3, kneeR: 0.3, L: [0, 0, 1.3, -0.2], R: [0, 0, -1.3, -0.2], head: 0, fall: 0 }, rate: 12 }
  }

  // Course / repos : posture athlétique, foulée et balancier des bras
  const base: Pose = {
    y: Math.abs(Math.sin(a.run)) * 0.05 * stride - 0.03 * (1 - stride),
    lean: 0.1 + stride * 0.26 - hitWobble * 0.6 - hitPush * 0.55 + breathe * 0.01,
    twist: -sw * 0.25,
    side: 0,
    hipL: -0.12 - sw * 0.75,
    hipR: -0.12 + sw * 0.75,
    kneeL: 0.25 + stride * Math.max(0, cs) * 1.0,
    kneeR: 0.25 + stride * Math.max(0, -cs) * 1.0,
    L: [sw * 0.9, 0, 0.14 + breathe * 0.02, -0.45 - stride * 0.7],
    R: [-sw * 0.9, 0, -0.14 - breathe * 0.02, -0.45 - stride * 0.7],
    head: -hitPush * 0.45,
    fall: 0,
  }
  // Balle tenue : calée dans la main droite, avant-bras vers l'avant
  if (p.ball >= 0) base.R = [-0.35 - sw * 0.2, 0, -0.2, -1.35]

  // Fauché : chute sur le dos (0,15 s), au sol, puis relevé par un passage à genoux (0,2 s)
  if (p.state === 'down') {
    const T = p.stateT
    const up = DODGE.downTime - 0.2
    const flat: Pose = { y: 0.12, lean: -0.1, twist: 0, side: 0, hipL: -0.5, hipR: -0.2, kneeL: 0.5, kneeR: 0.3, L: [-0.4, 0, 1.25, -0.2], R: [-0.4, 0, -1.25, -0.2], head: 0.3, fall: 1.3 }
    if (p.ball >= 0) flat.R = [-0.9, 0, -0.4, -1.2]
    if (T < 0.15) return { pose: flat, rate: 30 }
    if (T < up) return { pose: flat, rate: 14 }
    // À genoux : bassin bas, buste en avant
    const knees: Pose = { ...base, y: -0.42, lean: 0.35, hipL: -1.3, hipR: -0.3, kneeL: 1.4, kneeR: 1.9, fall: 0 }
    return { pose: T < up + 0.1 ? knees : base, rate: 24 }
  }
  // Lutte : bras tendus vers la balle disputée, buste qui tire en arrière au rythme de l'effort
  if (p.state === 'struggle') {
    const tug = Math.sin(t * 15)
    return {
      pose: {
        y: -0.1,
        lean: -0.22 + tug * 0.08,
        twist: tug * 0.06,
        side: Math.sin(t * 7) * 0.06,
        hipL: -0.55,
        hipR: 0.25,
        kneeL: 0.7,
        kneeR: 0.45,
        L: [-1.4, 0, -0.08, -0.25 + tug * 0.1],
        R: [-1.4, 0, 0.08, -0.25 - tug * 0.1],
        head: 0.1,
        fall: 0,
      },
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
  if (p.state === 'dash') {
    // Plongeon : corps très penché et bas, bras tendus devant, jambe arrière tendue, jambe avant fléchie
    return { pose: { ...base, y: -0.14, lean: 0.9, twist: 0, hipL: -0.95, kneeL: 1.15, hipR: 0.65, kneeR: 0.1, L: [-1.45, 0, 0.22, -0.08], R: [-1.45, 0, -0.22, -0.08], head: -0.3 }, rate: 28 }
  }
  // Freinage : buste en arrière, jambes plantées devant
  if (a.brake > 0 && (p.state === 'idle' || p.state === 'move') && p.ball < 0) {
    return { pose: { ...base, y: -0.06, lean: -0.18, hipL: -0.55, kneeL: 0.35, hipR: 0.15, kneeR: 0.55, L: [-0.5, 0, 0.35, -0.6], R: [-0.5, 0, -0.35, -0.6] }, rate: 22 }
  }

  // Lancer
  if (p.state === 'throw') {
    const c = Math.max(0, p.throwCharge)
    if (a.releaseT < a.throwT) {
      // Balle partie : accompagnement, puis tenue de la fin du geste
      if (a.releaseT < 0.15) return { pose: mixPose(RELEASE, FOLLOW, easeOut(a.releaseT / 0.15)), rate: Infinity }
      return { pose: FOLLOW, rate: 12 }
    }
    const whipStart = Math.max(0, a.windup - DODGE.throwWhip)
    // Armé rapide (tir sans charge), puis fouetté jusqu'au départ de la balle
    if (a.throwT < whipStart) return { pose: COCK(c), rate: 45 }
    return { pose: whip(c, clamp01((a.throwT - whipStart) / Math.max(0.001, a.windup - whipStart))), rate: Infinity }
  }
  const charge = sim.chargeOf(p)
  if (charge >= 0) {
    // Charge : le bras s'arme derrière la tête, le poids recule ; on peut encore marcher
    const pose = COCK(charge)
    pose.y += base.y * 0.5
    return { pose, rate: 16 }
  }

  // Attrape
  if (p.state === 'catch') return { pose: READY(t), rate: 22 }
  if (p.ball >= 0 && a.catchT < RECEIVE_T) {
    if (a.catchT < ABSORB_T) {
      // Choc : les bras se referment, le buste encaisse (recul bref au milieu)
      const k = easeOut(a.catchT / ABSORB_T)
      const pose = mixPose(READY(t), ABSORB, k)
      pose.lean -= Math.sin(Math.PI * k) * 0.2
      return { pose, rate: Infinity }
    }
    return { pose: ABSORB, rate: 30 }
  }
  // Attrape ratée (recover) et fin de réception : les bras retombent en douceur
  return { pose: base, rate: p.state === 'recover' || a.catchT < RECEIVE_T + 0.25 || a.releaseT < 0.6 ? 9 : 18 }
}

/**
 * Corps glTF. Le modèle regarde vers +z : on le retourne pour qu'il regarde vers -z, la face du joueur
 * (rotation.y = -face sur le groupe parent). Sa main droite est donc du côté où le moteur tient la balle.
 */
function ModelBody({ idx, launcher, anim }: { idx: number; launcher: LauncherId; anim: RefObject<Anim> }) {
  const { sim, hands } = useDodge()
  const rig = useLauncherRig(launcher)
  const wrap = useRef<THREE.Group>(null)
  const palm = useMemo(() => new THREE.Vector3(), [])
  const palmL = useMemo(() => new THREE.Vector3(), [])
  useEffect(
    () => () => {
      hands[idx] = null
    },
    [hands, idx],
  )

  useFrame(({ clock }, dt) => {
    const p = sim.players[idx]
    const w = wrap.current
    if (!p || !w) return
    const a = anim.current
    const t = clock.elapsedTime + idx * 1.7
    const want = targetPose(sim, p, a, t)
    const P = a.pose
    follow(P, want.pose, want.rate, dt)
    const out = p.state === 'out'

    // Corps entier : hauteur (foulée, flexion), couché sur le dos si éliminé ou fauché
    w.position.y = P.y
    w.rotation.x = out ? 1.4 : P.fall
    // Écrasement / étirement léger à chaque appui de la foulée
    const stride = p.state === 'move' ? Math.min(1, Math.hypot(p.vx, p.vz) / 4) : 0
    const sq = 1 + Math.cos(a.run * 2) * 0.03 * stride
    w.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq))

    setRot(rig.torso, P.lean * 0.5, P.twist * 0.4, P.side)
    setRot(rig.chest, P.lean * 0.5, P.twist * 0.6, P.side * 0.5)
    // la tête compense le buste : le regard reste vers l'avant (sursaut à la réception)
    setRot(rig.head, -P.lean * 0.6 + P.head, -P.twist * 0.5, -P.side * 0.5)
    setRot(rig.legL, P.hipL)
    setRot(rig.legR, P.hipR)
    setRot(rig.kneeL, P.kneeL)
    setRot(rig.kneeR, P.kneeR)
    // pieds à plat
    setRot(rig.footL, -(P.hipL + P.kneeL) * 0.6)
    setRot(rig.footR, -(P.hipR + P.kneeR) * 0.6)
    setArm(rig.armL, P.L[0], P.L[1], P.L[2], P.L[3])
    setArm(rig.armR, P.R[0], P.R[1], P.R[2], P.R[3])

    // Grisé si éliminé, flash blanc au touché
    rig.mat.color.copy(WHITE).lerp(GREY, out ? 0.75 : 0)
    rig.mat.emissive.copy(WHITE).multiplyScalar(a.hitT < 0.18 ? (0.18 - a.hitT) * 4 : 0)

    // Balle tenue : entre les deux mains pendant la réception d'une attrape, puis dans la paume droite
    if (p.ball >= 0 && p.state !== 'struggle') {
      w.updateWorldMatrix(true, true)
      if (a.catchT < RECEIVE_T) {
        palmWorld(rig.armL, DODGE.ballRadius, palmL)
        hands[idx] = palmWorld(rig.armR, DODGE.ballRadius, palm).add(palmL).multiplyScalar(0.5)
      } else hands[idx] = palmWorld(rig.armR, DODGE.ballRadius, palm)
    } else hands[idx] = null
  })

  return (
    <group ref={wrap}>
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
function PlaceholderBody({ idx, accent, trim, anim }: { idx: number; accent: string; trim: string; anim: RefObject<Anim> }) {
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

  useFrame(({ clock }, dt) => {
    const p = sim.players[idx]
    const b = body.current
    if (!p || !b) return
    const a = anim.current
    const t = clock.elapsedTime
    const want = targetPose(sim, p, a, t)
    const P = a.pose
    follow(P, want.pose, want.rate, dt)
    const out = p.state === 'out'

    // Même pose que le modèle, sur les pivots simplifiés (rotation.x > 0 : membre vers l'avant)
    b.rotation.x = out ? -1.35 : -P.lean * 0.6 - P.fall
    b.rotation.y = P.twist * 0.5
    b.position.y = out ? 0.25 : P.y
    b.rotation.z = P.side
    legL.current!.rotation.x = out ? 0 : -P.hipL
    legR.current!.rotation.x = out ? 0 : -P.hipR
    armL.current!.rotation.set(-P.L[0], 0, -0.15 - Math.max(0, P.L[2] - 0.14) * 0.5)
    armR.current!.rotation.set(-P.R[0], 0, 0.15 + Math.max(0, -P.R[2] - 0.14) * 0.5)

    // Couleurs : grisé si éliminé
    mats.jersey.color.copy(colors.jersey).lerp(GREY, out ? 0.8 : 0)
    mats.shorts.color.copy(colors.shorts).lerp(GREY, out ? 0.8 : 0)
    mats.skin.color.copy(colors.skin).lerp(GREY, out ? 0.6 : 0)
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
