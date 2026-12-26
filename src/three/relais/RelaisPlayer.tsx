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
import { BOOST_TIME, type RelaisSim, type Runner } from '../../game/relais/sim'
import type { ChaseCharId } from '../../game/chase/types'
import { useChaseRig, type ChaseRig } from '../chase/chaseRig'
import { setHand } from '../chase/doigts'
import { reachArm } from '../chase/tenue'
import { cap, monde } from './chemin'
import { Raccord } from './raccord'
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

/** Mémoire d'un perso : le geste d'avant, et les petits gestes d'arrêt que la simulation ne connaît pas. */
interface Suite {
  etat: Runner['state']
  de: Runner['state']
  /** Temps depuis le changement d'état. */
  depuis: number
  /** Temps depuis la réception au sol et depuis un coup de frein (grand : jamais). */
  recu: number
  frein: number
  elan: number
  allure: string
  /** Dernière place dans la boucle de traction : elle reste quand la corde se libère. */
  tour: number
}
const ENTREE = 0.32

function pick(sim: RelaisSim, p: Runner, size: number, fx: RelaisFx, s: Suite): Pick {
  const u = p.dur > 0 ? clamp(p.t / p.dur) : 1
  if (auTreuil(p)) return { clip: 'r:winch', mode: 'timed', u: fx.treuil, fade: 0.22 }
  switch (p.state) {
    case 'run': {
      const v = Math.abs(p.vx)
      // Sur la neige, sans pousser ou à contresens : il se laisse glisser
      if (p.grounded?.glisse && v > 1.1 && sim.inputs[p.idx].x * p.vx <= 0) return { clip: 'r:slide', mode: 'loop', rate: 1, fade: 0.2 }
      if (s.recu < 0.25 && v > 1.5) return { clip: 'land', mode: 'timed', u: s.recu / 0.25, fade: 0.1 }
      if (s.recu < 0.42 && v <= 1.5) return { clip: 'r:recep', mode: 'timed', u: s.recu / 0.42, fade: 0.1 }
      if (s.frein < 0.3) return { clip: 'r:freine', mode: 'timed', u: s.frein / 0.3, fade: 0.14 }
      if (v < 0.5) {
        // Il se relève par le même pas, à l'envers
        if ((s.de === 'plant' || s.de === 'pull' || s.de === 'offer') && s.depuis < 0.3) return { clip: s.de === 'offer' ? 'r:offerIn' : 'r:plantIn', mode: 'timed', u: 1 - s.depuis / 0.3, fade: 0.16 }
        if (p.grounded && MOUVANT.includes(p.grounded.kind)) return { clip: 'r:balance', mode: 'loop', rate: 1, fade: 0.25 }
        return { clip: 'idle', mode: 'loop', rate: 1, fade: 0.25 }
      }
      // Une allure garde un peu d'avance : elle ne change pas à chaque image près d'un seuil
      const bas = s.allure === 'jog' ? 3.2 : 2.8
      const haut = s.allure === 'sprint' ? 4.9 : 5.2
      const clip = v < bas ? 'jog' : v < haut ? 'run' : 'sprint'
      s.allure = clip
      return { clip, mode: 'loop', rate: clamp(v / ({ jog: 3, run: 4.6, sprint: 6 }[clip] * size), 0.5, 1.7), fade: 0.18 }
    }
    case 'jump':
      return { clip: 'jump', mode: 'timed', u: clamp(0.5 - p.vy / (2 * (p.big ? 10 : R.jump[p.role])), 0.05, 0.8), fade: 0.14 }
    case 'climb':
      return { clip: p.topY - p.fromY < 1.35 ? 'r:hisseBas' : 'r:hisse', mode: 'timed', u, fade: 0.16 }
    case 'swing': {
      // De l'arrière (0) à l'avant (1) de l'arc, dans le sens où il regarde
      const k = sim.lock
      const a = k ? Math.atan2(p.x - k.pivot[0], Math.max(0.3, k.pivot[1] - p.y - R.waist)) * p.face : 0
      return { clip: 'r:swing', mode: 'timed', u: k?.pulley ? clamp(0.5 + a / 1.7, 0.02, 0.98) : 0.55, fade: 0.24 }
    }
    case 'plant':
      if (s.depuis < ENTREE && s.de === 'run') return { clip: 'r:plantIn', mode: 'timed', u: s.depuis / ENTREE, fade: 0.14 }
      return { clip: 'r:plant', mode: 'loop', rate: 1, fade: 0.2 }
    case 'pull':
      // Chaque traction de la simulation est une demi-boucle : une main, puis l'autre
      return { clip: 'r:pull', mode: 'timed', u: tourDeCorde(sim, s), fade: 0.2 }
    case 'hoisted': {
      const k = sim.lock
      // Il marche sur la paroi, un pas tous les 55 cm ; sinon il se laisse porter
      if (k && (k.aide || sim.players[k.holder].post?.treuil || k.v > 0.2) && Math.abs(p.vy) > 0.15) return { clip: 'r:hoisted', mode: 'timed', u: (((p.y / 1.1) % 1) + 1) % 1, fade: 0.22 }
      return { clip: 'r:pendu', mode: 'loop', rate: 1, fade: 0.22 }
    }
    case 'attrape':
      return { clip: 'r:attrape', mode: 'timed', u, fade: 0.14 }
    case 'crank':
      return { clip: 'r:crank', mode: 'timed', u: crankPhase(sim) % 1, fade: 0.22 }
    case 'lever':
    case 'gong':
      return { clip: `r:${p.state}`, mode: 'timed', u, fade: 0.18 }
    case 'offer':
      if (s.depuis < 0.28) return { clip: 'r:offerIn', mode: 'timed', u: s.depuis / 0.28, fade: 0.14 }
      return { clip: 'r:offer', mode: 'loop', rate: 1, fade: 0.2 }
    case 'boost':
    case 'boosted':
      return { clip: `r:${p.state}`, mode: 'timed', u, fade: 0.14 }
    case 'prime':
    case 'cheer':
    case 'tug':
      return { clip: `r:${p.state}`, mode: 'loop', rate: 1, fade: 0.2 }
    case 'fall':
      // Au-dessus de l'eau, sous le niveau d'où il vient : il se voit tomber dedans
      if (sim.eau > -50 && p.y < p.floorY - 0.5 && p.y < sim.eau + 2) return { clip: 'r:plouf', mode: 'timed', u: clamp(p.t / 0.6), fade: 0.18 }
      return { clip: 'fall', mode: 'timed', u: clamp(p.t / 0.6), fade: 0.24 }
    default:
      return { clip: 'idle', mode: 'loop', rate: 1, fade: 0.25 }
  }
}
/** Avancée dans la boucle de deux tractions. */
const tourDeCorde = (sim: RelaisSim, s: Suite) => (s.tour = sim.lock ? ((sim.lock.tour % 2) + sim.lock.phase) / 2 : s.tour)
/** Distance de la main au corps pendant la traction (même loi dans scripts/relais/gestes.mjs) : elle tire, tient, puis repart devant. */
const main = (u: number) => (u < 0.35 ? 0.5 - 0.34 * lisse(u / 0.35) : u < 0.85 ? 0.16 : 0.16 + 0.34 * lisse((u - 0.85) / 0.15))
const lisse = (u: number) => u * u * (3 - 2 * u)

