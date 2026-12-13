import { useEffect, useRef, useState } from 'react'
import { RULES } from '../../game/config'
import { listen, send, type BusMsg, type ForcedState, type PlayerSnapshot } from '../../net/bus'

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
  })
  const [tv, setTv] = useState(false)
  const [phase, setPhase] = useState<string>('fight')
  const [flash, setFlash] = useState(0)
  const lastState = useRef(0)

  useEffect(() => {
    const off = listen((m: BusMsg) => {
      if (m.t === 'state') {
        lastState.current = performance.now()
        const p = m.s.players.find((x) => x.slot === slot)
        if (p) setMe(p)
        setPhase(m.s.phase)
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
      }
    })
    const id = window.setInterval(() => {
      if (performance.now() - lastState.current > 1500) setTv(false)
    }, 500)
    return () => {
      off()
      window.clearInterval(id)
    }
  }, [slot])

  /** Bouton « Simuler état » (développement uniquement) : pilote la console. */
  const force = (s: ForcedState) => send({ t: 'force', p: slot, state: s })

  return { me, tv, phase, flash, force, danger: me.state !== 'ko' && me.hp <= RULES.dangerHp }
}

export { vibrate }
