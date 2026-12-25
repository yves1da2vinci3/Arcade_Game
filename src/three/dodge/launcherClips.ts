/**
 * Animations capturées des lanceurs (public/models/dodge/anims/{id}.glb, scripts/build-dodge-anims.mjs).
 *
 * Tout le corps vient des clips. La pose codée de DodgePlayer.tsx ne sert plus qu'au bras qui tient la balle ; les deux
 * sont mélangées os par os, par groupe (jambes, tronc, bras gauche, bras droit), avec un poids lissé. Un joueur qui lance ou
 * attrape en courant garde les jambes de la course captée (`under`). Les clips sont « sur place » : la simulation déplace le
 * joueur. Chocs et chutes existent dans deux sens (`F` : reçu de face, `B` : reçu de dos).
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

type ThrowClip = 'throw_blaze' | 'throw_vortex' | 'throw_spark' | 'throw_tank' | 'super' | 'kick' | 'scissor'
export type LauncherClip = 'idle' | 'jog' | 'run' | 'sprint' | 'dodgeL' | 'dodgeR' | 'roll' | 'hopBack' | 'pickup' | 'pickupRun' | 'hitF' | 'hitB' | 'downF' | 'downB' | 'koF' | 'koF2' | 'koB' | 'koB2' | 'tackle' | 'tug' | 'recul' | 'tired' | 'coverIdle' | 'coverUp' | 'coverTurn' | 'dance' | 'sel' | 'catch' | ThrowClip

/**
 * Instants clés des lancers dans les clips cuits (s) : élan armé (fin de la charge, début d'un tir rapide), départ de
 * la balle, fin de l'accompagnement. Mesurés sur la main (ou le pied) qui va le plus vite.
 */
export const THROW_CLIPS: Record<ThrowClip, { cock: number; release: number; end: number }> = {
  throw_blaze: { cock: 1.05, release: 1.5, end: 2.5 },
  throw_vortex: { cock: 0.85, release: 1.35, end: 2.2 },
  throw_spark: { cock: 0.75, release: 1.19, end: 2.0 },
  throw_tank: { cock: 0.92, release: 1.36, end: 2.25 },
  super: { cock: 0.25, release: 0.7, end: 1.5 },
  kick: { cock: 0.02, release: 0.47, end: 1.1 },
  scissor: { cock: 0.17, release: 0.77, end: 2.7 },
}

/** Où est la balle : main droite ou gauche, entre les deux mains, en l'air (lancée puis reprise à deux mains) ou au sol. */
export type BallPlace = 'R' | 'L' | '2' | 'air' | 'sol'
/** Écran de sélection : durée de la boucle `sel` de chaque lanceur (s) et changements de place de la balle (selection(), scripts/dodge/gestes.mjs). */
export const SELECT: Record<LauncherId, { dur: number; ball: [number, BallPlace][] }> = {
  blaze: { dur: 7, ball: [[0, '2'], [2.6, 'R'], [4.35, '2']] },
  vortex: { dur: 7.2, ball: [[0, 'R'], [1.85, 'L'], [4.1, 'R']] },
  spark: { dur: 7.75, ball: [[0, '2'], [0.75, 'air'], [1.4, '2'], [3.25, 'air'], [3.9, '2'], [5.25, 'R'], [7.2, '2']] },
  tank: { dur: 7.15, ball: [[0, '2'], [1.25, 'sol'], [1.95, '2'], [4, 'R'], [6.1, '2']] },
}

/** Poids de la pose codée par groupe d'os (0 : clip seul, 1 : pose codée seule). Jambes : celles de la course (`under`). */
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
  /** Course captée qui donne les jambes sous un geste du haut du corps, selon le poids `legs`. */
  under?: { clip: LauncherClip; rate: number; yaw: number }
  /** Jambes de course sous un lancer : la rotation du bassin du clip passe dans le buste (la puissance du geste reste). */
  twist?: boolean
}

const CLIP: Weights = { legs: 0, trunk: 0, armL: 0, armR: 0 }

