import type { ReactNode } from 'react'
import { SoundToggle } from '../../../components/SoundToggle'
import styles from './TvHeader.module.css'

interface Props {
  icon: ReactNode
  /** Petite ligne au-dessus du titre : « Jeu • étape ». */
  kicker: string
  title: string
  /** À droite, avant le bouton du son. */
  before?: ReactNode
  /** À droite, après le bouton du son : chrono de l'écran. */
  children?: ReactNode
}

/**
 * En-tête des écrans TV : logo, titre, son, chrono. Les couleurs et la taille du titre viennent de variables CSS
 * posées sur la racine de l'écran (cf. TvHeader.module.css).
 */
export function TvHeader({ icon, kicker, title, before, children }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <div className={styles.logo}>{icon}</div>
        <div>
          <div className={styles.kicker}>{kicker}</div>
          <h1 className={styles.title}>{title}</h1>
        </div>
      </div>
      <div className={styles.right}>
        {before}
        <SoundToggle inline />
        {children}
      </div>
    </header>
  )
}
