/** Ce que les persos, la corde et les mécanismes partagent à chaque image, sans passer par React. */
import * as THREE from 'three'
import type { RelaisSim } from '../../game/relais/sim'

export interface BodyPoints {
  waist: THREE.Vector3
  /** Mains sur la corde : la plus avancée d'abord. */
  hands: THREE.Vector3[]
}

export interface RelaisFx {
  shake: number
  /** Points de chaque perso, écrits par RelaisPlayer, lus par Corde. */
  bodies: Map<number, BodyPoints>
  /** Point de la corde après les mains de chaque perso (appui ou partenaire), écrit par Corde, lu à l'image suivante. */
  next: Map<number, THREE.Vector3>
  /** Main droite de celui qui frappe le gong : porte le maillet. */
  gongHand: THREE.Object3D | null
  gongT: number
  /** Centre du cadre, pour les décors qui suivent la caméra ; `s` son abscisse sur le parcours, `cap` la direction qu'il y prend. */
  focus: THREE.Vector3
  s: number
  cap: number
  /** 0 : vue en relief ; 1 : vue plate, en 2D. */
  plat: number
  /** Outils de contrôle : caméra posée ici (œil, cible) au lieu de suivre le duo. */
  view?: [THREE.Vector3Tuple, THREE.Vector3Tuple]
}

export const makeFx = (): RelaisFx => ({ shake: 0, bodies: new Map(), next: new Map(), gongHand: null, gongT: -1, focus: new THREE.Vector3(0, 1, 0), s: 0, cap: 0, plat: 0 })

export const TEAM_COLOR = { A: '#ff8a3d', B: '#4fc3ff' } as const

/** Tours de manivelle pour sortir le pont en entier. */
export const CRANK_TURNS = 2.5
export const crankPhase = (sim: RelaisSim) => sim.crank * CRANK_TURNS

/** Angle du bras du levier (rad, vers l'avant). */
export function leverAngle(sim: RelaisSim) {
  const p = sim.phase === 'ACTING' ? sim.duo.find((q) => q.state === 'lever') : undefined
  if (sim.leverDown) return 0.9
  if (!p) return -0.49
  const u = Math.min(1, Math.max(0, (p.t / p.dur - 0.26) / 0.48))
  return -0.49 + 1.39 * u * u * (3 - 2 * u)
}
