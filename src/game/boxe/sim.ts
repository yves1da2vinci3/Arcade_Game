/**
 * Simulation de Boxe Royale (autorité côté TV).
 * Tourne hors de React : le rendu 3D lit l'état à chaque frame, le HUD le lit ~10 fois par seconde.
 * Seuls les bots (ajoutés par l'hôte) sont pilotés par l'IA ; un joueur qui ne touche à rien reste immobile.
 */
import { BOT_LEVELS, PLAYER_PRESETS, type BotLevel } from '../config'
import { BONUS_INFO, RULES, type BonusType } from './config'
import { ACTION_IDS, CLIP_AT, FRAME, KITS, buttonMove, chainMove, clipP, type ActionId, type ComboDef, type MoveDef, type MoveKind, type Side } from './kits'
import { CHARACTERS, defaultCharacters, type CharacterId, type CharacterMods } from './characters'
import { slamVictim } from './slam'
import type { MatchResult, TrainDiff, TrainSnapshot } from '../../net/protocol'
import { rand } from '../math'

/**
 * move : coup en cours (`Fighter.move`). hit : touché, sans défense le temps de `stunFor`.
 * down : au tapis après un balayage. stun : étourdi, à bout d'endurance.
 * grab : saisie (démarrage, ratée, ou projection si `grabbed` ≥ 0). held : saisi par `heldBy`.
 */
export type FighterState = 'idle' | 'move' | 'dash' | 'stun' | 'hit' | 'down' | 'ko' | 'grab' | 'held'
/** Zone touchée : choisit l'animation du coup encaissé. `lourd` : gros choc ou rebond dans les cordes. */
export type HitZone = 'tete' | 'corps' | 'jambe' | 'lourd'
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
  /** Touche en cours : temps pendant lequel elle cherche encore une cible (fenêtre active du coup). */
  seek: number
  /** Le coup en cours a rencontré quelqu'un (porté, bloqué ou dévié) ; sinon il finit dans le vide. */
  met: boolean
  /** Récupération réelle du coup en cours (s) : celle du kit, allongée dans le vide ou en garde. */
  recover: number
  /** Coup bloqué à l'instant : figé dans sa garde ce temps-là. */
  blockStun: number
  /** Martelage : dernier coup de base lancé à froid, temps écoulé depuis, et répétitions sans toucher. */
  mashId: string
  mashT: number
  mash: number
  /** Coup en poursuite (MoveDef.chase) lancé à portée : il rattrape sa cible jusqu'à la première touche. */
  chase: boolean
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
  /** Arrêt à l'impact : le boxeur est figé (minuteurs compris) pendant ce temps. */
  freeze: number
  /** Dernier coup reçu : zone, côté du membre qui a frappé, et numéro (relance l'animation à chaque touche). */
  hitZone: HitZone
  hitSide: Side
  hitSeq: number
  /** Temps depuis le dernier coup bloqué (recul de la garde, lu par le rendu). */
  blockT: number
  /** Temps depuis la dernière parade réussie (`mods.parry`, geste lu par le rendu). */
  parryT: number
  /** Saisie : victime tenue (-1 : démarrage ou prise ratée), direction de la projection, recharge. */
  grabbed: number
  grabDir: number
  grabCd: number
  heldBy: number
  /** Rebond dans les cordes : temps écoulé (-1 hors cordes), normale sortante, et déjà servi dans ce combo. */
  ropeT: number
  ropeX: number
  ropeZ: number
  ropeUsed: boolean
  /** Touches et dégâts du combo, gardés après sa fin : la suite après un rebond dans les cordes reprend le compte. */
  comboLast: number
  comboDmg: number
  /** Esquive en cours pas encore récompensée (une esquive parfaite au plus par esquive), et son point de départ. */
  dodgeFresh: boolean
  dashFromX: number
  dashFromZ: number
  /** Saisie ou esquive demandée pendant un coup : part dès que possible. */
  dashBuf: { x: number; z: number; left: number } | null
  grabBuf: number
  /** Temps depuis l'appui et depuis le relâcher de la garde (manette) ; l'appui peut donner une garde parfaite. */
  guardIn: number
  guardOut: number
  guardFresh: boolean
  /** Durée au tapis (relevé rapide : plus courte). */
  downFor: number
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
    /** Coup adverse raté déjà jugé (punir ou non) : on ne tire qu'une fois. */
    judged: boolean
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
    /** Bot saisi : instant où il tente de se dégager (-1 : il subit). */
    techAt: number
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
      /** Secousse de la caméra réglée pour cette touche (0 à 1). */
      shake?: number
      char: CharacterId
      kind: MoveKind
      color: string
      special: boolean
      /** Touches d'affilée de l'attaquant, celle-ci comprise (0 si bloquée). */
      combo: number
      word?: string
      /** Direction du coup (repère du ring), pour orienter les étincelles. */
      nx: number
      nz: number
      /** Garde parfaite : éclat net, aucun dégât. */
      perfect?: boolean
    }
  /** Touches d'affilée (à partir de 2) et dégâts cumulés. `name` : le coup termine un combo du perso. */
  | { type: 'combo'; who: number; target: number; count: number; dmg: number; name?: string }
  /** Lancement d'une spéciale : le combat s'arrête un instant. */
  | { type: 'super'; who: number; stop: number }
  /** Saisie : prise réussie, puis dégagement. La projection passe par un événement `hit`. */
  | { type: 'grab'; who: number; target: number }
  | { type: 'tech'; who: number; target: number; x: number; z: number }
  /** Cible projetée dans les cordes : point d'impact et normale sortante. */
  | { type: 'ropes'; who: number; by: number; x: number; z: number; nx: number; nz: number }
  | { type: 'swing'; who: number; strong: boolean; kind: MoveKind }
  | { type: 'dash'; who: number }
  /**
   * Riposte (perk `dashCounter` / `counterBonus`) : fenêtre ouverte à la fin d'une esquive (`landed` faux),
   * ou coup de riposte majoré qui porte (`landed` vrai).
   */
  | { type: 'riposte'; who: number; landed: boolean; bonus?: number }
  /** Un coup passe dans le vide grâce à `who`. `perfect` : esquive au bon moment (riposte ouverte). */
  | { type: 'dodged'; who: number; perfect?: boolean }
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
const entranceTimeFor = (n: number) => (n <= 2 ? ENTRANCE_TIME : n <= 4 ? 4.8 : 4)
/** Écran « VS » (ou « Mêlée générale ») après la dernière entrée. */
const VERSUS_TIME = 1.6

