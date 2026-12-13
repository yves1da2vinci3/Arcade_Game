/**
 * Clips d'animation des coups spéciaux (front kick, high kick, coude, superman punch).
 *
 * Un clip est une suite de poses clés sur un temps normalisé (0 → 1 = durée du coup dans
 * `STRIKES`). La clé d'impact est placée à `hitAt / duration` : l'extension maximale tombe
 * au moment où la simulation compte le coup. Les clés sont interpolées en Catmull-Rom
 * (mouvement continu, sans arrêt à chaque clé).
 *
 * Les clés sont écrites pour un coup porté du côté droit : membre « A » = attaquant (droit),
 * « B » = l'autre. Pour un coup du côté gauche, la pose est mise en miroir : rotations globales
 * autour de y et z inversées, membres échangés. Les angles des membres sont relatifs à leur
 * côté (abduction positive = vers l'extérieur, `inw` positif = vers l'intérieur).
 *
 * Conventions d'angles (radians), cohérentes avec `animateRig` :
 * - corps : `y` = hauteur (saut, flexion), `yaw` = pivot des hanches (positif = épaule droite
 *   vers l'avant), `roll` = inclinaison latérale ;
 * - buste `tx` (positif = penché en avant), `ty` (rotation, même sens que yaw), `tz` ;
 * - tête `hx` (positif = menton rentré), `hy` ;
 * - jambe `hx` (négatif = jambe vers l'avant), `hz` (abduction), `knee` (positif = flexion) ;
 * - bras `sx` (négatif = levé vers l'avant), `sy` (rotation de l'humérus), `inw`, `ex` (négatif = flexion).
 *   Avec sx ≈ -π/2 et sy ≈ +π/2, le coude plie dans le plan horizontal (coup de coude).
 * Canaux ajoutés avec la colonne, les chevilles et les poignets (0 par défaut, les coups ne les utilisent pas) :
 * - bassin `bx` / `bz` : déplacement latéral / avant (mètres), transfert du poids d'une jambe à l'autre ;
 * - poitrine `cx` (positif = voûtée vers l'avant), `cy` (rotation), `cz` (inclinaison latérale) ;
 * - jambe `ank` (positif = pointe du pied vers le bas, talon levé), `plant` (0 à 1 : pied ancré au sol,
 *   la hanche et le genou sont recalculés pour qu'il ne glisse pas quand le bassin bouge) ;
 * - bras `wx` (poignet, positif = gant vers l'avant), `wz` (poignet tourné).
 */
import { STRIKES, type StrikeId } from '../../game/config'

export interface LegPose {
  hx: number
  hz: number
  knee: number
  ank?: number
  plant?: number
}
export interface ArmPose {
  sx: number
  sy?: number
  inw: number
  ex: number
  wx?: number
  wz?: number
}
export interface MovePose {
  /** Bassin : déplacement latéral (positif = vers la gauche du perso) et vers l'avant. */
  bx: number
  bz: number
  /** Poitrine (os `chest`) : voûte, rotation, inclinaison. */
  cx: number
  cy: number
  cz: number
  y: number
  yaw: number
  roll: number
  tx: number
  ty: number
  tz: number
  hx: number
  hy: number
  legA: LegPose
  legB: LegPose
  armA: ArmPose
  armB: ArmPose
}

/** Garde de combat (identique à STANCE / garde de `animateRig`). */
export const ARM_STANCE: ArmPose = { sx: -0.92, sy: 0, inw: 0.24, ex: -1.95 }
export const ARM_GUARD: ArmPose = { sx: -1.2, sy: 0, inw: 0.5, ex: -2.35 }
/** Genoux légèrement fléchis en garde, cuisse un peu en avant pour garder le pied sous la hanche. */
export const LEG_STANCE: LegPose = { hx: -0.07, hz: 0, knee: 0.14 }

export const BASE_POSE: MovePose = {
  bx: 0,
  bz: 0,
  cx: 0,
  cy: 0,
  cz: 0,
  y: -0.012,
  yaw: 0,
  roll: 0,
  tx: 0.08,
  ty: 0,
  tz: 0,
  hx: 0,
  hy: 0,
  legA: LEG_STANCE,
  legB: LEG_STANCE,
  armA: ARM_STANCE,
  armB: ARM_STANCE,
}

type Partial2<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] }
/** Pose complète à partir de la garde de base et des seuls canaux qui changent. */
export const pose = (p: Partial2<MovePose>): MovePose => ({
  ...BASE_POSE,
  ...p,
  legA: { ...BASE_POSE.legA, ...p.legA },
  legB: { ...BASE_POSE.legB, ...p.legB },
  armA: { ...BASE_POSE.armA, ...p.armA },
  armB: { ...BASE_POSE.armB, ...p.armB },
})

export interface Key {
  at: number
  pose: MovePose
}

/** Instant d'impact normalisé d'un coup. */
const hit = (id: StrikeId) => STRIKES[id].hitAt / STRIKES[id].duration

