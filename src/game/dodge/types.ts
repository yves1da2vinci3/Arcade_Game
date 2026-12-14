/** Types de Dodgeball Royale (cf. docs/cahier_de_charges_dodgeball.md). Sans dépendance : importés aussi par le serveur de salle. */

export type LauncherId = 'blaze' | 'vortex' | 'spark' | 'tank'
export const LAUNCHER_IDS: LauncherId[] = ['blaze', 'vortex', 'spark', 'tank']

/** Balle de la partie, choisie par l'hôte au salon (fiches dans balls.ts). */
export type BallId = 'classic' | 'lightning'
export const BALL_IDS: BallId[] = ['classic', 'lightning']

/** Réglages de Dodgeball Royale (salon). */
export interface DodgeSettings {
  ball: BallId
}
export const DEFAULT_DODGE_SETTINGS: DodgeSettings = { ball: 'classic' }

export interface DodgePick {
  slot: number
  launcher: LauncherId
  locked: boolean
}

export type DodgePhase = 'intro' | 'play' | 'roundEnd' | 'matchEnd'
/**
 * `throw` : geste de lancer (armé, départ de la balle, accompagnement). `down` : au sol après un fauchage.
 * `struggle` : lutte pour une balle (voleur et porteur, ancrés l'un face à l'autre).
 */
export type DodgePlayerState = 'idle' | 'move' | 'dash' | 'catch' | 'recover' | 'throw' | 'stun' | 'down' | 'struggle' | 'out'

/** Un joueur vu par le HUD et les manettes (10 instantanés par seconde). */
export interface DodgePlayerSnap {
  slot: number
  name: string
  color: string
  launcher: LauncherId
  lives: number
  maxLives: number
  state: DodgePlayerState
  /** Tient une balle. */
  holding: boolean
  /** Charge du tir en cours (0–1), ou -1 hors charge. */
  charge: number
  /** Reste de recharge du dash (1 = vient de servir, 0 = prêt). */
  dashCd: number
  /** Secondes restantes de Bottes Éclair. */
  boots: number
  wins: number
  bot?: string
  offline?: boolean
  /** En lutte : ma part de l'effort (0–1). */
  struggle?: number
}

export interface DodgeSnapshot {
  phase: DodgePhase
  round: number
  time: number
  /** Layout d'abris de la manche (nom affiché). */
  layout: string
  players: DodgePlayerSnap[]
}

export interface DodgeResultEntry {
  slot: number
  name: string
  color: string
  launcher: LauncherId
  bot?: string
  rank: number
  wins: number
  /** Adversaires éliminés (toutes manches). */
  outs: number
  /** Tirs qui ont touché. */
  hits: number
  catches: number
  throws: number
}

export interface DodgeResult {
  winner: number
  ranking: DodgeResultEntry[]
  titles: { label: string; slot: number }[]
}
