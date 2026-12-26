import type { LucideIcon } from 'lucide-react'
import { useCountdown } from '../../../components/ScaledStage'
import type { PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import styles from './Manette.module.css'

export interface LigneTuto {
  Icon: LucideIcon
  color: string
  title: string
  text: string
}

/** Prise en main pendant le tutoriel de la TV (paysage obligatoire). `place` : ce qu'il faut regarder sur la TV. */
export function MobileTutoExpress({ player, seconds, start, place, rows }: { player: PadPlayer; seconds: number; start: string; place: string; rows: LigneTuto[] }) {
  const n = useCountdown(seconds)
  return (
    <div className={styles.tutoRoot} style={{ ['--c' as string]: player.color }}>
      <RotateHint />
      <header className={styles.selHead}>
        <span className={styles.who}>{player.name} • OK</span>
        <span className={styles.selTime}>
          {start} {String(n).padStart(2, '0')}
        </span>
      </header>
      <main className={styles.tutoRows}>
        {rows.map((r) => (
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
      <footer className={styles.tutoFoot}>Manette prête • regardez {place} sur la TV</footer>
    </div>
  )
}