/** Après la fin d'un coup de base : temps pour appuyer et prolonger la suite. */
const CHAIN_WINDOW = 0.28
/** Étourdissement minimal d'un coup porté (s), avant contre et punition. */
const HIT_STUN_MIN = 14 * FRAME
/** Recul d'un coup bloqué (fraction du recul du coup) : un marteleur finit hors de portée. */
const BLOCK_PUSH = 0.5
/** Coup bloqué : le défenseur reste figé au moins ce temps dans sa garde (s). */
const BLOCK_STUN_MIN = 4 * FRAME
/** Coup dans le vide : récupération allongée (coup lourd : davantage), c'est le moment de le punir. */
const WHIFF = 1.35
const WHIFF_HEAVY = 1.5
/** Même coup de base relancé à froid sans toucher : à partir du 3e, il part plus tard et coûte plus cher. */
const MASH = { window: 1, from: 2, lag: 3 * FRAME, stamina: 1.5 }
/** Après la touche : délai avant de pouvoir enchaîner le coup suivant de la suite. */
const CANCEL_DELAY = 0.07
/** Durée de vie d'un appui mis en attente : pour prolonger une suite qui touche, sinon à froid. */
const BUFFER = 0.3
const BUFFER_COLD = 0.12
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
/** Poursuite (MoveDef.chase) : au contact à cette part du temps qui précède la première touche, vitesse bornée (m/s). */
const CHASE_END = 0.8
const CHASE_SPEED = 4.5
/** Distance minimale entre deux corps pendant un coup au corps-à-corps (`MoveDef.close`, jusqu'à la fin du geste), sinon Infinity. */
const clinchGap = (f: Fighter) => (f.state === 'move' && f.move?.close !== undefined ? f.move.close : Infinity)
/** Écart demandé par un coup dont le buste plonge (`MoveDef.gap`) : il s'ouvre pendant le démarrage, se referme au retour. */
const diveGap = (f: Fighter) => {
  const m = f.state === 'move' ? f.move : null
  if (!m?.gap) return 0
  const base = RULES.bodyRadius * 2
  const end = m.hits[m.hits.length - 1].at
  const k = f.stateT < m.hits[0].at ? f.stateT / m.hits[0].at : 1 - (f.stateT - end) / Math.max(f.recover, FRAME)
  return base + (m.gap - base) * Math.max(0, Math.min(1, k))
}
/** Marche titubante : la vitesse oscille de 0,8× à 1,2× sur cette période (s). */
const STAGGER_PERIOD = 0.8
const STAGGER_AMP = 0.2
/** Piège de l'ivrogne : fenêtre d'annulation de GAUCHE vers DROITE, en avancement du coup. */
const TRAP_FROM = 0.6
const TRAP_TO = 0.85

/** Penché du tangage à l'horloge `t` : 1 = buste en arrière (esquive), -1 = buste en avant. */
const swayLean = (t: number) => Math.sin((2 * Math.PI * t) / DRUNK_PERIOD)

/** Secondes en images de jeu. */
const frames = (t: number) => Math.round(t / FRAME)


