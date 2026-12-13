/**
 * Modèle 3D d'un boxeur, construit en primitives à partir de la fiche `look` du personnage.
 * Partagé par le ring (combat) et les portraits (écrans de sélection).
 */
import { Suspense, useMemo, useRef, type RefObject } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { CharacterLook } from '../../game/characters'
import { STRIKES, type StrikeId } from '../../game/config'
import type { FighterState, Side } from '../../game/sim'
import { RULES } from '../../game/config'
import { GltfBoxer } from './GltfBoxer'
import { BASE_POSE, LEG_STANCE, evalMove, type LegPose, type MovePose } from './moves'

type G = THREE.Group

// ───────────────────────── Matériaux ─────────────────────────

export interface BoxerMats {
  skin: THREE.MeshStandardMaterial
  hair: THREE.MeshStandardMaterial
  top: THREE.MeshStandardMaterial
  trim: THREE.MeshStandardMaterial
  inner: THREE.MeshStandardMaterial
  bottoms: THREE.MeshStandardMaterial
  bottomsTrim: THREE.MeshStandardMaterial
  belt: THREE.MeshStandardMaterial
  gloveL: THREE.MeshPhysicalMaterial
  gloveR: THREE.MeshPhysicalMaterial
  cuff: THREE.MeshStandardMaterial
  boot: THREE.MeshStandardMaterial
  headwear: THREE.MeshStandardMaterial
  bead: THREE.MeshStandardMaterial
  locs: THREE.MeshStandardMaterial
  dark: THREE.MeshStandardMaterial
  eye: THREE.MeshStandardMaterial
  /** Lueur propre aux gants (Nova), à laquelle s'ajoutent les effets. */
  gloveGlow: THREE.Color
}

export function createBoxerMats(look: CharacterLook): BoxerMats {
  const std = (color: string, roughness = 0.5, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra })
  const glove = (color: string, metal: boolean) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: metal ? 0.22 : 0.25,
      metalness: metal ? 0.9 : 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    })
  return {
    skin: std(look.skin, 0.55),
    hair: std(look.hairColor, 0.75),
    top: std(look.top.color, 0.5, { side: THREE.DoubleSide }),
    trim: std(look.top.trim, 0.4, { emissive: look.top.kind === 'jacket' ? look.top.trim : '#000000', emissiveIntensity: 0.35 }),
    inner: std(look.top.inner ?? '#16161f', 0.6),
    bottoms: std(look.bottoms.color, 0.45),
    bottomsTrim: std(look.bottoms.trim, 0.35),
    belt: look.belt ? std(look.belt, 0.3, { metalness: 0.7 }) : std(look.bottoms.trim, 0.35),
    gloveL: glove(look.gloves.L, false),
    gloveR: glove(look.gloves.R, !!look.gloves.metalR),
    cuff: std(look.gloves.tape ? '#efe9dc' : '#f4f0ff', 0.6),
    boot: std(look.boots, 0.45),
    headwear: std(look.headwear.color, 0.45, { side: THREE.DoubleSide }),
    bead: std(look.beadColor ?? '#ffd23a', 0.3, { metalness: 0.6 }),
    locs: std(look.locColor ?? look.hairColor, 0.6),
    dark: std('#120c14', 0.4),
    eye: std('#f6f2ee', 0.3),
    // Sur un modèle texturé, les gants ont déjà leur couleur : la lueur reste un halo léger
    gloveGlow: new THREE.Color(look.gloves.glow ?? '#000000').multiplyScalar(look.gloves.glow ? (look.model ? 0.35 : 1.4) : 0),
  }
}

const WHITE = new THREE.Color('#ffffff')
const GOLD = new THREE.Color('#ffc233')
const CYAN = new THREE.Color('#3fd0ff')
const tmp = new THREE.Color()

export interface MatFx {
  flash: number
  power: boolean
  charge: number
  speedBuff: boolean
  accent: string
  t: number
}

/** Effets de matériaux : flash d'impact, Gant d'Or, charge de la spéciale, Bottes Éclair. */
export function updateBoxerMats(m: BoxerMats, fx: MatFx) {
  const flash = fx.flash
  for (const mat of [m.skin, m.top, m.bottoms]) mat.emissive.copy(WHITE).multiplyScalar(flash)
  for (const g of [m.gloveL, m.gloveR]) {
    g.emissive.copy(m.gloveGlow).multiplyScalar(0.85 + Math.sin(fx.t * 3) * 0.15)
    if (fx.power) g.emissive.add(tmp.copy(GOLD).multiplyScalar(1.2 + Math.sin(fx.t * 10) * 0.5))
    if (fx.charge > 0) g.emissive.add(tmp.set(fx.accent).multiplyScalar(0.4 + fx.charge * 3))
    if (flash > 0) g.emissive.add(tmp.copy(WHITE).multiplyScalar(flash))
  }
  m.boot.emissive.copy(CYAN).multiplyScalar(fx.speedBuff ? 1.6 + Math.sin(fx.t * 12) * 0.5 : 0)
}