/** Vitesse au sol des boucles de course (m/s), pour caler la cadence sur le déplacement. */
const PACE = { jog: 3.0, run: 5.65, sprint: 5.85 }

/** Durées des gestes joués à la vitesse du jeu (s), cf. scripts/dodge/gestes.mjs. */
export const DODGE_T = 0.5
export const PICKUP_T = { pickup: 0.55, pickupRun: 0.45 }
/** Instant le plus bas des deux ramassages (s). */
const LOW_AT = 0.17
export const TACKLE_T = 0.42
/** Un lancer déjà armé ne joue que la fin de l'élan : le bras ne dépasse pas cette cadence. */
const THROW_RATE = 1.9

/** Ce dont le choix du clip a besoin, tenu à jour par <DodgePlayer>. */
export interface ClipInput {
  dashF: number
  dashR: number
  dashEnd: number
  outT: number
  /** Dernier choc reçu : de dos (le corps part en avant), et fort (Super-Tir). */
  fromBack: boolean
  hard: boolean
  /** Sonné sans avoir été touché (balle arrachée, tir attrapé) : un pas en arrière. */
  untouched: boolean
  /** Cap affiché du corps (rad), sur lequel se règle la course. */
  dispFace: number
  /** Depuis le début d'un ramassage (s, -1 sinon), en course ou à l'arrêt ; depuis un fauchage réussi (s). */
  pickT: number
  pickRun: boolean
  tackleT: number
  /** Réception d'une attrape en cours ; temps depuis la dernière attrape réussie (s). */
  receiving: boolean
  catchT: number
  /** Balle prise au ras du sol : il se baisse pour la cueillir. */
  low: boolean
  /** Accroupi contre un abri depuis (s), ou -1 ; depuis le dernier demi-tour (s) ; abri qui s'enfonce depuis (s), ou -1. */
  coverT: number
  coverTurnT: number
  coverUpT: number
  /**
   * Lancer en cours ou dernier lancer : clip, instant du clip au relâcher, durée de l'élan (s), temps depuis le départ
   * de la balle (s, -1 avant) ; instant du clip montré pendant la charge (-1 hors charge).
   */
  tClip: ThrowClip | null
  tFrom: number
  tWind: number
  tAfter: number
  tCharge: number
}

/**
 * Attrape de gardien (clip `catch`, 1,27 s) : mains prêtes devant la poitrine à `ready`, balle captée en hauteur vers
 * 0,35 s, ramenée contre la poitrine à `end` ; la réception dure `receive` secondes (balle entre les deux mains).
 */
export const CATCH_CLIP = { ready: 0.2, end: 1.15, receive: 0.6 }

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

/** Course du joueur, dans le repère du corps affiché. */
function runOf(p: SimPlayer, a: ClipInput, sp: number) {
  const s = Math.sin(a.dispFace)
  const c = Math.cos(a.dispFace)
  const r = runPick(sp, p.vx * s - p.vz * c, p.vx * c + p.vz * s)
  return { clip: r.clip, rate: r.rate ?? 1, yaw: r.yaw ?? 0 }
}

