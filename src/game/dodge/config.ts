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
  /** Armé d'un tir rapide : la balle part de la main quand le bras arrive devant. */
  throwWindup: 0.1,
  /** Fouetté du bras avant que la balle parte (aussi après une charge, déjà armée). */
  throwWhip: 0.06,
  /** Accompagnement après le départ de la balle (on avance au ralenti). */
  throwFollow: 0.25,
  throwMove: 0.6,
  /** Hauteur de la balle à la sortie de la main, puis en vol. */
  releaseY: 1.65,
  flightY: 1.25,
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

/** Panneau néon ; plage : glacières, transats empilés, planches de surf ; toit : climatiseurs ; gymnase : tapis, bancs, plinth. */
export type CoverKind = 'panel' | 'coolers' | 'loungers' | 'surf' | 'acCrate' | 'acVent' | 'matsVault' | 'benchCase' | 'plinth'

/** Panneau long en z (coupe les tirs d'un camp à l'autre), panneau long en x (trace un couloir), plot carré. */
const V = (x: number, z: number): Cover => ({ x, z, hw: 0.3, hd: 0.95, kind: 'panel' })
const H = (x: number, z: number): Cover => ({ x, z, hw: 0.95, hd: 0.3, kind: 'panel' })
const PLOT = (x: number, z: number): Cover => ({ x, z, hw: 0.45, hd: 0.45, kind: 'panel' })

export interface DodgeLayout {
  id: string
  name: string
  covers: Cover[]
}

const ASYM_A = [V(-7.7, -2.6), V(-5.8, 2.4), PLOT(-3.6, -0.2), V(6, 2.6), V(7.9, -2.2)]

/**
 * Layouts d'abris du stade néon (cahier ajouts § 1), un tiré à chaque manche ; ceux des autres arènes sont dans
 * arenas.ts. Contraintes communes : rien dans la bande centrale des balles (|x| < 1,6, sauf la Citadelle) ni
 * dans les camps de départ (|x| > 9,2). Le camp A est à gauche (x < 0).
 */
export const NEON_LAYOUTS: DodgeLayout[] = [
  { id: 'couloirs', name: 'Couloirs', covers: [H(-6.4, -2.4), H(-3, 2.4), H(3, -2.4), H(6.4, 2.4), V(-8.7, 0.6), V(8.7, -0.6)] },
  {
    id: 'foret',
    name: 'Forêt',
    covers: [PLOT(-8.1, -3.4), PLOT(-6.2, 0.8), PLOT(-3.9, -2.2), PLOT(-2.7, 3.6), PLOT(3.1, 2.4), PLOT(4.5, -3.2), PLOT(6.5, 0.2), PLOT(8.2, 3.4)],
  },
  { id: 'ouvert', name: 'Ouvert', covers: [V(-5.6, 1.6), V(5.6, -1.6)] },
  { id: 'asym_a', name: 'Vent contraire', covers: ASYM_A },
  { id: 'asym_b', name: 'Vent contraire (miroir)', covers: ASYM_A.map((c) => ({ ...c, x: -c.x })) },
  { id: 'central', name: 'Citadelle', covers: [{ x: 0, z: 0, hw: 0.7, hd: 1.5, kind: 'panel' }, V(-6.4, 3.2), V(6.4, -3.2)] },
]

/** Hauteur des abris (une balle en vol passe à `flightY`, en dessous). */
export const COVER_HEIGHT = 1.45

/** Nombre de balles, balle d'or comprise : max(3, joueurs − 1), plafonné à 5. */
export const ballCount = (players: number) => Math.min(5, Math.max(3, players - 1))

/**
 * Bots : temps de réaction, erreur de visée, goût pour le Super-Tir, réflexes d'attrape et d'esquive,
 * hésitation au coup d'envoi (avant de courir aux balles du centre), goût pour les abris,
 * pour le fauchage et le vol de balle, appuis par seconde en lutte.
 */
export const DODGE_BOTS = {
  facile: { think: [0.5, 0.9], aimErr: 0.32, superChance: 0.15, catchChance: 0.15, dodgeChance: 0.2, kickoff: [0.5, 1.3], cover: 0.35, tackle: 0.15, steal: 0.2, mash: 5 },
  normal: { think: [0.28, 0.55], aimErr: 0.16, superChance: 0.35, catchChance: 0.35, dodgeChance: 0.45, kickoff: [0.15, 0.7], cover: 0.6, tackle: 0.3, steal: 0.4, mash: 7 },
  fort: { think: [0.14, 0.3], aimErr: 0.07, superChance: 0.55, catchChance: 0.55, dodgeChance: 0.7, kickoff: [0, 0.35], cover: 0.8, tackle: 0.45, steal: 0.6, mash: 9 },
} as const

/**
 * Effet de la balle de la partie, commun à tous les joueurs : vitesse des tirs et fenêtre d'attrape.
 * L'Éclair va plus vite mais s'attrape moins facilement.
 */
export const BALL_RULES: Record<BallId, { speedMul: number; catchMul: number }> = {
  classic: { speedMul: 1, catchMul: 1 },
  lightning: { speedMul: 1.12, catchMul: 0.85 },
}
