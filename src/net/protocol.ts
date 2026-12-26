/**
 * Messages échangés entre la console (TV), le serveur de salle et les manettes.
 * Indépendants du transport : aujourd'hui Socket.io (événement unique « msg »), demain des WebSocket bruts si besoin.
 */
import type { BoxeSettings } from '../game/boxe/arenas'
import type { BotLevel } from '../game/config'
import type { BonusType } from '../game/boxe/config'
import type { ActionId } from '../game/boxe/kits'
import type { FighterState, Phase } from '../game/boxe/sim'
import type { CharacterId } from '../game/boxe/characters'
import type { AvatarId, QuizAvatarPick, QuizQuestion, QuizResult, QuizSettings, QuizStateMsg } from '../game/quiz/types'
import type { DodgePick, DodgeResult, DodgeSettings, DodgeSnapshot, GhostAct, LauncherId } from '../game/dodge/types'
import type { ChaseAct, ChaseCharId, ChasePick, ChaseResult, ChaseSettings, ChaseSnapshot } from '../game/chase/types'
import type { CartesActe, CartesEtat, CartesMain, CartesPick, CartesResult, CartesSettings } from '../game/cartes/types'
import type { RelaisPick, RelaisResult, RelaisSettings, RelaisSnapshot, TrapId } from '../game/relais/types'

/** Jeu choisi par l'hôte au salon. */
export type GameMode = 'boxe' | 'quiz' | 'dodge' | 'chase' | 'relais' | 'cartes'

/** Étape de la soirée : la console et chaque manette affichent l'écran de leur rôle pour cette étape. */
export type Stage = 'salon' | 'choix' | 'tutoriel' | 'combat' | 'quiz' | 'podium'

export type ForcedState = 'normal' | 'stun' | 'danger' | 'ko'

/** Une place de la salle (0 à 5), tenue par un téléphone. La couleur est celle de la place. */
export interface SlotInfo {
  slot: number
  name: string
  color: string
  ready: boolean
  connected: boolean
  host: boolean
  /** Secondes restantes avant la libération d'une place déconnectée. */
  graceLeft?: number
}

/** Combattant de la partie en cours : un joueur, ou un bot ajouté par l'hôte. */
export interface RosterEntry {
  slot: number
  name: string
  color: string
  bot?: BotLevel
}

export interface ResultEntry extends RosterEntry {
  char: CharacterId
  rank: number
  wins: number
  dealt: number
  taken: number
  kos: number
  blocked: number
}

export interface MatchResult {
  winner: number
  ranking: ResultEntry[]
  titles: { label: string; slot: number }[]
}

export interface RoomView {
  code: string
  /** Adresse à ouvrir sur le téléphone (IP du PC sur le Wi-Fi). */
  joinUrl: string
  stage: Stage
  /** Jeu de la soirée (Boxe Royale, Quiz Éclair, Dodgeball Royale, Chat & Souris, Le Relais des Lanternes ou Jeux de cartes). */
  mode: GameMode
  /** Réglages de Boxe Royale (arène, ou « Aléatoire » à chaque partie). */
  boxe: BoxeSettings
  quiz: QuizSettings
  /** Réglages de Dodgeball Royale (balle de la partie). */
  dodge: DodgeSettings
  /** Réglages de Chat & Souris (arène, ou « Aléatoire » à chaque duel). */
  chase: ChaseSettings
  /** Réglages du Relais des Lanternes (nombre de sections). */
  relais: RelaisSettings
  /** Réglages des jeux de cartes (Card Rush, 8 Américain ou Kem's, et leurs règles). */
  cartes: CartesSettings
  slots: (SlotInfo | null)[]
  bots: { count: number; level: BotLevel }
  /** Combattants de la partie en cours (vide au salon). */
  roster: RosterEntry[]
  /** Après « Rejouer » : pas de tutoriel ni de cinématique d'entrée. */
  quick: boolean
  /** Numéro de la partie, incrémenté à chaque lancement. */
  game: number
  /** Boxe Royale en mode Entraînement (patin, sans manches ni podium). */
  training: boolean
  consoleOnline: boolean
  /** L'hôte a ouvert l'écran de choix de l'arène (jeux à arènes) : la TV montre l'arène en cours de choix. */
  arenaPick: boolean
  result: MatchResult | null
  quizResult: QuizResult | null
  dodgeResult: DodgeResult | null
  chaseResult: ChaseResult | null
  relaisResult: RelaisResult | null
  cartesResult: CartesResult | null
  /** Génération Anthropic en cours (thème libre). */
  quizGenerating: boolean
  /** Dernière erreur de génération (salon). */
  quizGenError: string | null
}

