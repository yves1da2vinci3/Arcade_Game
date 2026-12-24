/**
 * Lotus : ses coups sont des animations capturées de son modèle (`look.moveClips`, scripts/build-lotus-cascadeur.mjs).
 * Ces clips de poses ne servent qu'en repli, tant que le modèle charge : des coups existants de même famille,
 * recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { DRUNKEN } from './drunken'
import { MUAY } from './muay'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'
import { WINGCHUN } from './wingchun'

export const LOTUS: Record<
  'lotusPunch' | 'lotusCrescent' | 'lotusBlock' | 'lotusSweep' | 'lotusElbow' | 'lotusBody' | 'lotusPush' | 'lotusDouble' | 'lotusCombo',
  Key[]
> = {
  lotusPunch: retime(WINGCHUN.chainPunch, hitAt('chainPunch'), hitAt('lotusPunch')),
  lotusCrescent: retime(TAEKWONDO.roundKick, hitAt('roundKick'), hitAt('lotusCrescent')),
  lotusBlock: retime(WINGCHUN.lotusStance, hitAt('lotusStance'), hitAt('lotusBlock')),
  lotusSweep: retime(DRUNKEN.drunkSweep, hitAt('drunkSweep'), hitAt('lotusSweep')),
  lotusElbow: retime(MUAY.elbow, hitAt('elbow'), hitAt('lotusElbow')),
  lotusBody: retime(BOXE.bodyHook, hitAt('bodyHook'), hitAt('lotusBody')),
  lotusPush: retime(WINGCHUN.palmStrike, hitAt('palmStrike'), hitAt('lotusPush')),
  lotusDouble: retime(TAEKWONDO.highKick, hitAt('highKick'), hitAt('lotusDouble')),
  // Tourbillon (sept impacts) : sa dernière touche calée sur la dernière de la rafale
  lotusCombo: retime(WINGCHUN.dragonWhirl, hitAt('dragonWhirl', 6), hitAt('lotusCombo', 7)),
}
