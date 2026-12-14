import { useEffect, useRef, useState } from 'react'
import { Bot, Volleyball } from 'lucide-react'
import { listen, send, type RosterEntry } from '../../../net/bus'
import { LAUNCHERS, launcherOf } from '../../../game/dodge/launchers'
import { LAUNCHER_IDS, type BallId, type DodgePick, type LauncherId } from '../../../game/dodge/types'
import { LauncherPortrait3D, LauncherPortraitCanvas } from '../../../three/dodge/LauncherPortrait3D'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from './TvDodgeScreens.module.css'

const PICK_TIME = 20

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={styles.bar}>
      <div className={styles.barHead}>
        <span>{label}</span>
        <b>{value}</b>
      </div>
      <div className={styles.barTrack}>
        <i style={{ width: `${value}%`, background: color }} />
      </div>
    </div>
  )
}

interface Props {
  roster: RosterEntry[]
  /** Balle de la partie : chaque lanceur fait son geste avec elle. */
  ball: BallId
  /** Lanceurs de la partie précédente (« Rejouer »). */
  initial?: (LauncherId | undefined)[]
  onDone: (launchers: LauncherId[]) => void
}

/** Choix du lanceur : 20 s, verrouillage automatique à 0, l'hôte peut passer l'attente. */
export function TvDodgeSelect({ roster, ball, initial, onDone }: Props) {
  const n = roster.length
  const [picks, setPicks] = useState<DodgePick[]>(() => roster.map((r, i) => ({ slot: r.slot, launcher: initial?.[i] ?? LAUNCHER_IDS[i % LAUNCHER_IDS.length], locked: false })))
  const [timeLeft, setTimeLeft] = useState(PICK_TIME)
  const picksRef = useRef(picks)
  picksRef.current = picks
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const doneRef = useRef(false)
  const [done, setDone] = useState<LauncherId[] | null>(null)
  const started = useRef(performance.now())
  const botLockAt = useRef(roster.map(() => 1.5 + Math.random() * 4))
  const [lockFx, setLockFx] = useState<number[]>(() => roster.map(() => 0))

  const commit = (list: DodgePick[]) => {
    picksRef.current = list
    setPicks(list)
  }
  const update = (i: number, next: Omit<DodgePick, 'slot'>) => {
    const prev = picksRef.current[i]
    if (!prev || prev.locked || (prev.launcher === next.launcher && prev.locked === next.locked)) return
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
        if (m.t === 'dodge:pick') {
          const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
          if (i >= 0 && LAUNCHER_IDS.includes(m.launcher)) update(i, { launcher: m.launcher, locked: !!m.locked })
        } else if (m.t === 'skip' && picksRef.current.some((p) => p.locked)) {
          sfx.lock()
          lockAll()
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  // Bots : hésitent, puis verrouillent un lanceur au hasard
  useEffect(() => {
    const id = window.setInterval(() => {
      if (doneRef.current) return
      const t = (performance.now() - started.current) / 1000
      picksRef.current.forEach((p, i) => {
        if (p.locked || !roster[i].bot) return
        if (t >= botLockAt.current[i]) update(i, { launcher: p.launcher, locked: true })
        else if (Math.random() < 0.45) update(i, { launcher: LAUNCHER_IDS[Math.floor(Math.random() * LAUNCHER_IDS.length)], locked: false })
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
    setDone(picksRef.current.map((p) => p.launcher))
  }, [allLocked, timeLeft])

  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => onDoneRef.current(done), 1600)
    return () => window.clearTimeout(id)
  }, [done])

  useEffect(() => {
    const id = window.setInterval(() => send({ t: 'dodge:select', picks: picksRef.current, timeLeft, done: doneRef.current }), 200)
    return () => window.clearInterval(id)
  }, [timeLeft])

  const lockedCount = picks.filter((p) => p.locked).length

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <LauncherPortraitCanvas />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Volleyball size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Dodgeball Royale • Préparation</div>
              <h1 className={styles.title}>Choisissez votre Lanceur</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.timer} ${timeLeft <= 5 ? styles.timerHot : ''}`}>
              <span>
                {lockedCount} / {n} verrouillés
              </span>
              <b key={timeLeft}>{String(timeLeft).padStart(2, '0')}</b>
              <em>s</em>
            </div>
          </div>
        </header>

        <main className={styles.cards} style={{ ['--n' as string]: n }}>
          {picks.map((p, i) => {
            const r = roster[i]
            const l = launcherOf(p.launcher)
            return (
              <article key={r.slot} className={`${styles.card} ${p.locked ? styles.cardLocked : ''}`} style={{ ['--c' as string]: r.color, ['--a' as string]: l.accent }}>
                <div className={styles.portraitWrap}>
                  <LauncherPortrait3D id={p.launcher} className={styles.portrait} iconSize={n > 4 ? 44 : 60} seed={i} celebrate={lockFx[i]} ball={ball} />
                  <div className={styles.portraitMask} />
                  <span className={styles.chip}>
                    {r.bot ? <Bot size={14} /> : `J${r.slot + 1} •`} {r.bot ? r.name : l.name}
                  </span>
                  <span className={styles.dots}>
                    {LAUNCHER_IDS.map((id) => (
                      <i key={id} className={id === p.launcher ? styles.dotOn : undefined} style={{ ['--a' as string]: LAUNCHERS[id].accent }} />
                    ))}
                  </span>
                  {lockFx[i] > 0 && <div key={lockFx[i]} className={styles.lockFlash} />}
                </div>
                <div className={styles.body}>
                  <h2 key={p.launcher} className={styles.name}>
                    {l.name}
                  </h2>
                  <div className={styles.tagline}>{l.tagline}</div>
                  <div className={styles.perk}>{l.perk}</div>
                  <div className={styles.bars}>
                    <Bar label="Puissance" value={l.power} color={l.accent} />
                    <Bar label="Vitesse" value={l.speed} color="var(--stamina)" />
                  </div>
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
