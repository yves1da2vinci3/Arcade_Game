import { useEffect, useRef, useState } from 'react'
import { Bot, Lock, Sparkles, Zap } from 'lucide-react'
import { KITS, kitNames } from '../../game/kits'
import { CHARACTERS, CHARACTER_IDS, defaultCharacters, type CharacterId } from '../../game/characters'
import { listen, send, type RosterEntry, type SelectPick } from '../../net/bus'
import { ScaledStage } from '../../components/ScaledStage'
import { SoundToggle } from '../../components/SoundToggle'
import { Portrait, PortraitCanvas } from '../../three/Portrait'
import { music } from '../../audio/music'
import { sfx } from '../../audio/sfx'
import styles from './TvSelect.module.css'

const SELECT_TIME = 20

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statHead}>
        <span>{label}</span>
        <b>{value}</b>
      </div>
      <div className={styles.statTrack}>
        <i style={{ width: `${value}%`, background: color }} />
      </div>
    </div>
  )
}

interface Props {
  roster: RosterEntry[]
  /** Choix de la partie précédente (« Rejouer »), sinon un boxeur différent par joueur. */
  initial?: CharacterId[]
  /** Tout le monde a verrouillé (ou temps écoulé) : boxeurs dans l'ordre du roster. */
  onDone: (chars: CharacterId[]) => void
}

export function TvSelect({ roster, initial, onDone }: Props) {
  const n = roster.length
  const [picks, setPicks] = useState<SelectPick[]>(() => {
    const def = defaultCharacters(n)
    return roster.map((r, i) => ({ slot: r.slot, char: initial?.[i] ?? def[i], locked: false }))
  })
  const [timeLeft, setTimeLeft] = useState(SELECT_TIME)
  const [lockFx, setLockFx] = useState<number[]>(() => Array(n).fill(0))
  const picksRef = useRef(picks)
  picksRef.current = picks
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const aiLockAt = useRef<number[]>(Array.from({ length: n }, () => 2 + Math.random() * 5))
  const started = useRef(performance.now())
  const doneRef = useRef(false)
  const [done, setDone] = useState<CharacterId[] | null>(null)

  const update = (p: number, next: Omit<SelectPick, 'slot'>) => {
    const prev = picksRef.current[p]
    if (!prev || (prev.char === next.char && prev.locked === next.locked)) return
    if (next.locked && !prev.locked) {
      sfx.lock()
      setLockFx((l) => l.map((v, i) => (i === p ? v + 1 : v)))
    } else if (next.char !== prev.char) sfx.hover()
    setPicks((list) => list.map((x, i) => (i === p ? { ...x, ...next } : x)))
  }

  useEffect(() => {
    music.play('select')
  }, [])

  // Manettes
  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'pick' || doneRef.current) return
        const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
        if (i >= 0) update(i, { char: m.char, locked: m.locked })
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  // Les bots choisissent au hasard, puis verrouillent
  useEffect(() => {
    const id = window.setInterval(() => {
      if (doneRef.current) return
      const elapsed = (performance.now() - started.current) / 1000
      picksRef.current.forEach((p, i) => {
        if (p.locked || !roster[i].bot) return
        if (elapsed >= aiLockAt.current[i]) update(i, { ...p, locked: true })
        else if (Math.random() < 0.45) update(i, { char: CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)], locked: false })
      })
    }, 750)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Chrono
  useEffect(() => {
    const id = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (timeLeft > 0 && timeLeft <= 5) sfx.beep(timeLeft === 1 ? 2 : 1)
  }, [timeLeft])

  // Fin de la sélection : tout le monde est verrouillé, ou le temps est écoulé
  const allLocked = picks.every((p) => p.locked)
  useEffect(() => {
    if (doneRef.current) return
    if (timeLeft === 0 && !allLocked) {
      setPicks((list) => list.map((p) => ({ ...p, locked: true })))
      sfx.lock()
      return
    }
    if (!allLocked) return
    doneRef.current = true
    const chars = picksRef.current.map((p) => p.char)
    sfx.bell(2)
    setDone(chars)
  }, [allLocked, timeLeft])

  // Passage au tutoriel (effet séparé : le tic du chrono ne doit pas annuler le délai)
  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => onDoneRef.current(done as CharacterId[]), 1800)
    return () => window.clearTimeout(id)
  }, [done])

  // Diffusion aux manettes (5 Hz)
  useEffect(() => {
    const id = window.setInterval(() => send({ t: 'select', picks: picksRef.current, timeLeft, done: doneRef.current }), 200)
    return () => window.clearInterval(id)
  }, [timeLeft])

  const lockedCount = picks.filter((p) => p.locked).length

  return (
    <div className={styles.root}>
      <PortraitCanvas />
      <ScaledStage className={styles.stage}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Sparkles size={34} />
            </div>
            <div>
              <div className={styles.kicker}>Boxe Royale • Préparation</div>
              <h1 className={styles.title}>Choisissez votre Boxeur</h1>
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
            const player = roster[i]
            const c = CHARACTERS[p.char]
            return (
              <article
                key={i}
                className={`${styles.card} ${p.locked ? styles.locked : ''}`}
                style={{ ['--c' as string]: player.color, ['--accent' as string]: c.accent }}
              >
                <div className={styles.portraitWrap}>
                  <Portrait className={styles.portrait} charId={p.char} seed={i} celebrate={lockFx[i]} framing="full" />
                  <div className={styles.portraitMask} />
                  <span className={styles.playerChip}>
                    {player.bot ? <Bot size={14} /> : `J${player.slot + 1} •`} {player.name}
                  </span>
                  <span className={styles.dots}>
                    {CHARACTER_IDS.map((id) => (
                      <i key={id} className={id === p.char ? styles.dotOn : undefined} />
                    ))}
                  </span>
                  {lockFx[i] > 0 && <div key={lockFx[i]} className={styles.lockFlash} />}
                </div>
                <div className={styles.body}>
                  <h2 key={p.char} className={styles.name}>
                    {c.name}
                  </h2>
                  <div className={styles.tagline}>{c.tagline}</div>
                  <div className={styles.special}>
                    <Zap size={16} fill="currentColor" /> Spéciale : {c.special}
                  </div>
                  <div className={styles.perk}>{c.perk}</div>
                  <div className={styles.kit}>{kitNames(KITS[p.char]).join(' · ')}</div>
                  <div className={styles.stats}>
                    <StatBar label="Force" value={c.stats.force} color={player.color} />
                    <StatBar label="Vitesse" value={c.stats.vitesse} color="var(--stamina)" />
                  </div>
                  <div className={styles.status}>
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
        </main>
      </ScaledStage>
    </div>
  )
}