export interface PlayerSnapshot {
  slot: number
  name: string
  color: string
  char: CharacterId
  hp: number
  stamina: number
  state: FighterState
  guard: boolean
  power: number
  speed: number
  wins: number
  /** Reste de recharge des boutons Technique 1, Technique 2 et Spéciale (1 = vient de servir, 0 = prêt). */
  cd: [number, number, number]
  /** Touches d'affilée en cours (0 hors combo). */
  combo: number
  bot?: BotLevel
  offline?: boolean
  /** Patin d'entraînement (pas un joueur). */
  dummy?: boolean
  /** Reste de recharge de l'esquive (1 = vient de servir, 0 = prête). */
  dash: number
}

export interface SelectPick {
  slot: number
  char: CharacterId
  locked: boolean
}

/** Difficulté du patin d'entraînement. */
export type TrainDiff = 'statue' | 'balancier' | 'vive' | 'garde'
/** Ordres de l'hôte pendant un entraînement. `slow` : bascule des esquives lentes. */
export type TrainCmd = 'reset' | 'slow' | TrainDiff

export interface TrainSnapshot {
  diff: TrainDiff
  slow: boolean
  /** Derniers coups portés sur le patin (fenêtre de 1,2 s). */
  combo: string[]
  /** Dernier coup sur le patin, en images : démarrage, récupération, avance sur la cible (négative = punissable). */
  frames?: { name: string; startup: number; recovery: number; adv: number; blocked: boolean }
  hits: number
  dodges: number
}

export interface StateSnapshot {
  phase: Phase
  round: number
  time: number
  players: PlayerSnapshot[]
  train?: TrainSnapshot
}

export type HostCmd = 'lancer' | 'rejouer' | 'salon' | 'entrainement'

/** Cachet d'un ordre de manette : session de la page, numéro d'ordre, heure d'envoi (horloge du téléphone, ms). */
export type Stamp = [sid: string, n: number, at: number]

