/**
 * Relais des Lanternes : jeu de plateforme en duo, deux équipes, chacune son tour.
 * Sans dépendance : importé aussi par le serveur de salle.
 */
import type { ChaseCharId } from '../chase/types'

export type Team = 'A' | 'B'
export type Role = 'sauteur' | 'ancre'
export type RelaisPhase = 'INTRO' | 'SABOTAGE_WINDOW' | 'ACTING' | 'RESULT' | 'OVER'
/** Piège léger de l'équipe qui attend : rafale, bloc qui recule, panneau qui se ferme. */
export type TrapId = 'vent' | 'bloc' | 'panneau'
export const TRAPS: TrapId[] = ['vent', 'bloc', 'panneau']

export type RelaisState =
  | 'run'
  | 'jump'
  | 'fall'
  /** Se hisser sur un bord. */
  | 'climb'
  /** Au bout de la corde tendue. */
  | 'swing'
  /** Tiré par le partenaire. */
  | 'hoisted'
  /** Planté, corde retenue. */
  | 'plant'
  | 'pull'
  | 'crank'
  | 'lever'
  /** Courte échelle : mains offertes, puis poussée. */
  | 'offer'
  | 'boost'
  | 'boosted'
  /** Élan à deux : attend l'appui du partenaire. */
  | 'prime'
  /** Entraîné vers le bord par la chute du partenaire. */
  | 'tug'
  | 'gong'
  | 'cheer'
  | 'watch'

/** Commandes d'un joueur, clavier ou bot. `jump` et `act` sont tenus. */
export interface PadInput {
  x: number
  y: number
  jump: boolean
  act: boolean
}

export interface RelaisSpec {
  name: string
  color: string
  char: ChaseCharId
  team: Team
  bot: boolean
  /** Place dans la salle (absente sur la page d'essai). */
  slot?: number
}

export type RelaisEvent =
  | { type: 'phase'; phase: RelaisPhase }
  | { type: 'jump' | 'land' | 'orb' | 'fall' | 'boost' | 'sync' | 'catch' | 'tug' | 'gong' | 'climb' | 'splash' | 'glacon'; who: number }
  | { type: 'mech'; id: string; on: boolean }
  | { type: 'trap'; id: TrapId; step: 'warn' | 'on' | 'off' }

// ───────────── Salon, choix, téléphones ─────────────

/** Nombre de sections : toujours impair. */
export type RelaisNiveau = 5 | 7 | 9
export const RELAIS_NIVEAUX: RelaisNiveau[] = [5, 7, 9]
export type RelaisMap = 'crepuscule' | 'neige' | 'bains' | 'canyon'
export const RELAIS_MAPS: RelaisMap[] = ['crepuscule', 'neige', 'bains', 'canyon']
export interface RelaisSettings {
  niveau: RelaisNiveau
  /** Choix de l'hôte. */
  map: RelaisMap | 'surprise'
  /** Map de la partie, tirée au lancement si l'hôte a choisi « Surprise ». */
  jouee: RelaisMap
}
export const DEFAULT_RELAIS_SETTINGS: RelaisSettings = { niveau: 5, map: 'crepuscule', jouee: 'crepuscule' }

/** Bots qui complètent les équipes : deux contre deux jusqu'à 4 joueurs, trois contre trois au-delà. */
export const relaisBots = (humans: number) => (humans <= 4 ? 4 : 6) - humans

export interface RelaisPick {
  slot: number
  char: ChaseCharId
  team: Team
  /** Demande à changer d'équipe : l'échange se fait avec un bot, ou avec un adversaire qui le demande aussi. */
  wish: boolean
  locked: boolean
  bot: boolean
}

/** Ce que fait le bouton Action à cet endroit, et le bouton Sauter quand il ne saute pas simplement. */
export type RelaisAct = 'manivelle' | 'levier' | 'echelle' | 'gong' | 'planter' | 'retenir' | 'tenir'
export type RelaisJump = 'deux' | 'monter' | 'lacher' | 'tirer'

export interface RelaisPlayerSnap {
  slot: number
  name: string
  char: ChaseCharId
  team: Team
  role: Role
  /** Équipe à trois : laisse sa place aux deux autres pour cette section. */
  rest: boolean
  act: RelaisAct | null
  jump: RelaisJump | null
}

/** Vu par les manettes, 10 fois par seconde. */
export interface RelaisSnapshot {
  phase: RelaisPhase
  turn: number
  turns: number
  section: string
  teamTurn: Team
  hint: Record<Role, string>
  clock: number
  trap: { id: TrapId | null; step: 'ready' | 'warn' | 'on' | 'used' }
  players: RelaisPlayerSnap[]
}

export interface RelaisResultEntry {
  slot: number
  name: string
  color: string
  char: ChaseCharId
  team: Team
  bot: boolean
  orbs: number
  falls: number
}
export interface RelaisResult {
  /** `null` : même temps. */
  winner: Team | null
  total: Record<Team, number>
  sections: ({ name: string } & Record<Team, number>)[]
  players: RelaisResultEntry[]
  titles: { label: string; slot: number }[]
}
