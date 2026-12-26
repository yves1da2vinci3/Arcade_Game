/**
 * Les 4 arènes de Dodgeball Royale : fiche (salon, annonce) et layouts d'abris. Plage, toit et gymnase suivent les
 * images de référence (docs/ref/dodge-arena-*.jpg) : la manche 1 reprend l'esprit de l'image, les suivantes tirent
 * un autre layout au sort, sans répétition dans la partie.
 *
 * Règles des layouts (contrôlées par un script de vérification, cf. docs/dodgeball.md) :
 * - 8 à 11 abris, des gros qui coupent le terrain et des petits pour une seule personne ;
 * - disposition symétrique par demi-tour : (x, z) a son jumeau en (−x, −z), les deux camps ont la même chance ;
 * - camps de départ libres (|x| > 9,2), balles du centre dégagées (x = 0, z = 0, ±2,2, ±4,2) ;
 * - passages d'au moins 1,5 m entre deux abris, et entre un abri et le bord (ou abri collé au bord) ;
 * - aucune ligne de tir droite d'un camp à l'autre, sauf un couloir voulu (au centre, ou le long des deux bords).
 */
import type { Cover, CoverKind, DodgeLayout } from './config'
import type { DodgeArenaId } from './types'

interface DodgeArenaInfo {
  id: DodgeArenaId
  name: string
  tagline: string
  /** Vignette (salon, annonce). */
  image: string
  accent: string
  layouts: DodgeLayout[]
  /** Tous les layouts tirés au sort (sinon : la manche 1 joue le premier, celui de l'image). */
  shuffle?: boolean
}

const BASE = import.meta.env?.BASE_URL ?? '/'

/** Demi-tailles de chaque objet, couché le long de x : [demi-longueur, demi-profondeur]. */
const SIZE: Record<Exclude<CoverKind, 'panel'>, [number, number]> = {
  column: [0.35, 0.35],
  cube: [0.6, 0.6],
  coolers: [1.15, 0.5],
  loungers: [1.25, 0.5],
  surf: [0.9, 0.35],
  boat: [1.6, 0.7],
  lifeguard: [0.7, 0.6],
  sandcastle: [0.75, 0.75],
  crates: [0.55, 0.55],
  acCrate: [1.05, 0.5],
  acVent: [1.25, 0.5],
  pipes: [1.4, 0.45],
  reel: [0.7, 0.55],
  skylight: [1.1, 0.8],
  pallets: [0.65, 0.65],
  barrels: [0.72, 0.38],
  matsVault: [1.35, 0.6],
  benchCase: [1.25, 0.45],
  plinth: [0.5, 0.45],
  pommel: [0.9, 0.4],
  ballCart: [0.55, 0.42],
  foam: [0.6, 0.6],
  rolledMats: [1.1, 0.45],
}
/** Objet en (x, z), le long de x, ou le long de z (`turn`) : il coupe alors les tirs d'un camp à l'autre. */
const at = (kind: Exclude<CoverKind, 'panel'>, x: number, z: number, turn = false): Cover => {
  const [a, b] = SIZE[kind]
  return { x, z, hw: turn ? b : a, hd: turn ? a : b, kind }
}
/** Panneau néon de demi-tailles (hw, hd). */
const panel = (x: number, z: number, hw: number, hd: number): Cover => ({ x, z, hw, hd, kind: 'panel' })
/** Panneau long en z (coupe les tirs d'un camp à l'autre), panneau long en x (trace un couloir). */
const V = (x: number, z: number) => panel(x, z, 0.3, 0.95)
const H = (x: number, z: number) => panel(x, z, 0.95, 0.3)
/** Muret d'angle : un panneau en z et un panneau en x collés ; `sx`, `sz` orientent le retour. */
const corner = (x: number, z: number, sx: 1 | -1, sz: 1 | -1): Cover[] => [panel(x, z, 0.3, 0.95), panel(x + sx * 1.15, z + sz * 0.65, 0.85, 0.3)]

/** Chaque abri et son jumeau par demi-tour (un abri centré sur (0, 0) est son propre jumeau). */
const sym = (...list: (Cover | Cover[])[]): Cover[] =>
  list.flat().flatMap((c) => (c.x === 0 && c.z === 0 ? [c] : [c, { ...c, x: -c.x, z: -c.z }]))
const layout = (id: string, name: string, ...list: (Cover | Cover[])[]): DodgeLayout => ({ id, name, covers: sym(...list) })

/** « Vent contraire » : seul layout asymétrique (cahier ajouts § 1) ; son miroir échange les deux camps. */
const ASYM: Cover[] = [V(-7.7, -2.6), V(-5.6, 2), at('cube', -3.2, -0.2), ...corner(-7.6, 4.9, 1, 1), at('column', -1.8, 4.3), V(6, 2.6), V(7.9, -2.2), at('column', 2.4, -1.4), at('cube', 4.4, -4.1)]

