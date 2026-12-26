/** Registre des clips de coups : un clip par `ClipId` de `game/boxe/kits.ts`. */
import type { ClipId } from '../../../../game/boxe/kits'
import { evalClip, flattenClip, type FlatKey, type Key, type MovePose } from '../moves'
import { BOXE, TITAN } from './boxe'
import { CAPOEIRA } from './capoeira'
import { DRUNKEN } from './drunken'
import { JINSOO } from './jinsoo'
import { KARATE } from './karate'
import { KEN } from './ken'
import { KICKBOXING } from './kickboxing'
import { KOBRA } from './kobra'
import { MANTIS } from './mantis'
import { MUAY } from './muay'
import { LOTUS } from './lotus'
import { NOVA } from './nova'
import { ZUMBI } from './zumbi'
import { TAEKWONDO } from './taekwondo'
import { WINGCHUN } from './wingchun'

const CLIPS: Record<ClipId, Key[]> = { ...BOXE, ...TITAN, ...KICKBOXING, ...TAEKWONDO, ...MUAY, ...KARATE, ...CAPOEIRA, ...MANTIS, ...WINGCHUN, ...DRUNKEN, ...NOVA, ...LOTUS, ...ZUMBI, ...JINSOO, ...KEN, ...KOBRA }

const FLAT = Object.fromEntries(Object.entries(CLIPS).map(([id, keys]) => [id, flattenClip(keys)])) as Record<ClipId, FlatKey[]>

/** Pose du clip `id` à l'instant normalisé `p` (0..1), pour un coup du côté droit. */
export function evalMove(id: ClipId, p: number): MovePose {
  return evalClip(FLAT[id], p)
}
