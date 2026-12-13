/** Outils communs aux clips de coups (cf. `../moves.ts` pour le format et les conventions). */
import { CLIP_AT, type ClipId } from '../../../game/kits'
import { BASE_POSE, pose, type ArmPose, type Key, type LegPose } from '../moves'

export type P = Parameters<typeof pose>[0]

/** Instant d'impact normalisé d'un clip (la simulation compte la touche à cet instant). */
export const hitAt = (id: ClipId, i = 0): number => CLIP_AT[id][i]
export const k = (at: number, p: P): Key => ({ at, pose: pose(p) })
export const START: Key = { at: 0, pose: BASE_POSE }
export const END: Key = { at: 1, pose: BASE_POSE }
/** Fin d'un coup tournant : retour en garde après un tour complet (`turns` = ±1). */
export const END_TURN = (turns: number): Key => ({ at: 1, pose: { ...BASE_POSE, yaw: turns * Math.PI * 2 } })

/**
 * Jambe d'appui ancrée au sol (tenue par IK pendant que le bassin tourne, monte ou se penche).
 * `hx` / `hz` placent le pied par rapport à la hanche ; par défaut sous le centre du corps (pivot).
 */
export const SUP = (hx = 0, hz = -0.1, ank = 0): LegPose => ({ hx, hz, knee: 0.1, ank, plant: 1 })

/**
 * Visée d'un membre (cf. `../moves.ts`) : cible devant le boxeur, à la hauteur `ay` et à la distance `az`,
 * décalée de `ax` au-delà de l'axe du combat. Repères de hauteur : tête 1,5 · corps 1,1 · cuisse 0,45.
 * Une cible à 1,2 est hors d'atteinte : le membre se tend vers elle.
 */
export const aim = (ay: number, az = 1.2, ax = 0) => ({ aim: 1, ay, az, ax })

/** Direct : bras tendu devant, à hauteur d'épaule. */
export const STRAIGHT: ArmPose = { sx: -1.6, inw: 0.16, ex: -0.05 }
/** Bras ramené, poing près du menton, après un coup. */
export const BACK: ArmPose = { sx: -1.15, inw: 0.3, ex: -1.75 }
/** Crochet : coude levé à l'horizontale, avant-bras replié à plat. */
export const HOOK: ArmPose = { sx: -1.5, sy: 1.3, inw: 0.6, ex: -1.6 }
/** Bras lancé vers le bas et l'arrière : contrepoids d'un coup de pied circulaire. */
export const SWING: ArmPose = { sx: 0.45, inw: -0.5, ex: -0.3 }
