import { useMemo } from 'react'
import type { RoomView } from '../../net/bus'
import { DEFAULT_QUIZ_SETTINGS } from '../../game/quiz/types'
import { PLAYER_PRESETS } from '../../game/config'
import { CHASE_ARENA_PICKS, CHASE_CHAR_IDS, type ChaseArenaPick } from '../../game/chase/types'
import { DEFAULT_DODGE_SETTINGS } from '../../game/dodge/types'
import { TvChase } from '../tv/chase/TvChase'
import { TvChaseSelect } from '../tv/chase/TvChaseSelect'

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
  const room: RoomView = {
    code: '0000',
    joinUrl: 'http://localhost:5173/play?room=0000',
    stage: 'combat',
    mode: 'chase',
    boxe: { arena: 'random' },
    quiz: DEFAULT_QUIZ_SETTINGS,
    dodge: DEFAULT_DODGE_SETTINGS,
    chase: { arena },
    slots: Array(6).fill(null),
    bots: { count: n, level: 'normal' },
    roster,
    quick: false,
    game: 1,
    training: false,
    consoleOnline: true,
    arenaPick: false,
    result: null,
    quizResult: null,
    dodgeResult: null,
    chaseResult: null,
    relais: { niveau: 5, map: 'crepuscule', jouee: 'crepuscule' },
    relaisResult: null,
    quizGenerating: false,
    quizGenError: null,
  }
  if (q.get('screen') === 'select') return <TvChaseSelect roster={roster} onDone={(c) => console.log('[chase] choix', c)} />
  return <TvChase room={room} roster={roster} onOver={(r) => console.log('[chase] fin', r)} />
}
