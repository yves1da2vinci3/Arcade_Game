import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { PLAYER_PRESETS, RULES } from '../../game/config'
import { resolveCharacters } from '../../game/characters'
import { listen, send, type BusMsg, type ForcedState, type PlayerSnapshot } from '../../net/bus'

export function usePlayerIndex() {
  const p = Number(new URLSearchParams(useLocation().search).get('p'))
  return Number.isFinite(p) && p >= 1 && p <= PLAYER_PRESETS.length ? p - 1 : 0
}

const vibrate = (pattern: number | number[]) => {
  if ('vibrate' in navigator) navigator.vibrate(pattern)
}

/**
 * État vu par la manette : suit la TV si elle est ouverte (BroadcastChannel),
 * sinon fonctionne en autonome pour prévisualiser l'interface.
 */
export function useController(idx: number) {
  const preset = PLAYER_PRESETS[idx]
  const [me, setMe] = useState<PlayerSnapshot>({
    name: preset.name,
    color: preset.color,
    char: resolveCharacters('', idx + 1)[idx],
    hp: 84,
    stamina: 100,
    state: 'idle',
    guard: false,
    power: 0,
    speed: 0,
    wins: 0,
  })
  const [tv, setTv] = useState(false)
  const [phase, setPhase] = useState<string>('fight')
  const [flash, setFlash] = useState(0)
  const lastState = useRef(0)

  useEffect(() => {
    const off = listen((m: BusMsg) => {
      if (m.t === 'state') {
        lastState.current = performance.now()
        const p = m.s.players[idx]
        if (p) setMe(p)
        setPhase(m.s.phase)
        setTv(true)
      } else if (m.t === 'event' && m.p === idx) {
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
  }, [idx])

  /** Bouton « Simuler état » : pilote la TV si connectée, sinon l'aperçu local. */
  const force = (s: ForcedState) => {
    if (tv) {
      send({ t: 'force', p: idx, state: s })
      return
    }
    setMe((m) => ({
      ...m,
      hp: s === 'normal' ? 84 : s === 'danger' ? 15 : s === 'ko' ? 0 : m.hp,
      stamina: s === 'stun' ? 0 : 100,
      state: s === 'stun' ? 'stun' : s === 'ko' ? 'ko' : 'idle',
    }))
  }

  return { me, tv, phase, flash, force, danger: me.state !== 'ko' && me.hp <= RULES.dangerHp }
}

export { vibrate }
