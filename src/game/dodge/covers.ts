/**
 * Géométrie des abris de Dodgeball Royale (rectangles alignés sur les axes, layout de la manche,
 * cf. `DODGE_LAYOUTS`) : collisions des joueurs et des balles, ligne de tir, places à couvert pour les bots.
 * Chaque fonction reçoit la liste des abris actifs (un abri rétracté n'arrête plus rien).
 */
import type { Cover } from './config'

/**
 * Sort le point (x, z) d'un abri élargi de `r` par le côté le plus proche.
 * Renvoie la normale de sortie (nx, nz), ou null si le point n'était dans aucun abri.
 */
export function pushOut(covers: Cover[], pos: { x: number; z: number }, r: number): { nx: number; nz: number } | null {
  for (const c of covers) {
    const dx = pos.x - c.x
    const dz = pos.z - c.z
    const px = c.hw + r - Math.abs(dx)
    const pz = c.hd + r - Math.abs(dz)
    if (px <= 0 || pz <= 0) continue
    if (px < pz) {
      const s = Math.sign(dx) || 1
      pos.x = c.x + s * (c.hw + r)
      return { nx: s, nz: 0 }
    }
    const s = Math.sign(dz) || 1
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
 * Direction pour aller de (px, pz) vers (tx, tz) en contournant les abris : droit si le chemin est libre,
 * sinon vers le coin (élargi) de l'abri gênant qui raccourcit le détour.
 */
export function steer(covers: Cover[], px: number, pz: number, tx: number, tz: number, r: number): { x: number; z: number } {
  // Marge à peine réduite : un joueur collé à l'abri est sur le bord du rectangle élargi, il doit encore le voir
  const block = segCover(covers, px, pz, tx, tz, r * 0.97)
  let gx = tx
  let gz = tz
  if (block) {
    const c = block.c
    const m = r + 0.35
    let bestD = Infinity
    for (const [cx, cz] of [
      [c.x - c.hw - m, c.z - c.hd - m],
      [c.x + c.hw + m, c.z - c.hd - m],
      [c.x - c.hw - m, c.z + c.hd + m],
      [c.x + c.hw + m, c.z + c.hd + m],
    ]) {
      if (segCover(covers, px, pz, cx, cz, r * 0.9)) continue
      const d = Math.hypot(cx - px, cz - pz) + Math.hypot(tx - cx, tz - cz)
      if (d < bestD) {
        bestD = d
        gx = cx
        gz = cz
      }
    }
  }
  const len = Math.hypot(gx - px, gz - pz)
  return len < 1e-6 ? { x: 0, z: 0 } : { x: (gx - px) / len, z: (gz - pz) / len }
}
