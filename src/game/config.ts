/** Joueurs, couleurs et réglages de Boxe Royale (cf. docs/cahier_de_charges.md §3). */
import type { TrainDiff } from '../net/protocol'

export interface PlayerPreset {
  name: string
  /** Couleur du joueur (HUD, pastilles, anneau au sol). Le boxeur choisi a sa propre apparence. */
  color: string
}

export const PLAYER_PRESETS: PlayerPreset[] = [
  { name: 'Lucas', color: '#F4A6A6' },
  { name: 'Léa', color: '#6CCFF0' },
  { name: 'Sam', color: '#F7C548' },
  { name: 'Chloé', color: '#6FD8A0' },
  { name: 'Noah', color: '#B79BFF' },
  { name: 'Inès', color: '#FF9F6B' },
]

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
/** Une place perdue (veille, réseau) est gardée ce nombre de secondes. */
export const RECONNECT_GRACE = 30

/** Niveau des bots ajoutés par l'hôte (mode solo, ou pour compléter une partie). */
export type BotLevel = 'facile' | 'normal' | 'fort'
/**
 * `combo` : probabilité qu'un bot aille au bout d'une suite de coups qu'il a commencée.
 * `react` : délai de ses réflexes (secondes) : garde quand un coup part, riposte après un blocage.
 * `escape` : chance de se dégager quand il est touché (garde tenue pendant qu'il est sonné, ou esquive).
 * `grab` : chance, à chaque réflexion, de saisir un adversaire qui reste en garde. `tech` : chance de se dégager
 * d'une saisie. `perfect` : chance de viser la garde parfaite quand un coup assez lent part. `punish` : chance de
 * punir un coup adverse parti dans le vide.
 */
export const BOT_LEVELS: Record<BotLevel, { label: string; think: [number, number]; attack: number; defense: number; combo: number; react: number; escape: number; grab: number; tech: number; perfect: number; punish: number }> = {
  facile: { label: 'Facile', think: [0.6, 1.05], attack: 0.6, defense: 0.45, combo: 0.3, react: 0.28, escape: 0.4, grab: 0.25, tech: 0.1, perfect: 0.04, punish: 0.15 },
  normal: { label: 'Normal', think: [0.3, 0.65], attack: 1, defense: 1, combo: 0.65, react: 0.18, escape: 0.6, grab: 0.45, tech: 0.25, perfect: 0.12, punish: 0.45 },
  fort: { label: 'Fort', think: [0.16, 0.36], attack: 1.3, defense: 1.35, combo: 0.9, react: 0.08, escape: 0.85, grab: 0.65, tech: 0.45, perfect: 0.25, punish: 0.85 },
}
export const BOT_NAMES = ['Rocky', 'Mira', 'Tyson', 'Zoé', 'Ali', 'Nina']

export const RULES = {
  roundTime: 90,
  roundsToWin: 2,
  maxRounds: 3,
  hp: 100,
  stamina: 100,
  /** Rayon intérieur jouable du ring (unités monde, repère local du ring). */
  ringHalf: 3.45,
  bodyRadius: 0.52,
  moveSpeed: 3.1,
  guard: { reduction: 0.8, drainPerSec: 14, moveFactor: 0.45 },
  /** `buffer` : une esquive demandée pendant un coup attend ce temps-là au plus. */
  dash: { speed: 11, duration: 0.18, invuln: 0.25, cooldown: 1.5, buffer: 0.15 },
  /**
   * Saisie : bat la garde, perd contre un coup. `startup` puis prise à `range` ; ratée, `whiff` à découvert.
   * Prise : la victime a `tech` pour se dégager, la projection tombe à `slam`, le lanceur est libre à `end`.
   * `hold` : distance entre les deux corps.
   */
  grab: { startup: 0.12, step: 0.3, range: 1.35, whiff: 0.4, tech: 0.25, slam: 0.75, end: 1.25, turn: 2.311, hold: 0.78, dmg: 14, stamina: 12, cooldown: 0.5 },
  /** Garde parfaite : levée depuis `window` au plus, et relâchée depuis `rearm` au moins avant (pas de martelage). */
  perfect: { window: 0.15, rearm: 0.3, stamina: 10, stun: 0.3 },
  /** Riposte (garde ou esquive parfaite) : bonus minimal de tous les boxeurs, et durée de la fenêtre. */
  riposte: { bonus: 0.15, window: 0.5 },
  /** Contre (coup qui touche un démarrage) et punition (coup qui touche la fin d'un coup raté). */
  counter: { bonus: 0.15, stun: 0.15, punishStun: 0.1 },
  /** Relevé rapide après une chute : garde appuyée dans les premiers instants. */
  quickRise: { press: 0.4, time: 0.55 },
  /**
   * Cordes : une cible poussée à plus de `min` m/s contre le bord s'enfonce de `depth` m pendant `inT`, puis repart
   * vers le centre à `back` m/s, sonnée `stun` de plus.
   */
  rope: { min: 2.6, depth: 0.55, inT: 0.22, back: 4.6, stun: 0.55 },
  /** Arrêt de l'attaquant et de la cible à l'impact (s). */
  freeze: { light: 0.05, mid: 0.08, heavy: 0.12, big: 0.16, block: 0.04 },
  /** Lancement d'une spéciale : arrêt du combat à 2 boxeurs debout, puis à 3 et plus. */
  superStop: [0.45, 0.2] as [number, number],
  staminaRegen: 18,
  stunTime: 1.5,
  stunRecoverStamina: 35,
  bonusEvery: 15,
  bonusDuration: 8,
  dangerHp: 20,
}

/** Libellés des difficultés du patin d'entraînement (Boxe Royale, mode Entraînement). */
export const TRAIN_DIFFS: { id: TrainDiff; label: string }[] = [
  { id: 'statue', label: 'Statue' },
  { id: 'balancier', label: 'Balancier' },
  { id: 'vive', label: 'Cible vive' },
  { id: 'garde', label: 'En garde' },
]

export type BonusType = 'gold' | 'drink' | 'boots'

export const BONUS_INFO: Record<BonusType, { label: string; effect: string; color: string }> = {
  gold: { label: "Gant d'Or", effect: 'dégâts x2 pendant 8 s', color: '#f7c548' },
  drink: { label: 'Boisson Énergisante', effect: '+30 PV', color: '#6fd8a0' },
  boots: { label: 'Bottes Éclair', effect: 'vitesse +40 % pendant 8 s', color: '#6ccff0' },
}

/** Le ring est tourné de 45° pour apparaître en losange (vue isométrique arcade). */
export const RING_ROT = Math.PI / 4

/** Convertit une direction écran (joystick, y vers le haut) en direction du repère local du ring. */
export function screenToRing(jx: number, jy: number): [number, number] {
  const wx = jx
  const wz = -jy
  const c = Math.cos(RING_ROT)
  const s = Math.sin(RING_ROT)
  return [wx * c - wz * s, wx * s + wz * c]
}
