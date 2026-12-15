/**
 * Géométrie des abris de Dodgeball Royale (rectangles alignés sur les axes, layout de la manche,
 * cf. `DODGE_LAYOUTS`) : collisions des joueurs et des balles, ligne de tir, places à couvert pour les bots.
 * Chaque fonction reçoit la liste des abris actifs (un abri rétracté n'arrête plus rien).
 */
import { DODGE, type Cover } from './config'

/**
 * Sort le point (x, z) d'un abri élargi de `r` par le côté le plus proche qui reste sur le terrain (un abri collé
 * au bord ne renvoie personne entre lui et le mur, ni dans l'abri collé à lui). Renvoie la normale de sortie (nx, nz), ou null si le point
 * n'était dans aucun abri.
 */
export function pushOut(covers: Cover[], pos: { x: number; z: number }, r: number): { nx: number; nz: number } | null {
  for (const c of covers) {
    const dx = pos.x - c.x
    const dz = pos.z - c.z
    const px = c.hw + r - Math.abs(dx)
    const pz = c.hd + r - Math.abs(dz)
    if (px <= 0 || pz <= 0) continue
    const sx = Math.sign(dx) || 1
    const sz = Math.sign(dz) || 1
    // Sorties possibles : (axe, sens, distance à parcourir), la plus courte d'abord
    const exits: [0 | 1, number, number][] = [
      [0, sx, px],
      [1, sz, pz],
      [0, -sx, 2 * (c.hw + r) - px],
      [1, -sz, 2 * (c.hd + r) - pz],
    ]
    exits.sort((a, b) => a[2] - b[2])
    // Sortie valable : sur le terrain, et pas dans un abri voisin (muret d'angle : deux rectangles collés)
    const free = ([axis, s]: [0 | 1, number, number]) => {
      const x = axis === 0 ? c.x + s * (c.hw + r) : pos.x
      const z = axis === 1 ? c.z + s * (c.hd + r) : pos.z
      if (Math.abs(x) > DODGE.halfW - r + 1e-6 || Math.abs(z) > DODGE.halfD - r + 1e-6) return false
      return !covers.some((o) => o !== c && Math.abs(x - o.x) < o.hw + r - 1e-6 && Math.abs(z - o.z) < o.hd + r - 1e-6)
    }
    const [axis, s] = exits.find(free) ?? exits[0]
    if (axis === 0) {
      pos.x = c.x + s * (c.hw + r)
      return { nx: s, nz: 0 }
    }
    pos.z = c.z + s * (c.hd + r)
    return { nx: 0, nz: s }
  }
  return null
}

/**
 * Premier abri (élargi de `r`) coupé par le segment A → B : fraction `t` du segment à l'entrée,
 * normale de la face touchée, abri. Null si le segment est dégagé.
 */
export function segCover(covers: Cover[], ax: number, az: number, bx: number, bz: number, r: number): { t: number; nx: number; nz: number; c: Cover } | null {
  let best: { t: number; nx: number; nz: number; c: Cover } | null = null
  const dx = bx - ax
  const dz = bz - az
  for (const c of covers) {
    // Méthode des dalles : intervalle de t où le segment est dans la bande x, puis dans la bande z
    let t0 = 0
    let t1 = 1
    let nx = 0
    let nz = 0
    let hit = true
    for (const [p, d, lo, hi, axis] of [
      [ax, dx, c.x - c.hw - r, c.x + c.hw + r, 0],
      [az, dz, c.z - c.hd - r, c.z + c.hd + r, 1],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) hit = false
        continue
      }
      let ta = (lo - p) / d
      let tb = (hi - p) / d
      // Face d'entrée : celle du côté d'où vient le segment
      const n = d > 0 ? -1 : 1
      if (ta > tb) [ta, tb] = [tb, ta]
      if (ta > t0) {
        t0 = ta
        nx = axis === 0 ? n : 0
        nz = axis === 1 ? n : 0
      }
      t1 = Math.min(t1, tb)
      if (t0 > t1) hit = false
    }
    if (!hit || t0 > t1 || (nx === 0 && nz === 0)) continue
    if (!best || t0 < best.t) best = { t: t0, nx, nz, c }
  }
  return best
}

/** Ligne de tir dégagée entre deux points (marge : rayon de la balle). */
export const clearShot = (covers: Cover[], ax: number, az: number, bx: number, bz: number, r: number) => !segCover(covers, ax, az, bx, bz, r)

/**
 * Place à couvert derrière l'abri `c` face à une menace en (tx, tz) : de l'autre côté du panneau,
 * collée à lui, alignée sur la menace.
 */
