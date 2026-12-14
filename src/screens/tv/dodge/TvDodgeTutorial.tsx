import { useEffect, useState } from 'react'
import { Flame, Hand, HandMetal, Move, Shield, Smartphone, Timer, Volleyball, Zap } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { ScaledStage, useCountdown } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from './TvDodgeScreens.module.css'

export const DODGE_TUTO = [
  { Icon: Move, color: '#6ccff0', title: '1. Bouger (360°)', text: 'Glissez le pouce gauche n’importe où pour déplacer votre joueur, et esquivez avec le Dash.' },
  { Icon: Flame, color: '#f4a6a6', title: '2. Lancer / Charger', text: 'Appui court pour un tir rapide, ou maintenez pour charger et déclencher un Super-Tir.' },
  { Icon: Hand, color: '#6fd8a0', title: '3. Attraper au vol', text: 'Mains vides, appuyez au bon moment (0,4 s) pour intercepter la balle et blesser le lanceur !' },
  { Icon: Shield, color: '#b79bff', title: '4. Abris', text: 'Les balles sont au centre : foncez les chercher, puis tirez à couvert. Les abris changent à chaque manche.' },
  { Icon: Zap, color: '#ffc53d', title: '5. Faucher', text: 'Dashez dans un adversaire pour le mettre à terre 1 s. Il ne perd pas de vie, mais il est sans défense.' },
  { Icon: HandMetal, color: '#ff8fb1', title: '6. Arracher', text: 'Maintenez Attraper collé à un porteur, puis tapez LUTTE ! Le plus rapide garde la balle.' },
]

/** Tutoriel express : 6 cartes et « Coup d'envoi » dans 6 s, pendant que les manettes passent en paysage. */
export function TvDodgeTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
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
    const id = window.setInterval(() => setFocus((f) => (f + 1) % DODGE_TUTO.length), 900)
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
              <Volleyball size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Tutoriel express • Balle au prisonnier</div>
              <h1 className={styles.title}>Dodgeball Royale</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.timer} ${styles.kickoff}`}>
              <Timer size={28} />
              <span>Coup d’envoi</span>
              <b key={count}>{String(count).padStart(2, '0')}</b>
            </div>
          </div>
        </header>

        <main className={styles.tutoCards}>
          {DODGE_TUTO.map((c, i) => (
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
