import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Move } from 'lucide-react'
import { RULES } from '../../game/config'
import { vibrate } from './useController'
import { sfx } from '../../audio/sfx'
import styles from './MobileController.module.css'

/**
 * Joystick virtuel. Maintenir = se déplacer.
 * « Pichenette » (pousser vite puis relâcher en < 220 ms) = esquive dans cette direction.
 */
export function Joystick({ disabled, onMove, onDash }: { disabled: boolean; onMove: (x: number, y: number) => void; onDash: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false })
  const start = useRef({ t: 0, max: 0, x: 0, y: 0 })
  const pid = useRef<number | null>(null)

  const update = (e: PointerEvent) => {
    const el = base.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const R = r.width / 2
    let dx = (e.clientX - (r.left + R)) / R
    let dy = (e.clientY - (r.top + R)) / R
    const len = Math.hypot(dx, dy)
    if (len > 1) {
      dx /= len
      dy /= len
    }
    const mag = Math.min(1, len)
    const dead = mag < 0.12
    setKnob({ x: dx, y: dy, active: true })
    if (mag > start.current.max) start.current = { ...start.current, max: mag, x: dx, y: -dy }
    onMove(dead ? 0 : dx, dead ? 0 : -dy)
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || pid.current !== null) return
    pid.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { t: performance.now(), max: 0, x: 0, y: 0 }
    update(e)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === pid.current) update(e)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pid.current) return
    pid.current = null
    const s = start.current
    if (!disabled && performance.now() - s.t < 220 && s.max > 0.6) {
      vibrate(20)
      onDash(s.x, s.y)
    }
    setKnob({ x: 0, y: 0, active: false })
    onMove(0, 0)
  }

  return (
    <div className={`${styles.stickZone} ${disabled ? styles.disabled : ''}`}>
      <div ref={base} className={styles.stickBase} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <ChevronUp className={`${styles.chev} ${styles.chevU}`} size={22} />
        <ChevronDown className={`${styles.chev} ${styles.chevD}`} size={22} />
        <ChevronLeft className={`${styles.chev} ${styles.chevL}`} size={22} />
        <ChevronRight className={`${styles.chev} ${styles.chevR}`} size={22} />
        <div
          className={`${styles.knob} ${knob.active ? styles.knobActive : ''}`}
          style={{ transform: `translate(calc(-50% + ${knob.x * 34}%), calc(-50% + ${knob.y * 34}%))` }}
        >
          <Move size={26} />
        </div>
      </div>
      <span className={styles.stickLabel}>DÉPLACER · pichenette = ESQUIVE</span>
    </div>
  )
}

/** Pad de coup : appui court = Jab ; maintien ≥ 0,5 s puis relâche = Uppercut. */
export function PunchPad({
  side,
  disabled,
  icon,
  label,
  onAction,
}: {
  side: 'L' | 'R'
  disabled: boolean
  icon: ReactNode
  label: ReactNode
  onAction: (a: 'jab' | 'charge' | 'cancel' | 'uppercut') => void
}) {
  const [phase, setPhase] = useState<'idle' | 'press' | 'charge' | 'ready'>('idle')
  const t0 = useRef(0)
  const timers = useRef<number[]>([])
  const pid = useRef<number | null>(null)
  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || pid.current !== null) return
    pid.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    t0.current = performance.now()
    vibrate(12)
    sfx.click()
    onAction('jab')
    setPhase('press')
    timers.current.push(
      window.setTimeout(() => {
        onAction('charge')
        setPhase('charge')
      }, 160),
      window.setTimeout(() => {
        vibrate(25)
        setPhase('ready')
      }, RULES.uppercut.chargeTime * 1000),
    )
  }
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== pid.current) return
    pid.current = null
    clear()
    const held = performance.now() - t0.current
    if (held >= RULES.uppercut.chargeTime * 1000) {
      vibrate([20, 20, 50])
      onAction('uppercut')
    } else if (held >= 160) onAction('cancel')
    setPhase('idle')
  }

  return (
    <button
      type="button"
      className={`${styles.pad} ${side === 'L' ? styles.padL : styles.padR} ${styles[`pad_${phase}`]} ${disabled ? styles.disabled : ''}`}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className={styles.charge} />
      <span className={styles.padIcon}>{icon}</span>
      <span className={styles.padLabel}>{label}</span>
      <span className={styles.padHint}>{phase === 'ready' ? 'RELÂCHEZ : UPPERCUT !' : phase === 'charge' ? 'Charge…' : 'Tap = Jab · Maintenir = Uppercut'}</span>
    </button>
  )
}

export function GuardPad({ disabled, active, onChange, children }: { disabled: boolean; active: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const pid = useRef<number | null>(null)
  return (
    <button
      type="button"
      className={`${styles.guard} ${active ? styles.guardOn : ''} ${disabled ? styles.disabled : ''}`}
      onPointerDown={(e) => {
        if (disabled || pid.current !== null) return
        pid.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        vibrate(10)
        onChange(true)
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pid.current) return
        pid.current = null
        onChange(false)
      }}
      onPointerCancel={() => {
        pid.current = null
        onChange(false)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  )
}
