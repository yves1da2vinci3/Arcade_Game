/**
 * Simulation de Boxe Royale (autorité côté TV).
 * Tourne hors de React : le rendu 3D lit l'état à chaque frame, le HUD le lit ~10 fois par seconde.
 * Seuls les bots (ajoutés par l'hôte) sont pilotés par l'IA ; un joueur qui ne touche à rien reste immobile.
 */
import { BONUS_INFO, BOT_LEVELS, PLAYER_PRESETS, RULES, STRIKES, type ActionId, type BonusType, type BotLevel, type StrikeId } from './config'
import { CHARACTERS, defaultCharacters, type CharacterId, type CharacterMods } from './characters'
import type { MatchResult } from '../net/protocol'

export type FighterState = 'idle' | 'jab' | 'charge' | 'uppercut' | 'strike' | 'dash' | 'stun' | 'hit' | 'ko'
/** entrance : présentation des boxeurs, une seule fois en début de match. */
export type Phase = 'entrance' | 'intro' | 'fight' | 'roundEnd' | 'matchEnd'
export type Side = 'L' | 'R'

/** Combattant à créer : place de la salle (couleur), pseudo, boxeur, et niveau s'il s'agit d'un bot. */
export interface FighterSpec {
  slot: number
  name: string
  color: string
  char: CharacterId
  bot?: BotLevel
}

export interface Fighter {
  idx: number
  /** Place de la salle (0 à 5) : c'est elle qui circule sur le réseau. */
  slot: number
  bot: BotLevel | null
  /** Manette déconnectée (moins de 30 s) : le boxeur reste sur place. */
  offline: boolean
  /** Joueur parti (plus de 30 s) : retiré du ring jusqu'à la fin du match. */
  gone: boolean
  name: string
  color: string
  char: CharacterId
  mods: CharacterMods
  /** Fenêtre de contre-attaque après un blocage réussi (Kobra). */
  counterT: number
  x: number
  z: number
  /** Vitesse de recul (knockback). */
  vx: number
  vz: number
  dashX: number
  dashZ: number
  facing: number
  /** 0..1, intensité du déplacement (pour l'animation de marche). */
  moving: number
  hp: number
  stamina: number
  state: FighterState
  stateT: number
  side: Side
  hitDone: boolean
  pendingCharge: Side | null
  guard: boolean
  invuln: number
  jabCd: number
  /** Recharge partagée des coups spéciaux (front kick, high kick, coude, superman). */
  strikeCd: number
  strike: StrikeId | null
  dashCd: number
  power: number
  speed: number
  flash: number
  wins: number
  input: { mx: number; mz: number; guard: boolean }
  ai: { think: number; mx: number; mz: number; guardT: number; wantCharge: number; strafe: number }
  stats: { dealt: number; taken: number; kos: number; blocked: number }
}

export interface Bonus {
  type: BonusType
  x: number
  z: number
  t: number
}

export type SimEvent =
  | { type: 'hit'; x: number; z: number; attacker: number; target: number; strong: boolean; blocked: boolean; dmg: number; char: CharacterId; word?: string; move?: StrikeId }
  | { type: 'swing'; who: number; strong: boolean }
  | { type: 'dash'; who: number }
  | { type: 'ko'; target: number; by: number }
  | { type: 'entrance'; who: number }
  | { type: 'stun'; who: number }
  | { type: 'bonusSpawn'; bonus: BonusType }
  | { type: 'bonusPick'; bonus: BonusType; who: number }
  | { type: 'phase'; phase: Phase; round: number; winner: number; reason?: 'ko' | 'time' | 'draw' }
  /** Fin de la célébration de victoire : la console passe au podium. */
  | { type: 'over' }

/** Titres du podium : le meilleur score de chaque statistique. */
const TITLES: [string, (s: Fighter['stats']) => number][] = [
  ['Cogneur fou', (s) => s.dealt],
  ['Mur de briques', (s) => s.blocked],
  ['Intouchable', (s) => -s.taken],
  ['Faucheur', (s) => s.kos],
]

