/** Joueurs, couleurs et réglages de Boxe Royale (cf. docs/cahier_de_charges.md §3). */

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
export const BOT_LEVELS: Record<BotLevel, { label: string; think: [number, number]; attack: number; defense: number }> = {
  facile: { label: 'Facile', think: [0.6, 1.05], attack: 0.6, defense: 0.45 },
  normal: { label: 'Normal', think: [0.3, 0.65], attack: 1, defense: 1 },
  fort: { label: 'Fort', think: [0.16, 0.36], attack: 1.3, defense: 1.35 },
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
  jab: { dmg: 10, range: 1.6, cooldown: 0.3, duration: 0.22, hitAt: 0.08, stamina: 3, knockback: 1.6 },
  uppercut: { dmg: 25, range: 1.9, chargeTime: 0.5, duration: 0.5, hitAt: 0.2, stamina: 25, knockback: 7.5 },
  guard: { reduction: 0.8, drainPerSec: 14, moveFactor: 0.45 },
  dash: { speed: 11, duration: 0.18, invuln: 0.25, cooldown: 1.5 },
  staminaRegen: 18,
  stunTime: 1.5,
  stunRecoverStamina: 35,
  bonusEvery: 15,
  bonusDuration: 8,
  dangerHp: 20,
}

/** Coups en plus du jab / uppercut. `lunge` = distance parcourue avant l'impact. `kick` = amplitude de la jambe (0 = coup de bras). */
export const STRIKES = {
  frontKick: { dmg: 14, range: 1.9, cooldown: 0.5, duration: 0.4, hitAt: 0.16, stamina: 12, knockback: 3.4, lunge: 0.35, kick: 1.5, heavy: false, word: 'FRONT !' },
  highKick: { dmg: 22, range: 2.15, cooldown: 0.9, duration: 0.55, hitAt: 0.28, stamina: 20, knockback: 5.8, lunge: 0.4, kick: 2.35, heavy: true, word: 'HIGH !' },
  elbow: { dmg: 18, range: 1.2, cooldown: 0.45, duration: 0.3, hitAt: 0.1, stamina: 8, knockback: 2.4, lunge: 0.28, kick: 0, heavy: false, word: 'COUDE !' },
  superman: { dmg: 30, range: 2.2, cooldown: 1.25, duration: 0.62, hitAt: 0.34, stamina: 30, knockback: 8.5, lunge: 1.7, kick: 0.45, heavy: true, word: 'SUPER !' },
} as const

export type StrikeId = keyof typeof STRIKES

/** Couleur de chaque coup spécial : boutons de la manette, onde de choc à l'impact. */
export const STRIKE_COLORS: Record<StrikeId, string> = {
  frontKick: '#6fd8a0',
  highKick: '#f7c548',
  elbow: '#ff9f6b',
  superman: '#b79bff',
}
export type ActionId = 'jab' | 'charge' | 'cancel' | 'uppercut' | StrikeId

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
