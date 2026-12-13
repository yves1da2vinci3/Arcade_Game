/**
 * Canal de messages TV <-> manettes.
 * Démo locale : BroadcastChannel (onglets du même navigateur).
 * À remplacer par un transport réseau (WebSocket) sans changer les messages.
 */
import type { ActionId, BonusType } from '../game/config'
import type { FighterState, Phase } from '../game/sim'
import type { CharacterId } from '../game/characters'

export type ForcedState = 'normal' | 'stun' | 'danger' | 'ko'

export interface PlayerSnapshot {
  name: string
  color: string
  char: CharacterId
  hp: number
  stamina: number
  state: FighterState
  guard: boolean
  power: number
  speed: number
  wins: number
}

export interface SelectPick {
  char: CharacterId
  locked: boolean
}

export interface StateSnapshot {
  phase: Phase
  round: number
  time: number
  players: PlayerSnapshot[]
}

export type BusMsg =
  | { t: 'input'; p: number; jx: number; jy: number; guard: boolean }
  | { t: 'action'; p: number; a: ActionId; side: 'L' | 'R' }
  | { t: 'dash'; p: number; jx: number; jy: number }
  | { t: 'emote'; p: number; emoji: string }
  | { t: 'force'; p: number; state: ForcedState }
  | { t: 'state'; s: StateSnapshot }
  | { t: 'pick'; p: number; char: CharacterId; locked: boolean }
  | { t: 'select'; picks: SelectPick[]; timeLeft: number; done: boolean }
  | { t: 'event'; p: number; kind: 'hit-dealt' | 'hit-taken' | 'hit-strong' | 'ko' | 'bonus'; bonus?: BonusType }

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('arcade-boxe-royale') : null

export function send(msg: BusMsg) {
  channel?.postMessage(msg)
}

export function listen(fn: (msg: BusMsg) => void): () => void {
  if (!channel) return () => {}
  const handler = (e: MessageEvent<BusMsg>) => fn(e.data)
  channel.addEventListener('message', handler)
  return () => channel.removeEventListener('message', handler)
}