// ───────────────────────── Squelette + animation ─────────────────────────

interface ArmRefs {
  sh: RefObject<G | null>
  el: RefObject<G | null>
}

export interface BoxerRig {
  body: RefObject<G | null>
  torso: RefObject<G | null>
  head: RefObject<G | null>
  legL: RefObject<G | null>
  legR: RefObject<G | null>
  /** Genoux (enfants des hanches) : flexion du tibia. */
  kneeL: RefObject<G | null>
  kneeR: RefObject<G | null>
  armL: ArmRefs
  armR: ArmRefs
  walk: { current: number }
}

export function useBoxerRig(): BoxerRig {
  return {
    body: useRef<G>(null),
    torso: useRef<G>(null),
    head: useRef<G>(null),
    legL: useRef<G>(null),
    legR: useRef<G>(null),
    kneeL: useRef<G>(null),
    kneeR: useRef<G>(null),
    armL: { sh: useRef<G>(null), el: useRef<G>(null) },
    armR: { sh: useRef<G>(null), el: useRef<G>(null) },
    walk: useRef(0),
  }
}

type ArmPose = { sx: number; sy?: number; inw: number; ex: number }

/** Poses de bras : tangage épaule (sx), rotation de l'humérus (sy), rotation vers l'intérieur (inw), flexion coude (ex). */
const STANCE: ArmPose = { sx: -0.92, inw: 0.24, ex: -1.95 }
const GUARD: ArmPose = { sx: -1.2, inw: 0.5, ex: -2.35 }
const JAB: ArmPose = { sx: -1.62, inw: 0.14, ex: -0.06 }
const CHARGE: ArmPose = { sx: -0.3, inw: -0.05, ex: -2.15 }
const UPPER: ArmPose = { sx: -2.75, inw: 0.3, ex: -0.55 }
const STUN: ArmPose = { sx: -0.18, inw: -0.18, ex: -0.45 }
const KO: ArmPose = { sx: -0.15, inw: -1.0, ex: -0.25 }
const CHEER: ArmPose = { sx: -2.95, inw: -0.25, ex: -0.35 }
const HIT: ArmPose = { sx: -0.65, inw: -0.1, ex: -1.3 }

const mix = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({
  sx: a.sx + (b.sx - a.sx) * t,
  sy: (a.sy ?? 0) + ((b.sy ?? 0) - (a.sy ?? 0)) * t,
  inw: a.inw + (b.inw - a.inw) * t,
  ex: a.ex + (b.ex - a.ex) * t,
})
const damp = THREE.MathUtils.damp
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

function applyArm(r: ArmRefs, side: Side, p: ArmPose, dt: number, lambda: number) {
  const sh = r.sh.current
  const el = r.el.current
  if (!sh || !el) return
  const s = side === 'L' ? -1 : 1
  sh.rotation.x = damp(sh.rotation.x, p.sx, lambda, dt)
  sh.rotation.y = damp(sh.rotation.y, (p.sy ?? 0) * s, lambda, dt)
  sh.rotation.z = damp(sh.rotation.z, p.inw * s, lambda, dt)
  el.rotation.x = damp(el.rotation.x, p.ex, lambda, dt)
}

export interface RigInput {
  state: FighterState
  stateT: number
  side: Side
  guard: boolean
  moving: number
  speedBuff: boolean
  winner: boolean
  seed: number
  strike?: StrikeId | null
  /** Pose « spectacle » imposée (entrée sur le ring, danse de victoire : showClips.ts), sans miroir. */
  show?: MovePose | null
}

/**
 * Anime le squelette à partir de l'état du boxeur (jab, uppercut, garde, K.O., victoire…).
 * Les coups spéciaux (front kick, high kick, coude, superman) suivent les clips de `moves.ts`.
 */
