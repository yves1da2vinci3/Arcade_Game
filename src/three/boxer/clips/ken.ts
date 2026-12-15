/**
 * Ken : ses coups sont des animations capturées de son modèle (Mixamo et mannequin Unreal, `look.moveClips`,
 * scripts/build-ken.mjs). Ces clips de poses ne servent qu'en repli, tant que le modèle charge : ses anciens
 * clips de karaté (`clips/karate.ts`) et des coups proches, recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { KARATE } from './karate'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const KEN: Record<'kenJab' | 'kenCross' | 'kenHook' | 'kenMma' | 'kenRound' | 'kenAxe' | 'kenSpecial', Key[]> = {
  kenJab: retime(KARATE.tsuki, hitAt('tsuki'), hitAt('kenJab')),
  kenCross: retime(KARATE.gyakuZuki, hitAt('gyakuZuki'), hitAt('kenCross')),
  kenHook: retime(BOXE.bodyHook, hitAt('bodyHook'), hitAt('kenHook')),
  kenMma: retime(KARATE.ushiroMawashi, hitAt('ushiroMawashi'), hitAt('kenMma')),
  kenRound: retime(TAEKWONDO.roundKick, hitAt('roundKick'), hitAt('kenRound')),
  kenAxe: retime(TAEKWONDO.axeKick, hitAt('axeKick'), hitAt('kenAxe')),
  // Tornade (deux impacts) : sa seconde touche calée sur celle de la spéciale
  kenSpecial: retime(TAEKWONDO.tornado, hitAt('tornado', 1), hitAt('kenSpecial', 1)),
}
