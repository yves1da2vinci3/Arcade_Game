/**
 * Un coureur de Chat & Souris : modèle texturé + clips de course (mixeur Three.js), marquage au sol de son rôle.
 *
 * Chaque état de la simulation a son clip, enchaîné par un fondu (`FADE`). Le temps des clips est
 * piloté ici (timeScale 0, `action.time` posé à chaque image) :
 *   - boucles (jog, course, sprint, regard arrière) : cadence selon la vitesse, phase gardée d'un clip à l'autre ;
 *   - gestes (saut, franchissement, glissade, fente…) : calés sur la durée de l'état dans la simulation ;
 *   - fins de manche (capture, chute, célébrations) : jouées une fois.
 * Le corps se penche avec l'accélération et dans les virages. Pendant une prise à deux, les mains restent sur l'autre (tenue.ts).
 * Une traînée à la couleur du joueur marque l'esquive de justesse et le coup de pouce du public.
 * Aucun texte au-dessus des persos (règle du projet).
 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SWING_H } from '../../game/chase/arena'
import { CHASE } from '../../game/chase/config'
import { PRISES } from '../../game/chase/prises'
import { elan, type ChaseRunner, type ChaseSim } from '../../game/chase/sim'
import type { ChaseCharId } from '../../game/chase/types'
import { useChaseRig, type ChaseClip, type ChaseRig } from './chaseRig'
import { rope, ropeAngle } from './rigs'
import { setHand } from '../commun/doigts'
import { backOff, clearArms, holdBody, keep, restore, settle, surfaceHands, wrapFingers } from '../commun/tenue'

export const CAT_COLOR = '#FF2A4B'
export const MOUSE_COLOR = '#00E5FF'

/** Vitesse de déplacement des courses captées (m/s, taille de Blaze) : cadence des boucles. */
const LOOP_SPEED: Partial<Record<ChaseClip, number>> = { jog: 2.8, run: 5.24, sprint: 5.42, lookBack: 5.24 }
/** Fondu d'entrée d'un clip (s), 0,15 par défaut. */
const FADE: Partial<Record<ChaseClip, number>> = { idle: 0.22, slide: 0.1, lunge: 0.08, stumble: 0.06, roll: 0.12, fall: 0.2, land: 0.07, swing: 0.06, release: 0.06, vault: 0.12 }
const G = 9.81
/** Distance (m) à laquelle un coureur commence à se baisser devant une barre basse. */
const DUCK = 1.3

/** Instants du clip de franchissement où le corps est à la fraction `s` du trajet (même loi que parkour.mjs). */
function vaultTime(s: number) {
  let a = 0
  let b = 1
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2
    if (elan(m, 1.64, 1.64) < s) a = m
    else b = m
  }
  return (a + b) / 2
}
/** Modèles présents dans chaque partie, pour les prises à deux. */
const RIGS = new WeakMap<ChaseSim, Map<number, ChaseRig>>()

interface ClipPick {
  clip: ChaseClip
  /** loop : cadence `rate` ; timed : progression `u` (0..1) entre `from` et `to` (fractions du clip) ; once : temps `t` (s). */
  mode: 'loop' | 'timed' | 'once'
  rate?: number
  u?: number
  from?: number
  to?: number
  t?: number
}

