/** Noms, couleurs et phrases des jeux de cartes, communs à la TV et aux téléphones. */
import { KEMS_JOUEURS } from './types'
import type { CartesSettings, Couleur, Enseigne, Equipe, Geste, JeuCartes, Paquet, Teinte } from './types'

export const JEU_INFO: Record<JeuCartes, { nom: string; texte: string; accent: string; image: string; joueurs: string }> = {
  rush: { nom: 'Card Rush', texte: 'Quatre couleurs, des +4 et des retournements', accent: '#ff5d7a', image: '/cartes/jeux/rush.webp', joueurs: '2 à 6 joueurs' },
  huit: { nom: '8 Américain', texte: 'Le jeu de 52 cartes : le 8 change tout', accent: '#ffc94d', image: '/cartes/jeux/huit.webp', joueurs: '2 à 6 joueurs' },
  kems: { nom: 'Kem’s', texte: 'Deux contre deux : un carré, un signe secret', accent: '#5fe0f5', image: '/cartes/jeux/kems.webp', joueurs: '2 contre 2' },
}
export const PAQUET_INFO: Record<Paquet, { nom: string; texte: string }> = {
  classique: { nom: 'Classique', texte: 'Les cartes de toujours' },
  arcade: { nom: 'Arcade', texte: 'Vos boxeurs en valets, dames et rois' },
  neon: { nom: 'Néon', texte: 'Cartes sombres, traits lumineux' },
}
/** « 3 manches », « 200 points », « 3 points » : ce qui finit la partie. */
export function finDe(s: CartesSettings) {
  const n = s.jeu === 'kems' ? s.kemsScore : s.jeu === 'rush' ? s.rushFin : s.huitFin
  return s.jeu === 'kems' || n === 200 ? `${n} points` : `${n} manche${n > 1 ? 's' : ''}`
}
/** Bots ajoutés d'office au Kem's : toujours deux équipes de deux. */
export const kemsBots = (humains: number) => Math.max(0, KEMS_JOUEURS - humains)

export const EQUIPE_INFO: Record<Equipe, { nom: string; couleur: string }> = {
  A: { nom: 'Équipe A', couleur: '#5fe0f5' },
  B: { nom: 'Équipe B', couleur: '#ff7d95' },
}

const COULEUR: Record<Couleur, { nom: string; fond: string; clair: string }> = {
  rouge: { nom: 'Rouge', fond: '#e5303f', clair: '#ff6b74' },
  jaune: { nom: 'Jaune', fond: '#f2b705', clair: '#ffd84d' },
  vert: { nom: 'Vert', fond: '#1fa550', clair: '#4fe08a' },
  bleu: { nom: 'Bleu', fond: '#1f74e0', clair: '#5fb0ff' },
}
const ENSEIGNE: Record<Enseigne, { nom: string; fond: string; clair: string }> = {
  pique: { nom: 'Pique', fond: '#1d3f8f', clair: '#58b6ff' },
  coeur: { nom: 'Cœur', fond: '#a3213a', clair: '#ff5d6c' },
  carreau: { nom: 'Carreau', fond: '#8a5a12', clair: '#ffb93d' },
  trefle: { nom: 'Trèfle', fond: '#1a6b3a', clair: '#4fe07d' },
}
/** `clair` : néon et textes ; `fond` : aplats. */
export const TEINTES: Record<Teinte, { nom: string; fond: string; clair: string }> = { ...COULEUR, ...ENSEIGNE }

/** Ce que l'équipier bot fera sur la TV. */
export const GESTE_TEXTE: Record<Geste, string> = {
  penche: 'penche la tête de côté',
  hoche: 'hoche la tête',
  saute: 'saute sur place',
  tourne: 'fait un tour complet',
  clin: 'fait un clin d’œil',
}

const VALEUR: Record<string, string> = { A: 'As', V: 'Valet', D: 'Dame', R: 'Roi', inverse: 'Inversion', passe: 'Passe', joker: 'Joker' }
/** « As de Pique », « +2 rouge », « Joker ». */
export function nomCarte({ v, c }: { v: string; c: Teinte | null }) {
  const nom = VALEUR[v] ?? v
  if (!c) return nom
  return c in ENSEIGNE ? `${nom} de ${TEINTES[c].nom}` : `${nom} ${TEINTES[c].nom.toLowerCase()}`
}

/** Règles utiles à l'écran avant la première manche : trois au plus. */
export function rappel(s: CartesSettings): string[] {
  if (s.jeu === 'rush') return ['Même couleur ou même symbole, sinon piochez', s.rushCumul ? 'Un +2 ou un +4 se renvoie au suivant' : 'Un +2 ou un +4 : le suivant pioche', s.rushOubli ? 'Plus qu’une carte ? Dites-le, ou piochez deux cartes' : 'Le premier sans carte gagne']
  if (s.jeu === 'huit') return ['Même enseigne ou même valeur, sinon piochez', `Le 8 change l’enseigne, l’As${s.huitDeux ? ' et le 2 font' : ' fait'} piocher deux cartes`, `Le 7 ${s.huitSept === 'saute' ? 'saute un tour, le Valet inverse le sens' : 'inverse le sens, le Valet saute un tour'}${s.huitDix ? ', le 10 rejoue' : ''}`]
  return ['Réunissez quatre cartes de même valeur', 'Prévenez votre équipier par un signe secret : c’est lui qui annonce', 'Vous voyez le signe d’en face ? Contrez !']
}
