import { useEffect, useRef, useState } from 'react'
import { ScaledStage } from '../../components/ScaledStage'
import { preloadTv, type BootProgress } from './preload'
import styles from './TvBoot.module.css'

/** Au-delà, le salon s'ouvre quand même (le reste finit de charger en fond). */
const MAX_WAIT = 25_000

/**
 * Écran de chargement de la console, à l'ouverture de /tv : modèles 3D, images, voix et code des écrans des jeux
 * (preload.ts). La connexion à la salle se fait en même temps ; le salon s'affiche à la fin.
 */
export function TvBoot({ onDone }: { onDone: () => void }) {
  const [p, setP] = useState<BootProgress>({ ratio: 0, label: 'Démarrage' })
  const [leaving, setLeaving] = useState(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      setLeaving(true)
      window.setTimeout(() => onDoneRef.current(), 400)
    }
    const timeout = window.setTimeout(finish, MAX_WAIT)
    preloadTv(setP).then(finish, finish)
    return () => window.clearTimeout(timeout)
  }, [])

  const pct = Math.round(p.ratio * 100)
  return (
    <div className={`${styles.root} ${leaving ? styles.leaving : ''}`}>
      <div className={styles.bgGrid} />
      <ScaledStage>
        <div className={styles.center}>
          <img className={styles.logo} src="/logo.jpg" alt="" width={140} height={140} />
          <div className={styles.kicker}>Arcade Party</div>
          <h1 className={styles.title}>Chargement de la soirée</h1>
          <div className={styles.bar}>
            <i style={{ width: `${pct}%` }} />
          </div>
          <div className={styles.meta}>
            <span>{p.label}</span>
            <b>{pct} %</b>
          </div>
        </div>
      </ScaledStage>
    </div>
  )
}
