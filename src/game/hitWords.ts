/**
 * Onomatopées des coups (« BAM ! », « BLOQUÉ », « K.O. ! »…), affichées sur la carte du joueur concerné
 * dans le HUD du combat TV.
 */
import { CHARACTERS } from './characters'
import type { BoxingSim, SimEvent } from './sim'

export const JAB_WORDS = ['BAM !', 'PAF !', 'POW !', 'BIM !', 'TCHAK !']
export const STRONG_WORDS = ['K-POW !', 'BOUM !', 'CRAC !', 'WHAM !']

export type HitBubbleKind = 'jab' | 'strong' | 'block' | 'ko'

export interface HitBubble {
  /** Index du joueur dont la carte affiche la bulle. */
  card: number
  text: string
  kind: HitBubbleKind
  color: string
}

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]

/**
 * Bulle à afficher pour un événement de combat, ou null.
 * Coup porté : carte de l'attaquant. Coup bloqué : carte de celui qui bloque. K.O. : carte de la victime.
 */
export function hitBubble(e: SimEvent, sim: BoxingSim): HitBubble | null {
  if (e.type === 'ko') return { card: e.target, text: 'K.O. !', kind: 'ko', color: sim.fighters[e.target].color }
  if (e.type !== 'hit') return null
  const attacker = sim.fighters[e.attacker]
  if (e.blocked) return { card: e.target, text: 'BLOQUÉ', kind: 'block', color: sim.fighters[e.target].color }
  // Coups spéciaux (front kick, high kick, coude, superman) : leur propre mot
  if (e.word) return { card: e.attacker, text: e.word, kind: e.strong ? 'strong' : 'jab', color: attacker.color }
  if (e.strong) {
    // Uppercut = spéciale du perso : couleur et onomatopée propres
    const c = CHARACTERS[e.char]
    return { card: e.attacker, text: Math.random() < 0.65 ? c.specialWord : pick(STRONG_WORDS), kind: 'strong', color: c.accent }
  }
  if (Math.random() < 0.7) return { card: e.attacker, text: pick(JAB_WORDS), kind: 'jab', color: attacker.color }
  return null
}
