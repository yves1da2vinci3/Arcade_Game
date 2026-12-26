import { useMemo } from 'react'
import { PLAYER_PRESETS } from '../../game/config'
import { BALL_IDS, DODGE_ARENA_PICKS, LAUNCHER_IDS, type BallId, type DodgeArenaPick } from '../../game/dodge/types'
import { DODGE_DEV } from '../../game/dodge/sim'
import { TvDodge } from '../tv/dodge/TvDodge'
import { TvDodgeSelect } from '../tv/dodge/TvDodgeSelect'
import { salleFictive } from './salle'

/**
 * Outil de développement : une manche de Dodgeball entre 4 bots, sans salle ni téléphone (/dev/dodge).
 * ?n=2..6 : nombre de bots ; ?ball=classic|lightning : balle ;
 * ?arena=plage|toit|gymnase|neon|random : arène ; ?layout=1..6 : layout imposé à chaque manche ;
 * ?screen=select : écran de choix des lanceurs.
 */
export function DevDodge() {
  const q = new URLSearchParams(location.search)
  const n = Math.max(2, Math.min(6, Number(q.get('n')) || 4))
  const ball = BALL_IDS.find((b) => b === q.get('ball')) ?? ('classic' as BallId)
  const arena = DODGE_ARENA_PICKS.find((a) => a === q.get('arena')) ?? ('random' as DodgeArenaPick)
  DODGE_DEV.layout = (Number(q.get('layout')) || 0) - 1
  const roster = useMemo(
    () => PLAYER_PRESETS.slice(0, n).map((p, i) => ({ slot: i, name: p.name, color: p.color, launcher: LAUNCHER_IDS[i % 4], bot: 'normal' as const })),
    [n],
  )
  const room = salleFictive({
    mode: 'dodge',
    dodge: { ball, arena },
    bots: { count: n, level: 'normal' },
    roster,
  })
  if (q.get('screen') === 'select') return <TvDodgeSelect roster={roster} ball={ball} onDone={(l) => console.log('[dodge] choix', l)} />
  return <TvDodge room={room} roster={roster} onOver={(r) => console.log('[dodge] fin', r)} />
}
