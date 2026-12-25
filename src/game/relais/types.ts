/** Relais des Lanternes : jeu de plateforme en duo, deux équipes de deux, chacune son tour. */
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
}

export type RelaisEvent =
  | { type: 'phase'; phase: RelaisPhase }
  | { type: 'jump' | 'land' | 'orb' | 'fall' | 'boost' | 'sync' | 'catch' | 'tug' | 'gong' | 'climb'; who: number }
  | { type: 'mech'; id: string; on: boolean }
  | { type: 'trap'; id: TrapId; step: 'warn' | 'on' | 'off' }
