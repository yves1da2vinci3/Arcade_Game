import { createContext, useContext } from 'react'
import type * as THREE from 'three'
import type { DodgeSim } from '../../game/dodge/sim'

/** Effets partagés entre la scène et la caméra : tremblement et ambiance du public. */
export interface DodgeFx {
  shake: number
  hype: number
}

export interface DodgeScene {
  sim: DodgeSim
  fx: DodgeFx
  /**
   * Paume droite de chaque joueur qui tient une balle (coordonnées monde), écrite par son modèle :
   * la balle tenue s'y place. Null : position du moteur (silhouette provisoire, pas de balle).
   */
  hands: (THREE.Vector3 | null)[]
}

export const DodgeCtx = createContext<DodgeScene | null>(null)

export function useDodge() {
  const c = useContext(DodgeCtx)
  if (!c) throw new Error('useDodge doit être utilisé sous <DodgeArena>')
  return c
}