export type BusMsg =
  // Manette → serveur
  /** `tab` : identité de l'onglet. Même jeton et même onglet : reprise de la place ; autre onglet : nouveau joueur. */
  | { t: 'hello-pad'; room: string; token?: string; tab?: string }
  | { t: 'join'; name: string; slot: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'bots'; count: number; level: BotLevel }
  | { t: 'host'; cmd: HostCmd }
  /** Hôte, au salon : choix du jeu, réglages de la boxe, du quiz, du dodgeball, de Chat & Souris et du Relais. */
  | { t: 'mode'; mode: GameMode }
  | { t: 'boxe:settings'; s: Partial<BoxeSettings> }
  | { t: 'quiz:settings'; s: Partial<QuizSettings> }
  | { t: 'dodge:settings'; s: Partial<DodgeSettings> }
  | { t: 'chase:settings'; s: Partial<ChaseSettings> }
  | { t: 'relais:settings'; s: Partial<RelaisSettings> }
  /** Au podium aussi, pour le seul réglage `jeu` : changer de jeu de cartes sans repasser au salon. */
  | { t: 'cartes:settings'; s: Partial<CartesSettings> }
  /** Hôte, au salon : ouvre ou ferme l'écran de choix de l'arène (jeu à arènes seulement). */
  | { t: 'arena:screen'; open: boolean }
  // Manette → console (le serveur remplace `p` par la place réelle du téléphone)
  | { t: 'input'; p: number; jx: number; jy: number; guard: boolean }
  /** Bouton d'attaque : coup de base gauche / droit, technique 1 / 2, spéciale. */
  | { t: 'action'; p: number; a: ActionId }
  | { t: 'dash'; p: number; jx: number; jy: number }
  /** Saisie : projeter un adversaire en garde, ou se dégager quand on est saisi. */
  | { t: 'grab'; p: number }
  | { t: 'emote'; p: number; emoji: string }
  | { t: 'force'; p: number; state: ForcedState }
  | { t: 'pick'; p: number; char: CharacterId; locked: boolean }
  /** Hôte seulement : passer les cinématiques d'entrée (relayé par le serveur pendant le combat). */
  | { t: 'skip'; p: number }
  /** Hôte seulement, pendant un entraînement : difficulté du patin, reset, esquives lentes. */
  | { t: 'train'; p: number; cmd: TrainCmd }
  | { t: 'quiz:pick'; p: number; avatar: AvatarId; locked: boolean }
  /** `q` : index de la question visée (une réponse en retard sur la question suivante est ignorée). */
  | { t: 'quiz:answer'; p: number; q: number; choice: number }
  | { t: 'dodge:pick'; p: number; launcher: LauncherId; locked: boolean }
  /** Posture d'attrape (mains vides). */
  /** Attraper : appui (posture, effort en lutte) et relâcher (maintenu près d'un porteur : arracher la balle). */
  | { t: 'dodge:catch'; p: number; act?: 'press' | 'release' }
  /** Bouton Lancer : appui (début de charge) et relâcher (tir). La console mesure la charge. */
  | { t: 'dodge:throw'; p: number; act: 'press' | 'release' }
  /** Bouton Pied : appui et relâcher (court : frappe en course ; maintenu : retourné). La console mesure le maintien. */
  | { t: 'dodge:kick'; p: number; act: 'press' | 'release' }
  /** Joueur éliminé : lâcher une balle, ou brouiller le joueur de la place `target`. */
  | { t: 'dodge:ghost'; p: number; act: GhostAct; target?: number }
  | { t: 'chase:pick'; p: number; char: ChaseCharId; locked: boolean }
  /** Boutons de Chat & Souris : sauter, glisser, action du rôle (fente du Chat, esquive de la Souris). */
  | { t: 'chase:act'; p: number; a: ChaseAct }
  /** Spectateur du tournoi : pronostic (pendant l'annonce) et encouragement (pendant la manche), pour la place `for`. */
  | { t: 'chase:vote'; p: number; for: number }
  | { t: 'chase:cheer'; p: number; for: number }
  | { t: 'relais:pick'; p: number; char: ChaseCharId; locked: boolean }
  /** Demander à changer d'équipe, ou retirer la demande. */
  | { t: 'relais:team'; p: number }
  /** Boutons tenus, à chaque changement puis de temps en temps : un relâché perdu se corrige tout seul. */
  | { t: 'relais:btn'; p: number; jump: boolean; act: boolean }
  /** Équipe qui attend : choisir le piège (`id`), ou le déclencher (sans `id`). */
  | { t: 'relais:trap'; p: number; id?: TrapId }
  | { t: 'cartes:pick'; p: number; avatar: AvatarId; locked: boolean }
  /** Kem's : demander à changer d'équipe ; `melange` : l'hôte tire de nouveaux duos. */
  | { t: 'cartes:equipe'; p: number; melange?: boolean }
  | { t: 'cartes:act'; p: number; a: CartesActe }
  // Console → serveur
  /** `resume` : même page, reconnectée après une coupure réseau (la partie en cours continue). */
  | { t: 'hello-console'; token?: string; resume?: boolean }
  | { t: 'advance'; from: Stage }
  | { t: 'result'; r: MatchResult }
  | { t: 'quiz:result'; r: QuizResult }
  | { t: 'dodge:result'; r: DodgeResult }
  | { t: 'chase:result'; r: ChaseResult }
  | { t: 'relais:result'; r: RelaisResult }
  | { t: 'cartes:result'; r: CartesResult }
  /** Console : demande le pack généré (thème custom) après montage de TvQuiz. */
  | { t: 'quiz:need-pack' }
  // Console → manettes
  | { t: 'state'; s: StateSnapshot }
  | { t: 'select'; picks: SelectPick[]; timeLeft: number; done: boolean }
  | { t: 'quiz:avatars'; picks: QuizAvatarPick[]; timeLeft: number; done: boolean }
  | { t: 'quiz:state'; s: QuizStateMsg }
  | { t: 'dodge:select'; picks: DodgePick[]; timeLeft: number; done: boolean }
  | { t: 'dodge:state'; s: DodgeSnapshot }
  | { t: 'chase:select'; picks: ChasePick[]; timeLeft: number; done: boolean }
  | { t: 'chase:state'; s: ChaseSnapshot }
  | { t: 'relais:select'; picks: RelaisPick[]; timeLeft: number; done: boolean }
  | { t: 'relais:state'; s: RelaisSnapshot }
  | { t: 'cartes:select'; jeu: CartesSettings['jeu']; picks: CartesPick[]; timeLeft: number; done: boolean }
  | { t: 'cartes:etat'; s: CartesEtat }
  /** La main d'un joueur : le serveur ne l'envoie qu'au téléphone de la place `p`. */
  | { t: 'cartes:main'; p: number; m: CartesMain }
  | { t: 'event'; p: number; kind: 'hit-dealt' | 'hit-taken' | 'hit-strong' | 'ko' | 'bonus' | 'catch' | 'caught' | 'charged' | 'tackle' | 'tackled' | 'struggle' | 'grabbed' | 'riposte' | 'dodged' | 'dodge-tip' | 'tagged' | 'tag' | 'escaped' | 'stumble' | 'hunt' | 'jammed'; bonus?: BonusType }
  // Manette ↔ console, relayés par le serveur : mise en relation directe, puis mesure de l'aller-retour
  | { t: 'rtc'; p: number; id: string; d: { type: 'offer' | 'answer'; sdp: string } }
  /** `ms` et `direct` : dernière mesure de la manette, pour l'affichage sur la TV. */
  | { t: 'ping'; p: number; at: number; ms?: number; direct?: boolean }
  | { t: 'pong'; p: number; at: number }
  // Serveur → clients
  /** `ice` : serveurs STUN de la liaison directe (vide ou absent : même réseau seulement). */
  | { t: 'welcome'; token: string; code: string; slot: number | null; ice?: string[] }
  | { t: 'room'; v: RoomView }
  | { t: 'gone'; p: number }
  | { t: 'error'; code: 'no-room' | 'slot-taken' | 'bad-name'; msg: string }
  /** Pack QCM généré (thème libre). ponytail: on bus, pad UI never shows text. */
  | { t: 'quiz:pack'; questions: QuizQuestion[] }

/** Ordres d'une manette relayés vers la console. */
export const PAD_TO_CONSOLE = new Set<BusMsg['t']>(['input', 'action', 'dash', 'grab', 'emote', 'force', 'pick', 'quiz:pick', 'quiz:answer', 'dodge:pick', 'dodge:catch', 'dodge:throw', 'dodge:kick', 'dodge:ghost', 'chase:pick', 'chase:act', 'chase:vote', 'chase:cheer', 'relais:pick', 'relais:team', 'relais:btn', 'relais:trap', 'cartes:pick', 'cartes:equipe', 'cartes:act'])
/** Diffusions de la console vers toutes les manettes de la salle. */
export const CONSOLE_BROADCAST = new Set<BusMsg['t']>(['state', 'select', 'quiz:avatars', 'quiz:state', 'dodge:select', 'dodge:state', 'chase:select', 'chase:state', 'relais:select', 'relais:state', 'cartes:select', 'cartes:etat'])
/** Messages de la console pour un seul téléphone, celui de la place `p`. */
export const CONSOLE_TO_SLOT = new Set<BusMsg['t']>(['event', 'rtc', 'pong', 'cartes:main'])