function pickClip(sim: ChaseSim, p: ChaseRunner, size: number, lead: number): ClipPick {
  const u = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : 1
  switch (p.state) {
    case 'ready':
      // Décompte : accroupi, prêt à partir
      return { clip: 'ready', mode: 'timed', u: 0.08 }
    case 'run': {
      if (sim.phase === 'play' && sim.playT < 0.5) return { clip: 'ready', mode: 'timed', u: 0.15 + (sim.playT / 0.5) * 0.85 }
      if (p.speed < 0.4) return { clip: 'idle', mode: 'loop', rate: 1 }
      // Barre basse toute proche : il se baisse déjà, la tête passe dessous
      if (lead > 0) return { clip: 'slide', mode: 'timed', u: lead }
      // Réception d'un saut : les jambes amortissent en gardant l'élan
      if (p.landT > 0 && p.speed > 1.5) return { clip: 'land', mode: 'timed', u: 1 - p.landT / 0.3 }
      const clip: ChaseClip = p.lookBack ? 'lookBack' : p.sprinting ? 'sprint' : p.speed < 3.8 ? 'jog' : 'run'
      return { clip, mode: 'loop', rate: Math.max(0.5, Math.min(1.7, p.speed / (LOOP_SPEED[clip]! * size))) }
    }
    case 'jump':
      // Le clip dure un saut à plat ; plus long, la pose de réception est tenue
      return { clip: 'jump', mode: 'timed', u }
    case 'fall':
      return { clip: 'fall', mode: 'once', t: p.stateT }
    case 'vault': {
      // Les mains tombent sur le bloc, qu'il soit franchi de près ou de loin
      const d = Math.max(0.5, Math.hypot(p.toX - p.fromX, p.toZ - p.fromZ))
      const s = Math.hypot(p.x - p.fromX, p.z - p.fromZ) / d
      return { clip: 'vault', mode: 'timed', u: vaultTime(s < p.mid ? (s / p.mid) * 0.5 : 0.5 + ((s - p.mid) / (1 - p.mid)) * 0.5) }
    }
    case 'turn180':
      return { clip: Math.sin(p.turnTo - p.turnFrom) > 0 ? 'turnL' : 'turnR', mode: 'timed', u }
    case 'slide':
      return { clip: 'slide', mode: 'timed', u: Math.max(u, lead) }
    case 'wallRun':
      return { clip: p.wallSide > 0 ? 'wallRunL' : 'wallRunR', mode: 'timed', u }
    case 'roll':
    case 'dodgeL':
    case 'dodgeR':
    case 'climbUp':
    case 'climbHigh':
    case 'hang':
    case 'swing':
    case 'release':
    case 'lunge':
    case 'stumble':
      return { clip: p.state, mode: 'timed', u }
    case 'caught':
    case 'grab':
      if (!sim.hold) return { clip: 'idle', mode: 'loop', rate: 1 }
      return { clip: PRISES[sim.hold.id][p.state === 'grab' ? 'chat' : 'souris'].clip as ChaseClip, mode: 'once', t: p.stateT }
    case 'cheer':
      return p.stateT < 1.1 ? { clip: 'flip', mode: 'once', t: p.stateT } : { clip: 'idle', mode: 'loop', rate: 1 }
    case 'taunt':
      return { clip: 'taunt', mode: 'loop', rate: 1 }
    default:
      return { clip: 'idle', mode: 'loop', rate: 1 }
  }
}

/** Marquage au sol : cercle du rôle, et cône de portée de la fente sous le Chat. */
function Marker({ sim, idx }: { sim: ChaseSim; idx: number }) {
  const ring = useRef<THREE.Mesh>(null)
  const cone = useRef<THREE.Mesh>(null)
  const p = sim.players[idx]
  const reach = CHASE.lungeDist + p.mods.lungeReach + CHASE.radius
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: CAT_COLOR, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }), [])
  const coneMat = useMemo(() => new THREE.MeshBasicMaterial({ color: CAT_COLOR, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }), [])
  useFrame(({ clock }) => {
    const role = sim.roleOf(idx)
    const r = ring.current
    const c = cone.current
    if (!r || !c) return
    r.visible = role !== null
    c.visible = role === 'cat' && (sim.phase === 'play' || sim.phase === 'intro')
    if (!role) return
    ringMat.color.set(role === 'cat' ? CAT_COLOR : MOUSE_COLOR)
    const pulse = 1 + Math.sin(clock.elapsedTime * 6) * 0.05
    r.scale.setScalar(pulse)
    // Cône vif quand la fente est prête, éteint pendant la recharge
    coneMat.opacity = p.cd > 0 ? 0.06 : 0.2 + Math.sin(clock.elapsedTime * 5) * 0.05
  })
  return (
    <group position-y={0.03} rotation-x={-Math.PI / 2}>
      <mesh ref={ring} material={ringMat} renderOrder={2}>
        <ringGeometry args={[0.5, 0.62, 48]} />
      </mesh>
      {/* Secteur vers l'avant du perso (+z du modèle = -y local une fois couché) ; le groupe parent suit le cap */}
      <mesh ref={cone} material={coneMat} renderOrder={1}>
        <circleGeometry args={[reach, 32, Math.PI / 2 - 0.42 + Math.PI, 0.84]} />
      </mesh>
    </group>
  )
}