const CLIPS: Record<StrikeId, Key[]> = {
  // Teep : genou armé haut, jambe projetée talon en avant, buste en arrière, puis ré-armé.
  frontKick: [
    { at: 0, pose: BASE_POSE },
    {
      at: hit('frontKick') * 0.5,
      pose: pose({ y: -0.03, tx: -0.08, yaw: 0.12, legA: { hx: -1.35, knee: 2.15 }, legB: { knee: 0.3, hx: -0.08 }, armA: { sx: -0.85, inw: 0.3, ex: -2.2 }, armB: ARM_GUARD }),
    },
    {
      at: hit('frontKick'),
      pose: pose({ y: 0.02, tx: -0.34, yaw: 0.28, hx: 0.12, legA: { hx: -1.5, knee: 0.04 }, legB: { knee: 0.12, hx: 0.05 }, armA: { sx: -0.45, inw: 0.05, ex: -1.4 }, armB: ARM_GUARD }),
    },
    {
      at: 0.68,
      pose: pose({ y: -0.02, tx: -0.12, yaw: 0.12, legA: { hx: -1.2, knee: 1.9 }, legB: { knee: 0.28 }, armA: { sx: -0.8, inw: 0.25, ex: -2.1 }, armB: ARM_GUARD }),
    },
    { at: 0.86, pose: pose({ legA: { hx: -0.35, knee: 0.55 }, legB: { knee: 0.22 }, armB: ARM_GUARD }) },
    { at: 1, pose: BASE_POSE },
  ],

  // Circulaire haut : pivot sur le pied d'appui, hanches retournées, jambe claquée tendue à hauteur
  // de tête, buste incliné à l'opposé, bras du même côté lancé en arrière en contrepoids.
  highKick: [
    { at: 0, pose: BASE_POSE },
    {
      at: hit('highKick') * 0.45,
      pose: pose({
        y: 0.01,
        yaw: 0.45,
        roll: -0.12,
        ty: -0.15,
        hy: -0.3,
        legA: { hx: -0.8, hz: 0.95, knee: 2.05 },
        legB: { knee: 0.22 },
        armA: { sx: -0.4, inw: -0.1, ex: -1.5 },
        armB: ARM_GUARD,
      }),
    },
    {
      at: hit('highKick'),
      pose: pose({
        y: 0.06,
        yaw: 1.2,
        roll: -0.58,
        tx: -0.08,
        ty: -0.55,
        tz: -0.12,
        hy: -0.6,
        hx: 0.1,
        legA: { hx: -0.75, hz: 1.75, knee: 0.06 },
        legB: { knee: 0.1, hx: 0.05 },
        armA: { sx: 0.55, inw: -0.55, ex: -0.35 },
        armB: ARM_GUARD,
      }),
    },
    {
      at: 0.7,
      pose: pose({
        y: 0.02,
        yaw: 1.45,
        roll: -0.3,
        ty: -0.6,
        hy: -0.7,
        legA: { hx: -0.45, hz: 0.9, knee: 1.1 },
        legB: { knee: 0.2 },
        armA: { sx: 0.1, inw: -0.3, ex: -1.0 },
        armB: ARM_GUARD,
      }),
    },
    { at: 0.86, pose: pose({ yaw: 0.5, ty: -0.2, hy: -0.2, legA: { hx: -0.2, hz: 0.25, knee: 0.5 }, legB: { knee: 0.25 }, armB: ARM_GUARD }) },
    { at: 1, pose: BASE_POSE },
  ],

  // Coude horizontal : armé (buste tourné à l'opposé), puis rotation explosive du buste,
  // bras à l'horizontale, avant-bras replié serré, menton rentré, l'autre main au menton.
  elbow: [
    { at: 0, pose: BASE_POSE },
    {
      at: hit('elbow') * 0.5,
      pose: pose({ y: -0.03, yaw: -0.12, ty: -0.3, legA: { knee: 0.3 }, legB: { knee: 0.3, hx: -0.15 }, armA: { sx: -1.45, sy: 1.1, inw: -0.15, ex: -2.35 }, armB: ARM_GUARD }),
    },
    {
      at: hit('elbow'),
      pose: pose({
        y: -0.05,
        yaw: 0.3,
        tx: 0.28,
        ty: 0.85,
        hx: 0.25,
        hy: -0.45,
        legA: { knee: 0.35, hx: -0.05 },
        legB: { knee: 0.35, hx: -0.25 },
        // Humérus horizontal, avant-bras replié à plat devant le buste : pointe du coude vers la cible
        armA: { sx: -1.78, sy: 1.55, inw: 0.05, ex: -2.55 },
        armB: { sx: -1.3, sy: 0, inw: 0.6, ex: -2.45 },
      }),
    },
    {
      at: 0.62,
      pose: pose({ y: -0.035, yaw: 0.2, tx: 0.2, ty: 0.6, hx: 0.15, hy: -0.3, legA: { knee: 0.3 }, legB: { knee: 0.3, hx: -0.15 }, armA: { sx: -1.5, sy: 1.35, inw: 0.05, ex: -2.45 }, armB: ARM_GUARD }),
    },
    { at: 1, pose: BASE_POSE },
  ],

  // Superman punch : feinte de genou, ciseau (jambe lancée en arrière) qui fait décoller,
  // direct plongeant en vol, réception genoux fléchis.
  superman: [
    { at: 0, pose: BASE_POSE },
    {
      at: hit('superman') * 0.3,
      pose: pose({ y: -0.05, tx: 0.05, ty: -0.12, legA: { hx: -0.95, knee: 1.65 }, legB: { knee: 0.4, hx: -0.15 }, armA: { sx: -0.85, inw: 0.25, ex: -2.25 }, armB: ARM_GUARD }),
    },
    {
      at: hit('superman') * 0.62,
      pose: pose({
        y: 0.12,
        tx: 0.3,
        ty: -0.25,
        hx: 0.1,
        legA: { hx: 0.6, knee: 0.45 },
        legB: { hx: -0.4, knee: 0.75 },
        armA: { sx: -0.75, inw: 0.1, ex: -2.35 },
        armB: { sx: -1.15, inw: 0.05, ex: -0.75 },
      }),
    },
    {
      at: hit('superman'),
      pose: pose({
        y: 0.2,
        yaw: 0.25,
        tx: 0.62,
        ty: 0.6,
        hx: 0.2,
        hy: -0.4,
        legA: { hx: 0.7, knee: 0.35 },
        legB: { hx: -0.3, knee: 0.55 },
        armA: { sx: -1.78, sy: 0, inw: 0.06, ex: -0.04 },
        armB: { sx: -0.95, inw: 0.55, ex: -2.4 },
      }),
    },
    {
      at: 0.74,
      pose: pose({ y: -0.08, yaw: 0.15, tx: 0.32, ty: 0.3, legA: { hx: -0.25, knee: 0.6 }, legB: { hx: -0.3, knee: 0.65 }, armA: { sx: -1.35, inw: 0.1, ex: -1.1 }, armB: ARM_GUARD }),
    },
    { at: 0.9, pose: pose({ y: -0.035, tx: 0.14, legA: { knee: 0.3 }, legB: { knee: 0.3 }, armB: ARM_GUARD }) },
    { at: 1, pose: BASE_POSE },
  ],
}

