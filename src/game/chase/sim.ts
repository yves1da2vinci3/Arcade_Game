/**
 * Simulation de Chat & Souris, sans rendu : tournoi de duels, manches de 20 s, coureurs et bots.
 * Tourne sur la console ; les manettes n'envoient que des intentions (joystick, sauter, glisser, action).
 *
 * Tournoi : toutes les paires de joueurs se rencontrent une fois (ordre qui laisse souffler chacun). Un duel se
 * joue en manches de 20 s, rôles inversés à chaque manche ; le premier à 3 points gagne. Capture : +1 au Chat ;
 * fin du temps sans capture : +1 à la Souris. Classement : duels gagnés, points, capture la plus rapide.
 *
 * Coureur (machine à états, un clip chacun, cf. ChasePlayer.tsx) : course (sprint automatique après 0,8 s en
 * ligne droite), demi-tour, saut, glissade, fente du Chat, esquive de la Souris. Les arènes ont des niveaux
 * (arena.ts) : on monte les rampes en courant, on grimpe un bord en courant dessus, on tombe sans dommage. Blocs,
 * barres, murs et bords se passent tout seuls au contact ; seule la fente ratée fait trébucher.
 * Repère du terrain : cf. arena.ts ; cap 0 = vers +z. Les bots suivent la grille de nav.ts.
 */
import type { BotLevel } from '../config'
import { CHASE } from './config'
import { alongX, freeAt, groundAt, HALF, obstacleBlocks, pushOut, rayBox, SPAWNS, STEP, surfaceBlocks, type Level, type Obstacle, type Swing } from './arena'
import { chaseArenaOf } from './arenas'
import { chaseCharOf, type ChaseMods } from './chars'
import { navOf, type LinkKind } from './nav'
import {
  CHASE_ARENA_IDS,
  type ChaseAct,
  type ChaseArenaId,
  type ChaseArenaPick,
  type ChaseCharId,
  type ChaseCtx,
  type ChasePhase,
  type ChaseResult,
  type ChaseResultEntry,
  type ChaseRole,
  type ChaseSnapshot,
  type ChaseState,
} from './types'

export interface ChaseSpec {
  slot: number
  name: string
  color: string
  char: ChaseCharId
  bot?: BotLevel
}

export interface ChaseRunner extends ChaseSpec {
  idx: number
  mods: ChaseMods
  x: number
  /** Hauteur des pieds, vitesse verticale, au sol ; point le plus haut depuis le dernier appui. */
  y: number
  vy: number
  grounded: boolean
  peakY: number
  z: number
  /** Cap (rad) : direction (sin, cos). */
  face: number
  speed: number
  /** Joystick (repère du terrain). */
  mx: number
  mz: number
  state: ChaseState
  stateT: number
  /** Durée de l'état en cours (gestes chronométrés). */
  stateDur: number
  /** Direction du geste en cours (fente, esquive, glissade, course murale). */
  dirX: number
  dirZ: number
  /** Départ et arrivée d'un geste qui traverse (franchissement, accroche, envol). */
  fromX: number
  fromY: number
  fromZ: number
  toX: number
  toY: number
  toZ: number
  /** Point d'accroche en cours (corde ou barre). */
  swing: Swing | null
  /** Obstacle franchi ou longé, ignoré par les collisions pendant le geste. */
  ignore: Obstacle | null
  /** Temps passé en ligne droite, sprint. */
  straightT: number
  sprinting: boolean
  /** Souris qui regarde derrière elle (Chat tout près). */
  lookBack: boolean
  /** Fente de la manche : a touché. Esquive : insaisissable (début de roulade). */
  lungeHit: boolean
  dodging: boolean
  /** Demi-tour : cap visé. */
  turnTo: number
  /** Recharge du bouton d'action, et sa durée (affichage). */
  cd: number
  cdMax: number
  /** Recharge de la glissade (bouton). */
  slideCd: number
  /** Pas de passage automatique juste après un geste (évite d'enchaîner deux fois le même obstacle). */
  autoLock: number
  /** Duel en cours. */
  points: number
  matchWins: number
  /** Tournoi. */
  totalPoints: number
  captures: number
  escapes: number
  bestCapture: number | null
  offline: boolean
  gone: boolean
  /** Soutien du public : jauge (0 → 1), coup de pouce en cours et sa recharge (s). */
  support: number
  boostT: number
  boostCd: number
  /** Spectateur : pronostics justes, réserve d'appuis comptés. */
  goodVotes: number
  cheerTokens: number
  // IA : case visée et passage à venir
  think: number
  goal: number
  plan: LinkKind | null
}

export type ChaseEvent =
  | { type: 'phase'; phase: ChasePhase; round: number; duel: number }
  | { type: 'count'; n: number }
  | { type: 'capture'; cat: number; mouse: number; time: number }
  | { type: 'escape'; mouse: number }
  | { type: 'duelWin'; who: number; loser: number }
  | { type: 'lunge'; who: number }
  | { type: 'miss'; who: number }
  | { type: 'move'; who: number; kind: 'jump' | 'vault' | 'slide' | 'wallRun' | 'hang' | 'dodge' | 'climb' | 'land' }
  | { type: 'nearMiss'; mouse: number }
  | { type: 'contact'; cat: number; mouse: number }
  | { type: 'cheer'; from: number; who: number }
  | { type: 'boost'; who: number }
  | { type: 'stumble'; who: number }
  | { type: 'over' }

const BOT_THINK: Record<BotLevel, number> = { facile: 0.3, normal: 0.16, fort: 0.1 }
/** Temps de réaction du Chat-bot (s) : il court vers l'endroit où la Souris était. */
const BOT_LAG: Record<BotLevel, number> = { facile: 0.6, normal: 0.33, fort: 0.12 }
/** Chances qu'un bot tente une fente ou une esquive quand l'occasion se présente (par réflexion). */
const BOT_SKILL: Record<BotLevel, number> = { facile: 0.35, normal: 0.6, fort: 0.85 }

/** Gestes guidés d'un point à un autre : ni collision ni pesanteur. */
const GUIDED = new Set<ChaseState>(['vault', 'climbUp', 'climbHigh', 'hang', 'swing', 'release'])
/** Souris hors d'atteinte : suspendue à la corde ou en plein envol. */
const ALOFT = new Set<ChaseState>(['swing', 'release'])

const angleDiff = (a: number, b: number) => {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/**
 * Ordre des duels : toutes les paires, en évitant qu'un joueur enchaîne deux duels quand c'est possible.
 */
export function schedule(n: number): [number, number][] {
  const left: [number, number][] = []
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) left.push([a, b])
  const out: [number, number][] = []
  const lastPlayed = Array(n).fill(-1)
  while (left.length) {
    let best = 0
    let bestScore = -Infinity
    left.forEach(([a, b], k) => {
      // Repos : nombre de duels depuis le dernier de chacun (le plus petit compte)
      const rest = Math.min(out.length - lastPlayed[a], out.length - lastPlayed[b])
      const score = rest * 10 - k * 0.01
      if (score > bestScore) {
        bestScore = score
        best = k
      }
    })
    const [pair] = left.splice(best, 1)
    lastPlayed[pair[0]] = out.length
    lastPlayed[pair[1]] = out.length
    out.push(pair)
  }
  return out
}

export interface ChaseOptions {
  /** Arène choisie par l'hôte, ou « Aléatoire » (une arène par duel). */
  arena?: ChaseArenaPick
  /** Graine du tirage des arènes (code de salle + numéro de partie). */
  seed?: number
}

