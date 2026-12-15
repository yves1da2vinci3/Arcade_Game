/**
 * Les 4 arènes de Chat & Souris, d'après les images de référence : chacune a sa disposition d'obstacles et son
 * habillage. Contraintes : symétrie centrale (les deux coins de départ se valent), coins (±5, ±5) libres,
 * couloirs d'au moins 1,1 m, portique central commun.
 */
import { block, centerRig, lowBar, mirror, wall, type Obstacle } from './arena'
import type { ChaseArenaId } from './types'

export interface ChaseArenaInfo {
  id: ChaseArenaId
  name: string
  tagline: string
  /** Vignette (salon, annonce du duel). */
  image: string
  accent: string
  obstacles: Obstacle[]
}

const BASE = import.meta.env?.BASE_URL ?? '/'

export const CHASE_ARENAS: Record<ChaseArenaId, ChaseArenaInfo> = {
  abidjan: {
    id: 'abidjan',
    name: 'Toits d’Abidjan',
    tagline: 'Toit-terrasse au coucher du soleil, face à la lagune',
    image: `${BASE}chase/arenas/abidjan.jpg`,
    accent: '#ff9a3c',
    obstacles: [
      ...centerRig(),
      ...mirror([
        wall(-5.75, 1.2, 1.6, 'z', 'plywood'),
        block(-3.4, 3.2, 0.5, 0.5, 'crate'),
        block(-3.2, -2.4, 0.55, 0.4, 'plinth'),
        block(-0.4, 5.0, 0.45, 0.45, 'tires', 0.75),
        ...lowBar(-3.2, -0.2, 0.9, 'x', 'rail'),
        ...lowBar(2.4, 4.6, 0.8, 'x', 'rail'),
      ]),
    ],
  },
  dojo: {
    id: 'dojo',
    name: 'Dojo de nuit',
    tagline: 'Cour de dojo aux lanternes, bassin à koïs',
    image: `${BASE}chase/arenas/dojo.jpg`,
    accent: '#e0414f',
    obstacles: [
      ...centerRig(),
      ...mirror([
        wall(1.0, -5.75, 1.7, 'x', 'bamboo'),
        block(-2.9, 3.4, 0.55, 0.45, 'plinth'),
        block(-4.6, 1.2, 0.4, 0.4, 'crate'),
        block(-0.2, 3.9, 0.9, 0.28, 'bench', 0.6),
        ...lowBar(-2.6, -3.2, 0.9, 'x', 'rail'),
        ...lowBar(4.5, 1.6, 0.8, 'z', 'rail'),
      ]),
    ],
  },
  cargo: {
    id: 'cargo',
    name: 'Cargo Dock',
    tagline: 'Port industriel sous la pluie, entre les conteneurs',
    image: `${BASE}chase/arenas/cargo.jpg`,
    accent: '#ffc21f',
    obstacles: [
      ...centerRig(),
      ...mirror([
        wall(-6.35, -0.6, 2.0, 'z', 'container', 0.55),
        block(-3.2, -3.2, 0.45, 0.45, 'steel'),
        block(-3.6, 3.4, 0.55, 0.45, 'pallets', 0.9),
        block(-4.2, 1.0, 0.45, 0.45, 'steel'),
        ...lowBar(-0.2, -4.4, 1.0, 'x', 'barrier'),
      ]),
    ],
  },
  stade: {
    id: 'stade',
    name: 'Stade WCT',
    tagline: 'Le grand stade : projecteurs, écran géant et tribunes pleines',
    image: `${BASE}chase/arenas/stade.jpg`,
    accent: '#3fa9ff',
    obstacles: [
      ...centerRig(),
      ...mirror([
        wall(-5.6, 0, 1.75, 'z', 'panel'),
        block(-3.4, 2.6, 0.6, 0.45, 'box'),
        block(-2.2, -3.4, 0.45, 0.6, 'box'),
        ...lowBar(1.6, -5.1, 1.2, 'x', 'barrier'),
      ]),
    ],
  },
}

export const chaseArenaOf = (id: ChaseArenaId) => CHASE_ARENAS[id] ?? CHASE_ARENAS.stade
