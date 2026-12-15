/**
 * Jin-Soo : ses coups sont des animations capturées de son modèle (Mixamo, `look.moveClips`, scripts/build-jinsoo.mjs).
 * Ces clips de poses ne servent qu'en repli, tant que le modèle charge : ses anciens clips de l'homme ivre
 * (`clips/drunken.ts`) et des coups proches, recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { DRUNKEN } from './drunken'
import { MUAY } from './muay'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const JINSOO: Record<
  'jinsooKick' | 'jinsooHook' | 'jinsooSweep' | 'jinsooCartwheel' | 'jinsooDrop' | 'jinsooKnee' | 'jinsooClub' | 'jinsooImmortals',
  Key[]
> = {
  jinsooKick: retime(DRUNKEN.drunkKick, hitAt('drunkKick'), hitAt('jinsooKick')),
  jinsooHook: retime(DRUNKEN.cupStrike, hitAt('cupStrike'), hitAt('jinsooHook')),
  jinsooSweep: retime(DRUNKEN.drunkSweep, hitAt('drunkSweep'), hitAt('jinsooSweep')),
  // Tornade (deux impacts) : sa dernière touche calée sur la seconde jambe de la roue
  jinsooCartwheel: retime(TAEKWONDO.tornado, hitAt('tornado', 1), hitAt('jinsooCartwheel', 1)),
  jinsooDrop: retime(DRUNKEN.flyingKick, hitAt('flyingKick'), hitAt('jinsooDrop')),
  jinsooKnee: retime(MUAY.flyKnee, hitAt('flyKnee'), hitAt('jinsooKnee')),
  jinsooClub: retime(DRUNKEN.gourdSmash, hitAt('gourdSmash'), hitAt('jinsooClub')),
  // Huit frappes : la dernière calée sur le coup de pied plongé final
  jinsooImmortals: retime(DRUNKEN.eightImmortals, hitAt('eightImmortals', 7), hitAt('jinsooImmortals', 4)),
}
