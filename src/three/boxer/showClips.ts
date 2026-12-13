/**
 * Clips « spectacle » propres à chaque perso : danse de victoire (en boucle) et entrée sur le ring
 * (cinématique de début de match, ENTRANCE_TIME secondes).
 *
 * Même format que les coups spéciaux (`moves.ts`), sans miroir : membre « A » = droit, « B » = gauche.
 * Repères utiles pour les bras : sx ≈ -π/2 = bras tendu devant ; avec ex ≈ -1.7 l'avant-bras remonte
 * à la verticale ; `inw` négatif écarte le bras sur le côté (double biceps : sx -1.57, inw -1.3).
 */
import type { CharacterId } from '../../game/characters'
import { ARM_GUARD, BASE_POSE, evalClip, flattenClip, pose, type Key, type MovePose } from './moves'

const GUARD_POSE = pose({ armA: ARM_GUARD, armB: ARM_GUARD })

/** Ferme une boucle : la dernière clé reprend la première. */
const loop = (keys: Key[]): Key[] => [...keys, { at: 1, pose: keys[0].pose }]

// ───────────────────────── Danses de victoire ─────────────────────────

const BICEPS = { sx: -1.57, sy: 0, inw: -1.3, ex: -1.75 }
const HIP_HAND = { sx: 0.25, sy: 0, inw: -0.75, ex: -1.9 }
/** Kobra : bras dressé, avant-bras replié vers l'avant (tête du cobra) ; bras tendu bas devant (corps du serpent). */
const COBRA_HEAD = { sx: -2.85, sy: 0, inw: 0.12, ex: -1.15 }
const COBRA_BODY = { sx: -0.95, sy: 0, inw: 0.3, ex: -0.45 }

