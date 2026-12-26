import { useMemo } from 'react'
import { PLAYER_PRESETS } from '../../game/config'
import { CHASE_ARENA_PICKS, CHASE_CHAR_IDS, type ChaseArenaPick } from '../../game/chase/types'
import { TvChase } from '../tv/chase/TvChase'
import { TvChaseSelect } from '../tv/chase/TvChaseSelect'
import { salleFictive } from './salle'

/**
 * Outil de développement : une partie de Chat & Souris entre bots, sans salle ni téléphone (/dev/chase).
 * ?n=2..4 : nombre de bots (au-delà de 2 : tournoi) ; ?arena=abidjan|dojo|cargo|stade|random ;
 * ?screen=select : écran de choix des coureurs.
 */
export function DevChase() {
  const q = new URLSearchParams(location.search)
  const n = Math.max(2, Math.min(4, Number(q.get('n')) || 2))
  const a = q.get('arena') as ChaseArenaPick | null
  const arena: ChaseArenaPick = a && CHASE_ARENA_PICKS.includes(a) ? a : 'random'
  const roster = useMemo(
    () => PLAYER_PRESETS.slice(0, n).map((p, i) => ({ slot: i, name: p.name, color: p.color, char: CHASE_CHAR_IDS[i % CHASE_CHAR_IDS.length], bot: 'normal' as const })),
    [n],
  )
  const room = salleFictive({
    mode: 'chase',
    chase: { arena },
    bots: { count: n, level: 'normal' },
    roster,
  })
  if (q.get('screen') === 'select') return <TvChaseSelect roster={roster} onDone={(c) => console.log('[chase] choix', c)} />
  return <TvChase room={room} roster={roster} onOver={(r) => console.log('[chase] fin', r)} />
}
