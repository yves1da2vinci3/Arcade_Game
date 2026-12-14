/** Jeux d'Arcade Party, proposés au salon. L'hôte en choisit un avant de lancer. */
import type { GameMode } from '../net/protocol'

export interface GameInfo {
  id: GameMode
  name: string
  tagline: string
  players: string
  accent: string
}

export const GAMES: GameInfo[] = [
  { id: 'boxe', name: 'Boxe Royale', tagline: 'Combat arcade en 3D, chacun pour soi', players: '2 à 6 combattants', accent: '#f07b3f' },
  { id: 'quiz', name: 'Quiz Éclair', tagline: 'Questions sur la TV, réponses A–D sur le téléphone', players: '1 à 6 joueurs', accent: '#b18cff' },
  { id: 'dodge', name: 'Dodgeball Royale', tagline: 'Balle au prisonnier : tirez, esquivez, attrapez', players: '2 à 6 lanceurs', accent: '#3fc8ff' },
]

export const gameOf = (id: GameMode) => GAMES.find((g) => g.id === id) ?? GAMES[0]
