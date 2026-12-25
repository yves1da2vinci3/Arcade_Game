/**
 * Géométrie des arènes de Chat & Souris (terrain de 16 × 16 m), partagée par la simulation et le rendu 3D.
 * Repère : x et z au sol, y vers le haut. La caméra regarde en diagonale depuis (+x, +z) : le coin (8, 8) est
 * au premier plan, (−8, −8) au fond, (−8, 8) à gauche et (8, −8) à droite. Les dispositions sont dans arenas.ts.
 *
 * Surfaces praticables :
 *   - `deck` : plateforme (dessus plat à `top`, dessous à `bottom` ; on passe dessous si la place suffit) ;
 *   - `ramp` : rampe, escalier ou quarter-pipe, dont la hauteur monte le long d'un axe.
 * Obstacles (boîtes de collision exactes, posées à la hauteur `y`) :
 *   - `vault` : blocs, franchis d'un saut par-dessus au contact (ou au bouton d'action) ;
 *   - `lowBar` : barres basses à 0,85 m, passées en glissade ;
 *   - `wallRun` : murs longés en course murale ;
 *   - `post` : poteaux, contournés.
 * Points d'accroche (`Swing`) : corde du portique et barres de fer.
 *
 * Symétrie : toutes les dispositions se répètent par échange x ↔ z (le côté gauche de l'écran vaut le droit).
 */

export const HALF = 8
/** Départs : à gauche et à droite de l'écran, face à face. */
export const SPAWNS: [number, number][] = [
  [-2.5, 6.5],
  [6.5, -2.5],
]

/** Marche ou pente qu'on monte en courant, sans geste. */
export const STEP = 0.45
/** Hauteur d'un coureur : place nécessaire pour passer sous une plateforme. */
export const BODY_H = 1.8

export type SurfaceSkin =
  | 'mat'
  | 'concrete'
  | 'tower'
  | 'scaffold'
  | 'gangway'
  | 'plywood'
  | 'stairs'
  | 'redDeck'
  | 'dojoTower'
  | 'planks'
  | 'stoneStairs'
  | 'container'
  | 'grating'
  | 'steelDeck'
  | 'diamond'
  | 'pallets'
  | 'woodModule'
  | 'hazardModule'
  | 'woodStairs'

export interface Surface {
  kind: 'deck' | 'ramp'
  x: number
  z: number
  hw: number
  hd: number
  /** Hauteur du dessus (rampe : du bout haut). */
  top: number
  /** Hauteur du dessous : 0 pour un volume plein. */
  bottom: number
  /** Rampe : axe de montée, sens (+1 : monte vers les coordonnées positives), hauteur du pied, courbure (1 = droite). */
  axis?: 'x' | 'z'
  dir?: 1 | -1
  low?: number
  curve?: number
  skin: SurfaceSkin
  /** Variante de couleur (conteneurs). */
  tint?: string
}

export type ObstacleKind = 'vault' | 'lowBar' | 'wallRun' | 'post'

/** Habillage d'un obstacle (purement visuel, choisi par arène). */
export type ObstacleSkin =
  | 'box'
  | 'crate'
  | 'plinth'
  | 'woodPlinth'
  | 'wedge'
  | 'tires'
  | 'pallets'
  | 'steel'
  | 'bench'
  | 'rail'
  | 'barrier'
  | 'plywood'
  | 'panel'
  | 'bamboo'
  | 'rig'

export interface Obstacle {
  kind: ObstacleKind
  x: number
  /** Hauteur de la base (0 : au sol ; sinon posé sur une plateforme). */
  y: number
  z: number
  hw: number
  hd: number
  /** Hauteur de l'objet au-dessus de sa base (barre basse : hauteur de la barre). */
  h: number
  skin: ObstacleSkin
}

/** Point d'accroche : corde ou barre de fer. `y` : sol sous le point. */
export interface Swing {
  x: number
  z: number
  y: number
  kind: 'rope' | 'bar'
}

export const VAULT_H = 1.1
export const LOW_BAR_H = 0.85
export const WALL_H = 2.2
/** Prise de la corde et des barres de fer au-dessus du sol. */
export const SWING_H = 2.3
const BAR_POST = 0.09

// ───────────── Constructeurs (bornes x0..x1, z0..z1) ─────────────

const box = (x0: number, x1: number, z0: number, z1: number) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2 })

/** Plateforme ; `bottom` > 0 pour une passerelle. */
export const deck = (x0: number, x1: number, z0: number, z1: number, top: number, skin: SurfaceSkin, o: { bottom?: number; tint?: string } = {}): Surface => ({
  kind: 'deck',
  ...box(x0, x1, z0, z1),
  top,
  bottom: o.bottom ?? 0,
  skin,
  tint: o.tint,
})

/** Rampe de `low` à `top`, qui monte vers +axe (`dir` 1) ou −axe (`dir` −1). */
export const ramp = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  axis: 'x' | 'z',
  dir: 1 | -1,
  low: number,
  top: number,
  skin: SurfaceSkin,
  curve = 1,
): Surface => ({ kind: 'ramp', ...box(x0, x1, z0, z1), top, bottom: 0, axis, dir, low, curve, skin })

/** Bloc à franchir. */
export const block = (x: number, z: number, hw: number, hd: number, skin: ObstacleSkin, h = VAULT_H, y = 0): Obstacle => ({ kind: 'vault', x, y, z, hw, hd, h, skin })

