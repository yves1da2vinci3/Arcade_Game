/**
 * Arènes de Boxe Royale : fiches (salon, plan d'ouverture) et tirage. Seul le décor change : le ring garde ses
 * dimensions et ses règles. Sans dépendance : importé aussi par le serveur de salle.
 */

export type BoxeArenaId = 'cascades' | 'temple' | 'tokyo' | 'metro' | 'neon'
export const BOXE_ARENA_IDS: BoxeArenaId[] = ['cascades', 'temple', 'tokyo', 'metro', 'neon']
export type BoxeArenaPick = BoxeArenaId | 'random'
export const BOXE_ARENA_PICKS: BoxeArenaPick[] = ['random', ...BOXE_ARENA_IDS]

/** Réglages de Boxe Royale (salon). */
export interface BoxeSettings {
  arena: BoxeArenaPick
}
export const DEFAULT_BOXE_SETTINGS: BoxeSettings = { arena: 'random' }

export interface BoxeArenaInfo {
  id: BoxeArenaId
  name: string
  tagline: string
  /** Vignette du salon. */
  image: string
  accent: string
}

const BASE = import.meta.env?.BASE_URL ?? '/'
const info = (id: BoxeArenaId, name: string, tagline: string, accent: string): BoxeArenaInfo => ({ id, name, tagline, accent, image: `${BASE}boxe/arenas/${id}.jpg` })

export const BOXE_ARENAS: Record<BoxeArenaId, BoxeArenaInfo> = {
  cascades: info('cascades', 'Les Cascades', 'Un ring de pierre suspendu entre deux chutes d’eau', '#2fb8b0'),
  temple: info('temple', 'Temple de la Lune', 'Cour sacrée, braseros et cerisiers en fleurs', '#ff7a4a'),
  tokyo: info('tokyo', 'Toit de Tokyo', 'Au sommet de la ville, sous les projecteurs', '#39d5ff'),
  metro: info('metro', 'Station fantôme', 'Combat clandestin entre deux rames', '#e8b21c'),
  neon: info('neon', 'Salle néon', 'La salle d’origine, tout en lumière', '#ff4fd8'),
}

/** Arène d'une partie : celle de l'hôte, ou un tirage stable pour cette salle et ce numéro de partie. */
export function pickBoxeArena(pick: BoxeArenaPick | undefined, roomCode: string, game: number): BoxeArenaId {
  if (pick && pick !== 'random') return pick
  let h = 2166136261
  for (const c of `${roomCode}|ring`) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  // Le numéro de partie avance dans la liste : jamais deux fois de suite la même arène
  return BOXE_ARENA_IDS[((h >>> 0) + game) % BOXE_ARENA_IDS.length]
}
