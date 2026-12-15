/**
 * Un coureur de Chat & Souris : modèle texturé + clips de course (mixeur Three.js), marquage au sol de son rôle.
 *
 * Chaque état de la simulation a son clip, enchaîné par un fondu `crossFadeTo(0.15)`. Le temps des clips est
 * piloté ici (timeScale 0, `action.time` posé à chaque image) :
 *   - boucles (jog, course, sprint, regard arrière) : cadence selon la vitesse, phase gardée d'un clip à l'autre ;
 *   - gestes (saut, franchissement, glissade, fente…) : calés sur la durée de l'état dans la simulation ;
 *   - fins de manche (capture, chute, célébrations) : jouées une fois.
 * Une traînée à la couleur du joueur marque l'esquive de justesse et le coup de pouce du public.
 * Pendant l'image figée de la capture, tout s'arrête. Aucun texte au-dessus des persos (règle du projet).
 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CHASE } from '../../game/chase/config'
import type { ChaseRunner, ChaseSim } from '../../game/chase/sim'
import type { ChaseCharId } from '../../game/chase/types'
import { useChaseRig, type ChaseClip, type ChaseRig } from './chaseRig'

export const CAT_COLOR = '#FF2A4B'
export const MOUSE_COLOR = '#00E5FF'

/** Vitesse de course des clips source (m/s) : cadence des boucles. */
const LOOP_SPEED: Partial<Record<ChaseClip, number>> = { jog: 2.9, run: 5.5, sprint: 5.7, lookBack: 2.9 }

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

function pickClip(sim: ChaseSim, p: ChaseRunner): ClipPick {
  const u = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : 1
  switch (p.state) {
    case 'ready':
      // Décompte : accroupi, prêt à partir
      return { clip: 'ready', mode: 'timed', u: 0.08 }
    case 'run': {
      if (sim.phase === 'play' && sim.playT < 0.5) return { clip: 'ready', mode: 'timed', u: 0.15 + (sim.playT / 0.5) * 0.85 }
      if (p.speed < 0.4) return { clip: 'idle', mode: 'loop', rate: 1 }
      const clip: ChaseClip = p.lookBack ? 'lookBack' : p.sprinting ? 'sprint' : p.speed < 3.4 ? 'jog' : 'run'
      return { clip, mode: 'loop', rate: Math.max(0.55, Math.min(1.6, p.speed / LOOP_SPEED[clip]!)) }
    }
    case 'jump':
      // En l'air, la pose d'envol est tenue jusqu'à la réception
      return { clip: 'jump', mode: 'timed', u: Math.min(0.72, u) }
    case 'fall':
      return { clip: 'fall', mode: 'once', t: p.stateT }
    case 'roll':
      // Roulade seule (le plongeon et la relance du clip sont coupés) : lisible à vitesse normale
      return { clip: 'roll', mode: 'timed', u, from: 0.12, to: 0.72 }
    case 'dodgeL':
    case 'dodgeR':
    case 'climbUp':
    case 'climbHigh':
    case 'turn180':
    case 'vault':
    case 'slide':
    case 'wallRun':
    case 'hang':
    case 'lunge':
    case 'stumble':
      return { clip: p.state, mode: 'timed', u }
    case 'swing':
      // Grand balancement vers l'avant
      return { clip: 'swing', mode: 'timed', u, from: 0.05, to: 0.32 }
    case 'release':
      return { clip: 'flip', mode: 'timed', u, from: 0.1, to: 0.85 }
    case 'caught':
      return { clip: 'caught', mode: 'once', t: p.stateT }
    case 'grab':
      return { clip: 'grab', mode: 'once', t: p.stateT }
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
  const st = useRef<{ cur: ChaseClip | null; cyc: number }>({ cur: null, cyc: 0 })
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
    // Capture : bascule immédiate sur la saisie, sans fondu (le bond ne dure que 0,12 s)
    const frozen = sim.phase === 'freeze'

    const pick = pickClip(sim, p)
    const s = st.current
    const next = rig.actions[pick.clip] ?? rig.actions.idle
    if (!next) return
    if (s.cur !== pick.clip) {
      const prev = s.cur ? rig.actions[s.cur] : null
      next.reset()
      next.timeScale = 0
      next.play()
      if (prev && prev !== next) {
        if (frozen) {
          for (const a of Object.values(rig.actions)) if (a && a !== next) a.stop()
          next.setEffectiveWeight(1)
        } else prev.crossFadeTo(next, 0.15, false)
      }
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
    rig.mixer.update(frozen ? 0 : dt)
    // Suspendu : le clip se tient à côté de l'axe, on ramène les mains sur la corde ou la barre
    const side = p.state === 'hang' || p.state === 'swing' ? -0.2 : 0
    rig.root.position.x += (side - rig.root.position.x) * Math.min(1, dt * 14)
  })
  return (
    <group ref={group} visible={false}>
      <primitive object={rig.root} />
      <Marker sim={sim} idx={idx} />
    </group>
  )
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