export function hideSpot(c: Cover, tx: number, tz: number, r: number) {
  // Derrière l'abri, de l'autre côté de la menace : sur l'axe où l'abri est le plus long
  const dx = c.x - tx
  const dz = c.z - tz
  if (c.hd >= c.hw || Math.abs(dx) > Math.abs(dz) * 2) {
    const s = Math.sign(dx) || 1
    const z = Math.max(c.z - c.hd + r * 0.6, Math.min(c.z + c.hd - r * 0.6, c.z + dz * 0.15))
    return { x: c.x + s * (c.hw + r + 0.25), z }
  }
  const s = Math.sign(dz) || 1
  const x = Math.max(c.x - c.hw + r * 0.6, Math.min(c.x + c.hw - r * 0.6, c.x + dx * 0.15))
  return { x, z: c.z + s * (c.hd + r + 0.25) }
}

/**
 * Graphe des coins des abris d'un layout, calculé une fois par liste d'abris : points de passage (coins élargis
 * de `r` + 0,35 m, hors des autres abris et du terrain) et visibilité entre eux.
 */
interface CornerGraph {
  r: number
  pts: { x: number; z: number }[]
  /** Distance entre deux coins qui se voient, Infinity sinon. */
  link: Float64Array
}
const graphs = new WeakMap<Cover[], CornerGraph>()

function cornerGraph(covers: Cover[], r: number): CornerGraph {
  const old = graphs.get(covers)
  if (old && old.r === r) return old
  const m = r + 0.35
  const pts: { x: number; z: number }[] = []
  for (const c of covers)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = c.x + sx * (c.hw + m)
      const z = c.z + sz * (c.hd + m)
      if (Math.abs(x) > DODGE.halfW - r || Math.abs(z) > DODGE.halfD - r) continue
      if (covers.some((o) => Math.abs(x - o.x) < o.hw + r && Math.abs(z - o.z) < o.hd + r)) continue
      pts.push({ x, z })
    }
  const n = pts.length
  const link = new Float64Array(n * n).fill(Infinity)
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      if (!segCover(covers, pts[a].x, pts[a].z, pts[b].x, pts[b].z, r * 0.9)) link[a * n + b] = link[b * n + a] = Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z)
  const g = { r, pts, link }
  graphs.set(covers, g)
  return g
}

/**
 * Direction pour aller de (px, pz) vers (tx, tz) en contournant les abris : droit si le chemin est libre, sinon
 * vers le premier coin du plus court chemin passant par les coins des abris (plusieurs abris à la suite, couloirs).
 */
export function steer(covers: Cover[], px: number, pz: number, tx: number, tz: number, r: number): { x: number; z: number } {
  const dir = (gx: number, gz: number) => {
    const len = Math.hypot(gx - px, gz - pz)
    return len < 1e-6 ? { x: 0, z: 0 } : { x: (gx - px) / len, z: (gz - pz) / len }
  }
  // Cible collée à un abri (balle arrêtée contre lui) : on vise le point le plus proche où l'on tient
  const t = { x: tx, z: tz }
  pushOut(covers, t, r)
  tx = t.x
  tz = t.z
  // Marge à peine réduite : un joueur collé à l'abri est sur le bord du rectangle élargi, il doit encore le voir
  if (!segCover(covers, px, pz, tx, tz, r * 0.97)) return dir(tx, tz)
  const { pts, link } = cornerGraph(covers, r)
  const n = pts.length
  // Dijkstra : départ → coins visibles → … → coins qui voient l'arrivée
  const cost = new Float64Array(n).fill(Infinity)
  const prev = new Int32Array(n).fill(-1)
  const done = new Uint8Array(n)
  for (let a = 0; a < n; a++)
    if (!segCover(covers, px, pz, pts[a].x, pts[a].z, r * 0.9)) {
      cost[a] = Math.hypot(pts[a].x - px, pts[a].z - pz)
    }
  let best = Infinity
  let last = -1
  for (;;) {
    let a = -1
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (a < 0 || cost[i] < cost[a])) a = i
    if (a < 0 || cost[a] >= best) break
    done[a] = 1
    if (!segCover(covers, pts[a].x, pts[a].z, tx, tz, r * 0.9)) {
      const c = cost[a] + Math.hypot(tx - pts[a].x, tz - pts[a].z)
      if (c < best) {
        best = c
        last = a
      }
    }
    for (let b = 0; b < n; b++) {
      const l = link[a * n + b]
      if (done[b] || l === Infinity || cost[a] + l >= cost[b]) continue
      cost[b] = cost[a] + l
      prev[b] = a
    }
  }
  // Arrivée injoignable (dans un abri, hors du terrain) : droit vers elle, les collisions font le reste
  if (last < 0) return dir(tx, tz)
  // Viser le coin le plus avancé du chemin déjà visible (jamais celui où l'on se trouve)
  const path: number[] = []
  for (let a = last; a >= 0; a = prev[a]) path.unshift(a)
  for (let i = path.length - 1; i >= 0; i--) {
    const q = pts[path[i]]
    if (Math.hypot(q.x - px, q.z - pz) > 0.3 && (i === 0 || !segCover(covers, px, pz, q.x, q.z, r * 0.9))) return dir(q.x, q.z)
  }
  return path.length > 1 ? dir(pts[path[1]].x, pts[path[1]].z) : dir(tx, tz)
}
