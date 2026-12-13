import { Smartphone } from 'lucide-react'
import styles from './RotateHint.module.css'

/** Visible uniquement en portrait : invite à tourner le téléphone. */
export function RotateHint() {
  return (
    <div className={styles.overlay}>
      <Smartphone size={72} className={styles.icon} />
      <div className={styles.title}>Tournez votre téléphone</div>
      <div className={styles.text}>La manette se joue à l’horizontale, à deux mains.</div>
    </div>
  )
}
