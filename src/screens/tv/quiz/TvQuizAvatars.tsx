import { useEffect, useRef, useState } from 'react'
import { Bot, Lock, Smile } from 'lucide-react'
import { listen, send, type RosterEntry } from '../../../net/bus'
import { AVATARS, avatarOf } from '../../../game/quiz/catalog'
import { AVATAR_IDS, type AvatarId, type QuizAvatarPick, type QuizBed } from '../../../game/quiz/types'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from './TvQuiz.module.css'

const PICK_TIME = 20
const randomAvatar = () => AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)]

interface Props {
  roster: RosterEntry[]
  /** Avatars de la partie précédente (« Rejouer »). */
  initial?: (AvatarId | undefined)[]
  bed: QuizBed
  onDone: (avatars: AvatarId[]) => void
}

/** Choix des mascottes : 20 s, verrouillage automatique à 0, l'hôte peut passer l'attente. */
export function TvQuizAvatars({ roster, initial, bed, onDone }: Props) {
  const n = roster.length
  const [picks, setPicks] = useState<QuizAvatarPick[]>(() =>
    roster.map((r, i) => ({ slot: r.slot, avatar: initial?.[i] ?? AVATAR_IDS[(r.slot * 2 + i) % AVATAR_IDS.length], locked: false })),
  )
  const [timeLeft, setTimeLeft] = useState(PICK_TIME)
  const picksRef = useRef(picks)
  picksRef.current = picks
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const doneRef = useRef(false)
  const [done, setDone] = useState<AvatarId[] | null>(null)
  const started = useRef(performance.now())
  const botLockAt = useRef(roster.map(() => 1.5 + Math.random() * 4))

  const update = (i: number, next: Omit<QuizAvatarPick, 'slot'>) => {
    const prev = picksRef.current[i]
    if (!prev || prev.locked || (prev.avatar === next.avatar && prev.locked === next.locked)) return
    if (next.locked) sfx.lock()
    else sfx.hover()
    const list = picksRef.current.map((x, k) => (k === i ? { ...x, ...next } : x))
    picksRef.current = list
    setPicks(list)
  }

  const lockAll = () => {
    const list = picksRef.current.map((p) => ({ ...p, locked: true }))
    picksRef.current = list
    setPicks(list)
  }

  useEffect(() => {
    music.quiz(bed, 'salon')
  }, [bed])

  // Manettes : choix, verrouillage, et « Passer » de l'hôte
  useEffect(
    () =>
      listen((m) => {
        if (doneRef.current) return
        if (m.t === 'quiz:pick') {
          const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
          if (i >= 0 && AVATAR_IDS.includes(m.avatar)) update(i, { avatar: m.avatar, locked: !!m.locked })
        } else if (m.t === 'skip' && picksRef.current.some((p) => p.locked)) {
          sfx.lock()
          lockAll()
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  // Bots : hésitent un peu, puis verrouillent
  useEffect(() => {
    const id = window.setInterval(() => {
      if (doneRef.current) return
      const t = (performance.now() - started.current) / 1000
      picksRef.current.forEach((p, i) => {
        if (p.locked || !roster[i].bot) return
        if (t >= botLockAt.current[i]) update(i, { avatar: p.avatar, locked: true })
        else if (Math.random() < 0.4) update(i, { avatar: randomAvatar(), locked: false })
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
    if (timeLeft > 0 && timeLeft <= 5) sfx.quizTick(timeLeft === 1 ? 2 : 1)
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
    sfx.quizCorrect()
    setDone(picksRef.current.map((p) => p.avatar))
  }, [allLocked, timeLeft])

  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => onDoneRef.current(done), 1500)
    return () => window.clearTimeout(id)
  }, [done])

  // Diffusion aux manettes (5 Hz)
  useEffect(() => {
    const id = window.setInterval(() => send({ t: 'quiz:avatars', picks: picksRef.current, timeLeft, done: doneRef.current }), 200)
    return () => window.clearInterval(id)
  }, [timeLeft])

  const lockedCount = picks.filter((p) => p.locked).length

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Smile size={34} />
            </div>
            <div>
              <div className={styles.kicker}>Quiz Éclair • Préparation</div>
              <h1 className={styles.title}>Choisissez votre mascotte</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.timer} ${timeLeft <= 5 ? styles.timerHot : ''}`}>
              <span>
                {lockedCount} / {n}
              </span>
              <b key={timeLeft}>{String(timeLeft).padStart(2, '0')}</b>
            </div>
          </div>
        </header>

        <section className={styles.avatarGrid}>
          {AVATARS.map((a) => {
            const here = picks.map((p, i) => ({ p, r: roster[i] })).filter((x) => x.p.avatar === a.id)
            return (
              <div key={a.id} className={`${styles.avatarCell} ${here.length ? styles.avatarCellOn : ''}`} style={{ ['--a' as string]: a.accent }}>
                <img src={a.src} alt="" />
                <span className={styles.avatarName}>{a.name}</span>
                <span className={styles.avatarDots}>
                  {here.map(({ r, p }) => (
                    <i key={r.slot} className={p.locked ? styles.dotLocked : undefined} style={{ ['--c' as string]: r.color }} />
                  ))}
                </span>
              </div>
            )
          })}
        </section>

        <section className={styles.pickRow} style={{ ['--n' as string]: n }}>
          {picks.map((p, i) => {
            const r = roster[i]
            const a = avatarOf(p.avatar)
            return (
              <article key={r.slot} className={`${styles.pickCard} ${p.locked ? styles.pickLocked : ''}`} style={{ ['--c' as string]: r.color, ['--a' as string]: a.accent }}>
                <div className={styles.pickRing}>
                  <img key={p.avatar} src={a.src} alt="" />
                </div>
                <div className={styles.pickBody}>
                  <div className={styles.pickName}>
                    {r.bot && <Bot size={22} />} {r.name}
                  </div>
                  <div className={styles.pickAvatar}>{a.name}</div>
                  <div className={styles.pickState}>
                    {p.locked ? (
                      <>
                        <Lock size={16} /> Verrouillé
                      </>
                    ) : (
                      'Choisit…'
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      </ScaledStage>
    </div>
  )
}
