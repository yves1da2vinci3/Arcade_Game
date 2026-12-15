/**
 * Arène de Chat & Souris (« Quad » de 14 × 14 m), partagée par la simulation et le rendu 3D.
 * Repère : x vers la droite de l'écran, z vers la caméra (le haut de l'écran est -z), sol à y = 0.
 *
 * Obstacles (boîtes de collision exactes, cahier § 2) :
 *   - `vault` : blocs moyens de 1,1 m, franchis d'un saut à moins de 1,2 m devant ;
 *   - `lowBar` : barres basses à 0,85 m, passées en glissade ; leurs poteaux bloquent toujours ;
 *   - `wallRun` : murs de 2,4 × 3,5 m, longés en course murale ;
 *   - `post` : poteaux du portique central, dont la barre (2,3 m) passe au-dessus du couloir.
 * La disposition est symétrique par rapport au centre : les deux coins de départ se valent.
 */

export const HALF = 7
/** Coins de départ (cahier § 1). */
export const SPAWNS: [number, number][] = [
  [-5, -5],
  [5, 5],
]

export type ObstacleKind = 'vault' | 'lowBar' | 'wallRun' | 'post'

export interface Obstacle {
  kind: ObstacleKind
  x: number
  z: number
  /** Demi-largeur (x) et demi-profondeur (z). */
  hw: number
  hd: number
  /** Hauteur de l'objet affiché (barre basse : hauteur de la barre). */
  h: number
}

export const VAULT_H = 1.1
export const LOW_BAR_H = 0.85
export const WALL_H = 2.4
export const SWING_H = 2.3

/** Portique central : barre le long de x, de -SWING_HALF à +SWING_HALF, à z = 0. */
export const SWING_HALF = 1.6
const POST = 0.09

const lowBar = (x: number, z: number, half: number): Obstacle[] => [
  { kind: 'lowBar', x, z, hw: half, hd: 0.06, h: LOW_BAR_H },
  { kind: 'post', x: x - half - POST, z, hw: POST, hd: POST, h: LOW_BAR_H },
  { kind: 'post', x: x + half + POST, z, hw: POST, hd: POST, h: LOW_BAR_H },
]

export const OBSTACLES: Obstacle[] = [
  // Blocs moyens
  { kind: 'vault', x: -3.2, z: 2.4, hw: 0.6, hd: 0.45, h: VAULT_H },
  { kind: 'vault', x: 3.2, z: -2.4, hw: 0.6, hd: 0.45, h: VAULT_H },
  { kind: 'vault', x: -2.2, z: -3.4, hw: 0.45, hd: 0.6, h: VAULT_H },
  { kind: 'vault', x: 2.2, z: 3.4, hw: 0.45, hd: 0.6, h: VAULT_H },
  // Barres basses, vers les bords haut et bas
  ...lowBar(1.6, -5.1, 1.2),
  ...lowBar(-1.6, 5.1, 1.2),
  // Murs de course, à gauche et à droite (le long de z)
  { kind: 'wallRun', x: -5.6, z: 0, hw: 0.15, hd: 1.75, h: WALL_H },
  { kind: 'wallRun', x: 5.6, z: 0, hw: 0.15, hd: 1.75, h: WALL_H },
  // Poteaux du portique
  { kind: 'post', x: -SWING_HALF - 0.12, z: 0, hw: 0.12, hd: 0.12, h: SWING_H },
  { kind: 'post', x: SWING_HALF + 0.12, z: 0, hw: 0.12, hd: 0.12, h: SWING_H },
]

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
export function freeAt(x: number, z: number, r: number) {
  if (Math.abs(x) > HALF - r || Math.abs(z) > HALF - r) return false
  return OBSTACLES.every((o) => !pushOut(o, x, z, r))
}
