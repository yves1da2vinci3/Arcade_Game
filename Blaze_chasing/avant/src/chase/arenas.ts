/**
 * Les 4 arènes de Chat & Souris, d'après les images de référence. Chacune a son architecture : plateformes à
 * deux niveaux au fond (en V, vers la caméra), rampes, passerelles, portique et obstacles au premier plan.
 * Niveaux : sol 0, niveau 1 à 1,2 m, niveau 2 à 2,4 m. Tout est symétrique par échange x ↔ z (cf. arena.ts).
 */
import { block, deck, lowBar, mirrorObstacles, mirrorSurfaces, post, ramp, wall, type Level } from './arena'
import type { ChaseArenaId } from './types'

export interface ChaseArenaInfo extends Level {
  id: ChaseArenaId
  name: string
  tagline: string
  /** Vignette (salon, annonce du duel). */
  image: string
  accent: string
  /** Allure du Chat dans cette arène : les hauteurs avantagent la Souris, les grands espaces le Chat. */
  catPace: number
}

const BASE = import.meta.env?.BASE_URL ?? '/'
const L1 = 1.2
const L2 = 2.4
/** Tapis de réception, sous la corde. */
const MAT = deck(-1.2, 1.2, -1.2, 1.2, 0.14, 'mat')
/** Couleurs des conteneurs du Cargo Dock, et celles du côté droit (l'image n'est pas symétrique en couleur). */
const SWAP_TINT: Record<string, string> = { blue: 'red', ochre: 'ochre', grey: 'grey', red: 'blue' }

