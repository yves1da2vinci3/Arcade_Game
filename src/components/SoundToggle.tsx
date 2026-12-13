import { useEffect, useSyncExternalStore } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { audio } from '../audio/engine'
import styles from './SoundToggle.module.css'

const snapshot = () => `${audio.running ? 1 : 0}${audio.muted ? 1 : 0}`

/**
 * Pastille son (écrans TV). Tant que le navigateur bloque l'audio, invite à cliquer ;
 * ensuite, bouton couper / rétablir (touche M).
 *
 * `inline` : placée dans le flux de son parent (en-tête du ScaledStage, repère 1920×1080) ;
 * sinon flottante en bas à droite de la fenêtre.
 */
export function SoundToggle({ inline = false }: { inline?: boolean }) {
  const state = useSyncExternalStore((cb) => audio.subscribe(cb), snapshot)
  const running = state[0] === '1'
  const muted = state[1] === '1'

  useEffect(() => {
    audio.ensure()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M') audio.setMuted(!audio.muted)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const icon = inline ? 26 : 20
  const cls = `${styles.pill} ${inline ? styles.inline : styles.fixed}`
  if (!running)
    return (
      <button type="button" className={`${cls} ${styles.blocked}`} onClick={() => audio.unlock()}>
        <Volume2 size={icon} /> Cliquez pour activer le son
      </button>
    )
  return (
    <button type="button" className={cls} onClick={() => audio.setMuted(!muted)} aria-label={muted ? 'Rétablir le son' : 'Couper le son'}>
      {muted ? <VolumeX size={icon} /> : <Volume2 size={icon} />}
      <span>{muted ? 'Son coupé' : 'Son'} · M</span>
    </button>
  )
}
