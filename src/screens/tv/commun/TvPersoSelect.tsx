import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot } from 'lucide-react'
import { listen, send, type BusMsg, type RosterEntry } from '../../../net/bus'
import { ScaledStage } from '../../../components/ScaledStage'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import { TvHeader } from './TvHeader'
import ecran from './Ecran.module.css'
import styles from './TvPersoSelect.module.css'

const PICK_TIME = 20

/** Fiche d'un perso, telle que l'écran l'affiche. */
interface Fiche {
  name: string
  tagline: string
  perk: string
  accent: string
}

export interface Choix<T extends string> {
  slot: number
  id: T
  locked: boolean
}

interface Props<T extends string> {
  icon: ReactNode
  kicker: string
  title: string
  roster: RosterEntry[]
  ids: readonly T[]
  persos: Record<T, Fiche>
  /** Persos de la partie précédente (« Rejouer »). */
  initial?: (T | undefined)[]
  /** Choix envoyé par une manette, ou null si le message n'en est pas un. */
  read: (m: BusMsg) => { p: number; id: T; locked: boolean } | null
  /** État du choix, diffusé aux manettes. */
  state: (picks: Choix<T>[], timeLeft: number, done: boolean) => BusMsg
  /** Canvas des portraits 3D, posé sur tout l'écran. */
  canvas: ReactNode
  portrait: (id: T, p: { className: string; seed: number; celebrate: number }) => ReactNode
  /** Barres de caractéristiques, sous la fiche. */
  bars?: (id: T) => { label: string; value: number; color: string }[]
  onDone: (ids: T[]) => void
}

/** Choix du perso : 20 s, verrouillage automatique à 0, l'hôte peut passer l'attente. */
export function TvPersoSelect<T extends string>({ icon, kicker, title, roster, ids, persos, initial, read, state, canvas, portrait, bars, onDone }: Props<T>) {
  const n = roster.length
  const [picks, setPicks] = useState<Choix<T>[]>(() => roster.map((r, i) => ({ slot: r.slot, id: initial?.[i] ?? ids[i % ids.length], locked: false })))
  const [timeLeft, setTimeLeft] = useState(PICK_TIME)
  const picksRef = useRef(picks)
  picksRef.current = picks
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const doneRef = useRef(false)
  const [done, setDone] = useState<T[] | null>(null)
  const started = useRef(performance.now())
  const botLockAt = useRef(roster.map(() => 1.5 + Math.random() * 4))
  const [lockFx, setLockFx] = useState<number[]>(() => roster.map(() => 0))

  const commit = (list: Choix<T>[]) => {
    picksRef.current = list
    setPicks(list)
  }
  const update = (i: number, next: Omit<Choix<T>, 'slot'>) => {
    const prev = picksRef.current[i]
    if (!prev || prev.locked || (prev.id === next.id && prev.locked === next.locked)) return
    if (next.locked) {
      sfx.lock()
      setLockFx((l) => l.map((v, k) => (k === i ? v + 1 : v)))
    } else sfx.hover()
    commit(picksRef.current.map((x, k) => (k === i ? { ...x, ...next } : x)))
  }
  const lockAll = () => commit(picksRef.current.map((p) => ({ ...p, locked: true })))

  useEffect(() => {
    music.play('select')
  }, [])

  useEffect(
    () =>
      listen((m) => {
        if (doneRef.current) return
        const pick = read(m)
        if (pick) {
          const i = roster.findIndex((r) => r.slot === pick.p && !r.bot)
          if (i >= 0 && ids.includes(pick.id)) update(i, { id: pick.id, locked: !!pick.locked })
        } else if (m.t === 'skip' && picksRef.current.some((p) => p.locked)) {
          sfx.lock()
          lockAll()
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  // Bots : hésitent, puis verrouillent un perso au hasard
  useEffect(() => {
    const id = window.setInterval(() => {
      if (doneRef.current) return
      const t = (performance.now() - started.current) / 1000
      picksRef.current.forEach((p, i) => {
        if (p.locked || !roster[i].bot) return
        if (t >= botLockAt.current[i]) update(i, { id: p.id, locked: true })
        else if (Math.random() < 0.45) update(i, { id: ids[Math.floor(Math.random() * ids.length)], locked: false })
      })
    }, 700)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (timeLeft > 0 && timeLeft <= 5) sfx.beep(timeLeft === 1 ? 2 : 1)
  }, [timeLeft])

  const allLocked = picks.every((p) => p.locked)
  useEffect(() => {
    if (doneRef.current) return
    if (timeLeft === 0 && !allLocked) {
      sfx.lock()
      lockAll()
      return
    }
    if (!allLocked) return
    doneRef.current = true
    sfx.bell(2)
    setDone(picksRef.current.map((p) => p.id))
  }, [allLocked, timeLeft])

  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => onDoneRef.current(done), 1600)
    return () => window.clearTimeout(id)
  }, [done])

  useEffect(() => {
    const id = window.setInterval(() => send(state(picksRef.current, timeLeft, doneRef.current)), 200)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft])

  const lockedCount = picks.filter((p) => p.locked).length

  return (
    <div className={ecran.root}>
      <div className={ecran.bgDots} />
      {canvas}
      <ScaledStage>
        <TvHeader icon={icon} kicker={kicker} title={title}>
          <div className={`${ecran.timer} ${timeLeft <= 5 ? ecran.timerHot : ''}`}>
            <span>
              {lockedCount} / {n} verrouillés
            </span>
            <b key={timeLeft}>{String(timeLeft).padStart(2, '0')}</b>
            <em>s</em>
          </div>
        </TvHeader>

        <main className={styles.cards} style={{ ['--n' as string]: n }}>
          {picks.map((p, i) => {
            const r = roster[i]
            const l = persos[p.id]
            return (
              <article key={r.slot} className={`${styles.card} ${p.locked ? styles.cardLocked : ''}`} style={{ ['--c' as string]: r.color, ['--a' as string]: l.accent }}>
                <div className={styles.portraitWrap}>
                  {portrait(p.id, { className: styles.portrait, seed: i, celebrate: lockFx[i] })}
                  <div className={styles.portraitMask} />
                  <span className={styles.chip}>
                    {r.bot ? <Bot size={14} /> : `J${r.slot + 1} •`} {r.bot ? r.name : l.name}
                  </span>
                  <span className={styles.dots}>
                    {ids.map((id) => (
                      <i key={id} className={id === p.id ? styles.dotOn : undefined} style={{ ['--a' as string]: persos[id].accent }} />
                    ))}
                  </span>
                  {lockFx[i] > 0 && <div key={lockFx[i]} className={styles.lockFlash} />}
                </div>
                <div className={styles.body}>
                  <h2 key={p.id} className={styles.name}>
                    {l.name}
                  </h2>
                  <div className={styles.tagline}>{l.tagline}</div>
                  <div className={styles.perk}>{l.perk}</div>
                  {bars && (
                    <div className={styles.bars}>
                      {bars(p.id).map((b) => (
                        <div key={b.label}>
                          <div className={styles.barHead}>
                            <span>{b.label}</span>
                            <b>{b.value}</b>
                          </div>
                          <div className={styles.barTrack}>
                            <i style={{ width: `${b.value}%`, background: b.color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className={`${styles.status} ${p.locked ? styles.statusOn : ''}`}>{p.locked ? 'Verrouillé' : 'Choisit…'}</div>
                </div>
              </article>
            )
          })}
        </main>
      </ScaledStage>
    </div>
  )
}