function Runner({ sim, idx, rig }: { sim: ChaseSim; idx: number; rig: ChaseRig }) {
  const group = useRef<THREE.Group>(null)
  const st = useRef({ cur: null as ChaseClip | null, cyc: 0, lead: 0, rope: 0, speed: 0, face: 0, pitch: 0, roll: 0 })
  useEffect(() => {
    const m = RIGS.get(sim) ?? new Map<number, ChaseRig>()
    RIGS.set(sim, m.set(idx, rig))
    return () => {
      m.delete(idx)
    }
  }, [sim, idx, rig])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const g = group.current
    const p = sim.players[idx]
    if (!g || !p) return
    const active = sim.roleOf(idx) !== null || ((sim.phase === 'versus' || sim.phase === 'matchEnd') && (idx === sim.a || idx === sim.b))
    g.visible = active
    if (!active) return
    g.position.set(p.x, p.y, p.z)
    g.rotation.y = p.face
    // Corde : le corps suit la prise qui se déplace, puis part de là
    if (p.swing?.kind === 'rope') st.current.rope = Math.sin(ropeAngle(p)) * (rope.top - SWING_H)
    const away = p.swing ? st.current.rope : p.state === 'release' ? st.current.rope * (1 - p.stateT / p.stateDur) : (st.current.rope = 0)
    g.position.x += p.dirX * away
    g.position.z += p.dirZ * away
    const s = st.current
    if (p.state === 'run') {
      const d = p.speed > 1.5 && p.autoLock <= 0 && sim.phase === 'play' ? sim.barDist(p) : Infinity
      s.lead = d < DUCK ? Math.max(s.lead, 0.2 * (1 - Math.max(0, d - CHASE.autoReach) / (DUCK - CHASE.autoReach))) : 0
    } else if (p.state !== 'slide') s.lead = 0
    const pick = pickClip(sim, p, rig.size, s.lead)
    const next = rig.actions[pick.clip] ?? rig.actions.idle
    if (!next) return
    if (s.cur !== pick.clip) {
      const prev = s.cur ? rig.actions[s.cur] : null
      next.reset()
      next.timeScale = 0
      next.play()
      if (prev && prev !== next) prev.crossFadeTo(next, FADE[pick.clip] ?? 0.15, false)
      // Boucle → boucle : même phase de foulée ; sinon le clip repart de zéro
      if (pick.mode !== 'loop') s.cyc = 0
      s.cur = pick.clip
    }
    const dur = next.getClip().duration
    if (pick.mode === 'loop') {
      s.cyc = (s.cyc + (dt * (pick.rate ?? 1)) / dur) % 1
      next.time = s.cyc * dur
    } else if (pick.mode === 'timed') {
      const from = pick.from ?? 0
      const to = pick.to ?? 1
      next.time = Math.min(dur - 1e-3, (from + (to - from) * (pick.u ?? 0)) * dur)
    } else next.time = Math.min(dur - 1e-3, pick.t ?? 0)
    restore(rig)
    rig.mixer.update(dt)
    // Doigts : détendus en course, ouverts pour saisir ou s'accrocher ; les prises les règlent ensuite (<Holds>)
    const open = p.state === 'lunge' || p.state === 'vault' || (p.state === 'grab' && p.stateT < 0.25)
    const shut = p.state === 'hang' || p.state === 'swing'
    if (p.state !== 'grab' || !sim.hold || open) for (const h of [rig.hands.L, rig.hands.R]) setHand(h, open ? -0.35 : shut ? 0.9 : p.state === 'run' ? 0.35 : 0.1, open ? 1 : 0, 1 - Math.exp(-dt * 14))
    // Poids du corps : penché dans l'accélération et dans le virage, en arrière au freinage (pieds fixes)
    let pitch = 0
    let roll = 0
    if (dt > 1e-4 && (p.state === 'run' || p.state === 'turn180')) {
      const turn = Math.atan2(Math.sin(p.face - s.face), Math.cos(p.face - s.face)) / dt
      pitch = Math.max(-0.24, Math.min(0.2, Math.atan((p.speed - s.speed) / dt / G) * 0.35))
      roll = Math.max(-0.38, Math.min(0.38, Math.atan((p.speed * turn) / G) * 0.42))
    }
    s.speed = p.speed
    s.face = p.face
    const k = 1 - Math.exp(-dt * 10)
    s.pitch += (pitch - s.pitch) * k
    s.roll += (roll - s.roll) * k
    rig.root.rotation.set(s.pitch, 0, -s.roll)
  }, -0.5)
  return (
    <group ref={group} visible={false}>
      <primitive object={rig.root} />
      <Marker sim={sim} idx={idx} />
    </group>
  )
}