/** Lancer, charge et accompagnement : clip, instant et poids, ou null hors lancer. */
function throwPick(sim: DodgeSim, p: SimPlayer, a: ClipInput, launcher: LauncherId, t: number, dt: number, sp: number): ClipPick | null {
  const mine = `throw_${launcher}` as ThrowClip
  // Jambes : celles de la course quand il lance en se déplaçant (le pied prend tout le corps)
  const legs = ss(0.5, 1.6, sp)
  const under = runOf(p, a, sp)
  const upper = (foot: boolean): Weights => ({ legs: foot ? 0 : legs, trunk: 0, armL: 0, armR: 0 })
  if (p.state === 'throw') {
    if (a.tClip === null || (a.tAfter >= 0 && p.throwAt >= 0)) {
      // Entrée dans le geste : clip selon le tir, depuis l'élan montré pendant la charge (sinon depuis l'armé)
      a.tClip = p.foot === 2 ? 'scissor' : p.foot === 1 ? 'kick' : p.throwCharge >= 0.999 ? 'super' : mine
      const c = THROW_CLIPS[a.tClip]
      a.tWind = Math.max(0.05, p.throwAt)
      // Appui rapide : l'élan est raccourci (il part de plus près du lâcher), pas accéléré
      a.tFrom = Math.max(p.foot === 1 || a.tCharge < 0 ? c.cock : Math.min(a.tCharge, c.cock), p.foot ? 0 : c.release - a.tWind * THROW_RATE)
      a.tAfter = -1
    }
    const c = THROW_CLIPS[a.tClip]
    a.tCharge = -1
    if (p.throwAt >= 0) {
      const u = Math.min(1, p.stateT / a.tWind)
      return { clip: a.tClip, time: a.tFrom + (c.release - a.tFrom) * u, under, w: upper(p.foot > 0), fade: 0.08, ease: 30, twist: true }
    }
    // Temps depuis le départ de la balle, sur l'horloge de la simulation (le geste reste calé si la TV rame)
    a.tAfter = Math.max(0, p.stateT - a.tWind)
  } else if (a.tClip && a.tAfter >= 0) {
    // Accompagnement : jusqu'au bout du clip, coupé dès que le joueur bouge ou agit
    a.tAfter += dt
    const free = (p.state === 'idle' || p.state === 'move') && sp < 0.5 && p.ball < 0 && sim.chargeOf(p) < 0 && p.footAt < 0
    if (!free) a.tClip = null
  } else a.tClip = null
  if (a.tClip && a.tAfter >= 0) {
    const c = THROW_CLIPS[a.tClip]
    // Retourné : la chute et le relevé tiennent dans le temps passé au sol (`DODGE.kick.bigFollow`)
    const rate = a.tClip === 'scissor' ? (c.end - c.release) / DODGE.kick.bigFollow : 1
    const time = c.release + a.tAfter * rate
    if (time < c.end) return { clip: a.tClip, time, under, w: upper(a.tClip === 'kick' || a.tClip === 'scissor'), fade: 0.1, ease: 30, twist: true }
    a.tClip = null
  }
  // Charge : l'élan monte jusqu'à l'armé, puis tient avec un tremblement ; chargé à fond, le Super-Tir prend le relais
  const charge = sim.chargeOf(p)
  const foot = sim.footChargeOf(p)
  if (charge < 0 && foot < 0) {
    a.tCharge = -1
    return null
  }
  const k = Math.max(charge, foot)
  const clip: ThrowClip = foot >= 0 ? 'scissor' : charge >= 1 ? 'super' : mine
  const c = THROW_CLIPS[clip]
  const shake = k >= 1 ? Math.sin(t * 38) * 0.012 : 0
  a.tCharge = clip === 'super' ? c.cock : c.cock * (1 - (1 - k) * (1 - k))
  return { clip, time: Math.max(0, a.tCharge + shake), under, w: upper(false), fade: clip === 'super' ? 0.12 : 0.15, ease: 20, twist: true }
}

