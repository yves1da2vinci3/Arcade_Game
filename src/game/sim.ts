/**
 * Simulation de Boxe Royale (autorité côté TV).
 * Tourne hors de React : le rendu 3D lit l'état à chaque frame, le HUD le lit ~10 fois par seconde.
 * Seuls les bots (ajoutés par l'hôte) sont pilotés par l'IA ; un joueur qui ne touche à rien reste immobile.
 */
import { BONUS_INFO, BOT_LEVELS, PLAYER_PRESETS, RULES, type BonusType, type BotLevel } from './config'
import { ACTION_IDS, KITS, buttonMove, chainMove, type ActionId, type ComboDef, type MoveDef, type MoveKind, type Side } from './kits'
import { CHARACTERS, defaultCharacters, type CharacterId, type CharacterMods } from './characters'
import type { MatchResult, TrainDiff, TrainSnapshot } from '../net/protocol'

/**
 * move : coup en cours (`Fighter.move`). hit : touché, sans défense le temps de `stunFor`.
 * down : au tapis après un balayage. stun : étourdi, à bout d'endurance.
 */
export type FighterState = 'idle' | 'move' | 'dash' | 'stun' | 'hit' | 'down' | 'ko'
/** entrance : présentation des boxeurs, une seule fois en début de match. */
export type Phase = 'entrance' | 'intro' | 'fight' | 'roundEnd' | 'matchEnd'
export type { Side }

/** Combattant à créer : place de la salle (couleur), pseudo, boxeur, et niveau s'il s'agit d'un bot. */
export interface FighterSpec {
  slot: number
  name: string
  color: string
  char: CharacterId
  bot?: BotLevel
  /** Patin d'entraînement : cible qui bouge, pilotée par `runDummy`. */
  dummy?: boolean
}

export interface Fighter {
  idx: number
  /** Place de la salle (0 à 5) : c'est elle qui circule sur le réseau. */
  slot: number
  bot: BotLevel | null
  /** Patin d'entraînement (ni joueur ni bot). */
  dummy: boolean
  /** Entraînement : coups du patin encaissés d'affilée sans esquiver (astuce au 3ᵉ). */
  trainTaken: number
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
  /** Coup en cours (état `move`) et prochaine touche à compter. */
  move: MoveDef | null
  hitIdx: number
  /** Distance à parcourir avant la première touche du coup en cours. */
  lunge: number
  /** Suite d'appuis GAUCHE / DROITE en cours, et temps restant pour la prolonger une fois le coup fini. */
  chain: Side[]
  chainT: number
  /** Combo que le coup en cours termine (dernier appui d'une suite complète). */
  finisher: ComboDef | null
  /** Appuis en attente (3 au plus), rejoués dans l'ordre dès que le boxeur peut agir : on peut taper une suite d'un trait. */
  buf: { a: ActionId; left: number }[]
  /** Combo en cours, côté attaquant : touches et coups portés d'affilée sur `comboTarget`. */
  combo: number
  comboMoves: number
  comboTarget: number
  /** Le coup en cours a déjà porté (un coup à plusieurs touches ne compte qu'une fois dans `comboMoves`). */
  landed: boolean
  /** État `hit` : durée de l'étourdissement, et qui l'a infligé (-1 si personne). */
  stunFor: number
  stunBy: number
  /** Jambe touchée (low kick) : déplacement ralenti. */
  slowT: number
  guard: boolean
  /** Temps depuis la levée de la garde (0 sans garde) : fenêtre de déviation des Mains collantes (Lotus). */
  guardHeld: number
  /** Horloge du tangage de l'ivresse (Jin-Soo, `mods.sway`) : cf. swayLean et DRUNK_PERIOD, lue aussi par le rendu. */
  swayT: number
  invuln: number
  /** Recharge des coups de base, puis des boutons Technique 1, Technique 2 et Spéciale. */
  basicCd: number
  cds: [number, number, number]
  dashCd: number
  power: number
  speed: number
  flash: number
  wins: number
  input: { mx: number; mz: number; guard: boolean }
  /**
   * `seq` : appuis restants de la suite que le bot a décidé de jouer.
   * Réflexes : `prev` (dernier état vu), `hold` (garde tenue tant qu'il est sonné), `blocked` (blocages déjà vus),
   * `react` (action en attente, jouée après le délai de réaction dès qu'il est libre).
   */
  ai: {
    think: number
    mx: number
    mz: number
    guardT: number
    strafe: number
    seq: Side[]
    prev: FighterState
    hold: boolean
    blocked: number
    react: { t: number; act: 'guard' | 'dash' | 'hit' } | null
    /** Patin : phase du balancier / minuteur de changement de cap, cap de marche, prochain jab, prochaine esquive. */
    wanderT: number
    wx: number
    wz: number
    jabT: number
    dodgeT: number
  }
  stats: { dealt: number; taken: number; kos: number; blocked: number; combo: number }
}

export interface Bonus {
  type: BonusType
  x: number
  z: number
  t: number
}

export type SimEvent =
  | {
      type: 'hit'
      x: number
      /** Hauteur de l'impact. */
      y: number
      z: number
      attacker: number
      target: number
      /** Coup lourd, spéciale ou coup final d'un combo. */
      strong: boolean
      blocked: boolean
      dmg: number
      char: CharacterId
      kind: MoveKind
      color: string
      special: boolean
      /** Touches d'affilée de l'attaquant, celle-ci comprise (0 si bloquée). */
      combo: number
      word?: string
    }
  /** Touches d'affilée (à partir de 2). `name` : le coup termine un combo du perso. */
  | { type: 'combo'; who: number; target: number; count: number; name?: string }
  | { type: 'swing'; who: number; strong: boolean; kind: MoveKind }
  | { type: 'dash'; who: number }
  /**
   * Riposte (perk `dashCounter` / `counterBonus`) : fenêtre ouverte à la fin d'une esquive (`landed` faux),
   * ou coup de riposte majoré qui porte (`landed` vrai).
   */
  | { type: 'riposte'; who: number; landed: boolean }
  /** Entraînement : un coup du patin passe dans le vide grâce à l'esquive de `who`. */
  | { type: 'dodged'; who: number }
  /** Entraînement : `who` encaisse les coups du patin sans esquiver. */
  | { type: 'tip'; who: number }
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
  ['Roi du combo', (s) => (s.combo >= 3 ? s.combo : -Infinity)],
  ['Mur de briques', (s) => s.blocked],
  ['Intouchable', (s) => -s.taken],
  ['Faucheur', (s) => s.kos],
]

const INTRO_TIME = 2.6
/** Fin de manche et fin de match : courte pose du vainqueur, puis enchaînement. */
export const ROUND_END_TIME = 3.2
export const MATCH_END_TIME = 4.5
/** Durée de l'entrée d'un boxeur à 2 combattants (cinématique façon arcade : marche, réplique, signature). */
export const ENTRANCE_TIME = 6
/** Durée de l'entrée d'un boxeur selon le nombre de combattants : plus court quand ils sont nombreux. */
export const entranceTimeFor = (n: number) => (n <= 2 ? ENTRANCE_TIME : n <= 4 ? 4.8 : 4)
/** Écran « VS » (ou « Mêlée générale ») après la dernière entrée. */
export const VERSUS_TIME = 1.6

