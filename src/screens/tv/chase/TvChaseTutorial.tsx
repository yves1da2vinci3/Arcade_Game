import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Footprints, Move, RefreshCcw, Smartphone, Swords, Timer, Zap } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { ScaledStage, useCountdown } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from '../dodge/TvDodgeScreens.module.css'

export const CHASE_TUTO = [
  { Icon: Footprints, color: '#FF2A4B', title: '1. Chat ou Souris', text: 'Manches de 20 s. Le Chat (rouge) doit toucher la Souris (cyan). Capture : +1 Chat. Temps écoulé : +1 Souris.' },
  { Icon: Move, color: '#6ccff0', title: '2. Courir', text: 'Pouce gauche pour courir, sprint après 0,8 s. Blocs, murs, barres basses et plateformes : courez dessus, le perso franchit et grimpe tout seul.' },
  { Icon: ArrowUpFromLine, color: '#ffd21f', title: '3. Sauter', text: 'Sautez d’une plateforme à l’autre. Sous la corde ou une barre de fer : accroche, balancement, envol.' },
  { Icon: ArrowDownToLine, color: '#6fd8a0', title: '4. Glisser', text: 'Glissade boost : vous ressortez en plein sprint. Petite recharge entre deux glissades.' },
  { Icon: Zap, color: '#ff8fb1', title: '5. Bouton d’action', text: 'Près d’un objet : son action (franchir, course murale…). Sinon, Chat : fente de 1,5 m (ratée : trébuche) ; Souris : esquive, du côté visé au joystick.' },
  { Icon: RefreshCcw, color: '#b79bff', title: '6. Inversion', text: 'Les rôles s’inversent à chaque manche. Premier à 3 points gagne le duel. À plus de 2 : tournoi. En attendant votre duel, pronostiquez et encouragez !' },
]

/** Tutoriel express : 6 cartes et départ dans 6 s, pendant que les manettes passent en paysage. */
export function TvChaseTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  const count = useCountdown(6, () => {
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
    const id = window.setInterval(() => setFocus((f) => (f + 1) % CHASE_TUTO.length), 900)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (ready >= roster.length) return
    const id = window.setTimeout(() => setReady((r) => r + 1), 400 + Math.random() * 800)
    return () => window.clearTimeout(id)
  }, [ready, roster.length])

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Swords size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Tutoriel express • Course-poursuite</div>
              <h1 className={styles.title}>Chat &amp; Souris</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.timer} ${styles.kickoff}`}>
              <Timer size={28} />
              <span>Départ</span>
              <b key={count}>{String(count).padStart(2, '0')}</b>
            </div>
          </div>
        </header>

        <main className={styles.tutoCards}>
          {CHASE_TUTO.map((c, i) => (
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
