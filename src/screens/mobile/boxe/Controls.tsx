import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Move } from 'lucide-react'
import { vibrate } from '../useController'
import { sfx } from '../../../audio/sfx'
import styles from './MobileController.module.css'

/** Poussée sèche : du centre (`low`) au bord (`high`) en moins de `ms`. */
const SNAP = { low: 0.35, high: 0.8, ms: 140 }

/**
 * Joystick virtuel. Maintenir = se déplacer.
 * « Pichenette » (pousser vite puis relâcher en < 220 ms) = esquive dans cette direction.
 * Garde tenue (`snapDash`) : la poussée sèche suffit, l'esquive part sans attendre le relâcher.
 */
export function Joystick({
  disabled,
  onMove,
  onDash,
  dashCd = 0,
  dashColor,
  dashHot,
  snapDash = false,
}: {
  disabled: boolean
  onMove: (x: number, y: number) => void
  onDash: (x: number, y: number) => void
  /** Reste de recharge de l'esquive (1 = vient de servir, 0 = prête). */
  dashCd?: number
  /** Couleur de la pastille d'esquive ; `dashHot` : recharge courte (Nova), pastille plus vive. */
  dashColor?: string
  dashHot?: boolean
  snapDash?: boolean
}) {
  const base = useRef<HTMLDivElement>(null)
  /** Relance le flash du libellé ESQUIVE à chaque déclenchement. */
  const [dashKey, setDashKey] = useState(0)
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false })
  const start = useRef({ t: 0, max: 0, x: 0, y: 0 })
  /** Dernier instant près du centre, et esquive déjà partie pour cet appui. */
  const snap = useRef({ low: 0, fired: false })
  const pid = useRef<number | null>(null)

  const fire = (x: number, y: number) => {
    snap.current.fired = true
    vibrate(20)
    setDashKey((k) => k + 1)
    onDash(x, y)
  }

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
    const now = performance.now()
    if (mag < SNAP.low) snap.current = { low: now, fired: false }
    else if (snapDash && !snap.current.fired && mag > SNAP.high && now - snap.current.low < SNAP.ms) fire(dx, -dy)
    onMove(dead ? 0 : dx, dead ? 0 : -dy)
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || pid.current !== null) return
    pid.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { t: performance.now(), max: 0, x: 0, y: 0 }
    snap.current = { low: performance.now(), fired: false }
    update(e)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === pid.current) update(e)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pid.current) return
    pid.current = null
    const s = start.current
    if (!disabled && !snap.current.fired && performance.now() - s.t < 220 && s.max > 0.6) fire(s.x, s.y)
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
      <span className={styles.stickLabel}>
        DÉPLACER · pichenette ={' '}
        <b key={dashKey} className={`${styles.dashWord} ${dashKey ? styles.dashFlash : ''}`}>
          ESQUIVE
        </b>
        <i
          className={`${styles.dashPip} ${dashCd <= 0.01 ? styles.dashReady : ''} ${dashHot ? styles.dashHot : ''}`}
          style={{ ['--k' as string]: `${Math.round((1 - dashCd) * 360)}deg`, ['--dc' as string]: dashColor ?? '#6ccff0' }}
        />
      </span>
    </div>
  )
}

/** Gros bouton de coup de base (GAUCHE / DROITE) : un appui = un coup ; enchaîner les deux boutons = combo. */
export function StrikePad({ side, disabled, icon, label, hint, onPress }: { side: 'L' | 'R'; disabled: boolean; icon: ReactNode; label: ReactNode; hint: string; onPress: () => void }) {
  const [down, setDown] = useState(false)
  const pid = useRef<number | null>(null)
  return (
    <button
      type="button"
      className={`${styles.pad} ${side === 'L' ? styles.padL : styles.padR} ${down ? styles.pad_press : ''} ${disabled ? styles.disabled : ''}`}
      onPointerDown={(e) => {
        if (disabled || pid.current !== null) return
        pid.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        vibrate(12)
        sfx.click()
        setDown(true)
        onPress()
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pid.current) return
        pid.current = null
        setDown(false)
      }}
      onPointerCancel={() => {
        pid.current = null
        setDown(false)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className={styles.padIcon}>{icon}</span>
      <span className={styles.padLabel}>{label}</span>
      <span className={styles.padHint}>{hint}</span>
    </button>
  )
}

/**
 * Bouton à recharge (technique ou spéciale). `cd` : reste de recharge vu par la console (1 = vient de servir, 0 = prêt).
 * Un voile se retire autour du bouton pendant la recharge ; il vibre et clignote quand le coup est de nouveau prêt.
 */
export function CooldownBtn({
  lines,
  color,
  cd,
  seconds,
  special,
  disabled,
  onPress,
}: {
  lines: [string, string?]
  color: string
  cd: number
  /** Durée totale de la recharge, pour afficher les secondes restantes. */
  seconds: number
  special?: boolean
  disabled: boolean
  onPress: () => void
}) {
  // Appui : la recharge s'affiche tout de suite, sans attendre l'instantané suivant de la console
  const [sent, setSent] = useState(0)
  const [ready, setReady] = useState(0)
  const shown = Math.max(cd, sent)
  const charging = shown > 0.01
  const was = useRef(charging)
  useEffect(() => {
    if (was.current && !charging) {
      vibrate(special ? [25, 30, 25] : 18)
      setReady((n) => n + 1)
    }
    was.current = charging
  }, [charging, special])
  useEffect(() => {
    if (!sent) return
    const id = window.setTimeout(() => setSent(0), 350)
    return () => window.clearTimeout(id)
  }, [sent])
  const left = Math.ceil(shown * seconds)
  return (
    <button
      type="button"
      className={`${styles.cdBtn} ${special ? styles.cdSpecial : ''} ${charging ? styles.cdCharging : ''} ${disabled ? styles.disabled : ''}`}
      style={{ ['--mc' as string]: color, ['--cd' as string]: shown }}
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault()
        if (disabled) return
        if (charging) {
          vibrate(5)
          return
        }
        vibrate(special ? [20, 20, 50] : 16)
        sfx.click()
        setSent(1)
        onPress()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className={styles.cdVeil} />
      {ready > 0 && !charging && <span key={ready} className={styles.cdReady} />}
      <span className={styles.cdLabel}>
        {lines[0]}
        {lines[1] && (
          <>
            <br />
            {lines[1]}
          </>
        )}
      </span>
      {charging && <span className={styles.cdLeft}>{left}</span>}
    </button>
  )
}

/** Saisie : un appui = un essai. `alert` : le boxeur est tenu, un appui immédiat le dégage. */
export function GrabPad({ disabled, alert, onPress, children }: { disabled: boolean; alert: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`${styles.grab} ${alert ? styles.grabAlert : ''} ${disabled ? styles.disabled : ''}`}
      onPointerDown={(e) => {
        e.preventDefault()
        if (disabled) return
        vibrate(14)
        sfx.click()
        onPress()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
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
