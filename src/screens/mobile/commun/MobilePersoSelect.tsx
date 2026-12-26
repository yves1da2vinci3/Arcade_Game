import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, FastForward, Lock } from 'lucide-react'
import { listen, send, type BusMsg, type RoomView } from '../../../net/bus'
import { sfx } from '../../../audio/sfx'
import { BoutonRegles } from '../salon/ReglesPopup'
import { vibrate, type PadPlayer } from '../useController'
import styles from './Manette.module.css'

interface Props<T extends string> {
  view: RoomView
  player: PadPlayer
  ids: readonly T[]
  persos: Record<T, { name: string; tagline: string; perk: string; accent: string }>
  /** Message du choix, envoyé à la TV. */
  pick: (id: T, locked: boolean) => BusMsg
  /** État du choix diffusé par la TV, ou null si le message n'en est pas un. */
  read: (m: BusMsg) => { picks: { slot: number; id: T; locked: boolean }[]; timeLeft: number } | null
  /** Canvas des portraits 3D, posé sur tout l'écran. */
  canvas: ReactNode
  portrait: (id: T, p: { className: string; celebrate: number }) => ReactNode
  /** Barres de caractéristiques (couleur par défaut : celle du style). */
  bars?: (id: T) => { label: string; value: number; color?: string }[]
}

/** Choix du perso sur le téléphone : défiler (flèches ou glisser), puis verrouiller. La TV tient le chrono. */
export function MobilePersoSelect<T extends string>({ view, player, ids, persos, pick, read, canvas, portrait, bars }: Props<T>) {
  const [cur, setCur] = useState(0)
  const [locked, setLocked] = useState(false)
  const [tvTime, setTvTime] = useState<number | null>(null)
  const [someoneLocked, setSomeoneLocked] = useState(false)
  const [synced, setSynced] = useState(false)
  const swipe = useRef<number | null>(null)
  const id = ids[cur]
  const l = persos[id]

  useEffect(() => {
    if (!synced) return
    const msg = () => send(pick(ids[cur], locked))
    msg()
    const timer = window.setInterval(msg, 1000)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.slot, cur, locked, synced])

  useEffect(
    () =>
      listen((m) => {
        const s = read(m)
        if (!s) return
        setTvTime(s.timeLeft)
        setSomeoneLocked(s.picks.some((p) => p.locked))
        const mine = s.picks.find((p) => p.slot === player.slot)
        if (!mine) return
        if (!synced) {
          setCur(Math.max(0, ids.indexOf(mine.id)))
          setLocked(mine.locked)
          setSynced(true)
        } else if (mine.locked && !locked) {
          setCur(Math.max(0, ids.indexOf(mine.id)))
          setLocked(true)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [player.slot, locked, synced],
  )

  const change = (d: number) => {
    if (locked) return
    setCur((c) => (c + d + ids.length) % ids.length)
    setSynced(true)
    sfx.hover()
    vibrate(8)
  }
  const lock = () => {
    setLocked(true)
    setSynced(true)
    sfx.lock()
    vibrate([20, 30, 60])
  }
  const down = (e: PointerEvent) => {
    swipe.current = e.clientX
  }
  const up = (e: PointerEvent) => {
    if (swipe.current === null) return
    const dx = e.clientX - swipe.current
    swipe.current = null
    if (Math.abs(dx) > 40) change(dx < 0 ? 1 : -1)
  }

  return (
    <div className={styles.selRoot} style={{ ['--c' as string]: player.color, ['--a' as string]: l.accent }}>
      {canvas}
      <header className={styles.selHead}>
        <span className={styles.who}>
          J{player.slot + 1} • {player.name}
        </span>
        <BoutonRegles view={view} court />
        <span className={styles.selTime}>{tvTime !== null ? `${String(tvTime).padStart(2, '0')} s` : ''}</span>
      </header>
      <main className={styles.selMain} onPointerDown={down} onPointerUp={up}>
        <button type="button" className={styles.arrow} onClick={() => change(-1)} disabled={locked} aria-label="Précédent">
          <ChevronLeft size={30} />
        </button>
        {portrait(id, { className: styles.selPortrait, celebrate: locked ? 1 : 0 })}
        <div className={styles.selInfo}>
          <h1>{l.name}</h1>
          <p>{l.tagline}</p>
          <span className={styles.selPerk}>{l.perk}</span>
          {bars && (
            <div className={styles.selBars}>
              {bars(id).map((b) => (
                <span key={b.label}>
                  {b.label} <b>{b.value}</b>
                  <i>
                    <em style={{ width: `${b.value}%`, background: b.color }} />
                  </i>
                </span>
              ))}
            </div>
          )}
          <div className={styles.selDots}>
            {ids.map((x, i) => (
              <i key={x} className={i === cur ? styles.selDotOn : undefined} style={{ ['--a' as string]: persos[x].accent }} />
            ))}
          </div>
        </div>
        <button type="button" className={styles.arrow} onClick={() => change(1)} disabled={locked} aria-label="Suivant">
          <ChevronRight size={30} />
        </button>
      </main>
      <footer className={styles.selFoot}>
        {locked ? (
          <span className={styles.lockedNote}>
            <CheckCircle2 size={20} /> Verrouillé · regardez la TV
          </span>
        ) : (
          <button type="button" className={styles.lockBtn} onClick={lock}>
            <Lock size={20} /> Verrouiller {l.name}
          </button>
        )}
        {player.host && someoneLocked && (
          <button
            type="button"
            className={styles.skipBtn}
            onClick={() => {
              vibrate(20)
              send({ t: 'skip', p: player.slot })
            }}
          >
            <FastForward size={18} /> Passer l’attente
          </button>
        )}
      </footer>
    </div>
  )
}
