/**
 * Animations capturées des lanceurs (public/models/dodge/anims/{id}.glb, scripts/build-dodge-anims.mjs).
 *
 * Le clip donne les jambes et le corps ; la pose codée de DodgePlayer.tsx reste maîtresse des gestes calés sur la
 * balle (charge, lancer, attrape, réception, lutte, balle en main). Les deux sont mélangées os par os, par groupe
 * (jambes, tronc, bras gauche, bras droit), avec un poids lissé. Les clips sont « sur place » : la simulation déplace
 * le joueur.
 */
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { DODGE, type Cover } from '../../game/dodge/config'
import { LAUNCHERS } from '../../game/dodge/launchers'
import type { DodgePlayer as SimPlayer, DodgeSim } from '../../game/dodge/sim'
import type { LauncherId } from '../../game/dodge/types'
import type { LauncherRig } from './launcherRig'

for (const l of Object.values(LAUNCHERS)) if (l.anims) useGLTF.preload(l.anims)

export type LauncherClip = 'idle' | 'jog' | 'run' | 'sprint' | 'dodgeL' | 'dodgeR' | 'roll' | 'hopBack' | 'hit' | 'fall' | 'getUp' | 'koA' | 'koB' | 'koC' | 'coverIdle' | 'coverUp' | 'coverTurn' | 'dance'

/** Poids de la pose codée par groupe d'os (0 : clip seul, 1 : pose codée seule). */
export interface Weights {
  legs: number
  trunk: number
  armL: number
  armR: number
}

export interface ClipPick {
  clip: LauncherClip
  /** Position dans le clip (s), ou cadence d'une boucle (1 : vitesse du clip, négatif : à l'envers). */
  time?: number
  rate?: number
  w: Weights
  /** Vitesse d'arrivée des poids (par seconde). */
  ease?: number
  /** Course en biais : les jambes tournent vers le déplacement (rad, vers la droite), le buste reste vers la visée. */
  yaw?: number
  fade?: number
}

const CLIP: Weights = { legs: 0, trunk: 0, armL: 0, armR: 0 }
const CODED: Weights = { legs: 1, trunk: 1, armL: 1, armR: 1 }

/** Vitesse au sol des boucles de course (m/s), pour caler la cadence sur le déplacement. */
const PACE = { jog: 2.9, run: 5.5, sprint: 5.7 }

/** Esquive selon sa direction : clip, instant atteint à la fin du dash, vitesse et durée de la réception. */
const DODGES = {
  side: { mid: 0.3, rate: 1, tail: 0.2 },
  roll: { mid: 0.5, rate: 2.5, tail: 0.32 },
  hopBack: { mid: 0.75, rate: 2.4, tail: 0.3 },
} as const

/** Ce dont le choix du clip a besoin, tenu à jour par <DodgePlayer>. */
export interface ClipInput {
  dashF: number
  dashR: number
  dashEnd: number
  outT: number
  /** K.O. tiré au hasard à l'élimination. */
  ko: 'koA' | 'koB' | 'koC'
  /** Réception d'une attrape en cours. */
  receiving: boolean
  /** Accroupi contre un abri depuis (s), ou -1 ; depuis le dernier demi-tour (s) ; abri qui s'enfonce depuis (s), ou -1. */
  coverT: number
  coverTurnT: number
  coverUpT: number
}

const ss = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** Course : clip et cadence selon la vitesse, jambes tournées vers le déplacement (à reculons au-delà de 100°). */
function runPick(sp: number, fwd: number, right: number): Pick<ClipPick, 'clip' | 'rate' | 'yaw'> {
  if (sp < 0.35) return { clip: 'idle', rate: 1, yaw: 0 }
  const clip = sp < 3.9 ? 'jog' : sp < 6.1 ? 'run' : 'sprint'
  let yaw = Math.atan2(right, fwd)
  let dir = 1
  if (Math.abs(yaw) > 1.75) {
    yaw = Math.atan2(-right, -fwd)
    dir = -1
  }
  return { clip, rate: dir * Math.max(0.45, sp / PACE[clip]), yaw }
}

