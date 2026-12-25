import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Bot, LampCeiling } from 'lucide-react'
import { listen, send, type RosterEntry } from '../../../net/bus'
import { CHASE_CHARS, chaseCharOf } from '../../../game/chase/chars'
import { CHASE_CHAR_IDS } from '../../../game/chase/types'
import { changerEquipe, choisir, repartir, verrouiller } from '../../../game/relais/choix'
import { TEAM_COLOR, TEAM_NAME } from '../../../game/relais/textes'
import type { RelaisPick, Team } from '../../../game/relais/types'
import { ChasePortrait3D, ChasePortraitCanvas } from '../../../three/chase/ChasePortrait3D'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import base from '../dodge/TvDodgeScreens.module.css'
import styles from './RelaisScreens.module.css'

const PICK_TIME = 25

interface Props {
  roster: RosterEntry[]
  /** Persos et équipes de la partie précédente (« Rejouer »). */
  initial?: (Pick<RelaisPick, 'char' | 'team'> | undefined)[]
  /** Un choix par joueur, dans l'ordre de `roster`. */
  onDone: (picks: RelaisPick[]) => void
}

/** Choix du perso et de l'équipe : 25 s, verrouillage automatique à 0, l'hôte peut passer l'attente. */
export function TvRelaisSelect({ roster, initial, onDone }: Props) {
  const [picks, setPicks] = useState(() => repartir(roster, initial))
  const [timeLeft, setTimeLeft] = useState(PICK_TIME)
  const [done, setDone] = useState(false)
  const picksRef = useRef(picks)
  const timeRef = useRef(timeLeft)
  timeRef.current = timeLeft
  const doneRef = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const botLockAt = useRef(roster.map(() => 1.5 + Math.random() * 3))

  const tell = () => send({ t: 'relais:select', picks: picksRef.current, timeLeft: timeRef.current, done: doneRef.current })
  const commit = (list: RelaisPick[]) => {
    const prev = picksRef.current
    if (list === prev) return
    if (list.some((p, i) => p.locked && !prev[i].locked)) sfx.lock()
    else sfx.hover()
    picksRef.current = list
    setPicks(list)
    tell()
  }

  useEffect(() => {
    music.play('select')
    const started = performance.now()
    const tick = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000)
    const share = window.setInterval(tell, 200)
    const bots = window.setInterval(() => {
      const t = (performance.now() - started) / 1000
      picksRef.current.forEach((p, i) => {
        if (!doneRef.current && p.bot && !p.locked && t > botLockAt.current[i]) commit(choisir(picksRef.current, i, p.char, true))
      })
    }, 300)
    return () => [tick, share, bots].forEach((id) => window.clearInterval(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () =>
      listen((m) => {
        if (doneRef.current) return
        if (m.t === 'skip') {
          if (picksRef.current.some((p) => p.locked && !p.bot)) commit(verrouiller(picksRef.current))
          return
        }
        if (m.t !== 'relais:pick' && m.t !== 'relais:team') return
        const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
        if (i < 0) return
        if (m.t === 'relais:team') commit(changerEquipe(picksRef.current, i))
        else if (CHASE_CHAR_IDS.includes(m.char)) commit(choisir(picksRef.current, i, m.char, !!m.locked))
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  useEffect(() => {
    if (doneRef.current) return
    if (timeLeft === 0) commit(verrouiller(picksRef.current))
    else if (timeLeft <= 5) sfx.beep(timeLeft === 1 ? 2 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft])

  const allLocked = picks.every((p) => p.locked)
  useEffect(() => {
    if (!allLocked || doneRef.current) return
    doneRef.current = true
    sfx.bell(2)
    setDone(true)
  }, [allLocked])
  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => onDoneRef.current(picksRef.current), 1600)
    return () => window.clearTimeout(id)
  }, [done])

  return (
    <div className={`${base.root} ${styles.root}`}>
      <ChasePortraitCanvas />
      <ScaledStage>
        <header className={base.header}>
          <div className={base.brand}>
            <div className={base.logo}>
              <LampCeiling size={36} />
            </div>
            <div>
              <div className={base.kicker}>Relais des Lanternes • Préparation</div>
              <h1 className={base.title}>Équipes et persos</h1>
            </div>
          </div>
          <div className={base.headerRight}>
            <SoundToggle inline />
            <div className={`${base.timer} ${timeLeft <= 5 ? base.timerHot : ''}`}>
              <span>
                {picks.filter((p) => p.locked).length} / {picks.length} verrouillés
              </span>
              <b key={timeLeft}>{String(timeLeft).padStart(2, '0')}</b>
              <em>s</em>
            </div>
          </div>
        </header>

        <main className={styles.teams}>
          {(['A', 'B'] as Team[]).map((team) => (
            <section key={team} className={styles.team} style={{ ['--t' as string]: TEAM_COLOR[team] }}>
              <h2>{TEAM_NAME[team]}</h2>
              <div className={styles.cards} data-tight={picks.length > 4 || undefined} style={{ ['--n' as string]: picks.length / 2 }}>
                {picks.map((p, i) => {
                  if (p.team !== team) return null
                  const r = roster[i]
                  const c = chaseCharOf(p.char)
                  return (
                    <article key={r.slot} className={`${base.card} ${p.locked ? base.cardLocked : ''}`} style={{ ['--c' as string]: r.color, ['--a' as string]: c.accent }}>
                      <div className={base.portraitWrap}>
                        <ChasePortrait3D id={p.char} className={base.portrait} seed={i} celebrate={p.locked ? 1 : 0} />
                        <div className={base.portraitMask} />
                        <span className={base.chip}>{r.bot ? <Bot size={20} /> : `J${r.slot + 1}`}</span>
                        <span className={base.dots}>
                          {CHASE_CHAR_IDS.map((id) => (
                            <i key={id} className={id === p.char ? base.dotOn : undefined} style={{ ['--a' as string]: CHASE_CHARS[id].accent }} />
                          ))}
                        </span>
                      </div>
                      <div className={base.body}>
                        <h3>{r.name}</h3>
                        <div className={styles.style}>{c.name}</div>
                        <div className={`${base.status} ${p.locked ? base.statusOn : p.wish ? styles.wish : ''}`} style={{ marginTop: 'auto' }}>
                          {p.locked ? 'Verrouillé' : p.wish ? <ArrowLeftRight size={22} aria-label="Veut changer d’équipe" /> : 'Choisit…'}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </main>
      </ScaledStage>
    </div>
  )
}
