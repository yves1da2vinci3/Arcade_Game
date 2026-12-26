/** Scène de chaque arène de Boxe Royale. */
import type { BoxeArenaId } from '../../game/boxe/arenas'
import type { ArenaScene } from './theme'
import { CASCADES } from './envs/Cascades'
import { METRO } from './envs/Metro'
import { NEON } from './envs/Neon'
import { TEMPLE } from './envs/Temple'
import { TOKYO } from './envs/Tokyo'

export const SCENES: Record<BoxeArenaId, ArenaScene> = {
  cascades: CASCADES,
  temple: TEMPLE,
  tokyo: TOKYO,
  metro: METRO,
  neon: NEON,
}
