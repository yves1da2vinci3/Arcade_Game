/**
 * Catalogue des sections, le long de x. Une équipe joue une section, puis l'autre rejoue la même.
 * Un niveau en enchaîne 5, 7 ou 9 (`NIVEAUX`) : toujours un nombre impair, le gong en dernier.
 * Les trois premières se touchent ; les autres sont des îles à part, une tous les 100 m (`ile`).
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
  /** Monte-charge : montée quand la manivelle est à fond. */
  rise?: number
  /** Porte : abscisses des dalles qui l'ouvrent (toutes celles de la section par défaut). */
  by?: number[]
  /** Affichage : la pièce vient du fond, ou sort de la brume, à l'approche du duo. */
  fond?: boolean
}

export interface Post {
  x: number
  /** Poulie du portique au-dessus du vide. */
  pulley?: [number, number]
}

/** Vue plate de côté, ou chemin et caméra en relief. */
export type Vue = '2D' | '2.5D'

export interface Section {
  /** Numéro au catalogue. */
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
  /** Pieds de mur où l'Ancre fait la courte échelle. */
  boosts?: number[]
  /** Zone d'élan du saut à deux. */
  sync?: [number, number]
  gong?: number
  /** Vue selon l'endroit : [abscisse, vue à partir de là]. */
  vues: [number, Vue][]
  trap: { gust: [number, number]; block: string; panel: string }
}