/** Clip et poids de l'image en cours. */
export function pickClip(sim: DodgeSim, p: SimPlayer, a: ClipInput, celebrate: boolean): ClipPick {
  if (p.state === 'out') return { clip: a.ko, time: a.outT * 1.15, w: CLIP, fade: 0.08, ease: 30 }
  if (celebrate) return { clip: 'dance', rate: 1, w: CLIP, fade: 0.25 }
  if ((sim.phase === 'roundEnd' || sim.phase === 'matchEnd') && p.state !== 'down') return { clip: 'idle', rate: 1, w: CODED, ease: 6 }

  const hold = p.ball >= 0 ? 1 : 0
  if (p.state === 'down') {
    // Fauché : chute en 0,35 s, puis relevé accéléré
    const up = p.stateT - 0.35
    const w = { ...CLIP, armR: hold }
    return up < 0 ? { clip: 'fall', time: p.stateT * 2, w, fade: 0.06, ease: 30 } : { clip: 'getUp', time: (up / (DODGE.downTime - 0.35)) * 2, w, fade: 0.1 }
  }
  if (p.state === 'struggle' || a.receiving) return { clip: 'idle', rate: 1, w: CODED, ease: 30 }
  if (p.state === 'stun') return { clip: 'hit', time: p.stateT * 1.5, w: { ...CLIP, armR: hold }, fade: 0.07, ease: 24 }

  const sp = Math.hypot(p.vx, p.vz)
  const fwd = p.vx * Math.sin(p.face) - p.vz * Math.cos(p.face)
  const right = p.vx * Math.cos(p.face) + p.vz * Math.sin(p.face)

  // Esquive : plongée pendant le dash, réception ensuite, coupée par un geste
  const busy = p.state === 'throw' || p.state === 'catch' || sim.chargeOf(p) >= 0
  if (p.state === 'dash' || (a.dashEnd < 0.4 && !busy)) {
    const side = Math.abs(a.dashR) > Math.abs(a.dashF)
    const clip = side ? (a.dashR > 0 ? 'dodgeR' : 'dodgeL') : a.dashF > 0 ? 'roll' : 'hopBack'
    const d = DODGES[side ? 'side' : (clip as 'roll' | 'hopBack')]
    const w = { ...CLIP, armR: hold }
    if (p.state === 'dash') return { clip, time: Math.min(1, p.dashT / DODGE.dash.duration) * d.mid, w, fade: 0.05, ease: 30 }
    if (a.dashEnd < d.tail) return { clip, time: d.mid + a.dashEnd * d.rate, w, fade: 0.05 }
  }

  const run = runPick(sp, fwd, right)
  // Attrape : posture codée de tout le corps ; lancer et charge : jambes du clip en mouvement, posture codée à l'arrêt
  if (p.state === 'catch') return { ...run, w: CODED, ease: 26 }
  if (busy) return { ...run, w: { legs: 1 - ss(0.5, 1.6, sp), trunk: 1, armL: 1, armR: 1 }, ease: 40 }

  if (a.coverT >= 0) {
    const w = { ...CLIP, armR: hold }
    if (a.coverTurnT < 0.6) return { clip: 'coverTurn', time: a.coverTurnT * 1.5, w, fade: 0.1 }
    return { clip: 'coverIdle', rate: 1, w, fade: 0.2, ease: 10 }
  }
  if (a.coverUpT >= 0 && a.coverUpT < 0.8 && sp < 0.35) return { clip: 'coverUp', time: a.coverUpT * 1.8, w: { ...CLIP, armR: hold } }
  return { ...run, w: { ...CLIP, armR: hold }, ease: 12 }
}

/** Abri contre lequel un joueur arrêté peut s'accroupir : normale sortante de la face la plus proche, ou null. */
export function coverNear(covers: Cover[], x: number, z: number): { nx: number; nz: number } | null {
  const reach = DODGE.bodyRadius + 0.5
  for (const c of covers) {
    const dx = x - c.x
    const dz = z - c.z
    const ox = Math.abs(dx) - c.hw
    const oz = Math.abs(dz) - c.hd
    if (ox > reach || oz > reach) continue
    // En face d'un côté (pas d'un coin)
    if (oz < -0.05 && ox > 0) return { nx: Math.sign(dx), nz: 0 }
    if (ox < -0.05 && oz > 0) return { nx: 0, nz: Math.sign(dz) }
  }
  return null
}

const GROUPS: Record<keyof Weights, string[]> = {
  legs: ['body', 'legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR'],
  trunk: ['torso', 'chest', 'head'],
  armL: ['shL', 'elL', 'handL'],
  armR: ['shR', 'elR', 'handR'],
}

interface Slot {
  bone: THREE.Object3D
  group: keyof Weights
  /** Rotation donnée par le mixeur (gardée : il n'écrit un os que si sa valeur change) et pose codée. */
  clip: THREE.Quaternion
  coded: THREE.Quaternion
}

/** Écart horizontal permis au bassin (m), sauf pour les clips qui vivent hors de l'anneau. */
const SWAY = 0.15
const FREE = new Set<LauncherClip>(['koA', 'koB', 'koC', 'dance'])

/** Hauteur des hanches dans le repère de l'os racine (m). */
const HIP = 0.95
const hip = new THREE.Vector3()

