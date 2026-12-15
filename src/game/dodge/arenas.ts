/**
 * Les 4 arènes de Dodgeball Royale : fiche (salon, annonce) et layouts d'abris. Plage, toit et gymnase suivent les
 * images de référence (docs/ref/dodge-arena-*.jpg) : la manche 1 reprend la disposition de l'image, les suivantes
 * déplacent les mêmes objets. Contraintes des layouts : cf. `NEON_LAYOUTS` (config.ts).
 */
import { NEON_LAYOUTS, type Cover, type CoverKind, type DodgeLayout } from './config'
import type { DodgeArenaId } from './types'

export interface DodgeArenaInfo {
  id: DodgeArenaId
  name: string
  tagline: string
  /** Vignette (salon, annonce). */
  image: string
  accent: string
  layouts: DodgeLayout[]
  /** Layout tiré au sort à chaque manche (sinon : dans l'ordre, la disposition de l'image d'abord). */
  shuffle?: boolean
}

const BASE = import.meta.env?.BASE_URL ?? '/'

/** Demi-tailles de chaque objet, couché le long de x : [demi-longueur, demi-profondeur]. */
const SIZE: Record<Exclude<CoverKind, 'panel'>, [number, number]> = {
  coolers: [1.15, 0.5],
  loungers: [1.25, 0.5],
  surf: [0.9, 0.35],
  acCrate: [1.05, 0.5],
  acVent: [1.25, 0.5],
  matsVault: [1.35, 0.6],
  benchCase: [1.25, 0.45],
  plinth: [0.5, 0.45],
}
/** Objet en (x, z), le long de x, ou le long de z (`turn`) : il coupe alors les tirs d'un camp à l'autre. */
const at = (kind: Exclude<CoverKind, 'panel'>, x: number, z: number, turn = false): Cover => {
  const [a, b] = SIZE[kind]
  return { x, z, hw: turn ? b : a, hd: turn ? a : b, kind }
}

export const DODGE_ARENAS: Record<DodgeArenaId, DodgeArenaInfo> = {
  plage: {
    id: 'plage',
    name: 'Plage au couchant',
    tagline: 'Pieds dans le sable, face aux vagues',
    image: `${BASE}dodge/arenas/plage.jpg`,
    accent: '#ffb45a',
    layouts: [
      {
        id: 'plage_1',
        name: 'Bord de mer',
        covers: [at('coolers', -4.2, -3.7), at('loungers', 3.1, -3.7), at('surf', 6.4, -2.6, true), at('loungers', -3.1, 3.7), at('surf', -6.4, 2.6, true), at('coolers', 4.2, 3.7)],
      },
      {
        id: 'plage_2',
        name: 'Marée haute',
        covers: [at('loungers', -4.4, -1.9, true), at('loungers', 4.4, 1.9, true), at('coolers', -7.2, 3, true), at('coolers', 7.2, -3, true), at('surf', -2.6, 4), at('surf', 2.6, -4)],
      },
      {
        id: 'plage_3',
        name: 'Pique-nique',
        covers: [at('coolers', -5.6, 0, true), at('coolers', 5.6, 0, true), at('surf', -3, -3.6, true), at('surf', 3, 3.6, true), at('loungers', -7, 4.2), at('loungers', 7, -4.2)],
      },
    ],
  },
  toit: {
    id: 'toit',
    name: 'Toit de la ville',
    tagline: 'Terrain de basket au sommet, au crépuscule',
    image: `${BASE}dodge/arenas/toit.jpg`,
    accent: '#e0526a',
    layouts: [
      { id: 'toit_1', name: 'Toit-terrasse', covers: [at('acCrate', -3.6, -3.6), at('acCrate', 3.4, -3.8), at('acCrate', -3.4, 3.8), at('acVent', 3.8, 3.6)] },
      { id: 'toit_2', name: 'Soufflerie', covers: [at('acCrate', -4.6, 1.7, true), at('acVent', 4.6, -1.7, true), at('acVent', -7.4, -3, true), at('acCrate', 7.4, 3, true)] },
      { id: 'toit_3', name: 'Chantier', covers: [at('acVent', -3, -2.4, true), at('acVent', 3, 2.4, true), at('acCrate', -6.6, 3.8), at('acCrate', 6.6, -3.8), at('acCrate', -8, -0.6, true), at('acCrate', 8, 0.6, true)] },
    ],
  },
  gymnase: {
    id: 'gymnase',
    name: 'Grand gymnase',
    tagline: 'Parquet verni, gradins pleins et néons',
    image: `${BASE}dodge/arenas/gymnase.jpg`,
    accent: '#ff5fa8',
    layouts: [
      {
        id: 'gymnase_1',
        name: 'Salle de sport',
        covers: [at('benchCase', -3.4, -3.6), at('matsVault', 3.4, -3.6), at('matsVault', -3.4, 3.6), at('benchCase', 3.4, 3.6), at('plinth', -7, -1.9), at('plinth', -7, 2.2), at('plinth', 7, -2.2), at('plinth', 7, 1.9)],
      },
      {
        id: 'gymnase_2',
        name: 'Parcours',
        covers: [at('matsVault', -4.6, -1.4, true), at('matsVault', 4.6, 1.4, true), at('plinth', -2.6, 3.4), at('plinth', 2.6, -3.4), at('benchCase', -7.4, 3, true), at('benchCase', 7.4, -3, true)],
      },
      {
        id: 'gymnase_3',
        name: 'Échauffement',
        covers: [at('plinth', -3, 0), at('plinth', 3, 0), at('benchCase', -5.4, -3.4, true), at('benchCase', 5.4, 3.4, true), at('matsVault', -6.4, 3.4), at('matsVault', 6.4, -3.4)],
      },
    ],
  },
  neon: {
    id: 'neon',
    name: 'Stade néon',
    tagline: 'Le stade d’origine, tout en lumière',
    image: `${BASE}dodge/arenas/neon.jpg`,
    accent: '#9b5cff',
    layouts: NEON_LAYOUTS,
    shuffle: true,
  },
}

export const dodgeArenaOf = (id: DodgeArenaId | undefined) => DODGE_ARENAS[id ?? 'neon'] ?? DODGE_ARENAS.neon
