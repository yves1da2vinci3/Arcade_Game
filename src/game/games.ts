/** Jeux d'Arcade Party, proposés au salon. L'hôte en choisit un avant de lancer. */
import type { GameMode } from '../net/protocol'

export interface GameInfo {
  id: GameMode
  name: string
  tagline: string
  players: string
  accent: string
  /** Jaquette salon TV (carte « Choisir un jeu »). */
  cover: string
  /** Indication manette, affichée sous la carte. */
  controls: string
  /** Nom court (bouton du téléphone), sinon le premier mot du nom. */
  short?: string
  /** Plusieurs arènes : l'hôte les choisit sur un écran dédié (cf. arenaCatalog.ts). */
  arenas?: boolean
}

export const GAMES: GameInfo[] = [
  {
    id: 'boxe',
    name: 'Boxe Royale',
    tagline: 'Combat arcade en 3D, chacun pour soi',
    players: '2–6 J',
    accent: '#f07b3f',
    cover: '/lobby/boxe.jpg',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'quiz',
    name: 'Quiz Éclair',
    tagline: 'Questions sur la TV, réponses A–D sur le téléphone',
    players: '1–6 J',
    accent: '#b18cff',
    cover: '/lobby/quiz.jpg',
    controls: 'Portrait • A–D',
  },
  {
    id: 'dodge',
    name: 'Dodgeball Royale',
    tagline: 'Balle au prisonnier : tirez, esquivez, attrapez',
    players: '2–6 J',
    accent: '#3fc8ff',
    cover: '/lobby/dodge.jpg',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'chase',
    name: 'Chat & Souris',
    short: 'Chat',
    tagline: 'Course-poursuite parkour : 20 s pour toucher ou s’échapper',
    players: '2–6 J',
    accent: '#FF2A4B',
    cover: '/lobby/chase.jpg',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'relais',
    name: 'Relais des Lanternes',
    short: 'Relais',
    tagline: 'En duo, liés par une corde : franchissez, piégez l’autre équipe',
    players: '1–6 J',
    accent: '#ff8a3d',
    cover: '/lobby/relais.jpg',
    controls: 'Paysage • Joystick',
  },
]

/** Ce jeu propose-t-il plusieurs arènes ? */
export const hasArenas = (id: GameMode) => !!GAMES.find((g) => g.id === id)?.arenas

export const gameOf = (id: GameMode) => GAMES.find((g) => g.id === id) ?? GAMES[0]
