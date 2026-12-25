import { useEffect, useMemo } from 'react'
import type { RoomView } from '../../net/bus'
import { BOXE_ARENA_PICKS } from '../../game/arenas'
import { DEFAULT_QUIZ_SETTINGS } from '../../game/quiz/types'
import { DEFAULT_DODGE_SETTINGS } from '../../game/dodge/types'
import { PLAYER_PRESETS, screenToRing } from '../../game/config'
import { isCharacterId, type CharacterId } from '../../game/characters'
import type { ActionId } from '../../game/kits'
import type { BoxingSim } from '../../game/sim'
import type { TrainDiff } from '../../net/protocol'
import { TvFight } from '../tv/TvFight'

/**
 * Outil de développement : entraînement de Boxe Royale au clavier, sans salle ni téléphone (/dev/train).
 * ?char=titan|nova|flash|kobra|ken|mantis : boxeur joué ; ?diff=statue|balancier|garde|vive : mode du patin.
 * ?arena=cascades|temple|tokyo|metro|neon|random : arène.
 * ?vs=<boxeur> : vrai match contre ce boxeur (bot, niveau ?bot=facile|normal|fort), sans patin ;
 *   &auto=1 : le boxeur joué est aussi un bot ; &entrance=1 : avec les entrées (tournage de la vidéo promo).
 * ZQSD / WASD / flèches : se déplacer · J / K : gauche / droite · U / I : techniques · O : spéciale
 * Espace : esquive · Maj : garde · P : saisie · 1 / 2 / 3 / 4 : mode du patin (4 : en garde) · R : reset · L : esquives lentes.
 */
export function DevTrain() {
  const q = new URLSearchParams(location.search)
  const raw = q.get('char') ?? ''
  const char: CharacterId = isCharacterId(raw) ? raw : 'titan'
  const diff = (['statue', 'balancier', 'vive', 'garde'] as const).find((d) => d === q.get('diff')) ?? 'balancier'
  const arena = BOXE_ARENA_PICKS.find((a) => a === q.get('arena')) ?? 'random'
  const vsRaw = q.get('vs') ?? ''
  const vs: CharacterId | null = isCharacterId(vsRaw) ? vsRaw : null
  const bot = (['facile', 'normal', 'fort'] as const).find((b) => b === q.get('bot')) ?? 'normal'
  const auto = q.get('auto') === '1'
  const roster = useMemo(
    () => [
      { slot: 0, name: PLAYER_PRESETS[0].name, color: PLAYER_PRESETS[0].color, char, ...(vs && auto ? { bot } : {}) },
      ...(vs ? [{ slot: 1, name: PLAYER_PRESETS[1].name, color: PLAYER_PRESETS[1].color, char: vs, bot }] : []),
    ],
    [char, vs, bot, auto],
  )
  const room: RoomView = {
    code: '0000',
    joinUrl: 'http://localhost:5173/play?room=0000',
    stage: 'combat',
    mode: 'boxe',
    boxe: { arena },
    quiz: DEFAULT_QUIZ_SETTINGS,
    dodge: DEFAULT_DODGE_SETTINGS,
    chase: { arena: 'random' },
    slots: [{ slot: 0, name: PLAYER_PRESETS[0].name, color: PLAYER_PRESETS[0].color, ready: true, connected: true, host: true }, null, null, null, null, null],
    bots: { count: 0, level: 'normal' },
    roster,
    quick: false,
    game: 1,
    training: !vs,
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

  useEffect(() => {
    const sim = () => (window as unknown as { __sim?: BoxingSim }).__sim
    const held = new Set<string>()
    let started = false
    const dir = () => {
      const k = (...c: string[]) => c.some((x) => held.has(x))
      const jx = (k('d', 'arrowright') ? 1 : 0) - (k('q', 'a', 'arrowleft') ? 1 : 0)
      const jy = (k('z', 'w', 'arrowup') ? 1 : 0) - (k('s', 'arrowdown') ? 1 : 0)
      return [jx, jy] as const
    }
    const ACTIONS: Record<string, ActionId> = { j: 'L', k: 'R', u: 'T1', i: 'T2', o: 'SP' }
    const DIFFS: Record<string, TrainDiff> = { '1': 'statue', '2': 'balancier', '3': 'vive', '4': 'garde' }
    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (e.repeat) return
      held.add(key)
      const s = sim()
      if (!s) return
      if (ACTIONS[key]) s.action(0, ACTIONS[key])
      else if (key === 'p') s.grab(0)
      else if (key === ' ') {
        e.preventDefault()
        const [jx, jy] = dir()
        const [mx, mz] = screenToRing(jx, jy)
        s.dash(0, mx, mz)
      } else if (DIFFS[key]) s.trainDifficulty(DIFFS[key])
      else if (key === 'r') s.trainReset()
      else if (key === 'l') s.setSlowDash(!s.slowDash)
    }
    const up = (e: KeyboardEvent) => held.delete(e.key.toLowerCase())
    const id = window.setInterval(() => {
      const s = sim()
      if (!s) return
      if (!started) {
        started = true
        if (s.training) s.trainDifficulty(diff)
      }
      if (vs && auto) return
      const [jx, jy] = dir()
      const [mx, mz] = screenToRing(jx, jy)
      s.setInput(0, mx, mz, held.has('shift'))
    }, 50)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [diff, vs, auto])

  return <TvFight room={room} roster={roster} entrance={!!vs && q.get('entrance') === '1'} training={!vs} onOver={() => undefined} />
}
