/**
 * Relais des Lanternes : jeu de plateforme en duo, deux équipes, chacune son tour.
 * Sans dépendance : importé aussi par le serveur de salle.
 */
import type { ChaseCharId } from '../chase/types'

export type Team = 'A' | 'B'
export type Role = 'sauteur' | 'ancre'
/** `ESSAI` : salle d'essai avant la première section, sans chrono ni score. */
export type RelaisPhase = 'ESSAI' | 'INTRO' | 'SABOTAGE_WINDOW' | 'ACTING' | 'RESULT' | 'OVER'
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
  /** Prend la corde en main au pied du mur. */
  | 'attrape'
  /** Tiré par le partenaire, ou descendu par lui. */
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
  | { type: 'jump' | 'land' | 'orb' | 'fall' | 'boost' | 'grab' | 'stroke' | 'sync' | 'catch' | 'tug' | 'gong' | 'climb' | 'splash' | 'glacon'; who: number }
  | { type: 'mech'; id: string; on: boolean }
  | { type: 'refus'; who: number }
  | { type: 'essai'; etape: 'echange' | 'bravo' }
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
export type RelaisAct = 'manivelle' | 'levier' | 'echelle' | 'gong' | 'hisser' | 'treuil' | 'planter' | 'retenir' | 'tenir'
export type RelaisJump = 'deux' | 'haut' | 'lacher'

/** Prochaine chose à faire pour un joueur (guide.ts). */
export interface Consigne {
  texte: string
  /** Où aller. */
  x?: number
  bouton?: 'act' | 'jump'
  /** Garder le bouton appuyé. */
  tenir?: boolean
  /** Rien à presser : l'équipier agit. */
  attend?: boolean
  /** Joystick : gauche ou droite, bas ou haut. */
  joy?: number
  joyY?: number
  /** Pour les essais automatiques : bord d'où sauter ; roue [rang, bord, rive, hauteur]. */
  bord?: number
  roue?: [number, number, number, number]
}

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
  consigne: Consigne | null
  /** Pourquoi le dernier appui n'a rien fait. */
  refus: string | null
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
