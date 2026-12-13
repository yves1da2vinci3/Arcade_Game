import { useLocation, useNavigate } from 'react-router-dom'
import { Footprints, Hand, Move, Shield, Smartphone } from 'lucide-react'
import { PLAYER_PRESETS } from '../../game/config'
import { useCountdown } from '../../components/ScaledStage'
import { usePlayerIndex } from './useController'
import { RotateHint } from './RotateHint'
import styles from './MobileTutorial.module.css'

const ROWS = [
  { Icon: Hand, color: '#F4A6A6', bg: '#8b1a2b', title: 'Coup gauche / droit', text: 'Tap = Jab · Maintenir puis relâcher = Uppercut · ou secouez' },
  { Icon: Shield, color: '#6CCFF0', bg: '#1f4d5c', title: 'Bouton GARDE', text: 'Maintenir pour bloquer (consomme l’endurance)' },
  { Icon: Move, color: '#6FD8A0', bg: '#1d5a3d', title: 'Joystick', text: 'Se déplacer · pichenette rapide = esquive' },
  { Icon: Footprints, color: '#F7C548', bg: '#5c4314', title: 'Coups spéciaux', text: 'Front kick · high kick · coude · superman punch' },
]

export function MobileTutorial() {
  const idx = usePlayerIndex()
  const navigate = useNavigate()
  const p = PLAYER_PRESETS[idx]
  const stay = new URLSearchParams(useLocation().search).has('stay')
  const n = useCountdown(stay ? 99 : 5, () => navigate(`/play/controller?p=${idx + 1}`))

  return (
    <div className={styles.root} style={{ ['--c' as string]: p.color }}>
      <RotateHint />
      <header className={styles.top}>
        <span className={styles.pill}>
          J{idx + 1} • {p.name}
        </span>
        <span className={styles.count}>
          <b key={n}>{String(Math.min(n, 99)).padStart(2, '0')}</b> s
        </span>
      </header>

      <main className={styles.main}>
        <section className={styles.hero}>
          <div className={styles.halo}>
            <Smartphone size={54} className={styles.phoneIcon} />
          </div>
          <h1>Prise en main rapide</h1>
          <p>Tenez le téléphone à l’horizontale, à deux mains : pouce gauche pour bouger, pouce droit pour cogner.</p>
        </section>
        <section className={styles.rows}>
          {ROWS.map((r) => (
            <div key={r.title} className={styles.row} style={{ ['--rc' as string]: r.color, ['--rb' as string]: r.bg }}>
              <span className={styles.rowIcon}>
                <r.Icon size={22} />
              </span>
              <span>
                <strong>{r.title}</strong>
                <em>{r.text}</em>
              </span>
            </div>
          ))}
        </section>
      </main>

      <footer className={styles.footer}>Manette prête • Regardez le ring sur la TV</footer>
    </div>
  )
}
