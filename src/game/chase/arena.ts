/**
 * Géométrie des arènes de Chat & Souris (« Quad » de 14 × 14 m), partagée par la simulation et le rendu 3D.
 * Repère : x vers la droite de l'écran, z vers la caméra (le haut de l'écran est -z), sol à y = 0.
 * Les dispositions d'obstacles de chaque arène sont dans arenas.ts.
 *
 * Types d'obstacles (boîtes de collision exactes) :
 *   - `vault` : blocs, franchis d'un saut par-dessus au contact (ou au bouton d'action, à 1,2 m) ;
 *   - `lowBar` : barres basses à 0,85 m, passées en glissade (au contact, ou au bouton) ;
 *   - `wallRun` : murs de 2,4 m, longés en course murale (au contact, ou au bouton) ;
 *   - `post` : poteaux (barres basses, portique central), contournés.
 * Toutes les arènes ont au centre le portique carré, sa corde (barre de fer) et son tapis.
 */

export const HALF = 7
/** Coins de départ (cahier § 1). */
export const SPAWNS: [number, number][] = [
  [-5, -5],
  [5, 5],
]

export type ObstacleKind = 'vault' | 'lowBar' | 'wallRun' | 'post'

/** Habillage d'un obstacle (purement visuel, choisi par arène). */
export type ObstacleSkin =
  | 'box'
  | 'crate'
  | 'plinth'
  | 'tires'
  | 'pallets'
  | 'steel'
  | 'bench'
  | 'rail'
  | 'barrier'
  | 'plywood'
  | 'container'
  | 'panel'
  | 'bamboo'
  | 'rig'

export interface Obstacle {
  kind: ObstacleKind
  x: number
  z: number
  /** Demi-largeur (x) et demi-profondeur (z). */
  hw: number
  hd: number
  /** Hauteur de l'objet affiché (barre basse : hauteur de la barre). */
  h: number
  skin: ObstacleSkin
}

export const VAULT_H = 1.1
export const LOW_BAR_H = 0.85
export const WALL_H = 2.4

/** Portique central : 4 poteaux à ±RIG_HALF, traverses à RIG_H ; la corde pend au centre, prise à SWING_H. */
export const RIG_HALF = 1.6
export const RIG_H = 3.2
export const SWING_H = 2.3
const RIG_POST = 0.12
const BAR_POST = 0.09

/** Bloc à franchir. */
export const block = (x: number, z: number, hw: number, hd: number, skin: ObstacleSkin, h = VAULT_H): Obstacle => ({ kind: 'vault', x, z, hw, hd, h, skin })

/** Barre basse (le long de x ou de z) et ses deux poteaux. */
export function lowBar(x: number, z: number, half: number, axis: 'x' | 'z', skin: ObstacleSkin): Obstacle[] {
  const along = axis === 'x'
  return [
    { kind: 'lowBar', x, z, hw: along ? half : 0.06, hd: along ? 0.06 : half, h: LOW_BAR_H, skin },
    ...[-1, 1].map(
      (s): Obstacle => ({
        kind: 'post',
        x: along ? x + s * (half + BAR_POST) : x,
        z: along ? z : z + s * (half + BAR_POST),
        hw: BAR_POST,
        hd: BAR_POST,
        h: LOW_BAR_H,
        skin,
      }),
    ),
  ]
}

/** Mur de course (le long de x ou de z), demi-épaisseur `thick`. */
export const wall = (x: number, z: number, half: number, axis: 'x' | 'z', skin: ObstacleSkin, thick = 0.15): Obstacle => ({
  kind: 'wallRun',
  x,
  z,
  hw: axis === 'x' ? half : thick,
  hd: axis === 'x' ? thick : half,
  h: WALL_H,
  skin,
})

/** Poteaux du portique central. */
export const centerRig = (): Obstacle[] =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz): Obstacle => ({ kind: 'post', x: sx * RIG_HALF, z: sz * RIG_HALF, hw: RIG_POST, hd: RIG_POST, h: RIG_H, skin: 'rig' })))

/** Copie par symétrie centrale (x, z) → (−x, −z) : les deux coins de départ se valent. */
export const mirror = (list: Obstacle[]): Obstacle[] => [...list, ...list.map((o) => ({ ...o, x: -o.x, z: -o.z }))]

/** Mur de course : longé selon x (sinon selon z). */
export const alongX = (o: Obstacle) => o.hw > o.hd

/**
 * Repousse un cercle (x, z, rayon r) hors d'une boîte. Renvoie la normale de sortie et la profondeur, ou null
 * s'il ne la touche pas.
 */
export function pushOut(o: Obstacle, x: number, z: number, r: number): { nx: number; nz: number; depth: number } | null {
  const cx = Math.max(o.x - o.hw, Math.min(o.x + o.hw, x))
  const cz = Math.max(o.z - o.hd, Math.min(o.z + o.hd, z))
  const dx = x - cx
  const dz = z - cz
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return null
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2)
    return { nx: dx / d, nz: dz / d, depth: r - d }
  }
  // Centre dans la boîte : sortie par le côté le plus proche
  const ex = o.hw - Math.abs(x - o.x)
  const ez = o.hd - Math.abs(z - o.z)
  return ex < ez ? { nx: Math.sign(x - o.x) || 1, nz: 0, depth: ex + r } : { nx: 0, nz: Math.sign(z - o.z) || 1, depth: ez + r }
}

/**
 * Rayon (x, z) + t·(dx, dz) contre une boîte grossie de r : entrée et sortie (t), ou null s'il la manque
 * ou si elle est derrière.
 */
export function rayBox(o: Obstacle, x: number, z: number, dx: number, dz: number, r: number): { tIn: number; tOut: number } | null {
  let t0 = -Infinity
  let t1 = Infinity
  for (const [p, d, c, h] of [
    [x, dx, o.x, o.hw + r],
    [z, dz, o.z, o.hd + r],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < c - h || p > c + h) return null
      continue
    }
    let a = (c - h - p) / d
    let b = (c + h - p) / d
    if (a > b) [a, b] = [b, a]
    t0 = Math.max(t0, a)
    t1 = Math.min(t1, b)
  }
  if (t0 > t1 || t1 < 0) return null
  return { tIn: t0, tOut: t1 }
}

/** Point libre (dans l'arène, hors de tout obstacle) pour un cercle de rayon r. */
export function freeAt(list: Obstacle[], x: number, z: number, r: number) {
  if (Math.abs(x) > HALF - r || Math.abs(z) > HALF - r) return false
  return list.every((o) => !pushOut(o, x, z, r))
}
