/** Règles de Dodgeball Royale (cahier dodgeball § 4). Unités : mètres et secondes, repère du terrain (x à droite, z vers la caméra). */
import type { BallId } from './types'

export const DODGE = {
  roundTime: 90,
  roundsToWin: 2,
  maxRounds: 3,
  /** Seule la balle d'or (ou la zone) enlève une vie. Tank en a une de plus (launchers.ts). */
  lives: 2,
  /** Demi-longueur (axe des camps, x) et demi-largeur (z) jouables du stade. */
  halfW: 12,
  halfD: 6.2,
  bodyRadius: 0.42,
  ballRadius: 0.22,
  /** Rayon affiché des balles (m), plus petit que la collision : une balle de 30 cm tient dans une main. */
  ballShow: { normal: 0.15, gold: 0.18 },
  moveSpeed: 5.0,
  /** Pendant la charge d'un tir, on avance moins vite. */
  chargeMove: 0.6,
  pickupRadius: 0.8,
  pickupTime: 0.15,
  catchWindow: 0.4,
  catchRadius: 1.0,
  catchRecover: 0.2,
  throwSpeed: 13.5,
  /** Élan d'un tir rapide : la balle part de la main quand le bras arrive devant. */
  throwWindup: 0.28,
  /** Fouetté du bras avant que la balle parte (aussi après une charge, déjà armée). */
  throwWhip: 0.16,
  /** Accompagnement après le départ de la balle (on avance au ralenti). */
  throwFollow: 0.25,
  throwMove: 0.6,
  /**
   * Tir au pied : frappe en course (appui court) ou retourné acrobatique (maintenu `bigHold` s). Départ de la balle
   * (s après le relâcher), vitesse (× celle d'un tir à la main), hauteur de départ, durée après le départ (le
   * retourné reste au sol), poussée vers l'avant de la frappe en course (m/s).
   */
  kick: { at: 0.45, bigAt: 0.6, bigHold: 0.6, mul: 1.5, bigMul: 1.8, y: 0.5, bigY: 1.7, follow: 0.3, bigFollow: 1.3, lunge: 2.6 },
  /** Hauteur de la balle à la sortie de la main ; pesanteur (m/s²) et part de vitesse rendue par le sol à chaque rebond. */
  releaseY: 1.65,
  gravity: 9.81,
  bounce: 0.62,
  /** Temps pour charger un Super-Tir à 100 %. */
  chargeTime: 0.85,
  /** En dessous : tir normal. Au-dessus : vitesse interpolée jusqu'au Super-Tir. */
  chargeMin: 0.35,
  superMul: 1.45,
  /** Distance parcourue avant qu'une balle retombe au sol. */
  throwRange: 19,
  groundFriction: 2.2,
  dash: { speed: 12, duration: 0.18, invuln: 0.25, cooldown: 1.5 },
  stunTime: 0.6,
  /** Après une vie perdue sous l'or : intouchable un instant (pas de doublé à bout portant). */
  hurtInvuln: 2,
  bootsMul: 1.35,
  bootsTime: 3,
  bonusEvery: 15,
  introTime: 2.2,
  roundEndTime: 3.2,
  matchEndTime: 4.5,
  /** Réapparition d'une balle au centre : aucune balle libre au sol pendant ce temps (pas avant `respawnFrom` s de manche). */
  respawnAfter: 12,
  respawnFrom: 5,
  maxBalls: 5,
  /** Chasse finale (temps restant) : les balles normales s'enfoncent en `huntSink` s, il ne reste que la balle d'or. */
  huntAt: 40,
  huntSink: 0.6,
  /**
   * Éliminés : recharge de chaque action, délai avant la première, nombre de balles en jeu au-delà duquel ils
   * n'en lâchent plus, vitesse de la balle lâchée, durée du brouillage, intervalle entre deux actions d'un bot.
   */
  ghost: { cooldown: 10, first: 1.5, maxBalls: 7, dropSpeed: 8, jamTime: 1, botEvery: [8, 16] },
  /** Zone qui se resserre : départ (temps restant), demi-longueur sûre à la fin, perte d'une vie toutes les `zoneTick` s dehors. */
  zoneAt: 30,
  zoneMin: 3,
  zoneTick: 2,
  /** Abris qui se rétractent (temps restant, durée), s'il reste au moins 3 joueurs. */
  coverDropAt: 15,
  coverDropTime: 2,
  /** Fauchage : portée et demi-angle du cône devant le dash, temps au sol, récupération du faucheur, recharge. */
  tackleRange: 1.1,
  tackleCone: 0.52,
  downTime: 1.2,
  tackleRecover: 0.25,
  tackleCd: 4.5,
  /** Arracher : distance au porteur, maintien d'Attraper, durée de la lutte, effort par appui, recharge du voleur. */
  stealRange: 1.0,
  stealHold: 0.35,
  struggleTime: 1.4,
  struggleTap: 9,
  stealCd: 8,
  /** Lutte : distance entre les deux joueurs, et durée d'un à-coup (aller et retour). */
  struggleGap: 1.12,
  struggleBeat: 0.7,
  struggleStun: 0.5,
  struggleBreakStun: 0.35,
}

