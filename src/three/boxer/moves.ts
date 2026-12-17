/**
 * Moteur des clips d'animation : format des poses, interpolation.
 * Les clips des coups sont dans `clips/` (un fichier par art martial), ceux du spectacle dans `showClips.ts`.
 *
 * Un clip est une suite de poses clés sur un temps normalisé (0 → 1 = durée du coup dans le kit du perso,
 * `game/kits.ts`). La clé d'impact est placée à l'instant `CLIP_AT` du clip : l'extension maximale tombe
 * au moment où la simulation compte le coup. Les clés sont interpolées en Catmull-Rom non uniforme
 * (mouvement continu, sans arrêt ni à-coup de vitesse à chaque clé, même espacées inégalement).
 *
 * Les clés sont écrites pour un coup porté du côté droit : membre « A » = attaquant (droit),
 * « B » = l'autre. Pour un coup du côté gauche, la pose est mise en miroir : rotations globales
 * autour de y et z inversées, membres échangés. Les angles des membres sont relatifs à leur
 * côté (abduction positive = vers l'extérieur, `inw` positif = vers l'intérieur).
 *
 * Conventions d'angles (radians), cohérentes avec `animateRig` :
 * - corps : `y` = hauteur (saut, flexion), `yaw` = pivot des hanches (positif = côté qui frappe
 *   vers l'avant), `roll` = inclinaison latérale (négatif = penché à l'opposé du côté qui frappe) ;
 * - buste `tx` (positif = penché en avant), `ty` (rotation, même sens que yaw), `tz` ;
 * - tête `hx` (positif = menton rentré), `hy` ;
 * - jambe `hx` (négatif = jambe vers l'avant), `hz` (abduction), `knee` (positif = flexion) ;
 * - bras `sx` (négatif = levé vers l'avant), `sy` (rotation de l'humérus), `inw`, `ex` (négatif = flexion).
 *   Avec sx ≈ -π/2 et sy ≈ +π/2, le coude plie dans le plan horizontal (crochet, coup de coude).
 * - bassin `bx` / `bz` : déplacement latéral / avant (mètres), transfert du poids d'une jambe à l'autre ;
 * - poitrine `cx` (positif = voûtée vers l'avant), `cy` (rotation), `cz` (inclinaison latérale) ;
 * - jambe `ank` (positif = pointe du pied vers le bas, talon levé), `plant` (0 à 1 : pied ancré au sol,
 *   la hanche et le genou sont recalculés pour qu'il ne glisse pas quand le bassin bouge) ;
 * - bras `wx` (poignet, positif = gant vers l'avant), `wz` (poignet tourné).
 *
 * Coups seulement (ignoré par les clips de spectacle) : `g` (0 à 1) rend un membre à la garde du style
 * du perso (`styles.ts`). Un membre que la pose ne cite pas reste en garde (g = 1) : un direct ne décrit
 * que le bras qui frappe, l'autre gant et les appuis restent ceux du boxeur.
 *
 * Visée (coups seulement) : `aim` (0 à 1) fait pointer un bras ou une jambe vers une cible placée devant
 * le boxeur, quel que soit le pivot du bassin et du buste à cet instant. Sans elle, un direct lancé
 * d'une garde de profil part de travers. La cible est donnée dans le repère du boxeur, en unités du
 * modèle : `ax` = écart à l'axe du combat (positif = au-delà de l'axe, vers le côté opposé au membre),
 * `ay` = hauteur depuis le sol, `az` = distance vers l'avant. Une cible hors d'atteinte donne un membre
 * tendu vers elle ; une cible proche plie le coude (crochet, uppercut) ou le genou.
 * Bras : `ap` (0 à 1) lève le coude (0 = coude en bas, 1 = coude à l'horizontale, pour un crochet).
 * La cible d'une clé sans visée est reprise de la clé visée la plus proche (cf. `flattenClip`).
 */
export interface LegPose {
  hx: number
  hz: number
  knee: number
  ank?: number
  plant?: number
  /** Rotation de la cuisse sur son axe (positif = pointe du pied vers l'intérieur) : jambe levée dont le pied s'ouvrait. */
  hy?: number
  /** Coups : poids de l'appui de la garde du style (1 = jambe laissée en garde). */
  g?: number
  /** Visée de la cheville : poids et cible (cf. en-tête). */
  aim?: number
  ax?: number
  ay?: number
  az?: number
}
export interface ArmPose {
  sx: number
  sy?: number
  inw: number
  ex: number
  wx?: number
  wz?: number
  /** Coups : poids de la garde du style (1 = bras laissé en garde). */
  g?: number
  /** Visée du gant : poids, cible et levée du coude (cf. en-tête). */
  aim?: number
  ax?: number
  ay?: number
  az?: number
  ap?: number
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
  legA: { ...LEG_STANCE, g: 1 },
  legB: { ...LEG_STANCE, g: 1 },
  armA: { ...ARM_STANCE, g: 1 },
  armB: { ...ARM_STANCE, g: 1 },
}

