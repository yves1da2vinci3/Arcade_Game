/**
 * Un perso du Relais des Lanternes : choisit le geste d'après l'état de la simulation, puis pose les mains sur ce qu'il tient
 * (corde, manivelle, levier, mains du partenaire). La course, les sauts et la grimpe sont ceux de Chat & Souris.
 */
import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { R } from '../../game/relais/config'
import { hauteur } from '../../game/relais/level'
import { dessus } from '../../game/relais/terrain'
import type { RelaisSim, Runner } from '../../game/relais/sim'
import type { ChaseCharId } from '../../game/chase/types'
import { useChaseRig, type ChaseRig } from '../chase/chaseRig'
import { setHand } from '../chase/doigts'
import { keep, reachArm, restore } from '../chase/tenue'
import { cap, monde } from './chemin'
import { crankPhase, leverAngle, TEAM_COLOR, TREUIL, treuilAngle, type BodyPoints, type RelaisFx } from './scene'

const url = (id: ChaseCharId) => `${import.meta.env.BASE_URL}models/relais/${id}.glb`

interface Pick {
  clip: string
  mode: 'loop' | 'timed'
  rate?: number
  u?: number
  fade?: number
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/** Appuis qui bougent sous les pieds. */
const MOUVANT = ['radeau', 'baquet', 'cran', 'lame']
const auTreuil = (p: Runner) => !!p.post?.treuil && (p.state === 'plant' || p.state === 'pull')

function pick(sim: RelaisSim, p: Runner, size: number, fx: RelaisFx): Pick {
  const u = p.dur > 0 ? clamp(p.t / p.dur) : 1
  if (auTreuil(p)) return { clip: 'r:winch', mode: 'timed', u: fx.treuil, fade: 0.16 }
  switch (p.state) {
    case 'run': {
      const v = Math.abs(p.vx)
      // Sur la neige, sans pousser ou à contresens : il se laisse glisser
      if (p.grounded?.glisse && v > 1.1 && sim.inputs[p.idx].x * p.vx <= 0) return { clip: 'r:slide', mode: 'loop', rate: 1, fade: 0.14 }
      if (p.landT > 0 && v > 1.5) return { clip: 'land', mode: 'timed', u: 1 - p.landT / 0.25, fade: 0.06 }
      if (v < 0.5 && p.grounded && MOUVANT.includes(p.grounded.kind)) return { clip: 'r:balance', mode: 'loop', rate: 1, fade: 0.2 }
      if (v < 0.5) return { clip: 'idle', mode: 'loop', rate: 1, fade: 0.18 }
      const clip = v < 3 ? 'jog' : v < 5.1 ? 'run' : 'sprint'
      return { clip, mode: 'loop', rate: clamp(v / ({ jog: 3, run: 4.6, sprint: 6 }[clip] * size), 0.5, 1.7) }
    }
    case 'jump':
      return { clip: 'jump', mode: 'timed', u: clamp(0.5 - p.vy / (2 * (p.big ? 10 : R.jump[p.role])), 0.05, 0.8), fade: 0.08 }
    case 'climb':
      return { clip: p.topY - p.fromY < 1.35 ? 'climbUp' : 'climbHigh', mode: 'timed', u, fade: 0.09 }
    case 'swing': {
      // De l'arrière (0) à l'avant (1) de l'arc, dans le sens où il regarde
      const k = sim.lock
      const a = k ? Math.atan2(p.x - k.pivot[0], Math.max(0.3, k.pivot[1] - p.y - R.waist)) * p.face : 0
      return { clip: 'r:swing', mode: 'timed', u: k?.pulley ? clamp(0.5 + a / 1.7, 0.02, 0.98) : 0.55, fade: 0.18 }
    }
    case 'plant':
      return { clip: 'r:plant', mode: 'loop', rate: 1, fade: 0.16 }
    case 'crank':
      return { clip: 'r:crank', mode: 'timed', u: crankPhase(sim) % 1, fade: 0.18 }
    case 'lever':
    case 'gong':
      return { clip: `r:${p.state}`, mode: 'timed', u, fade: 0.1 }
    case 'boost':
      return { clip: 'r:boost', mode: 'timed', u: clamp(p.t / 0.67), fade: 0.05 }
    case 'boosted':
      return { clip: 'r:boosted', mode: 'timed', u: clamp(p.t / 0.36), fade: 0.07 }
    case 'pull':
    case 'hoisted':
    case 'offer':
    case 'prime':
    case 'cheer':
    case 'tug':
      return { clip: `r:${p.state}`, mode: 'loop', rate: 1, fade: 0.14 }
    case 'fall':
      // Au-dessus de l'eau, sous le niveau d'où il vient : il se voit tomber dedans
      if (sim.eau > -50 && p.y < p.floorY - 0.5 && p.y < sim.eau + 2) return { clip: 'r:plouf', mode: 'timed', u: clamp(p.t / 0.6), fade: 0.1 }
      return { clip: 'fall', mode: 'timed', u: clamp(p.t / 0.6), fade: 0.16 }
    default:
      return { clip: 'idle', mode: 'loop', rate: 1 }
  }
}

const UP = new THREE.Vector3(0, 1, 0)
const v0 = new THREE.Vector3()
const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const v3 = new THREE.Vector3()
const vD = new THREE.Vector3()
const vL = new THREE.Vector3()
const vR = new THREE.Vector3()

/** Amène la paume (et non le poignet) sur un point. */
function palmTo(rig: ChaseRig, side: 'L' | 'R', at: THREE.Vector3, k: number, coude?: THREE.Vector3) {
  const sh = rig.bones[`sh${side}`]
  if (!sh) return
  sh.getWorldPosition(v3)
  v3.subVectors(at, v3).normalize()
  reachArm(rig, `hand${side}`, v2.copy(at).addScaledVector(v3, -0.075 * rig.size), k, coude)
}

/** Nacelle des spectateurs : place de l'équipe qui attend, à côté du cadre de l'action. */
export const nacelle = { at: new THREE.Vector3(4, 1.3, -2.7), cap: 0 }

function Body({ sim, fx, idx, rig, extra }: { sim: RelaisSim; fx: RelaisFx; idx: number; rig: ChaseRig; extra: Record<string, THREE.AnimationAction> }) {
  const group = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const st = useRef({ cur: '', cyc: 0, yaw: Math.PI / 2, z: 0, hold: 0, off: new THREE.Vector3(), x: 0, pts: { waist: new THREE.Vector3(), hands: [new THREE.Vector3(), new THREE.Vector3()] } as BodyPoints & { hands: THREE.Vector3[] } })
  useFrame((_, raw) => {
    const g = group.current
    const p = sim.players[idx]
    if (!g || !p) return
    const dt = Math.min(raw, 0.05)
    const s = st.current
    const watch = p.state === 'watch'

    // ── Geste ──
    const c = pick(sim, p, rig.size, fx)
    const act = (n: string) => (n.startsWith('r:') ? extra[n.slice(2)] : rig.actions[n as keyof ChaseRig['actions']]) ?? rig.actions.idle!
    const next = act(c.clip)
    if (s.cur !== c.clip) {
      const prev = s.cur ? act(s.cur) : null
      const run = ['jog', 'run', 'sprint']
      if (!(run.includes(s.cur) && run.includes(c.clip))) s.cyc = 0
      next.reset()
      next.timeScale = 0
      next.play()
      if (prev && prev !== next) prev.crossFadeTo(next, c.fade ?? 0.13, false)
      s.cur = c.clip
    }
    const dur = next.getClip().duration
    if (c.mode === 'loop') {
      s.cyc = (s.cyc + (dt * (c.rate ?? 1)) / dur) % 1
      next.time = s.cyc * dur
    } else next.time = Math.min(dur - 1e-3, clamp(c.u ?? 0) * dur)
    restore(rig)
    rig.mixer.update(dt)

    // ── Place : une ligne par équipier, réunis pour la courte échelle ──
    const duoUp = p.state === 'offer' || p.state === 'boost' || p.state === 'boosted' || p.state === 'swing' || p.state === 'hoisted' || p.state === 'gong' || p.state === 'lever'
    const lane = watch ? 0 : duoUp ? 0 : p.role === 'sauteur' ? 0.24 : -0.24
    s.z += (lane - s.z) * (1 - Math.exp(-dt * 9))
    const route = watch ? nacelle.cap : cap(p.x)
    const flat = watch ? sim.players.filter((q) => q.state === 'watch') : []
    if (watch) g.position.set((flat.indexOf(p) - (flat.length - 1) / 2) * Math.min(1.5, 3.2 / flat.length), 0, 0).applyAxisAngle(UP, route).add(nacelle.at)
    else monde(p.x, p.y + p.lift, s.z, g.position)
    // Mis en place par la simulation (courte échelle, levier, gong) : il y glisse au lieu de sauter
    const jumpX = s.x - p.x
    if (['boosted', 'lever', 'gong', 'crank'].includes(p.state) && Math.abs(jumpX) > 0.12 && Math.abs(jumpX) < 1.6) s.off.add(v0.set(jumpX, 0, 0).applyAxisAngle(UP, route))
    s.x = p.x
    // Il se retourne en passant face à la caméra
    const yaw = watch ? -0.35 : p.state === 'cheer' ? 0.25 : p.face > 0 ? Math.PI / 2 : -Math.PI / 2
    s.yaw += (yaw - s.yaw) * (1 - Math.exp(-dt * 15))
    const turn = s.yaw + route
    g.rotation.y = turn
    g.updateMatrixWorld(true)

    // ── Mains ──
    keep(rig)
    const to = fx.next.get(idx)
    const rope = p.state === 'plant' || p.state === 'pull' || p.state === 'tug' || p.state === 'swing' || p.state === 'hoisted'
    s.hold += ((rope ? 1 : 0) - s.hold) * (1 - Math.exp(-dt * 13))
    const hands = [rig.bones.handL, rig.bones.handR]
    s.pts.hands.length = 0
    let curl = p.state === 'run' && Math.abs(p.vx) > 1 ? 0.45 : 0.15
    if (rope && to) {
      const hang = p.state === 'swing' || p.state === 'hoisted'
      const chest = rig.bones.chest!.getWorldPosition(v0)
      if (hang) {
        // Pendu : la corde passe dans ses deux mains, au-dessus de la tête, dans l'axe de l'appui
        monde(p.x, p.y + R.waist, s.z, v1)
        const dir = vD.subVectors(to, v1)
        const d = dir.length()
        dir.normalize()
        const beat = p.state === 'hoisted' ? Math.sin(s.cyc * Math.PI * 2) * 0.09 : 0
        const hi = Math.min(d, 0.98 * rig.size + 0.09 + beat)
        const lo = Math.min(d * 0.8, 0.76 * rig.size - beat)
        vR.copy(v1).addScaledVector(dir, hi)
        vL.copy(v1).addScaledVector(dir, lo)
        // Le corps se cale sous ses mains
        v2.copy(vL).add(vR).multiplyScalar(0.5)
        const mid = hands[0]!.getWorldPosition(new THREE.Vector3()).add(hands[1]!.getWorldPosition(v3)).multiplyScalar(0.5)
        s.off.lerp(v2.sub(mid).clampLength(0, 0.55), 1 - Math.exp(-dt * 16))
        g.position.add(s.off)
        g.updateMatrixWorld(true)
      } else {
        // Debout : la corde sort du poing avant vers l'appui, et file à la ceinture
        const dir = vD.subVectors(to, chest).normalize()
        v1.copy(chest).add(v2.set(Math.sin(turn) * 0.1, -0.22 * rig.size, Math.cos(turn) * 0.1))
        const a = p.state === 'pull' ? s.cyc : 0
        const saw = (w: number) => (w < 0.6 ? 0.5 - 0.34 * clamp(w / 0.6) : 0.16 + 0.34 * clamp((w - 0.6) / 0.4))
        const da = p.state === 'pull' ? saw(a) : 0.46
        const db = p.state === 'pull' ? saw((a + 0.5) % 1) : 0.24
        vR.copy(v1).addScaledVector(dir, db * rig.size)
        vL.copy(v1).addScaledVector(dir, da * rig.size)
        s.off.multiplyScalar(0.8)
      }
      const treuil = auTreuil(p)
      if (treuil) {
        // Une main sur le levier, l'autre guide la corde
        const a = treuilAngle(fx)
        monde(p.post!.x + TREUIL.dx + TREUIL.bras * Math.sin(a), p.y + TREUIL.y + TREUIL.bras * Math.cos(a), TREUIL.z + 0.02, vL)
        vR.copy(v1).addScaledVector(vD.subVectors(to, v1).normalize(), 0.34 * rig.size)
      }
      palmTo(rig, 'L', vL, s.hold)
      palmTo(rig, 'R', vR, s.hold)
      if (treuil) s.pts.hands.push(vR.clone())
      else s.pts.hands.push(...(vL.distanceTo(to) < vR.distanceTo(to) ? [vL.clone(), vR.clone()] : [vR.clone(), vL.clone()]))
      curl = 0.95
    } else {
      s.off.multiplyScalar(Math.exp(-dt * 14))
      if (s.off.lengthSq() > 1e-6) {
        g.position.add(s.off)
        g.updateMatrixWorld(true)
      }
      const k = clamp(p.t / 0.16)
      if (p.state === 'crank') {
        // La poignée sort du moyeu vers la caméra : les deux mains côte à côte dessus
        const a = crankPhase(sim) * Math.PI * 2
        const [cx, cy] = [sim.sec.crank! + 0.24 * Math.sin(a), hauteur(sim.sec.crank!) + 1 + 0.24 * Math.cos(a)]
        palmTo(rig, 'L', monde(cx, cy, -0.14, vL), k)
        palmTo(rig, 'R', monde(cx, cy, -0.3, vR), k)
        curl = 0.95
      } else if (p.state === 'lever') {
        const a = leverAngle(sim)
        const w = clamp(p.t / 0.17) * (1 - clamp((p.t / p.dur - 0.85) / 0.15))
        const [lx, ly] = [sim.sec.lever! + 0.85 * Math.sin(a), hauteur(sim.sec.lever!) + 0.25 + 0.85 * Math.cos(a)]
        palmTo(rig, 'L', monde(lx, ly, -0.11, vL), w)
        palmTo(rig, 'R', monde(lx, ly, 0.11, vR), w)
        curl = 0.9 * w
      } else if (p.state === 'boost') {
        // Les mains en coupe suivent la semelle du partenaire jusqu'au départ
        const foot = fx.bodies.get(sim.mate(p).idx)
        const w = 1 - clamp((p.t - R.boostTime) / 0.06)
        if (foot && w > 0 && FEET.has(sim.mate(p).idx)) {
          v0.copy(FEET.get(sim.mate(p).idx)!).add(v1.set(0, -0.1 * rig.size, 0))
          const side = v3.set(0.02, 0, 0.05).applyAxisAngle(UP, route).clone()
          const other = v3.set(0.02, 0, -0.05).applyAxisAngle(UP, route).clone()
          palmTo(rig, 'L', vL.copy(v0).add(side), w * clamp(p.t / 0.06))
          palmTo(rig, 'R', vR.copy(v0).add(other), w * clamp(p.t / 0.06))
        }
        curl = 0.25
      } else if (p.state === 'boosted') {
        // Main gauche sur l'épaule du porteur ; la droite, trop loin de l'autre épaule, s'appuie au côté du genou levé
        const ep = EPAULES.get(sim.mate(p).idx)
        const k = clamp(p.t / 0.06)
        const w = k * (1 - clamp((p.t - 0.24) / 0.08))
        const dehors = vD.set(1, -0.25, 0).applyAxisAngle(UP, turn)
        if (ep && w > 0) palmTo(rig, 'L', vL.copy(ep).addScaledVector(dehors, 0.03).add(v1.set(0, 0.07, 0)), w, dehors)
        dehors.set(-1, 0, 0).applyAxisAngle(UP, turn)
        if (rig.bones.kneeR) palmTo(rig, 'R', rig.bones.kneeR.getWorldPosition(vR).addScaledVector(dehors, 0.11 * rig.size).add(v1.set(0, -0.05 * rig.size, 0)), k, v1.set(-1, -0.7, -0.3).applyAxisAngle(UP, turn))
        curl = 0.3
      } else if (p.state === 'offer') curl = 0.3
      else if (p.state === 'gong') curl = 0.95
      else if (p.state === 'jump' || p.state === 'fall') curl = -0.05
      else if (p.state === 'climb') curl = 0.1
    }
    for (const h of [rig.hands.L, rig.hands.R]) setHand(h, curl, 0, 1 - Math.exp(-dt * 16))
    if (rig.bones.footR) FEET.set(idx, rig.bones.footR.getWorldPosition(FEET.get(idx) ?? new THREE.Vector3()))
    if (rig.bones.shR) EPAULES.set(idx, rig.bones.shR.getWorldPosition(EPAULES.get(idx) ?? new THREE.Vector3()))
    if (p.state === 'gong') fx.gongHand = rig.bones.handR ?? null
    else if (fx.gongHand === rig.bones.handR) fx.gongHand = null

    // ── Points d'attache de la corde ──
    rig.bones.legL!.getWorldPosition(v0).add(rig.bones.legR!.getWorldPosition(v1)).multiplyScalar(0.5)
    s.pts.waist.copy(v0).add(v1.set(Math.sin(turn) * 0.13, 0.1, Math.cos(turn) * 0.13))
    fx.bodies.set(idx, s.pts)

    const m = ring.current
    if (m) {
      m.visible = !watch && sim.phase !== 'RESULT'
      // Rappel de la hauteur : l'anneau reste au sol quand il saute
      const under = sim.solids.reduce((b, q) => (q.on && p.x > q.x0 && p.x < q.x1 && dessus(q, p.x) <= p.y + 0.05 ? Math.max(b, dessus(q, p.x)) : b), -99)
      if (under < -50) m.visible = false
      m.position.y = under + 0.025 - g.position.y
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.75 / (1 + (p.y - under) * 0.5)
    }
  }, -0.5)
  const p = sim.players[idx]
  return (
    <group ref={group}>
      <primitive object={rig.root} />
      <mesh ref={ring} rotation-x={-Math.PI / 2} renderOrder={2}>
        <ringGeometry args={[0.36, 0.44, 40]} />
        <meshBasicMaterial color={p.color} transparent opacity={0.75} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}
const FEET = new Map<number, THREE.Vector3>()
/** Épaule droite de chacun, pour la main de celui qui monte à la courte échelle. */
const EPAULES = new Map<number, THREE.Vector3>()

/** Liseré de lumière à la couleur de l'équipe : la silhouette se détache des bambous et de la brume. Matières copiées, modèles intacts. */
function lisere(root: THREE.Object3D, color: string) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const one = (src: THREE.Material) => {
      const c = src.clone()
      const before = src.onBeforeCompile
      c.onBeforeCompile = (sh, r) => {
        before.call(src, sh, r)
        sh.uniforms.uRim = { value: new THREE.Color(color).lerp(new THREE.Color('#ffe9cf'), 0.35) }
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRim * 0.6 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.6);')
      }
      c.customProgramCacheKey = () => `${src.customProgramCacheKey()}|relais-lisere`
      return c
    }
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material)
  })
}

function Model({ sim, fx, idx, char }: { sim: RelaisSim; fx: RelaisFx; idx: number; char: ChaseCharId }) {
  const rig = useChaseRig(char)
  const { animations } = useGLTF(url(char))
  const extra = useMemo(() => Object.fromEntries(animations.map((a) => [a.name, rig.mixer.clipAction(a)])), [rig, animations])
  useMemo(() => lisere(rig.root, TEAM_COLOR[sim.players[idx].team]), [rig, sim, idx])
  return <Body sim={sim} fx={fx} idx={idx} rig={rig} extra={extra} />
}

export function RelaisPlayer(p: { sim: RelaisSim; fx: RelaisFx; idx: number; char: ChaseCharId }) {
  return (
    <Suspense fallback={null}>
      <Model {...p} />
    </Suspense>
  )
}
