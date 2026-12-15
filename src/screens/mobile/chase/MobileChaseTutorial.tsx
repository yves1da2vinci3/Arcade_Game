import { ArrowDownToLine, ArrowUpFromLine, Footprints, Move, RefreshCcw, Zap } from 'lucide-react'
import { useCountdown } from '../../../components/ScaledStage'
import type { PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import styles from '../dodge/MobileDodge.module.css'

const ROWS = [
  { Icon: Footprints, color: '#FF2A4B', title: 'Chat ou Souris', text: 'Chat : touchez la Souris · Souris : tenez 20 s' },
  { Icon: Move, color: '#6ccff0', title: 'Courir', text: 'Pouce gauche · sprint en ligne droite · obstacles et grimpe : tout seuls' },
  { Icon: ArrowUpFromLine, color: '#ffd21f', title: 'Sauter', text: 'D’une plateforme à l’autre · corde et barres : balancement' },
  { Icon: ArrowDownToLine, color: '#6fd8a0', title: 'Glisser', text: 'Glissade boost : on ressort en sprint' },
  { Icon: Zap, color: '#ff8fb1', title: 'Gros bouton', text: 'Près d’un objet : son action · sinon fente (Chat) ou esquive (Souris)' },
  { Icon: RefreshCcw, color: '#b79bff', title: 'Inversion', text: '3 points gagnent · hors duel : pronostic et encouragements' },
]

/** Prise en main pendant le tutoriel de la TV (paysage obligatoire). */
export function MobileChaseTutorial({ player }: { player: PadPlayer }) {
  const n = useCountdown(6)
  return (
    <div className={styles.tutoRoot} style={{ ['--c' as string]: player.color }}>
      <RotateHint />
      <header className={styles.selHead}>
        <span className={styles.who}>{player.name} • OK</span>
        <span className={styles.selTime}>Départ {String(n).padStart(2, '0')}</span>
      </header>
      <main className={styles.tutoRows}>
        {ROWS.map((r) => (
          <div key={r.title} className={styles.tutoRow} style={{ ['--k' as string]: r.color }}>
            <span>
              <r.Icon size={24} />
            </span>
            <div>
              <b>{r.title}</b>
              <em>{r.text}</em>
            </div>
          </div>
        ))}
      </main>
      <footer className={styles.tutoFoot}>Manette prête • regardez l’arène sur la TV</footer>
    </div>
  )
}
