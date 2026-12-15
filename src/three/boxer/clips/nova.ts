/**
 * Nova : ses coups sont des animations capturées de son modèle (Mixamo, `look.moveClips`, scripts/build-nova.mjs).
 * Ces clips de poses ne servent qu'en repli, tant que le modèle charge : des coups existants de même famille,
 * recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { DRUNKEN } from './drunken'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const NOVA: Record<'novaJab' | 'novaCross' | 'novaSide' | 'novaRound' | 'novaJump' | 'novaFlying' | 'novaHurricane' | 'novaDouble', Key[]> = {
  novaJab: retime(BOXE.jab, hitAt('jab'), hitAt('novaJab')),
  novaCross: retime(BOXE.cross, hitAt('cross'), hitAt('novaCross')),
  novaSide: retime(TAEKWONDO.sideKick, hitAt('sideKick'), hitAt('novaSide')),
  // Tornade (deux impacts), sans recalage : avancer ses touches ferait claquer l'armé du pied
  novaDouble: TAEKWONDO.tornado,
  novaRound: retime(TAEKWONDO.roundKick, hitAt('roundKick'), hitAt('novaRound')),
  novaJump: retime(TAEKWONDO.highKick, hitAt('highKick'), hitAt('novaJump')),
  novaFlying: retime(DRUNKEN.flyingKick, hitAt('flyingKick'), hitAt('novaFlying')),
  // Tornade (deux impacts) : sa dernière touche calée sur la dernière du tourbillon
  novaHurricane: retime(TAEKWONDO.tornado, hitAt('tornado', 1), hitAt('novaHurricane', 3)),
}