/** Barre basse (le long de x ou de z) et ses deux poteaux. */
export function lowBar(x: number, z: number, half: number, axis: 'x' | 'z', skin: ObstacleSkin, y = 0): Obstacle[] {
  const along = axis === 'x'
  return [
    { kind: 'lowBar', x, y, z, hw: along ? half : 0.06, hd: along ? 0.06 : half, h: LOW_BAR_H, skin },
    ...[-1, 1].map(
      (s): Obstacle => ({
        kind: 'post',
        x: along ? x + s * (half + BAR_POST) : x,
        y,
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
export const wall = (x: number, z: number, half: number, axis: 'x' | 'z', skin: ObstacleSkin, y = 0, thick = 0.12): Obstacle => ({
  kind: 'wallRun',
  x,
  y,
  z,
  hw: axis === 'x' ? half : thick,
  hd: axis === 'x' ? thick : half,
  h: WALL_H,
  skin,
})

/** Poteau du portique. */
export const post = (x: number, z: number, h: number, r = 0.14): Obstacle => ({ kind: 'post', x, y: 0, z, hw: r, hd: r, h, skin: 'rig' })

// ───────────── Symétrie x ↔ z ─────────────

const swapObstacle = (o: Obstacle): Obstacle => ({ ...o, x: o.z, z: o.x, hw: o.hd, hd: o.hw })
const swapSurface = (s: Surface): Surface => ({ ...s, x: s.z, z: s.x, hw: s.hd, hd: s.hw, axis: s.axis ? (s.axis === 'x' ? 'z' : 'x') : undefined })

/** Ajoute l'image de chaque élément par échange x ↔ z (côté droit de l'écran). */
export const mirrorObstacles = (list: Obstacle[]) => [...list, ...list.map(swapObstacle)]
export const mirrorSurfaces = (list: Surface[], tint?: (t: string | undefined) => string | undefined) => [
  ...list,
  ...list.map((s) => ({ ...swapSurface(s), tint: tint ? tint(s.tint) : s.tint })),
]

/** Mur de course : longé selon x (sinon selon z). */
export const alongX = (o: { hw: number; hd: number }) => o.hw > o.hd

// ───────────── Hauteurs ─────────────

/** Hauteur du dessus d'une surface au point (x, z), ramené dans son emprise. */
export function topAt(s: Surface, x: number, z: number): number {
  if (s.kind === 'deck') return s.top
  const [p, c, h] = s.axis === 'x' ? [x, s.x, s.hw] : [z, s.z, s.hd]
  let u = Math.max(0, Math.min(1, (p - (c - h)) / (2 * h)))
  if (s.dir === -1) u = 1 - u
  const low = s.low ?? 0
  return low + (s.top - low) * Math.pow(u, s.curve ?? 1)
}

const inside = (b: { x: number; z: number; hw: number; hd: number }, x: number, z: number, m = 0) => Math.abs(x - b.x) <= b.hw + m && Math.abs(z - b.z) <= b.hd + m

export interface Level {
  surfaces: Surface[]
  obstacles: Obstacle[]
  swings: Swing[]
}

/** Sol sous un coureur dont les pieds sont à `y` : la plus haute surface qu'il peut poser (marche comprise). */
export function groundAt(l: Level, x: number, z: number, y: number): number {
  let g = 0
  for (const s of l.surfaces) if (inside(s, x, z)) {
    const t = topAt(s, x, z)
    if (t <= y + STEP && t > g) g = t
  }
  // Dessus des blocs : on peut y retomber
  for (const o of l.obstacles) if (o.kind === 'vault' && inside(o, x, z)) {
    const t = o.y + o.h
    if (t <= y + 0.1 && t > g) g = t
  }
  return g
}

// ───────────── Collisions ─────────────

/**
 * Repousse un cercle (x, z, rayon r) hors d'une boîte. Renvoie la normale de sortie et la profondeur, ou null
 * s'il ne la touche pas.
 */
export function pushOut(o: { x: number; z: number; hw: number; hd: number }, x: number, z: number, r: number): { nx: number; nz: number; depth: number } | null {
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

/** Une surface arrête-t-elle un coureur (pieds à `y`) au point le plus proche de lui ? */
export function surfaceBlocks(s: Surface, x: number, z: number, y: number) {
  const cx = Math.max(s.x - s.hw, Math.min(s.x + s.hw, x))
  const cz = Math.max(s.z - s.hd, Math.min(s.z + s.hd, z))
  return topAt(s, cx, cz) > y + STEP && s.bottom < y + BODY_H
}

/** Un obstacle est-il à la hauteur d'un coureur (pieds à `y`) ? */
export const obstacleBlocks = (o: Obstacle, y: number) => y < o.y + o.h - 0.1 && y + BODY_H > o.y

/**
 * Rayon (x, z) + t·(dx, dz) contre une boîte grossie de r : entrée et sortie (t), ou null s'il la manque
 * ou si elle est derrière.
 */
export function rayBox(o: { x: number; z: number; hw: number; hd: number }, x: number, z: number, dx: number, dz: number, r: number): { tIn: number; tOut: number } | null {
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

/** Place libre pour un coureur debout à la hauteur `y` (dans l'arène, hors des obstacles et des flancs). */
export function freeAt(l: Level, x: number, z: number, r: number, y = 0) {
  if (Math.abs(x) > HALF - r || Math.abs(z) > HALF - r) return false
  return (
    l.obstacles.every((o) => !obstacleBlocks(o, y) || !pushOut(o, x, z, r)) &&
    l.surfaces.every((s) => !surfaceBlocks(s, x, z, y) || !pushOut(s, x, z, r))
  )
}