const yawQ = new THREE.Quaternion()
const Y = new THREE.Vector3(0, 1, 0)

/** Mixeur d'un lanceur : joue le clip voulu, puis fond la pose codée déjà posée sur les os. */
export class ClipPlayer {
  readonly w: Weights = { legs: 1, trunk: 1, armL: 1, armR: 1 }
  yaw = 0
  private mixer: THREE.AnimationMixer
  private actions = new Map<string, THREE.AnimationAction>()
  private slots: Slot[] = []
  private body: THREE.Object3D
  private bodyPos: THREE.Vector3
  private restPos: THREE.Vector3
  private cur: LauncherClip | null = null
  private phase = 0

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root)
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c))
    for (const [group, names] of Object.entries(GROUPS))
      for (const n of names) {
        const bone = root.getObjectByName(n)!
        this.slots.push({ bone, group: group as keyof Weights, clip: bone.quaternion.clone(), coded: new THREE.Quaternion() })
      }
    this.body = root.getObjectByName('body')!
    this.restPos = this.body.position.clone()
    this.bodyPos = this.body.position.clone()
  }

  /** À appeler une fois la pose codée posée sur les os. Renvoie le poids des jambes codées (bascule, hauteur). */
  update(pick: ClipPick, dt: number): number {
    // Pose codée mise de côté, os rendus au mixeur dans l'état où il les a laissés
    for (const s of this.slots) {
      s.coded.copy(s.bone.quaternion)
      s.bone.quaternion.copy(s.clip)
    }
    this.body.position.copy(this.bodyPos)

    const next = this.actions.get(pick.clip) ?? this.actions.get('idle')!
    if (this.cur !== pick.clip) {
      const prev = this.cur ? this.actions.get(this.cur) : null
      next.reset()
      next.timeScale = 0
      next.setEffectiveWeight(1)
      next.play()
      if (prev && prev !== next) prev.crossFadeTo(next, pick.fade ?? 0.15, false)
      // Course → course : même phase de foulée
      if (!(isRun(this.cur) && isRun(pick.clip))) this.phase = 0
      this.cur = pick.clip
    }
    const dur = next.getClip().duration
    if (pick.time === undefined) {
      this.phase = (((this.phase + (dt * (pick.rate ?? 1)) / dur) % 1) + 1) % 1
      next.time = this.phase * dur
    } else next.time = Math.max(0, Math.min(dur - 1e-3, pick.time))
    this.mixer.update(dt)

    const k = 1 - Math.exp(-dt * (pick.ease ?? 16))
    for (const g of Object.keys(this.w) as (keyof Weights)[]) this.w[g] += (pick.w[g] - this.w[g]) * k
    const want = (pick.yaw ?? 0) * (1 - pick.w.legs)
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-dt * 12))

    this.bodyPos.copy(this.body.position)
    this.body.position.lerp(this.restPos, this.w.legs)
    for (const s of this.slots) {
      s.clip.copy(s.bone.quaternion)
      const w = this.w[s.group]
      if (w > 0.002) s.bone.quaternion.slerp(s.coded, Math.min(1, w))
    }
    // Le bassin reste au-dessus de l'anneau : roulade, chute et relevé avancent dans le clip, or la simulation place le
    // joueur. L'os racine pivote au sol : on mesure à hauteur de hanches.
    if (!FREE.has(pick.clip)) {
      hip.set(0, HIP, 0).applyQuaternion(this.body.quaternion).add(this.body.position).sub(this.restPos)
      const d = Math.hypot(hip.x, hip.z)
      if (d > SWAY) {
        this.body.position.x -= hip.x * (1 - SWAY / d)
        this.body.position.z -= hip.z * (1 - SWAY / d)
      }
    }
    // Course en biais : bassin vers le déplacement, buste ramené vers la visée (repère du modèle : droite = −x)
    if (Math.abs(this.yaw) > 0.01) {
      this.body.quaternion.premultiply(yawQ.setFromAxisAngle(Y, -this.yaw))
      this.slots.find((s) => s.bone.name === 'torso')!.bone.quaternion.premultiply(yawQ.setFromAxisAngle(Y, this.yaw))
    }
    return this.w.legs
  }

}
const isRun = (c: LauncherClip | null) => c === 'jog' || c === 'run' || c === 'sprint'

/** Mixeur du lanceur sur son modèle (suspend tant que le fichier d'animations charge). */
export function useClipPlayer(id: LauncherId, rig: LauncherRig): ClipPlayer {
  const { animations } = useGLTF(LAUNCHERS[id].anims)
  return useMemo(() => new ClipPlayer(rig.root, animations), [rig, animations])
}
