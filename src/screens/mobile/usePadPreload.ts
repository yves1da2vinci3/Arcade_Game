/**
 * Téléphone, au salon : charge en fond l'écran de choix du jeu en cours et ses modèles 3D (les portraits importent
 * les glb dès leur chargement, `useGLTF.preload`), pour que le choix du perso s'ouvre sans perso en blocs.
 * Un seul jeu à la fois (mémoire du téléphone) ; si l'hôte change de jeu, le nouveau suit.
 * L'hôte fait défiler les jeux : le chargement attend qu'il se pose (`POSE`), ou part tout de suite s'il ouvre les réglages (`vite`).
 * Renvoie l'avancement (0..1) pendant le chargement, null une fois tout là (ou pour un jeu sans 3D : le quiz).
 */
import { useEffect, useState } from 'react'
import type { GameMode } from '../../net/protocol'

const SCREENS: Partial<Record<GameMode, () => Promise<unknown>>> = {
  boxe: () => import('./boxe/MobileSelect'),
  dodge: () => import('./dodge/MobileDodgeSelect'),
  chase: () => import('./chase/MobileChaseSelect'),
  relais: () => import('./relais/MobileRelaisSelect'),
}

/** Temps passé sur un même jeu avant de charger ses persos (ms). */
const POSE = 1200

export function usePadPreload(mode: GameMode, vite = false): number | null {
  const [ratio, setRatio] = useState<number | null>(null)
  useEffect(() => {
    const load = SCREENS[mode]
    if (!load) {
      setRatio(null)
      return
    }
    let alive = true
    let unsub = () => {}
    setRatio(null)
    const depart = window.setTimeout(async () => {
      setRatio(0)
      await load().catch(() => undefined)
      // three n'est téléchargé qu'ici : le salon reste léger
      const { useProgress } = await import('@react-three/drei')
      // Les glb démarrent à l'évaluation du module : laisser leurs requêtes s'inscrire
      await new Promise((r) => window.setTimeout(r, 50))
      if (!alive) return
      const update = (s: { active: boolean; loaded: number; total: number }) => {
        if (alive) setRatio(s.active ? (s.total ? s.loaded / s.total : 0) : null)
      }
      unsub = useProgress.subscribe(update)
      update(useProgress.getState())
    }, vite ? 0 : POSE)
    return () => {
      alive = false
      window.clearTimeout(depart)
      unsub()
    }
  }, [mode, vite])
  return ratio
}
