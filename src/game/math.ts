/** Petits calculs partagés par les simulations et l'affichage. */

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
/** 0 → 1 sans à-coup, borné aux deux bouts. */
export const smooth = (u: number) => {
  const k = clamp(u)
  return k * k * (3 - 2 * k)
}
export const rand = (a: number, b: number) => a + Math.random() * (b - a)
/** Angle ramené au plus court, dans [-π, π]. */
export const shortAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
