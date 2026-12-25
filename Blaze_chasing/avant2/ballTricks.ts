/**
 * Gestes de balle des lanceurs sur les écrans de choix (portraits 3D) : chacun son style, en boucle.
 * - Blaze (canonnier) : fait tourner la balle sur l'index, arme un tir… et le feinte ;
 * - Tank (défense) : dribble lourd, accroupi, la balle claque au sol ;
 * - Spark (interception) : jongle d'une main à l'autre, au-dessus de la tête ;
 * - Vortex (agile) : fait tourner la balle autour de sa taille, de main en main.
 *
 * Angles : conventions de launcherRig.ts (repère du modèle, face vers +z, gauche = +x).
 * Positions de balle « local » : repère du modèle (pieds à y = 0), en mètres.
 */
import type { LauncherId } from '../../game/dodge/types'

/** Bras : [x, y, z, coude] (voir setArm). */
export type ArmPose = [number, number, number, number]

export interface TrickPose {
  L: ArmPose
  R: ArmPose
  /** Buste : x > 0 penche vers l'avant. */
  lean: number
  /** Buste : y > 0 tourne l'épaule droite vers l'avant. */
  twist: number
  /** Flexion des genoux (accroupi). */
  knee: number
  /** Tête : x < 0 lève le regard. */
  headX: number
}

export type BallPlace =
  /** Dans la paume droite / gauche. */
  | { mode: 'handR' | 'handL' }
  /** En équilibre au bout de la main droite levée (tourne sur l'index). */
  | { mode: 'onHandR' }
  /** Position libre, repère du modèle. */
  | { mode: 'local'; pos: [number, number, number] }
  /** En l'air entre deux mains : parabole de hauteur `peak` au-dessus de la droite qui les joint. */
  | { mode: 'toss'; from: 'R' | 'L'; to: 'R' | 'L'; q: number; peak: number }

export interface Trick {
  pose: TrickPose
  ball: BallPlace
  /** Vitesse de rotation propre de la balle (rad/s, autour de y). */
  spin: number
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
const mixN = (a: number, b: number, k: number) => a + (b - a) * k
const mixArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k), mixN(a[3], b[3], k)]
const mixPose = (a: TrickPose, b: TrickPose, k: number): TrickPose => ({
  L: mixArm(a.L, b.L, k),
  R: mixArm(a.R, b.R, k),
  lean: mixN(a.lean, b.lean, k),
  twist: mixN(a.twist, b.twist, k),
  knee: mixN(a.knee, b.knee, k),
  headX: mixN(a.headX, b.headX, k),
})

// ───────────────────────── Blaze : balle sur l'index, armé, feinte ─────────────────────────

const BLAZE_SPIN: TrickPose = { L: [-0.2, 0, 0.3, -0.9], R: [-1.95, 0, -0.12, -0.95], lean: 0.02, twist: 0.1, knee: 0.1, headX: -0.15 }
const BLAZE_COCK: TrickPose = { L: [-1.0, 0, 0.25, -0.5], R: [2.4, 0, -0.35, -0.7], lean: -0.05, twist: -0.5, knee: 0.22, headX: 0 }
const BLAZE_FAKE: TrickPose = { L: [0.3, 0, 0.25, -0.5], R: [-1.45, 0, -0.3, -0.25], lean: 0.22, twist: 0.35, knee: 0.25, headX: 0 }

function blaze(t: number): Trick {
  const T = 3.4
  const p = ((t % T) + T) % T
  if (p < 2.0) return { pose: BLAZE_SPIN, ball: { mode: 'onHandR' }, spin: 18 }
  if (p < 2.55) return { pose: mixPose(BLAZE_SPIN, BLAZE_COCK, smooth((p - 2.0) / 0.4)), ball: { mode: 'handR' }, spin: 2 }
  if (p < 2.8) return { pose: mixPose(BLAZE_COCK, BLAZE_FAKE, smooth((p - 2.55) / 0.15)), ball: { mode: 'handR' }, spin: 0 }
  return { pose: mixPose(BLAZE_FAKE, BLAZE_SPIN, smooth((p - 2.8) / 0.5)), ball: p < 3.1 ? { mode: 'handR' } : { mode: 'onHandR' }, spin: 10 }
}

