/** Paquets de cartes, mélange et valeur des cartes. */
import { COULEURS, ENSEIGNES, type Carte, type Teinte } from './types'

export type Rng = () => number

/** Tirage reproductible (mulberry32), pour les essais. */
export function graine(s: number): Rng {
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function melange<T>(l: T[], rng: Rng): T[] {
  const a = [...l]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const VALEURS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R']

const numerote = (l: [string, Teinte | null][]): Carte[] => l.map(([v, c], id) => ({ id, v, c }))

/** 52 cartes ; deux paquets à cinq ou six joueurs. */
export const paquet52 = (fois = 1) => numerote(Array.from({ length: fois }, () => ENSEIGNES.flatMap((c) => VALEURS.map((v): [string, Teinte] => [v, c]))).flat())

/** Card Rush, 108 cartes : un 0 et deux exemplaires du reste par couleur, quatre jokers, quatre +4. */
export const paquetRush = () =>
  numerote([
    ...COULEURS.flatMap((c) => ['0', ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '+2', 'inverse', 'passe'].flatMap((v) => [v, v])].map((v): [string, Teinte] => [v, c])),
    ...['joker', '+4'].flatMap((v) => Array.from({ length: 4 }, (): [string, null] => [v, null])),
  ])

/** Points d'une carte restée en main, donnés au gagnant de la manche. */
export function points(carte: Carte, jeu: 'rush' | 'huit') {
  const n = Number(carte.v)
  if (jeu === 'rush') return carte.v === 'joker' || carte.v === '+4' ? 50 : Number.isNaN(n) || carte.v === '+2' ? 20 : n
  return carte.v === '8' ? 50 : carte.v === 'A' ? 20 : Number.isNaN(n) ? 10 : n
}
