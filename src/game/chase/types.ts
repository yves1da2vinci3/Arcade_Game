/** Types de Chat & Souris (cf. docs/cahier_de_charges_chase.md). Sans dépendance : importés aussi par le serveur de salle. */

export type ChaseCharId = 'blaze' | 'spark' | 'vortex' | 'mantis' | 'zumbi'
export const CHASE_CHAR_IDS: ChaseCharId[] = ['blaze', 'spark', 'vortex', 'mantis', 'zumbi']

/** Arènes (décor et disposition d'obstacles, cf. arenas.ts). L'hôte en choisit une au salon, ou « Aléatoire ». */
export type ChaseArenaId = 'abidjan' | 'dojo' | 'cargo' | 'stade'
export const CHASE_ARENA_IDS: ChaseArenaId[] = ['abidjan', 'dojo', 'cargo', 'stade']
export type ChaseArenaPick = ChaseArenaId | 'random'
export const CHASE_ARENA_PICKS: ChaseArenaPick[] = ['random', ...CHASE_ARENA_IDS]

/** Réglages de l'hôte, au salon. */
export interface ChaseSettings {
  arena: ChaseArenaPick
}
export const DEFAULT_CHASE_SETTINGS: ChaseSettings = { arena: 'random' }

/** Objet à portée d'un coureur : action du bouton contextuel. */
export type ChaseCtx = 'vault' | 'wallRun' | 'swing' | 'underBar' | 'climb'

export interface ChasePick {
  slot: number
  char: ChaseCharId
  locked: boolean
}

/** Rôle dans la manche : le Chat doit toucher la Souris avant la fin du temps. */
export type ChaseRole = 'cat' | 'mouse'

/**
 * `versus` : annonce du duel (tournoi) ; `intro` : décompte 3-2-1 ; `play` : 20 s de chasse ; `freeze` : contact
 * de la capture, au ralenti ; `roundEnd` : bannière de fin de manche ; `matchEnd` : vainqueur du duel ; `over` : fin.
 */
export type ChasePhase = 'versus' | 'intro' | 'play' | 'freeze' | 'roundEnd' | 'matchEnd' | 'over'

/**
 * Boutons de la manette (le joystick passe par `input`). `jump` : sauter, attraper la barre du portique ;
 * `slide` : glissade qui donne de la vitesse ; `action` : action de l'objet à portée, sinon fente du Chat ou
 * esquive de la Souris.
 */
export type ChaseAct = 'jump' | 'slide' | 'action'

/** États d'un coureur (machine à états de la sim, un clip d'animation chacun). */
export type ChaseState =
  | 'idle'
  | 'ready'
  | 'run'
  | 'turn180'
  | 'jump'
  | 'fall'
  | 'climbUp'
  | 'climbHigh'
  | 'vault'
  | 'slide'
  | 'wallRun'
  | 'hang'
  | 'swing'
  | 'release'
  | 'lunge'
  | 'stumble'
  | 'roll'
  | 'dodgeL'
  | 'dodgeR'
  | 'caught'
  | 'grab'
  | 'cheer'
  | 'taunt'

/** Un joueur vu par le HUD et les manettes (10 instantanés par seconde). */
export interface ChasePlayerSnap {
  slot: number
  name: string
  color: string
  char: ChaseCharId
  /** Rôle dans le duel en cours, ou null pour un joueur qui attend son duel. */
  role: ChaseRole | null
  /** Points dans le duel en cours. */
  points: number
  /** Duels gagnés dans le tournoi. */
  matchWins: number
  state: ChaseState
  /** Reste de recharge du bouton d'action (1 = vient de servir, 0 = prêt). */
  cd: number
  /** Reste de recharge de la glissade (1 → 0). */
  slideCd: number
  /** Objet à portée (bouton contextuel), ou null. */
  ctx: ChaseCtx | null
  /** Jauge de soutien du public (0 → 1) et coup de pouce en cours. */
  support: number
  boost: boolean
  /** Pronostics justes depuis le début du tournoi. */
  goodVotes: number
  bot?: string
  offline?: boolean
}

export interface ChaseSnapshot {
  phase: ChasePhase
  /** Temps restant de la manche (s). */
  time: number
  /** Manche du duel en cours (à partir de 1). */
  round: number
  /** Duel en cours (à partir de 0) et nombre de duels du tournoi. */
  duel: number
  duels: number
  /** Places des deux duellistes (A à gauche du HUD, B à droite), ou null. */
  pair: [number, number] | null
  /** Duel suivant (places), ou null. */
  next: [number, number] | null
  /** Temps de la dernière capture (s depuis le départ de la manche), ou null. */
  capture: number | null
  /** Arène du duel en cours. */
  arena: ChaseArenaId
  /** Pronostics du duel : spectateur (place) → duelliste soutenu (place). Vote ouvert pendant l'annonce. */
  votes: Record<number, number>
  players: ChasePlayerSnap[]
}

export interface ChaseResultEntry {
  slot: number
  name: string
  color: string
  char: ChaseCharId
  bot?: string
  rank: number
  /** Duels gagnés. */
  matchWins: number
  /** Points marqués (captures en Chat, manches tenues en Souris). */
  points: number
  captures: number
  escapes: number
  /** Capture la plus rapide (s), ou null. */
  bestCapture: number | null
}

export interface ChaseResult {
  winner: number
  ranking: ChaseResultEntry[]
  titles: { label: string; slot: number }[]
}