/** Membre laissé à la garde du style pendant un coup. */
export const GUARD_ARM: ArmPose = BASE_POSE.armA
export const GUARD_LEG: LegPose = BASE_POSE.legA

type Partial2<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] }
/** Pose complète à partir de la garde de base et des seuls canaux qui changent. Un membre cité quitte la garde du style (g = 0). */
export const pose = (p: Partial2<MovePose>): MovePose => ({
  ...BASE_POSE,
  ...p,
  legA: p.legA ? { ...BASE_POSE.legA, g: 0, ...p.legA } : BASE_POSE.legA,
  legB: p.legB ? { ...BASE_POSE.legB, g: 0, ...p.legB } : BASE_POSE.legB,
  armA: p.armA ? { ...BASE_POSE.armA, g: 0, ...p.armA } : BASE_POSE.armA,
  armB: p.armB ? { ...BASE_POSE.armB, g: 0, ...p.armB } : BASE_POSE.armB,
})

export interface Key {
  at: number
  pose: MovePose
}

// ───────────────────────── Interpolation ─────────────────────────

/**
 * Catmull-Rom non uniforme sur un canal, en forme d'Hermite. La tangente à une clé est la pente entre
 * ses deux voisines, divisée par leur écart de temps réel puis ramenée à la longueur du segment :
 * la vitesse reste continue d'un segment à l'autre même quand les clés sont espacées inégalement
 * (avec un Catmull-Rom uniforme, un segment court suivi d'un long fait un à-coup à la clé).
 * Aux bords du clip (pas de voisine), la tangente vaut la moitié de la pente du segment.
 */
function hermite(p1: number, p2: number, m1: number, m2: number, u: number) {
  const u2 = u * u
  const u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2
}

/** Aplatit une pose en tableau de canaux (ordre fixe) et inversement. */
const LEG = ['hx', 'hz', 'knee', 'ank', 'plant', 'g', 'aim', 'ax', 'ay', 'az', 'hy'] as const
const ARM = ['sx', 'sy', 'inw', 'ex', 'wx', 'wz', 'g', 'aim', 'ax', 'ay', 'az', 'ap'] as const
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

export type FlatKey = { at: number; v: number[] }

/** Prépare un clip pour `evalClip` (poses aplaties une fois pour toutes). */
export function flattenClip(keys: Key[]): FlatKey[] {
  const flat = keys.map((k) => ({ at: k.at, v: flatten(k.pose) }))
  // Cible de visée : une clé qui ne vise pas reprend celle de la clé visée la plus proche,
  // pour que la cible ne dérive pas vers zéro pendant que le poids monte ou descend
  const limbs: [number, readonly string[]][] = [
    [ROOT.length, LEG],
    [ROOT.length + LEG.length, LEG],
    [ROOT.length + LEG.length * 2, ARM],
    [ROOT.length + LEG.length * 2 + ARM.length, ARM],
  ]
  for (const [start, names] of limbs) {
    const aim = start + names.indexOf('aim')
    const aimed = flat.filter((k) => k.v[aim] > 0)
    if (!aimed.length) continue
    for (const k of flat) {
      if (k.v[aim] > 0) continue
      const near = aimed.reduce((a, b) => (Math.abs(b.at - k.at) < Math.abs(a.at - k.at) ? b : a))
      for (let c = aim + 1; c < start + names.length; c++) k.v[c] = near.v[c]
    }
  }
  return flat
}

/** Pose d'un clip à l'instant normalisé `p` (0..1). */
export function evalClip(keys: FlatKey[], p: number): MovePose {
  const t = Math.min(1, Math.max(0, p))
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1].at) i++
  const k0 = keys[Math.max(0, i - 1)]
  const k1 = keys[i]
  const k2 = keys[i + 1]
  const k3 = keys[Math.min(keys.length - 1, i + 2)]
  const seg = k2.at - k1.at
  const u = seg > 0 ? (t - k1.at) / seg : 1
  // Poids des tangentes : longueur du segment rapportée à l'écart entre voisines (0 au bord → demi-pente)
  const s1 = k0 === k1 || k2.at - k0.at <= 0 ? -1 : seg / (k2.at - k0.at)
  const s2 = k3 === k2 || k3.at - k1.at <= 0 ? -1 : seg / (k3.at - k1.at)
  return unflatten(
    k1.v.map((_, c) => {
      const p1 = k1.v[c]
      const p2 = k2.v[c]
      const m1 = s1 < 0 ? 0.5 * (p2 - p1) : (p2 - k0.v[c]) * s1
      const m2 = s2 < 0 ? 0.5 * (p2 - p1) : (k3.v[c] - p1) * s2
      return hermite(p1, p2, m1, m2, u)
    }),
  )
}