export function animateRig(rig: BoxerRig, f: RigInput, t: number, dt: number) {
  const body = rig.body.current
  const torso = rig.torso.current
  const head = rig.head.current
  if (!body || !torso || !head) return
  const ko = f.state === 'ko'

  rig.walk.current += dt * 11 * f.moving * (f.speedBuff ? 1.4 : 1)
  const stride = Math.sin(rig.walk.current) * 0.6 * f.moving

  let pl = STANCE
  let pr = STANCE
  let lean = 0.08
  let twist = 0
  let roll = 0
  let lift = BASE_POSE.y
  let lambda = 16
  /** Pivot des hanches et inclinaison du corps entier (coups de pied). */
  let bodyYaw = 0
  let bodyRoll = 0
  let headX: number | null = null
  let headY = 0
  /** Jambes imposées par un clip (sinon : garde, marche ou K.O.). */
  let legs: { L: LegPose; R: LegPose } | null = null
  const sideSign = f.side === 'L' ? -1 : 1
  const bounce = ko ? 0 : (Math.sin(t * 7 + f.seed * 1.7) * 0.5 + 0.5) * 0.045

  // Pose spectacle : remplace l'état courant (même application qu'un clip de coup, côté droit)
  const show = !ko && f.show ? f.show : null
  if (show) {
    pl = show.armB
    pr = show.armA
    legs = { L: show.legB, R: show.legA }
    lift = show.y
    bodyYaw = show.yaw
    bodyRoll = show.roll
    lean = show.tx
    twist = show.ty
    roll = show.tz
    headX = show.hx
    headY = show.hy
    lambda = 22
  } else switch (f.state) {
    case 'jab': {
      const e = Math.pow(Math.sin(Math.PI * clamp01(f.stateT / RULES.jab.duration)), 0.7)
      if (f.side === 'L') pl = mix(STANCE, JAB, e)
      else pr = mix(STANCE, JAB, e)
      twist = 0.45 * e * sideSign
      lean = 0.08 + 0.16 * e
      lambda = 40
      break
    }
    case 'charge': {
      const c = clamp01(f.stateT / RULES.uppercut.chargeTime)
      if (f.side === 'L') pl = mix(STANCE, CHARGE, c)
      else pr = mix(STANCE, CHARGE, c)
      twist = -0.55 * c * sideSign
      lean = 0.18 * c
      lift = -0.12 * c + Math.sin(t * 40) * 0.006 * c
      break
    }
    case 'uppercut': {
      const p = clamp01(f.stateT / RULES.uppercut.duration)
      const swing = p < 0.4 ? mix(CHARGE, UPPER, p / 0.4) : mix(UPPER, STANCE, (p - 0.4) / 0.6)
      if (f.side === 'L') pl = swing
      else pr = swing
      const k = Math.sin(Math.PI * Math.min(1, p / 0.6))
      twist = 0.55 * k * sideSign
      lean = -0.18 * k
      lift = 0.2 * k
      lambda = 35
      break
    }
    case 'strike': {
      const id = f.strike ?? 'frontKick'
      const m = evalMove(id, f.stateT / STRIKES[id].duration)
      // Clips écrits pour un coup du côté droit : miroir pour le gauche
      const right = f.side === 'R'
      const mir = right ? 1 : -1
      pl = right ? m.armB : m.armA
      pr = right ? m.armA : m.armB
      legs = { L: right ? m.legB : m.legA, R: right ? m.legA : m.legB }
      lift = m.y
      bodyYaw = m.yaw * mir
      bodyRoll = m.roll * mir
      lean = m.tx
      twist = m.ty * mir
      roll = m.tz * mir
      headX = m.hx
      headY = m.hy * mir
      lambda = 45
      break
    }
    case 'dash':
      lean = 0.45
      pl = pr = GUARD
      break
    case 'hit': {
      const h = 1 - clamp01(f.stateT / 0.28)
      pl = pr = mix(STANCE, HIT, h)
      lean = -0.4 * h
      roll = 0.15 * h * (f.seed % 2 ? 1 : -1)
      lambda = 30
      break
    }
    case 'stun':
      pl = pr = STUN
      roll = Math.sin(t * 5) * 0.22
      lean = Math.sin(t * 3.3) * 0.12 - 0.05
      twist = Math.sin(t * 2.1) * 0.3
      lambda = 6
      break
    case 'ko':
      pl = pr = KO
      lean = 0
      lambda = 6
      break
    default:
      if (f.guard) {
        pl = pr = GUARD
        lean = 0.18
        lift = -0.06
      }
  }
  if (f.winner && !ko && !show) {
    const pump = Math.sin(t * 9) * 0.5 + 0.5
    pl = mix(CHEER, STANCE, pump * 0.35)
    pr = mix(CHEER, STANCE, (1 - pump) * 0.35)
    lift = Math.abs(Math.sin(t * 6)) * 0.22
    lean = -0.1
    twist = Math.sin(t * 3) * 0.3
  }

  // Jambes : clip du coup, sinon garde (genoux fléchis) + marche (genou plié quand la jambe avance)
  const leg = (ref: RefObject<G | null>, kneeRef: RefObject<G | null>, side: Side, walk: number, kneeWalk: number) => {
    const hip = ref.current
    if (!hip) return
    const lp = legs?.[side]
    const out = side === 'L' ? 1 : -1
    const hx = lp ? lp.hx : ko ? (side === 'L' ? 0.2 : -0.2) : LEG_STANCE.hx + walk
    const kn = lp ? lp.knee : ko ? 0.1 : LEG_STANCE.knee + kneeWalk + (f.guard ? 0.12 : 0)
    const lam = lp ? lambda : 18
    hip.rotation.x = damp(hip.rotation.x, hx, lam, dt)
    hip.rotation.z = damp(hip.rotation.z, lp ? lp.hz * out : 0, lam, dt)
    if (kneeRef.current) kneeRef.current.rotation.x = damp(kneeRef.current.rotation.x, kn, lam, dt)
  }
  const swing = 0.8 * f.moving
  leg(rig.legL, rig.kneeL, 'L', stride, Math.max(0, -Math.cos(rig.walk.current)) * swing)
  leg(rig.legR, rig.kneeR, 'R', -stride, Math.max(0, Math.cos(rig.walk.current)) * swing)

  applyArm(rig.armL, 'L', pl, dt, lambda)
  applyArm(rig.armR, 'R', pr, dt, lambda)
  body.position.y = damp(body.position.y, bounce + lift, 20, dt)
  torso.rotation.x = damp(torso.rotation.x, lean, 14, dt)
  torso.rotation.y = damp(torso.rotation.y, twist, lambda > 20 ? 30 : 14, dt)
  torso.rotation.z = damp(torso.rotation.z, roll, 12, dt)
  // Après une pirouette (entrée de Nova), revenir au tour le plus proche plutôt que de la dérouler à l'envers
  if (!show && Math.abs(body.rotation.y) > Math.PI) body.rotation.y -= Math.PI * 2 * Math.round(body.rotation.y / (Math.PI * 2))
  body.rotation.y = damp(body.rotation.y, bodyYaw, legs ? lambda : 14, dt)
  body.rotation.z = damp(body.rotation.z, bodyRoll, legs ? lambda : 14, dt)
  head.rotation.x = damp(head.rotation.x, headX ?? (f.state === 'hit' ? -0.35 : f.guard ? 0.2 : 0), 14, dt)
  head.rotation.y = damp(head.rotation.y, headY, 14, dt)
}

