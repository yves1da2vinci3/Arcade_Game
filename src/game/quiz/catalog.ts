/** Mascottes et thèmes du quiz : métadonnées ici, images sous public/quiz/. */
import catalog from './catalog.json'
import type { AvatarId, ThemeId } from './types'

export interface CatalogItem<Id extends string> {
  id: Id
  name: string
  src: string
  accent: string
}

export const AVATARS = catalog.avatars as CatalogItem<AvatarId>[]
export const THEMES = catalog.themes as CatalogItem<ThemeId>[]

export const avatarOf = (id: AvatarId) => AVATARS.find((a) => a.id === id) ?? AVATARS[0]
export const themeOf = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[THEMES.length - 1]

/** Cartouches de réponse A–D : couleurs et formes stables (convention party). */
export const ANSWER_STYLES = [
  { letter: 'A', shape: 'triangle', fill: '#8b1a2b', border: '#f4a6a6', solid: '#f4a6a6', ink: '#5a0f1c' },
  { letter: 'B', shape: 'circle', fill: '#1f4d5c', border: '#6ccff0', solid: '#6ccff0', ink: '#103540' },
  { letter: 'C', shape: 'cross', fill: '#5c4511', border: '#f7c548', solid: '#f7c548', ink: '#4a3608' },
  { letter: 'D', shape: 'square', fill: '#1d5236', border: '#6fd8a0', solid: '#6fd8a0', ink: '#0f3a22' },
] as const
