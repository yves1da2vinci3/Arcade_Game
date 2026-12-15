/**
 * Ken : ses coups sont des animations capturées de son modèle (Mixamo et mannequin Unreal, `look.moveClips`,
 * scripts/build-ken.mjs). Ces clips de poses ne servent qu'en repli, tant que le modèle charge : ses anciens
 * clips de karaté (`clips/karate.ts`) et des coups proches, recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { DRUNKEN } from './drunken'
import { KARATE } from './karate'
import { MUAY } from './muay'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const KEN: Record<'kenJab' | 'kenCross' | 'kenHook' | 'kenMma' | 'kenAxe' | 'kenBack' | 'kenPush' | 'kenSpecial', Key[]> = {
  kenJab: retime(KARATE.tsuki, hitAt('tsuki'), hitAt('kenJab')),
  kenCross: retime(KARATE.gyakuZuki, hitAt('gyakuZuki'), hitAt('kenCross')),
  kenHook: retime(BOXE.bodyHook, hitAt('bodyHook'), hitAt('kenHook')),
  kenMma: retime(KARATE.ushiroMawashi, hitAt('ushiroMawashi'), hitAt('kenMma')),
  kenAxe: retime(TAEKWONDO.axeKick, hitAt('axeKick'), hitAt('kenAxe')),
  kenBack: retime(TAEKWONDO.backKick, hitAt('backKick'), hitAt('kenBack')),
  kenPush: retime(MUAY.teep, hitAt('teep'), hitAt('kenPush')),
  // Coup de pied volant : son impact calé sur la dernière touche de la spéciale
  kenSpecial: retime(DRUNKEN.flyingKick, hitAt('flyingKick'), hitAt('kenSpecial', 3)),
}