const DANCES: Record<CharacterId, { period: number; keys: Key[] }> = {
  // Titan : poses de culturiste (double biceps, « most muscular »), gants frappés, doigt vers le ciel.
  titan: {
    period: 2.6,
    keys: loop([
      { at: 0, pose: pose({ y: -0.04, tx: -0.14, hx: -0.18, legA: { hz: 0.16, knee: 0.22 }, legB: { hz: 0.16, knee: 0.22 }, armA: BICEPS, armB: BICEPS }) },
      { at: 0.2, pose: pose({ y: -0.08, tx: -0.18, hx: -0.22, legA: { hz: 0.16, knee: 0.3 }, legB: { hz: 0.16, knee: 0.3 }, armA: { ...BICEPS, ex: -1.95 }, armB: { ...BICEPS, ex: -1.95 } }) },
      { at: 0.38, pose: pose({ y: -0.12, tx: 0.38, hx: 0.12, legA: { hz: 0.18, knee: 0.42 }, legB: { hz: 0.18, knee: 0.42 }, armA: { sx: -0.55, inw: 0.6, ex: -1.35 }, armB: { sx: -0.55, inw: 0.6, ex: -1.35 } }) },
      { at: 0.55, pose: pose({ y: -0.02, yaw: 0.25, tx: 0.05, armA: { sx: -1.35, inw: 0.6, ex: -1.3 }, armB: { sx: -1.2, inw: 0.6, ex: -1.5 } }) },
      { at: 0.66, pose: pose({ y: -0.05, yaw: -0.25, tx: 0.08, armA: { sx: -1.15, inw: 0.7, ex: -1.5 }, armB: { sx: -1.4, inw: 0.6, ex: -1.25 } }) },
      { at: 0.82, pose: pose({ y: 0.06, tx: -0.08, hx: -0.3, roll: -0.06, armA: { sx: -2.95, inw: -0.25, ex: -0.3 }, armB: HIP_HAND }) },
    ]),
  },
  // Nova : déhanché façon samba, bras qui ondulent en alternance.
  nova: {
    period: 1.6,
    keys: loop([
      { at: 0, pose: pose({ y: 0, roll: 0.14, yaw: 0.28, hy: 0.3, legA: { hx: -0.28, knee: 0.55 }, legB: { knee: 0.1 }, armA: { sx: -2.6, inw: -0.5, ex: -0.9 }, armB: HIP_HAND }) },
      { at: 0.25, pose: pose({ y: 0.07, armA: { sx: -1.9, inw: -0.75, ex: -0.8 }, armB: { sx: -1.9, inw: -0.75, ex: -0.8 }, legA: { knee: 0.2 }, legB: { knee: 0.2 } }) },
      { at: 0.5, pose: pose({ y: 0, roll: -0.14, yaw: -0.28, hy: -0.3, legB: { hx: -0.28, knee: 0.55 }, legA: { knee: 0.1 }, armB: { sx: -2.6, inw: -0.5, ex: -0.9 }, armA: HIP_HAND }) },
      { at: 0.75, pose: pose({ y: -0.05, armA: { sx: -1.6, inw: -0.9, ex: -1.1 }, armB: { sx: -1.6, inw: -0.9, ex: -1.1 }, legA: { knee: 0.38 }, legB: { knee: 0.38 } }) },
    ]),
  },
  // Flash : « Ali shuffle » (pieds qui alternent très vite) et moulinets de speed bag devant le menton.
  flash: {
    period: 0.9,
    keys: loop([
      { at: 0, pose: pose({ y: 0.02, yaw: 0.15, hy: 0.15, legA: { hx: -0.35, knee: 0.25 }, legB: { hx: 0.25, knee: 0.25 }, armA: { sx: -1.5, inw: 0.18, ex: -1.75 }, armB: { sx: -1.2, inw: 0.22, ex: -2.25 } }) },
      { at: 0.25, pose: pose({ y: 0.09, legA: { hx: 0, knee: 0.15 }, legB: { hx: 0, knee: 0.15 }, armA: { sx: -1.35, inw: 0.2, ex: -2.0 }, armB: { sx: -1.35, inw: 0.2, ex: -2.0 } }) },
      { at: 0.5, pose: pose({ y: 0.02, yaw: -0.15, hy: -0.15, legA: { hx: 0.25, knee: 0.25 }, legB: { hx: -0.35, knee: 0.25 }, armA: { sx: -1.2, inw: 0.22, ex: -2.25 }, armB: { sx: -1.5, inw: 0.18, ex: -1.75 } }) },
      { at: 0.75, pose: pose({ y: 0.09, legA: { hx: 0, knee: 0.15 }, legB: { hx: 0, knee: 0.15 }, armA: { sx: -1.35, inw: 0.2, ex: -2.0 }, armB: { sx: -1.35, inw: 0.2, ex: -2.0 } }) },
    ]),
  },
  // Kobra : un bras dressé en « tête de cobra » au-dessus d'elle, l'autre qui ondule devant ; alternance et balancement.
  kobra: {
    period: 2.2,
    keys: loop([
      { at: 0, pose: pose({ y: -0.04, roll: 0.16, ty: 0.2, hy: -0.25, legA: { knee: 0.3 }, legB: { knee: 0.3 }, armA: COBRA_HEAD, armB: COBRA_BODY }) },
      { at: 0.25, pose: pose({ y: -0.11, tx: 0.16, legA: { knee: 0.45 }, legB: { knee: 0.45 }, armA: { sx: -2.3, inw: 0.05, ex: -0.45 }, armB: { sx: -1.5, inw: 0.2, ex: -1.0 } }) },
      { at: 0.5, pose: pose({ y: -0.04, roll: -0.16, ty: -0.2, hy: 0.25, legA: { knee: 0.3 }, legB: { knee: 0.3 }, armA: COBRA_BODY, armB: COBRA_HEAD }) },
      { at: 0.75, pose: pose({ y: -0.11, tx: 0.16, legA: { knee: 0.45 }, legB: { knee: 0.45 }, armA: { sx: -1.5, inw: 0.2, ex: -1.0 }, armB: { sx: -2.3, inw: 0.05, ex: -0.45 } }) },
    ]),
  },
}

