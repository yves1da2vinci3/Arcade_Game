/**
 * Muay-thaï (Kobra) : teep (coup de pied poussé), coude horizontal (Sok Tat), coude retourné (Sok Klap),
 * coude descendant (Sok Sab), genou en saisie, clinch à deux genoux, middle kick (tibia dans les côtes,
 * sans armer le genou), genou sauté, et la « Fureur du Cobra » (low kick, genou sauté, coude plongeant).
 */
import type { ArmPose, Key } from '../moves'
import { END, END_TURN, PUSH_OFF, SET_DOWN, START, SUP, SWING, aim, hitAt, k } from './util'

/** Saisie de la nuque : les deux bras tendus devant, puis tirés vers soi. */
const REACH: ArmPose = { sx: -1.75, inw: 0.3, ex: -0.5 }
const PULL: ArmPose = { sx: -1.2, inw: 0.5, ex: -1.7 }

/** Coude armé au-dessus de la tête : humérus levé, avant-bras replié, gant derrière l'oreille. */
const ELBOW_UP: ArmPose = { sx: -2.85, inw: 0.25, ex: -2.55 }
/** Coude abattu : humérus ramené devant le buste, pointe du coude vers le bas, sur la cible. */
const ELBOW_DOWN: ArmPose = { sx: -1.35, inw: 0.45, ex: -2.5 }

