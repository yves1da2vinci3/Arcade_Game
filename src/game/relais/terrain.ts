/** Pièces du terrain du Relais des Lanternes : types et raccourcis pour écrire une section. Abscisses en mètres. */
/**
 * `radeau` dérive sur l'eau, `baquet` coule sous le poids, `cran` tourne avec sa roue, `lame` est un pont de corde qui plie.
 */
export type SolidKind = 'sol' | 'pilier' | 'pont' | 'planche' | 'porte' | 'panneau' | 'radeau' | 'baquet' | 'cran' | 'lame'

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
  /** Toit en pente : hauteur gagnée de x0 à x1. */
  pente?: number
  /** Neige : on freine moins, et la pente entraîne. */
  glisse?: boolean
  /** Radeau : amplitude (m), période (s), décalage (part de période). `haut` : ne dérive qu'une fois l'eau montée. */
  derive?: [number, number, number]
  haut?: boolean
  /** Cran : rang de la roue dans la section, angle de départ (0 = à gauche, dans le sens des aiguilles). */
  cran?: [number, number]
}

/** Roue de pierre à crans. */
export interface Roue {
  at: [number, number]
  r: number
  /** Tours par seconde × 2π ; négatif : elle passe par le bas. */
  v: number
  /** Immobile tant que la manivelle (ou le levier) ne l'entraîne pas. */
  menee?: boolean
}
/** Chute d'eau qui coule par vagues : zone, période, durée. */
export interface Cascade {
  x0: number
  x1: number
  every: number
  on: number
}

export interface Post {
  x: number
  /** Poulie du portique au-dessus du vide. */
  pulley?: [number, number]
  /** Treuil : la corde descend et remonte plus vite, vers +x. */
  treuil?: boolean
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
  /** Surface de l'eau ; `vanne` : montée quand la manivelle est à fond. */
  eau?: number
  vanne?: number
  roues?: Roue[]
  cascades?: Cascade[]
  /** Glaçons au plafond : abscisses. */
  glacons?: number[]
  /** Vue selon l'endroit : [abscisse, vue à partir de là]. */
  vues: [number, Vue][]
  trap: { gust: [number, number]; block: string; panel: string }
}

export const sol = (id: string, x0: number, x1: number, top = 0): SolidDef => ({ id, kind: 'sol', x0, x1, top, bottom: top - 12 })
export const planche = (id: string, x0: number, top: number): SolidDef => ({ id, kind: 'planche', x0, x1: x0 + 1.8, top, bottom: top - 0.16, thin: true, fond: true })
export const volet = (id: string, x: number, bottom = 0, fond = false): SolidDef => ({ id, kind: 'panneau', x0: x - 0.1, x1: x + 0.1, top: bottom + 3.2, bottom, fond })
export const porte = (id: string, x: number, by?: number[]): SolidDef => ({ id, kind: 'porte', x0: x - 0.12, x1: x + 0.12, top: 3.6, bottom: 0, by })
export const pilier = (id: string, x0: number, x1: number, top: number, fond = false): SolidDef => ({ id, kind: 'pilier', x0, x1, top, bottom: top - 12, fond })
/** Marche posée sur un sol. */
export const marche = (id: string, x0: number, base = 0): SolidDef => ({ id, kind: 'pilier', x0, x1: x0 + 2, top: base + 1, bottom: base })
export const pont = (id: string, x0: number, x1: number, slide: number): SolidDef => ({ id, kind: 'pont', x0, x1, top: -0.14, bottom: -0.42, thin: true, slide })

/** Pan de toit enneigé, de la hauteur `top` en x0 à `to` en x1. */
export const toit = (id: string, x0: number, x1: number, top: number, to = top): SolidDef => ({ id, kind: 'sol', x0, x1, top, bottom: Math.min(top, to) - 12, pente: to - top || undefined, glisse: true })
export const radeau = (id: string, x: number, eau: number, derive: [number, number, number] = [0, 6, 0], w = 2.6): SolidDef => ({ id, kind: 'radeau', x0: x - w / 2, x1: x + w / 2, top: eau + 0.55, bottom: eau + 0.2, thin: true, derive })
export const baquet = (id: string, x0: number): SolidDef => ({ id, kind: 'baquet', x0, x1: x0 + 2, top: -0.1, bottom: -0.8, thin: true })
export const lame = (id: string, x0: number, x1: number, top = 0): SolidDef => ({ id, kind: 'lame', x0, x1, top, bottom: top - 0.2, thin: true })
export const crans = (id: string, roue: number, r: Roue, n = 6, w = 1.7): SolidDef[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const [x, y] = [r.at[0] - r.r * Math.cos(a), r.at[1] + r.r * Math.sin(a)]
    return { id: `${id}${i}`, kind: 'cran', x0: x - w / 2, x1: x + w / 2, top: y, bottom: y - 0.4, thin: true, cran: [roue, a] }
  })

/** Creux d'un pont de corde, sans personne dessus. */
export const CREUX = 0.45
/** Dessus d'une plateforme à l'abscisse x. `poids` : abscisses qui font plier un pont de corde. */
export function dessus(q: SolidDef & { poids?: number[] }, x: number) {
  if (!q.pente && q.kind !== 'lame') return q.top
  const u = Math.min(1, Math.max(0, (x - q.x0) / (q.x1 - q.x0)))
  if (q.pente) return q.top + q.pente * u
  let y = q.top - CREUX * 4 * u * (1 - u)
  for (const p of q.poids ?? []) y -= 0.3 * Math.exp(-(((x - p) / 2) ** 2)) * Math.min(1, 6 * u * (1 - u))
  return y
}
