/** Jeux d'Arcade Party, proposés au salon. L'hôte en choisit un avant de lancer. */
import type { GameMode } from '../net/protocol'

export interface GameInfo {
  id: GameMode
  name: string
  tagline: string
  players: string
  accent: string
  /** Images de la carte en relief (CarteJeu) : décor, et sujet détouré qui dépasse en haut (scripts/build-cartes.mjs). */
  carte: { fond: string; sujet: string }
  /** Indication manette, affichée sous la carte. */
  controls: string
  /** Plusieurs arènes : l'hôte les choisit sur un écran dédié (cf. arenaCatalog.ts). */
  arenas?: boolean
}

const carte = (id: GameMode) => ({ fond: `/lobby/cartes/${id}-fond.webp`, sujet: `/lobby/cartes/${id}-sujet.webp` })

export const GAMES: GameInfo[] = [
  {
    id: 'boxe',
    carte: carte('boxe'),
    name: 'Boxe Royale',
    tagline: 'Combat arcade en 3D, chacun pour soi',
    players: '2–6 J',
    accent: '#f07b3f',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'quiz',
    carte: carte('quiz'),
    name: 'Quiz Éclair',
    tagline: 'Questions sur la TV, réponses A–D sur le téléphone',
    players: '1–6 J',
    accent: '#b18cff',
    controls: 'Portrait • A–D',
  },
  {
    id: 'dodge',
    carte: carte('dodge'),
    name: 'Dodgeball Royale',
    tagline: 'Balle au prisonnier : tirez, esquivez, attrapez',
    players: '2–6 J',
    accent: '#3fc8ff',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'chase',
    carte: carte('chase'),
    name: 'Chat & Souris',
    tagline: 'Course-poursuite parkour : 20 s pour toucher ou s’échapper',
    players: '2–6 J',
    accent: '#FF2A4B',
    arenas: true,
    controls: 'Paysage • Joystick',
  },
  {
    id: 'relais',
    carte: carte('relais'),
    name: 'Relais des Lanternes',
    tagline: 'En duo, liés par une corde : franchissez, piégez l’autre équipe',
    players: '1–6 J',
    accent: '#ff8a3d',
    controls: 'Paysage • Joystick',
  },
  {
    id: 'cartes',
    carte: carte('cartes'),
    name: 'Jeux de cartes',
    tagline: 'Card Rush, 8 Américain ou Kem’s : la TV est la table',
    players: '2–6 J',
    accent: '#ffc94d',
    controls: 'Portrait • Votre main',
  },
]

/** Ce jeu propose-t-il plusieurs arènes ? */
export const hasArenas = (id: GameMode) => !!GAMES.find((g) => g.id === id)?.arenas

export const gameOf = (id: GameMode) => GAMES.find((g) => g.id === id) ?? GAMES[0]
