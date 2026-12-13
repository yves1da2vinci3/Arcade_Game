import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, Zap } from 'lucide-react'
import { PLAYER_PRESETS } from '../../game/config'
import { CHARACTERS, CHARACTER_IDS, resolveCharacters } from '../../game/characters'
import { listen, send } from '../../net/bus'
import { Portrait, PortraitCanvas } from '../../three/Portrait'
import { sfx } from '../../audio/sfx'
import { RotateHint } from './RotateHint'
import { usePlayerIndex, vibrate } from './useController'
import styles from './MobileSelect.module.css'

/** Choix du boxeur sur le téléphone (paysage). Suit la TV si elle est ouverte. */
export function MobileSelect() {
  const idx = usePlayerIndex()
  const navigate = useNavigate()
  const player = PLAYER_PRESETS[idx]
  const [cur, setCur] = useState(() => CHARACTER_IDS.indexOf(resolveCharacters('', idx + 1)[idx]))
  const [locked, setLocked] = useState(false)
  const [lockFx, setLockFx] = useState(0)
  const [tvTime, setTvTime] = useState<number | null>(null)
  const swipe = useRef<{ x: number; id: number } | null>(null)
  const left = useRef(false)
  const char = CHARACTERS[CHARACTER_IDS[cur]]

  const go = () => {
    if (left.current) return
    left.current = true
    window.setTimeout(() => navigate(`/play/tutorial?p=${idx + 1}`), 600)
  }

  // Envoi du choix (et battement régulier pour signaler une manette active)
  useEffect(() => {
    const msg = () => send({ t: 'pick', p: idx, char: CHARACTER_IDS[cur], locked })
    msg()
    const id = window.setInterval(msg, 1000)
    return () => window.clearInterval(id)
  }, [idx, cur, locked])

  // État de la TV : chrono, verrouillage forcé à la fin, passage au tutoriel
  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'select') return
        setTvTime(m.timeLeft)
        const mine = m.picks[idx]
        if (mine?.locked && !locked) {
          setCur(CHARACTER_IDS.indexOf(mine.char))
          setLocked(true)
        }
        if (m.done) go()
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idx, locked],
  )

  const change = (d: number) => {
    if (locked) return
    setCur((c) => (c + d + CHARACTER_IDS.length) % CHARACTER_IDS.length)
    sfx.hover()
    vibrate(8)
  }
  const pick = (i: number) => {
    if (locked || i === cur) return
    setCur(i)
    sfx.hover()
    vibrate(8)
  }
  const lock = () => {
    setLocked(true)
    setLockFx((n) => n + 1)
    sfx.lock()
    vibrate([20, 30, 60])
    if (tvTime === null) window.setTimeout(go, 1400) // aperçu autonome
  }

  const down = (e: PointerEvent) => {
    swipe.current = { x: e.clientX, id: e.pointerId }
  }
  const up = (e: PointerEvent) => {
    const s = swipe.current
    swipe.current = null
    if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 40) change(dx < 0 ? 1 : -1)
  }

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color, ['--accent' as string]: char.accent }}>
      <PortraitCanvas />
      <RotateHint />
      <header className={styles.top}>
        <span className={styles.chip}>
          J{idx + 1} • {player.name}
        </span>
        <span className={styles.heading}>Choisissez votre boxeur</span>
        <span className={styles.timer}>{tvTime === null ? '—' : <b key={tvTime}>{tvTime}</b>} s</span>
      </header>

      <main className={styles.main}>
        <section className={`${styles.hero} ${locked ? styles.heroLocked : ''}`} onPointerDown={down} onPointerUp={up}>
          <div className={styles.portraitWrap}>
            <Portrait className={styles.portrait} charId={char.id} framing="bust" celebrate={lockFx} />
            <div className={styles.mask} />
            <span className={styles.special}>
              <Zap size={12} fill="currentColor" /> Spéciale : {char.special}
            </span>
            {!locked && (
              <>
                <button type="button" className={`${styles.arrow} ${styles.arrowL}`} onClick={() => change(-1)} aria-label="Boxeur précédent">
                  <ChevronLeft size={22} />
                </button>
                <button type="button" className={`${styles.arrow} ${styles.arrowR}`} onClick={() => change(1)} aria-label="Boxeur suivant">
                  <ChevronRight size={22} />
                </button>
              </>
            )}
            {lockFx > 0 && <div key={lockFx} className={styles.flash} />}
          </div>
          <div className={styles.info}>
            <div className={styles.nameRow}>
              <h1 key={char.id}>{char.name}</h1>
              <span className={styles.className}>{char.className}</span>
            </div>
            <div className={styles.tagline}>{char.tagline}</div>
            {(
              [
                ['Force', char.stats.force, player.color],
                ['Vitesse', char.stats.vitesse, 'var(--stamina)'],
              ] as const
            ).map(([label, v, color]) => (
              <div key={label} className={styles.stat}>
                <div className={styles.statHead}>
                  <span>{label}</span>
                  <b>{v}</b>
                </div>
                <div className={styles.statTrack}>
                  <i style={{ width: `${v}%`, background: color }} />
                </div>
              </div>
            ))}
            <div className={styles.perk}>{char.perk}</div>
          </div>
        </section>

        <section className={styles.side}>
          <div className={styles.thumbs}>
            {CHARACTER_IDS.map((id, i) => (
              <button
                key={id}
                type="button"
                className={`${styles.thumb} ${i === cur ? styles.thumbOn : ''}`}
                onClick={() => pick(i)}
                disabled={locked && i !== cur}
              >
                <Portrait className={styles.thumbPortrait} charId={id} framing="head" seed={i + 1} />
                <span className={styles.thumbMask} />
                <span className={styles.thumbName}>{CHARACTERS[id].name}</span>
              </button>
            ))}
          </div>
          {locked ? (
            <div className={styles.lockedRow}>
              <span className={styles.lockedBadge}>
                <Lock size={18} /> Verrouillé — en attente des autres…
              </span>
              <button type="button" className={styles.change} onClick={() => setLocked(false)}>
                Changer
              </button>
            </div>
          ) : (
            <button type="button" className={styles.cta} onClick={lock}>
              <CheckCircle2 size={24} /> CHOISIR CE BOXEUR !
            </button>
          )}
        </section>
      </main>
    </div>
  )
}