// ───────────────────────── Entrées ─────────────────────────

const JAB_A = { sx: -1.62, sy: 0, inw: 0.14, ex: -0.06 }

const ENTRANCES: Record<CharacterId, Key[]> = {
  // Titan : frappe ses gants deux fois, puis rugit bras écartés, tête en arrière.
  titan: [
    { at: 0, pose: BASE_POSE },
    { at: 0.12, pose: pose({ armA: { sx: -1.3, inw: -0.55, ex: -1.4 }, armB: { sx: -1.3, inw: -0.55, ex: -1.4 } }) },
    { at: 0.2, pose: pose({ y: -0.04, armA: { sx: -1.35, inw: 0.62, ex: -1.3 }, armB: { sx: -1.35, inw: 0.62, ex: -1.3 } }) },
    { at: 0.3, pose: pose({ armA: { sx: -1.3, inw: -0.55, ex: -1.4 }, armB: { sx: -1.3, inw: -0.55, ex: -1.4 } }) },
    { at: 0.38, pose: pose({ y: -0.04, armA: { sx: -1.35, inw: 0.62, ex: -1.3 }, armB: { sx: -1.35, inw: 0.62, ex: -1.3 } }) },
    { at: 0.58, pose: pose({ y: -0.12, tx: -0.28, hx: -0.5, legA: { hz: 0.22, knee: 0.45 }, legB: { hz: 0.22, knee: 0.45 }, armA: { sx: -0.45, inw: -1.05, ex: -1.6 }, armB: { sx: -0.45, inw: -1.05, ex: -1.6 } }) },
    { at: 0.8, pose: pose({ y: -0.13, tx: -0.3, hx: -0.55, legA: { hz: 0.22, knee: 0.48 }, legB: { hz: 0.22, knee: 0.48 }, armA: { sx: -0.5, inw: -1.1, ex: -1.7 }, armB: { sx: -0.5, inw: -1.1, ex: -1.7 } }) },
    { at: 1, pose: GUARD_POSE },
  ],
  // Nova : pirouette complète bras ouverts, réception en garde, clin d'œil et salut.
  nova: [
    { at: 0, pose: BASE_POSE },
    { at: 0.12, pose: pose({ y: -0.06, legA: { knee: 0.4 }, legB: { knee: 0.4 }, armA: { sx: -0.9, inw: -1.1, ex: -0.5 }, armB: { sx: -0.9, inw: -1.1, ex: -0.5 } }) },
    { at: 0.42, pose: pose({ y: 0.06, yaw: Math.PI * 2, armA: { sx: -0.9, inw: -1.2, ex: -0.4 }, armB: { sx: -0.9, inw: -1.2, ex: -0.4 }, legA: { knee: 0.1 }, legB: { hx: 0.3, knee: 0.9 } }) },
    { at: 0.55, pose: pose({ y: -0.06, yaw: Math.PI * 2, legA: { knee: 0.35 }, legB: { knee: 0.35 }, armA: ARM_GUARD, armB: ARM_GUARD }) },
    { at: 0.72, pose: pose({ yaw: Math.PI * 2, hy: 0.3, tz: 0.15, armA: { sx: -2.6, inw: -0.4, ex: -1.6 }, armB: ARM_GUARD }) },
    { at: 0.86, pose: pose({ yaw: Math.PI * 2, hy: 0.25, tz: 0.12, armA: { sx: -2.5, inw: -0.6, ex: -1.3 }, armB: ARM_GUARD }) },
    { at: 1, pose: { ...GUARD_POSE, yaw: Math.PI * 2 } },
  ],
  // Flash : enchaînement éclair de directs en sautillant, puis pointe la caméra du gant.
  flash: [
    { at: 0, pose: BASE_POSE },
    { at: 0.08, pose: pose({ y: 0.05, yaw: 0.3, armA: JAB_A, armB: ARM_GUARD }) },
    { at: 0.16, pose: pose({ y: 0.01, armB: ARM_GUARD }) },
    { at: 0.24, pose: pose({ y: 0.05, yaw: -0.3, armB: JAB_A, armA: ARM_GUARD }) },
    { at: 0.32, pose: pose({ y: 0.01, armA: ARM_GUARD }) },
    { at: 0.4, pose: pose({ y: 0.06, yaw: 0.35, tx: 0.2, armA: JAB_A, armB: ARM_GUARD }) },
    { at: 0.48, pose: pose({ y: 0.02, yaw: -0.35, tx: 0.2, armB: JAB_A, armA: ARM_GUARD }) },
    { at: 0.62, pose: pose({ y: 0.0, yaw: 0.2, hx: -0.12, tz: 0.08, armA: { sx: -1.55, inw: 0.1, ex: -0.05 }, armB: ARM_GUARD }) },
    { at: 0.85, pose: pose({ y: 0.0, yaw: 0.2, hx: -0.12, tz: 0.08, armA: { sx: -1.58, inw: 0.12, ex: -0.05 }, armB: ARM_GUARD }) },
    { at: 1, pose: GUARD_POSE },
  ],
  // Kobra : accroupie, enroulée, elle se redresse lentement et dresse le bras en tête de cobra.
  kobra: [
    { at: 0, pose: pose({ y: -0.22, tx: 0.45, hx: 0.3, legA: { hx: -0.55, knee: 1.05 }, legB: { hx: -0.55, knee: 1.05 }, armA: { sx: -0.6, inw: 0.4, ex: -0.4 }, armB: { sx: -0.6, inw: 0.4, ex: -0.4 } }) },
    { at: 0.25, pose: pose({ y: -0.2, tx: 0.4, hx: 0.25, legA: { hx: -0.5, knee: 0.95 }, legB: { hx: -0.5, knee: 0.95 }, armA: { sx: -1.2, inw: 0.3, ex: -0.5 }, armB: { sx: -0.7, inw: 0.4, ex: -0.5 } }) },
    { at: 0.5, pose: pose({ y: -0.08, tx: 0.15, hy: 0.15, legA: { knee: 0.45 }, legB: { knee: 0.45 }, armA: { sx: -2.1, inw: 0.3, ex: -0.9 }, armB: { sx: -1.6, inw: 0.35, ex: -0.9 } }) },
    { at: 0.68, pose: pose({ y: 0.0, tx: -0.05, hy: -0.2, roll: 0.12, armA: COBRA_HEAD, armB: COBRA_BODY }) },
    { at: 0.86, pose: pose({ y: -0.03, tx: 0.05, hy: -0.25, roll: 0.14, armA: { ...COBRA_HEAD, ex: -1.3 }, armB: COBRA_BODY }) },
    { at: 1, pose: GUARD_POSE },
  ],
}

const FLAT_DANCES = Object.fromEntries(Object.entries(DANCES).map(([c, d]) => [c, { period: d.period, keys: flattenClip(d.keys) }])) as Record<
  CharacterId,
  { period: number; keys: ReturnType<typeof flattenClip> }
>
const FLAT_ENTRANCES = Object.fromEntries(Object.entries(ENTRANCES).map(([c, k]) => [c, flattenClip(k)])) as Record<CharacterId, ReturnType<typeof flattenClip>>

/** Pose de la danse de victoire du perso, au temps `t` (secondes, en boucle). */
export function evalDance(char: CharacterId, t: number): MovePose {
  const d = FLAT_DANCES[char]
  return evalClip(d.keys, (t / d.period) % 1)
}

/** Durée d'une boucle de la danse du perso (secondes). */
export const dancePeriod = (char: CharacterId) => DANCES[char].period

/** Pose de l'entrée du perso, à l'instant normalisé `p` (0..1). */
export function evalEntrance(char: CharacterId, p: number): MovePose {
  return evalClip(FLAT_ENTRANCES[char], p)
}