export const DODGE_ARENAS: Record<DodgeArenaId, DodgeArenaInfo> = {
  plage: {
    id: 'plage',
    name: 'Plage au couchant',
    tagline: 'Pieds dans le sable, face aux vagues',
    image: `${BASE}dodge/arenas/plage.jpg`,
    accent: '#ffb45a',
    layouts: [
      layout('plage_1', 'Bord de mer', at('coolers', -4.2, -3.95), at('loungers', 3.1, -3.7), at('surf', -6.4, 2.6, true), at('sandcastle', 2, 0.9), at('lifeguard', -7.6, -5.45)),
      layout('plage_2', 'Marée haute', at('boat', -4.2, 1.7, true), at('crates', 1.6, 1.2), at('coolers', -7, -4.75, true), at('surf', -8.2, -1, true), at('loungers', -2.4, 5.4)),
      layout('plage_3', 'Pique-nique', at('sandcastle', -2.4, 2.4), at('loungers', -5.4, -3.05, true), at('crates', -8, 1.2), at('boat', 2.6, -5.4), at('lifeguard', -8.2, -5.4)),
      layout('plage_4', 'Digue', at('crates', -1.8, 0.8), at('coolers', -4.6, -1.6, true), at('boat', -3.6, 3.9), at('loungers', -7.4, -5.4), at('surf', -7.6, 1.6, true)),
      layout('plage_5', 'Château', at('sandcastle', -2.2, -1.2), at('lifeguard', -5.2, 2), at('surf', -5, -3.8, true), at('coolers', -1.8, 5.4), at('crates', -8, -1)),
    ],
  },
  toit: {
    id: 'toit',
    name: 'Toit de la ville',
    tagline: 'Terrain de basket au sommet, au crépuscule',
    image: `${BASE}dodge/arenas/toit.jpg`,
    accent: '#e0526a',
    layouts: [
      layout('toit_1', 'Toit-terrasse', at('acCrate', -3.6, -3.6), at('acVent', 3.6, -3.6), at('reel', -1.9, 1), at('skylight', -7, -1.4, true), at('pallets', -7.4, 5.45)),
      layout('toit_2', 'Soufflerie', at('acVent', -4.6, 1.7, true), at('acCrate', -7.4, -3, true), at('barrels', 1.9, 0.7), at('pipes', -3.4, -5.6), at('pallets', -8.2, 2.6)),
      layout('toit_3', 'Chantier', at('pipes', -3, -2.4, true), at('reel', 2.1, -1.1), at('acCrate', -6.6, 4), at('pallets', -8.2, -1.6), at('barrels', -1.6, 5.5)),
      layout('toit_4', 'Verrières', at('skylight', -2.4, 1.6), at('skylight', -6.2, -2.2, true), at('barrels', -5.4, 4.2), at('acCrate', -2.2, -5.5), at('reel', -8.3, 0.9)),
      layout('toit_5', 'Livraison', at('pallets', -1.9, -1.1), at('acVent', -4.8, 2.15, true), at('pipes', -4.6, -4.25), at('barrels', -8, -1.4, true), at('reel', -7.8, 5.3)),
    ],
  },
  gymnase: {
    id: 'gymnase',
    name: 'Grand gymnase',
    tagline: 'Parquet verni, gradins pleins et néons',
    image: `${BASE}dodge/arenas/gymnase.jpg`,
    accent: '#ff5fa8',
    layouts: [
      layout('gymnase_1', 'Salle de sport', at('benchCase', -3.4, -3.6), at('matsVault', 3.4, -3.6), at('plinth', -7, -1.9), at('plinth', -7, 2.2), at('ballCart', -1.9, 0.75)),
      layout('gymnase_2', 'Parcours', at('matsVault', -4.6, 1.5, true), at('pommel', 1.9, 1.2), at('foam', -2.6, -3.8), at('benchCase', -7.4, -3, true), at('rolledMats', -2.4, 5.55)),
      layout('gymnase_3', 'Échauffement', at('foam', -2, 0.9), at('benchCase', -5.4, -3.4, true), at('matsVault', -6.4, 3.4), at('rolledMats', -8, -0.3, true), at('ballCart', -1.9, -5.4)),
      layout('gymnase_4', 'Agrès', at('pommel', -2.1, -1.2), at('plinth', -5, 1.9), at('rolledMats', -5, -3.4, true), at('matsVault', -1.9, 5.4), at('foam', -8, -1.2)),
      layout('gymnase_5', 'Récréation', at('ballCart', 1.8, 0.7), at('foam', -4.6, -1.4), at('benchCase', -4.4, 3.4), at('rolledMats', -7.6, 1.6, true), at('plinth', -2.6, -5.4)),
    ],
  },
  neon: {
    id: 'neon',
    name: 'Stade néon',
    tagline: 'Le stade d’origine, tout en lumière',
    image: `${BASE}dodge/arenas/neon.jpg`,
    accent: '#9b5cff',
    shuffle: true,
    layouts: [
      layout('couloirs', 'Couloirs', H(-6.4, -2.4), H(-3, 2.4), V(-8.7, 3.4), at('column', -1.8, -1.1), at('cube', -5.4, 5.3)),
      layout('foret', 'Forêt', at('column', -8.1, -3.4), at('column', -6.2, 0.8), at('cube', -4.1, -2.4), at('column', -2.7, 3.6), at('column', -1.6, -0.6)),
      { id: 'ouvert', name: 'Ouvert', covers: sym(V(-5.6, 1.6)) },
      { id: 'asym_a', name: 'Vent contraire', covers: ASYM },
      { id: 'asym_b', name: 'Vent contraire (miroir)', covers: ASYM.map((c) => ({ ...c, x: -c.x })) },
      layout('central', 'Citadelle', panel(0, 0, 0.7, 1.5), V(-6.4, 3.2), corner(-4.4, -2.6, 1, -1), at('column', -7.8, -1.2), at('cube', -3, 5.4)),
    ],
  },
}

export const dodgeArenaOf = (id: DodgeArenaId | undefined) => DODGE_ARENAS[id ?? 'neon'] ?? DODGE_ARENAS.neon