/** Prise à deux : une fois les deux corps posés, les mains du Chat puis celles de la Souris vont sur l'autre. */
export function Holds({ sim }: { sim: ChaseSim }) {
  const st = useRef({ back: 0, dir: new THREE.Vector3() })
  useFrame((_, rawDt) => {
    const h = sim.hold
    const rigs = RIGS.get(sim)
    const cat = rigs?.get(sim.cat)
    const mouse = rigs?.get(sim.mouse)
    const s = st.current
    if (!h || !cat || !mouse || sim.players[sim.cat].state !== 'grab') {
      s.back = 0
      for (const r of [cat, mouse]) {
        if (!r) continue
        r.fix.clear()
        r.grip.L = r.grip.R = null
        r.out.L.set(0, 0, 0)
        r.out.R.set(0, 0, 0)
      }
      return
    }
    const dt = Math.min(rawDt, 0.05)
    const pr = PRISES[h.id]
    const [ga, gb] = [cat.root.parent!, mouse.root.parent!]
    for (const g of [ga, gb]) g.updateMatrixWorld(true)
    // Deux corps épais ne tiennent pas dans l'écart réglé sur Blaze : chacun recule de moitié, à l'affichage seulement
    // De face, le Chat recule devant elle, une main d'épaisseur entre les bustes ; sinon derrière, et au-dessus une fois au sol
    const side = h.id === 'face' ? 1 : -1
    s.dir.set(Math.sin(h.face) * side, h.id === 'plaquage' ? 1.2 * Math.min(1, Math.max(0, (h.t - 0.75) / 0.25)) : 0, Math.cos(h.face) * side).normalize()
    s.back += (backOff(cat, mouse, s.dir, h.id === 'face' ? 0.05 : 0, 0.6, h.id === 'plaquage') - s.back) * (1 - Math.exp(-dt * 14))
    ga.position.x += (s.dir.x * s.back) / 2
    ga.position.z += (s.dir.z * s.back) / 2
    // Celui qui est dessous reste au sol
    ga.position.y += s.dir.y * s.back
    gb.position.x -= (s.dir.x * s.back) / 2
    gb.position.z -= (s.dir.z * s.back) / 2
    for (const g of [ga, gb]) g.updateMatrixWorld(true)
    keep(cat)
    keep(mouse)
    // D'abord celui dont les mains vont sur le corps, puis celui qui s'adapte aux bras de l'autre
    const one = [cat, mouse, pr.chat] as const
    const two = [mouse, cat, pr.souris] as const
    const [first, then] = h.id === 'face' ? [two, one] : [one, two]
    holdBody(first[0], first[1], first[2].tenues, h.t, dt)
    clearArms(first[0], first[1], dt, (n) => !/^(sh|el|hand)/.test(n))
    holdBody(then[0], then[1], then[2].tenues, h.t, dt)
    clearArms(then[0], then[1], dt)
    const k = 1 - Math.exp(-dt * 14)
    for (const [who, other, c] of [
      first,
      then,
    ] as const)
      for (const q of ['L', 'R'] as const) {
        const held = c.tenues.some((x) => x.main === `hand${q}` && h.t > x.w[0] && h.t < x.w[3])
        wrapFingers(who, other, q, held ? 0.7 : 0.1, k)
      }
    settle(cat, dt)
    settle(mouse, dt)
    surfaceHands(first[0], first[1], dt)
    surfaceHands(then[0], then[1], dt)
  }, -0.25)
  return null
}