export const MUAY: Record<'teep' | 'elbow' | 'spinElbow' | 'knee' | 'midKick' | 'flyKnee' | 'downElbow' | 'clinchKnee' | 'venomStrike', Key[]> = {
  // Teep : charge en arrière, genou armé tenu, puis poussée talon en avant.
  teep: [
    START,
    k(0.08, { y: -0.07, bx: 0.04, tx: 0.12, bz: -0.02, legA: PUSH_OFF(0), legB: SUP(), armA: { sx: -0.95, inw: 0.3, ex: -2.3 } }),
    k(0.16, { y: -0.05, tx: 0.06, yaw: 0.05, legA: { hx: -0.7, hz: 0, knee: 1.5 }, legB: SUP(), armA: { sx: -0.9, inw: 0.3, ex: -2.25 } }),
    k(0.28, { y: -0.04, tx: 0, yaw: 0.1, legA: { hx: -1.3, hz: 0, knee: 2.15 }, legB: SUP(), armA: { sx: -0.85, inw: 0.28, ex: -2.2 } }),
    k(0.38, { y: -0.035, tx: -0.04, yaw: 0.12, legA: { hx: -1.35, hz: 0, knee: 2.1 }, legB: SUP(0, -0.1, 0.1), armA: { sx: -0.8, inw: 0.25, ex: -2.1 } }),
    k(0.46, { y: -0.015, tx: -0.16, yaw: 0.18, bz: 0.03, hx: 0.04, legA: { hx: -1.42, hz: 0, knee: 1.35, ank: -0.1, ...aim(1.1, 0.9, 0, 0.25) }, legB: SUP(0, -0.1, 0.15), armA: { sx: -0.7, inw: 0.18, ex: -1.9 } }),
    k(0.5, { y: 0, tx: -0.24, yaw: 0.22, bz: 0.05, hx: 0.08, legA: { hx: -1.46, hz: 0, knee: 0.7, ank: -0.22, ...aim(1.1, 0.9, 0, 0.55) }, legB: SUP(0, -0.1, 0.22), armA: { sx: -0.55, inw: 0.1, ex: -1.6 } }),
    k(0.53, { y: 0.01, tx: -0.3, yaw: 0.26, bz: 0.07, hx: 0.1, legA: { hx: -1.48, hz: 0, knee: 0.28, ank: -0.28, ...aim(1.1, 0.9, 0, 0.85) }, legB: SUP(0, -0.1, 0.28), armA: { sx: -0.48, inw: 0.06, ex: -1.45 } }),
    k(hitAt('teep'), { y: 0.015, tx: -0.34, yaw: 0.28, bz: 0.08, hx: 0.12, legA: { hx: -1.5, hz: 0, knee: 0.04, ank: -0.3, ...aim(1.1, 0.9) }, legB: SUP(0, -0.1, 0.3), armA: { sx: -0.45, inw: 0.05, ex: -1.4 } }),
    k(0.62, { y: 0.015, tx: -0.32, yaw: 0.26, bz: 0.08, hx: 0.1, legA: { hx: -1.48, hz: 0, knee: 0.15, ank: -0.3, ...aim(1.1, 0.9, 0, 0.85) }, legB: SUP(0, -0.1, 0.3), armA: { sx: -0.48, inw: 0.08, ex: -1.45 } }),
    k(0.72, { y: -0.01, tx: -0.2, yaw: 0.18, bz: 0.04, hx: 0.06, legA: { hx: -1.35, hz: 0, knee: 0.9, ank: -0.15, ...aim(1.1, 0.9, 0, 0.35) }, legB: SUP(0, -0.1, 0.18), armA: { sx: -0.65, inw: 0.15, ex: -1.8 } }),
    k(0.82, { y: -0.03, tx: -0.08, yaw: 0.1, legA: { hx: -1.1, hz: 0, knee: 1.7 }, legB: SUP(), armA: { sx: -0.85, inw: 0.25, ex: -2.15 } }),
    k(0.92, { legA: { hx: -0.4, hz: 0, knee: 0.7, ank: 0.1 }, legB: SUP() }),
    k(0.97, { legA: SET_DOWN(0), legB: SUP() }),
    END,
  ],

  // Coude horizontal : armé (buste tourné à l'opposé), puis rotation explosive du buste,
  // bras à l'horizontale, avant-bras replié serré, menton rentré.
  elbow: [
    START,
    k(hitAt('elbow') * 0.5, { y: -0.03, yaw: -0.3, ty: -0.3, armA: { sx: -1.45, sy: 1.1, inw: -0.15, ex: -2.35 } }),
    k(hitAt('elbow'), {
      y: -0.05,
      yaw: 0.3,
      tx: 0.28,
      ty: 0.85,
      hx: 0.25,
      bz: 0.06,
      // Humérus horizontal, avant-bras replié à plat devant le buste : pointe du coude vers la cible
      armA: { sx: -1.78, sy: 1.55, inw: 0.05, ex: -2.55 },
    }),
    k(0.64, { y: -0.035, yaw: 0.2, tx: 0.2, ty: 0.6, hx: 0.15, armA: { sx: -1.5, sy: 1.35, inw: 0.05, ex: -2.45 } }),
    END,
  ],

  // Coude retourné : tour complet, le coude arrive par derrière, bras replié à l'horizontale.
  spinElbow: [
    START,
    k(0.2, { yaw: -1.3, ty: -0.5, y: -0.04, legA: { hx: 0.1, hz: 0.25, knee: 0.4 }, legB: SUP(), armA: { sx: -1.5, sy: 0.3, inw: -0.6, ex: -2.4 } }),
    k(0.38, { yaw: -2.7, ty: -0.5, hy: -1.2, y: -0.03, legA: { hx: 0.15, hz: 0.3, knee: 0.45 }, legB: SUP(), armA: { sx: -1.55, inw: -1.4, ex: -2.4 } }),
    k(hitAt('spinElbow'), {
      yaw: -3.75,
      ty: -0.5,
      tx: -0.05,
      hy: -1.25,
      y: -0.04,
      legA: { hx: -0.1, hz: 0.3, knee: 0.35, plant: 1 },
      legB: SUP(),
      armA: { sx: -1.6, inw: -1.95, ex: -2.3 },
    }),
    k(0.72, { yaw: -5.0, ty: -0.25, hy: -0.5, legA: { hx: 0.05, hz: 0.2, knee: 0.4 }, legB: SUP(), armA: { sx: -1.4, inw: -0.6, ex: -2.2 } }),
    k(0.9, { yaw: -6.0, legB: SUP() }),
    END_TURN(-1),
  ],

  // Genou : les deux mains saisissent la nuque, on tire vers soi et le genou monte, hanches en avant.
  knee: [
    START,
    k(hitAt('knee') * 0.45, { tx: 0.1, y: -0.02, legA: { hx: 0.3, hz: 0.05, knee: 0.6 }, legB: SUP(), armA: REACH, armB: REACH }),
    k(hitAt('knee'), {
      tx: -0.3,
      y: 0.05,
      bz: 0.16,
      hx: 0.2,
      legA: { hx: -1.75, hz: 0.05, knee: 2.3, ank: 0.6 },
      legB: SUP(0.15, -0.1, 0.45),
      armA: PULL,
      armB: PULL,
    }),
    k(0.53, { tx: -0.26, y: 0.04, bz: 0.14, hx: 0.18, legA: { hx: -1.6, hz: 0.05, knee: 2.25, ank: 0.55 }, legB: SUP(0.12, -0.1, 0.4), armA: PULL, armB: PULL }),
    k(0.68, { tx: -0.15, y: 0.02, bz: 0.08, legA: { hx: -1.15, hz: 0.05, knee: 1.9 }, legB: SUP(), armA: PULL, armB: PULL }),
    k(0.84, { legA: { hx: -0.4, hz: 0.05, knee: 0.75 }, legB: SUP() }),
    k(0.93, { legA: SET_DOWN(0.05), legB: SUP() }),
    END,
  ],

  // Middle kick : charge opposée, hanche qui charge, puis tibia dans les côtes.
  midKick: [
    START,
    k(0.06, { yaw: -0.08, y: -0.05, bx: 0.04, tx: 0.04, legA: { hx: 0.06, hz: 0.15, knee: 0.35, ank: 0.25 }, legB: SUP(), armA: { sx: -1.35, inw: 0.12, ex: -1.5 } }),
    k(0.14, { yaw: 0.05, y: -0.05, legA: PUSH_OFF(0.2), legB: SUP(), armA: { sx: -1.4, inw: 0.1, ex: -1.35 } }),
    k(0.24, { yaw: 0.25, y: -0.03, roll: -0.05, ty: -0.08, hy: -0.12, legA: { hx: 0.1, hz: 0.4, knee: 0.4 }, legB: SUP(), armA: { sx: -1.0, inw: 0, ex: -1.0 } }),
    k(0.34, { yaw: 0.5, roll: -0.1, ty: -0.15, hy: -0.22, y: -0.02, legA: { hx: 0, hz: 0.65, knee: 0.4 }, legB: SUP(0, -0.1, 0.2), armA: { sx: -0.5, inw: -0.1, ex: -0.8 } }),
    k(0.42, { yaw: 0.7, roll: -0.16, ty: -0.22, hy: -0.32, y: -0.01, legA: { hx: -0.1, hz: 0.85, knee: 0.4 }, legB: SUP(0, -0.1, 0.25), armA: { sx: -0.15, inw: -0.2, ex: -0.7 } }),
    k(0.48, { yaw: 0.95, roll: -0.25, ty: -0.35, hy: -0.48, y: 0.01, legA: { hx: -0.28, hz: 1.1, knee: 0.35, ank: 0.4, ...aim(1.2, 0.75, 0, 0.25) }, legB: SUP(0, -0.1, 0.35), armA: { sx: 0.3, inw: -0.35, ex: -0.4 } }),
    k(0.52, { yaw: 1.18, roll: -0.32, ty: -0.45, hy: -0.6, y: 0.02, legA: { hx: -0.4, hz: 1.3, knee: 0.28, ank: 0.48, ...aim(1.2, 0.75, 0, 0.55) }, legB: SUP(0, -0.1, 0.42), armA: { sx: 0.65, inw: -0.45, ex: -0.25 } }),
    k(hitAt('midKick'), {
      yaw: 1.35,
      roll: -0.38,
      ty: -0.5,
      hy: -0.7,
      y: 0.03,
      legA: { hx: -0.45, hz: 1.42, knee: 0.22, ank: 0.5, ...aim(1.2, 0.75) },
      legB: SUP(0, -0.1, 0.5),
      armA: { sx: 0.9, inw: -0.5, ex: -0.15 },
    }),
    k(0.62, { yaw: 1.5, roll: -0.36, ty: -0.5, hy: -0.78, y: 0.03, legA: { hx: -0.48, hz: 1.35, knee: 0.28, ank: 0.5, ...aim(1.2, 0.75, 0, 0.85) }, legB: SUP(0, -0.1, 0.48), armA: { sx: 0.85, inw: -0.5, ex: -0.2 } }),
    k(0.72, { yaw: 1.55, roll: -0.25, ty: -0.45, hy: -0.8, legA: { hx: -0.45, hz: 1.05, knee: 0.6, ...aim(1.2, 0.75, 0, 0.35) }, legB: SUP(0, -0.1, 0.3), armA: { sx: 0.45, inw: -0.4, ex: -0.5 } }),
    k(0.84, { yaw: 0.9, roll: -0.08, ty: -0.22, hy: -0.4, legA: { hx: -0.25, hz: 0.5, knee: 0.65 }, legB: SUP() }),
    k(0.94, { yaw: 0.28, ty: -0.06, hy: -0.1, legA: SET_DOWN(0.15), legB: SUP() }),
    END,
  ],

  // Genou sauté (Khao Loi) : flexion, feinte du genou gauche qui fait décoller, puis le genou droit frappe en vol,
  // les deux mains tirant la tête vers lui.
  flyKnee: [
    START,
    k(0.15, { y: -0.15, tx: 0.2 }),
    k(0.34, { y: 0.15, tx: 0.05, legA: { hx: 0.3, hz: 0.05, knee: 0.4 }, legB: { hx: -1.2, hz: 0.05, knee: 1.9 }, armA: REACH, armB: REACH }),
    k(hitAt('flyKnee'), {
      y: 0.32,
      tx: -0.25,
      bz: 0.12,
      hx: 0.2,
      legA: { hx: -1.8, hz: 0.05, knee: 2.4, ank: 0.6 },
      legB: { hx: 0.5, hz: 0.05, knee: 0.7, ank: 0.5 },
      armA: PULL,
      armB: PULL,
    }),
    k(0.76, { y: 0.04, tx: 0, legA: { hx: -0.9, hz: 0.05, knee: 1.4 }, legB: { hx: 0.1, hz: 0.05, knee: 0.3, plant: 1 }, armA: PULL, armB: PULL }),
    k(0.9, { y: -0.1, tx: 0.14 }),
    END,
  ],

  // Coude descendant (Sok Sab) : le coude monte au-dessus de la tête, appui sur la pointe des pieds,
  // puis il s'abat sur le front adverse, buste plongé, poids lâché.
  downElbow: [
    START,
    k(hitAt('downElbow') * 0.55, { y: 0.05, tx: -0.05, yaw: -0.15, ty: -0.2, legB: SUP(0, -0.1, 0.35), armA: ELBOW_UP }),
    k(hitAt('downElbow'), { y: -0.1, tx: 0.32, yaw: 0.2, ty: 0.25, hx: 0.25, bz: 0.08, legB: SUP(0, -0.1, 0.1), armA: ELBOW_DOWN }),
    k(0.66, { y: -0.07, tx: 0.24, yaw: 0.15, ty: 0.18, hx: 0.18, bz: 0.06, armA: { sx: -1.25, inw: 0.4, ex: -2.4 } }),
    END,
  ],

  // Clinch du Cobra : les deux mains verrouillent la nuque (plam), tirent la tête vers le bas,
  // genou droit dans le ventre, puis genou gauche, sans lâcher la saisie.
  clinchKnee: [
    START,
    k(0.14, { tx: 0.12, y: -0.02, bz: 0.06, legA: { hx: 0.25, hz: 0.05, knee: 0.55 }, legB: SUP(), armA: REACH, armB: REACH }),
    k(hitAt('clinchKnee', 0), {
      tx: -0.28,
      y: 0.05,
      bz: 0.16,
      hx: 0.2,
      legA: { hx: -1.7, hz: 0.05, knee: 2.3, ank: 0.6 },
      legB: SUP(0.12, -0.1, 0.45),
      armA: PULL,
      armB: PULL,
    }),
    k(0.5, { tx: -0.1, y: 0, bz: 0.1, hx: 0.12, legA: { hx: -0.2, hz: 0.05, knee: 0.5, plant: 1 }, legB: { hx: 0.25, hz: 0.05, knee: 0.6 }, armA: PULL, armB: PULL }),
    k(hitAt('clinchKnee', 1), {
      tx: -0.3,
      y: 0.05,
      bz: 0.16,
      hx: 0.2,
      legA: SUP(-0.12, -0.1, 0.45),
      legB: { hx: -1.7, hz: 0.05, knee: 2.3, ank: 0.6 },
      armA: PULL,
      armB: PULL,
    }),
    k(0.82, { tx: -0.12, y: 0.02, bz: 0.08, legA: SUP(), legB: { hx: -0.8, hz: 0.05, knee: 1.5 }, armA: PULL, armB: PULL }),
    k(0.93, { legB: SET_DOWN(0.05), legA: SUP() }),
    END,
  ],

  // Fureur du Cobra : low kick qui casse l'appui (sans faire tomber), genou sauté au menton
  // dans la foulée, puis coude plongeant à la réception.
  venomStrike: [
    START,
    k(0.06, { yaw: 0.12, y: -0.04, bx: 0.04, legA: PUSH_OFF(0.15), legB: SUP() }),
    k(0.14, { yaw: 0.6, roll: -0.1, ty: -0.2, y: -0.05, hy: -0.3, legA: { hx: -0.5, hz: 0.7, knee: 0.65, ank: 0.2, ...aim(0.45, 0.75, 0, 0.5) }, legB: SUP(0, -0.1, 0.2), armA: { sx: -0.1, inw: -0.2, ex: -1.0 } }),
    k(hitAt('venomStrike', 0), {
      yaw: 0.95,
      roll: -0.2,
      ty: -0.4,
      y: -0.07,
      hy: -0.5,
      legA: { hx: -0.55, hz: 0.78, knee: 0.16, ank: 0.3, ...aim(0.45, 0.75) },
      legB: SUP(0, -0.1, 0.3),
      armA: SWING,
    }),
    k(0.3, { yaw: 0.4, ty: -0.15, y: -0.06, hy: -0.15, legA: { hx: -0.3, hz: 0.3, knee: 0.9 }, legB: SUP(), armA: { sx: -0.6, inw: 0.1, ex: -1.4 } }),
    // Appel : pied droit reposé, flexion, les mains partent vers la nuque
    k(0.37, { y: -0.15, tx: 0.2, legA: SET_DOWN(0.1), legB: SUP(), armA: REACH, armB: REACH }),
    k(0.45, { y: 0.15, tx: 0.05, legA: { hx: 0.3, hz: 0.05, knee: 0.4 }, legB: { hx: -1.2, hz: 0.05, knee: 1.9 }, armA: REACH, armB: REACH }),
    k(hitAt('venomStrike', 1), {
      y: 0.32,
      tx: -0.25,
      bz: 0.12,
      hx: 0.2,
      legA: { hx: -1.8, hz: 0.05, knee: 2.4, ank: 0.6 },
      legB: { hx: 0.5, hz: 0.05, knee: 0.7, ank: 0.5 },
      armA: PULL,
      armB: PULL,
    }),
    // Réception : le coude droit monte pendant que le genou redescend
    k(0.64, { y: 0.12, tx: -0.05, yaw: -0.15, ty: -0.2, legA: { hx: -0.8, hz: 0.05, knee: 1.3 }, legB: { hx: 0.1, hz: 0.05, knee: 0.4 }, armA: ELBOW_UP, armB: PULL }),
    k(hitAt('venomStrike', 2), {
      y: -0.14,
      tx: 0.36,
      yaw: 0.2,
      ty: 0.25,
      hx: 0.25,
      bz: 0.1,
      legA: { hx: -0.35, hz: 0.05, knee: 0.7, plant: 1 },
      legB: SUP(0, -0.1, 0.2),
      armA: ELBOW_DOWN,
      armB: { sx: -1.1, inw: 0.3, ex: -1.8 },
    }),
    k(0.88, { y: -0.1, tx: 0.24, yaw: 0.12, ty: 0.15, hx: 0.15, legA: SET_DOWN(0.1), legB: SUP(), armA: { sx: -1.25, inw: 0.4, ex: -2.4 } }),
    END,
  ],
}
