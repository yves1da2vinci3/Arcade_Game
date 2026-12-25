/**
 * Caméra des zones en 2.5D, par section et selon l'endroit : biais (degrés, pour voir devant soi), plongée (degrés),
 * recul (× la distance). Basse et de biais en course, plongeante au-dessus du vide, proche pour les gestes à deux.
 */
type Plan = readonly [number, number, number, number]
const PLANS: Record<number, readonly Plan[]> = {
  0: [[28, 20, 14, 0.98], [31, 24, 10, 0.92], [35, 27, 6, 0.86]],
  2: [[92, 24, 7, 0.92], [97, 20, 20, 0.98], [106, 16, 21, 0.98], [111, 26, 7, 0.95], [116, 22, 5, 0.8], [118.5, 14, 14, 0.95], [122, 28, 6, 0.9], [128, 26, 8, 0.95], [133, 14, 20, 1.2], [138, 16, 10, 1], [143, 20, 3, 0.86]],
  3: [[196, 24, 8, 0.92], [207, 20, 20, 1], [215, 26, 9, 0.92], [223, 14, 18, 1.05], [231, 22, 16, 1], [239, 28, 5, 0.86]],
  5: [[396, 24, 6, 0.9], [402, 14, 9, 1.05], [409, 8, 12, 1.1], [416, 22, 8, 0.95], [422, 12, 9, 1.05], [429, 6, 13, 1.1], [437, 26, 6, 0.88]],
  6: [[496, 24, 6, 0.9], [504, 16, 5, 0.95], [510, 22, 14, 0.95], [518, 16, 10, 0.98]],
  8: [[694, 22, 7, 0.9], [702, 12, 11, 1.05], [709, 8, 14, 1.1], [716, 24, 6, 0.88], [724, 18, 11, 0.95], [730, 12, 18, 1.15], [738, 24, 6, 0.9]],
}
/** Biais et plongée en radians, recul. */
export function plan(section: number, x: number): [number, number, number] {
  const l = PLANS[section]
  if (!l) return [0.4, 0.15, 0.95]
  let i = 0
  while (i < l.length - 2 && x > l[i + 1][0]) i++
  const [a, b] = [l[i], l[i + 1]]
  const u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  const k = u * u * (3 - 2 * u)
  const m = (j: 1 | 2 | 3) => a[j] + (b[j] - a[j]) * k
  return [(m(1) * Math.PI) / 180, (m(2) * Math.PI) / 180, m(3)]
}