/** Abri : rectangle aligné sur les axes, centre (x, z), demi-tailles (hw, hd). */
export interface Cover {
  x: number
  z: number
  hw: number
  hd: number
  /** Objet dessiné (le plus long côté du rectangle est sa longueur). */
  kind: CoverKind
}

/**
 * Objet dessiné. Néon : panneau, colonne lumineuse, cube lumineux ; plage : glacières, transats empilés, planches de
 * surf, barque sur cales, poste de secours, château de sable, pile de caisses ; toit : climatiseurs, ventilation,
 * tuyaux empilés, touret de câble, verrière, palettes, barils ; gymnase : tapis, bancs, plinth, cheval d'arçons,
 * chariot à ballons, blocs de mousse, tapis roulés.
 */
export type CoverKind =
  | 'panel'
  | 'column'
  | 'cube'
  | 'coolers'
  | 'loungers'
  | 'surf'
  | 'boat'
  | 'lifeguard'
  | 'sandcastle'
  | 'crates'
  | 'acCrate'
  | 'acVent'
  | 'pipes'
  | 'reel'
  | 'skylight'
  | 'pallets'
  | 'barrels'
  | 'matsVault'
  | 'benchCase'
  | 'plinth'
  | 'pommel'
  | 'ballCart'
  | 'foam'
  | 'rolledMats'

export interface DodgeLayout {
  id: string
  name: string
  covers: Cover[]
}

/** Hauteur des abris (l'arc d'un tir arrêté par un abri arrive en dessous). */
export const COVER_HEIGHT = 1.45

/** Nombre de balles, balle d'or comprise : max(3, joueurs − 1), plafonné à 5. */
export const ballCount = (players: number) => Math.min(5, Math.max(3, players - 1))

/**
 * Bots : temps de réaction, erreur de visée, goût pour le Super-Tir, réflexes d'attrape et d'esquive,
 * hésitation au coup d'envoi (avant de courir aux balles du centre), goût pour les abris,
 * pour le fauchage et le vol de balle, anticipation du déplacement de la cible (0 à 1), appuis par seconde en lutte.
 */
export const DODGE_BOTS = {
  facile: { think: [0.5, 0.9], aimErr: 0.32, superChance: 0.15, catchChance: 0.15, dodgeChance: 0.2, kickoff: [0.5, 1.3], cover: 0.35, tackle: 0.15, steal: 0.2, lead: 0.3, mash: 5 },
  normal: { think: [0.28, 0.55], aimErr: 0.16, superChance: 0.35, catchChance: 0.35, dodgeChance: 0.45, kickoff: [0.15, 0.7], cover: 0.6, tackle: 0.3, steal: 0.4, lead: 0.6, mash: 7 },
  fort: { think: [0.14, 0.3], aimErr: 0.07, superChance: 0.55, catchChance: 0.55, dodgeChance: 0.7, kickoff: [0, 0.35], cover: 0.8, tackle: 0.45, steal: 0.6, lead: 0.85, mash: 9 },
} as const

/**
 * Effet de la balle de la partie, commun à tous les joueurs : vitesse des tirs et fenêtre d'attrape.
 * L'Éclair va plus vite mais s'attrape moins facilement.
 */
export const BALL_RULES: Record<BallId, { speedMul: number; catchMul: number }> = {
  classic: { speedMul: 1, catchMul: 1 },
  lightning: { speedMul: 1.12, catchMul: 0.85 },
}
