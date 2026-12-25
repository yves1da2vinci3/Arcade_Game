/**
 * Niveau 1 : trois sections bout à bout, le long de x. Une équipe joue une section, puis l'autre rejoue la même.
 * Les boîtes ci-dessous sont les seules collisions ; le décor (src/three/relais/Decor.tsx) se pose dessus.
 */
export type SolidKind = 'sol' | 'pilier' | 'pont' | 'planche' | 'porte' | 'panneau'

export interface SolidDef {
  id: string
  kind: SolidKind
  x0: number
  x1: number
  /** Dessus et dessous. */
  top: number
  bottom: number
  /** Traversable par le dessous et les côtés. */
  thin?: boolean
  /** Pont coulissant : déplacement en x quand la manivelle est à fond. */
  slide?: number
}

export interface Post {
  x: number
  /** Poulie du portique au-dessus du vide. */
  pulley?: [number, number]
}

export interface Section {
  n: number
  name: string
  hint: Record<'sauteur' | 'ancre', string>
  start: number
  /** Les deux équipiers au-delà : section finie (sauf section au gong). */
  end: number
  checkpoints: [number, number][]
  orbs: [number, number][]
  posts: Post[]
  crank?: number
  lever?: number
  plates?: number[]
  boost?: number
  /** Zone d'élan du saut à deux. */
  sync?: [number, number]
  gong?: number
  trap: { gust: [number, number]; block: string; panel: string }
}

const sol = (id: string, x0: number, x1: number, top = 0): SolidDef => ({ id, kind: 'sol', x0, x1, top, bottom: top - 12 })

export const SOLIDS: SolidDef[] = [
  // ── Section 1 : pont mobile ──
  sol('s1a', -8, 8),
  sol('s1b', 10.6, 16),
  { id: 'pontA', kind: 'pont', x0: 11.4, x1: 15.9, top: -0.14, bottom: -0.42, thin: true, slide: 4.7 },
  { id: 'pilier1', kind: 'pilier', x0: 22.4, x1: 25, top: 0, bottom: -12 },
  { id: 'pontB', kind: 'pont', x0: 31.1, x1: 35.4, top: -0.14, bottom: -0.42, thin: true, slide: -4.4 },
  sol('s1c', 31, 66),
  { id: 'pan1', kind: 'panneau', x0: 12.3, x1: 12.5, top: 3.2, bottom: 0 },
  // ── Section 2 : interrupteur et corde ──
  { id: 'porte', kind: 'porte', x0: 55, x1: 55.24, top: 3.6, bottom: 0 },
  { id: 'pan2', kind: 'panneau', x0: 61, x1: 61.2, top: 3.2, bottom: 0 },
  { id: 'marche2', kind: 'pilier', x0: 78.5, x1: 80.5, top: 1, bottom: 0 },
  sol('s2b', 76, 97),
  // ── Section 3 : saut final ──
  ...Array.from({ length: 6 }, (_, i): SolidDef => ({ id: `pl${i}`, kind: 'planche', x0: 97.15 + i * 2, x1: 98.95 + i * 2, top: [0, 0.15, 0.3, 0.3, 0.15, 0][i], bottom: [0, 0.15, 0.3, 0.3, 0.15, 0][i] - 0.16, thin: true })),
  sol('s3b', 109, 118),
  { id: 'pan3', kind: 'panneau', x0: 111.6, x1: 111.8, top: 3.2, bottom: 0 },
  sol('s3c', 118, 131, 3.8),
  { id: 'pilier3', kind: 'pilier', x0: 134.4, x1: 135.6, top: 2, bottom: -10 },
  sol('s3d', 137.4, 150, 3.4),
]

export const SECTIONS: Section[] = [
  {
    n: 1,
    name: 'Le pont mobile',
    hint: { ancre: 'Tenez la manivelle : le pont avance', sauteur: 'Traversez, puis abaissez le levier' },
    start: 0,
    end: 41,
    checkpoints: [[0, 0], [11.4, 0], [23.6, 0], [32.2, 0]],
    orbs: [[9.3, 1.9], [18.4, 1.1], [23.7, 2.3], [28.6, 1.1], [36.5, 1.7]],
    posts: [],
    crank: 14.6,
    lever: 34,
    trap: { gust: [16, 31], block: 'pilier1', panel: 'pan1' },
  },
  {
    n: 2,
    name: 'La porte et la corde',
    hint: { ancre: 'Tenez la dalle, puis plantez-vous au poteau', sauteur: 'Passez la porte, puis balancez-vous' },
    start: 46,
    end: 86,
    checkpoints: [[46, 0], [57.5, 0], [77.2, 0]],
    orbs: [[52, 1.7], [59, 1.7], [68.3, -0.4], [73.7, -0.4], [79.5, 2.5]],
    posts: [{ x: 64.4, pulley: [71, 6.4] }, { x: 77.6, pulley: [71, 6.4] }],
    plates: [50.5, 58.6],
    trap: { gust: [66, 76], block: 'marche2', panel: 'pan2' },
  },
  {
    n: 3,
    name: 'Le saut du gong',
    hint: { ancre: 'Offrez la courte échelle au pied du mur', sauteur: 'Montez, plantez-vous et hissez l’Ancre' },
    start: 92,
    end: 999,
    checkpoints: [[92, 0], [109.8, 0], [119.5, 3.8], [138.4, 3.4]],
    orbs: [[100, 1.5], [104, 1.7], [115, 1.7], [124, 5.4], [134.3, 6.3]],
    posts: [{ x: 120.6 }],
    boost: 116.9,
    sync: [127.6, 131.25],
    gong: 144,
    trap: { gust: [97, 109], block: 'pl3', panel: 'pan3' },
  },
]
