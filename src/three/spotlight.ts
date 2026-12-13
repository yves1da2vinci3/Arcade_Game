/** Repères partagés par la caméra du combat et les boxeurs : ring → monde, boxeur mis en avant. */
import * as THREE from 'three'
import { RING_ROT } from '../game/config'
import type { BoxingSim } from '../game/sim'

/** Position monde d'un point du ring (le ring est tourné de RING_ROT). */
export function ringToWorld(x: number, y: number, z: number, out = new THREE.Vector3()) {
  const c = Math.cos(RING_ROT)
  const s = Math.sin(RING_ROT)
  return out.set(x * c + z * s, y, -x * s + z * c)
}

/** Boxeur mis en avant par la caméra : celui qui fait son entrée, ou le vainqueur qui danse. */
export function spotlightOf(sim: BoxingSim): { idx: number; kind: 'entrance' | 'win' } | null {
  if (sim.phase === 'entrance') return { idx: sim.entranceWho, kind: 'entrance' }
  const w = sim.phase === 'matchEnd' ? sim.matchWinner : sim.phase === 'roundEnd' ? sim.roundWinner : -1
  if (w >= 0 && sim.fighters[w]?.state !== 'ko') return { idx: w, kind: 'win' }
  return null
}
