/**
 * Wing Chun aux couteaux papillon (Koffi, id `mantis`) : coups codés à la main d'après les deux formes filmées
 * pour lui (Baat Jaam Do pour les couteaux, Chum Kiu pour les appuis ; clips extraits par video-to-motion, planches
 * dans `output/koffi_baatjaamdo/debug/`). Les estocs et tailles filmés face caméra perdent leur profondeur à
 * l'extraction : ils sont repris ici, bras complètement tendu à l'impact.
 *
 * Les lames sont fixées sur les avant-bras : un bras tendu est un estoc, un bras qui balaie est une taille.
 * Tous les coups restent debout sur la ligne centrale, buste droit, coudes bas, et partent des appuis de la garde
 * (`styles.ts`, mesurée sur la garde extraite) : les jambes ne sont pas citées, elles restent ancrées en garde,
 * seul le bassin avance un peu (`bz`) pour porter le poids dans le coup. La main libre reste en garde (wu sao).
 * - estoc (`mantisGriffe`) : la lame part du sternum, droit sur la ligne centrale, à hauteur de gorge ;
 * - revers (`mantisRevers`) : la lame arrière, armée contre l'épaule opposée, taille vers l'extérieur ;
 * - taille (`mantisTaille`) : la lame monte au-dessus de la tête et s'abat en diagonale jusqu'à la hanche ;
 * - croix (`mantisCroix`) : les deux lames s'ouvrent, puis se referment en ciseaux devant lui, bras tendus ;
 * - lap sao (`mantisCrochet`) : la main avant saisit la garde adverse et la tire vers le bas, la lame arrière
 *   pique dans l'ouverture ;
 * - rafale des papillons (`mantisCiseaux`, spéciale) : trois estocs alternés en avançant, puis la croix ;
 * - pied du centre (`mantisPatte`) et fente du papillon (`mantisEnvol`) sont joués par des clips extraits
 *   (look.moveClips) ; leurs poses ci-dessous ne servent que pendant le chargement du modèle.
 */
import type { ArmPose, Key, LegPose } from '../moves'
import { END, START, aim, hitAt, k } from './util'

/** Lame armée devant le sternum, coude bas et rentré (départ de l'estoc). */
const CHAMBER: ArmPose = { sx: -0.95, inw: 0.38, ex: -1.85, wx: 0.1 }
/** Estoc : bras tendu sur la ligne centrale. */
const THRUST: ArmPose = { sx: -1.55, inw: 0.3, ex: -0.05, wx: 0.1 }
/** Main de garde (wu sao) : avant-bras dressé devant la gorge, à mi-bras. */
const WU: ArmPose = { sx: -1.4, inw: 0.3, ex: -1.25, wx: 0.1 }
/** Main avant tendue (man sao), qui va chercher la garde adverse. */
const MAN: ArmPose = { sx: -1.5, inw: 0.25, ex: -0.4, wx: 0.1 }
/** Main qui a tiré (lap sao) : ramenée bas devant la hanche, coude en arrière. */
const LAP: ArmPose = { sx: -0.45, inw: 0.25, ex: -1.5, wx: 0.1 }
/** Lame armée contre l'épaule opposée, avant-bras à plat (départ du revers). */
const CROSSED: ArmPose = { sx: -1.35, sy: 1.0, inw: 1.0, ex: -1.6, wx: 0.1 }
/** Lame levée au-dessus de la tête, coude devant (départ de la taille). */
const HIGH: ArmPose = { sx: -2.7, inw: 0.25, ex: -1.3, wx: 0.1 }
/** Lames ouvertes sur les côtés, à hauteur de poitrine (départ de la croix). */
const OPEN: ArmPose = { sx: -1.25, inw: -0.65, ex: -0.8, wx: 0.1 }
/** Lames croisées devant lui, bras tendus (ciseaux). */
const SHUT: ArmPose = { sx: -1.5, sy: 0.3, inw: 0.8, ex: -0.1, wx: 0.1 }

/** Poses de chargement de `mantisPatte` et `mantisEnvol` (les clips extraits les remplacent). */
const RECOIL: ArmPose = { sx: -1.2, inw: 0.35, ex: -1.6, wx: 0.4 }
const PULL: ArmPose = { sx: -0.75, inw: 0.3, ex: -1.75, wx: 0.4 }
const WING: ArmPose = { sx: -1.5, sy: 1.1, inw: -1.0, ex: -0.35, wx: 0.3 }
const RAISED: ArmPose = { sx: -2.7, inw: -0.1, ex: -1.1, wx: 0.4 }
const REAR_LOADED: LegPose = { hx: 0.5, hz: 0.14, knee: 0.35, ank: 0.15, plant: 1 }

