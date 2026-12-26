/**
 * Boxe de la mante religieuse à mains nues (Koffi, id `mantis`). Tous ses coups sont joués par les clips de son
 * modèle (look.moveClips, livrés par le Studio 3D, projet koffi_v2) ; les poses ci-dessous ne servent que pendant le
 * chargement du modèle et dans les portraits.
 */
import type { ArmPose, Key, LegPose } from '../moves'
import { END, START, aim, hitAt, k } from './util'

/** Main armée devant le sternum, coude bas et rentré (départ de l'estoc). */
const CHAMBER: ArmPose = { sx: -0.95, inw: 0.38, ex: -1.85, wx: 0.1 }
/** Estoc : bras tendu sur la ligne centrale. */
const THRUST: ArmPose = { sx: -1.55, inw: 0.3, ex: -0.05, wx: 0.1 }
/** Main de garde (wu sao) : avant-bras dressé devant la gorge, à mi-bras. */
const WU: ArmPose = { sx: -1.4, inw: 0.3, ex: -1.25, wx: 0.1 }
/** Avant-bras à plat en travers, coude devant (coude court). */
const ELBOW: ArmPose = { sx: -1.5, sy: 0.8, inw: 0.5, ex: -2.2, wx: 0 }
/** Main levée au-dessus de la tête, coude devant (départ de la taille). */
const HIGH: ArmPose = { sx: -2.7, inw: 0.25, ex: -1.3, wx: 0.1 }
/** Mains ouvertes sur les côtés, à hauteur de poitrine (départ de la croix). */
const OPEN: ArmPose = { sx: -1.25, inw: -0.65, ex: -0.8, wx: 0.1 }
/** Mains croisées devant lui, bras tendus (ciseaux). */
const SHUT: ArmPose = { sx: -1.5, sy: 0.3, inw: 0.8, ex: -0.1, wx: 0.1 }

/** Poses de chargement des coups de pied et du crochet descendant (les clips extraits les remplacent). */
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

type MantisClip =
  | 'mantisPique'
  | 'mantisCrochet'
  | 'mantisDouble'
  | 'mantisUppercut'
  | 'mantisLow'
  | 'mantisLateral'
  | 'mantisCoude'
  | 'mantisX'
  | 'mantisFauche'
  | 'mantisDescendant'
  | 'mantisCiseaux'

