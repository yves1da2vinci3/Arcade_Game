/** Réglages communs à tous les jeux : joueurs, couleurs, niveaux des bots. */

interface PlayerPreset {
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
