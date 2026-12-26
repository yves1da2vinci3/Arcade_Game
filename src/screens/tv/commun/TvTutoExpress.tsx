import { useEffect, useState, type ReactNode } from 'react'
import { Smartphone, Timer, type LucideIcon } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { ScaledStage, useCountdown } from '../../../components/ScaledStage'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import { TvHeader } from './TvHeader'
import ecran from './Ecran.module.css'
import styles from './TvTutoExpress.module.css'

export interface CarteTuto {
  Icon: LucideIcon
  color: string
  title: string
  text: string
}

interface Props {
  icon: ReactNode
  kicker: string
  title: string
  /** Mot du compte à rebours : « Départ », « Coup d'envoi ». */
  start: string
  seconds: number
  cards: CarteTuto[]
  roster: RosterEntry[]
  onDone: () => void
}

/** Tutoriel express : les cartes du jeu et un compte à rebours, pendant que les manettes passent en paysage. */
export function TvTutoExpress({ icon, kicker, title, start, seconds, cards, roster, onDone }: Props) {
  const count = useCountdown(seconds, () => {
    sfx.gong()
    onDone()
  })
  const [ready, setReady] = useState(0)
  const [focus, setFocus] = useState(0)

  useEffect(() => {
    music.play('select')
  }, [])
  useEffect(() => {
    if (count > 0 && count <= 5) sfx.beep(count === 1 ? 2 : 1)
  }, [count])
  useEffect(() => {
    const id = window.setInterval(() => setFocus((f) => (f + 1) % cards.length), 900)
    return () => window.clearInterval(id)
  }, [cards.length])
  useEffect(() => {
    if (ready >= roster.length) return
    const id = window.setTimeout(() => setReady((r) => r + 1), 400 + Math.random() * 800)
    return () => window.clearTimeout(id)
  }, [ready, roster.length])

  return (
    <div className={ecran.root}>
      <div className={ecran.bgDots} />
      <ScaledStage>
        <TvHeader icon={icon} kicker={kicker} title={title}>
          <div className={`${ecran.timer} ${styles.kickoff}`}>
            <Timer size={28} />
            <span>{start}</span>
            <b key={count}>{String(count).padStart(2, '0')}</b>
          </div>
        </TvHeader>

        <main className={styles.tutoCards}>
          {cards.map((c, i) => (
            <article key={c.title} className={`${styles.tutoCard} ${focus === i ? styles.tutoFocus : ''}`} style={{ ['--k' as string]: c.color, animationDelay: `${i * 90}ms` }}>
              <div className={styles.tutoIcon}>
                <c.Icon size={48} />
              </div>
              <h2>{c.title}</h2>
              <p>{c.text}</p>
            </article>
          ))}
        </main>

        <footer className={styles.tutoFoot}>
          <span>
            <Smartphone size={24} /> Manettes en mode Paysage obligatoire
          </span>
          <span className={styles.pills}>
            {roster.map((r, i) => (
              <i key={r.slot} className={i < ready || r.bot ? styles.pillOk : undefined} style={{ ['--c' as string]: r.color }}>
                {r.name} • {i < ready || r.bot ? 'OK' : '…'}
              </i>
            ))}
          </span>
        </footer>
      </ScaledStage>
    </div>
  )
}
