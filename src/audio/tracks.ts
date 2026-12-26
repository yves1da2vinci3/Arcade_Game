/**
 * Bandes son enregistrées (public/music/, crédits dans public/music/CREDITS.md) : un thème par arène, plus la
 * sélection et la victoire. Remplacer un morceau = remplacer son fichier MP3, sous le même nom.
 * Fichier absent ou illisible : le lecteur rejoue la piste synthétisée de repli (`fallback`, music.ts).
 */
import type { BoxeArenaId } from '../game/boxe/arenas'
import type { ChaseArenaId } from '../game/chase/types'
import type { DodgeArenaId } from '../game/dodge/types'

export type ArenaTrack = `boxe/${BoxeArenaId}` | `dodge/${DodgeArenaId}` | `chase/${ChaseArenaId}`
export type FileTrack = ArenaTrack | 'select' | 'victory'

/** Morceaux joués une fois (les autres bouclent). */
export const ONE_SHOT: ReadonlySet<FileTrack> = new Set(['victory'])

export const trackUrl = (t: FileTrack) => `${import.meta.env.BASE_URL}music/${t}.mp3`

export const boxeTrack = (id: BoxeArenaId): ArenaTrack => `boxe/${id}`
export const dodgeTrack = (id: DodgeArenaId): ArenaTrack => `dodge/${id}`
export const chaseTrack = (id: ChaseArenaId): ArenaTrack => `chase/${id}`