export const CHASE_ARENAS: Record<ChaseArenaId, ChaseArenaInfo> = {
  abidjan: {
    id: 'abidjan',
    name: 'Toits d’Abidjan',
    tagline: 'Toit-terrasse au coucher du soleil, face à la lagune',
    image: `${BASE}chase/arenas/abidjan.jpg`,
    accent: '#ff9a3c',
    catPace: 0.86,
    surfaces: [
      MAT,
      // Tour du fond et palier de l'escalier
      deck(-8, -5.8, -8, -5.8, L2, 'tower'),
      deck(-5.8, -3.6, -5.8, -3.6, L1, 'concrete'),
      ...mirrorSurfaces([
        deck(-8, -4.4, -4, 4.5, L1, 'concrete'),
        deck(-8, -5.6, -4, 0.4, L2, 'concrete'),
        deck(-7.6, -6.4, -5.8, -4, L2, 'gangway', { bottom: 2.25 }),
        ramp(-3.6, -1.9, -5.6, -4.3, 'x', -1, 0, L1, 'stairs'),
        ramp(-4.4, -2.5, 1.4, 3.1, 'x', -1, 0, L1, 'plywood', 1.5),
        deck(-8, -6.3, 4.5, 6.2, L1, 'scaffold'),
      ]),
    ],
    obstacles: [
      // Portique : deux poteaux en treillis, face à la caméra
      post(-1.5, 1.5, 4, 0.2),
      post(1.5, -1.5, 4, 0.2),
      ...mirrorObstacles([
        wall(-5.45, -1.9, 1.2, 'z', 'plywood', L1),
        block(-7.3, 3.5, 0.45, 0.45, 'crate', 0.9, L1),
        block(0.7, 4.2, 0.6, 0.42, 'plinth'),
        ...lowBar(2.2, 6.0, 0.9, 'x', 'rail'),
        ...lowBar(-2.4, 4.6, 0.7, 'x', 'rail'),
        block(-4.0, 4.0, 0.4, 0.45, 'pallets', 0.75),
        block(6.9, 5.4, 0.45, 0.45, 'tires', 0.6),
      ]),
    ],
    swings: [
      { x: 0, z: 0, y: 0, kind: 'rope' },
      { x: -2.9, z: 0.4, y: 0, kind: 'bar' },
      { x: 0.4, z: -2.9, y: 0, kind: 'bar' },
    ],
  },
  dojo: {
    id: 'dojo',
    name: 'Dojo de nuit',
    tagline: 'Cour de dojo aux lanternes, bassin à koïs',
    image: `${BASE}chase/arenas/dojo.jpg`,
    accent: '#e0414f',
    catPace: 0.96,
    surfaces: [
      MAT,
      ...mirrorSurfaces([
        // Estrade rouge continue au fond, tour, avancée, rampe de planches, marches de pierre
        deck(-8, -5, -8, 1.6, L1, 'redDeck'),
        deck(-8, -5.6, 1.6, 4.2, L2, 'dojoTower'),
        deck(-5.6, -3, 0.4, 4.2, L1, 'redDeck'),
        ramp(-4.9, -3.2, 4.2, 6.3, 'z', -1, 0, L1, 'planks'),
        ramp(-5, -3.5, -3, -1.2, 'x', -1, 0, L1, 'stoneStairs'),
      ]),
    ],
    obstacles: [
      // Portique : trois poteaux de bois ferré, coin avant en porte-à-faux
      post(-1.75, -1.75, 4.2, 0.18),
      ...mirrorObstacles([
        post(-1.75, 1.75, 4.2, 0.18),
        wall(-7.8, -3.4, 1.7, 'z', 'bamboo', L1),
        block(-5.2, 3.5, 0.4, 0.42, 'crate', 0.85, L1),
        block(0.2, 3.7, 0.6, 0.5, 'woodPlinth'),
        ...lowBar(1.4, 5.9, 0.95, 'x', 'rail'),
        ...lowBar(-6.4, -0.6, 0.75, 'x', 'rail', L1),
        block(-1.6, 4.9, 0.75, 0.22, 'bench', 0.6),
      ]),
    ],
    swings: [
      { x: 0, z: 0, y: 0, kind: 'rope' },
      { x: -3.4, z: -0.6, y: 0, kind: 'bar' },
      { x: -0.6, z: -3.4, y: 0, kind: 'bar' },
    ],
  },
  cargo: {
    id: 'cargo',
    name: 'Cargo Dock',
    tagline: 'Port industriel sous la pluie, entre les conteneurs',
    image: `${BASE}chase/arenas/cargo.jpg`,
    accent: '#ffc21f',
    catPace: 1.06,
    surfaces: [
      MAT,
      deck(-8, -5.5, -8, -5.5, L2, 'container', { tint: 'red' }),
      // Passerelle basse en V, au centre
      deck(-4.4, -3, -4.4, -3, L1, 'steelDeck'),
      ...mirrorSurfaces(
        [
          deck(-8, -5.5, -3.9, 0.5, L2, 'container', { tint: 'grey' }),
          deck(-8, -5.5, 0.5, 5, L2, 'container', { tint: 'blue' }),
          deck(-5.5, -3.1, 0.3, 2.7, L2, 'container', { tint: 'ochre' }),
          deck(-7.4, -6.1, -5.5, -3.9, L2, 'grating', { bottom: 2.25 }),
          deck(-4.4, -3, -3, -1.7, L1, 'steelDeck'),
          ramp(-4.4, -3, -1.7, 0.3, 'z', 1, L1, L2, 'diamond'),
          ramp(-4.9, -3.3, 2.7, 4.9, 'z', -1, 0, L2, 'plywood'),
          deck(-3, -2.1, -3.2, -2.2, 0.6, 'pallets'),
        ],
        (t) => (t ? SWAP_TINT[t] : t),
      ),
    ],
    obstacles: [
      // Grand portique en poutres d'acier
      post(-2.3, 0.8, 4.3, 0.2),
      post(0.8, -2.3, 4.3, 0.2),
      post(-0.8, 2.3, 4.3, 0.2),
      post(2.3, -0.8, 4.3, 0.2),
      block(4.4, 4.4, 0.5, 0.5, 'steel', 1),
      ...mirrorObstacles([
        wall(-7.8, 2.8, 1.7, 'z', 'plywood', L2),
        block(-6.6, -1.6, 0.45, 0.45, 'steel', 0.9, L2),
        block(-4.6, 0.9, 0.4, 0.4, 'crate', 0.85, L2),
        block(-1.9, 4.4, 0.55, 0.45, 'pallets', 0.9),
        ...lowBar(1.0, 4.4, 0.9, 'x', 'rail'),
        ...lowBar(2.6, 6.6, 1.0, 'x', 'barrier'),
        block(6.9, 5.2, 0.45, 0.45, 'tires', 0.6),
      ]),
    ],
    swings: [{ x: 0, z: 0, y: 0, kind: 'rope' }],
  },
  stade: {
    id: 'stade',
    name: 'Stade WCT',
    tagline: 'Le grand stade : projecteurs, écran géant et tribunes pleines',
    image: `${BASE}chase/arenas/stade.jpg`,
    accent: '#3fa9ff',
    catPace: 1,
    surfaces: [
      deck(-1.35, 1.35, -1.35, 1.35, 0.14, 'mat'),
      deck(-4.8, -2.6, -4.8, -2.6, L1, 'woodModule'),
      deck(-8, -6.6, -8, -6.6, L2, 'grating', { bottom: 2.25 }),
      ...mirrorSurfaces([
        // Passerelle à garde-corps rouges, plateforme, rampe, module rayé, escalier, quarter-pipe
        deck(-8, -6.6, -6.6, 4.6, L2, 'grating', { bottom: 2.25 }),
        deck(-6.6, -5.2, -3.9, -1.7, L2, 'woodModule'),
        ramp(-6.6, -5.2, -1.7, 0.7, 'z', -1, L1, L2, 'plywood'),
        deck(-5.2, -3.4, -1.7, 2.4, L1, 'hazardModule'),
        deck(-6.6, -5.2, 0.7, 2.4, L1, 'woodModule'),
        ramp(-3.4, -2.1, -0.8, 0.7, 'x', -1, 0, L1, 'woodStairs'),
        ramp(-5, -3.5, 2.4, 4.2, 'z', -1, 0, L1, 'plywood', 1.5),
      ]),
    ],
    obstacles: [
      // Truss carré sur quatre socles
      post(-1.8, -1.8, 4.2, 0.24),
      post(1.8, 1.8, 4.2, 0.24),
      block(5.6, 5.6, 0.5, 0.5, 'box', 1),
      block(3.1, 3.1, 0.45, 0.45, 'box', 0.95),
      ...mirrorObstacles([
        post(-1.8, 1.8, 4.2, 0.24),
        wall(-7.6, 6.25, 1.5, 'z', 'panel'),
        block(0.2, 4.4, 0.75, 0.35, 'wedge', 0.95),
        ...lowBar(2.8, 6.3, 1.0, 'x', 'barrier'),
      ]),
    ],
    swings: [{ x: 0, z: 0, y: 0, kind: 'rope' }],
  },
}

export const chaseArenaOf = (id: ChaseArenaId) => CHASE_ARENAS[id] ?? CHASE_ARENAS.stade