const INTRO_TIME = 2.6
/** Fin de manche et fin de match : le vainqueur a le temps de danser (danses de 4 à 6 s). */
export const ROUND_END_TIME = 6
export const MATCH_END_TIME = 11
/** Durée de l'entrée d'un boxeur à 2 combattants (cinématique façon arcade : marche, réplique, signature). */
export const ENTRANCE_TIME = 6
/** Durée de l'entrée d'un boxeur selon le nombre de combattants : plus court quand ils sont nombreux. */
export const entranceTimeFor = (n: number) => (n <= 2 ? ENTRANCE_TIME : n <= 4 ? 4.8 : 4)
/** Écran « VS » (ou « Mêlée générale ») après la dernière entrée. */
export const VERSUS_TIME = 1.6

const rand = (a: number, b: number) => a + Math.random() * (b - a)

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export class BoxingSim {
  fighters: Fighter[]
  phase: Phase = 'intro'
  phaseT = INTRO_TIME
  round = 1
  time = RULES.roundTime
  clock = 0
  bonus: Bonus | null = null
  bonusTimer = RULES.bonusEvery
  /** Ralenti lors d'un K.O. (lu par le pilote de simulation). */
  timeScale = 1
  slowMoT = 0
  roundWinner = -1
  matchWinner = -1
  /** Arrêt sur image à l'impact d'un coup spécial (secondes réelles restantes). */
  hitStopT = 0
  /**
   * Entrée en cours : index du boxeur présenté et temps écoulé dans sa présentation.
   * `entranceWho === fighters.length` : écran « VS » final (VERSUS_TIME).
   */
  entranceWho = 0
  entranceT = 0
  /** Durée de la présentation de chaque boxeur (dépend du nombre de combattants). */
  entranceTime = ENTRANCE_TIME
  /** Code de la salle, affiché sur l'écran géant de la salle. */
  roomCode = ''
  private overSent = false
  private listeners = new Set<(e: SimEvent) => void>()

  /** `roster` : les combattants, ou un nombre de joueurs sans bot (scripts de test). */
  constructor(roster: FighterSpec[] | number, opts: { entrance?: boolean; roomCode?: string } = {}) {
    const specs: FighterSpec[] =
      typeof roster === 'number'
        ? PLAYER_PRESETS.slice(0, roster).map((p, i) => ({ slot: i, name: p.name, color: p.color, char: defaultCharacters(roster)[i] }))
        : roster
    this.roomCode = opts.roomCode ?? ''
    this.fighters = specs.map((p, idx) => ({
      idx,
      slot: p.slot,
      bot: p.bot ?? null,
      offline: false,
      gone: false,
      name: p.name,
      color: p.color,
      char: p.char,
      mods: CHARACTERS[p.char].mods,
      counterT: 0,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      dashX: 0,
      dashZ: 0,
      facing: 0,
      moving: 0,
      hp: RULES.hp,
      stamina: RULES.stamina,
      state: 'idle',
      stateT: 0,
      side: 'L',
      hitDone: false,
      pendingCharge: null,
      guard: false,
      invuln: 0,
      jabCd: 0,
      strikeCd: 0,
      strike: null,
      dashCd: 0,
      power: 0,
      speed: 0,
      flash: 0,
      wins: 0,
      input: { mx: 0, mz: 0, guard: false },
      ai: { think: 0, mx: 0, mz: 0, guardT: 0, wantCharge: 0, strafe: 1 },
      stats: { dealt: 0, taken: 0, kos: 0, blocked: 0 },
    }))
    this.resetRound()
    this.entranceTime = entranceTimeFor(this.fighters.length)
    if (opts.entrance) {
      this.phase = 'entrance'
      this.entranceWho = 0
      this.entranceT = 0
    }
  }

  on(fn: (e: SimEvent) => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit(e: SimEvent) {
    this.listeners.forEach((fn) => fn(e))
  }

  /** Index du combattant tenu par une place de la salle (-1 si elle ne joue pas). */
  indexOf(slot: number) {
    return this.fighters.findIndex((f) => f.slot === slot)
  }

  /** Manette perdue ou retrouvée : sans manette, le boxeur lâche tout et reste sur place. */
  setOffline(i: number, offline: boolean) {
    const f = this.fighters[i]
    if (!f || f.bot) return
    f.offline = offline
    if (offline) {
      f.input = { mx: 0, mz: 0, guard: false }
      f.pendingCharge = null
      if (f.state === 'charge') this.setState(f, 'idle')
    }
  }

  /** Joueur parti depuis plus de 30 s : il quitte le ring. S'il ne reste plus de quoi départager, le match se termine. */
  drop(i: number) {
    const f = this.fighters[i]
    if (!f || f.gone) return
    f.gone = true
    f.offline = true
    f.hp = 0
    f.input = { mx: 0, mz: 0, guard: false }
    this.setState(f, 'ko')
    if (this.phase === 'entrance' || this.phase === 'intro' || this.phase === 'fight') this.checkRoundEnd(true)
  }

  private present() {
    return this.fighters.filter((f) => !f.gone)
  }

  resetRound() {
    const n = this.fighters.length
    this.fighters.forEach((f, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4
      f.x = Math.cos(a) * 2.3
      f.z = Math.sin(a) * 2.3
      f.facing = Math.atan2(-f.x, -f.z)
      f.vx = f.vz = 0
      if (f.gone) {
        // Hors du ring : il ne gêne plus personne
        f.x = f.z = 40
        return
      }
      f.hp = RULES.hp
      f.stamina = RULES.stamina
      f.state = 'idle'
      f.stateT = 0
      f.guard = false
      f.invuln = f.jabCd = f.strikeCd = f.dashCd = f.power = f.speed = f.flash = 0
      f.strike = null
      f.pendingCharge = null
    })
    this.time = RULES.roundTime
    this.bonus = null
    this.bonusTimer = RULES.bonusEvery
    this.phase = 'intro'
    this.phaseT = INTRO_TIME
    this.roundWinner = -1
    this.emit({ type: 'phase', phase: 'intro', round: this.round, winner: -1 })
  }

  // ───────────────────────── Entrées (manettes) ─────────────────────────

  setInput(i: number, mx: number, mz: number, guard: boolean) {
    const f = this.fighters[i]
    if (!f) return
    const len = Math.hypot(mx, mz)
    if (len > 1) {
      mx /= len
      mz /= len
    }
    if (f.gone) return
    f.input = { mx, mz, guard }
  }

  action(i: number, a: ActionId, side: Side) {
    const f = this.fighters[i]
    if (!f || f.gone) return
    if (a === 'jab') this.tryJab(f, side)
    else if (a === 'charge') {
      if (f.state === 'idle') this.startCharge(f, side)
      else if (f.state === 'jab') f.pendingCharge = side
    } else if (a === 'cancel') {
      f.pendingCharge = null
      if (f.state === 'charge') this.setState(f, 'idle')
    } else if (a === 'uppercut') this.tryUppercut(f, side)
    else this.tryStrike(f, a, side)
  }

  dash(i: number, mx: number, mz: number) {
    const f = this.fighters[i]
    if (!f || f.gone) return
    this.tryDash(f, mx, mz)
  }

  /** Bouton « Simuler état » de la manette (débogage UI). */
  force(i: number, s: 'normal' | 'stun' | 'danger' | 'ko') {
    const f = this.fighters[i]
    if (!f || f.gone) return
    if (s === 'normal') {
      f.hp = RULES.hp
      f.stamina = RULES.stamina
      this.setState(f, 'idle')
    } else if (s === 'stun') {
      f.stamina = 0
      this.setState(f, 'stun')
      this.emit({ type: 'stun', who: i })
    } else if (s === 'danger') {
      f.hp = 15
      if (f.state === 'ko' || f.state === 'stun') this.setState(f, 'idle')
    } else {
      f.hp = 0
      this.setState(f, 'ko')
      this.emit({ type: 'ko', target: i, by: -1 })
    }
  }

  // ───────────────────────── Actions ─────────────────────────

  private canAct(f: Fighter) {
    return this.phase === 'fight' && (f.state === 'idle' || f.state === 'hit')
  }

  private setState(f: Fighter, s: FighterState) {
    f.state = s
    f.stateT = 0
    f.hitDone = false
    if (s !== 'idle') f.guard = false
  }

  private faceNearest(f: Fighter, maxDist: number) {
    const t = this.nearestEnemy(f)
    if (t && t.d < maxDist) f.facing = Math.atan2(t.f.x - f.x, t.f.z - f.z)
  }

  private tryJab(f: Fighter, side: Side) {
    if (!this.canAct(f) || f.jabCd > 0 || f.stamina < RULES.jab.stamina) return
    this.setState(f, 'jab')
    f.side = side
    f.jabCd = RULES.jab.cooldown
    f.stamina -= RULES.jab.stamina
    this.emit({ type: 'swing', who: f.idx, strong: false })
    this.faceNearest(f, 2.6)
  }

  private startCharge(f: Fighter, side: Side) {
    if (!this.canAct(f)) return
    this.setState(f, 'charge')
    f.side = side
  }

  private tryStrike(f: Fighter, id: StrikeId, side: Side) {
    const spec = STRIKES[id]
    if (!this.canAct(f) || f.strikeCd > 0 || f.stamina < spec.stamina) return
    this.setState(f, 'strike')
    f.strike = id
    f.side = side
    f.strikeCd = spec.cooldown
    f.stamina -= spec.stamina
    this.emit({ type: 'swing', who: f.idx, strong: spec.heavy })
    this.faceNearest(f, spec.range + 1)
  }

  private tryUppercut(f: Fighter, side: Side) {
    f.pendingCharge = null
    const fromCharge = f.state === 'charge'
    if (!fromCharge && !this.canAct(f)) return
    this.setState(f, 'uppercut')
    f.side = side
    f.stamina -= RULES.uppercut.stamina
    this.emit({ type: 'swing', who: f.idx, strong: true })
    this.faceNearest(f, 3)
  }

  private tryDash(f: Fighter, mx: number, mz: number) {
    if (this.phase !== 'fight' || f.dashCd > 0) return
    if (!(f.state === 'idle' || f.state === 'charge' || f.state === 'hit')) return
    let len = Math.hypot(mx, mz)
    if (len < 0.1) {
      mx = Math.sin(f.facing + Math.PI / 2)
      mz = Math.cos(f.facing + Math.PI / 2)
      len = 1
    }
    this.setState(f, 'dash')
    f.dashX = mx / len
    f.dashZ = mz / len
    f.invuln = RULES.dash.invuln
    f.dashCd = f.mods.dashCooldown
    this.emit({ type: 'dash', who: f.idx })
  }

  // ───────────────────────── Boucle ─────────────────────────

  step(rawDt: number) {
    let dt = Math.min(rawDt, 1 / 20) * this.timeScale
    if (this.hitStopT > 0) {
      this.hitStopT -= rawDt
      dt *= 0.06
    }
    this.clock += rawDt
    if (this.slowMoT > 0) {
      this.slowMoT -= rawDt
      this.timeScale = this.slowMoT > 0 ? 0.3 : 1
    }

    if (this.phase === 'entrance') {
      this.entranceT += dt
      const n = this.fighters.length
      if (this.entranceT >= (this.entranceWho >= n ? VERSUS_TIME : this.entranceTime)) {
        this.entranceT = 0
        this.entranceWho += 1
        // Un joueur parti pendant les entrées n'est pas présenté
        while (this.entranceWho < n && this.fighters[this.entranceWho].gone) this.entranceWho += 1
        if (this.entranceWho > n) this.startIntro()
        else this.emit({ type: 'entrance', who: this.entranceWho })
      }
    } else if (this.phase === 'intro') {
      this.phaseT -= dt
      if (this.phaseT <= 0) {
        this.phase = 'fight'
        this.emit({ type: 'phase', phase: 'fight', round: this.round, winner: -1 })
      }
    } else if (this.phase === 'fight') {
      this.time = Math.max(0, this.time - dt)
      this.updateBonus(dt)
    } else {
      this.phaseT -= dt
      if (this.phaseT <= 0) this.nextPhase()
    }
    // Entrée ou intro alors que des joueurs sont partis : on ne peut plus départager
    if ((this.phase === 'entrance' || this.phase === 'intro') && this.present().length < 2) this.checkRoundEnd(true)

    for (const f of this.fighters) this.updateFighter(f, dt)
    this.resolveCollisions()

    if (this.phase === 'fight') this.checkRoundEnd()
  }

  /** « Passer » (hôte) : fin immédiate des entrées, place à l'intro de la manche. */
  skipEntrance() {
    if (this.phase === 'entrance') this.startIntro()
  }

  private startIntro() {
    this.phase = 'intro'
    this.phaseT = INTRO_TIME
    this.entranceWho = this.fighters.length + 1
    this.emit({ type: 'phase', phase: 'intro', round: this.round, winner: -1 })
  }

  private nextPhase() {
    if (this.phase === 'roundEnd') {
      if (this.matchWinner >= 0) {
        this.phase = 'matchEnd'
        this.phaseT = MATCH_END_TIME
        this.emit({ type: 'phase', phase: 'matchEnd', round: this.round, winner: this.matchWinner })
      } else {
        this.round += 1
        this.resetRound()
      }
    } else if (this.phase === 'matchEnd' && !this.overSent) {
      // Le combat ne repart pas tout seul : la console passe au podium
      this.overSent = true
      this.emit({ type: 'over' })
    }
  }

  /**
   * Fin de manche : tous les adversaires K.O., ou 00:00 pour le plus de PV.
   * Égalité de PV à 00:00 : manche nulle, personne ne marque (3 manches au plus).
   * `abort` : des joueurs sont partis et il reste moins de 2 combattants.
   */
  private checkRoundEnd(abort = false) {
    const alive = this.fighters.filter((f) => f.state !== 'ko')
    const byKo = alive.length <= 1
    if (!abort && !byKo && this.time > 0) return
    let winner: Fighter | undefined
    if (byKo) winner = alive[0]
    else {
      const sorted = [...alive].sort((a, b) => b.hp - a.hp)
      winner = sorted.length > 1 && Math.round(sorted[0].hp) === Math.round(sorted[1].hp) ? undefined : sorted[0]
    }
    this.roundWinner = winner ? winner.idx : -1
    if (winner) {
      winner.wins += 1
      if (winner.wins >= RULES.roundsToWin) this.matchWinner = winner.idx
    }
    const present = this.present()
    if (this.matchWinner < 0 && (this.round >= RULES.maxRounds || present.length < 2)) {
      const pool = present.length ? present : this.fighters
      const best = [...pool].sort((a, b) => b.wins - a.wins || b.stats.dealt - a.stats.dealt)[0]
      this.matchWinner = best.idx
    }
    this.phase = 'roundEnd'
    this.phaseT = ROUND_END_TIME
    this.bonus = null
    const reason = winner ? (byKo ? 'ko' : 'time') : 'draw'
    this.emit({ type: 'phase', phase: 'roundEnd', round: this.round, winner: this.roundWinner, reason })
  }

  private updateBonus(dt: number) {
    if (this.bonus) {
      this.bonus.t += dt
      for (const f of this.fighters) {
        if (f.state === 'ko') continue
        if (Math.hypot(f.x - this.bonus.x, f.z - this.bonus.z) < 0.75) {
          const type = this.bonus.type
          if (type === 'gold') f.power = RULES.bonusDuration
          if (type === 'boots') f.speed = RULES.bonusDuration
          if (type === 'drink') f.hp = Math.min(RULES.hp, f.hp + 30)
          this.bonus = null
          this.bonusTimer = RULES.bonusEvery
          this.emit({ type: 'bonusPick', bonus: type, who: f.idx })
          break
        }
      }
      return
    }
    this.bonusTimer -= dt
    if (this.bonusTimer <= 0) {
      const types = Object.keys(BONUS_INFO) as BonusType[]
      const type = types[Math.floor(Math.random() * types.length)]
      this.bonus = { type, x: 0, z: 0, t: 0 }
      this.emit({ type: 'bonusSpawn', bonus: type })
    }
  }

  private nearestEnemy(f: Fighter) {
    let best: { f: Fighter; d: number } | null = null
    for (const o of this.fighters) {
      if (o === f || o.state === 'ko') continue
      const d = Math.hypot(o.x - f.x, o.z - f.z)
      if (!best || d < best.d) best = { f: o, d }
    }
    return best
  }

  private updateFighter(f: Fighter, dt: number) {
    f.flash = Math.max(0, f.flash - dt)
    f.vx *= Math.exp(-6 * dt)
    f.vz *= Math.exp(-6 * dt)
    f.x += f.vx * dt
    f.z += f.vz * dt
    this.clampToRing(f)
    if (f.state === 'ko') {
      f.moving = 0
      return
    }

    f.jabCd = Math.max(0, f.jabCd - dt)
    f.strikeCd = Math.max(0, f.strikeCd - dt)
    f.dashCd = Math.max(0, f.dashCd - dt)
    f.invuln = Math.max(0, f.invuln - dt)
    f.counterT = Math.max(0, f.counterT - dt)
    f.power = Math.max(0, f.power - dt)
    f.speed = Math.max(0, f.speed - dt)
    f.stateT += dt

    const human = !f.bot
    if (!human && this.phase === 'fight') this.runAI(f, dt)
    const inp = human ? f.input : { mx: f.ai.mx, mz: f.ai.mz, guard: f.ai.guardT > 0 }
    const active = this.phase === 'fight'

    switch (f.state) {
      case 'jab':
        if (!f.hitDone && f.stateT >= RULES.jab.hitAt) this.resolveHit(f, RULES.jab, false)
        if (f.stateT >= RULES.jab.duration) {
          this.setState(f, 'idle')
          if (f.pendingCharge) {
            this.startCharge(f, f.pendingCharge)
            f.pendingCharge = null
          }
        }
        break
      case 'uppercut':
        if (!f.hitDone && f.stateT >= RULES.uppercut.hitAt) this.resolveHit(f, RULES.uppercut, true)
        if (f.stateT >= RULES.uppercut.duration) this.setState(f, 'idle')
        break
      case 'strike': {
        const spec = STRIKES[f.strike ?? 'frontKick']
        if (spec.lunge && f.stateT < spec.hitAt) {
          const step = (spec.lunge / spec.hitAt) * dt
          f.x += Math.sin(f.facing) * step
          f.z += Math.cos(f.facing) * step
        }
        if (!f.hitDone && f.stateT >= spec.hitAt) this.resolveHit(f, spec, spec.heavy, spec.word, f.strike ?? undefined)
        if (f.stateT >= spec.duration) this.setState(f, 'idle')
        break
      }
      case 'charge':
        if (!human && f.stateT >= RULES.uppercut.chargeTime + 0.05) this.tryUppercut(f, f.side)
        break
      case 'dash':
        f.x += f.dashX * RULES.dash.speed * dt
        f.z += f.dashZ * RULES.dash.speed * dt
        if (f.stateT >= RULES.dash.duration) this.setState(f, 'idle')
        break
      case 'stun':
        if (f.stateT >= RULES.stunTime) {
          this.setState(f, 'idle')
          f.stamina = Math.max(f.stamina, RULES.stunRecoverStamina)
        }
        break
      case 'hit':
        if (f.stateT >= 0.28) this.setState(f, 'idle')
        break
    }

    // Garde
    f.guard = active && inp.guard && (f.state === 'idle' || f.state === 'hit') && f.stamina > 0
    if (f.guard) f.stamina -= RULES.guard.drainPerSec * dt
    else if (f.state === 'idle') f.stamina = Math.min(RULES.stamina, f.stamina + RULES.staminaRegen * f.mods.staminaRegen * dt)

    if (f.stamina <= 0 && f.state !== 'stun') {
      f.stamina = 0
      this.setState(f, 'stun')
      this.emit({ type: 'stun', who: f.idx })
    }

    // Déplacement
    const canMove = active && (f.state === 'idle' || f.state === 'charge' || f.state === 'hit')
    let speed = RULES.moveSpeed * f.mods.speed * (f.speed > 0 ? 1.4 : 1)
    if (f.guard) speed *= RULES.guard.moveFactor
    if (f.state === 'charge') speed *= 0.35
    if (f.state === 'hit') speed *= 0.5
    const mlen = Math.min(1, Math.hypot(inp.mx, inp.mz))
    if (canMove && mlen > 0.08) {
      f.x += inp.mx * speed * dt
      f.z += inp.mz * speed * dt
      f.moving = mlen
    } else {
      f.moving = f.state === 'dash' ? 1 : 0
    }

    // Orientation : verrouillage doux sur l'adversaire le plus proche, sinon direction de marche
    if (f.state === 'idle' || f.state === 'charge' || f.state === 'hit') {
      const near = this.nearestEnemy(f)
      let target: number | null = null
      if (near && near.d < 2.5) target = Math.atan2(near.f.x - f.x, near.f.z - f.z)
      else if (mlen > 0.15) target = Math.atan2(inp.mx, inp.mz)
      if (target !== null) f.facing = angleLerp(f.facing, target, 1 - Math.exp(-12 * dt))
    }
    this.clampToRing(f)
  }

  private clampToRing(f: Fighter) {
    const h = RULES.ringHalf
    if (Math.abs(f.x) > h) {
      f.x = Math.sign(f.x) * h
      f.vx *= -0.4
    }
    if (Math.abs(f.z) > h) {
      f.z = Math.sign(f.z) * h
      f.vz *= -0.4
    }
  }

  private resolveCollisions() {
    const r2 = RULES.bodyRadius * 2
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i]
      if (a.state === 'ko') continue
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j]
        if (b.state === 'ko') continue
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz) || 0.0001
        if (d < r2) {
          const push = (r2 - d) / 2
          a.x -= (dx / d) * push
          a.z -= (dz / d) * push
          b.x += (dx / d) * push
          b.z += (dz / d) * push
        }
      }
    }
  }

  private resolveHit(att: Fighter, spec: { dmg: number; range: number; knockback: number }, strong: boolean, word?: string, move?: StrikeId) {
    att.hitDone = true
    const fx = Math.sin(att.facing)
    const fz = Math.cos(att.facing)
    let target: Fighter | null = null
    let bestD = Infinity
    for (const t of this.fighters) {
      if (t === att || t.state === 'ko' || t.invuln > 0) continue
      const dx = t.x - att.x
      const dz = t.z - att.z
      const d = Math.hypot(dx, dz)
      if (d > spec.range || d < 0.001) continue
      if ((dx * fx + dz * fz) / d < 0.45) continue
      if (d < bestD) {
        bestD = d
        target = t
      }
    }
    if (!target) return

    const t = target
    let dmg = spec.dmg * att.mods.dmg * (att.power > 0 ? 2 : 1)
    if (att.counterT > 0) {
      dmg *= 1 + att.mods.counterBonus
      att.counterT = 0
    }
    const blocked = t.guard
    const nx = (t.x - att.x) / bestD
    const nz = (t.z - att.z) / bestD
    if (blocked) {
      dmg *= 1 - t.mods.guardReduction
      t.stamina -= strong ? 14 : 5
      t.stats.blocked += 1
      if (t.mods.counterBonus > 0) t.counterT = 0.4
    } else {
      t.vx += nx * spec.knockback * att.mods.knockback
      t.vz += nz * spec.knockback * att.mods.knockback
      if (t.state !== 'stun') this.setState(t, 'hit')
    }
    dmg = Math.round(dmg)
    t.hp = Math.max(0, t.hp - dmg)
    t.flash = 0.16
    att.stats.dealt += dmg
    t.stats.taken += dmg
    this.emit({
      type: 'hit',
      x: att.x + nx * bestD * 0.55,
      z: att.z + nz * bestD * 0.55,
      attacker: att.idx,
      target: t.idx,
      strong,
      blocked,
      dmg,
      char: att.char,
      word,
      move,
    })
    // Coups spéciaux et uppercut portés : court arrêt sur image, pour que l'impact se sente
    if (!blocked && (move || strong)) this.hitStopT = Math.max(this.hitStopT, strong ? 0.12 : 0.075)
    if (t.hp <= 0) {
      this.setState(t, 'ko')
      t.vx += nx * 4
      t.vz += nz * 4
      att.stats.kos += 1
      this.slowMoT = 0.9
      this.emit({ type: 'ko', target: t.idx, by: att.idx })
    }
  }

  // ───────────────────────── IA de démonstration ─────────────────────────

  private runAI(f: Fighter, dt: number) {
    const ai = f.ai
    const lvl = BOT_LEVELS[f.bot ?? 'normal']
    ai.guardT = Math.max(0, ai.guardT - dt)
    ai.think -= dt
    if (ai.think > 0) return
    ai.think = rand(lvl.think[0], lvl.think[1])

    const near = this.nearestEnemy(f)
    if (!near) {
      ai.mx = ai.mz = 0
      return
    }
    const e = near.f
    const d = near.d
    const dx = (e.x - f.x) / (d || 1)
    const dz = (e.z - f.z) / (d || 1)
    if (Math.random() < 0.08) ai.strafe *= -1

    // Bonus à portée : on fonce
    if (this.bonus) {
      const bd = Math.hypot(this.bonus.x - f.x, this.bonus.z - f.z)
      if (bd < d * 1.4 && f.stamina > 20) {
        ai.mx = (this.bonus.x - f.x) / bd
        ai.mz = (this.bonus.z - f.z) / bd
        return
      }
    }

    if (f.stamina < 22) {
      // fatigue : on recule
      ai.mx = -dx * 0.8 + -dz * ai.strafe * 0.4
      ai.mz = -dz * 0.8 + dx * ai.strafe * 0.4
      return
    }

    const threatened = d < 2.0 && (e.state === 'jab' || e.state === 'charge' || e.state === 'uppercut' || e.state === 'strike')
    if (threatened && Math.random() < 0.55 * lvl.defense) {
      if (Math.random() < 0.3 && f.dashCd <= 0) this.tryDash(f, -dz * ai.strafe, dx * ai.strafe)
      else ai.guardT = rand(0.35, 0.7)
    }

    if (d > 1.4) {
      ai.mx = dx + -dz * ai.strafe * 0.35
      ai.mz = dz + dx * ai.strafe * 0.35
    } else if (d < 0.95) {
      ai.mx = -dx * 0.6
      ai.mz = -dz * 0.6
    } else {
      ai.mx = -dz * ai.strafe * 0.45
      ai.mz = dx * ai.strafe * 0.45
      if (ai.guardT <= 0) {
        // Un bot facile attaque moins souvent, un bot fort plus souvent
        const r = Math.random() / lvl.attack
        if (r < 0.28) this.tryJab(f, Math.random() < 0.5 ? 'L' : 'R')
        else if (r < 0.36 && f.stamina > 50) this.startCharge(f, 'R')
        else if (r < 0.52 && f.strikeCd <= 0) {
          const id: StrikeId = d < 1.15 ? 'elbow' : d > 1.75 ? (Math.random() < 0.45 ? 'superman' : 'highKick') : Math.random() < 0.55 ? 'frontKick' : 'highKick'
          this.tryStrike(f, id, Math.random() < 0.5 ? 'L' : 'R')
        } else if (r < 0.64) ai.guardT = rand(0.3, 0.6)
      }
    }
  }

  /** Classement de fin de match : manches gagnées, puis dégâts infligés ; les joueurs partis en dernier. */
  result(): MatchResult {
    const order = [...this.fighters].sort(
      (a, b) =>
        Number(b.idx === this.matchWinner) - Number(a.idx === this.matchWinner) ||
        Number(a.gone) - Number(b.gone) ||
        b.wins - a.wins ||
        b.stats.dealt - a.stats.dealt,
    )
    const present = this.present()
    return {
      winner: this.fighters[this.matchWinner]?.slot ?? -1,
      ranking: order.map((f, k) => ({
        slot: f.slot,
        name: f.name,
        color: f.color,
        bot: f.bot ?? undefined,
        char: f.char,
        rank: k + 1,
        wins: f.wins,
        ...f.stats,
      })),
      titles: present.length
        ? TITLES.map(([label, score]) => ({ label, slot: [...present].sort((a, b) => score(b.stats) - score(a.stats))[0].slot }))
        : [],
    }
  }

  snapshot() {
    return {
      phase: this.phase,
      round: this.round,
      time: this.time,
      players: this.fighters.map((f) => ({
        slot: f.slot,
        bot: f.bot ?? undefined,
        offline: f.offline || undefined,
        name: f.name,
        color: f.color,
        char: f.char,
        hp: f.hp,
        stamina: f.stamina,
        state: f.state,
        guard: f.guard,
        power: f.power,
        speed: f.speed,
        wins: f.wins,
      })),
    }
  }
}