/** Après la fin d'un coup de base : temps pour appuyer et prolonger la suite. */
const CHAIN_WINDOW = 0.28
/**
 * Un adversaire touché reste sans défense ce temps-là après la récupération de l'attaquant (= fenêtre de suite).
 * Seul le coup suivant de la même suite en profite : une nouvelle suite relâche la cible (cf. `startMove`).
 */
const LINK = CHAIN_WINDOW
/** Recul d'un coup bloqué (fraction du recul du coup) : un marteleur finit hors de portée. */
const BLOCK_PUSH = 0.5
/** Coup bloqué : la suite de l'attaquant est coupée et ses coups de base attendent ce temps (fenêtre de riposte). */
const BLOCK_RECOIL = 0.3
/** Après la touche : délai avant de pouvoir enchaîner le coup suivant de la suite. */
const CANCEL_DELAY = 0.07
/** Durée de vie d'un appui mis en attente. */
const BUFFER = 0.3
/** Fin de combo (coup final, ou trop de coups d'affilée) : la cible est repoussée puis intouchable un instant. */
const COMBO_END_STUN = 0.35
const COMBO_END_INVULN = 0.5
const MAX_COMBO_MOVES = 4
const MAX_COMBO_HITS = 8
/** Majoration du dernier coup d'un combo. */
const FINISHER_DMG = 1.6
/** Au tapis après un balayage. */
export const DOWN_TIME = 0.9
/** Mains collantes (Lotus) : garde levée depuis au plus ce temps = coup dévié. */
const PARRY_WINDOW = 0.4
/** Coup dévié : l'attaquant reste sonné ce temps ; coup lourd retourné en projection : dégâts. */
const PARRY_STUN = 0.35
const THROW_DMG = 8
/**
 * Ivresse (Jin-Soo) : période du tangage (s). Penché en arrière (swayLean au-dessus du seuil, ~1/3 du temps),
 * au repos et sans garde, les coups hauts (hauteur ≥ SWAY_HIGH) passent dans le vide.
 */
export const DRUNK_PERIOD = 2.6
const SWAY_DODGE = 0.5
const SWAY_HIGH = 1.3
/** Esquiva de Zumbi : temps de descente de sa garde basse avant que les coups hauts ne passent au-dessus (s). */
const LOW_GUARD_DOWN = 0.15
/** Coup suivi (`MoveDef.track`) : rotation maximale vers la cible (rad/s), portée de recherche au-delà de la portée du coup (m). */
const TRACK_TURN = 5
const TRACK_SEEK = 2
/** Coup suivi : vitesse à laquelle l'attaquant rejoint une cible qui s'éloigne (m/s), et marge sous la portée visée (m). */
const TRACK_SPEED = 3.5
const TRACK_MARGIN = 0.4
/** Marche titubante : la vitesse oscille de 0,8× à 1,2× sur cette période (s). */
const STAGGER_PERIOD = 0.8
const STAGGER_AMP = 0.2
/** Piège de l'ivrogne : fenêtre d'annulation de GAUCHE vers DROITE, en avancement du coup. */
const TRAP_FROM = 0.6
const TRAP_TO = 0.85

/** Penché du tangage à l'horloge `t` : 1 = buste en arrière (esquive), -1 = buste en avant. */
export const swayLean = (t: number) => Math.sin((2 * Math.PI * t) / DRUNK_PERIOD)

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Entraînement : intro courte, relève après un K.O., fenêtre du combo affiché, ralenti des esquives lentes. */
const TRAIN_INTRO = 1.6
const TRAIN_REVIVE = 1.5
const TRAIN_COMBO_WINDOW = 1.2
const SLOW_DASH = 0.7
/** Patin : amplitude et période du balancier, rayon de la marche en Cible vive. */
const SWAY_AMP = 1.2
const SWAY_PERIOD = 5
const WANDER_RADIUS = 1.6

/** Jab du patin en Cible vive : celui de Titan, deux fois plus lent (télégraphié) et à 30 % des dégâts. */
const DUMMY_JAB: MoveDef = (() => {
  const jab = KITS.titan.moves[KITS.titan.L]
  return {
    ...jab,
    id: 'patin-jab',
    duration: jab.duration * 2,
    hits: jab.hits.map((h) => ({ ...h, at: h.at * 2, dmg: h.dmg * 0.3 })),
    stamina: 0,
    cooldown: 0,
    heavy: false,
    word: undefined,
  }
})()

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

