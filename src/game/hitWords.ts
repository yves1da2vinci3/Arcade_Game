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
  // Coup final d'un combo : son nom, à la couleur du perso
  if (e.type === 'combo') {
    if (!e.name) return null
    const att = sim.fighters[e.who]
    return { card: e.who, text: `${e.name.toUpperCase()} !`, kind: 'strong', color: CHARACTERS[att.char].accent }
  }
  if (e.type !== 'hit') return null
  const attacker = sim.fighters[e.attacker]
  if (e.blocked) return { card: e.target, text: 'BLOQUÉ', kind: 'block', color: sim.fighters[e.target].color }
  // Techniques et spéciales : leur propre mot (la spéciale à la couleur du perso)
  if (e.word) return { card: e.attacker, text: e.word, kind: e.strong ? 'strong' : 'jab', color: e.special ? e.color : attacker.color }
  if (e.strong) return { card: e.attacker, text: pick(STRONG_WORDS), kind: 'strong', color: attacker.color }
  if (Math.random() < 0.6) return { card: e.attacker, text: pick(JAB_WORDS), kind: 'jab', color: attacker.color }
  return null
}
