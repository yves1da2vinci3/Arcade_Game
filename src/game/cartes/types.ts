/**
 * Jeux de cartes : Card Rush, 8 Américain et Kem's (cf. docs/cartes.md). La TV est la table, le téléphone la main du joueur.
 * Sans dépendance : importé aussi par le serveur de salle.
 */
import type { BotLevel } from '../config'
import type { AvatarId } from '../quiz/types'

export type JeuCartes = 'rush' | 'huit' | 'kems'

// ───────────── Cartes ─────────────

/** Couleurs de Card Rush, enseignes du jeu de 52. */
export const COULEURS = ['rouge', 'jaune', 'vert', 'bleu'] as const
export const ENSEIGNES = ['pique', 'coeur', 'carreau', 'trefle'] as const
export type Couleur = (typeof COULEURS)[number]
export type Enseigne = (typeof ENSEIGNES)[number]
export type Teinte = Couleur | Enseigne

/** Card Rush : 0 à 9, +2, inverse, passe, joker, +4. Jeu de 52 : A, 2 à 10, V, D, R. */
export interface Carte {
  /** Unique dans la partie. */
  id: number
  v: string
  /** Absente pour les jokers de Card Rush. */
  c: Teinte | null
}

// ───────────── Réglages ─────────────

/** Valeurs permises de chaque réglage : le serveur n'accepte rien d'autre. La première est celle par défaut. */
export const CARTES_CHOIX = {
  jeu: ['huit', 'rush', 'kems'],
  /** Style du jeu de 52. */
  paquet: ['classique', 'arcade', 'neon'],
  /** Secondes par tour. */
  tour: [20, 15, 30],
  /** Manches, ou 200 points. */
  rushFin: [3, 1, 5, 200],
  rushCumul: [true, false],
  /** Pénalité quand on oublie « Dernière carte ». */
  rushOubli: [true, false],
  huitFin: [3, 1, 5],
  huitCumul: [true, false],
  /** Le 10 fait rejouer. */
  huitDix: [true, false],
  /** Effet du 7 ; le Valet fait l'autre. */
  huitSept: ['saute', 'inverse'],
  /** Le 2 fait piocher deux cartes, comme l'As. */
  huitDeux: [false, true],
  kemsScore: [3, 5],
  kemsDouble: [2, 3],
  /** Durée d'une manche (s) ; 0 : rythme libre. */
  kemsRythme: [0, 90],
} as const
export type CartesSettings = { -readonly [K in keyof typeof CARTES_CHOIX]: (typeof CARTES_CHOIX)[K][number] }
export type Paquet = CartesSettings['paquet']
export const DEFAULT_CARTES_SETTINGS = Object.fromEntries(Object.entries(CARTES_CHOIX).map(([k, v]) => [k, v[0]])) as unknown as CartesSettings

/** Kem's : toujours deux équipes de deux. */
export const KEMS_JOUEURS = 4

// ───────────── Choix de la mascotte et de l'équipe ─────────────

export type Equipe = 'A' | 'B'
export interface CartesPick {
  slot: number
  avatar: AvatarId
  /** Kem's seulement (les autres jeux l'ignorent). */
  equipe: Equipe
  /** Demande à changer d'équipe. */
  veut: boolean
  locked: boolean
  bot: boolean
}

// ───────────── Partie ─────────────

export interface CartesJoueur {
  slot: number
  name: string
  color: string
  avatar: AvatarId
  equipe: Equipe
  bot?: BotLevel
}

/** Signe d'une mascotte au Kem's. */
export const GESTES = ['penche', 'hoche', 'saute', 'tourne', 'clin'] as const
export type Geste = (typeof GESTES)[number]

export type AnnonceKems = 'kems' | 'double' | 'contre'

/** Ordre d'un téléphone. `coup` : numéro du coup visé, un appui en retard sur le tour suivant est ignoré. */
export type CartesActe =
  | { k: 'jouer'; id: number; c?: Teinte }
  | { k: 'piocher'; coup: number }
  | { k: 'garder'; coup: number }
  | { k: 'derniere' }
  /** Signaler qu'un joueur a oublié « Dernière carte ». */
  | { k: 'oubli'; cible: number }
  | { k: 'echanger'; main: number; centre: number }
  | { k: 'renouveler' }
  | { k: 'annonce'; quoi: AnnonceKems; cible?: number }
  /** Prévenir un équipier bot que l'on a un carré. */
  | { k: 'signe' }

/** Ce que tout le monde peut voir d'une partie de Card Rush ou de 8 Américain. */
export interface DefausseEtat {
  jeu: 'rush' | 'huit'
  phase: 'distribution' | 'jeu' | 'manche' | 'fini'
  manche: number
  /** Nombre de manches, ou null au jeu en 200 points. */
  manches: number | null
  /** Place du joueur dont c'est le tour. */
  tour: number
  coup: number
  /** Secondes restantes. */
  chrono: number
  /** Mise en scène en cours : la table n'accepte rien. */
  gel: boolean
  sens: 1 | -1
  dessus: Carte
  teinte: Teinte
  /** Cartes à piocher par le prochain qui ne répond pas. */
  cumul: number
  pioche: number
  joueurs: { slot: number; n: number; derniere: 'dite' | 'oubli' | null; gagnees: number; points: number }[]
  /** Fin de manche : place du gagnant. */
  gagnant: number | null
}

export interface KemsEtat {
  jeu: 'kems'
  phase: 'distribution' | 'echange' | 'annonce' | 'manche' | 'fini'
  manche: number
  centre: Carte[]
  score: Record<Equipe, number>
  cible: number
  /** Secondes restantes, ou null au rythme libre. */
  chrono: number | null
  gel: boolean
  votes: number
  /** Équipes qui ne peuvent plus contrer de la manche. */
  bloque: Equipe[]
  joueurs: { slot: number; equipe: Equipe }[]
}
export type CartesEtat = DefausseEtat | KemsEtat

/** Ce qu'un seul téléphone reçoit : la main de son joueur. */
export interface CartesMain {
  slot: number
  cartes: Carte[]
  /** Card Rush et 8 Américain : cartes jouables maintenant, et carte tout juste piochée. */
  jouables?: number[]
  piochee?: number | null
  /** Le bouton « Dernière carte ! » est à montrer. */
  adire?: boolean
  carre?: boolean
  /** Équipier bot : le signe à guetter. */
  guette?: Geste
}

// ───────────── Résultat ─────────────

export interface CartesResultEntry {
  slot: number
  name: string
  color: string
  avatar: AvatarId
  bot?: BotLevel
  rank: number
  equipe: Equipe
  /** Manches gagnées ; au Kem's, points de l'équipe. */
  gagnees: number
  points: number
  /** Cartes posées (ou échangées), piochées, données aux autres ; annonces réussies. */
  posees: number
  piochees: number
  donnees: number
  annonces: number
}
export interface CartesResult {
  jeu: JeuCartes
  ranking: CartesResultEntry[]
  titles: { label: string; slot: number }[]
}