export const MANTIS: Record<MantisClip, Key[]> = {
  // Pique : la main file droit sur la ligne centrale, l'épaule suit, l'autre main reste en garde.
  mantisPique: [
    START,
    k(0.16, { yaw: -0.06, ty: -0.08, y: -0.01, armA: CHAMBER, armB: WU }),
    k(hitAt('mantisPique'), { yaw: 0.18, ty: 0.22, tx: 0.12, y: -0.03, bz: 0.05, armA: { ...THRUST, ...aim(1.45) }, armB: WU }),
    // Bras encore tendu un instant, puis la main revient au sternum
    k(0.6, { yaw: 0.14, ty: 0.18, tx: 0.11, y: -0.03, bz: 0.05, armA: { ...THRUST, ex: -0.2, ...aim(1.45, 1.15, 0, 0.6) }, armB: WU }),
    k(0.82, { yaw: 0.04, ty: 0.05, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Crochet : la main monte au-dessus de la tête, puis s'abat en travers.
  mantisCrochet: [
    START,
    k(0.2, { yaw: -0.1, ty: -0.18, tx: 0.02, armA: HIGH, armB: WU }),
    k(0.33, { yaw: -0.02, ty: -0.05, tx: 0.06, armA: { sx: -2.2, inw: 0.3, ex: -0.6, wx: 0.1 }, armB: WU }),
    k(hitAt('mantisCrochet'), { yaw: 0.15, ty: 0.2, tx: 0.16, y: -0.04, bz: 0.05, armA: { ...THRUST, sx: -1.35, ...aim(1.3, 1.2, 0.05) }, armB: WU }),
    // La main traverse et finit basse, devant la hanche
    k(0.62, { yaw: 0.12, ty: 0.18, tx: 0.18, y: -0.05, bz: 0.05, armA: { sx: -0.75, inw: 0.35, ex: -0.2, wx: 0.1 }, armB: WU }),
    k(0.82, { yaw: 0.04, ty: 0.05, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Double pique : deux extensions du même bras.
  mantisDouble: [
    START,
    k(0.12, { ty: -0.08, armA: CHAMBER, armB: WU }),
    stab(hitAt('mantisDouble', 0), true, 0.04),
    k(0.4, { ty: -0.06, tx: 0.1, bz: 0.05, armA: CHAMBER, armB: WU }),
    stab(hitAt('mantisDouble', 1), true, 0.08),
    k(0.84, { ty: 0.04, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Uppercut : il s'abaisse, puis le poing monte à la verticale.
  mantisUppercut: [
    START,
    k(0.24, { yaw: -0.2, ty: -0.25, tx: 0.14, y: -0.14, armA: { sx: -0.2, inw: 0.1, ex: -1.0, wx: 0.1 }, armB: WU }),
    k(hitAt('mantisUppercut'), { yaw: 0.2, ty: 0.3, tx: 0, y: 0.03, bz: 0.08, armA: { sx: -2.2, inw: 0.25, ex: -0.9, wx: 0 }, armB: WU }),
    k(0.64, { yaw: 0.2, ty: 0.3, y: 0.02, bz: 0.08, armA: { sx: -2.3, inw: 0.25, ex: -0.9, wx: 0 }, armB: WU }),
    k(0.84, { ty: 0.05, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Low kick : genou levé, jambe arrière tendue à mi-hauteur.
  mantisLow: [
    START,
    k(0.24, { y: 0.06, bz: -0.08, tx: -0.06, legA: { hx: -1.1, hz: 0.06, knee: 1.5, ank: 0.3 }, legB: REAR_LOADED, armA: PULL, armB: WU }),
    k(hitAt('mantisLow'), { y: 0.06, bz: -0.04, tx: -0.12, legA: { hx: -1.0, hz: 0.04, knee: 0.1, ank: -0.2, ...aim(0.35, 1.05) }, legB: REAR_LOADED, armA: PULL, armB: WU }),
    k(0.58, { y: 0.06, bz: -0.05, tx: -0.1, legA: { hx: -1.0, hz: 0.04, knee: 0.25, ank: -0.1 }, legB: REAR_LOADED, armA: PULL, armB: WU }),
    k(0.82, { y: 0.02, legA: { hx: -0.6, hz: 0.1, knee: 0.6, g: 0.5 }, legB: { ...REAR_LOADED, g: 0.5 }, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Pied latéral : genou haut, jambe avant tendue à hauteur de tête.
  mantisLateral: [
    START,
    k(0.06, { y: 0.06, bz: -0.08, tx: 0, legA: { hx: -0.5, hz: 0.1, knee: 0.7, ank: 0.4 }, legB: REAR_LOADED, armA: RECOIL, armB: RECOIL }),
    // Armé tenu : genou haut
    k(0.14, { y: 0.14, bz: -0.14, tx: -0.12, cx: -0.04, legA: { hx: -1.45, hz: 0.06, knee: 1.9, ank: 0.3 }, legB: REAR_LOADED, armA: RAISED, armB: { ...RAISED, sx: -2.3 } }),
    k(0.2, { y: 0.15, bz: -0.14, tx: -0.16, cx: -0.05, legA: { hx: -1.5, hz: 0.06, knee: 1.7, ank: 0.2, ...aim(0.5, 1.0, 0, 0.3) }, legB: REAR_LOADED, armA: RAISED, armB: { ...RAISED, sx: -2.3 } }),
    k(hitAt('mantisLateral'), {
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

  // Coude : l'avant-bras passe à plat devant lui.
  mantisCoude: [
    START,
    k(0.2, { yaw: -0.2, ty: -0.2, armA: { sx: -1.1, inw: -0.5, ex: -1.9, wx: 0.1 }, armB: WU }),
    k(hitAt('mantisCoude'), { yaw: 0.3, ty: 0.35, tx: 0.12, bz: 0.08, armA: ELBOW, armB: WU }),
    k(0.6, { yaw: 0.3, ty: 0.35, tx: 0.12, bz: 0.08, armA: ELBOW, armB: WU }),
    k(0.82, { yaw: 0.06, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Ciseaux : les bras s'ouvrent, puis se croisent devant lui.
  mantisX: [
    START,
    k(0.2, { y: -0.01, ty: -0.08, armA: OPEN, armB: OPEN }),
    k(0.28, { y: -0.03, tx: 0.08, bz: 0.03, armA: { sx: -1.4, inw: -0.25, ex: -0.4, wx: 0.1 }, armB: { sx: -1.4, inw: -0.25, ex: -0.4, wx: 0.1 } }),
    k(hitAt('mantisX'), {
      yaw: 0.06,
      ty: 0.08,
      tx: 0.14,
      y: -0.05,
      bz: 0.08,
      armA: { ...SHUT, ...aim(1.4, 1.2, 0.15) },
      armB: { ...SHUT, ex: -0.15, ...aim(1.35, 1.15, 0.15) },
    }),
    // Les mains se croisent à fond
    k(0.68, { yaw: 0.06, ty: 0.08, tx: 0.13, y: -0.05, bz: 0.07, armA: { ...SHUT, inw: 1.0, ...aim(1.35, 1.1, 0.3, 0.6) }, armB: { ...SHUT, inw: 1.0, ...aim(1.3, 1.05, 0.3, 0.6) } }),
    k(0.86, { ty: 0.03, armA: CHAMBER, armB: WU }),
    END,
  ],

  // Balayage : il plonge, bras ouverts, puis le pied arrière passe au ras du sol et fauche la jambe adverse.
  mantisFauche: [
    START,
    k(0.24, { y: -0.3, tx: 0.5, cx: 0.15, yaw: 0.1, legA: { hx: -0.9, hz: 0.45, knee: 1.5, plant: 1 }, legB: { hx: -0.5, hz: 0.5, knee: 1.1, plant: 1 }, armA: WING, armB: WING }),
    k(0.4, { y: -0.14, tx: 0.2, legA: { hx: -0.5, hz: 0.2, knee: 1.0, plant: 1 }, legB: { hx: -0.7, hz: 0.1, knee: 1.3, ank: 0.2 }, armA: WING, armB: WING }),
    k(hitAt('mantisFauche'), { y: -0.1, tx: 0.05, legA: { hx: -0.5, hz: 0.2, knee: 0.9, plant: 1 }, legB: { hx: -0.8, hz: 0.04, knee: 0.15, ank: -0.1, ...aim(0.25, 1.0) }, armA: WING, armB: WING }),
    k(0.78, { y: -0.04, tx: 0.06, legA: { hx: -0.4, hz: 0.15, knee: 0.7, plant: 1 }, legB: { hx: -0.6, hz: 0.1, knee: 0.7, g: 0.5 }, armA: WU, armB: CHAMBER }),
    END,
  ],

  // Crochet descendant : il bondit genoux repliés, et abat la main à la réception.
  mantisDescendant: [
    START,
    k(0.14, { y: -0.06, tx: 0.2, cx: 0.08, yaw: -0.6, legA: { hx: 0.25, hz: 0.14, knee: 0.9, plant: 1 }, legB: { hx: -0.45, hz: 0.14, knee: 0.9, plant: 1 }, armA: WING, armB: WING }),
    // Sommet du bond : genoux au corps, mains dressées derrière la tête
    k(0.32, {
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
    // Réception en fente : les deux mains s'abattent sur la cible
    k(hitAt('mantisDescendant'), {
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

  // Rafale (spéciale) : trois frappes alternées en avançant, puis les deux mains se referment en croix.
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
