/**
 * Tri des ordres d'une manette à l'arrivée sur la console. Chaque ordre part par deux chemins (liaison directe et
 * serveur de salle) : le premier arrivé compte, l'autre est ignoré. Une coupure de l'un ne perd ni ne double rien.
 */
import type { BusMsg, Stamp } from './protocol'

/** Un coup resté bloqué plus longtemps que cela dans le réseau ne part plus : il tomberait à contretemps. */
export const STALE = 400 // ms
const FRESH_ONLY = new Set<BusMsg['t']>(['action', 'dash', 'grab'])
/** Numéros d'appuis gardés pour reconnaître un doublon. */
const MEMORY = 128

interface Pad {
  sid: string
  input: number
  seen: number[]
  /** Plus petit écart récent entre les deux horloges : le trajet le plus rapide. */
  offset: number
}

export class Inbox {
  private pads = new Map<number, Pad>()

  /** Vrai si l'ordre doit être joué. `now` : horloge de la console (ms). */
  accept(slot: number, msg: BusMsg & { k?: Stamp }, now: number): boolean {
    if (!Array.isArray(msg.k)) return true
    const [sid, n, at] = msg.k
    let pad = this.pads.get(slot)
    if (!pad || pad.sid !== sid) this.pads.set(slot, (pad = { sid, input: -1, seen: [], offset: Infinity }))
    // Se relâche peu à peu (2 ms par ordre) : si la liaison directe tombe, le trajet par le serveur devient la référence
    pad.offset = Math.min(pad.offset + 2, now - at)
    if (msg.t === 'input') {
      // Seul le dernier état compte
      if (n <= pad.input) return false
      pad.input = n
      return true
    }
    if (pad.seen.includes(n)) return false
    pad.seen.push(n)
    if (pad.seen.length > MEMORY) pad.seen.shift()
    return !FRESH_ONLY.has(msg.t) || now - at - pad.offset <= STALE
  }
}