/** Ordre des arènes en « Aléatoire » : permutation tirée de la graine, parcourue en boucle (jamais deux fois de suite). */
function arenaOrder(seed: number): ChaseArenaId[] {
  let x = (seed >>> 0) || 1
  const rnd = () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
  const list = [...CHASE_ARENA_IDS]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

export class ChaseSim {
  players: ChaseRunner[]
  /** Arène du duel en cours et ses obstacles. */
  arenaId: ChaseArenaId = 'stade'
  level: Level = chaseArenaOf('stade')
  /** Pronostics du duel : index du spectateur → index du duelliste. */
  votes = new Map<number, number>()
  /** Ralenti en cours (esquive in extremis), en temps réel. */
  slowmo = 0
  private nearMissed = false
  /** Positions récentes de la Souris (réaction du Chat-bot). */
  private trail: { t: number; x: number; y: number; z: number }[] = []
  private arenaPick: ChaseArenaPick
  private arenas: ChaseArenaId[]
  duels: [number, number][]
  duel = 0
  phase: ChasePhase = 'versus'
  phaseT = 0
  round = 0
  /** Temps restant de la manche. */
  time: number = CHASE.roundTime
  /** Duellistes (indices) : A, B ; Chat et Souris de la manche. */
  a = -1
  b = -1
  cat = -1
  mouse = -1
  /** Temps de la capture de la manche, ou null. */
  capture: number | null = null
  /** Vainqueur du duel (pendant `matchEnd`). */
  duelWinner = -1
  private listeners = new Set<(e: ChaseEvent) => void>()
  private lastCount = 0

  constructor(roster: ChaseSpec[], opts: ChaseOptions = {}) {
    this.arenaPick = opts.arena ?? 'random'
    this.arenas = arenaOrder(opts.seed ?? Math.floor(Math.random() * 1e9))
    this.players = roster.map((r, idx) => ({
      ...r,
      idx,
      mods: chaseCharOf(r.char).mods,
      x: 0,
      y: 0,
      vy: 0,
      grounded: true,
      peakY: 0,
      z: 0,
      face: 0,
      speed: 0,
      mx: 0,
      mz: 0,
      state: 'idle',
      stateT: 0,
      stateDur: 0,
      dirX: 0,
      dirZ: 1,
      fromX: 0,
      fromY: 0,
      fromZ: 0,
      toX: 0,
      toY: 0,
      toZ: 0,
      swing: null,
      ignore: null,
      straightT: 0,
      sprinting: false,
      lookBack: false,
      lungeHit: false,
      dodging: false,
      turnTo: 0,
      cd: 0,
      cdMax: 1,
      slideCd: 0,
      autoLock: 0,
      points: 0,
      matchWins: 0,
      totalPoints: 0,
      captures: 0,
      escapes: 0,
      bestCapture: null,
      offline: false,
      gone: false,
      support: 0,
      boostT: 0,
      boostCd: 0,
      goodVotes: 0,
      cheerTokens: CHASE.cheerRate,
      think: 0,
      goal: -1,
      plan: null,
    }))
    this.duels = schedule(this.players.length)
    this.startDuel(0)
  }

  on(fn: (e: ChaseEvent) => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit(e: ChaseEvent) {
    for (const fn of this.listeners) fn(e)
  }

  indexOf(slot: number) {
    return this.players.findIndex((p) => p.slot === slot)
  }

  /** Les deux coureurs sur le terrain. */
  get active(): ChaseRunner[] {
    return this.a < 0 ? [] : [this.players[this.a], this.players[this.b]]
  }

  roleOf(i: number): ChaseRole | null {
    return i === this.cat ? 'cat' : i === this.mouse ? 'mouse' : null
  }

  /** Temps écoulé depuis le départ de la manche. */
  get playT() {
    return CHASE.roundTime - this.time
  }

  // ───────────── Entrées ─────────────

  setInput(i: number, mx: number, mz: number) {
    const p = this.players[i]
    if (!p || p.bot) return
    const len = Math.hypot(mx, mz)
    p.mx = len > 1 ? mx / len : mx
    p.mz = len > 1 ? mz / len : mz
  }

  act(i: number, a: ChaseAct) {
    const p = this.players[i]
    if (!p || this.phase !== 'play' || (i !== this.cat && i !== this.mouse)) return
    if (a === 'jump') return this.tryJump(p)
    if (a === 'slide') return this.trySlide(p)
    // Bouton contextuel : l'objet à portée d'abord ; le Chat qui tient la Souris à portée de fente la tente quand même
    if (i === this.cat) {
      const m = this.players[this.mouse]
      const dx = m.x - p.x
      const dz = m.z - p.z
      const d = Math.hypot(dx, dz) + Math.max(0, Math.abs(m.y - p.y) - CHASE.tagHeight) * 4
      const inReach = d < CHASE.lungeDist + p.mods.lungeReach + 0.5 && (Math.sin(p.face) * dx + Math.cos(p.face) * dz) / Math.max(d, 1e-3) > 0.5
      if (!inReach && this.doContext(p)) return
      return this.tryLunge(p)
    }
    if (this.doContext(p)) return
    this.tryDodge(p)
  }

  setOffline(i: number, offline: boolean) {
    const p = this.players[i]
    if (!p) return
    p.offline = offline
    if (offline) p.mx = p.mz = 0
  }

  /** Joueur parti : il perd ses duels (celui en cours aussi). */
  drop(i: number) {
    const p = this.players[i]
    if (!p || p.gone) return
    p.gone = true
    p.mx = p.mz = 0
    if ((i === this.a || i === this.b) && this.phase !== 'matchEnd' && this.phase !== 'over') this.endDuel(i === this.a ? this.b : this.a)
  }

  /** Hôte : passe l'annonce du duel ou la bannière de fin. */
  skip() {
    if (this.phase === 'versus' || this.phase === 'roundEnd' || this.phase === 'matchEnd') this.phaseT = 1e3
  }

  // ───────────── Spectateurs ─────────────

  /** Joueurs qui attendent leur duel, sur un téléphone. */
  get spectators(): ChaseRunner[] {
    return this.players.filter((p) => p.idx !== this.a && p.idx !== this.b && !p.bot && !p.gone && !p.offline)
  }

  private isSpectator(i: number) {
    const p = this.players[i]
    return !!p && !p.bot && !p.gone && i !== this.a && i !== this.b && this.a >= 0
  }

  /** Durée de l'annonce : plus longue quand des spectateurs peuvent voter. */
  get versusTime() {
    return this.spectators.length ? CHASE.versusVoteTime : CHASE.versusTime
  }

  /** Pronostic d'un spectateur pour un duelliste, pendant l'annonce (modifiable jusqu'au décompte). */
  vote(from: number, who: number) {
    if (this.phase !== 'versus' || !this.isSpectator(from) || (who !== this.a && who !== this.b)) return
    this.votes.set(from, who)
  }

  /** Encouragement d'un spectateur : remplit la jauge du duelliste ; pleine, elle donne un coup de pouce. */
  cheer(from: number, who: number) {
    if (this.phase !== 'play' || !this.isSpectator(from) || (who !== this.a && who !== this.b)) return
    const f = this.players[from]
    const p = this.players[who]
    if (f.cheerTokens < 1) return
    f.cheerTokens -= 1
    this.emit({ type: 'cheer', from, who })
    if (p.boostT > 0 || p.boostCd > 0) return
    p.support = Math.min(1, p.support + 1 / (CHASE.cheerFill * Math.max(1, this.spectators.length)))
    if (p.support >= 1) {
      p.support = 0
      p.boostT = CHASE.boostTime
      p.boostCd = CHASE.boostTime + CHASE.boostCd
      this.emit({ type: 'boost', who })
    }
  }

  private stepSupport(dt: number) {
    for (const p of this.players) {
      p.cheerTokens = Math.min(CHASE.cheerRate, p.cheerTokens + CHASE.cheerRate * dt)
      p.boostT = Math.max(0, p.boostT - dt)
      p.boostCd = Math.max(0, p.boostCd - dt)
      p.support = Math.max(0, p.support - CHASE.cheerDecay * dt)
    }
  }

  // ───────────── Déroulé ─────────────

  private setPhase(phase: ChasePhase) {
    this.phase = phase
    this.phaseT = 0
    this.emit({ type: 'phase', phase, round: this.round, duel: this.duel })
  }

  private startDuel(k: number) {
    this.duel = k
    const pair = this.duels[k]
    if (!pair) {
      this.a = this.b = this.cat = this.mouse = -1
      this.setPhase('over')
      this.emit({ type: 'over' })
      return
    }
    ;[this.a, this.b] = pair
    this.round = 0
    this.arenaId = this.arenaPick === 'random' ? this.arenas[k % this.arenas.length] : this.arenaPick
    this.level = chaseArenaOf(this.arenaId)
    this.votes.clear()
    for (const p of this.players) {
      p.points = 0
      p.state = 'idle'
    }
    const [A, B] = this.active
    // Forfait : un joueur parti perd son duel sans le jouer
    if (A.gone || B.gone) {
      if (!A.gone) this.winDuel(A, B)
      else if (!B.gone) this.winDuel(B, A)
      this.startDuel(k + 1)
      return
    }
    this.cat = this.a
    this.mouse = this.b
    this.placeRunners()
    this.setPhase('versus')
  }

  /** Coins de départ (le Chat alterne de coin à chaque manche), tournés vers le centre. */
  private placeRunners() {
    const flip = this.round % 2 === 1
    for (const [k, i] of [this.cat, this.mouse].entries()) {
      const p = this.players[i]
      const [x, z] = SPAWNS[flip ? 1 - k : k]
      p.x = x
      p.y = p.vy = p.peakY = 0
      p.grounded = true
      p.z = z
      // Face à face, de part et d'autre de l'écran
      p.face = Math.atan2(z - x, x - z)
      p.swing = null
      p.support = p.boostT = p.boostCd = 0
      p.goal = -1
      p.plan = null
      p.speed = 0
      p.state = 'ready'
      p.stateT = 0
      p.cd = 0
      p.slideCd = 0
      p.autoLock = 0
      p.straightT = 0
      p.sprinting = false
      p.lookBack = false
      p.ignore = null
      p.think = 0
    }
  }

  private startRound() {
    this.round += 1
    // Rôles inversés à chaque manche
    const aIsCat = this.round % 2 === 1
    this.cat = aIsCat ? this.a : this.b
    this.mouse = aIsCat ? this.b : this.a
    this.time = CHASE.roundTime
    this.capture = null
    this.trail = []
    this.lastCount = 0
    this.placeRunners()
    this.setPhase('intro')
  }

  /**
   * Capture : le Chat bondit jusque dans le dos de la Souris (`grabLeap`), les mains se referment, puis l'image se
   * fige sur ce contact. Les deux clips (saisie, prise) sont calés l'un sur l'autre : même axe, même hauteur.
   */
  private startCapture() {
    const cat = this.players[this.cat]
    const mouse = this.players[this.mouse]
    const dx = mouse.x - cat.x
    const dz = mouse.z - cat.z
    const d = Math.hypot(dx, dz)
    const face = d > 1e-3 ? Math.atan2(dx, dz) : cat.face
    // Sol commun : celui de la Souris
    const y = groundAt(this.level, mouse.x, mouse.z, mouse.y)
    for (const p of [cat, mouse]) {
      p.face = face
      p.speed = 0
      p.vy = 0
      p.grounded = true
      p.lookBack = false
      p.dodging = false
      p.ignore = null
      p.swing = null
      p.fromX = p.x
      p.fromY = p.y
      p.fromZ = p.z
    }
    cat.toX = mouse.x - Math.sin(face) * CHASE.grabGap
    cat.toZ = mouse.z - Math.cos(face) * CHASE.grabGap
    cat.toY = mouse.toY = y
    mouse.toX = mouse.x
    mouse.toZ = mouse.z
    this.setState(cat, 'grab', CHASE.grabTime)
    this.setState(mouse, 'caught', CHASE.grabTime)
    this.capture = this.playT
    this.emit({ type: 'capture', cat: this.cat, mouse: this.mouse, time: this.capture })
    this.setPhase('freeze')
  }

  /** Bond du Chat vers la Souris, puis pose de contact tenue (les clips avancent avec `stateT`). */
  private stepFreeze(dt: number) {
    const leap = CHASE.grabLeap
    const before = this.phaseT - dt
    for (const p of this.active) {
      const u = Math.min(1, this.phaseT / leap)
      p.x = p.fromX + (p.toX - p.fromX) * u
      p.y = p.fromY + (p.toY - p.fromY) * u
      p.z = p.fromZ + (p.toZ - p.fromZ) * u
      p.stateT = Math.min(p.stateT, leap)
    }
    if (before < leap && this.phaseT >= leap) this.emit({ type: 'contact', cat: this.cat, mouse: this.mouse })
    if (this.phaseT >= leap + CHASE.freezeTime) this.endRound(true)
  }

  private endRound(captured: boolean) {
    const cat = this.players[this.cat]
    const mouse = this.players[this.mouse]
    if (captured) {
      cat.points += 1
      cat.totalPoints += 1
      cat.captures += 1
      const t = this.capture ?? CHASE.roundTime
      cat.bestCapture = cat.bestCapture === null ? t : Math.min(cat.bestCapture, t)
    } else {
      for (const p of [cat, mouse]) {
        p.speed = 0
        p.stateT = 0
        p.lookBack = false
      }
      mouse.points += 1
      mouse.totalPoints += 1
      mouse.escapes += 1
      mouse.state = 'cheer'
      mouse.stateDur = 1.1
      cat.state = 'idle'
      this.emit({ type: 'escape', mouse: mouse.idx })
    }
    this.setPhase('roundEnd')
  }

  private winDuel(w: ChaseRunner, l: ChaseRunner) {
    w.matchWins += 1
    this.duelWinner = w.idx
    for (const [from, who] of this.votes) if (who === w.idx) this.players[from].goodVotes += 1
    this.emit({ type: 'duelWin', who: w.idx, loser: l.idx })
  }

  private endDuel(winner: number) {
    const w = this.players[winner]
    const l = this.players[winner === this.a ? this.b : this.a]
    this.winDuel(w, l)
    w.state = 'taunt'
    w.stateT = 0
    l.state = 'idle'
    l.speed = w.speed = 0
    this.setPhase('matchEnd')
  }

  step(rawDt: number) {
    let dt = Math.min(rawDt, 0.05)
    if (this.slowmo > 0) {
      this.slowmo -= dt
      dt *= CHASE.slowmoRate
    }
    this.stepSupport(dt)
    this.phaseT += dt
    for (const p of this.active) {
      p.stateT += dt
      p.cd = Math.max(0, p.cd - dt)
      p.slideCd = Math.max(0, p.slideCd - dt)
      p.autoLock = Math.max(0, p.autoLock - dt)
    }
    switch (this.phase) {
      case 'versus':
        if (this.phaseT >= this.versusTime) this.startRound()
        break
      case 'intro': {
        const n = Math.ceil(CHASE.introTime - this.phaseT)
        if (n !== this.lastCount && n > 0) {
          this.lastCount = n
          this.emit({ type: 'count', n })
        }
        if (this.phaseT >= CHASE.introTime) {
          for (const p of this.active) {
            p.state = 'run'
            p.stateT = 0
          }
          this.setPhase('play')
        }
        break
      }
      case 'play':
        this.time = Math.max(0, this.time - dt)
        for (const p of this.active) {
          if (p.bot) this.runAI(p, dt)
          this.move(p, dt)
        }
        this.lookBacks()
        this.trail.push({ t: this.playT, x: this.players[this.mouse].x, y: this.players[this.mouse].y, z: this.players[this.mouse].z })
        if (this.trail.length > 60) this.trail.shift()
        this.checkNearMiss()
        if (this.checkCapture()) this.startCapture()
        else if (this.time <= 0) this.endRound(false)
        break
      case 'freeze':
        this.stepFreeze(dt)
        break
      case 'roundEnd':
        if (this.phaseT >= CHASE.roundEndTime) {
          const done = this.active.find((p) => p.points >= CHASE.pointsToWin)
          if (done) this.endDuel(done.idx)
          else this.startRound()
        }
        break
      case 'matchEnd':
        if (this.phaseT >= CHASE.matchEndTime) this.startDuel(this.duel + 1)
        break
      case 'over':
        break
    }
  }

  // ───────────── Coureurs ─────────────

  private setState(p: ChaseRunner, s: ChaseState, dur: number) {
    p.state = s
    p.stateT = 0
    p.stateDur = dur
  }

  private dir(p: ChaseRunner): [number, number] {
    return [Math.sin(p.face), Math.cos(p.face)]
  }

  /** Direction voulue : joystick s'il est poussé, sinon le cap. */
  private aim(p: ChaseRunner): [number, number] {
    const len = Math.hypot(p.mx, p.mz)
    return len > 0.3 ? [p.mx / len, p.mz / len] : this.dir(p)
  }

  /** Prêt à agir (course libre). */
  private canAct(p: ChaseRunner) {
    return p.state === 'run' && !p.offline
  }

  /** Bloc à franchir droit devant (entrée à moins de `reach`), avec son point de réception libre. */
  private vaultTarget(p: ChaseRunner, reach: number): { o: Obstacle; tx: number; ty: number; tz: number } | null {
    const [dx, dz] = this.dir(p)
    const r = CHASE.radius
    let best: { o: Obstacle; tx: number; ty: number; tz: number; t: number } | null = null
    for (const o of this.level.obstacles) {
      if (o.kind !== 'vault' || !obstacleBlocks(o, p.y) || o.y > p.y + 0.3) continue
      const hit = rayBox(o, p.x, p.z, dx, dz, r)
      if (!hit || hit.tIn > reach) continue
      const tx = p.x + dx * (hit.tOut + 0.25)
      const tz = p.z + dz * (hit.tOut + 0.25)
      const ty = groundAt(this.level, tx, tz, p.y)
      if (!freeAt(this.level, tx, tz, r, ty)) continue
      if (!best || hit.tIn < best.t) best = { o, tx, ty, tz, t: hit.tIn }
    }
    return best
  }

  /** Barre basse droit devant, à moins de `reach`. */
  private barAhead(p: ChaseRunner, reach: number) {
    const [dx, dz] = this.dir(p)
    return this.level.obstacles.some((o) => {
      if (o.kind !== 'lowBar' || !obstacleBlocks(o, p.y)) return false
      const hit = rayBox(o, p.x, p.z, dx, dz, CHASE.radius)
      return !!hit && hit.tIn <= reach
    })
  }

  /** Bord de plateforme droit devant, à moins de `reach` : point d'arrivée dessus et hauteur à grimper. */
  private ledgeAhead(p: ChaseRunner, reach: number): { tx: number; ty: number; tz: number; rise: number } | null {
    const [dx, dz] = this.dir(p)
    const r = CHASE.radius
    let best: { tx: number; ty: number; tz: number; rise: number; t: number } | null = null
    for (const s of this.level.surfaces) {
      if (!surfaceBlocks(s, p.x, p.z, p.y)) continue
      const hit = rayBox(s, p.x, p.z, dx, dz, r)
      if (!hit || hit.tIn > reach || (best && hit.tIn >= best.t)) continue
      // Assez loin du bord pour tenir debout, face au flanc touché
      const d = Math.max(0, hit.tIn) + r * 2 + 0.06
      const tx = p.x + dx * d
      const tz = p.z + dz * d
      const ty = groundAt(this.level, tx, tz, p.y + CHASE.climbHighMax - STEP)
      const rise = ty - p.y
      if (rise <= STEP || rise > CHASE.climbHighMax || !freeAt(this.level, tx, tz, r, ty)) continue
      best = { tx, ty, tz, rise, t: hit.tIn }
    }
    return best
  }

  /**
   * Mur de course à portée : sa face à moins de `reach`, le perso dans sa longueur. Course dans le sens du
   * mouvement le long du mur ; arrivé de face, vers le bout le plus éloigné (la course la plus longue).
   */
  private wallNear(p: ChaseRunner, reach: number): { o: Obstacle; side: number; along: number } | null {
    const r = CHASE.radius
    for (const o of this.level.obstacles) {
      if (o.kind !== 'wallRun' || Math.abs(o.y - p.y) > 0.4) continue
      const ax = alongX(o)
      const pa = ax ? p.x - o.x : p.z - o.z
      const pn = ax ? p.z - o.z : p.x - o.x
      const half = ax ? o.hw : o.hd
      const thick = ax ? o.hd : o.hw
      if (Math.abs(pa) > half + 0.1) continue
      const gap = Math.abs(pn) - thick - r
      if (gap < -0.05 || gap > reach) continue
      const va = ax ? Math.sin(p.face) : Math.cos(p.face)
      const along = Math.abs(va) > 0.25 ? Math.sign(va) : pa > 0 ? -1 : 1
      return { o, side: Math.sign(pn) || 1, along }
    }
    return null
  }

  /** Corde ou barre de fer à portée. */
  private swingNear(p: ChaseRunner): Swing | null {
    return this.level.swings.find((w) => Math.abs(w.y - p.y) < 0.6 && Math.hypot(p.x - w.x, p.z - w.z) < CHASE.swingReach) ?? null
  }

  /** Objet à portée : action du bouton contextuel (affichée sur la manette). */
  contextOf(p: ChaseRunner): ChaseCtx | null {
    if (p.state !== 'run') return null
    if (this.swingNear(p)) return 'swing'
    if (this.vaultTarget(p, CHASE.vaultReach)) return 'vault'
    if (this.barAhead(p, CHASE.vaultReach)) return 'underBar'
    if (this.wallNear(p, CHASE.wallReach)) return 'wallRun'
    if (this.ledgeAhead(p, CHASE.climbReach)) return 'climb'
    return null
  }

  /** Action de l'objet à portée. Faux s'il n'y en a pas. */
  private doContext(p: ChaseRunner) {
    if (!this.canAct(p)) return false
    const sw = this.swingNear(p)
    if (sw && this.startHang(p, sw)) return true
    const v = this.vaultTarget(p, CHASE.vaultReach)
    if (v) {
      this.startVault(p, v)
      return true
    }
    if (this.barAhead(p, CHASE.vaultReach)) {
      this.trySlide(p, true)
      return true
    }
    const w = this.wallNear(p, CHASE.wallReach)
    if (w) {
      this.startWallRun(p, w)
      return true
    }
    const l = this.ledgeAhead(p, CHASE.climbReach)
    if (l) {
      this.startClimb(p, l)
      return true
    }
    return false
  }

  /** Départ d'un geste guidé, du point où l'on est jusqu'à (tx, ty, tz). */
  private glide(p: ChaseRunner, tx: number, ty: number, tz: number) {
    p.fromX = p.x
    p.fromY = p.y
    p.fromZ = p.z
    p.toX = tx
    p.toY = ty
    p.toZ = tz
    p.vy = 0
    p.grounded = true
  }

  private startVault(p: ChaseRunner, v: { o: Obstacle; tx: number; ty: number; tz: number }) {
    this.setState(p, 'vault', CHASE.vaultTime * p.mods.vault)
    this.glide(p, v.tx, v.ty, v.tz)
    p.ignore = v.o
    this.emit({ type: 'move', who: p.idx, kind: 'vault' })
  }

  /** Grimper un bord : se hisser (niveau au-dessus) ou accrocher puis se hisser (deux niveaux). */
  private startClimb(p: ChaseRunner, l: { tx: number; ty: number; tz: number; rise: number }) {
    const high = l.rise > CHASE.climbUpMax
    this.setState(p, high ? 'climbHigh' : 'climbUp', (high ? CHASE.climbHighTime : CHASE.climbUpTime) * p.mods.vault)
    this.glide(p, l.tx, l.ty, l.tz)
    this.emit({ type: 'move', who: p.idx, kind: 'climb' })
  }

  private startWallRun(p: ChaseRunner, w: { o: Obstacle; side: number; along: number }) {
    const { o, side, along } = w
    const ax = alongX(o)
    const r = CHASE.radius
    const half = ax ? o.hw : o.hd
    const thick = ax ? o.hd : o.hw
    const pa = ax ? p.x - o.x : p.z - o.z
    // Jusqu'au bout du mur, puis un peu au-delà
    const room = along * half - pa
    const dur = Math.min(CHASE.wallTime, Math.max(0.35, (Math.abs(room) + 0.8) / CHASE.wallSpeed))
    if (ax) p.z = o.z + side * (thick + r + 0.04)
    else p.x = o.x + side * (thick + r + 0.04)
    p.dirX = ax ? along : 0
    p.dirZ = ax ? 0 : along
    p.face = Math.atan2(p.dirX, p.dirZ)
    this.setState(p, 'wallRun', dur)
    this.emit({ type: 'move', who: p.idx, kind: 'wallRun' })
  }

  /**
   * Corde ou barre de fer : accroche, balancement, envol dans la direction visée, réception en roulade. L'arrivée
   * doit être libre (raccourcie au besoin) ; elle peut être une plateforme du niveau 1.
   */
  private startHang(p: ChaseRunner, w: Swing) {
    const [dx, dz] = this.aim(p)
    const r = CHASE.radius
    for (let d = CHASE.releaseDist; d >= 1.2; d -= 0.4) {
      const tx = w.x + dx * d
      const tz = w.z + dz * d
      const ty = groundAt(this.level, tx, tz, w.y + CHASE.releaseRise - STEP)
      if (!freeAt(this.level, tx, tz, r, ty)) continue
      this.setState(p, 'hang', CHASE.hangTime)
      this.glide(p, tx, ty, tz)
      p.swing = w
      p.dirX = dx
      p.dirZ = dz
      p.face = Math.atan2(dx, dz)
      this.emit({ type: 'move', who: p.idx, kind: 'hang' })
      return true
    }
    return false
  }

  /** Sauter : corde ou barre à portée, sinon bloc devant, sinon mur, sinon vrai saut (d'une plateforme à l'autre). */
  private tryJump(p: ChaseRunner) {
    if (!this.canAct(p)) return
    const sw = this.swingNear(p)
    if (sw && this.startHang(p, sw)) return
    const v = this.vaultTarget(p, CHASE.vaultReach)
    if (v) return this.startVault(p, v)
    const w = this.wallNear(p, CHASE.wallReach)
    if (w) return this.startWallRun(p, w)
    const [dx, dz] = this.dir(p)
    this.setState(p, 'jump', CHASE.jumpTime)
    p.dirX = dx
    p.dirZ = dz
    p.vy = CHASE.jumpSpeed
    p.grounded = false
    p.peakY = p.y
    p.speed = Math.max(p.speed, 2.5)
    this.emit({ type: 'move', who: p.idx, kind: 'jump' })
  }

  /** Glissade : élan qui donne de la vitesse (bouton, avec recharge), ou passage sous une barre basse (`auto`). */
  private trySlide(p: ChaseRunner, auto = false) {
    if (!this.canAct(p) || p.speed < 1.5) return
    if (!auto && p.slideCd > 0) return
    const [dx, dz] = this.dir(p)
    this.setState(p, 'slide', CHASE.slideTime * p.mods.slide)
    p.dirX = dx
    p.dirZ = dz
    p.speed = Math.max(p.speed, CHASE.slideSpeed)
    if (!auto) p.slideCd = CHASE.slideCd
    this.emit({ type: 'move', who: p.idx, kind: 'slide' })
  }

  private tryLunge(p: ChaseRunner) {
    if (!this.canAct(p) || p.cd > 0) return
    const [dx, dz] = this.aim(p)
    p.face = Math.atan2(dx, dz)
    p.dirX = dx
    p.dirZ = dz
    p.lungeHit = false
    this.nearMissed = false
    p.cd = p.cdMax = CHASE.lungeCd
    this.setState(p, 'lunge', CHASE.lungeTime + CHASE.lungeRecover)
    this.emit({ type: 'lunge', who: p.idx })
  }

  /** Esquive : pas chassé du côté visé sans changer de cap, ou plongeon-roulade si l'on vise devant soi. */
  private tryDodge(p: ChaseRunner) {
    if (!this.canAct(p) || p.cd > 0) return
    const [dx, dz] = this.aim(p)
    const off = angleDiff(Math.atan2(dx, dz), p.face)
    const side = Math.abs(off) > CHASE.dodgeSide
    if (!side) p.face = Math.atan2(dx, dz)
    p.dirX = dx
    p.dirZ = dz
    p.dodging = true
    p.cd = p.cdMax = CHASE.dodgeCd * p.mods.dodgeCd
    // Cap vers +z : +x est à la gauche du perso
    this.setState(p, side ? (off > 0 ? 'dodgeL' : 'dodgeR') : 'roll', CHASE.dodgeTime)
    this.emit({ type: 'move', who: p.idx, kind: 'dodge' })
  }

  /** Trébuchement : seulement après une fente ratée (les obstacles ne font jamais de tort). */
  private stumble(p: ChaseRunner, dur: number) {
    this.setState(p, 'stumble', dur)
    p.sprinting = false
    p.straightT = 0
    this.emit({ type: 'stumble', who: p.idx })
  }

  /** Fin d'un geste : retour à la course, sans repasser aussitôt un obstacle automatique. */
  private backToRun(p: ChaseRunner) {
    p.state = 'run'
    p.ignore = null
    p.autoLock = 0.3
  }

  /**
   * Passage automatique : en courant vers un bloc, une barre basse ou un mur de course qu'on touche, le geste se
   * déclenche tout seul (franchir, glisser dessous, course murale).
   */
  private autoObstacle(p: ChaseRunner) {
    if (p.state !== 'run' || p.offline || p.autoLock > 0 || p.speed < CHASE.autoSpeed) return
    const [dx, dz] = this.dir(p)
    const r = CHASE.radius
    for (const o of this.level.obstacles) {
      if (o.kind === 'post' || !obstacleBlocks(o, p.y)) continue
      // Point de l'obstacle le plus proche : contact, et cap tourné vers lui
      const cx = Math.max(o.x - o.hw, Math.min(o.x + o.hw, p.x))
      const cz = Math.max(o.z - o.hd, Math.min(o.z + o.hd, p.z))
      const ox = cx - p.x
      const oz = cz - p.z
      const d = Math.hypot(ox, oz)
      if (d > r + CHASE.autoReach) continue
      const toward = d > 1e-4 ? (dx * ox + dz * oz) / d : 1
      if (o.kind === 'wallRun') {
        const w = this.wallNear(p, CHASE.autoReach)
        if (w && (toward > 0.2 || d < r + 0.06)) return this.startWallRun(p, w)
        continue
      }
      if (toward < 0.4) continue
      if (o.kind === 'vault') {
        const v = this.vaultTarget(p, r + CHASE.autoReach)
        if (v) return this.startVault(p, v)
      } else if (o.kind === 'lowBar') return this.trySlide(p, true)
    }
    // Bord de plateforme touché presque de face : on grimpe
    const l = this.ledgeAhead(p, 0.12)
    if (l) this.startClimb(p, l)
  }

  /** Sol, chute et réception : aucun dommage, une roulade si l'on tombe de haut. */
  private vertical(p: ChaseRunner, dt: number) {
    const g = groundAt(this.level, p.x, p.z, p.y)
    if (p.grounded) {
      if (p.y - g <= STEP) {
        p.y = g
        p.peakY = g
        return
      }
      p.grounded = false
      p.vy = 0
      p.peakY = p.y
    }
    p.vy -= CHASE.gravity * dt
    p.y += p.vy * dt
    p.peakY = Math.max(p.peakY, p.y)
    if (p.state === 'run' || p.state === 'turn180') this.setState(p, 'fall', 0.5)
    if (p.vy > 0 || p.y > g) return
    const drop = p.peakY - g
    p.y = p.peakY = g
    p.vy = 0
    p.grounded = true
    if (p.state !== 'jump' && p.state !== 'fall') return
    if (drop > CHASE.landRoll) {
      ;[p.dirX, p.dirZ] = this.dir(p)
      this.setState(p, 'roll', CHASE.landRollTime)
      p.dodging = false
      p.speed = Math.max(p.speed, CHASE.run)
    } else {
      this.backToRun(p)
      p.autoLock = 0
    }
    this.emit({ type: 'move', who: p.idx, kind: 'land' })
  }

  /** Avance d'un pas : geste en cours ou course au joystick, puis collisions. */
  private move(p: ChaseRunner, dt: number) {
    const u = p.stateDur > 0 ? p.stateT / p.stateDur : 1
    switch (p.state) {
      case 'run':
        this.locomotion(p, dt)
        this.autoObstacle(p)
        break
      case 'turn180': {
        const k = p.mods.keepTurn ? 1 : CHASE.turnKeep
        p.speed = Math.max(p.speed - CHASE.brake * dt * (1 - k), CHASE.run * k)
        p.face += angleDiff(p.turnTo, p.face) * Math.min(1, dt * 14)
        if (u >= 1) {
          p.face = p.turnTo
          p.state = 'run'
        }
        break
      }
      case 'jump':
      case 'fall': {
        // En l'air : élan gardé, cap à peine corrigé ; un bord à hauteur de mains s'attrape
        if (Math.hypot(p.mx, p.mz) > 0.3) {
          const t = angleDiff(Math.atan2(p.mx, p.mz), p.face)
          p.face += Math.max(-3 * dt, Math.min(3 * dt, t))
        }
        ;[p.dirX, p.dirZ] = this.dir(p)
        p.x += p.dirX * p.speed * dt
        p.z += p.dirZ * p.speed * dt
        const l = p.speed > CHASE.autoSpeed ? this.ledgeAhead(p, 0.12) : null
        if (l && l.rise <= CHASE.climbUpMax) return this.startClimb(p, l)
        break
      }
      case 'climbUp':
      case 'climbHigh': {
        // Monter d'abord, avancer ensuite (les mains tirent, puis les pieds passent le bord)
        const up = smooth(Math.min(1, u / 0.75))
        const fwd = smooth(Math.max(0, (u - 0.45) / 0.55))
        p.y = p.fromY + (p.toY - p.fromY) * up
        p.x = p.fromX + (p.toX - p.fromX) * fwd
        p.z = p.fromZ + (p.toZ - p.fromZ) * fwd
        if (u >= 1) {
          this.backToRun(p)
          p.peakY = p.y
          p.speed = Math.max(p.speed * 0.6, CHASE.run * 0.75)
        }
        break
      }
      case 'vault':
      case 'release': {
        const k = smooth(u)
        p.x = p.fromX + (p.toX - p.fromX) * k
        p.y = p.fromY + (p.toY - p.fromY) * k
        p.z = p.fromZ + (p.toZ - p.fromZ) * k
        if (u >= 1) {
          p.peakY = p.y
          if (p.state === 'vault') {
            this.backToRun(p)
            p.speed = Math.max(p.speed, CHASE.run)
          } else {
            // Réception en roulade, élan gardé
            this.setState(p, 'roll', CHASE.landRollTime)
            p.dodging = false
            p.speed = CHASE.run
          }
        }
        break
      }
      case 'hang': {
        // Accroche : le corps file sous la corde ou la barre
        const w = p.swing!
        const k = smooth(u)
        p.x = p.fromX + (w.x - p.fromX) * k
        p.z = p.fromZ + (w.z - p.fromZ) * k
        if (u >= 1) this.setState(p, 'swing', CHASE.swingTime)
        break
      }
      case 'swing': {
        const w = p.swing!
        p.x = w.x
        p.z = w.z
        if (u >= 1) {
          this.setState(p, 'release', CHASE.releaseTime)
          p.fromX = w.x
          p.fromZ = w.z
          p.swing = null
        }
        break
      }
      case 'slide': {
        // Élan : la glissade garde sa vitesse, et on en ressort en sprint
        p.speed = Math.max(CHASE.slideSpeed * 0.85, p.speed - 1.2 * dt)
        p.x += p.dirX * p.speed * dt
        p.z += p.dirZ * p.speed * dt
        if (u >= 1) {
          this.backToRun(p)
          p.speed = CHASE.sprint * p.mods.sprint
          p.sprinting = true
          p.straightT = CHASE.sprintAfter
        }
        break
      }
      case 'wallRun':
        p.x += p.dirX * CHASE.wallSpeed * dt
        p.z += p.dirZ * CHASE.wallSpeed * dt
        if (u >= 1) {
          this.backToRun(p)
          p.speed = CHASE.sprint * p.mods.sprint
          p.sprinting = true
          p.straightT = CHASE.sprintAfter
        }
        break
      case 'lunge': {
        const reach = CHASE.lungeDist + p.mods.lungeReach
        if (p.stateT <= CHASE.lungeTime) {
          p.x += p.dirX * (reach / CHASE.lungeTime) * dt
          p.z += p.dirZ * (reach / CHASE.lungeTime) * dt
        }
        p.speed = CHASE.run * 0.4
        if (u >= 1) {
          if (p.lungeHit) p.state = 'run'
          else {
            // Fente dans le vide : trébuchement, recharge pleine
            p.cd = p.cdMax = CHASE.lungeCd * p.mods.missPenalty
            this.emit({ type: 'miss', who: p.idx })
            this.stumble(p, CHASE.missStumble * p.mods.missPenalty)
          }
        }
        break
      }
      case 'dodgeL':
      case 'dodgeR':
      case 'roll': {
        const v = p.dodging ? CHASE.dodgeDist / CHASE.dodgeTime : CHASE.run
        p.x += p.dirX * v * dt
        p.z += p.dirZ * v * dt
        if (u >= 1) {
          this.backToRun(p)
          p.dodging = false
          p.speed = CHASE.run
        }
        break
      }
      case 'stumble':
        p.speed = Math.max(0, p.speed - CHASE.brake * dt)
        p.x += Math.sin(p.face) * p.speed * dt
        p.z += Math.cos(p.face) * p.speed * dt
        if (u >= 1) p.state = 'run'
        break
      default:
        break
    }
    if (GUIDED.has(p.state)) return
    this.collide(p)
    this.vertical(p, dt)
  }

  private locomotion(p: ChaseRunner, dt: number) {
    const mag = p.offline ? 0 : Math.min(1, Math.hypot(p.mx, p.mz))
    if (mag < 0.12) {
      p.speed = Math.max(0, p.speed - CHASE.brake * dt)
      p.straightT = 0
      p.sprinting = false
    } else {
      const target = Math.atan2(p.mx, p.mz)
      const diff = angleDiff(target, p.face)
      // Joystick inversé à pleine vitesse : demi-tour
      if (Math.abs(diff) > CHASE.turnAngle && p.speed > CHASE.run * 0.8) {
        this.setState(p, 'turn180', CHASE.turnTime)
        p.turnTo = target
        p.sprinting = false
        p.straightT = 0
        return
      }
      p.face += Math.max(-CHASE.turnRate * dt, Math.min(CHASE.turnRate * dt, diff))
      if (Math.abs(diff) < CHASE.straightTol && mag > 0.8) p.straightT += dt
      else p.straightT = Math.max(0, p.straightT - dt * 4)
      p.sprinting = p.straightT >= CHASE.sprintAfter
      const vmax = (p.sprinting ? CHASE.sprint * p.mods.sprint : CHASE.run) * mag * (p.boostT > 0 ? CHASE.boostMul : 1) * (p.idx === this.cat ? CHASE.catSpeed * chaseArenaOf(this.arenaId).catPace : 1)
      p.speed += Math.max(-CHASE.brake * dt, Math.min(CHASE.accel * dt, vmax - p.speed))
    }
    p.x += Math.sin(p.face) * p.speed * dt
    p.z += Math.cos(p.face) * p.speed * dt
  }

  /**
   * Collisions : on glisse le long des obstacles et des murs de l'arène, sans trébucher ni perdre sa vitesse
   * (rien sur le terrain ne fait de tort aux coureurs).
   */
  private collide(p: ChaseRunner) {
    const r = CHASE.radius
    for (const o of this.level.obstacles) {
      if (o === p.ignore || !obstacleBlocks(o, p.y)) continue
      if (o.kind === 'lowBar' && p.state === 'slide') continue
      const hit = pushOut(o, p.x, p.z, r)
      if (!hit) continue
      p.x += hit.nx * hit.depth
      p.z += hit.nz * hit.depth
    }
    for (const s of this.level.surfaces) {
      if (!surfaceBlocks(s, p.x, p.z, p.y)) continue
      const hit = pushOut(s, p.x, p.z, r)
      if (!hit) continue
      p.x += hit.nx * hit.depth
      p.z += hit.nz * hit.depth
    }
    const lim = HALF - r
    p.x = Math.max(-lim, Math.min(lim, p.x))
    p.z = Math.max(-lim, Math.min(lim, p.z))
  }

  private lookBacks() {
    const cat = this.players[this.cat]
    const m = this.players[this.mouse]
    const dx = cat.x - m.x
    const dz = cat.z - m.z
    const d = Math.hypot(dx, dz)
    m.lookBack = m.state === 'run' && m.speed > 2 && d < CHASE.lookBackDist && (Math.sin(m.face) * dx + Math.cos(m.face) * dz) / Math.max(d, 1e-3) < -0.3
    cat.lookBack = false
  }

  private checkCapture() {
    const c = this.players[this.cat]
    const m = this.players[this.mouse]
    if (c.state === 'stumble' || ALOFT.has(c.state)) return false
    // Pas au même niveau, ou Souris en plein envol
    if (Math.abs(c.y - m.y) > CHASE.tagHeight || ALOFT.has(m.state)) return false
    // Début de l'esquive : insaisissable (in extremis)
    if (m.dodging && m.stateT < CHASE.dodgeSafe) return false
    const d = Math.hypot(c.x - m.x, c.z - m.z)
    if (d < CHASE.tagDist) return true
    if (c.state === 'lunge' && c.stateT <= CHASE.lungeTime + 0.05) {
      const fx = c.x + c.dirX * 0.45
      const fz = c.z + c.dirZ * 0.45
      if (Math.hypot(fx - m.x, fz - m.z) < CHASE.lungeHit) {
        c.lungeHit = true
        return true
      }
    }
    return false
  }

  /** Esquive in extremis : la fente passe là où était la Souris. Ralenti bref, une fois par fente. */
  private checkNearMiss() {
    const c = this.players[this.cat]
    const m = this.players[this.mouse]
    if (this.nearMissed || c.state !== 'lunge' || c.stateT > CHASE.lungeTime + 0.05) return
    if (!m.dodging || m.stateT >= CHASE.dodgeSafe || Math.abs(c.y - m.y) > CHASE.tagHeight) return
    if (Math.hypot(c.x + c.dirX * 0.45 - m.x, c.z + c.dirZ * 0.45 - m.z) > CHASE.lungeHit + 0.25) return
    this.nearMissed = true
    this.slowmo = CHASE.slowmoTime
    this.emit({ type: 'nearMiss', mouse: m.idx })
  }

  // ───────────── Bots ─────────────

  /**
   * Le Chat suit le chemin le plus rapide vers la Souris, avec un temps de réaction ; la Souris rejoint la case où
   * son avance sur le Chat est la plus grande, par un chemin où il ne l'intercepte pas.
   */
  private runAI(p: ChaseRunner, dt: number) {
    p.think -= dt
    if (p.think > 0) return
    const lvl = p.bot ?? 'normal'
    p.think = BOT_THINK[lvl] * (0.8 + Math.random() * 0.4)
    const nav = navOf(this.level)
    const isCat = p.idx === this.cat
    const o = this.players[isCat ? this.mouse : this.cat]
    const skill = BOT_SKILL[lvl]
    const me = nav.nearest(p.x, p.y, p.z)
    const dist = Math.hypot(o.x - p.x, o.z - p.z)
    let path: number[]
    let kinds: (LinkKind | null)[]
    if (isCat) {
      const seen = this.trail.find((q) => q.t >= this.playT - BOT_LAG[lvl]) ?? o
      const it = nav.nearest(seen.x, seen.y, seen.z)
      const f = nav.times(me)
      path = nav.path(f, it)
      kinds = path.map((n) => f.kind[n])
    } else {
      const cat = nav.times(nav.nearest(o.x, o.y, o.z))
      let f = nav.times(me, 4, (n, t) => t + 0.12 < cat.time[n])
      // Cernée : au moins s'écarter, même en frôlant le Chat
      if (!nav.nodes[me].links.some((l) => f.time[l.to] < Infinity)) f = nav.times(me, 2.5)
      let best = -Infinity
      let goal = me
      for (let n = 0; n < nav.nodes.length; n++) {
        const t = f.time[n]
        if (t === Infinity) continue
        // Avance sur le Chat à l'arrivée, sans se jeter dans un coin ; une case proche ne suffit pas à fuir.
        // On garde son plan pour ne pas zigzaguer
        const lead = Math.min(3, cat.time[n] - t)
        const s = lead - nav.trap[n] * 1.0 - Math.max(0, 1.6 - t) * 0.7 + (n === p.goal ? 0.25 : 0)
        if (s > best) {
          best = s
          goal = n
        }
      }
      p.goal = goal
      path = nav.path(f, goal)
      kinds = path.map((n) => f.kind[n])
    }
    // Cap : la case la plus loin sur le chemin qu'on rejoint en ligne droite, ou le premier passage spécial
    let tx = o.x
    let tz = o.z
    p.plan = null
    if (path.length) {
      let k = 0
      while (k < 5 && k + 1 < path.length && kinds[k] === 'walk' && kinds[k + 1] === 'walk' && this.straight(p, nav.nodes[path[k + 1]])) k++
      if (kinds[k] === 'walk' && k + 1 < path.length && kinds[k + 1] !== 'walk' && Math.hypot(nav.nodes[path[k]].x - p.x, nav.nodes[path[k]].z - p.z) < 0.35) k++
      const t = nav.nodes[path[k]]
      p.plan = kinds[k]
      tx = t.x
      tz = t.z
      // Le Chat au contact vise la Souris elle-même
      if (isCat && path.length <= 3 && kinds.every((q) => q === 'walk')) {
        tx = o.x
        tz = o.z
      }
    } else if (!isCat) {
      // Acculée : droit à l'opposé du Chat
      tx = p.x * 2 - o.x
      tz = p.z * 2 - o.z
    }
    let ax = tx - p.x
    let az = tz - p.z
    const d = Math.hypot(ax, az)
    ax /= Math.max(d, 1e-3)
    az /= Math.max(d, 1e-3)
    // Lancé : virage en arc plutôt qu'un demi-tour sur place, qui casse l'élan
    const turn = angleDiff(Math.atan2(ax, az), p.face)
    const maxTurn = (115 * Math.PI) / 180
    if (p.plan === 'walk' && p.speed > 3 && dist > 1.6 && Math.abs(turn) > maxTurn) {
      const a = p.face + Math.sign(turn) * maxTurn
      ax = Math.sin(a)
      az = Math.cos(a)
    }
    p.mx = ax
    p.mz = az
    if (p.state !== 'run') return
    const [fx, fz] = this.dir(p)
    // Vide entre deux plateformes : sauter au bord
    if (p.plan === 'jump' && fx * ax + fz * az > 0.9) return this.tryJump(p)
    const level = Math.abs(o.y - p.y) <= CHASE.tagHeight
    const ox = (o.x - p.x) / Math.max(dist, 1e-3)
    const oz = (o.z - p.z) / Math.max(dist, 1e-3)
    if (isCat) {
      const reach = CHASE.lungeDist + p.mods.lungeReach
      if (level && dist < reach + 0.3 && fx * ox + fz * oz > 0.85 && Math.random() < skill * 0.6) this.tryLunge(p)
      return
    }
    const lunging = level && o.state === 'lunge' && dist < 2.6
    const sw = this.swingNear(p)
    if (sw && dist < 3 && Math.random() < skill) {
      // Corde : s'envoler à l'opposé du Chat
      p.mx = -ox
      p.mz = -oz
      if (this.startHang(p, sw)) return
    }
    if (!lunging && fx * ox + fz * oz < -0.3 && dist < 3 && p.speed > 3 && Math.random() < skill * 0.5) this.trySlide(p)
    else if ((lunging || (level && dist < 1.3)) && Math.random() < skill) {
      // Esquive de côté, vers la place libre
      const side = freeAt(this.level, p.x - oz * 1.4, p.z + ox * 1.4, CHASE.radius, p.y) ? 1 : -1
      p.mx = -oz * side
      p.mz = ox * side
      this.tryDodge(p)
    }
  }

  /** Ligne droite dégagée au même niveau jusqu'à une case. */
  private straight(p: ChaseRunner, n: { x: number; y: number; z: number }) {
    const d = Math.hypot(n.x - p.x, n.z - p.z)
    let y = p.y
    for (let t = 0.3; t < d; t += 0.3) {
      const x = p.x + ((n.x - p.x) * t) / d
      const z = p.z + ((n.z - p.z) * t) / d
      const g = groundAt(this.level, x, z, y)
      if (Math.abs(g - y) > STEP || !freeAt(this.level, x, z, 0.3, g)) return false
      y = g
    }
    return true
  }

  // ───────────── Instantanés et résultat ─────────────

  snapshot(): ChaseSnapshot {
    const next = this.duels[this.duel + 1]
    return {
      phase: this.phase,
      time: this.time,
      round: this.round,
      duel: this.duel,
      duels: this.duels.length,
      pair: this.a < 0 ? null : [this.players[this.a].slot, this.players[this.b].slot],
      next: next ? [this.players[next[0]].slot, this.players[next[1]].slot] : null,
      capture: this.capture,
      arena: this.arenaId,
      votes: Object.fromEntries([...this.votes].map(([f, w]) => [this.players[f].slot, this.players[w].slot])),
      players: this.players.map((p) => ({
        slot: p.slot,
        name: p.name,
        color: p.color,
        char: p.char,
        role: this.roleOf(p.idx),
        points: p.idx === this.a || p.idx === this.b ? p.points : 0,
        matchWins: p.matchWins,
        state: p.state,
        cd: p.cdMax > 0 ? Math.min(1, p.cd / p.cdMax) : 0,
        slideCd: Math.min(1, p.slideCd / CHASE.slideCd),
        ctx: this.roleOf(p.idx) && this.phase === 'play' ? this.contextOf(p) : null,
        support: p.boostT > 0 ? p.boostT / CHASE.boostTime : p.support,
        boost: p.boostT > 0,
        goodVotes: p.goodVotes,
        bot: p.bot,
        offline: p.offline || undefined,
      })),
    }
  }

  result(): ChaseResult {
    const sorted = [...this.players].sort(
      (x, y) => y.matchWins - x.matchWins || y.totalPoints - x.totalPoints || (x.bestCapture ?? 99) - (y.bestCapture ?? 99),
    )
    const ranking: ChaseResultEntry[] = sorted.map((p, k) => ({
      slot: p.slot,
      name: p.name,
      color: p.color,
      char: p.char,
      bot: p.bot,
      rank: k + 1,
      matchWins: p.matchWins,
      points: p.totalPoints,
      captures: p.captures,
      escapes: p.escapes,
      bestCapture: p.bestCapture,
    }))
    const titles: ChaseResult['titles'] = []
    const fastest = [...this.players].filter((p) => p.bestCapture !== null).sort((x, y) => x.bestCapture! - y.bestCapture!)[0]
    if (fastest) titles.push({ label: `Capture éclair (${fastest.bestCapture!.toFixed(2)} s)`, slot: fastest.slot })
    const hunter = [...this.players].sort((x, y) => y.captures - x.captures)[0]
    if (hunter && hunter.captures > 0) titles.push({ label: `Prédateur (${hunter.captures} captures)`, slot: hunter.slot })
    const ghost = [...this.players].sort((x, y) => y.escapes - x.escapes)[0]
    if (ghost && ghost.escapes > 0) titles.push({ label: `Insaisissable (${ghost.escapes} évasions)`, slot: ghost.slot })
    const oracle = [...this.players].sort((x, y) => y.goodVotes - x.goodVotes)[0]
    if (oracle && oracle.goodVotes > 0) titles.push({ label: `Meilleur pronostic (${oracle.goodVotes} juste${oracle.goodVotes > 1 ? 's' : ''})`, slot: oracle.slot })
    return { winner: ranking[0]?.slot ?? -1, ranking, titles }
  }
}