const TRAIL = 28

/** Ruban lumineux derrière le coureur : esquive de justesse (0,7 s) et coup de pouce du public. */
function Trail({ sim, idx }: { sim: ChaseSim; idx: number }) {
  const st = useRef({ t: 0, a: 0 })
  const ref = useRef<THREE.Mesh>(null)
  const { geo, mat, pts } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3))
    const alpha = new Float32Array(TRAIL * 8)
    const ix: number[] = []
    for (let i = 0; i < TRAIL; i++) {
      const k = (1 - i / (TRAIL - 1)) * 0.9
      alpha.set([1, 1, 1, k * 0.45, 1, 1, 1, k], i * 8)
      if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    }
    g.setAttribute('color', new THREE.BufferAttribute(alpha, 4))
    g.setIndex(ix)
    const m = new THREE.MeshBasicMaterial({ color: sim.players[idx].color, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    return { geo: g, mat: m, pts: [] as THREE.Vector3[] }
  }, [sim, idx])
  useEffect(() => {
    const off = sim.on((e) => {
      if (e.type === 'nearMiss' && e.mouse === idx) st.current.t = 0.7
    })
    return () => {
      off()
      geo.dispose()
      mat.dispose()
    }
  }, [sim, idx, geo, mat])
  useFrame((_, dt) => {
    const m = ref.current
    const p = sim.players[idx]
    if (!m || !p) return
    const s = st.current
    s.t = Math.max(0, s.t - dt)
    const on = sim.roleOf(idx) !== null && sim.phase === 'play' && (s.t > 0 || p.boostT > 0)
    s.a += ((on ? 1 : 0) - s.a) * Math.min(1, dt * (on ? 16 : 5))
    m.visible = s.a > 0.02
    if (!m.visible) {
      pts.length = 0
      return
    }
    pts.unshift(new THREE.Vector3(p.x, p.y, p.z))
    if (pts.length > TRAIL) pts.pop()
    const a = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < TRAIL; i++) {
      const q = pts[Math.min(i, pts.length - 1)]
      const w = 0.42 * (1 - (i / TRAIL) * 0.6)
      a.setXYZ(i * 2, q.x, q.y + 0.85 - w, q.z)
      a.setXYZ(i * 2 + 1, q.x, q.y + 0.85 + w, q.z)
    }
    a.needsUpdate = true
    mat.opacity = s.a
  })
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}

function RunnerModel({ sim, idx, char }: { sim: ChaseSim; idx: number; char: ChaseCharId }) {
  const rig = useChaseRig(char)
  return <Runner sim={sim} idx={idx} rig={rig} />
}

export function ChasePlayer({ sim, idx, char }: { sim: ChaseSim; idx: number; char: ChaseCharId }) {
  return (
    <Suspense fallback={null}>
      <RunnerModel sim={sim} idx={idx} char={char} />
      <Trail sim={sim} idx={idx} />
    </Suspense>
  )
}
