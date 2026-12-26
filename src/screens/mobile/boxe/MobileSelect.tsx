import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, Zap } from 'lucide-react'
import { KITS, kitNames, seqLabel } from '../../../game/boxe/kits'
import { CHARACTERS, CHARACTER_IDS } from '../../../game/boxe/characters'
import { listen, send, type RoomView } from '../../../net/bus'
import { Portrait } from '../../../three/boxe/Portrait'
import { sfx } from '../../../audio/sfx'
import { RotateHint } from '../RotateHint'
import { BoutonRegles } from '../salon/ReglesPopup'
import { vibrate, type PadPlayer } from '../useController'
import styles from './MobileSelect.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Vignettes : grille presque carrée (9 boxeurs : 3 × 3), toutes visibles sans défilement. */
const THUMB_COLS = Math.ceil(Math.sqrt(CHARACTER_IDS.length))

/** Choix du boxeur sur le téléphone (paysage). La TV tient le chrono et passe à l'étape suivante. */
export function MobileSelect({ view, player }: { view: RoomView; player: PadPlayer }) {
  const idx = player.slot
  const [cur, setCur] = useState(0)
  const [locked, setLocked] = useState(false)
  const [lockFx, setLockFx] = useState(0)
  const [tvTime, setTvTime] = useState<number | null>(null)
  /** Le choix proposé par la TV a été repris (on n'envoie rien avant, pour ne pas l'écraser). */
  const [synced, setSynced] = useState(false)
  const swipe = useRef<{ x: number; id: number } | null>(null)
  const char = CHARACTERS[CHARACTER_IDS[cur]]

  // Envoi du choix (et rappel régulier, au cas où un message se perde)
  useEffect(() => {
    if (!synced) return
    const msg = () => send({ t: 'pick', p: idx, char: CHARACTER_IDS[cur], locked })
    msg()
    const id = window.setInterval(msg, 1000)
    return () => window.clearInterval(id)
  }, [idx, cur, locked, synced])

  // État de la TV : chrono, choix de départ, verrouillage forcé à la fin du temps
  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'select') return
        setTvTime(m.timeLeft)
        const mine = m.picks.find((p) => p.slot === idx)
        if (!mine) return
        if (!synced) {
          // Premier message, ou reconnexion : on reprend l'état connu de la TV
          setCur(CHARACTER_IDS.indexOf(mine.char))
          setLocked(mine.locked)
          setSynced(true)
        } else if (mine.locked && !locked) {
          setCur(CHARACTER_IDS.indexOf(mine.char))
          setLocked(true)
        }
      }),
    [idx, locked, synced],
  )

  const change = (d: number) => {
    if (locked) return
    setCur((c) => (c + d + CHARACTER_IDS.length) % CHARACTER_IDS.length)
    setSynced(true)
    sfx.hover()
    vibrate(8)
  }
  const pick = (i: number) => {
    if (locked || i === cur) return
    setCur(i)
    setSynced(true)
    sfx.hover()
    vibrate(8)
  }
  const lock = () => {
    setLocked(true)
    setSynced(true)
    setLockFx((n) => n + 1)
    sfx.lock()
    vibrate([20, 30, 60])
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
          {player.name}
        </span>
        <span className={styles.heading}>Choisissez votre boxeur</span>
        <BoutonRegles view={view} court />
        <span className={styles.timer}>{tvTime === null ? '—' : <b key={tvTime}>{tvTime}</b>} s</span>
      </header>

      <main className={styles.main}>
        <section className={`${styles.hero} ${locked ? styles.heroLocked : ''}`} onPointerDown={down} onPointerUp={up}>
          <div className={styles.portraitWrap}>
            <Portrait className={styles.portrait} charId={char.id} framing="full" celebrate={lockFx} />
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
              <h1 key={char.id} className={char.fullName ? styles.longName : undefined}>
                {char.fullName ?? char.name}
              </h1>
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
            <div className={styles.kit}>
              {kitNames(KITS[char.id]).join(' · ')}
              <br />
              Combos : {KITS[char.id].combos.map((c) => seqLabel(c.seq)).join('  ·  ')}
            </div>
            <div className={styles.perk}>{char.perk}</div>
          </div>
        </section>

        <section className={styles.side}>
          <div className={styles.thumbs} style={{ ['--cols' as string]: THUMB_COLS, ['--rows' as string]: Math.ceil(CHARACTER_IDS.length / THUMB_COLS) }}>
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