/** Estoc d'un bras dans la rafale : buste qui pivote du côté qui frappe, bassin qui avance. */
const stab = (at: number, a: boolean, bz: number): Key =>
  k(at, {
    yaw: a ? 0.15 : -0.15,
    ty: a ? 0.18 : -0.18,
    tx: 0.12,
    y: -0.03,
    bz,
    armA: a ? { ...THRUST, ...aim(1.45) } : CHAMBER,
    armB: a ? CHAMBER : { ...THRUST, ...aim(1.45) },
  })

type MantisClip = 'mantisGriffe' | 'mantisRevers' | 'mantisTaille' | 'mantisPatte' | 'mantisCroix' | 'mantisCrochet' | 'mantisEnvol' | 'mantisCiseaux'

export const MANTIS: Record<MantisClip, Key[]> = {
  // Estoc : la lame part du sternum et file droit sur la ligne centrale, l'épaule suit, l'autre main reste en garde.
  mantisGriffe: [
    START,
    k(0.16, { yaw: -0.06, ty: -0.08, y: -0.01, armA: CHAMBER, armB: WU }),
    k(hitAt('mantisGriffe'), { yaw: 0.18, ty: 0.22, tx: 0.12, y: -0.03, bz: 0.05, armA: { ...THRUST, ...aim(1.45) }, armB: WU }),
    // Bras encore tendu un instant, puis la lame revient au sternum
    k(0.6, { yaw: 0.14, ty: 0.18, tx: 0.11, y: -0.03, bz: 0.05, armA: { ...THRUST, ex: -0.2, ...aim(1.45, 1.15, 0, 0.6) }, armB: WU }),
    k(0.82, { yaw: 0.04, ty: 0.05, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Revers : la lame arrière s'arme contre l'épaule opposée, puis taille à plat vers l'extérieur, à hauteur de cou.
  mantisRevers: [
    START,
    k(0.18, { yaw: -0.2, ty: -0.28, y: -0.01, armA: CROSSED, armB: { ...WU, ex: -1.0 } }),
    k(hitAt('mantisRevers'), {
      yaw: 0.1,
      ty: 0.15,
      tx: 0.11,
      y: -0.03,
      bz: 0.04,
      armA: { sx: -1.5, sy: 0.9, inw: -0.15, ex: -0.12, wx: 0.1, ...aim(1.45, 1.2, -0.1), ap: 0.6 },
      armB: WU,
    }),
    // La lame poursuit vers l'extérieur
    k(0.6, { yaw: 0.16, ty: 0.24, tx: 0.1, y: -0.03, bz: 0.04, armA: { sx: -1.45, sy: 0.9, inw: -0.65, ex: -0.3, wx: 0.1 }, armB: WU }),
    k(0.82, { yaw: 0.05, ty: 0.06, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Taille : la lame monte au-dessus de la tête, puis s'abat en diagonale, bras tendu à l'impact, jusqu'à la hanche.
  mantisTaille: [
    START,
    k(0.2, { yaw: -0.1, ty: -0.18, tx: 0.02, armA: HIGH, armB: WU }),
    k(0.33, { yaw: -0.02, ty: -0.05, tx: 0.06, armA: { sx: -2.2, inw: 0.3, ex: -0.6, wx: 0.1 }, armB: WU }),
    k(hitAt('mantisTaille'), { yaw: 0.15, ty: 0.2, tx: 0.16, y: -0.04, bz: 0.05, armA: { ...THRUST, sx: -1.35, ...aim(1.3, 1.2, 0.05) }, armB: WU }),
    // La lame traverse et finit basse, devant la hanche
    k(0.62, { yaw: 0.12, ty: 0.18, tx: 0.18, y: -0.05, bz: 0.05, armA: { sx: -0.75, inw: 0.35, ex: -0.2, wx: 0.1 }, armB: WU }),
    k(0.82, { yaw: 0.04, ty: 0.05, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Patte de mante : le poids passe sur la jambe arrière, le genou avant monte, le pied fouette de face ;
  // les deux crochets se dressent au-dessus de la tête, comme la mante qui se cabre.
  mantisPatte: [
    START,
    k(0.1, { y: 0.06, bz: -0.08, tx: 0, legA: { hx: -0.5, hz: 0.1, knee: 0.7, ank: 0.4 }, legB: REAR_LOADED, armA: RECOIL, armB: RECOIL }),
    // Armé tenu : genou haut
    k(0.26, { y: 0.14, bz: -0.14, tx: -0.12, cx: -0.04, legA: { hx: -1.45, hz: 0.06, knee: 1.9, ank: 0.3 }, legB: REAR_LOADED, armA: RAISED, armB: { ...RAISED, sx: -2.3 } }),
    k(0.34, { y: 0.15, bz: -0.14, tx: -0.16, cx: -0.05, legA: { hx: -1.5, hz: 0.06, knee: 1.7, ank: 0.2, ...aim(0.5, 1.0, 0, 0.3) }, legB: REAR_LOADED, armA: RAISED, armB: { ...RAISED, sx: -2.3 } }),
    k(hitAt('mantisPatte'), {
      y: 0.14,
      bz: -0.06,
      tx: -0.26,
      cx: -0.06,
      hx: 0.12,
      legA: { hx: -1.2, hz: 0.04, knee: 0.08, ank: -0.2, ...aim(0.5, 1.05) },
      legB: REAR_LOADED,
      armA: RAISED,
      armB: { ...RAISED, sx: -2.3 },
    }),
    // Le pied reste tendu un instant, puis le genou se replie
    k(0.56, { y: 0.14, bz: -0.08, tx: -0.24, cx: -0.06, hx: 0.1, legA: { hx: -1.2, hz: 0.04, knee: 0.2, ank: -0.1, ...aim(0.5, 1.05, 0, 0.6) }, legB: REAR_LOADED, armA: RAISED, armB: { ...RAISED, sx: -2.3 } }),
    k(0.72, { y: 0.1, bz: -0.12, tx: -0.1, legA: { hx: -1.3, hz: 0.06, knee: 1.6, ank: 0.3 }, legB: REAR_LOADED, armA: RECOIL, armB: RECOIL }),
    k(0.88, { y: 0.03, bz: -0.04, tx: 0.04, legA: { hx: -0.6, hz: 0.1, knee: 0.6, g: 0.5 }, legB: { ...REAR_LOADED, g: 0.5 } }),
    END,
  ],

  // Croix : les deux lames s'ouvrent sur les côtés, puis se referment en ciseaux devant lui, bras tendus.
  mantisCroix: [
    START,
    k(0.2, { y: -0.01, ty: -0.08, armA: OPEN, armB: OPEN }),
    k(0.34, { y: -0.03, tx: 0.08, bz: 0.03, armA: { sx: -1.4, inw: -0.25, ex: -0.4, wx: 0.1 }, armB: { sx: -1.4, inw: -0.25, ex: -0.4, wx: 0.1 } }),
    k(hitAt('mantisCroix'), {
      yaw: 0.06,
      ty: 0.08,
      tx: 0.14,
      y: -0.05,
      bz: 0.08,
      armA: { ...SHUT, ...aim(1.4, 1.2, 0.15) },
      armB: { ...SHUT, ex: -0.15, ...aim(1.35, 1.15, 0.15) },
    }),
    // Les lames se croisent à fond
    k(0.68, { yaw: 0.06, ty: 0.08, tx: 0.13, y: -0.05, bz: 0.07, armA: { ...SHUT, inw: 1.0, ...aim(1.35, 1.1, 0.3, 0.6) }, armB: { ...SHUT, inw: 1.0, ...aim(1.3, 1.05, 0.3, 0.6) } }),
    k(0.86, { ty: 0.03, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Lap sao : la main avant saisit la garde adverse et la tire vers le bas, la lame arrière pique dans l'ouverture.
  mantisCrochet: [
    START,
    k(0.16, { yaw: 0.06, ty: 0.08, armA: { ...MAN, ...aim(1.45, 1.2, 0, 0.6) }, armB: CHAMBER }),
    // La main se pose sur la garde adverse, bras tendu
    k(0.3, { yaw: 0.1, ty: 0.12, tx: 0.08, bz: 0.03, armA: { ...MAN, ex: -0.1, ...aim(1.45) }, armB: CHAMBER }),
    k(hitAt('mantisCrochet'), {
      yaw: -0.2,
      ty: -0.25,
      tx: 0.14,
      y: -0.04,
      bz: 0.06,
      armA: LAP,
      armB: { ...THRUST, ...aim(1.45) },
    }),
    k(0.64, { yaw: -0.16, ty: -0.2, tx: 0.12, y: -0.04, bz: 0.05, armA: LAP, armB: { ...THRUST, ex: -0.25, ...aim(1.45, 1.15, 0, 0.6) } }),
    k(0.84, { yaw: -0.04, ty: -0.05, armA: WU, armB: CHAMBER }),
    END,
  ],

  // Envol : il se ramasse, ailes ouvertes, bondit genoux repliés, et abat les deux lames à la réception.
  mantisEnvol: [
    START,
    k(0.14, { y: -0.06, tx: 0.2, cx: 0.08, yaw: -0.6, legA: { hx: 0.25, hz: 0.14, knee: 0.9, plant: 1 }, legB: { hx: -0.45, hz: 0.14, knee: 0.9, plant: 1 }, armA: WING, armB: WING }),
    // Sommet du bond : genoux au corps, lames dressées derrière la tête
    k(0.36, {
      y: 0.55,
      tx: -0.3,
      cx: -0.12,
      hx: -0.1,
      yaw: -0.3,
      legA: { hx: -0.6, hz: 0.1, knee: 1.5, ank: 0.4 },
      legB: { hx: -1.2, hz: 0.1, knee: 1.9, ank: 0.4 },
      armA: { sx: -2.9, inw: -0.25, ex: -1.3, wx: 0.9 },
      armB: { sx: -2.9, inw: -0.25, ex: -1.3, wx: 0.9 },
    }),
    k(0.46, {
      y: 0.4,
      tx: -0.05,
      yaw: -0.2,
      legA: { hx: -0.3, hz: 0.1, knee: 1.0, ank: 0.4 },
      legB: { hx: -1.0, hz: 0.1, knee: 1.4, ank: 0.4 },
      armA: { sx: -2.5, inw: 0.1, ex: -0.9, wx: 0.9, ...aim(1.6, 1.1, 0, 0.4) },
      armB: { sx: -2.5, inw: 0.1, ex: -0.9, wx: 0.9 },
    }),
    // Réception en fente : les deux lames s'abattent sur la cible
    k(hitAt('mantisEnvol'), {
      y: -0.06,
      tx: 0.32,
      cx: 0.16,
      hx: 0.12,
      bz: 0.1,
      yaw: -0.3,
      legA: { hx: 0.6, hz: 0.12, knee: 0.5, ank: 0.3, plant: 1 },
      legB: { hx: -0.8, hz: 0.1, knee: 0.9, plant: 1 },
      armA: { sx: -1.2, inw: 0.5, ex: -0.4, wx: 0.8, ...aim(1.35, 1.2, 0.05), ap: 0.3 },
      armB: { sx: -1.2, inw: 0.5, ex: -0.4, wx: 0.8, ...aim(1.25, 1.1, 0.05), ap: 0.3 },
    }),
    k(0.72, { y: -0.08, tx: 0.3, cx: 0.12, bz: 0.08, yaw: -0.4, legA: { hx: 0.6, hz: 0.12, knee: 0.5, ank: 0.3, plant: 1 }, legB: { hx: -0.8, hz: 0.1, knee: 0.9, plant: 1 }, armA: { ...PULL, sx: -0.9 }, armB: { ...PULL, sx: -0.9 } }),
    k(0.9, { y: -0.03, tx: 0.14, yaw: -0.6, armA: RECOIL, armB: RECOIL }),
    END,
  ],

  // Rafale des papillons : trois estocs alternés en avançant, puis les deux lames ouvertes se referment en croix.
  mantisCiseaux: [
    START,
    k(0.1, { y: -0.02, armA: CHAMBER, armB: WU }),
    stab(hitAt('mantisCiseaux', 0), true, 0.04),
    stab(hitAt('mantisCiseaux', 1), false, 0.08),
    stab(hitAt('mantisCiseaux', 2), true, 0.12),
    k(0.66, { y: -0.03, tx: 0.1, bz: 0.13, armA: OPEN, armB: OPEN }),
    k(hitAt('mantisCiseaux', 3), {
      yaw: 0.06,
      ty: 0.08,
      tx: 0.15,
      y: -0.05,
      bz: 0.16,
      armA: { ...SHUT, ...aim(1.4, 1.2, 0.15) },
      armB: { ...SHUT, ex: -0.15, ...aim(1.35, 1.15, 0.15) },
    }),
    k(0.9, { tx: 0.1, y: -0.03, bz: 0.1, armA: { ...SHUT, inw: 1.0 }, armB: { ...SHUT, inw: 1.0 } }),
    END,
  ],
}
