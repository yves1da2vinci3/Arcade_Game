/**
 * Kobra : ses coups sont des clips reciblés de son modèle dans le Studio 3D (projet kobra, capture muay-thaï,
 * `look.moveClips`). Ces clips de poses ne servent qu'en repli, tant que le modèle charge : ses anciens clips de
 * muay-thaï (`clips/muay.ts`) et des coups proches, recalés sur les impacts de la capture.
 */
import type { Key } from '../moves'
import { MUAY } from './muay'
import { hitAt, retime } from './util'

type KobraClip = 'kobraElbowUp' | 'kobraElbow' | 'kobraKnee' | 'kobraClinch' | 'kobraFlyKnee' | 'kobraSpin' | 'kobraKick' | 'kobraTeep' | 'kobraElbowDown' | 'kobraMiddle' | 'kobraSpecial'

export const KOBRA: Record<KobraClip, Key[]> = {
  kobraKnee: retime(MUAY.knee, hitAt('knee'), hitAt('kobraKnee')),
  kobraElbow: retime(MUAY.elbow, hitAt('elbow'), hitAt('kobraElbow')),
  kobraElbowUp: retime(MUAY.downElbow, hitAt('downElbow'), hitAt('kobraElbowUp')),
  kobraSpin: retime(MUAY.midKick, hitAt('midKick'), hitAt('kobraSpin')),
  kobraKick: retime(MUAY.teep, hitAt('teep'), hitAt('kobraKick')),
  kobraTeep: retime(MUAY.teep, hitAt('teep'), hitAt('kobraTeep')),
  kobraElbowDown: retime(MUAY.downElbow, hitAt('downElbow'), hitAt('kobraElbowDown')),
  kobraMiddle: retime(MUAY.midKick, hitAt('midKick'), hitAt('kobraMiddle')),
  kobraClinch: retime(MUAY.clinchKnee, hitAt('clinchKnee', 1), hitAt('kobraClinch')),
  kobraFlyKnee: retime(MUAY.flyKnee, hitAt('flyKnee'), hitAt('kobraFlyKnee')),
  // Ancienne Fureur du Cobra : son coup final calé sur le genou
  kobraSpecial: retime(MUAY.venomStrike, hitAt('venomStrike', 2), hitAt('kobraSpecial', 2)),
}