/** Clip et poids de l'image en cours. */
export function pickClip(sim: DodgeSim, p: SimPlayer, a: ClipInput, celebrate: boolean, launcher: LauncherId, t: number, dt: number): ClipPick {
  // Accompagnement d'un lancer : seulement debout, sans autre geste (touché, fauché, éliminé : fini)
  if (p.state !== 'throw' && !(a.tAfter >= 0 && (p.state === 'idle' || p.state === 'move'))) a.tClip = null
  if (p.state === 'out') return { clip: a.fromBack ? (a.hard ? 'koB' : 'koB2') : a.hard ? 'koF' : 'koF2', time: a.outT, w: CLIP, fade: 0.1, ease: 30 }
  if (celebrate) return { clip: 'dance', rate: 1, w: CLIP, fade: 0.25 }
  if ((sim.phase === 'roundEnd' || sim.phase === 'matchEnd') && p.state !== 'down') return { clip: 'tired', rate: 1, w: CLIP, fade: 0.45, ease: 6 }

  const hold = p.ball >= 0 ? 1 : 0
  // Fauché : à la renverse ou projeté en avant, puis relevé, à la durée exacte du temps au sol
  if (p.state === 'down') return { clip: a.fromBack ? 'downB' : 'downF', time: (p.stateT / DODGE.downTime) * 1.2, w: CLIP, fade: 0.08, ease: 20 }
  if (p.state === 'struggle') {
    // Une seule horloge pour les deux : quand l'un tire, l'autre est entraîné
    const s = sim.struggles.find((x) => x.thief === p.idx || x.carrier === p.idx)
    const beat = (s?.t ?? 0) / DODGE.struggleBeat + (s?.carrier === p.idx ? 0.5 : 0)
    return { clip: 'tug', time: (beat % 1) * 0.7, w: CLIP, fade: 0.15, ease: 20 }
  }
  if (p.state === 'stun') return { clip: a.untouched ? 'recul' : a.fromBack ? 'hitB' : 'hitF', time: p.stateT, w: CLIP, fade: 0.06, ease: 24 }

  const sp = Math.hypot(p.vx, p.vz)
  const run = runOf(p, a, sp)

  const thrown = throwPick(sim, p, a, launcher, t, dt, sp)
  if (thrown) return thrown

  // Attrape (gardien) : mains prêtes devant la poitrine pendant la fenêtre, puis la balle captée est ramenée contre
  // la poitrine ; en course, les jambes gardent la foulée
  const catchW: Weights = { legs: ss(0.5, 1.6, sp), trunk: 0, armL: 0, armR: 0 }
  if (a.low && (p.state === 'catch' || (a.receiving && p.state !== 'dash'))) {
    // Balle basse : la plongée du ramassage, tenue en bas jusqu'à la balle, puis il se relève avec elle
    const clip = sp > 1.6 && run.rate > 0 ? 'pickupRun' : 'pickup'
    const time = p.state === 'catch' ? Math.min(LOW_AT, p.stateT) : LOW_AT + a.catchT
    if (time < PICKUP_T[clip]) return { clip, time, yaw: clip === 'pickupRun' ? run.yaw : 0, w: CLIP, fade: 0.1, ease: 30 }
    return { ...run, w: { ...CLIP, armR: hold }, ease: 12 }
  }
  if (p.state === 'catch') return { clip: 'catch', time: Math.min(CATCH_CLIP.ready, p.stateT * 2.5), under: run, w: catchW, fade: 0.08, ease: 30 }
  if (a.receiving && p.state !== 'dash') {
    const u = Math.min(1, a.catchT / CATCH_CLIP.receive)
    return { clip: 'catch', time: CATCH_CLIP.ready + (CATCH_CLIP.end - CATCH_CLIP.ready) * u, under: run, w: catchW, fade: 0.06, ease: 30 }
  }

  // Fauchage réussi : épaule dans l'adversaire, puis relance
  if (a.tackleT < TACKLE_T && (p.state === 'recover' || (a.tackleT > DODGE.tackleRecover && sp < 2))) return { clip: 'tackle', time: a.tackleT, w: CLIP, fade: 0.06, ease: 30 }

  // Esquive : poussée pendant le dash, réception ensuite, coupée par un geste
  if (p.state === 'dash' || (a.dashEnd < DODGE_T - DODGE.dash.duration && p.state !== 'throw')) {
    const side = Math.abs(a.dashR) > Math.abs(a.dashF)
    const clip = side ? (a.dashR > 0 ? 'dodgeR' : 'dodgeL') : a.dashF > 0 ? 'roll' : 'hopBack'
    const time = p.state === 'dash' ? Math.max(0, DODGE.dash.duration - p.dashT) : DODGE.dash.duration + a.dashEnd
    return { clip, time, w: { ...CLIP, armR: clip === 'roll' ? 0 : hold }, fade: 0.05, ease: 30 }
  }

  // Ramassage : il se baisse avant de saisir la balle, puis se redresse ou relance sa course
  if (a.pickT >= 0 && (p.state === 'idle' || p.state === 'move')) {
    const clip = a.pickRun ? 'pickupRun' : 'pickup'
    if (a.pickT < PICKUP_T[clip]) return { clip, time: a.pickT, yaw: a.pickRun ? run.yaw : 0, w: { ...CLIP, armR: hold * ss(0.25, 0.45, a.pickT) }, fade: 0.08, ease: 30 }
  }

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
  /** Pose de la course `under`, dernière pose montrée, et pose figée au moment d'une coupe. */
  run: THREE.Quaternion
  shown: THREE.Quaternion
  frozen: THREE.Quaternion
}