/** Valeur et vitesse : elle rejoint sa cible sans départ brusque ni rebond. */
type Ressort = [x: number, v: number]
function suivreR(s: Ressort, to: number, w: number, dt: number) {
  const x = s[0] - to
  const k = s[1] + w * x
  const e = Math.exp(-w * dt)
  s[0] = to + (x + k * dt) * e
  s[1] = (s[1] - w * k * dt) * e
}
/** La même chose pour un point. */
function glisser(x: THREE.Vector3, v: THREE.Vector3, to: THREE.Vector3, w: number, dt: number) {
  for (const i of ['x', 'y', 'z'] as const) {
    const r: Ressort = [x[i], v[i]]
    suivreR(r, to[i], w, dt)
    ;[x[i], v[i]] = r
  }
}
const ZERO = new THREE.Vector3()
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
  const raccord = useMemo(() => new Raccord(rig.bones), [rig])
  const suite = useRef<Suite>({ etat: 'watch', de: 'watch', depuis: 9, recu: 9, frein: 9, elan: 0, allure: 'jog', tour: 0 })
  const st = useRef({ cur: '', cyc: 0, yaw: [Math.PI / 2, 0] as Ressort, z: [0, 0] as Ressort, off: new THREE.Vector3(), offV: new THREE.Vector3(), pts: { waist: new THREE.Vector3(), hands: [new THREE.Vector3(), new THREE.Vector3()] } as BodyPoints & { hands: THREE.Vector3[] } })
  useFrame((_, raw) => {
    const g = group.current
    const p = sim.players[idx]
    if (!g || !p) return
    const dt = Math.min(raw, 0.05)
    const s = st.current
    const watch = p.state === 'watch'

    // ── Geste ──
    const m0 = suite.current
    m0.depuis += dt
    m0.recu += dt
    m0.frein += dt
    if (m0.etat !== p.state) {
      if (p.state === 'run' && ['jump', 'fall', 'swing', 'hoisted'].includes(m0.etat)) m0.recu = 0
      m0.de = m0.etat
      m0.etat = p.state
      m0.depuis = 0
      m0.frein = 9
    }
    // Coup de frein : lancé, il lâche le joystick ou repart à l'opposé
    const v = Math.abs(p.vx)
    const pousse = sim.inputs[idx].x * p.vx > 0.1
    if (p.state === 'run' && p.grounded && !p.grounded.glisse && !p.va && m0.elan > 4 && v < m0.elan - 0.3 && !pousse && m0.frein > 0.5 && m0.recu > 0.3) m0.frein = 0
    if (pousse && v > 2.5) m0.frein = 9
    m0.elan = p.state === 'run' ? v : 0
    const c = pick(sim, p, rig.size, fx, m0)
    const act = (n: string) => (n.startsWith('r:') ? extra[n.slice(2)] : rig.actions[n as keyof ChaseRig['actions']]) ?? rig.actions.idle!
    const next = act(c.clip)
    if (s.cur !== c.clip) {
      const prev = s.cur ? act(s.cur) : null
      const run = ['jog', 'run', 'sprint']
      if (!(run.includes(s.cur) && run.includes(c.clip))) s.cyc = 0
      next.reset()
      next.timeScale = 0
      next.play()
      if (prev && prev !== next) prev.stop()
      raccord.couper(c.fade ?? 0.2)
      s.cur = c.clip
    }
    const dur = next.getClip().duration
    if (c.mode === 'loop') {
      s.cyc = (s.cyc + (dt * (c.rate ?? 1)) / dur) % 1
      next.time = s.cyc * dur
    } else next.time = Math.min(dur - 1e-3, clamp(c.u ?? 0) * dur)
    raccord.rendre()
    rig.mixer.update(dt)
    raccord.relever()

    // ── Place : une ligne par équipier, réunis pour la courte échelle ──
    const duoUp = p.state === 'offer' || p.state === 'boost' || p.state === 'boosted' || p.vol || p.state === 'attrape' || p.state === 'climb' || p.state === 'swing' || p.state === 'hoisted' || p.state === 'gong' || p.state === 'lever'
    const lane = watch ? 0 : duoUp ? 0 : p.role === 'sauteur' ? 0.24 : -0.24
    suivreR(s.z, lane, 14, dt)
    const route = watch ? nacelle.cap : cap(p.x)
    const flat = watch ? sim.players.filter((q) => q.state === 'watch') : []
    if (watch) g.position.set((flat.indexOf(p) - (flat.length - 1) / 2) * Math.min(1.5, 3.2 / flat.length), 0, 0).applyAxisAngle(UP, route).add(nacelle.at)
    else monde(p.x, p.y + p.lift, s.z[0], g.position)
    // Il se retourne en passant face à la caméra
    const yaw = watch ? -0.35 : p.state === 'cheer' ? 0.25 : p.face > 0 ? Math.PI / 2 : -Math.PI / 2
    suivreR(s.yaw, yaw, 19, dt)
    const turn = s.yaw[0] + route
    g.rotation.y = turn
    g.updateMatrixWorld(true)

    // ── Mains ──
    const to = fx.next.get(idx)
    const rope = p.state === 'plant' || p.state === 'pull' || p.state === 'tug' || p.state === 'swing' || p.state === 'hoisted' || p.state === 'attrape'
    const hands = [rig.bones.handL, rig.bones.handR]
    s.pts.hands.length = 0
    let curl = p.state === 'run' && Math.abs(p.vx) > 1 ? 0.45 : 0.15
    if (rope && to) {
      const prise = p.state === 'attrape'
      const hang = p.state === 'swing' || p.state === 'hoisted' || prise
      const chest = rig.bones.chest!.getWorldPosition(v0)
      if (hang) {
        // Pendu : la corde passe dans ses deux mains, au-dessus de la tête, dans l'axe de l'appui
        monde(p.x, p.y + R.waist, s.z[0], v1)
        const dir = vD.subVectors(to, v1)
        const d = dir.length()
        dir.normalize()
        // En marchant sur la paroi, ses mains montent l'une après l'autre
        const beat = p.state === 'hoisted' && s.cur === 'r:hoisted' ? Math.sin((p.y / 1.1) * Math.PI * 2) * 0.09 : 0
        const hi = Math.min(d, 0.98 * rig.size + 0.09 + beat)
        const lo = Math.min(d * 0.8, 0.76 * rig.size - beat)
        vR.copy(v1).addScaledVector(dir, hi)
        vL.copy(v1).addScaledVector(dir, lo)
        // Le corps se cale sous ses mains
        v2.copy(vL).add(vR).multiplyScalar(0.5)
        const mid = hands[0]!.getWorldPosition(new THREE.Vector3()).add(hands[1]!.getWorldPosition(v3)).multiplyScalar(0.5)
        if (!prise) glisser(s.off, s.offV, v2.sub(mid).clampLength(0, 0.55), 24, dt)
        g.position.add(s.off)
        g.updateMatrixWorld(true)
      } else {
        // Debout : la corde sort du poing avant vers l'appui, et file à la ceinture
        const dir = vD.subVectors(to, chest).normalize()
        v1.copy(chest).add(v2.set(Math.sin(turn) * 0.1, -0.22 * rig.size, Math.cos(turn) * 0.1))
        const a = tourDeCorde(sim, m0)
        const da = p.state === 'pull' ? main(a) : 0.46
        const db = p.state === 'pull' ? main((a + 0.5) % 1) : 0.24
        vR.copy(v1).addScaledVector(dir, db * rig.size)
        vL.copy(v1).addScaledVector(dir, da * rig.size)
        glisser(s.off, s.offV, ZERO, 20, dt)
      }
      const treuil = auTreuil(p)
      if (treuil) {
        // Une main sur le levier, l'autre guide la corde
        const a = treuilAngle(fx)
        monde(p.post!.x + TREUIL.dx + TREUIL.bras * Math.sin(a), p.y + TREUIL.y + TREUIL.bras * Math.cos(a), TREUIL.z + 0.02, vL)
        vR.copy(v1).addScaledVector(vD.subVectors(to, v1).normalize(), 0.34 * rig.size)
      }
      const w = prise ? lisse(clamp((p.t / p.dur - 0.25) / 0.55)) : 1
      palmTo(rig, 'L', vL, w)
      palmTo(rig, 'R', vR, w)
      curl = 0.2 + 0.75 * w
    } else {
      glisser(s.off, s.offV, ZERO, 20, dt)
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
        const w = clamp((p.t - 0.1) / 0.12) * (1 - clamp((p.t - BOOST_TIME) / 0.06))
        if (foot && w > 0 && FEET.has(sim.mate(p).idx)) {
          v0.copy(FEET.get(sim.mate(p).idx)!).add(v1.set(0, -0.1 * rig.size, 0))
          const side = v3.set(0.02, 0, 0.05).applyAxisAngle(UP, route).clone()
          const other = v3.set(0.02, 0, -0.05).applyAxisAngle(UP, route).clone()
          palmTo(rig, 'L', vL.copy(v0).add(side), w)
          palmTo(rig, 'R', vR.copy(v0).add(other), w)
        }
        curl = 0.25
      } else if (p.state === 'boosted') {
        // Main gauche sur l'épaule du porteur ; la droite, trop loin de l'autre épaule, s'appuie au côté du genou levé
        const ep = EPAULES.get(sim.mate(p).idx)
        const k = lisse(clamp((p.t - 0.06) / 0.16))
        const w = k * (1 - clamp((p.t - 0.5) / 0.1))
        const dehors = vD.set(1, -0.25, 0).applyAxisAngle(UP, turn)
        if (ep && w > 0) palmTo(rig, 'L', vL.copy(ep).addScaledVector(dehors, 0.03).add(v1.set(0, 0.07, 0)), w, dehors)
        dehors.set(-1, 0, 0).applyAxisAngle(UP, turn)
        if (rig.bones.kneeR) palmTo(rig, 'R', rig.bones.kneeR.getWorldPosition(vR).addScaledVector(dehors, 0.11 * rig.size).add(v1.set(0, -0.05 * rig.size, 0)), k, v1.set(-1, -0.7, -0.3).applyAxisAngle(UP, turn))
        curl = 0.3
      } else if (p.state === 'offer') curl = 0.3
      else if (p.state === 'gong') curl = 0.95
      else if (p.state === 'climb' || p.vol) {
        // Mains à plat sur le bord : déjà tendues vers lui à la fin de l'envol, puis en appui jusqu'à ce que le bassin passe
        const u = p.t / (p.dur || 1)
        const mur = p.vol ? sim.solids.find((q) => q.on && q.x0 > p.x && q.x0 < p.x + 1.6 && q.top > p.y) : null
        const [ex, ey] = mur ? [mur.x0, dessus(mur, mur.x0)] : [p.edgeX, p.topY]
        const w = p.state === 'climb' ? 1 - lisse(clamp((u - 0.5) / 0.22)) : mur && !p.haut ? lisse(clamp(1 - (ex - p.x - 0.3) / 0.8)) : 0
        // Coudes dehors, jamais dans l'axe du bras : sinon ils changent de côté quand l'épaule passe devant la main
        const coude = (c: 1 | -1) => vD.set(0.9 * c, -0.45, 0).applyAxisAngle(UP, turn)
        if (w > 0) {
          palmTo(rig, 'L', monde(ex + p.face * 0.07, ey + 0.03, s.z[0] - p.face * 0.19, vL), w, coude(1))
          palmTo(rig, 'R', monde(ex + p.face * 0.07, ey + 0.03, s.z[0] + p.face * 0.19, vR), w, coude(-1))
        }
        curl = 0.1
      } else if (p.state === 'jump' || p.state === 'fall') curl = -0.05
    }
    raccord.poser(dt)
    if (rope && to) {
      // La corde passe là où les mains sont vraiment, même pendant un raccord
      const paume = (c: 'L' | 'R', out: THREE.Vector3) => {
        rig.bones[`hand${c}`].getWorldPosition(out)
        return out.addScaledVector(v3.copy(out).sub(rig.bones[`el${c}`].getWorldPosition(v2)).normalize(), 0.075 * rig.size)
      }
      paume('L', vL)
      paume('R', vR)
      if (auTreuil(p)) s.pts.hands.push(vR.clone())
      else if (p.state !== 'attrape' || p.t > p.dur * 0.6) s.pts.hands.push(...(vL.distanceTo(to) < vR.distanceTo(to) ? [vL.clone(), vR.clone()] : [vR.clone(), vL.clone()]))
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
