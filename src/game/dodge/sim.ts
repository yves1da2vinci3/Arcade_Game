/**
 * Simulation de Dodgeball Royale, sans rendu : joueurs, balles, vies, attrapes, Super-Tir, bonus, bots.
 * Tourne sur la console ; les manettes n'envoient que des intentions (joystick, dash, attraper, lancer).
 * Repère du terrain : x vers la droite de l'écran, z vers la caméra (le haut de l'écran est -z).
 * Stade allongé en x : deux camps de départ aux extrémités, balles dans la bande centrale, abris qui
 * arrêtent joueurs et balles (cahier dodgeball § 5).
 * Ajouts (cahier ajouts) : layout d'abris tiré à chaque manche, balle qui réapparaît au centre, zone qui
 * se resserre sous 30 s, abris qui se rétractent sous 15 s, fauchage (dash dans un adversaire),
 * arracher la balle avec une lutte locale entre deux joueurs (le reste du terrain continue).
 * Balle d'or : une par manche, seule à enlever une vie ; les autres sonnent et font lâcher. Sous 40 s, il ne reste
 * qu'elle (chasse finale). Les éliminés peuvent lâcher une balle normale ou brouiller un joueur (`ghost`).
 */
import type { BotLevel } from '../config'
import { DODGE_ARENAS } from './arenas'
import { BALL_RULES, ballCount, DODGE, DODGE_BOTS, type Cover, type DodgeLayout } from './config'
import { clearShot, hideSpot, pushOut, segCover, steer } from './covers'
import { launcherOf, type LauncherMods } from './launchers'
import { DODGE_ARENA_IDS, type BallId, type DodgeArenaId, type DodgeArenaPick, type DodgePhase, type DodgePlayerState, type DodgeResult, type DodgeSnapshot, type GhostAct, type LauncherId } from './types'

export interface DodgeSpec {
  slot: number
  name: string
  color: string
  launcher: LauncherId
  bot?: BotLevel
}

export interface DodgePlayer extends DodgeSpec {
  idx: number
  mods: LauncherMods
  x: number
  z: number
  /** Orientation (rad, 0 = vers -z, sens horaire vu du dessus). */
  face: number
  vx: number
  vz: number
  mx: number
  mz: number
  state: DodgePlayerState
  stateT: number
  lives: number
  /** Balle tenue (index), ou -1. */
  ball: number
  /** Instant (horloge sim) du début de charge, ou -1. */
  chargeAt: number
  dashCd: number
  dashT: number
  invuln: number
  boots: number
  pickupT: number
  /** Lancer en cours (état `throw`) : direction et charge figées au relâcher, instant de départ de la balle (stateT), -1 une fois partie. */
  throwAng: number
  /** Direction demandée au relâcher, avant l'aide à la visée (recalculée au départ de la balle). */
  aimRaw: number
  /** Geste du lancer en cours : 0 à la main, 1 frappe du pied en course, 2 retourné acrobatique. */
  foot: 0 | 1 | 2
  /** Instant (horloge sim) de l'appui sur Pied, ou -1. */
  footAt: number
  throwCharge: number
  throwAt: number
  /** Fin de l'accompagnement (stateT). */
  throwEnd: number
  /** Durées de l'état en cours : sonné, récupération. */
  stunFor: number
  recoverFor: number
  /** Recharges : fauchage réussi, tentative de vol. */
  tackleCd: number
  stealCd: number
  /** Attraper maintenu depuis (horloge sim), ou -1. */
  catchHeld: number
  /** Direction du dernier choc reçu (vecteur unité au sol, nul sans choc) : sens des chutes et des réactions. */
  pushX: number
  pushZ: number
  /** Temps passé hors de la zone sûre (une vie perdue tous les `zoneTick`). */
  zoneT: number
  /** Adversaire en lutte, ou -1. */
  duel: number
  wins: number
  offline: boolean
  gone: boolean
  /** Stats : toutes manches. */
  outs: number
  hits: number
  catches: number
  throws: number
  roundOuts: number
  // IA
  think: number
  aimAt: number
  holdFor: number
  /** Destination du bot (suivie chaque image en contournant les abris), ou null. */
  goal: { x: number; z: number } | null
  /** Bot balle en main : le corps reste tourné vers ce point (pas chassés, recul), ou null. */
  lookAt: { x: number; z: number } | null
  /** Bot en lutte : délai avant son prochain appui. */
  mashT: number
  /** Bot qui tente d'arracher la balle : index du porteur visé, ou -1. */
  stealOn: number
  /** Brouillé (s restantes) : joystick inversé. */
  jam: number
  /** Éliminé : recharges de « lâcher une balle » et de « brouiller » (s), actions réussies (partie), prochaine action d'un bot. */
  dropCd: number
  jamCd: number
  ghosts: number
  ghostT: number
}

/** Lutte pour une balle : voleur contre porteur, efforts (0–100), durée écoulée. */
export interface Struggle {
  thief: number
  carrier: number
  t: number
  eThief: number
  eCarrier: number
}

/** `gone` : balle normale retirée par la chasse finale (elle s'enfonce, puis reste cachée ; son index ne change pas). */
export type BallState = 'ground' | 'held' | 'flying' | 'gone'

export interface Ball {
  idx: number
  /** Balle d'or : la seule qui enlève une vie. */
  gold: boolean
  /** Temps depuis son retrait (`gone`). */
  goneT: number
  state: BallState
  x: number
  z: number
  /** Hauteur visuelle (m). */
  y: number
  vx: number
  vz: number
  /** Vitesse verticale (m/s) : pesanteur et rebonds. Sert au rendu seulement, aucune règle ne lit la hauteur. */
  vy: number
  /** Une balle en bout de course garde un reste d'élan (part de sa vitesse, résorbée en ~0,1 s). */
  coast: number
  owner: number
  thrower: number
  super: boolean
  bounces: number
  travelled: number
  curve: number
}

export interface DodgeBonus {
  x: number
  z: number
  t: number
}

export type DodgeEvent =
  | { type: 'phase'; phase: DodgePhase; round: number; winner?: number; reason?: 'last' | 'time' | 'draw' }
  | { type: 'throw'; who: number; super: boolean; foot: 0 | 1 | 2 }
  | { type: 'hit'; attacker: number; target: number; x: number; z: number; super: boolean; gold: boolean }
  /** `vx` / `vz` : vitesse de la balle à l'arrivée (recul de l'attrapeur) ; `ball` : où elle est à cet instant. */
  | { type: 'catch'; who: number; thrower: number; x: number; z: number; vx: number; vz: number; ball: [number, number, number]; gold: boolean }
  | { type: 'out'; target: number; by: number }
  | { type: 'pickup'; who: number; gold: boolean }
  | { type: 'dash'; who: number }
  | { type: 'charged'; who: number }
  | { type: 'bonusSpawn' }
  | { type: 'bonusPick'; who: number }
  /** Balle réapparue au centre (le jeu s'endormait). */
  | { type: 'ballSpawn' }
  /** La zone commence à se resserrer ; un joueur y perd une vie. */
  | { type: 'zone' }
  | { type: 'zoneHurt'; target: number }
  | { type: 'coverDrop' }
  /** Chasse finale : les balles normales disparaissent. */
  | { type: 'hunt' }
  /** Un éliminé lâche une balle (position de départ), ou brouille un joueur. */
  | { type: 'ghostDrop'; who: number; x: number; z: number }
  | { type: 'jam'; who: number; target: number }
  | { type: 'tackle'; who: number; target: number }
  | { type: 'struggle'; thief: number; carrier: number }
  /** `winner` : index du gagnant, -1 si la lutte est interrompue (balle au sol). */
  | { type: 'struggleEnd'; thief: number; carrier: number; winner: number }
  | { type: 'over' }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** Hachage FNV-1a d'une chaîne (tirage du layout d'une manche). */
/** Outil de développement (/dev/dodge?layout=N) : index du layout imposé à chaque manche, −1 sinon. */
export const DODGE_DEV = { layout: -1 }

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const rand = (a: number, b: number) => a + Math.random() * (b - a)

export class DodgeSim {
  players: DodgePlayer[]
  balls: Ball[] = []
  bonus: DodgeBonus | null = null
  phase: DodgePhase = 'intro'
  phaseT = 0
  round = 1
  time = DODGE.roundTime
  /** Horloge de la simulation (s). */
  clock = 0
  roundWinner = -1
  matchWinner = -1
  roomCode: string
  matchId: number
  /** Layout d'abris de la manche, ses abris, et leur rétractation (0 → 1) en fin de manche. */
  layout: DodgeLayout = DODGE_ARENAS.neon.layouts[0]
  covers: Cover[] = []
  coverDrop = 0
  /** Demi-longueur de la zone sûre (la zone se resserre sous `DODGE.zoneAt`). */
  safeHalf = DODGE.halfW
  struggles: Struggle[] = []
  /** Arène de la partie (décor et layouts). */
  arenaId: DodgeArenaId
  /** Chasse finale en cours. */
  hunt = false
  /** Temps sans balle libre au sol (réapparition au centre). */
  private dryT = 0
  /** Pas de temps de l'image en cours, pour le lissage des entrées des bots. */
  private aiDt = 1 / 60
  private zoneOn = false
  private bonusT = DODGE.bonusEvery
  private listeners = new Set<(e: DodgeEvent) => void>()
  private overSent = false