/** Bonus de la fenêtre de riposte : celui du perso, ou le minimum commun (garde et esquive parfaites). */
const riposteOf = (f: Fighter) => Math.max(RULES.riposte.bonus, f.mods.counterBonus)
/** Ralenti de l'esquive parfaite (duel) : durée réelle et vitesse. */
const DODGE_SLOW = { time: 0.28, scale: 0.45 }
const KO_SLOW = { time: 0.9, scale: 0.3 }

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
    recovery: jab.recovery * 2,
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
  private slowScale = KO_SLOW.scale
  /** Lancement d'une spéciale : temps d'arrêt restant (secondes réelles) et lanceur. */
  superT = 0
  superWho = -1
  roundWinner = -1
  matchWinner = -1
  /** Arrêt sur image général, au K.O. (secondes réelles restantes). Les autres coups : `Fighter.freeze`. */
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
  /** Temps du dernier coup porté ou bloqué sur le patin. */
  trainFrames: TrainSnapshot['frames'] | null = null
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
      chase: false,
      seek: 0,
      met: false,
      recover: 0,
      blockStun: 0,
      mashId: '',
      mashT: 9,
      mash: 0,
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
      freeze: 0,
      hitZone: 'corps',
      hitSide: 'R',
      hitSeq: 0,
      blockT: 9,
      parryT: 9,
      grabbed: -1,
      grabDir: 0,
      grabCd: 0,
      heldBy: -1,
      ropeT: -1,
      ropeX: 0,
      ropeZ: 0,
      ropeUsed: false,
      comboLast: 0,
      comboDmg: 0,
      dodgeFresh: false,
      dashFromX: 0,
      dashFromZ: 0,
      dashBuf: null,
      grabBuf: 0,
      guardIn: 9,
      guardOut: 9,
      guardFresh: false,
      downFor: DOWN_TIME,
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
      ai: { think: 0, mx: 0, mz: 0, guardT: 0, judged: false, strafe: 1, seq: [], prev: 'idle', hold: false, blocked: 0, react: null, wanderT: 0, wx: 0, wz: 0, jabT: 2, dodgeT: 0, techAt: -1 },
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
      f.chainT = f.combo = f.comboMoves = f.comboLast = f.comboDmg = 0
      f.freeze = f.grabCd = f.grabBuf = 0
      f.grabbed = f.heldBy = f.ropeT = -1
      f.ropeUsed = f.dodgeFresh = f.guardFresh = false
      f.dashBuf = null
      f.ai.seq = []
      f.ai.react = null
      f.ai.hold = false
      f.ai.guardT = 0
    })
    this.superT = 0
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
      if (f.state !== 'idle' && f.state !== 'move' && f.state !== 'dash') this.setState(f, 'idle')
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
   * Le patin ne cherche pas à gagner : immobile (Statue), va-et-vient latéral (Balancier), marche irrégulière
   * avec un jab télégraphié de temps en temps (Cible vive), ou garde levée en permanence (En garde : saisie).
   */
  private runDummy(f: Fighter, dt: number) {
    const ai = f.ai
    ai.guardT = Math.max(0, ai.guardT - dt)
    ai.dodgeT = Math.max(0, ai.dodgeT - dt)
    const tgt = this.trainTarget(f)
    if (tgt && this.trainDiff === 'garde') {
      ai.guardT = 0.2
      f.stamina = RULES.stamina
    }
    if (!tgt || this.trainDiff === 'statue' || this.trainDiff === 'garde') {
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

  /** Bouton SAISIE : saisir, ou se dégager quand on est saisi. */
  grab(i: number) {
    const f = this.fighters[i]
    if (!f || f.gone) return
    this.pressGrab(f)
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
    f.blockStun = 0
    if (s !== 'grab') f.grabbed = -1
    if (s !== 'held') f.heldBy = -1
    if (s !== 'hit') f.ropeT = -1
    // Libre ou au tapis : la prochaine poussée peut de nouveau l'envoyer dans les cordes
    if (s !== 'hit' && s !== 'held') f.ropeUsed = false
    if (s === 'down') f.downFor = DOWN_TIME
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
    // Suite en train de toucher : on peut la taper d'un trait. À froid : un seul appui, bref (marteler ne sert à rien)
    const linking = f.chain.length > 0 && (f.state === 'move' ? f.landed || f.hitIdx < (f.move?.hits.length ?? 0) : f.chainT > 0)
    if (f.buf.length < (linking ? 3 : 1)) f.buf.push({ a, left: linking ? BUFFER : BUFFER_COLD })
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
        const p = clipP(m, f.stateT, f.recover)
        if (p < TRAP_FROM || p > TRAP_TO || f.stamina < trap.stamina) return false
        this.startMove(f, trap, [...f.chain, a], null)
        return true
      }
      if (!m || !basic || !f.chain.length || f.hitIdx < m.hits.length || !f.landed) return false
      if (f.stateT < m.hits[m.hits.length - 1].at + CANCEL_DELAY) return false
      const next = chainMove(kit, f.chain, a)
      if (!next || f.stamina < next.move.stamina) return false
      this.startMove(f, next.move, [...f.chain, a], next.combo)
      return true
    }
    if (f.state !== 'idle' || f.blockStun > 0) return false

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
    f.seek = 0
    f.met = false
    f.recover = m.recovery
    // Martelage : le même coup de base, relancé à froid sans avoir touché
    if (chain.length === 1) {
      f.mash = f.mashId === m.id && f.mashT < MASH.window ? f.mash + 1 : 0
      f.mashId = m.id
    } else f.mash = 0
    f.mashT = 0
    const heavyHand = f.mash >= MASH.from
    if (heavyHand) f.stateT = -MASH.lag
    f.stamina = Math.max(0.5, f.stamina - m.stamina * (heavyHand ? MASH.stamina : 1))
    if (chain.length) f.basicCd = m.cooldown
    const near = this.faceNearest(f, m.range + 1.2)
    f.lunge = m.lunge
    f.chase = false
    if (chain.length === 1) {
      // Nouvelle suite : la cible encore sonnée par ce boxeur redevient libre. Marteler le premier coup
      // ne l'enferme pas : elle a le temps du démarrage du coup pour se mettre en garde ou esquiver.
      // Exception : le rebond dans les cordes, qui offre justement ce coup.
      for (const t of this.fighters) {
        if (t.state === 'hit' && t.stunBy === f.idx && t.ropeT < 0) t.stunFor = Math.min(t.stunFor, t.stateT)
      }
    }
    if (m.special) {
      // Mise en scène : le combat s'arrête, puis reprend. L'adversaire peut encore réagir
      const stop = RULES.superStop[this.standing() <= 2 ? 0 : 1]
      this.superT = stop
      this.superWho = f.idx
      this.emit({ type: 'super', who: f.idx, stop })
    }
    // Corps-à-corps : l'élan amène l'attaquant à la distance du clip (au plus 0,9 m de plus que l'élan prévu)
    if (m.close !== undefined && near && near.d < m.range + m.lunge + 0.3) f.lunge = Math.max(0, Math.min(m.lunge + 0.9, near.d - m.close))
    // Poursuite : la distance à couvrir est recalculée à chaque pas, l'élan fixe ne sert que si la cible est trop loin
    if (m.chase && near && near.d < m.range + m.lunge + 0.3) {
      f.chase = true
      f.lunge = 0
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
      // Garde parfaite : il attend le dernier moment, si le coup lui en laisse le temps
      if (m.hits[0].at > lvl.react + 0.05 && Math.random() < lvl.perfect) {
        t.ai.guardT = 0
        t.ai.react = { t: m.hits[0].at - rand(0.04, 0.13), act: 'guard' }
        continue
      }
      if (Math.random() < lvl.defense * 0.5) t.ai.react = { t: lvl.react, act: Math.random() < 0.25 ? 'dash' : 'guard' }
    }
  }

  private tryDash(f: Fighter, mx: number, mz: number) {
    if (this.phase !== 'fight' || f.dashCd > (f.state === 'idle' ? 0 : RULES.dash.buffer)) return
    if (f.state !== 'idle' || f.blockStun > 0) {
      // Demandée pendant un coup : elle attend un instant la fin du geste
      if (f.state === 'move' || f.blockStun > 0) f.dashBuf = { x: mx, z: mz, left: RULES.dash.buffer }
      return
    }
    f.dashBuf = null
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
    f.dodgeFresh = true
    f.dashFromX = f.x
    f.dashFromZ = f.z
    f.invuln = RULES.dash.invuln / (this.slowDash ? SLOW_DASH : 1)
    f.dashCd = f.mods.dashCooldown
    this.emit({ type: 'dash', who: f.idx })
  }

  // ───────────────────────── Saisie ─────────────────────────

  /** Boxeurs encore debout. */
  private standing() {
    return this.fighters.filter((f) => !f.gone && f.state !== 'ko').length
  }

  private pressGrab(f: Fighter) {
    if (this.phase !== 'fight') return
    // Saisi : même bouton pour se dégager, dans les premiers instants
    if (f.state === 'held') {
      const by = this.fighters[f.heldBy]
      if (by && by.state === 'grab' && by.stateT <= RULES.grab.tech) this.techGrab(by, f)
      return
    }
    if (f.state === 'move' || f.state === 'dash' || f.blockStun > 0) {
      f.grabBuf = RULES.dash.buffer
      return
    }
    if (f.state !== 'idle' || f.grabCd > 0 || f.stamina < RULES.grab.stamina) return
    f.grabBuf = 0
    this.setState(f, 'grab')
    f.grabCd = RULES.grab.cooldown
    f.stamina -= RULES.grab.stamina
    this.faceNearest(f, RULES.grab.range + 1)
    this.emit({ type: 'swing', who: f.idx, strong: false, kind: 'knee' })
  }

  /** Dégagement : les deux boxeurs se repoussent, personne n'est blessé. */
  private techGrab(a: Fighter, b: Fighter) {
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const nx = (b.x - a.x) / d
    const nz = (b.z - a.z) / d
    for (const [f, k] of [[a, -1], [b, 1]] as const) {
      this.setState(f, 'hit')
      f.stunBy = -1
      f.stunFor = 0.28
      f.hitZone = 'corps'
      f.hitSeq += 1
      f.vx = nx * k * 5
      f.vz = nz * k * 5
      f.invuln = 0.3
    }
    this.emit({ type: 'tech', who: b.idx, target: a.idx, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
  }

  /** Saisie en cours : démarrage (un pas en avant), prise, puis projection dans la direction du joystick. */
  private updateGrab(f: Fighter, dt: number, mx: number, mz: number) {
    const g = RULES.grab
    if (f.grabbed < 0) {
      const before = f.stateT - dt
      if (f.stateT < g.startup) {
        f.x += Math.sin(f.facing) * (g.step / g.startup) * dt
        f.z += Math.cos(f.facing) * (g.step / g.startup) * dt
        return
      }
      if (before < g.startup) {
        const t = this.grabTarget(f)
        if (t?.state === 'grab') return this.techGrab(f, t)
        if (t) {
          this.setState(t, 'held')
          t.vx = t.vz = f.vx = f.vz = 0
          t.heldBy = f.idx
          t.ai.techAt = t.bot && Math.random() < BOT_LEVELS[t.bot].tech ? rand(0.1, g.tech - 0.02) : -1
          f.grabbed = t.idx
          f.grabDir = f.facing
          f.stateT = 0
          this.emit({ type: 'grab', who: f.idx, target: t.idx })
          return
        }
      }
      if (f.stateT >= g.startup + g.whiff) this.setState(f, 'idle')
      return
    }
    const t = this.fighters[f.grabbed]
    if (f.stateT < g.slam) {
      // Direction de la projection : le joystick après la fenêtre de dégagement, sinon droit devant
      if (f.stateT > g.tech && Math.hypot(mx, mz) > 0.4) f.grabDir = Math.atan2(mx, mz)
      f.facing = angleLerp(f.facing, f.grabDir, 1 - Math.exp(-9 * dt))
      if (t?.state === 'held') {
        t.x = f.x + Math.sin(f.facing) * g.hold
        t.z = f.z + Math.cos(f.facing) * g.hold
        t.facing = f.facing + Math.PI
      }
    } else if (t?.state === 'held') this.slam(f, t)
    if (f.stateT >= g.end) this.setState(f, 'idle')
  }

  /** Adversaire saisissable : à portée, devant, au repos, en garde ou en fin de coup raté. */
  private grabTarget(f: Fighter) {
    let best: Fighter | null = null
    let bestD: number = RULES.grab.range
    for (const t of this.fighters) {
      if (t === f || t.invuln > 0) continue
      const open = t.state === 'idle' || (t.state === 'grab' && t.grabbed < 0) || (t.state === 'move' && !!t.move && t.hitIdx >= t.move.hits.length && !t.landed)
      if (!open) continue
      const dx = t.x - f.x
      const dz = t.z - f.z
      const d = Math.hypot(dx, dz)
      if (d > bestD || (dx * Math.sin(f.facing) + dz * Math.cos(f.facing)) / (d || 1) < 0.5) continue
      best = t
      bestD = d
    }
    return best
  }

  /**
   * Body slam : la victime touche le tapis derrière la position de départ du lanceur (passée par-dessus son épaule,
   * slam.ts), couchée sur le côté. Le lanceur a pivoté avec elle (`RULES.grab.turn`, comme son animation).
   */
  private slam(f: Fighter, t: Fighter) {
    const land = slamVictim(f, t, 1)
    const d = Math.hypot(land.x - f.x, land.z - f.z) || 1
    const nx = (land.x - f.x) / d
    const nz = (land.z - f.z) / d
    const dmg = Math.round(RULES.grab.dmg * f.mods.dmg * (f.power > 0 ? 2 : 1))
    this.setState(t, 'down')
    t.invuln = DOWN_TIME + 0.25
    t.x = land.x
    t.z = land.z
    t.facing = land.facing
    t.vx = t.vz = f.vx = f.vz = 0
    f.facing += RULES.grab.turn
    t.hp = Math.max(0, t.hp - dmg)
    t.flash = 0.16
    f.stats.dealt += dmg
    t.stats.taken += dmg
    f.freeze = t.freeze = RULES.freeze.heavy
    this.emit({
      type: 'hit',
      x: t.x,
      y: 0.3,
      z: t.z,
      attacker: f.idx,
      target: t.idx,
      strong: true,
      blocked: false,
      dmg,
      char: f.char,
      kind: 'knee',
      color: CHARACTERS[f.char].accent,
      special: false,
      combo: 1,
      word: 'PROJETÉ !',
      nx,
      nz,
    })
    if (t.hp <= 0) this.knockOut(t, f, nx, nz)
  }

  private knockOut(t: Fighter, by: Fighter, nx: number, nz: number) {
    this.setState(t, 'ko')
    t.vx += nx * 4
    t.vz += nz * 4
    by.stats.kos += 1
    this.hitStopT = Math.max(this.hitStopT, RULES.freeze.big)
    this.slowDown(KO_SLOW)
    this.emit({ type: 'ko', target: t.idx, by: by.idx })
  }

  private slowDown(s: { time: number; scale: number }) {
    this.slowMoT = s.time
    this.slowScale = s.scale
  }

  // ───────────────────────── Cordes ─────────────────────────

  /**
   * Cible poussée fort contre le bord : elle s'enfonce dans les cordes puis repart vers le centre, sonnée. Une seule
   * fois par combo ; l'attaquant a droit à un coup de plus (le compteur reprend où il en était).
   */
  private hitRopes(f: Fighter, nx: number, nz: number) {
    f.ropeUsed = true
    f.ropeT = 0
    f.ropeX = nx
    f.ropeZ = nz
    f.vx = f.vz = 0
    f.stateT = 0
    f.stunFor = RULES.rope.inT + RULES.rope.stun
    f.invuln = 0
    f.hitZone = 'lourd'
    f.hitSeq += 1
    const att = this.fighters[f.stunBy]
    if (att) {
      att.combo = att.comboLast
      att.comboMoves = MAX_COMBO_MOVES - 1
      att.comboTarget = f.idx
      // Bot : il suit, selon son niveau
      if (att.bot && Math.random() < BOT_LEVELS[att.bot].combo) att.ai.react = { t: RULES.rope.inT + 0.12, act: 'hit' }
    }
    this.emit({ type: 'ropes', who: f.idx, by: f.stunBy, x: f.x, z: f.z, nx, nz })
  }

  // ───────────────────────── Boucle ─────────────────────────

  step(rawDt: number) {
    // Lancement d'une spéciale : tout s'arrête, sauf les appuis
    if (this.superT > 0) {
      this.superT -= rawDt
      this.clock += rawDt
      return
    }
    let dt = Math.min(rawDt, 1 / 20) * this.timeScale
    if (this.hitStopT > 0) {
      this.hitStopT -= rawDt
      dt *= 0.06
    }
    this.clock += rawDt
    if (this.slowMoT > 0) {
      this.slowMoT -= rawDt
      this.timeScale = this.slowMoT > 0 ? this.slowScale : 1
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

  /** Appui et relâcher de la garde : un appui franc (garde baissée depuis un moment) peut donner une garde parfaite. */
  private trackGuard(f: Fighter, held: boolean, dt: number) {
    if (!held) {
      f.guardOut += dt
      f.guardIn = 9
    } else if (f.guardOut > 0) {
      f.guardFresh = f.guardOut >= RULES.perfect.rearm
      f.guardOut = f.guardIn = 0
    } else f.guardIn += dt
  }

  /** Pas de simulation en cours (s). */
  private stepDt = 0

  private updateFighter(f: Fighter, dt: number) {
    this.stepDt = dt
    const human = !f.bot && !f.dummy
    f.blockT += dt
    f.parryT += dt
    if (f.freeze > 0) {
      // Arrêt à l'impact : tout est suspendu, sauf la lecture de la garde
      f.freeze -= dt
      this.trackGuard(f, human ? f.input.guard : f.ai.guardT > 0, dt)
      return
    }
    f.flash = Math.max(0, f.flash - dt)
    f.vx *= Math.exp(-6 * dt)
    f.vz *= Math.exp(-6 * dt)
    f.x += f.vx * dt
    f.z += f.vz * dt
    if (f.ropeT >= 0) {
      const r = RULES.rope
      const before = f.ropeT
      f.ropeT += dt
      if (f.ropeT < r.inT) {
        const at = RULES.ringHalf + r.depth * Math.sin((Math.PI * f.ropeT) / r.inT)
        if (f.ropeX) f.x = f.ropeX * at
        else f.z = f.ropeZ * at
      } else if (before < r.inT) {
        // Relâché au bord exact : la limite du ring ne casse pas l'élan du retour
        if (f.ropeX) f.x = f.ropeX * RULES.ringHalf
        else f.z = f.ropeZ * RULES.ringHalf
        f.vx = -f.ropeX * r.back
        f.vz = -f.ropeZ * r.back
      }
    } else if (f.state === 'hit' && !f.ropeUsed && f.stunBy >= 0) {
      const h = RULES.ringHalf
      const ox = Math.abs(f.x) > h ? f.vx * Math.sign(f.x) : 0
      const oz = Math.abs(f.z) > h ? f.vz * Math.sign(f.z) : 0
      if (Math.max(ox, oz) > RULES.rope.min) this.hitRopes(f, ox >= oz ? Math.sign(f.x) : 0, ox >= oz ? 0 : Math.sign(f.z))
    }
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
    f.grabCd = Math.max(0, f.grabCd - dt)
    for (let k = 0; k < 3; k++) f.cds[k] = Math.max(0, f.cds[k] - dt)
    f.slowT = Math.max(0, f.slowT - dt)
    f.dashCd = Math.max(0, f.dashCd - dt)
    f.invuln = Math.max(0, f.invuln - dt)
    if (f.invuln <= 0) f.dodgeFresh = false
    f.counterT = Math.max(0, f.counterT - dt)
    f.swayT += dt
    f.power = Math.max(0, f.power - dt)
    f.speed = Math.max(0, f.speed - dt)
    f.stateT += dt
    f.blockStun = Math.max(0, f.blockStun - dt)
    f.mashT += dt

    if (f.dummy) {
      if (this.phase === 'fight') this.runDummy(f, dt)
    } else if (!human && this.phase === 'fight') this.runAI(f, dt)
    const inp = human ? f.input : { mx: f.ai.mx, mz: f.ai.mz, guard: f.ai.guardT > 0 }
    const active = this.phase === 'fight'
    this.trackGuard(f, inp.guard, dt)

    // Esquive ou saisie demandée pendant un coup : jouée dès que le boxeur est libre
    if (f.dashBuf) {
      const b = f.dashBuf
      b.left -= dt
      if (f.state === 'idle') this.tryDash(f, b.x, b.z)
      if (b.left <= 0) f.dashBuf = null
    }
    if (f.grabBuf > 0) {
      f.grabBuf -= dt
      if (f.state === 'idle') this.pressGrab(f)
    }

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
            const keep = m.close ?? m.range - TRACK_MARGIN
            if ((f.landed || f.chase) && near.d > keep) {
              // En poursuite, avant la première touche : allure qui amène au contact juste à temps
              const left = f.chase ? first * CHASE_END - f.stateT : 0
              const speed = left > dt ? Math.min(CHASE_SPEED, (near.d - keep) / left) : TRACK_SPEED
              const step = Math.min(speed * dt, near.d - keep)
              f.x += ((near.f.x - f.x) / near.d) * step
              f.z += ((near.f.z - f.z) / near.d) * step
            }
          }
        }
        if (f.lunge > 0 && f.stateT > 0 && f.stateT < first) {
          const step = (f.lunge / first) * dt
          f.x += Math.sin(f.facing) * step
          f.z += Math.cos(f.facing) * step
        }
        while (f.state === 'move' && f.hitIdx < m.hits.length && f.stateT >= m.hits[f.hitIdx].at) {
          const i = f.hitIdx
          const next = m.hits[i + 1]?.at ?? Infinity
          f.hitIdx += 1
          if (this.resolveHit(f, m, i)) {
            f.seek = 0
            f.met = true
            continue
          }
          // Personne à cet instant : la touche cherche encore pendant la fenêtre active
          f.seek += dt
          if (f.seek < m.active && f.stateT + dt < next) {
            f.hitIdx = i
            break
          }
          f.seek = 0
          // Dernière touche, et rien rencontré : le geste finit dans le vide, plus long, et la suite est perdue
          if (f.hitIdx >= m.hits.length && !f.met) {
            f.recover = m.recovery * (m.heavy ? WHIFF_HEAVY : WHIFF)
            f.chain = []
            f.buf = []
          }
        }
        // Coup dévié ou retourné en projection : le geste est interrompu
        if (f.state !== 'move') break
        if (f.stateT >= m.hits[m.hits.length - 1].at + f.recover) {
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
        // Relevé rapide : garde appuyée (pas déjà tenue) en touchant le sol
        if (f.guardIn <= f.stateT && f.stateT - f.guardIn <= RULES.quickRise.press) f.downFor = RULES.quickRise.time
        if (f.stateT >= f.downFor) {
          this.setState(f, 'idle')
          f.invuln = 0.25
        }
        break
      case 'grab':
        this.updateGrab(f, dt, inp.mx, inp.mz)
        break
      case 'held': {
        const by = this.fighters[f.heldBy]
        // Lanceur frappé, parti ou K.O. : la victime est libérée
        if (!by || by.state !== 'grab' || by.grabbed !== f.idx) {
          this.setState(f, 'idle')
          f.invuln = 0.35
        } else if (f.ai.techAt >= 0 && by.stateT >= f.ai.techAt) this.techGrab(by, f)
        break
      }
    }

    // Garde
    f.guard = active && (inp.guard || f.blockStun > 0) && f.state === 'idle' && f.stamina > 0
    f.guardHeld = f.guard ? f.guardHeld + dt : 0
    if (f.guard) f.stamina -= RULES.guard.drainPerSec * dt
    else if (f.state === 'idle') f.stamina = Math.min(RULES.stamina, f.stamina + RULES.staminaRegen * f.mods.staminaRegen * dt)

    if (f.stamina <= 0 && f.state !== 'stun' && f.state !== 'down') {
      f.stamina = 0
      this.setState(f, 'stun')
      this.emit({ type: 'stun', who: f.idx })
    }

    // Déplacement
    const canMove = active && f.state === 'idle' && f.blockStun <= 0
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
    // Enfoncé dans les cordes : hors des limites le temps du rebond
    if (f.ropeT >= 0 && f.ropeT < RULES.rope.inT) return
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
      // Au tapis : on l'enjambe (la victime d'une projection tombe aux pieds du lanceur)
      if (a.state === 'ko' || a.state === 'held' || a.state === 'down') continue
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j]
        if (b.state === 'ko' || b.state === 'held' || b.state === 'down') continue
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz) || 0.0001
        // Corps-à-corps (MoveDef.close) : pendant le geste, l'attaquant colle sa cible
        const r = Math.min(Math.max(r2, diveGap(a), diveGap(b)), clinchGap(a), clinchGap(b))
        if (d < r) {
          const push = (r - d) / 2
          a.x -= (dx / d) * push
          a.z -= (dz / d) * push
          b.x += (dx / d) * push
          b.z += (dz / d) * push
        }
      }
    }
  }

  /**
   * Compte la touche `i` du coup `m` : cible la plus proche dans l'axe, garde, combo, recul, étourdissement.
   * Faux si elle n'a rencontré personne.
   */
  private resolveHit(att: Fighter, m: MoveDef, i: number): boolean {
    const h = m.hits[i]
    const height = h.fx?.h ?? m.height
    const last = i === m.hits.length - 1
    const fx = Math.sin(att.facing)
    const fz = Math.cos(att.facing)
    let target: Fighter | null = null
    let bestD = Infinity
    /** Cible dans l'axe et à portée, intouchable parce qu'elle esquive. */
    let dodger: Fighter | null = null
    const cone = Math.cos((m.arc * Math.PI) / 180)
    const reaches = (x: number, z: number) => {
      const dx = x - att.x
      const dz = z - att.z
      const d = Math.hypot(dx, dz)
      return d <= m.range && d >= 0.001 && (dx * fx + dz * fz) / d >= cone ? d : Infinity
    }
    for (const t of this.fighters) {
      if (t === att || t.state === 'ko' || t.state === 'down' || t.state === 'held') continue
      const d = reaches(t.x, t.z)
      if (t.invuln > 0) {
        // Le coup passe là où il est, ou là d'où il vient de partir : esquive parfaite
        if (t.dodgeFresh && (d < Infinity || reaches(t.dashFromX, t.dashFromZ) < Infinity)) dodger = t
        continue
      }
      if (d < bestD) {
        bestD = d
        target = t
      }
    }
    if (dodger) this.perfectDodge(dodger, att)
    if (!target) return false

    const t = target
    // Ivresse : penché en arrière, au repos et sans garde, le coup haut passe au-dessus (riposte ouverte)
    if (t.mods.sway && t.state === 'idle' && !t.guard && height >= SWAY_HIGH && !m.sweep && !m.special && swayLean(t.swayT) > SWAY_DODGE) {
      t.counterT = 0.5
      if (this.training && att.dummy) this.trainStats.dodges += 1
      this.emit({ type: 'dodged', who: t.idx })
      return true
    }
    // Esquiva (Zumbi) : en garde, accroupi au ras du sol (une fois descendu), le coup haut passe au-dessus
    if (t.mods.lowGuard && t.state === 'idle' && t.guard && t.guardHeld >= LOW_GUARD_DOWN && height >= SWAY_HIGH && !m.sweep && !m.special) {
      t.counterT = 0.5
      if (this.training && att.dummy) this.trainStats.dodges += 1
      this.emit({ type: 'dodged', who: t.idx })
      return true
    }
    // Posture de contre (Lotus, T1) : coup reçu dans la fenêtre de la posture = dévié puis retourné en projection
    const stance = t.state === 'move' ? t.move?.counter : undefined
    if (stance && t.move && !m.sweep && !m.special) {
      const p = clipP(t.move, t.stateT, t.recover)
      if (p >= stance[0] && p <= stance[1]) {
        this.parry(att, t, m, bestD, true)
        // Elle passe au renvoi des deux paumes : sa projection se voit (la touche qui suit frappe dans le vide)
        t.stateT = Math.max(t.stateT, (stance[1] / CLIP_AT[t.move.clip][0]) * t.move.hits[0].at)
        return true
      }
    }
    // Mains collantes : garde levée au bon moment, le coup est dévié (un balayage passe dessous)
    if (t.mods.parry && t.guard && t.guardHeld <= PARRY_WINDOW && !m.sweep) {
      this.parry(att, t, m, bestD)
      return true
    }
    // Garde parfaite : levée au tout dernier moment
    if (t.guard && t.guardFresh && t.guardIn <= RULES.perfect.window && !m.sweep) {
      this.perfectGuard(att, t, m, bestD)
      return true
    }
    let dmg = h.dmg * att.mods.dmg * (att.power > 0 ? 2 : 1)
    const firstLand = !att.landed
    let riposte = false
    if (att.counterT > 0) {
      dmg *= 1 + riposteOf(att)
      att.counterT = 0
      riposte = true
    }
    // Contre : la cible est en plein démarrage de son coup ou de sa saisie (bonus de plus pour Jin-Soo)
    const counter = (t.state === 'move' && t.hitIdx === 0) || (t.state === 'grab' && t.grabbed < 0)
    if (counter) dmg *= 1 + RULES.counter.bonus + att.mods.counterHit
    // Punition : la cible finit un coup qui n'a rien touché
    const punish = t.state === 'move' && !!t.move && t.hitIdx >= t.move.hits.length && !t.landed
    // Un balayage passe sous la garde
    const blocked = t.guard && !m.sweep
    const nx = (t.x - att.x) / bestD
    const nz = (t.z - att.z) / bestD
    let strong = m.heavy && last
    // Retard de la touche dans le pas de simulation : l'avance reste juste à l'image près
    const sync = h.at - att.stateT
    const timing = counter ? 'CONTRE !' : punish ? 'PUNI !' : undefined
    let word = m.special ? (last ? m.word : undefined) : (timing ?? (last ? m.word : undefined))
    let comboName: string | undefined
    if (blocked) {
      dmg *= 1 - t.mods.guardReduction * (m.guardBreak ? 0.5 : 1)
      t.stamina -= m.guardBreak ? 22 : m.heavy ? 14 : 5
      t.stats.blocked += 1
      t.blockT = 0
      if (t.mods.counterBonus > 0) t.counterT = 0.4
      t.vx += nx * h.knockback * BLOCK_PUSH
      t.vz += nz * h.knockback * BLOCK_PUSH
      // Le défenseur reste figé dans sa garde, l'attaquant finit son geste : l'écart des deux est l'avance du coup
      const left = m.duration - h.at
      const stun = Math.max(BLOCK_STUN_MIN, left + m.onBlock)
      if (last) att.recover = Math.max(m.recovery, stun - m.onBlock)
      t.blockStun = stun + sync
      att.basicCd = Math.min(att.basicCd, att.recover)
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
      att.mash = 0
      att.mashId = ''
      att.comboTarget = t.idx
      att.stats.combo = Math.max(att.stats.combo, att.combo)
      // Dernier coup d'un combo dont les coups précédents ont porté : majoré, gros recul
      const finisher = last && att.finisher !== null && att.comboMoves >= att.finisher.seq.length
      // Atténuation de 10 % par touche ; le final garde au moins celle d'une suite de trois touches, même si un
      // coup du milieu touche deux fois (Coupe de vin de Jin-Soo)
      dmg *= Math.max(finisher ? 0.8 : 0.6, 1 - 0.1 * (att.combo - 1)) * (finisher ? FINISHER_DMG : 1)
      att.comboDmg = (linked ? att.comboDmg : 0) + Math.round(dmg)
      att.comboLast = att.combo
      let kb = h.knockback * att.mods.knockback
      if (finisher) kb = Math.max(kb * 1.6, 6)
      // Milieu de suite : la cible reste à portée du coup suivant
      else if (att.chain.length === 2) kb *= 0.5
      t.vx += nx * kb
      t.vz += nz * kb
      t.ropeT = -1
      t.hitZone = h.fx?.zone ?? (finisher || (m.heavy && last) ? 'lourd' : height >= SWAY_HIGH ? 'tete' : height >= 0.7 ? 'corps' : 'jambe')
      t.hitSide = h.fx?.side ?? m.side
      t.hitSeq += 1
      const ends = finisher || (last && att.comboMoves >= MAX_COMBO_MOVES) || att.combo >= MAX_COMBO_HITS
      if (m.sweep || h.down) {
        this.setState(t, 'down')
        t.invuln = DOWN_TIME + 0.25
      } else {
        if (t.state !== 'stun') {
          this.setState(t, 'hit')
          t.stunBy = att.idx
          t.stunFor = ends ? COMBO_END_STUN : Math.max(HIT_STUN_MIN, m.duration - h.at + m.onHit) + sync + (counter ? RULES.counter.stun : punish ? RULES.counter.punishStun : 0)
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
    if (riposte && !blocked) this.emit({ type: 'riposte', who: att.idx, landed: true, bonus: riposteOf(att) })
    // Entraînement : temps du coup, lus sous le combo
    if (this.training && t.dummy && last) this.trainFrames = { name: m.name, startup: frames(m.hits[0].at), recovery: frames(att.recover), adv: frames(m[blocked ? 'onBlock' : 'onHit']), blocked }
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
      y: height,
      z: att.z + nz * bestD * 0.55,
      attacker: att.idx,
      target: t.idx,
      strong,
      blocked,
      dmg,
      shake: h.fx?.shake,
      char: att.char,
      kind: h.fx?.kind ?? m.kind,
      color: m.special ? CHARACTERS[att.char].accent : m.color,
      special: !!m.special,
      combo,
      word,
      nx,
      nz,
    })
    if (combo >= 2) this.emit({ type: 'combo', who: att.idx, target: t.idx, count: combo, dmg: att.comboDmg, name: comboName })
    if (comboName || (last && !blocked && (t.invuln > 0 || m.sweep || h.down))) att.combo = att.comboMoves = 0
    // Arrêt à l'impact, pour l'attaquant et sa cible seulement : plus le coup est gros, plus il dure
    const z = RULES.freeze
    const stop = blocked ? z.block : h.fx?.stop ? h.fx.stop : comboName || (m.special && last) ? z.big : strong ? z.heavy : !m.special && (timing || dmg >= 11) ? z.mid : z.light
    att.freeze = Math.max(att.freeze, stop)
    // Cible mise à jour après l'attaquant : elle consomme déjà ce pas d'arrêt, on le lui rend (même avance pour les deux joueurs)
    t.freeze = Math.max(t.freeze, stop + (t.idx > att.idx ? this.stepDt : 0))
    if (t.hp <= 0) this.knockOut(t, att, nx, nz)
    return true
  }

  /** Esquive parfaite : recharge à moitié rendue, riposte ouverte, et court ralenti en duel. */
  private perfectDodge(f: Fighter, att: Fighter) {
    f.dodgeFresh = false
    f.dashCd *= 0.5
    f.counterT = RULES.riposte.window
    if (this.training && att.dummy) this.trainStats.dodges += 1
    if (this.standing() <= 2 && this.slowMoT <= 0) this.slowDown(DODGE_SLOW)
    this.emit({ type: 'dodged', who: f.idx, perfect: true })
  }

  /** Garde parfaite : aucun dégât, l'attaquant est figé (hors spéciale) et la riposte s'ouvre. */
  private perfectGuard(att: Fighter, t: Fighter, m: MoveDef, d: number) {
    const nx = (t.x - att.x) / (d || 1)
    const nz = (t.z - att.z) / (d || 1)
    t.stamina = Math.min(RULES.stamina, t.stamina + RULES.perfect.stamina)
    t.stats.blocked += 1
    t.blockT = 0
    t.counterT = RULES.riposte.window
    att.combo = att.comboMoves = 0
    if (!m.special) {
      this.setState(att, 'hit')
      att.stunBy = -1
      att.stunFor = RULES.perfect.stun
      att.hitZone = 'corps'
      att.hitSide = m.side
      att.hitSeq += 1
      att.vx -= nx * 1.5
      att.vz -= nz * 1.5
    }
    att.freeze = t.freeze = RULES.freeze.heavy
    this.emit({ type: 'riposte', who: t.idx, landed: false })
    this.emit({
      type: 'hit',
      x: att.x + nx * d * 0.6,
      y: m.height,
      z: att.z + nz * d * 0.6,
      attacker: att.idx,
      target: t.idx,
      strong: false,
      blocked: true,
      dmg: 0,
      char: att.char,
      kind: m.kind,
      color: CHARACTERS[t.char].accent,
      special: false,
      combo: 0,
      word: 'GARDE PARFAITE !',
      nx,
      nz,
      perfect: true,
    })
  }

  /**
   * Parade (Lotus et Koffi, `mods.parry`) : le coup de `att` est dévié d'un geste circulaire. Aucun dégât,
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
    t.parryT = 0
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
      nx: -nx,
      nz: -nz,
      perfect: true,
    })
    att.freeze = t.freeze = RULES.freeze.mid
    if ((!m.heavy && !throwAll) || m.special) {
      this.setState(att, 'hit')
      att.stunBy = t.idx
      att.stunFor = PARRY_STUN
      att.hitZone = 'corps'
      att.hitSeq += 1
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
    att.freeze = t.freeze = RULES.freeze.heavy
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
      nx,
      nz,
    })
    if (att.hp <= 0) this.knockOut(att, t, nx, nz)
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
    // Coup adverse parti dans le vide, à portée, avec le temps de frapper avant sa fin : il punit selon son niveau
    const foe = this.nearestEnemy(f)
    const open = foe && foe.f.state === 'move' && foe.f.move && !foe.f.met && foe.f.hitIdx >= foe.f.move.hits.length ? foe.f : null
    if (!open) ai.judged = false
    else if (!ai.judged && open.move) {
      ai.judged = true
      const left = open.move.hits[open.move.hits.length - 1].at + open.recover - open.stateT
      const quick = [kit.L, kit.R].map((id) => kit.moves[id]).sort((a, b) => a.hits[0].at - b.hits[0].at)[0]
      if (foe!.d <= quick.range + quick.lunge * 0.8 && left > lvl.react + quick.hits[0].at && Math.random() < lvl.punish) ai.react = { t: lvl.react, act: 'hit' }
    }
    if (!ai.react) return
    ai.react.t -= dt
    // Réflexe trop ancien (il était occupé) : abandonné
    if (ai.react.t < -0.6) ai.react = null
    if (!ai.react || ai.react.t > 0 || f.state !== 'idle' || f.blockStun > 0) return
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

    // Adversaire qui reste en garde, tout près : la saisie l'ouvre. Plus rarement, une saisie surprise
    const g = RULES.grab
    if (ai.guardT <= 0 && f.state === 'idle' && f.stamina > 30 && d <= g.range + g.step - 0.15 && Math.random() < (e.guard && e.guardHeld > 0.2 ? lvl.grab : 0.04 * lvl.attack)) {
      this.pressGrab(f)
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
      ? { frames: this.trainFrames ?? undefined, diff: this.trainDiff, slow: this.slowDash, combo: this.trainLog, hits: this.trainStats.hits, dodges: this.trainStats.dodges }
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
