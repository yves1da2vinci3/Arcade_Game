/** Règles de Dodgeball Royale (cahier dodgeball § 4). Unités : mètres et secondes, repère du terrain (x à droite, z vers la caméra). */
import type { BallId } from './types'

export const DODGE = {
  roundTime: 90,
  roundsToWin: 2,
  maxRounds: 3,
  lives: 3,
  /** Demi-largeur et demi-profondeur jouables du terrain. */
  halfW: 9.8,
  halfD: 5.5,
  bodyRadius: 0.42,
  ballRadius: 0.22,
  moveSpeed: 5.0,
  /** Pendant la charge d'un tir, on avance moins vite. */
  chargeMove: 0.6,
  pickupRadius: 0.8,
  pickupTime: 0.15,
  catchWindow: 0.4,
  catchRadius: 1.0,
  catchRecover: 0.2,
  throwSpeed: 13.5,
  /** Temps pour charger un Super-Tir à 100 %. */
  chargeTime: 0.85,
  /** En dessous : tir normal. Au-dessus : vitesse interpolée jusqu'au Super-Tir. */
  chargeMin: 0.35,
  superMul: 1.45,
  /** Distance parcourue avant qu'une balle retombe au sol. */
  throwRange: 22,
  groundFriction: 2.2,
  dash: { speed: 12, duration: 0.18, invuln: 0.25, cooldown: 1.5 },
  stunTime: 0.6,
  bootsMul: 1.35,
  bootsTime: 3,
  bonusEvery: 15,
  introTime: 2.2,
  roundEndTime: 3.2,
  matchEndTime: 4.5,
}

/** Nombre de balles : max(3, joueurs − 1), plafonné à 5. */
export const ballCount = (players: number) => Math.min(5, Math.max(3, players - 1))

/** Bots : temps de réaction, erreur de visée, goût pour le Super-Tir, réflexes d'attrape et d'esquive. */
export const DODGE_BOTS = {
  facile: { think: [0.5, 0.9], aimErr: 0.32, superChance: 0.15, catchChance: 0.15, dodgeChance: 0.2 },
  normal: { think: [0.28, 0.55], aimErr: 0.16, superChance: 0.35, catchChance: 0.35, dodgeChance: 0.45 },
  fort: { think: [0.14, 0.3], aimErr: 0.07, superChance: 0.55, catchChance: 0.55, dodgeChance: 0.7 },
} as const

/**
 * Effet de la balle de la partie, commun à tous les joueurs : vitesse des tirs et fenêtre d'attrape.
 * L'Éclair va plus vite mais s'attrape moins facilement.
 */
export const BALL_RULES: Record<BallId, { speedMul: number; catchMul: number }> = {
  classic: { speedMul: 1, catchMul: 1 },
  lightning: { speedMul: 1.12, catchMul: 0.85 },
}