  constructor(roster: DodgeSpec[], opts: { roomCode?: string; ball?: BallId; matchId?: number; arena?: DodgeArenaPick } = {}) {
    this.roomCode = opts.roomCode ?? ''
    this.matchId = opts.matchId ?? 0
    const pick = opts.arena ?? 'random'
    this.arenaId = pick === 'random' ? DODGE_ARENA_IDS[hash(`${this.roomCode}|arène|${this.matchId}`) % DODGE_ARENA_IDS.length] : pick
    // La balle de la partie module la vitesse des tirs et la fenêtre d'attrape de tous les joueurs
    const ball = BALL_RULES[opts.ball ?? 'classic']
    this.players = roster.map((r, idx) => {
      const base = launcherOf(r.launcher).mods
      const mods = { ...base, ballSpeed: base.ballSpeed * ball.speedMul, catchWindow: base.catchWindow * ball.catchMul }
      return {
        ...r,
        idx,
        mods,
        x: 0,
        z: 0,
        face: 0,
        vx: 0,
        vz: 0,
        mx: 0,
        mz: 0,
        state: 'idle',
        stateT: 0,
        lives: mods.lives,
        ball: -1,
        chargeAt: -1,
        footAt: -1,
        foot: 0,
        aimRaw: 0,
        dashCd: 0,
        dashT: 0,
        invuln: 0,
        boots: 0,
        pickupT: 0,
        throwAng: 0,
        throwCharge: 0,
        throwAt: -1,
        throwEnd: 0,
        stunFor: 0,
        recoverFor: 0,
        tackleCd: 0,
        stealCd: 0,
        catchHeld: -1,
        zoneT: 0,
        pushX: 0,
        pushZ: 0,
        duel: -1,
        wins: 0,
        offline: false,
        gone: false,
        outs: 0,
        hits: 0,
        catches: 0,
        throws: 0,
        roundOuts: 0,
        think: 0,
        aimAt: 0,
        holdFor: 0,
        goal: null,
        lookAt: null,
        mashT: 0,
        stealOn: -1,
        jam: 0,
        dropCd: 0,
        jamCd: 0,
        ghosts: 0,
        ghostT: 0,
      }
    })
    this.resetRound()
  }

  on(fn: (e: DodgeEvent) => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit(e: DodgeEvent) {
    // Un écouteur en erreur (son, réseau, affichage) ne doit ni casser les suivants ni figer la simulation
    this.listeners.forEach((f) => {
      try {
        f(e)
      } catch (err) {
        console.error('[dodge] écouteur', e.type, err)
      }
    })
  }

  indexOf(slot: number) {
    return this.players.findIndex((p) => p.slot === slot)
  }

  setOffline(i: number, offline: boolean) {
    const p = this.players[i]
    if (!p) return
    p.offline = offline
    if (offline) {
      p.mx = 0
      p.mz = 0
    }
  }

  /** Joueur parti pour de bon : éliminé, il ne revient pas aux manches suivantes. */
  drop(i: number) {
    const p = this.players[i]
    if (!p || p.gone) return
    p.gone = true
    this.eliminate(p, -1)
  }

  private alive() {
    return this.players.filter((p) => !p.gone && p.lives > 0)
  }

  /** Abris qui arrêtent encore joueurs et balles (aucun une fois rétractés). */
  get cover(): Cover[] {
    return this.coverDrop >= 0.6 ? [] : this.covers
  }

  /**
   * Layout de la manche : la manche 1 reprend la disposition de l'image de l'arène (sauf au néon), les suivantes
   * suivent un ordre tiré de (salle, partie), sans répétition dans la partie. `DODGE_DEV.layout` impose un layout.
   */
  private pickLayout() {
    const { layouts, shuffle } = DODGE_ARENAS[this.arenaId]
    const order = layouts.map((_, i) => i)
    // Mélange (Fisher-Yates) déterministe, le premier layout gardé en tête hors néon
    for (let i = order.length - 1; i > (shuffle ? 0 : 1); i--) {
      const j = (shuffle ? 0 : 1) + (hash(`${this.roomCode}|${this.matchId}|${i}`) % (i + 1 - (shuffle ? 0 : 1)))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const dev = DODGE_DEV.layout
    const i = dev >= 0 && dev < layouts.length ? dev : order[(this.round - 1) % order.length]
    this.layout = layouts[i]
    this.covers = this.layout.covers
  }

  private newBall(x: number, z: number, gold = false): Ball {
    const b: Ball = { idx: this.balls.length, gold, goneT: 0, state: 'ground', x, z, y: DODGE.ballRadius, vx: 0, vz: 0, vy: 0, coast: 0, owner: -1, thrower: -1, super: false, bounces: 0, travelled: 0, curve: 0 }
    pushOut(this.covers, b, DODGE.ballRadius)
    return b
  }

  resetRound() {
    const n = this.players.length
    this.pickLayout()
    this.coverDrop = 0
    this.safeHalf = DODGE.halfW
    this.struggles = []
    this.zoneOn = false
    this.hunt = false
    this.dryT = 0
    // Deux camps aux extrémités : ⌈n/2⌉ à gauche (index pairs), le reste à droite. Ce ne sont pas des équipes.
    const sides = [this.players.filter((_, i) => i % 2 === 0), this.players.filter((_, i) => i % 2 === 1)]
    this.players.forEach((p, i) => {
      const side = i % 2 === 0 ? -1 : 1
      const mates = sides[i % 2]
      const k = mates.indexOf(p)
      const gap = Math.min(3.2, (DODGE.halfD * 2 - 2.4) / Math.max(1, mates.length - 1))
      p.x = side * (DODGE.halfW - 1.6)
      p.z = (k - (mates.length - 1) / 2) * gap
      // Face au centre (face 0 = vers -z, sens horaire : +π/2 regarde vers +x)
      p.face = side < 0 ? Math.PI / 2 : -Math.PI / 2
      p.vx = p.vz = p.mx = p.mz = 0
      p.lives = p.gone ? 0 : p.mods.lives
      p.state = p.gone ? 'out' : 'idle'
      p.stateT = 0
      p.ball = -1
      p.chargeAt = -1
      p.footAt = -1
      p.foot = 0
      p.dashCd = p.dashT = p.invuln = p.boots = p.pickupT = 0
      p.throwAt = -1
      p.tackleCd = p.stealCd = p.zoneT = 0
      p.catchHeld = -1
      p.duel = -1
      p.stealOn = -1
      p.lookAt = null
      p.roundOuts = 0
      p.goal = null
      p.jam = p.dropCd = p.jamCd = 0
      // Coup d'envoi : chaque bot hésite un peu avant de courir aux balles
      const lv = DODGE_BOTS[p.bot ?? 'normal']
      p.think = rand(lv.kickoff[0], lv.kickoff[1])
    })
    // Balles sur la ligne médiane, à égale distance des deux camps : l'or au centre, les normales de part et d'autre
    const side = Math.random() < 0.5 ? 1 : -1
    const mid = this.covers.find((c) => Math.abs(c.x) < c.hw && Math.abs(c.z) < c.hd)
    this.balls = []
    // Abri au centre (Citadelle) : l'or contre lui, sur la ligne médiane
    this.balls.push(this.newBall(0, mid ? side * (mid.hd + DODGE.ballRadius + 0.1) : 0, true))
    for (const z of [-2.2 * side, 2.2 * side, -4.2 * side, 4.2 * side].slice(0, ballCount(n) - 1)) this.balls.push(this.newBall(0, mid ? z * 1.15 : z))
    this.bonus = null
    this.bonusT = DODGE.bonusEvery * 0.6
    this.time = DODGE.roundTime
    this.roundWinner = -1
    this.phase = 'intro'
    this.phaseT = 0
    this.emit({ type: 'phase', phase: 'intro', round: this.round })
  }

  // ───────────────────────── Ordres ─────────────────────────

  private canAct(p: DodgePlayer) {
    return this.phase === 'play' && !p.gone && p.lives > 0 && p.state !== 'stun' && p.state !== 'out' && p.state !== 'down' && p.state !== 'struggle'
  }

  setInput(i: number, mx: number, mz: number) {
    const p = this.players[i]
    if (!p) return
    const len = Math.hypot(mx, mz)
    p.mx = len > 1 ? mx / len : mx
    p.mz = len > 1 ? mz / len : mz
  }

  /**
   * Action d'un joueur éliminé : `drop` fait rouler une balle normale depuis le bord le plus proche vers le centre
   * (pas pendant la chasse) ; `jam` inverse le joystick d'un joueur en vie. Renvoie faux si l'action est refusée.
   */
  ghost(i: number, act: GhostAct, target = -1): boolean {
    const p = this.players[i]
    if (!p || p.gone || p.state !== 'out' || this.phase !== 'play') return false
    if (act === 'jam') {
      const o = this.players[target]
      if (p.jamCd > 0 || !o || o.gone || o.lives <= 0 || o.jam > 0) return false
      o.jam = DODGE.ghost.jamTime
      p.jamCd = DODGE.ghost.cooldown
      p.ghosts += 1
      this.emit({ type: 'jam', who: p.idx, target: o.idx })
      return true
    }
    if (act !== 'drop' || p.dropCd > 0 || this.hunt || this.balls.filter((b) => b.state !== 'gone').length >= DODGE.ghost.maxBalls) return false
    const W = DODGE.halfW - DODGE.ballRadius
    const D = DODGE.halfD - DODGE.ballRadius
    const alongX = W - Math.abs(p.x) < D - Math.abs(p.z)
    const b = this.newBall(alongX ? (Math.sign(p.x) || 1) * W : clamp(p.x, -W, W), alongX ? clamp(p.z, -D, D) : (Math.sign(p.z) || 1) * D)
    const a = Math.atan2(-b.z, rand(-2, 2) - b.x)
    b.vx = Math.cos(a) * DODGE.ghost.dropSpeed
    b.vz = Math.sin(a) * DODGE.ghost.dropSpeed
    this.balls.push(b)
    p.dropCd = DODGE.ghost.cooldown
    p.ghosts += 1
    this.emit({ type: 'ghostDrop', who: p.idx, x: b.x, z: b.z })
    return true
  }

  dash(i: number, mx: number, mz: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.dashCd > 0 || p.state === 'dash' || (p.state === 'throw' && (p.throwAt >= 0 || p.foot === 2))) return
    // Brouillé : le joystick est inversé, ici comme en course et au lancer
    const inv = p.jam > 0 ? -1 : 1
    let dx = mx * inv
    let dz = mz * inv
    if (Math.hypot(dx, dz) < 0.2) {
      dx = Math.sin(p.face)
      dz = -Math.cos(p.face)
    }
    const len = Math.hypot(dx, dz) || 1
    p.vx = (dx / len) * DODGE.dash.speed
    p.vz = (dz / len) * DODGE.dash.speed
    p.chargeAt = -1
    p.footAt = -1
    this.setState(p, 'dash')
    p.dashT = DODGE.dash.duration
    p.invuln = DODGE.dash.invuln
    p.dashCd = p.mods.dashCooldown
    this.emit({ type: 'dash', who: p.idx })
  }

  /**
   * Appui sur Attraper : en lutte, un effort ; sinon la posture d'attrape (mains vides). Le bouton maintenu
   * près d'un porteur (`DODGE.stealHold`) lance une tentative de vol (cf. `updatePlayer`).
   */
  catch(i: number) {
    const p = this.players[i]
    if (!p) return
    if (p.state === 'struggle') return this.struggleTap(p)
    if (!this.canAct(p) || p.ball >= 0) return
    if (p.catchHeld < 0) p.catchHeld = this.clock
    if (p.state === 'dash' || p.state === 'catch' || p.state === 'recover' || p.state === 'throw') return
    this.setState(p, 'catch')
  }

  /** Attraper relâché : fin du maintien (vol). */
  catchRelease(i: number) {
    const p = this.players[i]
    if (p) p.catchHeld = -1
  }

  throwPress(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash' || p.state === 'throw' || p.chargeAt >= 0 || p.footAt >= 0) return
    p.chargeAt = this.clock
  }

  /** Relâcher : la charge est mesurée ici, depuis l'appui (un relâcher sans appui reçu = tir rapide). */
  throwRelease(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash' || p.state === 'throw' || p.footAt >= 0) {
      if (p) p.chargeAt = -1
      return
    }
    const held = p.chargeAt >= 0 ? this.clock - p.chargeAt : 0
    const charge = clamp(held / DODGE.chargeTime, 0, 1)
    p.chargeAt = -1
    this.startThrow(p, 0, charge)
    // Geste de lancer : élan (sauf si la charge l'a déjà fait), fouetté, départ de la balle, accompagnement
    p.throwAt = Math.max(DODGE.throwWhip, DODGE.throwWindup - held)
  }

