/** Tracés communs aux sols peints du dodgeball : lignes de basket sur le terrain de 24 × 12,4 m. */
import { DODGE } from '../../../game/dodge/config'
import type { FloorPen } from '../../commun/scenery'

export const W = DODGE.halfW
export const D = DODGE.halfD

/** Arc de cercle en coordonnées du monde (angles du canvas : 0 vers +x, sens +z). */
export function arc({ g, m, px }: FloorPen, x: number, z: number, r: number, a0: number, a1: number, w: number, color: string, dash?: number[]) {
  g.save()
  g.strokeStyle = color
  g.lineWidth = w * m
  g.lineCap = 'butt'
  if (dash) g.setLineDash(dash.map((v) => v * m))
  g.beginPath()
  g.arc(px(x), px(z), r * m, a0, a1)
  g.stroke()
  g.restore()
}

/** Raquette, lancers francs et ligne à 3 points du camp `s` (−1 : rouge, à gauche ; +1 : bleu). */
export function basketHalf(p: FloorPen, s: -1 | 1, o: { key: string; line: string; w?: number; arcs?: string }) {
  const { g, line, rect } = p
  const w = o.w ?? 0.09
  const X = (v: number) => s * (W - v)
  const key = 5.2
  const kd = 2.1
  g.fillStyle = o.key
  rect(Math.min(X(0), X(key)), -kd, Math.max(X(0), X(key)), kd)
  line([[X(0), -kd], [X(key), -kd], [X(key), kd], [X(0), kd]], w, o.line)
  // Repères le long de la raquette
  for (const z of [-kd, kd]) for (const v of [2.1, 2.6, 3.5, 4.3]) line([[X(v), z], [X(v), z + Math.sign(z) * 0.28]], w, o.line)
  // Cercle des lancers francs : plein vers le centre, pointillé dans la raquette
  const a = s < 0 ? -Math.PI / 2 : Math.PI / 2
  arc(p, X(key), 0, 1.65, a, a + Math.PI, w, o.line)
  arc(p, X(key), 0, 1.65, a + Math.PI, a + Math.PI * 2, w, o.line, [0.42, 0.34])
  // Ligne à 3 points : deux droites puis un arc
  const R = 5.35
  const cx = 1.5
  const reach = Math.sqrt(R * R - 25) // l'arc rejoint les droites à z = ±5
  line([[X(0), -5], [X(cx + reach), -5]], w, o.line)
  line([[X(0), 5], [X(cx + reach), 5]], w, o.line)
  const b = Math.atan2(5, reach)
  if (s < 0) arc(p, X(cx), 0, R, -b, b, w, o.line)
  else arc(p, X(cx), 0, R, Math.PI - b, Math.PI + b, w, o.line)
  // Zone sous le panier
  if (s < 0) arc(p, X(1.5), 0, 1.15, -Math.PI / 2, Math.PI / 2, w, o.line)
  else arc(p, X(1.5), 0, 1.15, Math.PI / 2, Math.PI * 1.5, w, o.line)
}

/** Bordure peinte autour du terrain : rouge à gauche, bleue à droite. */
export function campBand({ g, rect }: FloorPen, x0: number, z0: number, x1: number, z1: number, red: string, blue: string) {
  // Cadre entre le rectangle intérieur (±x0, ±z0) et l'extérieur (±x1, ±z1)
  for (const s of [-1, 1]) {
    g.fillStyle = s < 0 ? red : blue
    const a = Math.min(0, s * x1)
    const b = Math.max(0, s * x1)
    rect(a, -z1, b, -z0)
    rect(a, z0, b, z1)
    rect(Math.min(s * x0, s * x1), -z1, Math.max(s * x0, s * x1), z1)
  }
}