const sol = (id: string, x0: number, x1: number, top = 0): SolidDef => ({ id, kind: 'sol', x0, x1, top, bottom: top - 12 })
const planche = (id: string, x0: number, top: number): SolidDef => ({ id, kind: 'planche', x0, x1: x0 + 1.8, top, bottom: top - 0.16, thin: true, fond: true })
const volet = (id: string, x: number, bottom = 0, fond = false): SolidDef => ({ id, kind: 'panneau', x0: x - 0.1, x1: x + 0.1, top: bottom + 3.2, bottom, fond })
const porte = (id: string, x: number, by?: number[]): SolidDef => ({ id, kind: 'porte', x0: x - 0.12, x1: x + 0.12, top: 3.6, bottom: 0, by })
const pilier = (id: string, x0: number, x1: number, top: number, fond = false): SolidDef => ({ id, kind: 'pilier', x0, x1, top, bottom: top - 12, fond })
/** Marche posée sur un sol. */
const marche = (id: string, x0: number, base = 0): SolidDef => ({ id, kind: 'pilier', x0, x1: x0 + 2, top: base + 1, bottom: base })
const pont = (id: string, x0: number, x1: number, slide: number): SolidDef => ({ id, kind: 'pont', x0, x1, top: -0.14, bottom: -0.42, thin: true, slide })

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
  ...Array.from({ length: 6 }, (_, i): SolidDef => ({ id: `pl${i}`, kind: 'planche', x0: 97.15 + i * 2, x1: 98.95 + i * 2, top: [0, 0.15, 0.3, 0.3, 0.15, 0][i], bottom: [0, 0.15, 0.3, 0.3, 0.15, 0][i] - 0.16, thin: true, fond: true })),
  sol('s3b', 109, 118),
  { id: 'pan3', kind: 'panneau', x0: 111.6, x1: 111.8, top: 3.2, bottom: 0, fond: true },
  sol('s3c', 118, 131, 3.8),
  { id: 'pilier3', kind: 'pilier', x0: 134.4, x1: 135.6, top: 2, bottom: -10, fond: true },
  sol('s3d', 137.4, 150, 3.4),
  // ── Section 4 : la spirale, montée en courant autour d'une tour ──
  sol('sp_a', 188, 206),
  ...[0.35, 0.7, 1.05, 1.4].map((t, i) => planche(`sp_p${i}`, 207.1 + i * 2, t)),
  sol('sp_b', 215.2, 221, 1.6),
  volet('sp_pan', 217.8, 1.6, true),
  pilier('sp_c', 223.3, 225.5, 2.2, true),
  pilier('sp_d', 227.8, 230, 2.8, true),
  ...[3.1, 3.3, 3.5].map((t, i) => planche(`sp_q${i}`, 231.1 + i * 2, t)),
  sol('sp_e', 237.2, 254, 3.8),
  // ── Section 5 : les deux portes, chacun ouvre à l'autre ──
  sol('dp_a', 288, 313),
  porte('dp_1', 307, [303, 310]),
  sol('dp_b', 315.6, 346),
  porte('dp_2', 323, [319, 326]),
  volet('dp_pan', 317.2),
  marche('dp_m', 329),
  // ── Section 6 : les balançoires, deux portiques à la suite ──
  sol('ba_a', 388, 404),
  sol('ba_b', 414, 424),
  sol('ba_c', 434, 452),
  volet('ba_pan', 418.8, 0, true),
  marche('ba_m', 437),
  // ── Section 7 : le monte-charge ──
  sol('mc_a', 488, 506),
  { id: 'mc_lift', kind: 'pont', x0: 506.3, x1: 509.3, top: -0.14, bottom: -0.42, thin: true, rise: 5.1 },
  sol('mc_b', 509.6, 519, 5),
  volet('mc_pan', 515, 5, true),
  pilier('mc_c', 521.4, 523.6, 5.3),
  sol('mc_d', 526, 542, 5),
  // ── Section 8 : le mur à deux étages ──
  sol('mu_a', 588, 604),
  marche('mu_m', 595),
  sol('mu_b', 604, 614, 3.8),
  sol('mu_c', 614, 621, 7.6),
  volet('mu_pan', 619.2, 7.6),
  sol('mu_d', 623.6, 640, 7.6),
  // ── Section 9 : les deux rives, corde puis pont ──
  sol('ri_a', 688, 704),
  pont('ri_p1', 699.2, 703.9, 5),
  pont('ri_p2', 714.1, 718.8, -5),
  sol('ri_b', 714, 727.4),
  volet('ri_pan', 720.6, 0, true),
  pilier('ri_c', 730.2, 731.4, -1.4, true),
  sol('ri_d', 733.8, 752, -0.4),
  marche('ri_m', 736.5, -0.4),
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
    vues: [[0, '2D'], [28.5, '2.5D']],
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
    vues: [[46, '2D']],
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
    boosts: [116.9],
    vues: [[92, '2.5D']],
    sync: [127.6, 131.25],
    gong: 144,
    trap: { gust: [97, 109], block: 'pl3', panel: 'pan3' },
  },
  {
    n: 4,
    name: 'La spirale',
    hint: { ancre: 'Laissez repousser les planches, puis suivez', sauteur: 'Courez : les planches cèdent' },
    start: 196,
    end: 246,
    checkpoints: [[196, 0], [216, 1.6], [224.4, 2.2], [238.6, 3.8]],
    orbs: [[210, 2.2], [214, 2.9], [226.7, 4.4], [234, 4.9], [242, 5.5]],
    posts: [],
    vues: [[196, '2.5D']],
    trap: { gust: [221, 231], block: 'sp_d', panel: 'sp_pan' },
  },
  {
    n: 5,
    name: 'Les deux portes',
    hint: { ancre: 'Tenez la dalle, puis passez à votre tour', sauteur: 'Passez, et tenez la dalle derrière la porte' },
    start: 296,
    end: 335,
    checkpoints: [[296, 0], [308.4, 0], [316, 0], [324.4, 0]],
    orbs: [[305, 1.7], [314.3, 2.1], [321, 1.7], [325, 1.7], [330, 2.6]],
    posts: [],
    plates: [303, 310, 319, 326],
    vues: [[296, '2D']],
    trap: { gust: [312, 316], block: 'dp_m', panel: 'dp_pan' },
  },
  {
    n: 6,
    name: 'Les balançoires',
    hint: { ancre: 'Plantez-vous au poteau et retenez la corde', sauteur: 'Balancez-vous, puis plantez-vous en face' },
    start: 396,
    end: 443,
    checkpoints: [[396, 0], [415.4, 0], [435.4, 0]],
    orbs: [[406.3, -0.4], [411.7, -0.4], [419, 1.8], [429, -0.9], [438, 2.5]],
    posts: [{ x: 402.4, pulley: [409, 6.4] }, { x: 415.6, pulley: [409, 6.4] }, { x: 422.4, pulley: [429, 6.4] }, { x: 435.6, pulley: [429, 6.4] }],
    vues: [[396, '2.5D']],
    trap: { gust: [404, 414], block: 'ba_m', panel: 'ba_pan' },
  },
  {
    n: 7,
    name: 'Le monte-charge',
    hint: { ancre: 'Tournez la manivelle, puis montez sur le plateau', sauteur: 'Montez, plantez-vous et hissez l’Ancre' },
    start: 496,
    end: 533,
    checkpoints: [[496, 0], [510.6, 5], [522.5, 5.3], [527, 5]],
    orbs: [[499, 1.7], [507.8, 3.6], [513, 6.7], [520.2, 6.9], [524.8, 7]],
    posts: [{ x: 512 }],
    crank: 503.4,
    vues: [[496, '2.5D'], [519, '2D']],
    trap: { gust: [518, 526], block: 'mc_c', panel: 'mc_pan' },
  },
  {
    n: 8,
    name: 'Le mur',
    hint: { ancre: 'Offrez la courte échelle au pied de chaque mur', sauteur: 'Montez, plantez-vous et hissez l’Ancre' },
    start: 592,
    end: 632,
    checkpoints: [[592, 0], [605.4, 3.8], [615.4, 7.6], [624.8, 7.6]],
    orbs: [[596, 2.7], [601, 1.7], [609, 5.5], [618, 9.3], [622.3, 9.6]],
    posts: [{ x: 606.6 }, { x: 616.6 }],
    boosts: [602.9, 612.9],
    vues: [[592, '2D']],
    trap: { gust: [620.5, 624], block: 'mu_m', panel: 'mu_pan' },
  },
  {
    n: 9,
    name: 'Les deux rives',
    hint: { ancre: 'Retenez la corde : le pont viendra', sauteur: 'Balancez-vous, puis abaissez le levier' },
    start: 694,
    end: 743,
    checkpoints: [[694, 0], [715.4, 0], [735, -0.4]],
    orbs: [[706.3, -0.4], [711.7, -0.4], [719, 1.8], [730.8, 2.6], [738, 2.2]],
    posts: [{ x: 702.4, pulley: [709, 6.4] }],
    lever: 717.4,
    sync: [724, 727.65],
    vues: [[694, '2.5D']],
    trap: { gust: [704, 714], block: 'ri_m', panel: 'ri_pan' },
  },
]

/** Niveaux de 5, 7 et 9 sections (rangs dans SECTIONS). 2D et 2.5D s'y suivent ; le gong ferme toujours la marche. */
export const NIVEAUX: Record<number, number[]> = {
  5: [0, 3, 1, 6, 2],
  7: [0, 3, 4, 5, 1, 6, 2],
  9: [0, 3, 4, 5, 1, 8, 7, 6, 2],
}
/** Île d'une section : les trois premières partagent la même. */
export const ile = (section: number) => (section < 3 ? 0 : section)
/** Section dont le terrain contient l'abscisse x. */
export const sectionDe = (x: number) => (x < 43.5 ? 0 : x < 89 ? 1 : x < 170 ? 2 : Math.min(8, 3 + Math.floor((x - 180) / 100)))
/** Hauteur du sol à l'abscisse x. */
export const hauteur = (x: number) => SOLIDS.reduce((h, s) => (s.kind === 'sol' && x >= s.x0 && x <= s.x1 ? Math.max(h, s.top) : h), -99)
export function vueDe(section: number, x: number): Vue {
  const v = SECTIONS[section].vues
  let out = v[0][1]
  for (const [from, w] of v) if (x >= from) out = w
  return out
}
