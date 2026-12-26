/**
 * Zumbi : ses coups sont des animations capturées de son modèle (Mixamo, `look.moveClips`, scripts/build-zumbi.mjs).
 * Ces clips de poses ne servent qu'en repli, tant que le modèle charge : les clips de capoeira en réserve
 * (`clips/capoeira.ts`) et des coups proches, recalés sur les impacts de la capture (`retime`).
 */
import type { Key } from '../moves'
import { CAPOEIRA } from './capoeira'
import { TAEKWONDO } from './taekwondo'
import { hitAt, retime } from './util'

export const ZUMBI: Record<
  'zumbiMartelo' | 'zumbiBencao' | 'zumbiRasteira' | 'zumbiCompasso' | 'zumbiRoda' | 'zumbiArmada' | 'zumbiMartelo3' | 'zumbiChao' | 'zumbiRasteira2',
  Key[]
> = {
  zumbiMartelo: retime(CAPOEIRA.martelo, hitAt('martelo'), hitAt('zumbiMartelo')),
  zumbiBencao: retime(CAPOEIRA.martelo, hitAt('martelo'), hitAt('zumbiBencao')),
  zumbiRasteira: retime(CAPOEIRA.rasteira, hitAt('rasteira'), hitAt('zumbiRasteira')),
  zumbiCompasso: retime(CAPOEIRA.compasso, hitAt('compasso'), hitAt('zumbiCompasso')),
  // Tornade (deux impacts) : sa dernière touche calée sur la finale de la spéciale
  zumbiRoda: retime(TAEKWONDO.tornado, hitAt('tornado', 1), hitAt('zumbiRoda', 3)),
  // Repli sans recalage : avancer son impact ferait claquer le retour en garde
  zumbiArmada: CAPOEIRA.armada,
  zumbiMartelo3: retime(CAPOEIRA.martelo, hitAt('martelo'), hitAt('zumbiMartelo3')),
  zumbiChao: retime(CAPOEIRA.meiaLua, hitAt('meiaLua'), hitAt('zumbiChao')),
  zumbiRasteira2: retime(CAPOEIRA.rasteira, hitAt('rasteira'), hitAt('zumbiRasteira2')),
}