// ───────────────────────── Géométrie ─────────────────────────

function Arm({ side, refs, x, mats, look }: { side: Side; refs: ArmRefs; x: number; mats: BoxerMats; look: CharacterLook }) {
  const inward = side === 'L' ? -1 : 1
  const jacket = look.top.kind === 'jacket'
  const upper = jacket ? mats.top : mats.skin
  const glove = side === 'L' ? mats.gloveL : mats.gloveR
  const bulk = look.shoulders
  return (
    <group ref={refs.sh} position={[x, 0.5, 0]}>
      <mesh material={upper} castShadow scale={bulk}>
        <sphereGeometry args={[0.11, 16, 12]} />
      </mesh>
      <mesh position={[0, -0.14, 0]} material={upper} castShadow scale={[bulk, 1, bulk]}>
        <capsuleGeometry args={[0.08, 0.16, 4, 12]} />
      </mesh>
      {jacket && (
        <mesh position={[0, -0.25, 0]} rotation-x={Math.PI / 2} material={mats.trim}>
          <torusGeometry args={[0.083, 0.018, 8, 18]} />
        </mesh>
      )}
      <group ref={refs.el} position={[0, -0.29, 0]}>
        <mesh position={[0, -0.12, 0]} material={mats.skin} castShadow scale={[bulk, 1, bulk]}>
          <capsuleGeometry args={[0.07, 0.14, 4, 12]} />
        </mesh>
        {look.gloves.tape && (
          <mesh position={[0, -0.16, 0]} material={mats.cuff} scale={[bulk, 1, bulk]}>
            <cylinderGeometry args={[0.078, 0.08, 0.1, 14]} />
          </mesh>
        )}
        <group position={[0, -0.31, 0]} scale={0.95 + (bulk - 1) * 0.6}>
          <mesh material={glove} scale={[1, 1.05, 1.15]} castShadow>
            <sphereGeometry args={[0.158, 28, 20]} />
          </mesh>
          <mesh position={[inward * 0.1, 0.04, 0.07]} material={glove}>
            <sphereGeometry args={[0.064, 14, 10]} />
          </mesh>
          <mesh position={[0, 0.135, 0]} material={look.gloves.tape ? mats.cuff : glove}>
            <cylinderGeometry args={[0.097, 0.114, 0.1, 20]} />
          </mesh>
          <mesh position={[0, 0.16, 0]} material={mats.cuff}>
            <cylinderGeometry args={[0.1, 0.1, 0.025, 20]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/** Point sur une sphère (coordonnées polaires, phi = 0 devant). */
function onSphere(r: number, theta: number, phi: number): [number, number, number] {
  return [r * Math.sin(theta) * Math.sin(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.cos(phi)]
}

function Hair({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const parts = useMemo(() => {
    const list: { pos: [number, number, number]; rot: [number, number, number]; kind: string; s: number }[] = []
    if (look.hair === 'curly') {
      for (let i = 0; i < 22; i++) {
        const theta = 0.25 + (i % 3) * 0.32 + Math.random() * 0.1
        const phi = (i / 22) * Math.PI * 2 * 3
        list.push({ pos: onSphere(0.195, theta, phi), rot: [0, 0, 0], kind: 'curl', s: 0.045 + Math.random() * 0.015 })
      }
    } else if (look.hair === 'spiky') {
      for (let i = 0; i < 13; i++) {
        const theta = 0.35 + (i % 3) * 0.33
        const phi = Math.PI + (i / 13 - 0.5) * Math.PI * 1.8
        const [x, y, z] = onSphere(0.17, theta, phi)
        const n = new THREE.Vector3(x, y, z).normalize().add(new THREE.Vector3(0, 0.6, -0.5)).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
        const e = new THREE.Euler().setFromQuaternion(q)
        list.push({ pos: [x, y, z], rot: [e.x, e.y, e.z], kind: 'spike', s: 0.85 + Math.random() * 0.4 })
      }
      // mèche avant
      list.push({ pos: [0.03, 0.17, 0.12], rot: [1.1, 0, -0.3], kind: 'spike', s: 0.9 })
    } else if (look.hair === 'locs') {
      // locks qui retombent derrière
      for (let i = 0; i < 12; i++) {
        const phi = Math.PI + (i / 11 - 0.5) * Math.PI * 1.3
        const [x, , z] = onSphere(0.19, Math.PI / 2, phi)
        list.push({ pos: [x, -0.08, z], rot: [Math.cos(phi) * -0.25, 0, Math.sin(phi) * 0.25], kind: 'loc', s: 0.9 + Math.random() * 0.3 })
      }
      // chignon de locks au-dessus de la visière
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2
        list.push({ pos: [Math.cos(a) * 0.05, 0.22, -0.08 + Math.sin(a) * 0.05], rot: [Math.sin(a) * 1.1 - 0.6, 0, -Math.cos(a) * 1.1], kind: 'bun', s: 0.8 })
      }
    }
    return list
  }, [look.hair])

  return (
    <group>
      <mesh material={mats.hair}>
        <sphereGeometry args={[0.198, 28, 16, 0, Math.PI * 2, 0, look.hair === 'locs' ? 1.25 : 1.15]} />
      </mesh>
      {parts.map((p, i) => {
        if (p.kind === 'curl')
          return (
            <mesh key={i} position={p.pos} material={mats.hair}>
              <sphereGeometry args={[p.s, 10, 8]} />
            </mesh>
          )
        if (p.kind === 'spike')
          return (
            <mesh key={i} position={p.pos} rotation={p.rot} material={mats.hair} scale={p.s}>
              <coneGeometry args={[0.055, 0.2, 8]} />
            </mesh>
          )
        if (p.kind === 'loc')
          return (
            <group key={i} position={p.pos} rotation={p.rot}>
              <mesh position={[0, -0.15 * p.s, 0]} material={mats.locs}>
                <capsuleGeometry args={[0.03, 0.26 * p.s, 3, 8]} />
              </mesh>
              <mesh position={[0, -0.3 * p.s - 0.03, 0]} material={mats.bead}>
                <sphereGeometry args={[0.03, 8, 6]} />
              </mesh>
            </group>
          )
        return (
          <group key={i} position={p.pos} rotation={p.rot}>
            <mesh position={[0, 0.06, 0]} material={mats.locs}>
              <capsuleGeometry args={[0.032, 0.09, 3, 8]} />
            </mesh>
            <mesh position={[0, 0.13, 0]} material={mats.bead}>
              <sphereGeometry args={[0.028, 8, 6]} />
            </mesh>
          </group>
        )
      })}
      {look.hair === 'braid' &&
        [
          [0.13, -0.06, -0.08, 0.065],
          [0.19, -0.16, -0.02, 0.062],
          [0.23, -0.26, 0.05, 0.058],
          [0.25, -0.36, 0.1, 0.054],
          [0.26, -0.46, 0.13, 0.05],
          [0.26, -0.56, 0.15, 0.045],
          [0.255, -0.65, 0.16, 0.04],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} material={mats.hair} scale={[1, 1.25, 1]}>
            <sphereGeometry args={[r, 12, 10]} />
          </mesh>
        ))}
    </group>
  )
}

function Headwear({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  switch (look.headwear.kind) {
    case 'band':
      return (
        <group>
          <mesh position={[0, 0.08, 0]} rotation-x={Math.PI / 2} material={mats.headwear}>
            <torusGeometry args={[0.2, 0.038, 10, 32]} />
          </mesh>
          <mesh position={[0.06, 0.06, -0.25]} rotation={[0.9, 0.4, 0.5]} material={mats.headwear}>
            <boxGeometry args={[0.07, 0.22, 0.02]} />
          </mesh>
          <mesh position={[-0.03, 0.03, -0.26]} rotation={[1.0, -0.4, -0.3]} material={mats.headwear}>
            <boxGeometry args={[0.065, 0.18, 0.02]} />
          </mesh>
        </group>
      )
    case 'visor':
      return (
        <group position={[0, 0.07, 0]}>
          <mesh rotation-x={Math.PI / 2} material={mats.headwear}>
            <torusGeometry args={[0.205, 0.03, 8, 32]} />
          </mesh>
          <mesh position={[0, -0.005, 0.15]} rotation-x={-Math.PI / 2 + 0.25} material={mats.headwear}>
            <circleGeometry args={[0.2, 24, Math.PI, Math.PI]} />
          </mesh>
        </group>
      )
    case 'hood':
      return (
        <group>
          <mesh material={mats.headwear}>
            <sphereGeometry args={[0.245, 28, 18, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, 2.1]} />
          </mesh>
          <mesh position={[0, -0.27, 0]} material={mats.headwear}>
            <cylinderGeometry args={[0.2, 0.36, 0.26, 28, 1, true, 0.75, Math.PI * 2 - 1.5]} />
          </mesh>
        </group>
      )
    default:
      return null
  }
}

// Profil du buste (rayon en fonction de la hauteur) : taille fine, dorsaux larges, épaules.
const PROFILE: [number, number][] = [
  [0, 0.25],
  [0.1, 0.255],
  [0.2, 0.275],
  [0.3, 0.31],
  [0.4, 0.345],
  [0.48, 0.355],
  [0.54, 0.33],
  [0.6, 0.22],
  [0.64, 0.1],
]
/** Aplatissement avant/arrière du buste. */
export const TORSO_DEPTH = 0.7

function torsoRadius(look: CharacterLook, y: number) {
  let r = PROFILE[PROFILE.length - 1][1]
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [y0, r0] = PROFILE[i]
    const [y1, r1] = PROFILE[i + 1]
    if (y >= y0 && y <= y1) {
      r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
      break
    }
  }
  const k = Math.min(1, Math.max(0, (y - 0.25) / 0.3))
  return r * (look.chest + (look.shoulders - look.chest) * k)
}

function lathePoints(look: CharacterLook, y0: number, y1: number, off: number, steps = 14) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / steps
    return new THREE.Vector2(torsoRadius(look, y) + off, y)
  })
}

