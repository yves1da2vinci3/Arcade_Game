import { useEffect, useState } from 'react'
import { Flame, Hand, HandMetal, Move, Skull, Smartphone, Timer, Trophy, Volleyball } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { ScaledStage, useCountdown } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from './TvDodgeScreens.module.css'

export const DODGE_TUTO = [
  { Icon: Trophy, color: '#f7c548', title: '1. La balle d’or', text: 'Elle seule enlève une vie. Au départ, elle est au centre : qui la tient devient la cible.' },
  { Icon: Volleyball, color: '#ff9a2e', title: '2. Les autres balles', text: 'Elles sonnent un instant et font lâcher la balle : parfait pour faire tomber l’or.' },
  { Icon: Move, color: '#6ccff0', title: '3. Bouger et esquiver', text: 'Glissez le pouce gauche pour courir. Dashez dans un adversaire pour le faucher.' },
  { Icon: Flame, color: '#f4a6a6', title: '4. Lancer ou frapper du pied', text: 'Lancer : appui court, tir rapide ; maintenu, Super-Tir. Pied : plus lent, plus fort ; maintenu, retourné.' },
  { Icon: Hand, color: '#6fd8a0', title: '5. Attraper au vol', text: 'Mains vides, au bon moment : le lanceur est sonné. Si c’est l’or, il perd une vie !' },
  { Icon: HandMetal, color: '#ff8fb1', title: '6. Arracher', text: 'Maintenez Attraper collé à un porteur, puis tapez LUTTE ! Le plus rapide garde la balle.' },
  { Icon: Timer, color: '#ffc53d', title: '7. Chasse à l’or', text: 'À 40 s de la fin, les balles normales disparaissent. Il ne reste que la balle d’or.' },
  { Icon: Skull, color: '#c9a7ff', title: '8. Éliminé ? Jouez encore', text: 'Lâchez une balle sur le terrain, ou brouillez le joystick d’un joueur.' },
]

/** Tutoriel express : 8 cartes et « Coup d'envoi » dans 9 s, pendant que les manettes passent en paysage. */
export function TvDodgeTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  const count = useCountdown(9, () => {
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