  /** Appui sur Pied (balle en main) : maintenu `DODGE.kick.bigHold` s, il prépare un retourné. */
  kickPress(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash' || p.state === 'throw' || p.chargeAt >= 0 || p.footAt >= 0) return
    p.footAt = this.clock
  }

  /** Relâcher Pied : frappe en course (appui court) ou retourné (maintenu). */
  kickRelease(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash' || p.state === 'throw' || p.chargeAt >= 0) {
      if (p) p.footAt = -1
      return
    }
    const big = p.footAt >= 0 && this.clock - p.footAt >= DODGE.kick.bigHold
    p.footAt = -1
    this.startThrow(p, big ? 2 : 1, big ? 1 : 0)
    p.throwAt = big ? DODGE.kick.bigAt : DODGE.kick.at
  }

  /** Charge du retourné (0–1), ou -1 si Pied n'est pas maintenu. */
  footChargeOf(p: DodgePlayer) {
    return p.footAt >= 0 ? clamp((this.clock - p.footAt) / DODGE.kick.bigHold, 0, 1) : -1
  }

  /** Début d'un lancer (main ou pied) : direction figée au relâcher, le joystick, sinon la face ; légère aide à la visée. */
  private startThrow(p: DodgePlayer, foot: 0 | 1 | 2, charge: number) {
    const inv = p.jam > 0 ? -1 : 1
    let dx = p.mx * inv
    let dz = p.mz * inv
    if (Math.hypot(dx, dz) < 0.25) {
      dx = Math.sin(p.face)
      dz = -Math.cos(p.face)
    }
    p.aimRaw = Math.atan2(dx, -dz)
    const ang = p.bot ? p.aimRaw : this.assist(p, p.aimRaw)
    p.face = ang
    p.throwAng = ang
    p.throwCharge = charge
    p.foot = foot
    this.setState(p, 'throw')
  }

  chargeOf(p: DodgePlayer) {
    return p.chargeAt >= 0 ? clamp((this.clock - p.chargeAt) / DODGE.chargeTime, 0, 1) : -1
  }

  /** Hôte : passer l'attente de fin de manche. */
  skipRoundEnd() {
    if (this.phase === 'roundEnd') this.phaseT = DODGE.roundEndTime
  }

  private setState(p: DodgePlayer, s: DodgePlayerState) {
    p.state = s
    p.stateT = 0
  }

  private stun(p: DodgePlayer, t: number) {
    this.setState(p, 'stun')
    p.stunFor = t
  }

  // ───────────────────────── Boucle ─────────────────────────

  step(rawDt: number) {
    const dt = Math.min(rawDt, 0.05)
    this.clock += dt
    this.phaseT += dt
    switch (this.phase) {
      case 'intro':
        if (this.phaseT >= DODGE.introTime) {
          this.phase = 'play'
          this.phaseT = 0
          this.emit({ type: 'phase', phase: 'play', round: this.round })
        }
        break
      case 'play':
        this.time = Math.max(0, this.time - dt)
        this.updateArena(dt)
        for (const p of this.players) if (p.bot) this.runAI(p, dt)
        for (const p of this.players) this.updatePlayer(p, dt)
        this.updateStruggles(dt)
        this.resolveBodies()
        this.updateBalls(dt)
        this.updateBonus(dt)
        this.checkRoundEnd()
        break
      case 'roundEnd':
        for (const p of this.players) this.updatePlayer(p, dt)
        this.updateBalls(dt)
        if (this.phaseT >= DODGE.roundEndTime) this.nextRound()
        break
      case 'matchEnd':
        for (const p of this.players) this.updatePlayer(p, dt)
        if (this.phaseT >= DODGE.matchEndTime && !this.overSent) {
          this.overSent = true
          this.emit({ type: 'over' })
        }
        break
    }
  }

  private updatePlayer(p: DodgePlayer, dt: number) {
    p.stateT += dt
    p.dashCd = Math.max(0, p.dashCd - dt)
    p.invuln = Math.max(0, p.invuln - dt)
    p.boots = Math.max(0, p.boots - dt)
    p.tackleCd = Math.max(0, p.tackleCd - dt)
    p.stealCd = Math.max(0, p.stealCd - dt)
    p.jam = Math.max(0, p.jam - dt)
    p.dropCd = Math.max(0, p.dropCd - dt)
    p.jamCd = Math.max(0, p.jamCd - dt)
    if (p.state === 'out') {
      // Éliminé : il glisse encore un peu sur l'élan du coup, puis reste au sol
      const f = Math.exp(-dt * 7)
      p.vx *= f
      p.vz *= f
      p.x = clamp(p.x + p.vx * dt, -DODGE.halfW + DODGE.bodyRadius, DODGE.halfW - DODGE.bodyRadius)
      p.z = clamp(p.z + p.vz * dt, -DODGE.halfD + DODGE.bodyRadius, DODGE.halfD - DODGE.bodyRadius)
      // Le corps ne glisse pas dans un abri
      pushOut(this.cover, p, DODGE.bodyRadius)
      return
    }
    const playing = this.phase === 'play'
    if (p.state === 'dash') {
      p.dashT -= dt
      // Impulsion : forte au départ, qui retombe (même distance qu'à vitesse constante)
      const u = clamp(1 - p.dashT / DODGE.dash.duration, 0, 1)
      const sp = Math.hypot(p.vx, p.vz)
      if (sp > 0.01) {
        const want = DODGE.dash.speed * (1.6 - 1.2 * u)
        p.vx = (p.vx / sp) * want
        p.vz = (p.vz / sp) * want
      }
      if (playing && p.tackleCd <= 0) this.tryTackle(p)
      if (p.state === 'dash' && p.dashT <= 0) {
        p.vx *= 0.25
        p.vz *= 0.25
        this.setState(p, 'idle')
      }
    } else if (p.state === 'stun') {
      p.vx *= 0.85
      p.vz *= 0.85
      if (p.stateT >= p.stunFor) this.setState(p, 'idle')
    } else if (p.state === 'down') {
      // Fauché : il glisse un peu, puis se relève
      p.vx *= Math.exp(-dt * 6)
      p.vz *= Math.exp(-dt * 6)
      if (p.stateT >= DODGE.downTime) this.setState(p, 'idle')
    } else if (p.state === 'struggle') {
      p.vx = p.vz = 0
    } else if (p.state === 'catch') {
      if (p.stateT >= p.mods.catchWindow) {
        this.setState(p, 'recover')
        p.recoverFor = DODGE.catchRecover
      }
    } else if (p.state === 'recover') {
      if (p.stateT >= p.recoverFor) this.setState(p, 'idle')
    } else if (p.state === 'throw') {
      if (p.throwAt >= 0 && p.stateT >= p.throwAt) this.launch(p)
      else if (p.throwAt < 0 && p.stateT >= p.throwEnd) this.setState(p, 'idle')
    }

    if (p.state === 'throw' && p.foot === 2) {
      // Retourné : saut sur place, puis au sol jusqu'à la fin du geste
      p.vx *= Math.exp(-dt * 12)
      p.vz *= Math.exp(-dt * 12)
    } else if (p.state === 'throw' && p.foot === 1 && p.throwAt >= 0) {
      // Frappe en course : élan vers la cible jusqu'au contact
      const k = 1 - Math.exp(-dt * 10)
      p.vx += (Math.sin(p.throwAng) * DODGE.kick.lunge - p.vx) * k
      p.vz += (-Math.cos(p.throwAng) * DODGE.kick.lunge - p.vz) * k
    } else if (p.state !== 'dash' && p.state !== 'stun' && p.state !== 'down' && p.state !== 'struggle') {
      const active = playing && !p.offline
      let speed = DODGE.moveSpeed * p.mods.move * (p.boots > 0 ? DODGE.bootsMul : 1)
      if (p.chargeAt >= 0 || p.footAt >= 0) speed *= DODGE.chargeMove
      if (p.state === 'catch' || p.state === 'recover') speed *= 0.45
      if (p.state === 'throw') speed *= p.foot ? 0.3 : DODGE.throwMove
      const inv = p.jam > 0 ? -1 : 1
      const mx = active ? p.mx * inv : 0
      const mz = active ? p.mz * inv : 0
      // Inertie : ~0,25 s pour atteindre sa vitesse, freinage un peu plus vif
      const mag = Math.hypot(mx, mz)
      const k = 1 - Math.exp(-dt * (mag > 0.1 ? 9 : 11))
      p.vx += (mx * speed - p.vx) * k
      p.vz += (mz * speed - p.vz) * k
      // Orientation : vers la direction voulue, ou vers la cible d'un bot qui vise (il se décale sans se retourner).
      // Pendant le lancer, le corps reste tourné vers la cible.
      let want: number | null = null
      if (p.lookAt && p.state !== 'throw' && active) want = Math.atan2(p.lookAt.x - p.x, -(p.lookAt.z - p.z))
      else if (mag > 0.2 && p.state !== 'throw') want = Math.atan2(mx, -mz)
      if (want !== null) {
        const d = Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face))
        p.face += d * Math.min(1, dt * 11)
      }
      if (mag > 0.2 && p.state === 'idle') p.state = 'move'
      else if (p.state === 'move' && mag <= 0.2 && Math.hypot(p.vx, p.vz) < 0.3) p.state = 'idle'
    }

    p.x += p.vx * dt
    p.z += p.vz * dt
    const r = DODGE.bodyRadius
    p.x = clamp(p.x, -DODGE.halfW + r, DODGE.halfW - r)
    p.z = clamp(p.z, -DODGE.halfD + r, DODGE.halfD - r)

    if (playing && p.chargeAt >= 0 && this.clock - p.chargeAt >= DODGE.chargeTime && this.clock - p.chargeAt - dt < DODGE.chargeTime) {
      this.emit({ type: 'charged', who: p.idx })
    }

    // Zone qui se resserre : une vie perdue toutes les `zoneTick` s passées dehors (jamais au premier contact)
    if (playing && Math.abs(p.x) > this.safeHalf) {
      p.zoneT += dt
      if (p.zoneT >= DODGE.zoneTick) {
        p.zoneT -= DODGE.zoneTick
        this.zoneHurt(p)
        if (p.lives <= 0) return
      }
    } else p.zoneT = 0

    // Arracher : Attraper maintenu, mains vides, tout près d'un porteur
    if (playing && p.catchHeld >= 0 && p.ball < 0 && p.stealCd <= 0 && this.clock - p.catchHeld >= DODGE.stealHold && (p.state === 'idle' || p.state === 'move' || p.state === 'catch' || p.state === 'recover')) {
      const carrier = this.players.find(
        (o) => o !== p && o.ball >= 0 && o.state !== 'out' && o.state !== 'down' && o.state !== 'struggle' && o.state !== 'dash' && Math.hypot(o.x - p.x, o.z - p.z) <= DODGE.stealRange + DODGE.bodyRadius,
      )
      if (carrier) this.startStruggle(p, carrier)
    }

    // Ramassage auto : mains vides, à côté d'une balle au sol
    if (playing && p.ball < 0 && (p.state === 'idle' || p.state === 'move')) {
      // La balle d'or d'abord, si elle est à portée (elle est la première de la liste)
      const near = this.balls.find((b) => b.state === 'ground' && Math.hypot(b.x - p.x, b.z - p.z) < DODGE.pickupRadius)
      if (near) {
        p.pickupT += dt
        if (p.pickupT >= DODGE.pickupTime) {
          this.hold(p, near)
          this.emit({ type: 'pickup', who: p.idx, gold: near.gold })
        }
      } else p.pickupT = 0
    }
  }

  private hold(p: DodgePlayer, b: Ball) {
    b.state = 'held'
    b.owner = p.idx
    b.thrower = -1
    b.super = false
    b.vx = b.vz = b.vy = b.coast = 0
    p.ball = b.idx
    p.pickupT = 0
  }

  private dropBall(p: DodgePlayer) {
    p.throwAt = -1
    if (p.ball < 0) return
    const b = this.balls[p.ball]
    b.state = 'ground'
    b.owner = -1
    b.vx = rand(-2, 2)
    b.vz = rand(-2, 2)
    b.vy = 1.2
    b.coast = 0
    p.ball = -1
    p.chargeAt = -1
    p.footAt = -1
  }

  /** Départ de la balle, à la fin de l'élan : depuis la main droite en haut du geste, ou depuis le pied. */
  private launch(p: DodgePlayer) {
    p.throwAt = -1
    const K = DODGE.kick
    p.throwEnd = p.stateT + (p.foot === 2 ? K.bigFollow : p.foot === 1 ? K.follow : DODGE.throwFollow)
    const b = this.balls[p.ball]
    if (!b) return
    // La cible a bougé pendant l'élan : l'aide à la visée est recalculée au départ
    const ang = p.bot ? p.throwAng : this.assist(p, p.aimRaw)
    const charge = p.throwCharge
    const isSuper = p.foot === 2 || (p.foot === 0 && charge >= 0.999)
    const k = charge < DODGE.chargeMin ? 0 : (charge - DODGE.chargeMin) / (1 - DODGE.chargeMin)
    const mul = p.foot === 2 ? K.bigMul : p.foot === 1 ? K.mul : 1 + (DODGE.superMul - 1) * k
    const speed = DODGE.throwSpeed * p.mods.ballSpeed * mul
    b.state = 'flying'
    b.owner = -1
    b.thrower = p.idx
    b.super = isSuper
    b.bounces = isSuper ? p.mods.superBounce : 0
    b.travelled = 0
    b.curve = p.mods.curve * (Math.random() < 0.5 ? -1 : 1)
    // Main droite : devant le corps, décalée sur la droite (vecteur droit de la face = (cos, sin))
    b.x = p.x + Math.sin(ang) * (DODGE.bodyRadius + 0.3) + Math.cos(ang) * 0.22
    b.z = p.z - Math.cos(ang) * (DODGE.bodyRadius + 0.3) + Math.sin(ang) * 0.22
    b.y = p.foot === 2 ? K.bigY : p.foot === 1 ? K.y : DODGE.releaseY
    // Tir à bout portant contre un abri : la balle part déjà de l'autre côté du panneau
    if (segCover(this.cover, p.x, p.z, b.x, b.z, DODGE.ballRadius)) {
      b.x = p.x
      b.z = p.z
    }
    b.vx = Math.sin(ang) * speed
    b.vz = -Math.cos(ang) * speed
    b.vy = this.loft(b, speed)
    b.coast = 0
    p.face = ang
    p.ball = -1
    p.throws += 1
    this.emit({ type: 'throw', who: p.idx, super: isSuper, foot: p.foot })
  }

  /**
   * Vitesse verticale au départ : l'arc de pesanteur arrive à hauteur de poitrine sur la première chose que la balle va
   * rencontrer (joueur, abri ou bord). Plus loin, elle retombe et rebondit.
   */
  private loft(b: Ball, speed: number) {
    const ux = b.vx / speed
    const uz = b.vz / speed
    const W = DODGE.halfW - DODGE.ballRadius
    const D = DODGE.halfD - DODGE.ballRadius
    let d = Math.min(ux ? (Math.sign(ux) * W - b.x) / ux : 99, uz ? (Math.sign(uz) * D - b.z) / uz : 99, DODGE.throwRange)
    let y = 1.1
    const wall = segCover(this.cover, b.x, b.z, b.x + ux * d, b.z + uz * d, DODGE.ballRadius)
    if (wall) {
      d *= wall.t
      y = 0.95
    }
    for (const o of this.players) {
      if (o.idx === b.thrower || o.gone || o.state === 'out') continue
      const along = (o.x - b.x) * ux + (o.z - b.z) * uz
      const side = Math.abs((o.x - b.x) * uz - (o.z - b.z) * ux)
      if (along > 0.3 && along < d && side < 0.8 + along * 0.08) {
        d = along
        y = 1.25
      }
    }
    const t = Math.max(0.05, (d - DODGE.bodyRadius) / speed)
    return clamp((y - b.y) / t + (DODGE.gravity * t) / 2, -6, 4.2)
  }

  /** Pesanteur et rebonds d'une balle libre ; `keep` : part de la vitesse rendue par le sol. Vrai si elle est posée. */
  private fall(b: Ball, dt: number, keep: number) {
    const r = DODGE.ballRadius
    if (b.y <= r && Math.abs(b.vy) < 0.05) {
      b.y = r
      b.vy = 0
      return true
    }
    b.y += b.vy * dt - (DODGE.gravity * dt * dt) / 2
    b.vy -= DODGE.gravity * dt
    if (b.y < r && b.vy < 0) {
      b.y = r
      // Sous 0,9 m/s, le rebond ne se voit plus : elle roule
      b.vy = b.vy < -0.9 ? -b.vy * keep : 0
    }
    return false
  }

  private assist(p: DodgePlayer, ang: number) {
    let best = ang
    let bestD = 0.45
    for (const o of this.players) {
      if (o === p || o.gone || o.lives <= 0) continue
      if (!clearShot(this.cover, p.x, p.z, o.x, o.z, DODGE.ballRadius)) continue
      const a = Math.atan2(o.x - p.x, -(o.z - p.z))
      const d = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang)))
      if (d < bestD) {
        bestD = d
        best = a
      }
    }
    return ang + Math.atan2(Math.sin(best - ang), Math.cos(best - ang)) * 0.6
  }

  private resolveBodies() {
    const r2 = DODGE.bodyRadius * 2
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i]
      if (a.state === 'out') continue
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j]
        if (b.state === 'out') continue
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d > 0 && d < r2) {
          const push = (r2 - d) / 2
          a.x -= (dx / d) * push
          a.z -= (dz / d) * push
          b.x += (dx / d) * push
          b.z += (dz / d) * push
        }
      }
    }
    // Abris : obstacles solides (on les contourne)
    for (const p of this.players) pushOut(this.cover, p, DODGE.bodyRadius)
  }

  private updateBalls(dt: number) {
    const W = DODGE.halfW - DODGE.ballRadius
    const D = DODGE.halfD - DODGE.ballRadius
    for (const b of this.balls) {
      if (b.state === 'gone') {
        // Chasse finale : elle s'enfonce dans le sol, puis reste cachée
        b.goneT += dt
        b.y = Math.min(b.y, DODGE.ballRadius) - (dt / DODGE.huntSink) * DODGE.ballRadius * 2.4
        continue
      }
      if (b.state === 'held') {
        const p = this.players[b.owner]
        if (!p) {
          b.state = 'ground'
          continue
        }
        const rival = p.duel >= 0 ? this.players[p.duel] : null
        if (rival) {
          // Balle disputée : entre les deux lutteurs, tirée par à-coups d'un côté puis de l'autre
          const s = this.struggles.find((x) => x.carrier === p.idx || x.thief === p.idx)
          const tug = s ? Math.sin((s.t / DODGE.struggleBeat) * Math.PI * 2) * 0.07 * Math.min(1, s.t * 4) : 0
          b.x = (p.x + rival.x) / 2 + Math.sin(p.face) * tug
          b.z = (p.z + rival.z) / 2 - Math.cos(p.face) * tug
          b.y = 1.12
          continue
        }
        b.x = p.x + Math.sin(p.face + 0.9) * 0.45
        b.z = p.z - Math.cos(p.face + 0.9) * 0.45
        b.y = 1.05
        continue
      }
      if (b.state === 'ground') {
        const f = Math.exp(-dt * DODGE.groundFriction)
        b.vx *= f
        b.vz *= f
        // En bout de course, l'élan se perd sur ~0,1 s au lieu de tomber d'un coup
        b.coast *= Math.exp(-dt * 9)
        b.x += b.vx * (1 + b.coast) * dt
        b.z += b.vz * (1 + b.coast) * dt
        this.fall(b, dt, DODGE.bounce)
        if (Math.abs(b.x) > W) {
          b.x = Math.sign(b.x) * W
          b.vx *= -0.5
        }
        if (Math.abs(b.z) > D) {
          b.z = Math.sign(b.z) * D
          b.vz *= -0.5
        }
        const n = pushOut(this.cover, b, DODGE.ballRadius)
        if (n) {
          if (n.nx) b.vx = Math.abs(b.vx) * n.nx * 0.5
          if (n.nz) b.vz = Math.abs(b.vz) * n.nz * 0.5
        }
        continue
      }
      // En vol
      if (b.curve) {
        const c = b.curve * dt
        const vx = b.vx * Math.cos(c) - b.vz * Math.sin(c)
        const vz = b.vx * Math.sin(c) + b.vz * Math.cos(c)
        b.vx = vx
        b.vz = vz
      }
      const step = Math.hypot(b.vx, b.vz) * dt
      // Abri sur la trajectoire : la balle s'arrête contre lui (segment testé : pas de traversée à grande vitesse)
      const block = segCover(this.cover, b.x, b.z, b.x + b.vx * dt, b.z + b.vz * dt, DODGE.ballRadius)
      if (block) {
        b.x += b.vx * dt * block.t + block.nx * 0.02
        b.z += b.vz * dt * block.t + block.nz * 0.02
        if (block.nx) b.vx = -b.vx
        if (block.nz) b.vz = -b.vz
        // Super-Tir de Tank : il rebondit aussi sur les abris ; sinon la balle tombe au pied du panneau
        b.vy *= 0.6
        if (b.bounces > 0) b.bounces -= 1
        else this.ground(b, 0.25)
        continue
      }
      b.x += b.vx * dt
      b.z += b.vz * dt
      b.travelled += step
      this.fall(b, dt, DODGE.bounce)
      let wall = false
      if (Math.abs(b.x) > W) {
        b.x = Math.sign(b.x) * W
        b.vx = -b.vx
        wall = true
      }
      if (Math.abs(b.z) > D) {
        b.z = Math.sign(b.z) * D
        b.vz = -b.vz
        wall = true
      }
      if (wall) {
        b.vy *= 0.6
        if (b.bounces > 0) b.bounces -= 1
        else this.ground(b, 0.25)
        continue
      }
      if (b.travelled > DODGE.throwRange) {
        this.ground(b, 0.35)
        b.coast = 1 / 0.35 - 1
        continue
      }
      // Après la fin de manche, les balles encore en l'air ne touchent plus personne
      if (this.phase === 'play') this.collideBall(b)
    }
  }

  private ground(b: Ball, keep: number) {
    b.state = 'ground'
    b.vx *= keep
    b.vz *= keep
    b.thrower = -1
    b.super = false
    b.coast = 0
  }

  private collideBall(b: Ball) {
    // Lu avant ground(), qui efface le lanceur de la balle
    const by = b.thrower
    const thrower = this.players[by]
    // Attrape d'abord (rayon plus large), puis touche
    for (const p of this.players) {
      if (p.idx === by || p.state !== 'catch' || p.ball >= 0) continue
      if (Math.hypot(b.x - p.x, b.z - p.z) > DODGE.catchRadius * p.mods.catchRadius) continue
      const vx = b.vx
      const vz = b.vz
      const ball: [number, number, number] = [b.x, b.y, b.z]
      this.hold(p, b)
      this.setState(p, 'idle')
      p.catches += 1
      // La balle pousse un peu l'attrapeur (amorti)
      const sp = Math.hypot(vx, vz) || 1
      p.vx += (vx / sp) * 1.6
      p.vz += (vz / sp) * 1.6
      this.emit({ type: 'catch', who: p.idx, thrower: by, x: p.x, z: p.z, vx, vz, ball, gold: b.gold })
      // Le tireur le paie : une vie avec l'or, sonné avec une balle normale
      if (thrower && thrower.lives > 0) {
        // Il n'est pas touché : il accuse le coup sur place
        thrower.pushX = thrower.pushZ = 0
        if (b.gold) this.damage(thrower, p.idx)
        else this.knock(thrower)
      }
      return
    }
    for (const p of this.players) {
      if (p.idx === by || p.state === 'out' || p.gone || p.invuln > 0) continue
      if (Math.hypot(b.x - p.x, b.z - p.z) > DODGE.bodyRadius + DODGE.ballRadius) continue
      this.emit({ type: 'hit', attacker: by, target: p.idx, x: b.x, z: b.z, super: b.super, gold: b.gold })
      if (thrower) thrower.hits += 1
      const len = Math.hypot(b.vx, b.vz) || 1
      p.vx = (b.vx / len) * (b.super ? 6 : 3.5)
      p.vz = (b.vz / len) * (b.super ? 6 : 3.5)
      p.pushX = b.vx / len
      p.pushZ = b.vz / len
      // La balle saute du corps, d'autant plus haut qu'elle arrive vite
      b.vy = 0.8 + len * 0.12
      b.vx = -b.vx * 0.2 + rand(-1.5, 1.5)
      b.vz = -b.vz * 0.2 + rand(-1.5, 1.5)
      this.ground(b, 1)
      if (b.gold) this.damage(p, by)
      else this.knock(p)
      return
    }
  }

  private damage(p: DodgePlayer, by: number) {
    // Lutteur touché par la balle d'un autre : la lutte casse, la balle tombe entre eux
    if (p.state === 'struggle') this.breakStruggle(p)
    p.lives = Math.max(0, p.lives - 1)
    if (p.lives <= 0) {
      this.eliminate(p, by)
      return
    }
    this.knock(p)
    p.invuln = DODGE.hurtInvuln
  }

  /** Sonné, et balle lâchée : effet d'une balle normale (et d'une vie perdue qui n'élimine pas). */
  private knock(p: DodgePlayer) {
    if (p.state === 'struggle') this.breakStruggle(p)
    this.dropBall(p)
    // Au sol (fauché) : il y reste ; lutte cassée : déjà sonné
    if (p.state !== 'down' && p.state !== 'stun') this.stun(p, DODGE.stunTime)
    else if (p.state === 'stun') p.stunFor = Math.max(p.stunFor, DODGE.stunTime)
  }

  /** Perte d'une vie dans la zone : ni stun ni balle perdue, la manette vibre. */
  private zoneHurt(p: DodgePlayer) {
    p.lives = Math.max(0, p.lives - 1)
    p.pushX = p.pushZ = 0
    this.emit({ type: 'zoneHurt', target: p.idx })
    if (p.lives <= 0) this.eliminate(p, -1)
  }

  private eliminate(p: DodgePlayer, by: number) {
    if (p.state === 'struggle') this.breakStruggle(p)
    p.lives = 0
    this.dropBall(p)
    this.setState(p, 'out')
    p.jam = 0
    p.dropCd = p.jamCd = DODGE.ghost.first
    p.ghostT = rand(DODGE.ghost.botEvery[0], DODGE.ghost.botEvery[1]) * 0.5
    const killer = this.players[by]
    if (killer && killer !== p) {
      killer.outs += 1
      killer.roundOuts += 1
    }
    this.emit({ type: 'out', target: p.idx, by })
  }

  private updateBonus(dt: number) {
    if (this.bonus) {
      this.bonus.t += dt
      const taker = this.players.find((p) => p.state !== 'out' && Math.hypot(p.x - this.bonus!.x, p.z - this.bonus!.z) < 0.8)
      if (taker) {
        taker.boots = DODGE.bootsTime
        this.bonus = null
        this.bonusT = DODGE.bonusEvery
        this.emit({ type: 'bonusPick', who: taker.idx })
      }
      return
    }
    this.bonusT -= dt
    if (this.bonusT <= 0) {
      // Couloir central, à découvert (les abris sont plus loin, dans chaque moitié)
      this.bonus = { x: rand(-3, 3), z: rand(-DODGE.halfD * 0.7, DODGE.halfD * 0.7), t: 0 }
      pushOut(this.covers, this.bonus, 0.8)
      this.emit({ type: 'bonusSpawn' })
    }
  }

  // ───────────────────────── Arène dynamique ─────────────────────────

  /** Réapparition de balle, zone qui se resserre, abris qui se rétractent (cahier ajouts § 2-3). */
  private updateArena(dt: number) {
    // Chasse finale : toutes les balles normales disparaissent, même en main ou en vol
    if (!this.hunt && this.time <= DODGE.huntAt) this.startHunt()

    // Plus aucune balle libre au sol depuis `respawnAfter` s : une balle revient au centre (ni au début, ni pendant la chasse)
    if (!this.hunt && !this.balls.some((b) => b.state === 'ground')) {
      this.dryT += dt
      if (this.dryT >= DODGE.respawnAfter && this.phaseT >= DODGE.respawnFrom && this.balls.length < DODGE.maxBalls) {
        this.balls.push(this.newBall(0, Math.random() < 0.5 ? -1.5 : 1.5))
        this.dryT = 0
        this.emit({ type: 'ballSpawn' })
      }
    } else this.dryT = 0

    // Zone : deux fronts partent des extrémités des camps et avancent jusqu'à ±zoneMin à la fin du temps
    if (this.time <= DODGE.zoneAt) {
      if (!this.zoneOn) {
        this.zoneOn = true
        this.emit({ type: 'zone' })
      }
      this.safeHalf = DODGE.zoneMin + (DODGE.halfW - DODGE.zoneMin) * (this.time / DODGE.zoneAt)
    }

    // Abris qui rentrent dans le sol (s'il reste au moins 3 joueurs) : plus aucune cachette
    if (this.time <= DODGE.coverDropAt && this.covers.length && this.coverDrop < 1 && (this.coverDrop > 0 || this.alive().length >= 3)) {
      if (this.coverDrop === 0) this.emit({ type: 'coverDrop' })
      this.coverDrop = Math.min(1, this.coverDrop + dt / DODGE.coverDropTime)
    }
  }

  private startHunt() {
    this.hunt = true
    for (const s of [...this.struggles]) {
      const pair = [this.players[s.thief], this.players[s.carrier]]
      if (this.balls[pair[1].ball]?.gold) continue
      // Lutte pour une balle qui disparaît : elle s'arrête, sans perdant
      this.struggles = this.struggles.filter((x) => x !== s)
      for (const q of pair) {
        q.duel = -1
        this.setState(q, 'idle')
      }
      this.emit({ type: 'struggleEnd', thief: s.thief, carrier: s.carrier, winner: -1 })
    }
    for (const b of this.balls) {
      if (b.gold || b.state === 'gone') continue
      const p = b.state === 'held' ? this.players[b.owner] : null
      if (p) {
        p.ball = -1
        p.chargeAt = -1
        p.footAt = -1
        // Lancer pas encore parti : le geste s'arrête là
        if (p.state === 'throw' && p.throwAt >= 0) this.setState(p, 'idle')
        p.throwAt = -1
      }
      b.state = 'gone'
      b.owner = b.thrower = -1
      b.super = false
      b.vx = b.vz = 0
    }
    this.emit({ type: 'hunt' })
  }

  // ───────────────────────── Fauchage ─────────────────────────

  /** Dash dans un adversaire (cône avant) : il est fauché (au sol, sans perdre de vie ni sa balle), le dash s'arrête net. */
  private tryTackle(p: DodgePlayer) {
    const sp = Math.hypot(p.vx, p.vz)
    if (sp < 1) return
    const dir = Math.atan2(p.vx, -p.vz)
    for (const o of this.players) {
      if (o === p || o.gone || o.lives <= 0 || o.state === 'out' || o.state === 'down' || o.state === 'struggle' || o.state === 'dash') continue
      const dx = o.x - p.x
      const dz = o.z - p.z
      const gap = Math.hypot(dx, dz)
      if (gap > DODGE.tackleRange + DODGE.bodyRadius) continue
      const a = Math.atan2(dx, -dz)
      if (Math.abs(Math.atan2(Math.sin(a - dir), Math.cos(a - dir))) > DODGE.tackleCone) continue
      this.setState(o, 'down')
      // Un lancer pas encore parti est annulé : la balle reste en main
      o.chargeAt = -1
      o.footAt = -1
      o.throwAt = -1
      o.catchHeld = -1
      o.vx = (p.vx / sp) * 3
      o.vz = (p.vz / sp) * 3
      o.pushX = p.vx / sp
      o.pushZ = p.vz / sp
      // Le faucheur finit sa course jusqu'au contact (le freinage de `recover` la résorbe), au lieu de s'arrêter à distance
      const reach = Math.max(0, gap - DODGE.bodyRadius * 1.9) * 11
      p.vx = gap > 0.01 ? (dx / gap) * reach : 0
      p.vz = gap > 0.01 ? (dz / gap) * reach : 0
      p.invuln = 0
      p.dashT = 0
      this.setState(p, 'recover')
      p.recoverFor = DODGE.tackleRecover
      p.tackleCd = DODGE.tackleCd
      this.emit({ type: 'tackle', who: p.idx, target: o.idx })
      return
    }
  }

  // ───────────────────────── Lutte ─────────────────────────

  private startStruggle(thief: DodgePlayer, carrier: DodgePlayer) {
    thief.catchHeld = -1
    thief.stealCd = DODGE.stealCd
    for (const q of [thief, carrier]) {
      this.setState(q, 'struggle')
      q.vx = q.vz = 0
      q.chargeAt = -1
      q.footAt = -1
      q.throwAt = -1
      q.mashT = 0
    }
    thief.duel = carrier.idx
    carrier.duel = thief.idx
    // Face à face
    thief.face = Math.atan2(carrier.x - thief.x, -(carrier.z - thief.z))
    carrier.face = thief.face + Math.PI
    this.struggles.push({ thief: thief.idx, carrier: carrier.idx, t: 0, eThief: 0, eCarrier: 0 })
    this.emit({ type: 'struggle', thief: thief.idx, carrier: carrier.idx })
  }

  /** Un appui pendant la lutte : effort +struggleTap (plafond 100). */
  private struggleTap(p: DodgePlayer) {
    const s = this.struggles.find((x) => x.thief === p.idx || x.carrier === p.idx)
    if (!s) return
    if (s.thief === p.idx) s.eThief = Math.min(100, s.eThief + DODGE.struggleTap)
    else s.eCarrier = Math.min(100, s.eCarrier + DODGE.struggleTap)
  }

  private updateStruggles(dt: number) {
    for (const s of [...this.struggles]) {
      s.t += dt
      // Les deux se calent à la distance de prise : les quatre mains tiennent la même balle
      const a = this.players[s.thief]
      const b = this.players[s.carrier]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const gap = Math.hypot(dx, dz) || 1
      const m = ((gap - DODGE.struggleGap) / 2 / gap) * (1 - Math.exp(-dt * 12))
      a.x += dx * m
      a.z += dz * m
      b.x -= dx * m
      b.z -= dz * m
      // Égalité : le porteur garde la balle
      if (s.t >= DODGE.struggleTime) this.endStruggle(s, s.eThief > s.eCarrier ? s.thief : s.carrier)
    }
  }

  /** Fin de lutte : `winner` = index du gagnant, -1 si interrompue (balle au sol, les deux sonnés). */
  private endStruggle(s: Struggle, winner: number) {
    this.struggles = this.struggles.filter((x) => x !== s)
    const thief = this.players[s.thief]
    const carrier = this.players[s.carrier]
    thief.duel = carrier.duel = -1
    // Le perdant part en arrière quand la balle lui échappe
    const loser = winner === thief.idx ? carrier : thief
    const other = loser === thief ? carrier : thief
    const gap = Math.hypot(loser.x - other.x, loser.z - other.z) || 1
    loser.pushX = (loser.x - other.x) / gap
    loser.pushZ = (loser.z - other.z) / gap
    if (winner < 0) {
      other.pushX = -loser.pushX
      other.pushZ = -loser.pushZ
    }
    loser.vx = loser.pushX * 2.5
    loser.vz = loser.pushZ * 2.5
    if (winner < 0) {
      this.dropBall(carrier)
      for (const q of [thief, carrier]) if (q.state === 'struggle') this.stun(q, DODGE.struggleBreakStun)
    } else if (winner === thief.idx) {
      const b = this.balls[carrier.ball]
      carrier.ball = -1
      if (b) this.hold(thief, b)
      this.setState(thief, 'idle')
      this.stun(carrier, DODGE.struggleStun)
    } else {
      this.setState(carrier, 'idle')
      this.stun(thief, DODGE.struggleStun)
    }
    this.emit({ type: 'struggleEnd', thief: thief.idx, carrier: carrier.idx, winner })
  }

  /** Un lutteur est touché, éliminé ou part : la lutte casse. */
  private breakStruggle(p: DodgePlayer) {
    const s = this.struggles.find((x) => x.thief === p.idx || x.carrier === p.idx)
    if (s) this.endStruggle(s, -1)
  }

  /** Part d'effort (0–1) d'un lutteur, ou undefined hors lutte. */
  struggleShare(p: DodgePlayer) {
    const s = this.struggles.find((x) => x.thief === p.idx || x.carrier === p.idx)
    if (!s) return undefined
    const mine = s.thief === p.idx ? s.eThief : s.eCarrier
    const tot = s.eThief + s.eCarrier
    return tot > 0 ? mine / tot : 0.5
  }

  // ───────────────────────── Manches ─────────────────────────

  private checkRoundEnd() {
    const alive = this.alive()
    if (alive.length > 1 && this.time > 0) return
    let winner: DodgePlayer | undefined
    let reason: 'last' | 'time' | 'draw' = 'last'
    if (alive.length === 1) winner = alive[0]
    else if (alive.length === 0) reason = 'draw'
    else {
      reason = 'time'
      winner = [...alive].sort((a, b) => b.lives - a.lives || b.roundOuts - a.roundOuts || a.idx - b.idx)[0]
    }
    if (winner) winner.wins += 1
    this.roundWinner = winner?.idx ?? -1
    this.players.forEach((p) => {
      p.chargeAt = -1
      p.footAt = -1
      p.catchHeld = -1
      p.mx = p.mz = 0
      // Lutte en cours : arrêtée sans vainqueur
      if (p.state === 'struggle') this.setState(p, 'idle')
      p.duel = -1
      p.lookAt = null
    })
    this.struggles = []
    // Le gagnant se relève pour célébrer
    if (winner && winner.state !== 'out') this.setState(winner, 'idle')
    const done = (winner && winner.wins >= DODGE.roundsToWin) || this.round >= DODGE.maxRounds || this.players.filter((p) => !p.gone).length < 2
    this.phaseT = 0
    if (done) {
      this.phase = 'matchEnd'
      const ranked = this.ranked()
      this.matchWinner = ranked[0]?.idx ?? -1
      this.emit({ type: 'phase', phase: 'matchEnd', round: this.round, winner: this.matchWinner })
    } else {
      this.phase = 'roundEnd'
      this.emit({ type: 'phase', phase: 'roundEnd', round: this.round, winner: this.roundWinner, reason })
    }
  }

  private nextRound() {
    this.round += 1
    this.resetRound()
  }

  private ranked() {
    return [...this.players].sort((a, b) => b.wins - a.wins || b.outs - a.outs || b.hits - a.hits || a.idx - b.idx)
  }

  // ───────────────────────── Bots ─────────────────────────

  /** Bot : le joystick rejoint la consigne en douceur (pas de demi-tour instantané). */
  private botInput(p: DodgePlayer, x: number, z: number) {
    const k = 1 - Math.exp(-this.aiDt * 7)
    this.setInput(p.idx, p.mx + (x - p.mx) * k, p.mz + (z - p.mz) * k)
  }

  private runAI(p: DodgePlayer, dt: number) {
    this.aiDt = dt
    p.lookAt = null
    if (p.gone) return
    if (p.state === 'out') return this.ghostAI(p, dt)
    const lv = DODGE_BOTS[p.bot ?? 'normal']
    // Lutte : appuis au rythme du niveau, avec un peu d'aléa
    if (p.state === 'struggle') {
      p.mashT -= dt
      if (p.mashT <= 0) {
        this.struggleTap(p)
        p.mashT = (1 / lv.mash) * rand(0.75, 1.25)
      }
      return
    }
    if (p.state === 'down') {
      this.botInput(p, 0, 0)
      return
    }
    const enemies = this.players.filter((o) => o !== p && o.state !== 'out' && !o.gone)
    if (!enemies.length) return
    const dist = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z)
    const near = enemies.reduce((a, b) => (dist(b) < dist(a) ? b : a))
    const r = DODGE.bodyRadius
    /** Porteur de la balle d'or : la cible de tous. */
    const king = enemies.find((o) => o.ball >= 0 && this.balls[o.ball].gold) ?? null
    // Un seul bot sans balle court après l'or (deux à partir de 5 joueurs), le plus proche : les autres s'arment ou se placent
    const gold = this.balls.find((b) => b.gold)!
    const ahead = enemies.filter((o) => o.ball < 0 && o.state !== 'down' && Math.hypot(o.x - gold.x, o.z - gold.z) < dist(gold)).length
    const chaser = ahead < (this.players.length >= 5 ? 2 : 1)

    // Réflexes : une balle arrive sur moi
    if (p.ball < 0 && p.state !== 'catch' && p.state !== 'recover' && p.state !== 'dash' && p.state !== 'throw') {
      for (const b of this.balls) {
        if (b.state !== 'flying' || b.thrower === p.idx) continue
        const rx = p.x - b.x
        const rz = p.z - b.z
        const sp = Math.hypot(b.vx, b.vz) || 1
        const along = (rx * b.vx + rz * b.vz) / sp
        if (along <= 0) continue
        const tti = along / sp
        const miss = Math.abs((rx * b.vz - rz * b.vx) / sp)
        if (tti > 0.45 || miss > 1.1) continue
        // Déjà à l'abri de cette balle : rien à faire
        if (!clearShot(this.cover, b.x, b.z, p.x, p.z, DODGE.ballRadius)) continue
        if (p.aimAt !== b.idx + 100) {
          p.aimAt = b.idx + 100 // une seule décision par balle
          const roll = Math.random()
          if (roll < lv.catchChance) {
            this.catch(p.idx)
            // Réflexe d'attrape : pas un maintien (vol)
            if (p.stealOn < 0) p.catchHeld = -1
          } else if (roll < lv.catchChance + lv.dodgeChance) this.dash(p.idx, -b.vz / sp, b.vx / sp)
        }
        break
      }
    }

    // Destination courante : suivie chaque image en contournant les abris
    const edge = this.safeHalf - 0.8
    const go = (x: number, z: number, k = 1) => {
      // Jamais hors de la zone sûre
      x = clamp(x, -edge, edge)
      const d = steer(this.cover, p.x, p.z, x, z, r)
      const left = Math.hypot(x - p.x, z - p.z)
      const s = left < 0.3 ? 0 : Math.min(1, left / 0.8) * k
      // Garder ses distances avec les autres (sauf la proie d'un vol) : pas de mêlée
      let mx = d.x * s
      let mz = d.z * s
      for (const o of enemies) {
        const l = dist(o)
        if (o.idx === p.stealOn || l > 2.2 || l < 0.01) continue
        const push = (1 - l / 2.2) * 0.9
        mx += ((p.x - o.x) / l) * push
        mz += ((p.z - o.z) / l) * push
      }
      const m = Math.max(1, Math.hypot(mx, mz))
      this.botInput(p, mx / m, mz / m)
    }

    p.think -= dt
    if (p.state === 'throw') return
    if (p.ball >= 0) {
      // Balle en main : viser un adversaire à découvert, sinon chercher l'angle
      const open = enemies.filter((o) => clearShot(this.cover, p.x, p.z, o.x, o.z, DODGE.ballRadius))
      // Le porteur de l'or d'abord (une balle normale le lui fait lâcher), sinon le plus proche à découvert
      const target = king && (open.includes(king) || !open.length) ? king : open.length ? open.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : near
      const d = dist(target) || 1
      const ux = (target.x - p.x) / d
      const uz = (target.z - p.z) / d
      // Face à la cible pendant qu'il se place
      p.lookAt = target
      if (!open.length) {
        // Cible cachée : décalage latéral pour sortir de l'axe de son abri, sans trop s'approcher
        const block = segCover(this.cover, p.x, p.z, target.x, target.z, DODGE.ballRadius)
        const side = block ? Math.sign(p.z - block.c.z) || (p.idx % 2 ? 1 : -1) : 1
        go(p.x - uz * side * 2 + ux * (d > 7 ? 1 : 0), p.z + ux * side * 2 + uz * (d > 7 ? 1 : 0), 0.9)
        p.chargeAt = -1
        p.footAt = -1
        return
      }
      const want = 5.5
      if (d > want + 1) go(target.x, target.z)
      else if (d < want - 1.5) go(p.x - ux * 2, p.z - uz * 2)
      else this.botInput(p, -uz * 0.6 * (p.idx % 2 ? 1 : -1), ux * 0.6 * (p.idx % 2 ? 1 : -1))
      if (p.chargeAt < 0 && p.footAt < 0 && p.think <= 0) {
        // Environ un tir sur sept au pied ; le retourné seulement de loin, sans adversaire armé à proximité
        if (Math.random() < 0.15) {
          const calm = d > 6 && !enemies.some((o) => o.ball >= 0 && dist(o) < 6)
          p.holdFor = calm && Math.random() < 0.35 ? DODGE.kick.bigHold + 0.05 : rand(0, 0.1)
          p.footAt = this.clock
        } else {
          p.holdFor = Math.random() < lv.superChance ? DODGE.chargeTime + 0.05 : rand(0, 0.15)
          p.chargeAt = this.clock
        }
      }
      const held = p.chargeAt >= 0 ? this.clock - p.chargeAt : p.footAt >= 0 ? this.clock - p.footAt : -1
      if (held >= 0 && held >= p.holdFor) {
        const err = (Math.random() - 0.5) * 2 * lv.aimErr
        // Vise là où sera la cible au départ de la balle et à son arrivée (élan, puis vol)
        const foot = p.footAt >= 0 ? (held >= DODGE.kick.bigHold ? 2 : 1) : 0
        const delay = foot === 2 ? DODGE.kick.bigAt : foot === 1 ? DODGE.kick.at : Math.max(DODGE.throwWhip, DODGE.throwWindup - held)
        const speed = DODGE.throwSpeed * p.mods.ballSpeed * (foot === 2 ? DODGE.kick.bigMul : foot === 1 ? DODGE.kick.mul : 1.2)
        const lead = (delay + d / speed) * lv.lead
        p.face = Math.atan2(target.x + target.vx * lead - p.x, -(target.z + target.vz * lead - p.z)) + err
        p.mx = 0
        p.mz = 0
        if (p.footAt >= 0) this.kickRelease(p.idx)
        else this.throwRelease(p.idx)
        p.think = rand(lv.think[0], lv.think[1]) + 0.3
      }
      return
    }

    // Vol en cours : coller au porteur, Attraper maintenu à portée
    if (p.stealOn >= 0) {
      const c = this.players[p.stealOn]
      if (!c || c.ball < 0 || c.state === 'out' || c.state === 'down' || c.state === 'struggle' || p.stealCd > 0 || dist(c) > 4) {
        p.stealOn = -1
        p.catchHeld = -1
      } else {
        go(c.x, c.z)
        if (p.catchHeld < 0 && dist(c) <= DODGE.stealRange + r + 0.3) p.catchHeld = this.clock
        return
      }
    }

    // Mains vides : décision à chaque tick de réflexion, destination suivie entre deux ticks
    if (p.think <= 0) {
      p.think = rand(lv.think[0], lv.think[1])
      // Adversaire armé tout près : l'arracher (maintenir Attraper) ou le faucher (dash dedans)
      // Le porteur de l'or est repéré de plus loin, et tenté plus souvent (surtout pendant la chasse)
      const prey = enemies.filter((o) => o.ball >= 0 && o.state !== 'down' && o.state !== 'struggle' && dist(o) < (o === king ? (this.hunt ? 4 : 3.6) : 3))
      if (king && !chaser && prey.includes(king)) prey.splice(prey.indexOf(king), 1)
      const mark = king && prey.includes(king) ? king : prey.length ? prey.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : null
      if (mark && p.stealCd <= 0 && Math.random() < lv.steal * (mark === king ? (this.hunt ? 1.4 : 1) : 0.6)) {
        p.stealOn = mark.idx
        return
      }
      if (mark && p.tackleCd <= 0 && p.dashCd <= 0 && dist(mark) < 2.4 && Math.random() < lv.tackle) {
        const d = dist(mark) || 1
        this.dash(p.idx, (mark.x - p.x) / d, (mark.z - p.z) / d)
        return
      }
      const free = this.balls.filter((b) => b.state === 'ground' && Math.abs(b.x) <= edge + 0.6 && (chaser || !b.gold))
      // La balle d'or compte comme deux fois plus proche ; une balle qu'un autre va atteindre avant, comme deux fois plus loin
      const want = (b: Ball) => dist(b) * (b.gold ? 0.5 : enemies.some((o) => o.ball < 0 && Math.hypot(o.x - b.x, o.z - b.z) < dist(b)) ? 2 : 1)
      const ball = free.length ? free.reduce((a, c) => (want(c) < want(a) ? c : a)) : null
      // Menace : le porteur de l'or, sinon l'adversaire armé le plus proche
      const armed = enemies.filter((o) => o.ball >= 0)
      const threat = king && dist(king) < 12 ? king : armed.length ? armed.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : null
      const exposed = threat && dist(threat) < 10 && clearShot(this.cover, threat.x, threat.z, p.x, p.z, DODGE.ballRadius)
      // À couvert si une balle le menace et qu'aucune balle libre n'est plus proche que l'adversaire armé
      const hide = threat && (!ball || (exposed && dist(ball) > dist(threat) * 0.6)) && Math.random() < lv.cover
      if (hide && threat) {
        const spots = this.cover.map((c) => hideSpot(c, threat.x, threat.z, r)).filter((s) => Math.abs(s.x) <= edge)
        p.goal = spots.length ? spots.reduce((a, b) => (dist(b) < dist(a) ? b : a)) : ball ? { x: ball.x, z: ball.z } : { x: p.x - (threat.x - p.x) * 0.3, z: p.z - (threat.z - p.z) * 0.3 }
      } else if (ball) p.goal = { x: ball.x, z: ball.z }
      else {
        // Ni balle ni menace : tourner autour de l'adversaire le plus proche, à distance
        const d = dist(near) || 1
        const side = p.idx % 2 ? 1 : -1
        const back = d < 4 ? 1.4 : 0.6
        p.goal = { x: p.x + (-(near.z - p.z) / d) * side * 2 - ((near.x - p.x) / d) * back, z: p.z + ((near.x - p.x) / d) * side * 2 - ((near.z - p.z) / d) * back }
      }
    }
    if (p.goal) go(p.goal.x, p.goal.z)
  }

  /** Bot éliminé : de temps en temps, il lâche une balle ou brouille quelqu'un (le porteur de l'or de préférence). */
  private ghostAI(p: DodgePlayer, dt: number) {
    p.ghostT -= dt
    if (p.ghostT > 0) return
    p.ghostT = rand(DODGE.ghost.botEvery[0], DODGE.ghost.botEvery[1])
    if (Math.random() < 0.5 && this.ghost(p.idx, 'drop')) return
    const alive = this.alive()
    const king = alive.find((o) => o.ball >= 0 && this.balls[o.ball].gold)
    const o = king && Math.random() < 0.6 ? king : alive[Math.floor(Math.random() * alive.length)]
    if (o) this.ghost(p.idx, 'jam', o.idx)
  }

  // ───────────────────────── Sorties ─────────────────────────

  snapshot(): DodgeSnapshot {
    return {
      phase: this.phase,
      round: this.round,
      time: this.time,
      layout: this.layout.name,
      arena: this.arenaId,
      gold: this.players[this.balls.find((b) => b.gold)?.owner ?? -1]?.slot ?? -1,
      hunt: this.hunt,
      players: this.players.map((p) => ({
        slot: p.slot,
        name: p.name,
        color: p.color,
        launcher: p.launcher,
        lives: p.lives,
        maxLives: p.mods.lives,
        state: p.state,
        holding: p.ball >= 0,
        charge: this.chargeOf(p),
        dashCd: p.mods.dashCooldown ? p.dashCd / p.mods.dashCooldown : 0,
        boots: p.boots,
        wins: p.wins,
        bot: p.bot,
        offline: p.offline || undefined,
        struggle: this.struggleShare(p),
        jam: p.jam > 0 || undefined,
        ghost: p.state === 'out' && !p.gone ? { drop: p.dropCd / DODGE.ghost.cooldown, jam: p.jamCd / DODGE.ghost.cooldown } : undefined,
      })),
    }
  }

  result(): DodgeResult {
    const ranked = this.ranked()
    const ranking = ranked.map((p, i) => ({
      slot: p.slot,
      name: p.name,
      color: p.color,
      launcher: p.launcher,
      bot: p.bot,
      rank: i + 1,
      wins: p.wins,
      outs: p.outs,
      hits: p.hits,
      catches: p.catches,
      throws: p.throws,
    }))
    const titles: { label: string; slot: number }[] = []
    const best = (key: 'outs' | 'catches' | 'hits') => [...this.players].sort((a, b) => b[key] - a[key])[0]
    const sniper = best('outs')
    if (sniper?.outs) titles.push({ label: 'Sniper', slot: sniper.slot })
    const velcro = best('catches')
    if (velcro?.catches) titles.push({ label: 'Mains de velcro', slot: velcro.slot })
    const acc = [...this.players].filter((p) => p.throws >= 3).sort((a, b) => b.hits / b.throws - a.hits / a.throws)[0]
    if (acc) titles.push({ label: 'Œil de lynx', slot: acc.slot })
    const ghost = [...this.players].sort((a, b) => b.ghosts - a.ghosts)[0]
    if (ghost?.ghosts) titles.push({ label: 'Fantôme', slot: ghost.slot })
    return { winner: ranked[0]?.slot ?? -1, ranking, titles }
  }
}