function Shell({ look, y0, y1, off, mat, phiStart = 0, phiLength = Math.PI * 2 }: { look: CharacterLook; y0: number; y1: number; off: number; mat: THREE.Material; phiStart?: number; phiLength?: number }) {
  const pts = useMemo(() => lathePoints(look, y0, y1, off), [look, y0, y1, off])
  return (
    <mesh scale={[1, 1, TORSO_DEPTH]} material={mat} castShadow>
      <latheGeometry args={[pts, 36, phiStart, phiLength]} />
    </mesh>
  )
}

/** Buste nu : volume en V + pectoraux et abdos. */
function Torso({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const front = (y: number) => torsoRadius(look, y) * TORSO_DEPTH
  // Muscles visibles seulement avec une brassière (sinon ils traversent le vêtement)
  const bare = look.top.kind === 'bra'
  return (
    <group>
      <Shell look={look} y0={0} y1={0.64} off={0} mat={mats.skin} />
      {bare && [-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.12 * look.shoulders, 0.42, front(0.42) - 0.035]} scale={[0.13 * look.shoulders, 0.085, 0.06]} material={mats.skin}>
          <sphereGeometry args={[1, 16, 12]} />
        </mesh>
      ))}
      {bare && [0.1, 0.18, 0.26].flatMap((y) =>
        [-1, 1].map((s) => (
          <mesh key={`${y}${s}`} position={[s * 0.05, y, front(y) - 0.012]} scale={[0.045, 0.034, 0.025]} material={mats.skin}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Top({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const straps = (mat: THREE.Material) =>
    [-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.17 * look.shoulders, 0.58, 0]} rotation-z={s * -0.35} material={mat}>
        <boxGeometry args={[0.065, 0.12, torsoRadius(look, 0.55) * TORSO_DEPTH * 2 + 0.03]} />
      </mesh>
    ))

  if (look.top.kind === 'tank')
    return (
      <group>
        <Shell look={look} y0={0.02} y1={0.53} off={0.018} mat={mats.top} />
        <Shell look={look} y0={0.49} y1={0.535} off={0.024} mat={mats.trim} />
        <Shell look={look} y0={0.02} y1={0.05} off={0.024} mat={mats.trim} />
        {straps(mats.top)}
        {/* inscription façon maillot */}
        <mesh position={[0, 0.33, torsoRadius(look, 0.33) * TORSO_DEPTH + 0.02]} material={mats.trim}>
          <boxGeometry args={[0.16, 0.025, 0.01]} />
        </mesh>
      </group>
    )
  if (look.top.kind === 'bra')
    return (
      <group>
        <Shell look={look} y0={0.3} y1={0.47} off={0.02} mat={mats.top} />
        <Shell look={look} y0={0.3} y1={0.33} off={0.026} mat={mats.trim} />
        {straps(mats.top)}
      </group>
    )
  // Veste ouverte façon blouson éclair
  const open = 0.42
  const edgeR = torsoRadius(look, 0.32) + 0.045
  const panelR = torsoRadius(look, 0.36) + 0.045
  return (
    <group>
      <Shell look={look} y0={0.02} y1={0.6} off={0.012} mat={mats.inner} />
      <Shell look={look} y0={0} y1={0.6} off={0.04} mat={mats.top} phiStart={open} phiLength={Math.PI * 2 - open * 2} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * edgeR * Math.sin(open), 0.3, edgeR * Math.cos(open) * TORSO_DEPTH]} rotation-y={s * open} material={mats.trim}>
          <boxGeometry args={[0.035, 0.6, 0.03]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={`b${s}`} position={[s * panelR * Math.sin(1.05), 0.36, panelR * Math.cos(1.05) * TORSO_DEPTH]} rotation-y={s * 1.05}>
          <mesh position={[0, 0.05, 0]} rotation-z={0.5} material={mats.trim}>
            <boxGeometry args={[0.035, 0.15, 0.02]} />
          </mesh>
          <mesh position={[0.012, -0.055, 0]} rotation-z={-0.4} material={mats.trim}>
            <boxGeometry args={[0.035, 0.15, 0.02]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.6, -0.02]} rotation-x={Math.PI / 2 - 0.2} scale={[1, TORSO_DEPTH + 0.15, 1]} material={mats.top}>
        <torusGeometry args={[0.15, 0.045, 10, 24, Math.PI * 1.5]} />
      </mesh>
    </group>
  )
}

