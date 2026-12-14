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

/** Minuteries d'animation d'un joueur, avancées par <DodgePlayer> et lues par son corps. */
interface Anim {
  /** Phase de la foulée. */
  run: number
  throwT: number
  catchT: number
  hitT: number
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
  const bolt = useRef<THREE.Mesh>(null)
  const anim = useRef<Anim>({ run: 0, throwT: 9, catchT: 9, hitT: 9 })
  const p0 = sim.players[idx]
  const placeColor = useMemo(() => new THREE.Color(p0.color), [p0.color])
  const l = launcherOf(launcher)

  useEffect(
    () =>
      sim.on((e) => {
        const a = anim.current
        if (e.type === 'throw' && e.who === idx) a.throwT = 0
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
    a.catchT += dt
    a.hitT += dt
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
    // Traînée de dash
    if (trail.current) trail.current.visible = p.state === 'dash'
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
      <mesh ref={trail} position={[0, 0.9, 0.9]} visible={false}>
        <boxGeometry args={[0.55, 1.2, 1.4]} />
        <meshBasicMaterial color={p0.color} transparent opacity={0.22} toneMapped={false} depthWrite={false} />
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

/** Valeurs de mouvement communes aux deux corps. */
function motion(sim: { chargeOf(p: SimPlayer): number }, p: SimPlayer, a: Anim) {
  const speed = Math.hypot(p.vx, p.vz)
  const stride = Math.min(1, speed / 4)
  return {
    out: p.state === 'out',
    stride,
    sw: Math.sin(a.run) * stride,
    charge: sim.chargeOf(p),
    hitWobble: a.hitT < 0.4 ? Math.sin(a.hitT * 40) * (0.4 - a.hitT) : 0,
    catching: p.state === 'catch' || a.catchT < 0.25,
    throwK: a.throwT < 0.3 ? a.throwT / 0.3 : -1,
  }
}

const easeOut = (k: number) => 1 - (1 - k) * (1 - k)

/**
 * Corps glTF. Le modèle regarde vers +z : on le retourne pour qu'il regarde vers -z, la face du joueur
 * (rotation.y = -face sur le groupe parent). Sa main droite est donc du côté où le moteur tient la balle.
 */
function ModelBody({ idx, launcher, anim }: { idx: number; launcher: LauncherId; anim: RefObject<Anim> }) {
  const { sim, hands } = useDodge()
  const rig = useLauncherRig(launcher)
  const wrap = useRef<THREE.Group>(null)
  const palm = useMemo(() => new THREE.Vector3(), [])
  useEffect(
    () => () => {
      hands[idx] = null
    },
    [hands, idx],
  )

  useFrame(({ clock }) => {
    const p = sim.players[idx]
    const w = wrap.current
    if (!p || !w) return
    const a = anim.current
    const t = clock.elapsedTime + idx * 1.7
    const m = motion(sim, p, a)
    const { stride, sw } = m
    const cs = Math.cos(a.run)
    const breathe = Math.sin(t * 2.2)

    // Corps entier : petit rebond de foulée, couché sur le dos si éliminé
    w.position.y = m.out ? 0.18 : Math.abs(Math.sin(a.run)) * 0.05 * stride - (p.state === 'stun' ? 0.06 : 0) - 0.03 * (1 - stride)
    w.rotation.x = m.out ? 1.4 : 0

    // Posture athlétique au repos : genoux fléchis, buste penché ; course : foulée et balancier
    let lean = 0.1 + stride * 0.2 - m.hitWobble * 0.6 + breathe * 0.01
    let twist = -sw * 0.25
    let side = 0
    let hipL = -0.12 - sw * 0.75
    let hipR = -0.12 + sw * 0.75
    let kneeL = 0.25 + stride * Math.max(0, cs) * 1.0
    let kneeR = 0.25 + stride * Math.max(0, -cs) * 1.0
    // bras : [x, y, z, coude]
    let L: [number, number, number, number] = [sw * 0.9, 0, 0.14 + breathe * 0.02, -0.45 - stride * 0.7]
    let R: [number, number, number, number] = [-sw * 0.9, 0, -0.14 - breathe * 0.02, -0.45 - stride * 0.7]

    if (p.state === 'dash') {
      lean = 0.55
      L = [0.9, 0, 0.3, -0.4]
      R = [0.9, 0, -0.3, -0.4]
      hipL = -0.7
      kneeL = 0.5
      hipR = 0.45
      kneeR = 1.0
    }
    if (m.charge >= 0) {
      // Bras armé derrière la tête, épaule droite en arrière, bras gauche tendu vers la cible
      R = [2.3 + 0.5 * m.charge, 0, -0.35, -0.7]
      L = [-1.0, 0, 0.25, -0.5]
      twist = -0.25 - 0.35 * m.charge
      lean -= 0.1 * m.charge
    } else if (m.throwK >= 0) {
      // Fouetté : le bras passe de l'arrière à l'avant, le buste tourne
      const k = easeOut(m.throwK)
      R = [2.6 - 3.9 * k, 0, -0.3, -0.8 + 0.7 * k]
      L = [-0.8 + 1.2 * k, 0, 0.25, -0.5]
      twist = -0.55 + 1.0 * k
      lean = 0.1 + 0.3 * k
    } else if (m.catching) {
      // Deux mains devant, paumes vers la balle
      L = [-1.4, 0, -0.12, -0.45]
      R = [-1.4, 0, 0.12, -0.45]
      lean = 0.18
    } else if (p.ball >= 0) {
      // Balle calée dans la main droite, avant-bras vers l'avant
      R = [-0.35, 0, -0.2, -1.35]
    }
    if (p.state === 'stun') {
      side = Math.sin(t * 9) * 0.15
      lean -= 0.2
      L[2] += 0.6
      R[2] -= 0.6
    }
    if (m.out) {
      lean = 0
      twist = 0
      side = 0
      hipL = hipR = 0
      kneeL = kneeR = 0.3
      L = [0, 0, 1.3, -0.2]
      R = [0, 0, -1.3, -0.2]
    }

    setRot(rig.torso, lean * 0.5, twist * 0.4, side)
    setRot(rig.chest, lean * 0.5, twist * 0.6, side * 0.5)
    // la tête compense le buste : le regard reste vers l'avant
    setRot(rig.head, -lean * 0.6, -twist * 0.5, -side * 0.5)
    setRot(rig.legL, hipL)
    setRot(rig.legR, hipR)
    setRot(rig.kneeL, kneeL)
    setRot(rig.kneeR, kneeR)
    // pieds à plat
    setRot(rig.footL, -(hipL + kneeL) * 0.6)
    setRot(rig.footR, -(hipR + kneeR) * 0.6)
    setArm(rig.armL, L[0], L[1], L[2], L[3])
    setArm(rig.armR, R[0], R[1], R[2], R[3])

    // Grisé si éliminé, flash blanc au touché
    rig.mat.color.copy(WHITE).lerp(GREY, m.out ? 0.75 : 0)
    rig.mat.emissive.copy(WHITE).multiplyScalar(a.hitT < 0.18 ? (0.18 - a.hitT) * 4 : 0)

    // Balle tenue : dans la paume droite
    if (p.ball >= 0) {
      w.updateWorldMatrix(true, true)
      hands[idx] = palmWorld(rig.armR, DODGE.ballRadius, palm)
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

  useFrame(({ clock }) => {
    const p = sim.players[idx]
    const b = body.current
    if (!p || !b) return
    const a = anim.current
    const t = clock.elapsedTime
    const m = motion(sim, p, a)
    const { out, stride } = m

    // Corps : penché en course / dash, couché si éliminé, secoué au touché
    const lean = p.state === 'dash' ? 0.5 : stride * 0.18
    b.rotation.x = out ? -1.35 : -lean + m.hitWobble * 0.8
    b.position.y = out ? 0.25 : Math.abs(Math.sin(a.run)) * 0.06 * stride + (p.state === 'stun' ? -0.08 : 0)
    b.rotation.z = p.state === 'stun' ? Math.sin(t * 9) * 0.15 : 0

    // Jambes : foulée
    const sw = m.sw * 0.9
    legL.current!.rotation.x = out ? 0 : sw
    legR.current!.rotation.x = out ? 0 : -sw

    // Bras : course, charge (bras armé), lancer (fouetté), attrape (deux mains devant)
    let l = -sw * 0.8
    let r = sw * 0.8
    let rz = 0.15
    let lz = -0.15
    // rotation.x > 0 : le bras part vers l'avant (-z) ; < 0 : vers l'arrière
    if (m.charge >= 0) {
      r = -2.4 - m.charge * 0.5
      rz = 0.4
    } else if (m.throwK >= 0) {
      r = -2.6 + m.throwK * 4
      rz = 0.3
    } else if (m.catching) {
      l = r = 1.45
      lz = 0.25
      rz = -0.25
    } else if (p.ball >= 0) {
      r = 0.6
      rz = 0.5
    }
    armL.current!.rotation.set(l, 0, lz)
    armR.current!.rotation.set(r, 0, rz)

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
