import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, FastForward, Lock } from 'lucide-react'
import { listen, send } from '../../../net/bus'
import { LAUNCHERS } from '../../../game/dodge/launchers'
import { LAUNCHER_IDS, type BallId } from '../../../game/dodge/types'
import { LauncherPortrait3D, LauncherPortraitCanvas } from '../../../three/dodge/LauncherPortrait3D'
import { sfx } from '../../../audio/sfx'
import { vibrate, type PadPlayer } from '../useController'
import styles from './MobileDodge.module.css'

/** Choix du lanceur sur le téléphone : défiler (flèches ou glisser), puis verrouiller. La TV tient le chrono. */
export function MobileDodgeSelect({ player, ball }: { player: PadPlayer; ball: BallId }) {
  const [cur, setCur] = useState(0)
  const [locked, setLocked] = useState(false)
  const [tvTime, setTvTime] = useState<number | null>(null)
  const [someoneLocked, setSomeoneLocked] = useState(false)
  const [synced, setSynced] = useState(false)
  const swipe = useRef<number | null>(null)
  const l = LAUNCHERS[LAUNCHER_IDS[cur]]

  useEffect(() => {
    if (!synced) return
    const msg = () => send({ t: 'dodge:pick', p: player.slot, launcher: LAUNCHER_IDS[cur], locked })
    msg()
    const id = window.setInterval(msg, 1000)
    return () => window.clearInterval(id)
  }, [player.slot, cur, locked, synced])

  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'dodge:select') return
        setTvTime(m.timeLeft)
        setSomeoneLocked(m.picks.some((p) => p.locked))
        const mine = m.picks.find((p) => p.slot === player.slot)
        if (!mine) return
        if (!synced) {
          setCur(Math.max(0, LAUNCHER_IDS.indexOf(mine.launcher)))
          setLocked(mine.locked)
          setSynced(true)
        } else if (mine.locked && !locked) {
          setCur(Math.max(0, LAUNCHER_IDS.indexOf(mine.launcher)))
          setLocked(true)
        }
      }),
    [player.slot, locked, synced],
  )

  const change = (d: number) => {
    if (locked) return
    setCur((c) => (c + d + LAUNCHER_IDS.length) % LAUNCHER_IDS.length)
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
      <LauncherPortraitCanvas />
      <header className={styles.selHead}>
        <span className={styles.who}>
          J{player.slot + 1} • {player.name}
        </span>
        <span className={styles.selTime}>{tvTime !== null ? `${String(tvTime).padStart(2, '0')} s` : ''}</span>
      </header>
      <main className={styles.selMain} onPointerDown={down} onPointerUp={up}>
        <button type="button" className={styles.arrow} onClick={() => change(-1)} disabled={locked} aria-label="Précédent">
          <ChevronLeft size={30} />
        </button>
        <LauncherPortrait3D id={l.id} className={styles.selPortrait} iconSize={44} celebrate={locked ? 1 : 0} ball={ball} />
        <div className={styles.selInfo}>
          <h1>{l.name}</h1>
          <p>{l.tagline}</p>
          <span className={styles.selPerk}>{l.perk}</span>
          <div className={styles.selBars}>
            <span>
              Puissance <b>{l.power}</b>
              <i>
                <em style={{ width: `${l.power}%`, background: l.accent }} />
              </i>
            </span>
            <span>
              Vitesse <b>{l.speed}</b>
              <i>
                <em style={{ width: `${l.speed}%` }} />
              </i>
            </span>
          </div>
          <div className={styles.selDots}>
            {LAUNCHER_IDS.map((id, i) => (
              <i key={id} className={i === cur ? styles.selDotOn : undefined} style={{ ['--a' as string]: LAUNCHERS[id].accent }} />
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