/** Modèle du boxeur : glTF riggé si le perso en a un (modèle procédural pendant le chargement). */
export function BoxerModel({ look, rig, mats }: { look: CharacterLook; rig: BoxerRig; mats: BoxerMats }) {
  if (!look.model) return <ProceduralModel look={look} rig={rig} mats={mats} />
  return (
    <Suspense fallback={<ProceduralModel look={look} rig={rig} mats={mats} />}>
      <GltfBoxer look={look} rig={rig} mats={mats} />
    </Suspense>
  )
}

function ProceduralModel({ look, rig, mats }: { look: CharacterLook; rig: BoxerRig; mats: BoxerMats }) {
  const armX = 0.37 * look.shoulders
  const pants = look.bottoms.kind === 'pants'
  return (
    <group ref={rig.body} scale={look.scale}>
      {/* Jambes */}
      {(
        [
          [rig.legL, rig.kneeL, 0.14],
          [rig.legR, rig.kneeR, -0.14],
        ] as const
      ).map(([ref, knee, x]) => (
        <group key={x} ref={ref} position={[x, 0.64, 0]}>
          {/* Cuisse */}
          <mesh position={[0, -0.15, 0]} material={pants ? mats.bottoms : mats.skin} castShadow>
            <capsuleGeometry args={[pants ? 0.11 : 0.098, 0.14, 4, 10]} />
          </mesh>
          {/* Genou : tibia + botte */}
          <group ref={knee} position={[0, -0.3, 0]}>
            <mesh position={[0, -0.04, 0]} material={pants ? mats.bottoms : mats.skin} castShadow>
              <capsuleGeometry args={[pants ? 0.105 : 0.09, 0.1, 4, 10]} />
            </mesh>
            <RoundedBox args={[0.18, 0.16, 0.3]} radius={0.05} position={[0, -0.27, 0.04]} material={mats.boot} castShadow />
            <mesh position={[0, -0.17, 0]} material={mats.boot}>
              <cylinderGeometry args={[0.095, 0.1, 0.12, 14]} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Short / pantalon */}
      <mesh position={[0, 0.74, 0]} material={mats.bottoms} castShadow>
        <cylinderGeometry args={[0.27 * look.chest, 0.31 * look.chest, 0.3, 28]} />
      </mesh>
      {!pants && (
        <mesh position={[0, 0.6, 0]} material={mats.bottomsTrim}>
          <cylinderGeometry args={[0.315 * look.chest, 0.318 * look.chest, 0.035, 28, 1, true]} />
        </mesh>
      )}
      <mesh position={[0, 0.885, 0]} rotation-x={Math.PI / 2} material={mats.belt} scale={[1, 1, look.belt ? 1.8 : 1]}>
        <torusGeometry args={[0.265 * look.chest, 0.036, 10, 30]} />
      </mesh>

      {/* Buste */}
      <group ref={rig.torso} position={[0, 0.86, 0]}>
        <Torso look={look} mats={mats} />
        <mesh position={[0, 0.6, 0]} material={mats.skin}>
          <cylinderGeometry args={[0.085 * look.shoulders, 0.095 * look.shoulders, 0.14, 12]} />
        </mesh>
        <Top look={look} mats={mats} />

        {/* Tête */}
        <group ref={rig.head} position={[0, 0.77, 0.02]}>
          <mesh material={mats.skin} castShadow>
            <sphereGeometry args={[0.19, 32, 22]} />
          </mesh>
          <mesh position={[0, -0.08, 0.04]} scale={[0.155, 0.115, 0.145]} material={mats.skin}>
            <sphereGeometry args={[1, 18, 12]} />
          </mesh>
          <mesh position={[0, -0.01, 0.192]} material={mats.skin}>
            <sphereGeometry args={[0.036, 10, 8]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.068, 0.03, 0.162]} material={mats.eye}>
                <sphereGeometry args={[0.03, 12, 10]} />
              </mesh>
              <mesh position={[s * 0.066, 0.03, 0.188]} material={mats.dark}>
                <sphereGeometry args={[0.016, 10, 8]} />
              </mesh>
              <mesh position={[s * 0.072, 0.088, 0.168]} rotation-z={s * 0.28} material={mats.hair}>
                <boxGeometry args={[0.085, 0.022, 0.025]} />
              </mesh>
              <mesh position={[s * 0.19, 0, 0]} material={mats.skin}>
                <sphereGeometry args={[0.042, 10, 8]} />
              </mesh>
            </group>
          ))}
          {/* sourire en coin */}
          <mesh position={[0.01, -0.085, 0.17]} rotation-z={-0.12} material={mats.dark}>
            <boxGeometry args={[0.07, 0.012, 0.01]} />
          </mesh>
          {look.beard && (
            <>
              <mesh position={[0, -0.075, 0.035]} scale={[0.165, 0.13, 0.155]} material={mats.hair}>
                <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 1.45, 1.2]} />
              </mesh>
              <mesh position={[0, -0.055, 0.178]} material={mats.hair}>
                <boxGeometry args={[0.09, 0.022, 0.03]} />
              </mesh>
            </>
          )}
          <Hair look={look} mats={mats} />
          <Headwear look={look} mats={mats} />
        </group>

        <Arm side="L" refs={rig.armL} x={armX} mats={mats} look={look} />
        <Arm side="R" refs={rig.armR} x={-armX} mats={mats} look={look} />
      </group>
    </group>
  )
}
