/**
 * Catalogue commun des arènes : une seule forme pour tous les jeux qui en proposent plusieurs (Boxe Royale,
 * Dodgeball Royale, Chat & Souris). L'écran de choix du téléphone et celui de la TV n'en connaissent pas d'autre.
 * Un nouveau jeu à arènes : `arenas: true` dans games.ts, une entrée ici, et son message de réglages.
 */
import { BOXE_ARENAS, BOXE_ARENA_IDS } from './arenas'
import { DODGE_ARENAS } from './dodge/arenas'
import { CHASE_ARENAS } from './chase/arenas'
import { DODGE_ARENA_IDS } from './dodge/types'
import { CHASE_ARENA_IDS } from './chase/types'
import type { BusMsg, GameMode, RoomView } from '../net/protocol'

/** Une carte du choix : une arène, ou « Aléatoire » (pick = 'random', image = null). */
export interface ArenaChoice {
  pick: string
  name: string
  tagline: string
  image: string | null
  accent: string
}

interface ArenaSource {
  /** Phrase affichée sur la carte « Aléatoire ». */
  random: string
  list: { id: string; name: string; tagline: string; image: string; accent: string }[]
}

const SOURCES: Partial<Record<GameMode, ArenaSource>> = {
  boxe: { random: 'Une arène différente à chaque partie', list: BOXE_ARENA_IDS.map((id) => BOXE_ARENAS[id]) },
  dodge: { random: 'Une arène tirée au sort à chaque partie', list: DODGE_ARENA_IDS.map((id) => DODGE_ARENAS[id]) },
  chase: { random: 'Une arène différente à chaque duel', list: CHASE_ARENA_IDS.map((id) => CHASE_ARENAS[id]) },
}

export const RANDOM_ACCENT = '#c9a7ff'

/** Cartes du choix pour un jeu, « Aléatoire » en premier. Vide si le jeu n'a pas d'arène. */
export function arenaChoices(mode: GameMode): ArenaChoice[] {
  const src = SOURCES[mode]
  if (!src) return []
  return [
    { pick: 'random', name: 'Aléatoire', tagline: src.random, image: null, accent: RANDOM_ACCENT },
    ...src.list.map((a) => ({ pick: a.id, name: a.name, tagline: a.tagline, image: a.image, accent: a.accent })),
  ]
}

/** Choix en cours de l'hôte pour le jeu de la salle. */
export function arenaPickOf(view: Pick<RoomView, 'mode' | 'boxe' | 'dodge' | 'chase'>): string {
  return (view.mode === 'boxe' ? view.boxe?.arena : view.mode === 'dodge' ? view.dodge?.arena : view.mode === 'chase' ? view.chase?.arena : undefined) ?? 'random'
}

/** Carte du choix en cours (toujours trouvée : « Aléatoire » en repli). */
export function arenaChoiceOf(view: Pick<RoomView, 'mode' | 'boxe' | 'dodge' | 'chase'>): ArenaChoice | null {
  const list = arenaChoices(view.mode)
  const pick = arenaPickOf(view)
  return list.find((c) => c.pick === pick) ?? list[0] ?? null
}

/** Message de réglage à envoyer au serveur pour choisir une arène. */
export function arenaPickMsg(mode: GameMode, pick: string): BusMsg | null {
  if (mode === 'boxe') return { t: 'boxe:settings', s: { arena: pick as never } }
  if (mode === 'dodge') return { t: 'dodge:settings', s: { arena: pick as never } }
  if (mode === 'chase') return { t: 'chase:settings', s: { arena: pick as never } }
  return null
}
