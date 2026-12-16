/**
 * Kobra : ses coups sont des animations capturées de son modèle (Mixamo, mannequin Unreal et MotionSmith,
 * `look.moveClips`, scripts/build-kobra.mjs). Ces clips de poses ne servent qu'en repli, tant que le modèle charge :
 * ses anciens clips de muay-thaï (`clips/muay.ts`) et des coups proches, recalés sur les impacts de la capture.
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { MUAY } from './muay'
import { hitAt, retime } from './util'

export const KOBRA: Record<'kobraJab' | 'kobraCross' | 'kobraTeep' | 'kobraMiddle' | 'kobraElbowDown' | 'kobraElbow' | 'kobraSpin' | 'kobraClinch' | 'kobraSpecial', Key[]> = {
  kobraJab: retime(BOXE.jab, hitAt('jab'), hitAt('kobraJab')),
  kobraCross: retime(BOXE.cross, hitAt('cross'), hitAt('kobraCross')),
  kobraTeep: retime(MUAY.teep, hitAt('teep'), hitAt('kobraTeep')),
  kobraMiddle: retime(MUAY.midKick, hitAt('midKick'), hitAt('kobraMiddle')),
  kobraElbowDown: retime(MUAY.downElbow, hitAt('downElbow'), hitAt('kobraElbowDown')),
  kobraElbow: retime(MUAY.elbow, hitAt('elbow'), hitAt('kobraElbow')),
  kobraSpin: retime(MUAY.spinElbow, hitAt('spinElbow'), hitAt('kobraSpin')),
  kobraClinch: retime(MUAY.clinchKnee, hitAt('clinchKnee', 1), hitAt('kobraClinch', 1)),
  // Ancienne Fureur du Cobra : son coup final calé sur l'uppercut
  kobraSpecial: retime(MUAY.venomStrike, hitAt('venomStrike', 2), hitAt('kobraSpecial', 3)),
}
