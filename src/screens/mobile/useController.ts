import { useEffect, useRef, useState } from 'react'
import { RULES } from '../../game/config'
import { listen, send, useRoom, type BusMsg, type ForcedState, type PlayerSnapshot } from '../../net/bus'
import type { TrainSnapshot } from '../../net/protocol'

/** Puce brève affichée sur la manette (riposte, esquive réussie, saisie à casser, astuce). */
export interface PadCue {
  id: number
  text: string
  tone: 'riposte' | 'dodged' | 'grabbed' | 'tip'
}

/** Joueur tenu par ce téléphone : place de la salle, pseudo, couleur. */
export interface PadPlayer {
  slot: number
  name: string
  color: string
  /** Hôte de la salle : peut passer les cinématiques d'entrée. */
  host?: boolean
}

const vibrate = (pattern: number | number[]) => {
  if ('vibrate' in navigator) navigator.vibrate(pattern)
}

/** État vu par la manette : son boxeur dans les instantanés de la console (10 par seconde). */
export function useController({ slot, name, color }: PadPlayer) {
  const [me, setMe] = useState<PlayerSnapshot>({
    slot,
    name,
    color,
    char: 'titan',
    hp: 100,
    stamina: 100,
    state: 'idle',
    guard: false,
    power: 0,
    speed: 0,
    wins: 0,
    cd: [0, 0, 0.5],
    combo: 0,
    dash: 0,
  })
  const [tv, setTv] = useState(false)
  const [phase, setPhase] = useState<string>('fight')
  const [flash, setFlash] = useState(0)
  const [train, setTrain] = useState<TrainSnapshot | null>(null)
  const [cue, setCue] = useState<PadCue | null>(null)
  const lastState = useRef(0)
  const cueTimer = useRef(0)

  // Coup fait pendant une coupure et abandonné : le joueur doit savoir que ce n'est pas lui
  const { dropped } = useRoom()
  const lastDropped = useRef(dropped)
  useEffect(() => {
    if (dropped === lastDropped.current) return
    lastDropped.current = dropped
    window.clearTimeout(cueTimer.current)
    setCue({ text: 'Réseau : appui perdu', tone: 'tip', id: performance.now() })
    cueTimer.current = window.setTimeout(() => setCue(null), 1200)
  }, [dropped])

  useEffect(() => {
    const off = listen((m: BusMsg) => {
      if (m.t === 'state') {
        lastState.current = performance.now()
        const p = m.s.players.find((x) => x.slot === slot)
        if (p) setMe(p)
        setPhase(m.s.phase)
        setTrain(m.s.train ?? null)
        setTv(true)
      } else if (m.t === 'event' && m.p === slot) {
        if (m.kind === 'hit-dealt') vibrate(15)
        else if (m.kind === 'hit-taken') {
          vibrate(45)
          setFlash((f) => f + 1)
        } else if (m.kind === 'hit-strong') {
          vibrate([90, 40, 140])
          setFlash((f) => f + 1)
        } else if (m.kind === 'ko') vibrate([300, 80, 400])
        else if (m.kind === 'bonus') vibrate([30, 30, 30])
        else if (m.kind === 'riposte' || m.kind === 'dodged' || m.kind === 'grabbed' || m.kind === 'dodge-tip') {
          const c: Omit<PadCue, 'id'> =
            m.kind === 'riposte'
              ? { text: 'Riposte !', tone: 'riposte' }
              : m.kind === 'dodged'
                ? { text: 'Esquivé !', tone: 'dodged' }
                : m.kind === 'grabbed'
                  ? { text: 'Dégage-toi : SAISIE !', tone: 'grabbed' }
                  : { text: 'Pichenette = esquive !', tone: 'tip' }
          vibrate(m.kind === 'dodge-tip' ? [20, 40, 20] : m.kind === 'grabbed' ? 70 : 25)
          window.clearTimeout(cueTimer.current)
          setCue({ ...c, id: performance.now() })
          cueTimer.current = window.setTimeout(() => setCue(null), m.kind === 'dodge-tip' ? 2600 : m.kind === 'grabbed' ? 650 : 1300)
        }
      }
    })
    const id = window.setInterval(() => {
      if (performance.now() - lastState.current > 1500) setTv(false)
    }, 500)
    return () => {
      off()
      window.clearInterval(id)
      window.clearTimeout(cueTimer.current)
    }
  }, [slot])

  /** Bouton « Simuler état » (développement uniquement) : pilote la console. */
  const force = (s: ForcedState) => send({ t: 'force', p: slot, state: s })

  return { me, tv, phase, flash, force, train, cue, danger: me.state !== 'ko' && me.hp <= RULES.dangerHp }
}

export { vibrate }
