import { useEffect, useState } from 'react'
import { GameIcon } from '../../components/GameIcon'
import { gameOf } from '../../game/games'
import type { GameMode } from '../../net/protocol'
import styles from './ArenaCurtain.module.css'

/** Durée minimale du rideau (s) : pas de flash si l'arène est prête tout de suite. */
const MIN_SHOW = 0.6

/**
 * Rideau « Préparation de l'arène » au début d'une partie (Boxe Royale, Dodgeball, Chat & Souris) : il cache la scène
 * pendant que ses shaders se compilent (WarmUp.tsx), puis s'ouvre en fondu. Le jeu ne démarre qu'à ce moment.
 */
export function ArenaCurtain({ mode, arena, image, ready }: { mode: GameMode; arena: string; image?: string; ready: boolean }) {
  const game = gameOf(mode)
  const [minDone, setMinDone] = useState(false)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setMinDone(true), MIN_SHOW * 1000)
    return () => window.clearTimeout(id)
  }, [])
  const open = ready && minDone
  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => setGone(true), 500)
    return () => window.clearTimeout(id)
  }, [open])
  if (gone) return null
  return (
    <div className={`${styles.root} ${open ? styles.open : ''}`} style={{ ['--a' as string]: game.accent }}>
      {image && <img className={styles.bg} src={image} alt="" />}
      <div className={styles.box}>
        <span className={styles.icon}>
          <GameIcon id={game.id} size={44} />
        </span>
        <div className={styles.game}>{game.name}</div>
        <div className={styles.arena}>{arena}</div>
        <div className={styles.bar}>
          <i />
        </div>
        <div className={styles.label}>Préparation de l’arène…</div>
      </div>
    </div>
  )
}