// ───────────────────────── Tank : dribble lourd ─────────────────────────

function tank(t: number): Trick {
  const T = 0.95
  const p = ((t % T) + T) % T / T
  // p = 0 : la balle touche la main ; p = 0,5 : elle claque au sol
  const up = Math.abs(Math.cos(Math.PI * p))
  const top = 0.98
  const r = 0.11
  // La main accompagne la balle vers le bas puis remonte la cueillir
  const push = Math.max(0, Math.cos(Math.PI * 2 * p))
  return {
    pose: {
      L: [-0.7, 0, 0.35, -1.25],
      R: [-0.55 + push * 0.15, 0, -0.18, -1.0 + push * 0.45],
      lean: 0.32,
      twist: 0.05,
      knee: 0.55,
      headX: 0.15,
    },
    ball: { mode: 'local', pos: [-0.3, r + (top - r) * up * up, 0.42] },
    spin: 1,
  }
}

// ───────────────────────── Spark : jonglage ─────────────────────────

const SPARK_HOLD: ArmPose = [-0.55, 0, 0, -1.2]

function spark(t: number): Trick {
  const T = 1.1
  const k = Math.floor(t / T)
  const q = ((t % T) + T) % T / T
  const fromR = k % 2 === 0
  // La main qui lance donne un coup de poignet vers le haut au départ ; celle qui reçoit se tend à l'arrivée
  const flick = q < 0.18 ? Math.sin((q / 0.18) * Math.PI) : 0
  const reach = smooth((q - 0.72) / 0.28)
  const arm = (side: 1 | -1, throws: boolean): ArmPose => {
    const a = throws ? flick : reach
    return [SPARK_HOLD[0] - a * 0.55, 0, side * (0.18 + a * 0.05), SPARK_HOLD[3] + a * 0.35]
  }
  return {
    pose: {
      L: arm(1, !fromR),
      R: arm(-1, fromR),
      lean: 0.05,
      twist: (fromR ? 1 : -1) * (q - 0.5) * 0.25,
      knee: 0.18,
      // le regard suit la balle
      headX: -0.45 * Math.sin(Math.PI * q),
    },
    ball: { mode: 'toss', from: fromR ? 'R' : 'L', to: fromR ? 'L' : 'R', q, peak: 0.72 },
    spin: 5,
  }
}

// ───────────────────────── Vortex : autour de la taille ─────────────────────────

function vortex(t: number): Trick {
  const T = 1.6
  const a = ((t % T) / T) * Math.PI * 2
  // Balle en orbite autour des hanches (sens inverse des aiguilles d'une montre vue de dessus)
  const R = 0.42
  const x = Math.sin(a) * R
  const z = Math.cos(a) * R
  // Bras : la main du côté de la balle l'accompagne, l'autre se prépare à la reprendre
  const right = -Math.sin(a) // > 0 quand la balle est à droite (x < 0)
  const front = Math.cos(a)
  return {
    pose: {
      L: [0.15 - front * 0.55, 0, 0.35 + Math.max(0, -right) * 0.25, -0.9],
      R: [0.15 - front * 0.55, 0, -0.35 - Math.max(0, right) * 0.25, -0.9],
      lean: 0.1,
      twist: Math.sin(a) * 0.3,
      knee: 0.2,
      headX: 0.05,
    },
    ball: { mode: 'local', pos: [x, 1.0 + Math.sin(a * 2) * 0.03, z] },
    spin: 6,
  }
}

const TRICKS: Record<LauncherId, (t: number) => Trick> = { blaze, tank, spark, vortex }

/** Geste de balle du lanceur à l'instant t (s). */
export function trick(id: LauncherId, t: number): Trick {
  return TRICKS[id](t)
}

