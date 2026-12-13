import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import styles from './Pad.module.css'

/** Écran d'attente de la manette (connexion, partie en cours, chargement). */
export function PadMessage({ title, text, icon, color }: { title: string; text?: string; icon?: ReactNode; color?: string }) {
  return (
    <div className={styles.root} style={{ ['--c' as string]: color ?? 'var(--violet)' }}>
      <div className={styles.center}>
        <div className={styles.halo}>{icon ?? <Loader2 size={40} className="spin" />}</div>
        <h1 className={styles.h1}>{title}</h1>
        {text && <p className={styles.lead}>{text}</p>}
      </div>
    </div>
  )
}