// ───────────────────────── Interpolation ─────────────────────────

/** Catmull-Rom sur un canal (valeurs aux clés, temps non uniformes ramenés au segment). */
function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}

/** Aplatit une pose en tableau de canaux (ordre fixe) et inversement. */
const LEG = ['hx', 'hz', 'knee', 'ank', 'plant'] as const
const ARM = ['sx', 'sy', 'inw', 'ex', 'wx', 'wz'] as const
const ROOT = ['y', 'yaw', 'roll', 'tx', 'ty', 'tz', 'hx', 'hy', 'bx', 'bz', 'cx', 'cy', 'cz'] as const

function flatten(p: MovePose): number[] {
  return [
    ...ROOT.map((k) => p[k] ?? 0),
    ...LEG.map((k) => p.legA[k] ?? 0),
    ...LEG.map((k) => p.legB[k] ?? 0),
    ...ARM.map((k) => p.armA[k] ?? 0),
    ...ARM.map((k) => p.armB[k] ?? 0),
  ]
}

function unflatten(v: number[]): MovePose {
  let i = 0
  const next = () => v[i++]
  const root = Object.fromEntries(ROOT.map((k) => [k, next()])) as Pick<MovePose, (typeof ROOT)[number]>
  const leg = () => Object.fromEntries(LEG.map((k) => [k, next()])) as unknown as LegPose
  const arm = () => Object.fromEntries(ARM.map((k) => [k, next()])) as unknown as ArmPose
  const legA = leg()
  const legB = leg()
  const armA = arm()
  const armB = arm()
  return { ...root, legA, legB, armA, armB }
}

type FlatKey = { at: number; v: number[] }

/** Prépare un clip pour `evalClip` (poses aplaties une fois pour toutes). */
export const flattenClip = (keys: Key[]): FlatKey[] => keys.map((k) => ({ at: k.at, v: flatten(k.pose) }))

/** Pose d'un clip à l'instant normalisé `p` (0..1). */
export function evalClip(keys: FlatKey[], p: number): MovePose {
  const t = Math.min(1, Math.max(0, p))
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1].at) i++
  const k0 = keys[Math.max(0, i - 1)]
  const k1 = keys[i]
  const k2 = keys[i + 1]
  const k3 = keys[Math.min(keys.length - 1, i + 2)]
  const u = (t - k1.at) / (k2.at - k1.at || 1)
  return unflatten(k1.v.map((_, c) => catmull(k0.v[c], k1.v[c], k2.v[c], k3.v[c], u)))
}

const FLAT = Object.fromEntries(Object.entries(CLIPS).map(([id, keys]) => [id, flattenClip(keys)])) as Record<StrikeId, FlatKey[]>

/** Pose du coup `id` à l'instant normalisé `p` (0..1), pour un coup du côté droit. */
export function evalMove(id: StrikeId, p: number): MovePose {
  return evalClip(FLAT[id], p)
}
