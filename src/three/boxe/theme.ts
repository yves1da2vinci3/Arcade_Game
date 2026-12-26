/** Ce qu'une arène de Boxe Royale fournit à la scène (Arena.tsx) : décor, ring, plan large, effets. */
import type { ComponentType } from 'react'
import type * as THREE from 'three'
import type { Paint } from '../commun/paint'

/** Effets partagés par la caméra, les lumières et les décors. */
export interface ArenaFx {
  shake: number
  aberr: number
  /** Coup de zoom vers l'impact d'un coup spécial (1 → 0). */
  punch: number
  /** Point d'impact, repère monde. */
  focus: THREE.Vector3
  /** Décor assombri pendant le lancement d'une spéciale (0 → 1). */
  dim: number
  /** Plan large d'ouverture (1), puis retour au combat (→ 0) : fonds abaissés, portiques descendus. */
  wide: number
}

export interface RingTheme {
  /** Toile du tapis. */
  mat: () => THREE.Texture
  /** Cordes, de bas en haut. `glow` : 0 pour une corde ordinaire, plus pour un tube lumineux. */
  ropes: { y: number; color: string; glow?: number }[]
  ropeR?: number
  /** Motif des cordes (torsade), répété dans la longueur. */
  ropePaint?: Paint
  /** Attaches verticales entre les cordes. */
  ties?: string
  /** Estrade, poteaux, coussins et marches (repère du ring : tapis à y = 0, sol à −RING.height). */
  Body: ComponentType
}

export interface ArenaScene {
  /** Décor, lumières, ciel et public (repère monde). */
  Env: ComponentType<{ fx: ArenaFx }>
  ring: RingTheme
  /** Force des reflets d'ambiance. */
  envIntensity: number
  bloom: number
  vignette: number
  /** Plan large d'ouverture de manche : cadrage de l'image de référence. */
  wide: { pos: [number, number, number]; look: [number, number, number]; fov: number }
}