/** Écart horizontal permis au bassin (m), sauf pour les clips qui vivent hors de l'anneau. */
const SWAY = 0.15
const FREE = new Set<LauncherClip>(['dance', 'sel', 'scissor'])

/** Hauteur des hanches dans le repère de l'os racine (m). */
const HIP = 0.95
const hip = new THREE.Vector3()

const yawQ = new THREE.Quaternion()
const Y = new THREE.Vector3(0, 1, 0)

/** Mixeur d'un lanceur : joue le clip voulu, puis fond la pose codée déjà posée sur les os. */
export class ClipPlayer {
  readonly w: Weights = { legs: 0, trunk: 0, armL: 0, armR: 0 }
  yaw = 0
  private mixer: THREE.AnimationMixer
  private actions = new Map<string, THREE.AnimationAction>()
  /** Course sous un geste du haut du corps : son propre mixeur, sur les mêmes os. */
  private under: THREE.AnimationMixer
  private runs = new Map<string, THREE.AnimationAction>()
  private runCur: LauncherClip | null = null
  private underPos: THREE.Vector3
  /** Saut dans un clip : la pose d'avant se fond en 0,1 s. */
  private cutT = 1
  private last = -1
  private slots: Slot[] = []
  private body: THREE.Object3D
  private torso: THREE.Object3D
  private bodyPos: THREE.Vector3
  private restPos: THREE.Vector3
  private cur: LauncherClip | null = null
  private phase = 0

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root)
    this.under = new THREE.AnimationMixer(root)
    for (const c of clips) {
      this.actions.set(c.name, this.mixer.clipAction(c))
      if (c.name === 'idle' || isRun(c.name)) this.runs.set(c.name, this.under.clipAction(c))
    }
    for (const [group, names] of Object.entries(GROUPS))
      for (const n of names) {
        const bone = root.getObjectByName(n)!
        this.slots.push({ bone, group: group as keyof Weights, clip: bone.quaternion.clone(), coded: new THREE.Quaternion(), run: bone.quaternion.clone(), shown: bone.quaternion.clone(), frozen: new THREE.Quaternion() })
      }
    this.body = root.getObjectByName('body')!
    this.torso = root.getObjectByName('torso')!
    this.restPos = this.body.position.clone()
    this.bodyPos = this.body.position.clone()
    this.underPos = this.body.position.clone()
  }

  /** Jambes de la course : os rendus à son mixeur, avancés, puis mis de côté. */
  private stepRun(u: NonNullable<ClipPick['under']>, dt: number) {
    for (const s of this.slots) s.bone.quaternion.copy(s.run)
    this.body.position.copy(this.underPos)
    const next = this.runs.get(u.clip) ?? this.runs.get('idle')!
    if (this.runCur !== u.clip) {
      const prev = this.runCur ? this.runs.get(this.runCur) : null
      // Même phase de foulée que la course en cours
      const from = this.runCur ? prev : isRun(this.cur) ? this.actions.get(this.cur!) : null
      const ph = from ? from.time / from.getClip().duration : 0
      next.reset()
      next.timeScale = 0
      next.setEffectiveWeight(1)
      next.play()
      next.time = ph * next.getClip().duration
      if (prev && prev !== next) prev.crossFadeTo(next, 0.15, false)
      this.runCur = u.clip
    }
    const dur = next.getClip().duration
    next.time = (((next.time + dt * u.rate) % dur) + dur) % dur
    this.under.update(dt)
    for (const s of this.slots) s.run.copy(s.bone.quaternion)
    this.underPos.copy(this.body.position)
  }

  /** À appeler une fois la pose codée (bras qui tient la balle) posée sur les os. */
  update(pick: ClipPick, dt: number) {
    for (const s of this.slots) s.coded.copy(s.bone.quaternion)
    if (pick.under && (pick.w.legs > 0 || this.w.legs > 0.002)) this.stepRun(pick.under, dt)
    else if (this.w.legs <= 0.002 && this.runCur) {
      this.under.stopAllAction()
      this.runCur = null
    }
    // Os rendus au mixeur dans l'état où il les a laissés
    for (const s of this.slots) s.bone.quaternion.copy(s.clip)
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
      if (!(isRun(this.cur) && isRun(pick.clip))) this.phase = this.runCur && isRun(pick.clip) ? this.runs.get(this.runCur)!.time / this.runs.get(this.runCur)!.getClip().duration : 0
      this.cur = pick.clip
    } else if (pick.time !== undefined && Math.abs(pick.time - this.last) > 0.1 + dt * 3) {
      // Saut dans le même clip (lancer lâché tôt, deuxième choc) : on part de la pose montrée
      for (const s of this.slots) s.frozen.copy(s.shown)
      this.cutT = 0
    }
    this.last = pick.time ?? -1
    const dur = next.getClip().duration
    if (pick.time === undefined) {
      this.phase = (((this.phase + (dt * (pick.rate ?? 1)) / dur) % 1) + 1) % 1
      next.time = this.phase * dur
    } else next.time = Math.max(0, Math.min(dur - 1e-3, pick.time))
    this.mixer.update(dt)

    const k = 1 - Math.exp(-dt * (pick.ease ?? 16))
    for (const g of Object.keys(this.w) as (keyof Weights)[]) this.w[g] += (pick.w[g] - this.w[g]) * k
    const want = pick.under ? pick.under.yaw * pick.w.legs : (pick.yaw ?? 0)
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-dt * 12))

    this.bodyPos.copy(this.body.position)
    // Cap du bassin donné par le clip, avant que les jambes de la course le remplacent
    const bq = this.body.quaternion
    const clipYaw = 2 * Math.atan2(bq.y, bq.w)
    if (this.runCur) this.body.position.lerp(this.underPos, this.w.legs)
    for (const s of this.slots) {
      s.clip.copy(s.bone.quaternion)
      const w = this.w[s.group]
      if (w > 0.002 && (s.group !== 'legs' || this.runCur)) s.bone.quaternion.slerp(s.group === 'legs' ? s.run : s.coded, Math.min(1, w))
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
    if (pick.twist && this.w.legs > 0.01) this.torso.quaternion.premultiply(yawQ.setFromAxisAngle(Y, clipYaw * this.w.legs))
    // Course en biais : bassin vers le déplacement, buste ramené vers la visée (repère du modèle : droite = −x)
    if (Math.abs(this.yaw) > 0.01) {
      this.body.quaternion.premultiply(yawQ.setFromAxisAngle(Y, -this.yaw))
      this.torso.quaternion.premultiply(yawQ.setFromAxisAngle(Y, this.yaw))
    }
    if (this.cutT < 0.1) {
      this.cutT += dt
      const u = 1 - ss(0, 0.1, this.cutT)
      for (const s of this.slots) s.bone.quaternion.slerp(s.frozen, u)
    }
    for (const s of this.slots) s.shown.copy(s.bone.quaternion)
  }

}
const isRun = (c: string | null) => c === 'jog' || c === 'run' || c === 'sprint'

/** Mixeur du lanceur sur son modèle (suspend tant que le fichier d'animations charge). */
export function useClipPlayer(id: LauncherId, rig: LauncherRig): ClipPlayer {
  const { animations } = useGLTF(LAUNCHERS[id].anims)
  return useMemo(() => new ClipPlayer(rig.root, animations), [rig, animations])
}
