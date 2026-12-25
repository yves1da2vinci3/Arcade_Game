/** Canyon de bambous : roues de pierre, ponts de corde, cascades. Rangs 19 à 23, îles à 1780, 1880, 1980, 2080 et 2180 m. */
import { crans, lame, marche, pilier, sol, volet, type Roue, type Section, type SolidDef } from '../terrain'

const GRANDE: Roue = { at: [1908.6, -0.6], r: 3.4, v: 0.85, menee: true }
const MONTE: Roue = { at: [2007.6, -0.6], r: 3.4, v: 0.7 }
const PLONGE: Roue = { at: [2020.6, -0.5], r: 3.2, v: -0.7 }
const HAUTE: Roue = { at: [2217.4, 0.6], r: 3.4, v: 0.7 }

const solids: SolidDef[] = [
  // ── Le pont de corde ──
  sol('co_a', 1788, 1803),
  lame('co_l1', 1803, 1813),
  sol('co_b', 1813, 1818),
  lame('co_l2', 1818, 1827),
  sol('co_c', 1827, 1846),
  volet('co_pan', 1815.6, 0, true),
  marche('co_m', 1831),
  // ── La roue ──
  sol('ro_a', 1888, 1904),
  ...crans('ro_w', 0, GRANDE),
  sol('ro_b', 1913.3, 1935),
  volet('ro_pan', 1919.6),
  marche('ro_m', 1922.4),
  // ── Les engrenages ──
  sol('gr_a', 1988, 2003),
  ...crans('gr_w', 0, MONTE),
  sol('gr_p', 2012.3, 2016),
  ...crans('gr_x', 1, PLONGE),
  sol('gr_b', 2025.2, 2046),
  volet('gr_pan', 2028.4, 0, true),
  marche('gr_m', 2031),
  // ── La cascade ──
  sol('ca_a', 2088, 2104),
  sol('ca_b', 2114, 2122),
  volet('ca_pan', 2118.8),
  lame('ca_l', 2122, 2131),
  sol('ca_c', 2131, 2150),
  marche('ca_m', 2134.4),
  // ── Le gong du canyon ──
  sol('gc_a', 2188, 2202),
  lame('gc_l', 2202, 2209),
  sol('gc_b', 2209, 2213),
  volet('gc_pan', 2210.4, 0, true),
  ...crans('gc_w', 0, HAUTE),
  sol('gc_c', 2222, 2235, 3.8),
  pilier('gc_q', 2238.4, 2239.6, 2, true),
  sol('gc_d', 2241.4, 2254, 3.4),
]

const sections: Section[] = [
  {
    n: 20,
    name: 'Le pont de corde',
    hint: { ancre: 'Passez quand la cascade s’arrête', sauteur: 'Passez quand la cascade s’arrête' },
    start: 1796,
    end: 1837,
    checkpoints: [[1796, 0], [1814, 0], [1828, 0]],
    orbs: [[1800.5, 1.7], [1808, 1.3], [1814.6, 1.9], [1822.5, 1.3], [1832, 2.6]],
    posts: [],
    cascades: [{ x0: 1821, x1: 1824, every: 5, on: 2.2 }],
    vues: [[1796, '2.5D']],
    trap: { gust: [1803, 1813], block: 'co_m', panel: 'co_pan' },
  },
  {
    n: 21,
    name: 'La roue',
    hint: { ancre: 'Tournez la manivelle : la roue tourne', sauteur: 'Montez sur un cran, puis abaissez le levier' },
    start: 1896,
    end: 1928,
    checkpoints: [[1896, 0], [1914.4, 0]],
    orbs: [[1899, 1.7], [1905.8, 2.4], [1908.6, 4.2], [1911.6, 2.4], [1923.4, 2.6]],
    posts: [],
    crank: 1900.6,
    lever: 1916.4,
    roues: [GRANDE],
    vues: [[1896, '2D']],
    trap: { gust: [1904, 1913], block: 'ro_m', panel: 'ro_pan' },
  },
  {
    n: 22,
    name: 'Les engrenages',
    hint: { ancre: 'Suivez le cran jusqu’en face', sauteur: 'La première roue monte, la seconde plonge' },
    start: 1996,
    end: 2036,
    checkpoints: [[1996, 0], [2013.4, 0], [2026.2, 0]],
    orbs: [[1999.6, 1.7], [2007.6, 4.2], [2014.2, 1.7], [2020.6, -2.4], [2032, 2.6]],
    posts: [],
    roues: [MONTE, PLONGE],
    vues: [[1996, '2.5D']],
    trap: { gust: [2003, 2012], block: 'gr_m', panel: 'gr_pan' },
  },
  {
    n: 23,
    name: 'La cascade',
    hint: { ancre: 'Plantez-vous au poteau et retenez la corde', sauteur: 'Balancez-vous quand la cascade s’arrête' },
    start: 2096,
    end: 2141,
    checkpoints: [[2096, 0], [2115.4, 0], [2132.2, 0]],
    orbs: [[2106.3, -0.4], [2111.7, -0.4], [2117.4, 1.8], [2126.5, 1.3], [2135.4, 2.6]],
    posts: [{ x: 2102.4, pulley: [2109, 6.4] }, { x: 2115.6, pulley: [2109, 6.4] }],
    cascades: [{ x0: 2107.6, x1: 2110.4, every: 7, on: 2.4 }],
    vues: [[2096, '2D']],
    trap: { gust: [2122, 2131], block: 'ca_m', panel: 'ca_pan' },
  },
  {
    n: 24,
    name: 'Le gong du canyon',
    hint: { ancre: 'Montez sur la roue, puis sautez ensemble', sauteur: 'Montez sur la roue, puis sautez ensemble' },
    start: 2196,
    end: 9999,
    checkpoints: [[2196, 0], [2209.8, 0], [2223.5, 3.8], [2242.4, 3.4]],
    orbs: [[2199, 1.7], [2205.5, 1.3], [2217.4, 5.4], [2228, 5.4], [2238.3, 6.3]],
    posts: [{ x: 2224.6 }],
    sync: [2231.6, 2235.25],
    gong: 2248,
    roues: [HAUTE],
    vues: [[2196, '2.5D']],
    trap: { gust: [2202, 2209], block: 'gc_q', panel: 'gc_pan' },
  },
]
export const CANYON = { solids, sections }
