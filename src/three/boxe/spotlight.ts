/** Repères partagés par la caméra du combat et les boxeurs : ring → monde, boxeur mis en avant. */
import * as THREE from 'three'
import { RING_ROT } from '../../game/boxe/config'
import type { BoxingSim, Fighter } from '../../game/boxe/sim'
import { ENTRANCE_WALK } from './boxer/showClips'

/** Position monde d'un point du ring (le ring est tourné de RING_ROT). */
export function ringToWorld(x: number, y: number, z: number, out = new THREE.Vector3()) {
  const c = Math.cos(RING_ROT)
  const s = Math.sin(RING_ROT)
  return out.set(x * c + z * s, y, -x * s + z * c)
}

/** Boxeur mis en avant par la caméra : celui qui fait son entrée, ou le vainqueur qui danse. */
export function spotlightOf(sim: BoxingSim): { idx: number; kind: 'entrance' | 'win' } | null {
  if (sim.phase === 'entrance') return sim.entranceWho < sim.fighters.length ? { idx: sim.entranceWho, kind: 'entrance' } : null
  const w = sim.phase === 'matchEnd' ? sim.matchWinner : sim.phase === 'roundEnd' ? sim.roundWinner : -1
  if (w >= 0 && sim.fighters[w]?.state !== 'ko') return { idx: w, kind: 'win' }
  return null
}

/**
 * Descente de la tête de chaque boxeur sous sa hauteur au repos (m, monde), publiée à chaque image (Boxer) : la
 * caméra de l'entrée et de la victoire suit un perso qui s'agenouille. 0 (ou absent) : debout ou sans modèle.
 */
export const headDrops: number[] = []

/** Écart horizontal du buste de chaque boxeur à sa position (monde), publié à chaque image (Boxer) : cf. `BoxerRig.bodyShift`. */
export const bodyShifts: THREE.Vector3[] = []

/** Distance parcourue pendant la marche d'entrée (depuis l'extérieur du ring, en mètres). */
const WALK_IN = 2.6

/**
 * Position (repère du ring) d'un boxeur pendant son entrée, à l'instant normalisé `p` :
 * il arrive de l'extérieur, dans l'axe centre → sa place, et ralentit en arrivant.
 */
export function entrancePos(f: Fighter, p: number, out: { x: number; z: number }) {
  const k = Math.min(1, p / ENTRANCE_WALK)
  const left = WALK_IN * Math.pow(1 - k, 1.6)
  const len = Math.hypot(f.x, f.z) || 1
  out.x = f.x + (f.x / len) * left
  out.z = f.z + (f.z / len) * left
  return out
}

/** Fin du plan rapproché de l'entrée (réplique sous-titrée) ; ensuite, pose signature. */
export const ENTRANCE_CLOSE_END = 0.62

/** Plan de l'entrée : 0 = arrivée (contre-plongée), 1 = gros plan (réplique), 2 = signature. */
export const entranceShot = (p: number) => (p < ENTRANCE_WALK ? 0 : p < ENTRANCE_CLOSE_END ? 1 : 2)
