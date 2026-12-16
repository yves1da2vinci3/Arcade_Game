/**
 * Jin-Soo : ses coups sont des animations de son modèle (capturées ou faites main, `look.moveClips`,
 * scripts/build-jinsoo.mjs).
 * Ces clips de poses ne servent qu'en repli, tant que le modèle charge : ses anciens clips de l'homme ivre
 * (`clips/drunken.ts`) et des coups proches, recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { DRUNKEN } from './drunken'
import { MUAY } from './muay'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const JINSOO: Record<
  'gvKick' | 'gvStrike1' | 'jinsooKick' | 'jinsooCoupe' | 'jinsooHook' | 'jinsooSweep' | 'jinsooCartwheel' | 'jinsooDrop' | 'jinsooKnee' | 'jinsooClub' | 'jinsooFall' | 'jinsooImmortals',
  Key[]
> = {
  // Clips GVHMR : repli sur les anciens clips de l'ivrogne, recalés sur leur impact
  gvKick: retime(DRUNKEN.drunkKick, hitAt('drunkKick'), hitAt('gvKick')),
  gvStrike1: retime(DRUNKEN.cupStrike, hitAt('cupStrike'), hitAt('gvStrike1')),
  jinsooKick: retime(DRUNKEN.drunkKick, hitAt('drunkKick'), hitAt('jinsooKick')),
  jinsooHook: retime(DRUNKEN.cupStrike, hitAt('cupStrike'), hitAt('jinsooHook')),
  // Coupe de vin : un seul impact, calé sur le backfist
  jinsooCoupe: retime(DRUNKEN.cupStrike, hitAt('cupStrike'), hitAt('jinsooCoupe', 1)),
  jinsooSweep: retime(DRUNKEN.drunkSweep, hitAt('drunkSweep'), hitAt('jinsooSweep')),
  // Tornade (deux impacts) : sa dernière touche calée sur la seconde jambe de la roue
  jinsooCartwheel: retime(TAEKWONDO.tornado, hitAt('tornado', 1), hitAt('jinsooCartwheel', 1)),
  jinsooDrop: retime(DRUNKEN.flyingKick, hitAt('flyingKick'), hitAt('jinsooDrop')),
  jinsooKnee: retime(MUAY.flyKnee, hitAt('flyKnee'), hitAt('jinsooKnee')),
  jinsooClub: retime(DRUNKEN.gourdSmash, hitAt('gourdSmash'), hitAt('jinsooClub')),
  jinsooFall: retime(DRUNKEN.drunkFall, hitAt('drunkFall'), hitAt('jinsooFall')),
  // Huit frappes : la dernière calée sur le coup de pied plongé final
  jinsooImmortals: retime(DRUNKEN.eightImmortals, hitAt('eightImmortals', 7), hitAt('jinsooImmortals', 4)),
}
