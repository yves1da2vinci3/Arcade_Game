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
  /** Tours du treuil : avance avec la longueur de corde filée ou reprise. */
  treuil: number
  /** Outils de contrôle : caméra posée ici (œil, cible) au lieu de suivre le duo. */
  view?: [THREE.Vector3Tuple, THREE.Vector3Tuple]
}

export const makeFx = (): RelaisFx => ({ shake: 0, bodies: new Map(), next: new Map(), gongHand: null, gongT: -1, focus: new THREE.Vector3(0, 1, 0), s: 0, cap: 0, plat: 0, treuil: 0 })

export { TEAM_COLOR } from '../../game/relais/textes'

/** Tours de manivelle pour sortir le pont en entier. */
export const CRANK_TURNS = 2.5
export const crankPhase = (sim: RelaisSim) => sim.crank * CRANK_TURNS

/** Treuil : axe du levier (vers le fond, hauteur), longueur du bras, et son angle depuis la verticale, vers l'avant. */
export const TREUIL = { dx: -0.26, y: 0.32, z: -0.63, bras: 0.95 }
export const treuilAngle = (fx: RelaisFx) => 0.75 - 0.4 * Math.cos(fx.treuil * Math.PI * 2)

/** Angle du bras du levier (rad, vers l'avant). */
export function leverAngle(sim: RelaisSim) {
  const p = sim.phase === 'ACTING' ? sim.duo.find((q) => q.state === 'lever') : undefined
  if (sim.leverDown) return 0.9
  if (!p) return -0.49
  const u = Math.min(1, Math.max(0, (p.t / p.dur - 0.26) / 0.48))
  return -0.49 + 1.39 * u * u * (3 - 2 * u)
}
