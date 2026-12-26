import { Footprints, Hand, Move, Shield, Smartphone } from 'lucide-react'
import { useCountdown } from '../../../components/ScaledStage'
import type { PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import styles from './MobileTutorial.module.css'

const ROWS = [
  { Icon: Hand, color: '#F4A6A6', bg: '#8b1a2b', title: 'Coup gauche / droit', text: 'Les coups de votre boxeur · enchaînez 3 appuis (G G D…) = combo' },
  { Icon: Shield, color: '#6CCFF0', bg: '#1f4d5c', title: 'GARDE et SAISIE', text: 'Garde : maintenir pour bloquer · Saisie : attrape celui qui se protège' },
  { Icon: Move, color: '#6FD8A0', bg: '#1d5a3d', title: 'Joystick', text: 'Se déplacer · pichenette rapide = esquive' },
  { Icon: Footprints, color: '#F7C548', bg: '#5c4314', title: 'Techniques et Spéciale', text: '3 boutons qui se rechargent · secouez = Spéciale' },
]

/** Prise en main pendant le tutoriel de la TV ; la manette s'affiche quand la console passe au combat. */
export function MobileTutorial({ player: p }: { player: PadPlayer }) {
  const n = useCountdown(5)

  return (
    <div className={styles.root} style={{ ['--c' as string]: p.color }}>
      <RotateHint />
      <header className={styles.top}>
        <span className={styles.pill}>
          {p.name}
        </span>
        <span className={styles.count}>
          <b key={n}>{String(n).padStart(2, '0')}</b> s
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