/** Reste de recharge des boutons Technique 1, Technique 2 et Spéciale (1 = vient d'être utilisé, 0 = prêt). */
function cdSnapshot(f: Fighter): [number, number, number] {
  const kit = KITS[f.char]
  const total = [kit.moves[kit.tech[0]].cooldown, kit.moves[kit.tech[1]].cooldown, kit.moves[kit.special].cooldown]
  return [0, 1, 2].map((k) => Math.round((f.cds[k] / total[k]) * 100) / 100) as [number, number, number]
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
  /** Mode Entraînement : pas de manche ni de chrono, un patin, relève automatique après un K.O. */
  training = false
  trainDiff: TrainDiff = 'balancier'
  /** Esquives lentes (entraînement seulement) : le dash se joue à 70 % de sa vitesse. */
  slowDash = false
  /** Coups portés sur le patin (noms), et temps depuis la dernière touche. */
  trainLog: string[] = []
  trainLogT = 99
  trainStats = { hits: 0, dodges: 0 }
  private overSent = false
  private listeners = new Set<(e: SimEvent) => void>()

  /** `roster` : les combattants, ou un nombre de joueurs sans bot (scripts de test). */
  constructor(roster: FighterSpec[] | number, opts: { entrance?: boolean; roomCode?: string; training?: boolean } = {}) {
    let specs: FighterSpec[] =
      typeof roster === 'number'
        ? PLAYER_PRESETS.slice(0, roster).map((p, i) => ({ slot: i, name: p.name, color: p.color, char: defaultCharacters(roster)[i] }))
        : roster
    this.training = !!opts.training
    // Entraînement : les joueurs (bots exclus) face au patin, place -1 (aucun téléphone ne la tient)
    if (this.training) specs = [...specs.filter((p) => !p.bot && !p.dummy), { slot: -1, name: 'Patin', color: '#d8cdb8', char: 'titan', dummy: true }]
    this.roomCode = opts.roomCode ?? ''
    this.fighters = specs.map((p, idx) => ({
      idx,
      slot: p.slot,
      bot: p.bot ?? null,
      dummy: !!p.dummy,
      trainTaken: 0,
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
      move: null,
      hitIdx: 0,
      lunge: 0,
      chain: [],
      chainT: 0,
      finisher: null,
      buf: [],
      combo: 0,
      comboMoves: 0,
      comboTarget: -1,
      landed: false,
      stunFor: 0,
      stunBy: -1,
      slowT: 0,
      guard: false,
      guardHeld: 0,
      swayT: idx * 0.83,
      invuln: 0,
      basicCd: 0,
      cds: [0, 0, 0],
      dashCd: 0,
      power: 0,
      speed: 0,
      flash: 0,
      wins: 0,
      input: { mx: 0, mz: 0, guard: false },
      ai: { think: 0, mx: 0, mz: 0, guardT: 0, strafe: 1, seq: [], prev: 'idle', hold: false, blocked: 0, react: null, wanderT: 0, wx: 0, wz: 0, jabT: 2, dodgeT: 0 },
      stats: { dealt: 0, taken: 0, kos: 0, blocked: 0, combo: 0 },
    }))
    this.resetRound()
    this.entranceTime = entranceTimeFor(this.fighters.length)
    if (opts.entrance && !this.training) {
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
    this.listeners.forEach((fn) => {
      try {
        fn(e)
      } catch (err) {
        console.error('[boxe] écouteur', err)
      }
    })
  }

  /** Index du combattant tenu par une place de la salle (-1 si elle ne joue pas). */
  indexOf(slot: number) {
    return this.fighters.findIndex((f) => f.slot === slot)
  }

  /** Manette perdue ou retrouvée : sans manette, le boxeur lâche tout et reste sur place. */
  setOffline(i: number, offline: boolean) {
    const f = this.fighters[i]
    if (!f || f.bot || f.dummy) return
    f.offline = offline
    if (offline) {
      f.input = { mx: 0, mz: 0, guard: false }
      f.buf = []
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
    if (this.training) return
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
      f.invuln = f.basicCd = f.dashCd = f.power = f.speed = f.flash = f.slowT = 0
      // La spéciale démarre la manche à moitié chargée
      f.cds = [0, 0, KITS[f.char].moves[KITS[f.char].special].cooldown / 2]
      f.move = null
      f.buf = []
      f.chain = []
      f.chainT = f.combo = f.comboMoves = 0
      f.ai.seq = []
      f.ai.react = null
      f.ai.hold = false
      f.ai.guardT = 0
    })
    if (this.training) this.placeForTraining()
    this.time = RULES.roundTime
    this.bonus = null
    this.bonusTimer = RULES.bonusEvery
    this.phase = 'intro'
    this.phaseT = this.training ? TRAIN_INTRO : INTRO_TIME
    this.roundWinner = -1
    this.emit({ type: 'phase', phase: 'intro', round: this.round, winner: -1 })
  }

  // ───────────────────────── Entraînement ─────────────────────────

  /** Patin au centre du ring (son ancre), joueurs sur un cercle autour, tournés vers lui. */
  private placeForTraining() {
    const humans = this.fighters.filter((f) => !f.dummy)
    humans.forEach((f, k) => {
      const a = Math.PI / 4 + (k / Math.max(1, humans.length)) * Math.PI * 2
      f.x = Math.cos(a) * 2.2
      f.z = Math.sin(a) * 2.2
      f.facing = Math.atan2(-f.x, -f.z)
    })
    for (const d of this.fighters) {
      if (!d.dummy) continue
      d.x = d.z = 0
      const h = humans[0]
      d.facing = h ? Math.atan2(h.x, h.z) : 0
      d.ai.wanderT = 0
      d.ai.wx = d.ai.wz = d.ai.mx = d.ai.mz = 0
    }
  }

  /** Joueur que regarde le patin : le premier encore debout, sinon le plus proche. */
  private trainTarget(d: Fighter) {
    const h = this.fighters.find((f) => !f.dummy && !f.gone && f.state !== 'ko')
    if (!h) return null
    return { f: h, d: Math.hypot(h.x - d.x, h.z - d.z) }
  }

  /** Hôte : « Reset patin » (PV et endurance pleins pour tous, patin ramené à son ancre). */
  trainReset() {
    if (!this.training) return
    for (const f of this.fighters) {
      if (f.gone) continue
      f.hp = RULES.hp
      f.stamina = RULES.stamina
      f.vx = f.vz = 0
      f.trainTaken = 0
      if (f.state === 'ko' || f.state === 'stun' || f.state === 'hit' || f.state === 'down') this.setState(f, 'idle')
      if (f.dummy) {
        this.setState(f, 'idle')
        f.x = f.z = 0
        f.ai.wanderT = 0
        f.ai.react = null
        f.ai.guardT = 0
      }
    }
    this.trainLog = []
    this.trainLogT = 99
  }

  trainDifficulty(d: TrainDiff) {
    if (!this.training) return
    this.trainDiff = d
    for (const f of this.fighters) {
      if (!f.dummy) continue
      f.ai.mx = f.ai.mz = f.ai.wanderT = 0
      f.ai.jabT = 1.5
      f.ai.react = null
      f.ai.guardT = 0
    }
  }

  /** Esquives lentes : n'existent qu'en entraînement. */
  setSlowDash(on: boolean) {
    this.slowDash = this.training && on
  }

  /**
   * Le patin ne cherche pas à gagner : immobile (Statue), va-et-vient latéral (Balancier),
   * ou marche irrégulière avec un jab télégraphié de temps en temps (Cible vive).
   */
  private runDummy(f: Fighter, dt: number) {
    const ai = f.ai
    ai.guardT = Math.max(0, ai.guardT - dt)
    ai.dodgeT = Math.max(0, ai.dodgeT - dt)
    const tgt = this.trainTarget(f)
    if (!tgt || this.trainDiff === 'statue') {
      // Statue : immobile, mais repoussé loin de son ancre (coups, combos), il y retourne au pas
      const r = Math.hypot(f.x, f.z)
      const back = r > 0.6 ? 0.4 : r > 0.15 && Math.hypot(ai.mx, ai.mz) > 0 ? 0.25 : 0
      ai.mx = back ? (-f.x / r) * back : 0
      ai.mz = back ? (-f.z / r) * back : 0
      return
    }
    const h = tgt.f
    if (this.trainDiff === 'balancier') {
      // Perpendiculaire à l'axe ancre → joueur : il passe devant lui de gauche à droite
      ai.wanderT += dt
      const ad = Math.hypot(h.x, h.z) || 1
      const px = -h.z / ad
      const pz = h.x / ad
      const k = Math.sin((ai.wanderT / SWAY_PERIOD) * Math.PI * 2) * SWAY_AMP
      let mx = (px * k - f.x) * 2
      let mz = (pz * k - f.z) * 2
      const len = Math.hypot(mx, mz)
      if (len > 0.5) {
        mx *= 0.5 / len
        mz *= 0.5 / len
      }
      ai.mx = mx
      ai.mz = mz
      return
    }
    // Cible vive : nouveau cap toutes les 1,5 à 3 s, rappel vers l'ancre s'il s'en éloigne
    ai.wanderT -= dt
    if (ai.wanderT <= 0) {
      ai.wanderT = rand(1.5, 3)
      const a = Math.random() * Math.PI * 2
      const sp = rand(0.3, 0.55)
      ai.wx = Math.cos(a) * sp
      ai.wz = Math.sin(a) * sp
    }
    const r = Math.hypot(f.x, f.z)
    if (r > WANDER_RADIUS) {
      ai.wx = (-f.x / r) * 0.5
      ai.wz = (-f.z / r) * 0.5
    }
    const k = 1 - Math.exp(-3 * dt)
    ai.mx += (ai.wx - ai.mx) * k
    ai.mz += (ai.wz - ai.mz) * k
    // Esquive décidée quand un coup arrive (cf. startMove)
    if (ai.react) {
      ai.react.t -= dt
      if (ai.react.t <= 0) {
        const act = ai.react.act
        ai.react = null
        if (act === 'dash' && f.state === 'idle') {
          const dx = (h.x - f.x) / (tgt.d || 1)
          const dz = (h.z - f.z) / (tgt.d || 1)
          const side = Math.random() < 0.5 ? 1 : -1
          this.tryDash(f, -dz * side - dx * 0.3, dx * side - dz * 0.3)
        }
      }
    }
    // Jab télégraphié, rare : il oblige à esquiver
    ai.jabT -= dt
    if (ai.jabT <= 0 && f.state === 'idle' && ai.guardT <= 0) {
      ai.jabT = rand(3, 5)
      if (tgt.d <= DUMMY_JAB.range + DUMMY_JAB.lunge + 0.3) {
        ai.mx = ai.mz = 0
        this.startMove(f, DUMMY_JAB, [], null)
      }
    }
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

  /** Bouton d'attaque de la manette : coup de base (GAUCHE / DROITE), technique ou spéciale du perso. */
  action(i: number, a: ActionId) {
    const f = this.fighters[i]
    // Le bouton vient du réseau : tout autre identifiant est ignoré
    if (!f || f.gone || !ACTION_IDS.includes(a)) return
    this.press(f, a)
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

  private setState(f: Fighter, s: FighterState) {
    f.state = s
    f.stateT = 0
    if (s !== 'idle') f.guard = false
    if (s !== 'move') f.move = null
    // Touché, étourdi, au tapis ou en esquive : la suite en cours est perdue
    if (s !== 'idle' && s !== 'move') {
      f.chain = []
      f.chainT = 0
      f.buf = []
    }
  }

  private faceNearest(f: Fighter, maxDist: number) {
    const t = this.nearestEnemy(f)
    if (t && t.d < maxDist) f.facing = Math.atan2(t.f.x - f.x, t.f.z - f.z)
    return t
  }

  /** Appui sur un bouton d'attaque : joué tout de suite, sinon mis en attente un court instant (le temps de finir le coup en cours). */
  private press(f: Fighter, a: ActionId) {
    if (this.phase !== 'fight') return
    if (!f.buf.length && this.tryAction(f, a)) return
    // Touché, étourdi ou au tapis : l'appui est perdu. Technique en recharge : inutile de la faire patienter.
    if (f.state !== 'idle' && f.state !== 'move' && f.state !== 'dash') return
    if (a !== 'L' && a !== 'R' && f.cds[a === 'T1' ? 0 : a === 'T2' ? 1 : 2] > BUFFER) return
    if (f.buf.length < 3) f.buf.push({ a, left: BUFFER })
  }

  private tryAction(f: Fighter, a: ActionId): boolean {
    if (this.phase !== 'fight') return false
    const kit = KITS[f.char]
    const basic = a === 'L' || a === 'R'

    if (f.state === 'move') {
      // Suite : le coup de base suivant part dès que la touche est comptée, sans attendre la fin du geste
      const m = f.move
      // Piège de l'ivrogne : GAUCHE qui a touché s'annule vers le coup de pied volant qui fait tomber, entre
      // 60 et 85 % du geste (appui plus tôt : il attend dans le tampon que la fenêtre s'ouvre). Un combo qui
      // continue par DROITE (pied ivre au milieu de « Retour de bâton ») passe avant.
      const trap = kit.moves.piege
      if (f.mods.trap && trap && m && a === 'R' && m.id === kit.L && f.landed && f.hitIdx >= m.hits.length && !chainMove(kit, f.chain, a)) {
        const p = f.stateT / m.duration
        if (p < TRAP_FROM || p > TRAP_TO || f.stamina < trap.stamina) return false
        this.startMove(f, trap, [...f.chain, a], null)
        return true
      }
      if (!m || !basic || !f.chain.length || f.hitIdx < m.hits.length) return false
      if (f.stateT < m.hits[m.hits.length - 1].at + CANCEL_DELAY) return false
      const next = chainMove(kit, f.chain, a)
      if (!next || f.stamina < next.move.stamina) return false
      this.startMove(f, next.move, [...f.chain, a], next.combo)
      return true
    }
    if (f.state !== 'idle') return false

    if (basic) {
      const next = f.chainT > 0 && f.chain.length ? chainMove(kit, f.chain, a) : null
      if (next) {
        if (f.stamina < next.move.stamina) return false
        this.startMove(f, next.move, [...f.chain, a], next.combo)
        return true
      }
      // Hors suite : coup de base du bouton, et une nouvelle suite commence
      const m = buttonMove(kit, a)
      if (f.basicCd > 0 || f.stamina < m.stamina) return false
      this.startMove(f, m, [a], null)
      return true
    }

    const slot = a === 'T1' ? 0 : a === 'T2' ? 1 : 2
    const m = buttonMove(kit, a)
    if (f.cds[slot] > 0 || f.stamina < m.stamina) return false
    f.cds[slot] = m.cooldown
    this.startMove(f, m, [], null)
    return true
  }

  private startMove(f: Fighter, m: MoveDef, chain: Side[], finisher: ComboDef | null) {
    const chained = chain.length > 1
    this.setState(f, 'move')
    f.move = m
    f.side = m.side
    f.hitIdx = 0
    f.landed = false
    f.chain = chain
    f.chainT = 0
    f.finisher = finisher
    f.stamina -= m.stamina
    if (chain.length) f.basicCd = m.cooldown
    const near = this.faceNearest(f, m.range + 1.2)
    f.lunge = m.lunge
    if (chain.length === 1) {
      // Nouvelle suite : la cible encore sonnée par ce boxeur redevient libre. Marteler le premier coup
      // ne l'enferme pas : elle a le temps du démarrage du coup pour se mettre en garde ou esquiver.
      for (const t of this.fighters) {
        if (t.state === 'hit' && t.stunBy === f.idx) t.stunFor = Math.min(t.stunFor, t.stateT)
      }
    }
    if (chained) {
      // Coup d'une suite : un pas de plus si le coup précédent a repoussé la cible hors de portée
      if (near && near.d < m.range + 1.2) f.lunge = Math.max(m.lunge, Math.min(m.lunge + 0.9, near.d - (m.range - 0.35)))
      // La cible déjà touchée reste sans défense jusqu'à la touche suivante : la suite est garantie
      for (const t of this.fighters) {
        if (t.state === 'hit' && t.stunBy === f.idx) t.stunFor = Math.max(t.stunFor, t.stateT + m.hits[0].at + 0.06)
      }
    }
    this.emit({ type: 'swing', who: f.idx, strong: m.heavy, kind: m.kind })
    // Patin en Cible vive : garde courte (20 %), sinon une esquive au plus toutes les 4 s
    if (this.training && this.trainDiff === 'vive' && !f.dummy) {
      for (const t of this.fighters) {
        if (!t.dummy || t.state !== 'idle' || t.ai.react) continue
        if (Math.hypot(t.x - f.x, t.z - f.z) > m.range + m.lunge + 0.3) continue
        const r = Math.random()
        if (r < 0.2) t.ai.guardT = 0.4
        else if (t.ai.dodgeT <= 0 && r < 0.45) {
          t.ai.react = { t: 0.12, act: 'dash' }
          t.ai.dodgeT = 4
        }
      }
    }
    // Réflexe des bots à portée : garde (ou esquive) après leur délai de réaction
    for (const t of this.fighters) {
      if (!t.bot || t === f || t.state === 'ko' || t.ai.react) continue
      const lvl = BOT_LEVELS[t.bot]
      if (Math.hypot(t.x - f.x, t.z - f.z) > m.range + m.lunge + 0.3) continue
      if (Math.random() < lvl.defense * 0.5) t.ai.react = { t: lvl.react, act: Math.random() < 0.25 ? 'dash' : 'guard' }
    }
  }

  private tryDash(f: Fighter, mx: number, mz: number) {
    if (this.phase !== 'fight' || f.dashCd > 0) return
    if (f.state !== 'idle') return
    let len = Math.hypot(mx, mz)
    if (len < 0.1) {
      mx = Math.sin(f.facing + Math.PI / 2)
      mz = Math.cos(f.facing + Math.PI / 2)
      len = 1
    }
    this.setState(f, 'dash')
    f.dashX = mx / len
    f.dashZ = mz / len
    f.trainTaken = 0
    f.invuln = RULES.dash.invuln / (this.slowDash ? SLOW_DASH : 1)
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
      if (!this.training) {
        this.time = Math.max(0, this.time - dt)
        this.updateBonus(dt)
      }
    } else {
      this.phaseT -= dt
      if (this.phaseT <= 0) this.nextPhase()
    }
    // Entrée ou intro alors que des joueurs sont partis : on ne peut plus départager
    if (!this.training && (this.phase === 'entrance' || this.phase === 'intro') && this.present().length < 2) this.checkRoundEnd(true)
    this.trainLogT += dt

    for (const f of this.fighters) this.updateFighter(f, dt)
    this.resolveCollisions()

    if (this.phase === 'fight' && !this.training) this.checkRoundEnd()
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
      // Le temps passé au tapis avance toujours : la chute K.O. capturée est calée dessus (BoxerModel.tsx)
      f.stateT += dt
      // Entraînement : pas de K.O. définitif, il se relève
      if (this.training && !f.gone) {
        if (f.stateT >= TRAIN_REVIVE) {
          f.hp = RULES.hp
          f.stamina = RULES.stamina
          this.setState(f, 'idle')
          f.invuln = 0.6
        }
      }
      return
    }

    f.basicCd = Math.max(0, f.basicCd - dt)
    for (let k = 0; k < 3; k++) f.cds[k] = Math.max(0, f.cds[k] - dt)
    f.slowT = Math.max(0, f.slowT - dt)
    f.dashCd = Math.max(0, f.dashCd - dt)
    f.invuln = Math.max(0, f.invuln - dt)
    f.counterT = Math.max(0, f.counterT - dt)
    f.swayT += dt
    f.power = Math.max(0, f.power - dt)
    f.speed = Math.max(0, f.speed - dt)
    f.stateT += dt

    const human = !f.bot && !f.dummy
    if (f.dummy) {
      if (this.phase === 'fight') this.runDummy(f, dt)
    } else if (!human && this.phase === 'fight') this.runAI(f, dt)
    const inp = human ? f.input : { mx: f.ai.mx, mz: f.ai.mz, guard: f.ai.guardT > 0 }
    const active = this.phase === 'fight'

    // Appui en attente : rejoué dès que possible (fin du coup, recharge de quelques centièmes)
    const waiting = f.buf[0]
    if (waiting) {
      // Pendant un coup, l'appui attend la touche (suite) ou la fin du geste : il ne vieillit qu'ensuite
      if (f.state !== 'move') waiting.left -= dt
      if (this.tryAction(f, waiting.a) || waiting.left <= 0) f.buf.shift()
    }

    switch (f.state) {
      case 'move': {
        const m = f.move
        if (!m) {
          this.setState(f, 'idle')
          break
        }
        const first = m.hits[0].at
        // Coup suivi : tourné vers la cible jusqu'à la dernière touche, et la rejoint si elle s'éloigne après avoir été touchée
        if (m.track && f.hitIdx < m.hits.length) {
          const near = this.nearestEnemy(f)
          if (near && near.d < m.range + m.lunge + TRACK_SEEK) {
            const want = Math.atan2(near.f.x - f.x, near.f.z - f.z)
            let turn = want - f.facing
            turn = Math.atan2(Math.sin(turn), Math.cos(turn))
            f.facing += Math.max(-TRACK_TURN * dt, Math.min(TRACK_TURN * dt, turn))
            // Poursuite seulement une fois la première touche portée : lancé de trop loin, le coup reste dans le vide
            if (f.landed && near.d > m.range - TRACK_MARGIN) {
              const step = Math.min(TRACK_SPEED * dt, near.d - (m.range - TRACK_MARGIN))
              f.x += ((near.f.x - f.x) / near.d) * step
              f.z += ((near.f.z - f.z) / near.d) * step
            }
          }
        }
        if (f.lunge > 0 && f.stateT < first) {
          const step = (f.lunge / first) * dt
          f.x += Math.sin(f.facing) * step
          f.z += Math.cos(f.facing) * step
        }
        while (f.state === 'move' && f.hitIdx < m.hits.length && f.stateT >= m.hits[f.hitIdx].at) {
          f.hitIdx += 1
          this.resolveHit(f, m, f.hitIdx - 1)
        }
        // Coup dévié ou retourné en projection : le geste est interrompu
        if (f.state !== 'move') break
        if (f.stateT >= m.duration) {
          const open = f.chain.length > 0 && f.chain.length < 3
          this.setState(f, 'idle')
          f.chainT = open ? CHAIN_WINDOW : 0
          if (!open) f.chain = []
        }
        break
      }
      case 'idle':
        if (f.chainT > 0) {
          f.chainT -= dt
          if (f.chainT <= 0) f.chain = []
        }
        break
      case 'dash': {
        // Esquives lentes (entraînement) : même trajet, joué à 70 %
        const k = this.slowDash ? SLOW_DASH : 1
        f.x += f.dashX * RULES.dash.speed * k * dt
        f.z += f.dashZ * RULES.dash.speed * k * dt
        if (f.stateT >= RULES.dash.duration / k) {
          this.setState(f, 'idle')
          // Mantis : riposte majorée juste après l'esquive (même fenêtre que le contre après un blocage)
          if (f.mods.dashCounter) {
            f.counterT = 0.5
            this.emit({ type: 'riposte', who: f.idx, landed: false })
          }
        }
        break
      }
      case 'stun':
        if (f.stateT >= RULES.stunTime) {
          this.setState(f, 'idle')
          f.stamina = Math.max(f.stamina, RULES.stunRecoverStamina)
        }
        break
      case 'hit':
        if (f.stateT >= f.stunFor) this.setState(f, 'idle')
        break
      case 'down':
        if (f.stateT >= DOWN_TIME) this.setState(f, 'idle')
        break
    }

    // Garde
    f.guard = active && inp.guard && f.state === 'idle' && f.stamina > 0
    f.guardHeld = f.guard ? f.guardHeld + dt : 0
    if (f.guard) f.stamina -= RULES.guard.drainPerSec * dt
    else if (f.state === 'idle') f.stamina = Math.min(RULES.stamina, f.stamina + RULES.staminaRegen * f.mods.staminaRegen * dt)

    if (f.stamina <= 0 && f.state !== 'stun' && f.state !== 'down') {
      f.stamina = 0
      this.setState(f, 'stun')
      this.emit({ type: 'stun', who: f.idx })
    }

    // Déplacement
    const canMove = active && f.state === 'idle'
    let speed = RULES.moveSpeed * f.mods.speed * (f.speed > 0 ? 1.4 : 1)
    if (f.guard) speed *= RULES.guard.moveFactor
    if (f.slowT > 0) speed *= 0.6
    // Ivresse : la marche titube, alternance d'embardées et de ralentis
    if (f.mods.sway) speed *= 1 + STAGGER_AMP * Math.sin((2 * Math.PI * f.swayT) / STAGGER_PERIOD)
    const mlen = Math.min(1, Math.hypot(inp.mx, inp.mz))
    if (canMove && mlen > 0.08) {
      f.x += inp.mx * speed * dt
      f.z += inp.mz * speed * dt
      f.moving = mlen
    } else {
      f.moving = f.state === 'dash' ? 1 : 0
    }

    // Orientation : verrouillage doux sur l'adversaire le plus proche, sinon direction de marche
    if (f.state === 'idle') {
      const near = this.nearestEnemy(f)
      let target: number | null = null
      const watch = f.dummy ? this.trainTarget(f) : null
      if (watch) target = Math.atan2(watch.f.x - f.x, watch.f.z - f.z)
      else if (near && near.d < 2.5) target = Math.atan2(near.f.x - f.x, near.f.z - f.z)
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

  /** Compte la touche `i` du coup `m` : cible la plus proche dans l'axe, garde, combo, recul, étourdissement. */
  private resolveHit(att: Fighter, m: MoveDef, i: number) {
    const h = m.hits[i]
    const last = i === m.hits.length - 1
    const fx = Math.sin(att.facing)
    const fz = Math.cos(att.facing)
    let target: Fighter | null = null
    let bestD = Infinity
    /** Cible dans l'axe et à portée, intouchable parce qu'elle esquive. */
    let dodger: Fighter | null = null
    for (const t of this.fighters) {
      if (t === att || t.state === 'ko' || t.state === 'down') continue
      const dx = t.x - att.x
      const dz = t.z - att.z
      const d = Math.hypot(dx, dz)
      if (d > m.range || d < 0.001) continue
      if ((dx * fx + dz * fz) / d < 0.45) continue
      if (t.invuln > 0) {
        if (t.state === 'dash') dodger = t
        continue
      }
      if (d < bestD) {
        bestD = d
        target = t
      }
    }
    if (!target) {
      if (dodger && this.training && att.dummy) {
        this.trainStats.dodges += 1
        this.emit({ type: 'dodged', who: dodger.idx })
      }
      return
    }

    const t = target
    // Ivresse : penché en arrière, au repos et sans garde, le coup haut passe au-dessus (riposte ouverte)
    if (t.mods.sway && t.state === 'idle' && !t.guard && m.height >= SWAY_HIGH && !m.sweep && !m.special && swayLean(t.swayT) > SWAY_DODGE) {
      t.counterT = 0.5
      if (this.training && att.dummy) this.trainStats.dodges += 1
      this.emit({ type: 'dodged', who: t.idx })
      return
    }
    // Esquiva (Zumbi) : en garde, accroupi au ras du sol (une fois descendu), le coup haut passe au-dessus
    if (t.mods.lowGuard && t.state === 'idle' && t.guard && t.guardHeld >= LOW_GUARD_DOWN && m.height >= SWAY_HIGH && !m.sweep && !m.special) {
      t.counterT = 0.5
      if (this.training && att.dummy) this.trainStats.dodges += 1
      this.emit({ type: 'dodged', who: t.idx })
      return
    }
    // Posture de contre (Lotus, T1) : coup reçu dans la fenêtre de la posture = dévié puis retourné en projection
    const stance = t.state === 'move' ? t.move?.counter : undefined
    if (stance && t.move && !m.sweep && !m.special) {
      const p = t.stateT / t.move.duration
      if (p >= stance[0] && p <= stance[1]) {
        this.parry(att, t, m, bestD, true)
        // Elle passe au renvoi des deux paumes : sa projection se voit (la touche qui suit frappe dans le vide)
        t.stateT = Math.max(t.stateT, stance[1] * t.move.duration)
        return
      }
    }
    // Mains collantes : garde levée au bon moment, le coup est dévié (un balayage passe dessous)
    if (t.mods.parry && t.guard && t.guardHeld <= PARRY_WINDOW && !m.sweep) {
      this.parry(att, t, m, bestD)
      return
    }
    let dmg = h.dmg * att.mods.dmg * (att.power > 0 ? 2 : 1)
    const firstLand = !att.landed
    let riposte = false
    if (att.counterT > 0) {
      dmg *= 1 + att.mods.counterBonus
      att.counterT = 0
      riposte = att.mods.counterBonus > 0
    }
    // Contre (Jin-Soo) : la cible est en plein démarrage de son coup, avant sa première touche
    const counter = att.mods.counterHit > 0 && t.state === 'move' && t.hitIdx === 0
    if (counter) dmg *= 1 + att.mods.counterHit
    // Un balayage passe sous la garde
    const blocked = t.guard && !m.sweep
    const nx = (t.x - att.x) / bestD
    const nz = (t.z - att.z) / bestD
    let strong = m.heavy && last
    let word = (last ? m.word : undefined) ?? (counter ? 'CONTRE !' : undefined)
    let comboName: string | undefined
    if (blocked) {
      dmg *= 1 - t.mods.guardReduction * (m.guardBreak ? 0.5 : 1)
      t.stamina -= m.guardBreak ? 22 : m.heavy ? 14 : 5
      t.stats.blocked += 1
      if (t.mods.counterBonus > 0) t.counterT = 0.4
      t.vx += nx * h.knockback * BLOCK_PUSH
      t.vz += nz * h.knockback * BLOCK_PUSH
      att.basicCd = Math.max(att.basicCd, BLOCK_RECOIL)
      att.chain = []
      att.chainT = 0
      att.buf = []
      att.combo = att.comboMoves = 0
    } else {
      // Combo : la cible était encore sans défense après la touche précédente du même attaquant
      const linked = att.combo > 0 && att.comboTarget === t.idx && ((t.state === 'hit' && t.stunBy === att.idx) || t.state === 'stun')
      att.combo = linked ? att.combo + 1 : 1
      if (!att.landed) att.comboMoves = linked ? att.comboMoves + 1 : 1
      att.landed = true
      att.comboTarget = t.idx
      att.stats.combo = Math.max(att.stats.combo, att.combo)
      // Dernier coup d'un combo dont les coups précédents ont porté : majoré, gros recul
      const finisher = last && att.finisher !== null && att.comboMoves >= att.finisher.seq.length
      // Atténuation de 10 % par touche ; le final garde au moins celle d'une suite de trois touches, même si un
      // coup du milieu touche deux fois (Coupe de vin de Jin-Soo)
      dmg *= Math.max(finisher ? 0.8 : 0.6, 1 - 0.1 * (att.combo - 1)) * (finisher ? FINISHER_DMG : 1)
      let kb = h.knockback * att.mods.knockback
      if (finisher) kb = Math.max(kb * 1.6, 6)
      // Milieu de suite : la cible reste à portée du coup suivant
      else if (att.chain.length === 2) kb *= 0.5
      t.vx += nx * kb
      t.vz += nz * kb
      const ends = finisher || (last && att.comboMoves >= MAX_COMBO_MOVES) || att.combo >= MAX_COMBO_HITS
      if (m.sweep || h.down) {
        this.setState(t, 'down')
        t.invuln = DOWN_TIME + 0.25
      } else {
        if (t.state !== 'stun') {
          this.setState(t, 'hit')
          t.stunBy = att.idx
          t.stunFor = ends ? COMBO_END_STUN : Math.max(0.3, m.duration - h.at + LINK)
        }
        if (ends) t.invuln = COMBO_END_INVULN
      }
      if (m.drain) t.stamina = Math.max(1, t.stamina - m.drain)
      if (m.slow) t.slowT = m.slow
      if (finisher) {
        strong = true
        word = undefined
        comboName = att.finisher?.name
      }
    }
    dmg = Math.round(dmg)
    if (riposte && !blocked) this.emit({ type: 'riposte', who: att.idx, landed: true })
    if (this.training && !blocked) {
      // Combo affiché : coups portés sur le patin, chaque coup une fois
      if (t.dummy && !att.dummy && firstLand) {
        if (this.trainLogT > TRAIN_COMBO_WINDOW) this.trainLog = []
        this.trainLog = [...this.trainLog, m.name].slice(-6)
        this.trainLogT = 0
        this.trainStats.hits += 1
      }
      // Trois coups du patin encaissés sans esquiver : astuce
      if (att.dummy && !t.dummy) {
        t.trainTaken += 1
        if (t.trainTaken >= 3) {
          t.trainTaken = 0
          this.emit({ type: 'tip', who: t.idx })
        }
      }
    }
    t.hp = Math.max(0, t.hp - dmg)
    t.flash = 0.16
    att.stats.dealt += dmg
    t.stats.taken += dmg
    const combo = att.combo
    this.emit({
      type: 'hit',
      x: att.x + nx * bestD * 0.55,
      y: m.height,
      z: att.z + nz * bestD * 0.55,
      attacker: att.idx,
      target: t.idx,
      strong,
      blocked,
      dmg,
      char: att.char,
      kind: m.kind,
      color: m.special ? CHARACTERS[att.char].accent : m.color,
      special: !!m.special,
      combo,
      word,
    })
    if (combo >= 2) this.emit({ type: 'combo', who: att.idx, target: t.idx, count: combo, name: comboName })
    if (comboName || (last && !blocked && (t.invuln > 0 || m.sweep || h.down))) att.combo = att.comboMoves = 0
    // Arrêt sur image : long pour les coups lourds et les coups finaux, à peine sensible dans un combo
    if (!blocked) this.hitStopT = Math.max(this.hitStopT, comboName ? 0.16 : strong ? 0.12 : combo >= 2 ? 0.045 : 0)
    if (t.hp <= 0) {
      this.setState(t, 'ko')
      t.vx += nx * 4
      t.vz += nz * 4
      att.stats.kos += 1
      this.slowMoT = 0.9
      this.emit({ type: 'ko', target: t.idx, by: att.idx })
    }
  }

  /**
   * Mains collantes (Lotus, `mods.parry`) : le coup de `att` est dévié d'un geste circulaire. Aucun dégât,
   * l'attaquant est sonné et sa suite coupée, la riposte de `t` s'ouvre. Un coup lourd (hors spéciale)
   * est retourné en projection d'élan : l'attaquant part au tapis. `throwAll` (posture du Lotus) : tout coup
   * (hors spéciale) est retourné en projection.
   */
  private parry(att: Fighter, t: Fighter, m: MoveDef, d: number, throwAll = false) {
    const nx = (att.x - t.x) / (d || 1)
    const nz = (att.z - t.z) / (d || 1)
    const accent = CHARACTERS[t.char].accent
    t.stamina = Math.max(1, t.stamina - 3)
    t.stats.blocked += 1
    t.counterT = 0.5
    t.guardHeld = PARRY_WINDOW + 0.01 // une seule déviation par levée de garde
    att.chain = []
    att.chainT = 0
    att.buf = []
    att.combo = att.comboMoves = 0
    this.emit({ type: 'riposte', who: t.idx, landed: false })
    this.emit({
      type: 'hit',
      x: t.x + nx * d * 0.45,
      y: m.height,
      z: t.z + nz * d * 0.45,
      attacker: att.idx,
      target: t.idx,
      strong: false,
      blocked: true,
      dmg: 0,
      char: att.char,
      kind: m.kind,
      color: accent,
      special: !!m.special,
      combo: 0,
      word: 'DÉVIÉ !',
    })
    if ((!m.heavy && !throwAll) || m.special) {
      this.setState(att, 'hit')
      att.stunBy = t.idx
      att.stunFor = PARRY_STUN
      att.vx += nx * 1.2
      att.vz += nz * 1.2
      return
    }
    // Projection d'élan : l'élan du coup lourd le jette au tapis
    const dmg = Math.round(THROW_DMG * t.mods.dmg)
    att.hp = Math.max(0, att.hp - dmg)
    att.flash = 0.16
    t.stats.dealt += dmg
    att.stats.taken += dmg
    this.setState(att, 'down')
    att.invuln = DOWN_TIME + 0.25
    att.vx += nx * 3
    att.vz += nz * 3
    this.hitStopT = Math.max(this.hitStopT, 0.12)
    this.emit({
      type: 'hit',
      x: att.x,
      y: 0.4,
      z: att.z,
      attacker: t.idx,
      target: att.idx,
      strong: true,
      blocked: false,
      dmg,
      char: t.char,
      kind: 'sweep',
      color: accent,
      special: false,
      combo: 1,
      word: 'PROJECTION !',
    })
    if (att.hp <= 0) {
      this.setState(att, 'ko')
      t.stats.kos += 1
      this.slowMoT = 0.9
      this.emit({ type: 'ko', target: att.idx, by: t.idx })
    }
  }

  // ───────────────────────── IA de démonstration ─────────────────────────

  /**
   * Réflexes d'un bot, à chaque frame (hors tick de réflexion) : se dégager quand il est touché,
   * riposter après un blocage, jouer l'action en attente (`ai.react`) dès qu'il est libre.
   */
  private botReflexes(f: Fighter, dt: number) {
    const ai = f.ai
    const lvl = BOT_LEVELS[f.bot ?? 'normal']
    // Coups de base lents à partir (coups de pied de Nova) : il perd l'échange contre un jab, il préfère esquiver
    const kit = KITS[f.char]
    const slow = Math.min(kit.moves[kit.L].hits[0].at, kit.moves[kit.R].hits[0].at) > 0.2
    if (f.state !== ai.prev) {
      // Touché : comme un joueur, il tient la garde pendant qu'il est sonné (active dès qu'il est libre), ou prévoit une esquive
      if (f.state === 'hit' && ai.prev !== 'hit') {
        ai.hold = false
        if (Math.random() < lvl.escape) {
          if (f.dashCd <= 0 && Math.random() < (slow ? 2 / 3 : 1 / 3)) ai.react = { t: 0, act: 'dash' }
          else ai.hold = true
        }
      }
      if (f.state === 'idle' && (ai.prev === 'hit' || ai.prev === 'stun' || ai.prev === 'down')) {
        if (ai.hold) ai.guardT = Math.max(ai.guardT, rand(0.3, 0.45))
        ai.hold = false
        ai.think = 0
      }
      ai.prev = f.state
    }
    if (ai.hold && f.state === 'hit') ai.guardT = Math.max(ai.guardT, 0.35)
    // Coup bloqué : il lâche la garde après son délai de réaction pour riposter ou s'écarter
    if (f.stats.blocked > ai.blocked) {
      ai.blocked = f.stats.blocked
      if (!ai.react && Math.random() < lvl.escape * 0.8) {
        ai.guardT = Math.min(ai.guardT, lvl.react)
        ai.react = { t: lvl.react, act: (slow ? f.dashCd > 0 : Math.random() < 0.7) ? 'hit' : 'dash' }
      }
    }
    if (!ai.react) return
    ai.react.t -= dt
    // Réflexe trop ancien (il était occupé) : abandonné
    if (ai.react.t < -0.6) ai.react = null
    if (!ai.react || ai.react.t > 0 || f.state !== 'idle') return
    const act = ai.react.act
    ai.react = null
    if (act === 'guard') ai.guardT = Math.max(ai.guardT, rand(0.35, 0.6))
    else if (act === 'hit') {
      // Riposte : son coup de base le plus rapide, premier coup d'un combo qu'il poursuit selon son niveau
      ai.guardT = 0
      const side: Side = kit.moves[kit.L].hits[0].at <= kit.moves[kit.R].hits[0].at ? 'L' : 'R'
      const follow = kit.combos.filter((c) => c.seq[0] === side)
      this.press(f, side)
      ai.seq = follow.length && Math.random() < lvl.combo ? follow[Math.floor(Math.random() * follow.length)].seq.slice(1) : []
    } else if (f.dashCd <= 0) {
      // Esquive en reculant de biais
      const near = this.nearestEnemy(f)
      if (!near) return
      const dx = (near.f.x - f.x) / (near.d || 1)
      const dz = (near.f.z - f.z) / (near.d || 1)
      ai.guardT = 0
      this.tryDash(f, -dx * 0.7 - dz * ai.strafe * 0.7, -dz * 0.7 + dx * ai.strafe * 0.7)
    }
  }

  private runAI(f: Fighter, dt: number) {
    const ai = f.ai
    const lvl = BOT_LEVELS[f.bot ?? 'normal']
    ai.guardT = Math.max(0, ai.guardT - dt)
    this.botReflexes(f, dt)
    // Suite décidée : appui suivant dès que la touche du coup en cours est comptée
    if (ai.seq.length) {
      if (f.state === 'move' && f.move) {
        if (!f.buf.length && f.chain.length && f.hitIdx >= f.move.hits.length) this.press(f, ai.seq.shift() as Side)
      } else if (f.state === 'idle' && f.chainT > 0) {
        if (!f.buf.length) this.press(f, ai.seq.shift() as Side)
      } else ai.seq = []
    }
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

    // Distance de travail du style : juste dans la portée de ses coups de base
    const kit = KITS[f.char]
    const reach = (m: MoveDef) => m.range + m.lunge * 0.8 - 0.12
    const work = Math.max(1.12, Math.min(kit.moves[kit.L].range, kit.moves[kit.R].range) - 0.3)
    const special = kit.moves[kit.special]
    const r = Math.random() / lvl.attack
    // Spéciale prête et à portée : c'est le moment
    if (ai.guardT <= 0 && f.cds[2] <= 0 && f.stamina > special.stamina + 12 && d <= reach(special) && r < 0.3) {
      this.press(f, 'SP')
      return
    }
    if (d > work + 0.12) {
      ai.mx = dx + -dz * ai.strafe * 0.35
      ai.mz = dz + dx * ai.strafe * 0.35
      // De loin : une technique longue (coup de pied, coup sauté) pour entrer
      if (ai.guardT <= 0 && r < 0.12) {
        const far = ([0, 1] as const).filter((k) => f.cds[k] <= 0 && f.stamina > kit.moves[kit.tech[k]].stamina + 10 && d <= reach(kit.moves[kit.tech[k]]))
        if (far.length) this.press(f, far[Math.floor(Math.random() * far.length)] === 0 ? 'T1' : 'T2')
      }
    } else {
      ai.mx = -dz * ai.strafe * 0.45
      ai.mz = dx * ai.strafe * 0.45
      if (ai.guardT <= 0 && f.state === 'idle') {
        // Un bot facile attaque moins souvent et finit rarement ses suites, un bot fort l'inverse
        if (r < 0.34) {
          const combo = kit.combos[Math.floor(Math.random() * kit.combos.length)]
          if (d <= reach(kit.moves[combo.moves[0]])) {
            this.press(f, combo.seq[0])
            ai.seq = Math.random() < lvl.combo ? combo.seq.slice(1) : []
          }
        } else if (r < 0.5 && f.stamina > 30) {
          const ok = ([0, 1] as const).filter((k) => f.cds[k] <= 0 && d <= reach(kit.moves[kit.tech[k]]))
          if (ok.length) this.press(f, ok[Math.floor(Math.random() * ok.length)] === 0 ? 'T1' : 'T2')
        } else if (r < 0.62) ai.guardT = rand(0.3, 0.6)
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
      // Un titre sans prétendant (aucun combo de 3 touches, par exemple) n'est pas décerné
      titles: TITLES.flatMap(([label, score]) => {
        const best = present.reduce<Fighter | null>((top, f) => (Number.isFinite(score(f.stats)) && (!top || score(f.stats) > score(top.stats)) ? f : top), null)
        return best ? [{ label, slot: best.slot }] : []
      }),
    }
  }

  snapshot() {
    const train: TrainSnapshot | undefined = this.training
      ? { diff: this.trainDiff, slow: this.slowDash, combo: this.trainLog, hits: this.trainStats.hits, dodges: this.trainStats.dodges }
      : undefined
    return {
      phase: this.phase,
      round: this.round,
      time: this.time,
      train,
      players: this.fighters.map((f) => ({
        slot: f.slot,
        bot: f.bot ?? undefined,
        dummy: f.dummy || undefined,
        dash: Math.round((f.dashCd / f.mods.dashCooldown) * 100) / 100,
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
        cd: cdSnapshot(f),
        combo: f.combo,
      })),
    }
  }
}
