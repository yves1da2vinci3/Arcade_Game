/**
 * Muay-thaï (Kobra) : teep (coup de pied poussé), coude horizontal, coude retourné, genou en saisie,
 * middle kick (tibia dans les côtes, sans armer le genou) et la « Morsure du Cobra » (genou sauté).
 */
import type { ArmPose, Key } from '../moves'
import { END, END_TURN, PUSH_OFF, SET_DOWN, START, SUP, aim, hitAt, k } from './util'

/** Saisie de la nuque : les deux bras tendus devant, puis tirés vers soi. */
const REACH: ArmPose = { sx: -1.75, inw: 0.3, ex: -0.5 }
const PULL: ArmPose = { sx: -1.2, inw: 0.5, ex: -1.7 }

export const MUAY: Record<'teep' | 'elbow' | 'spinElbow' | 'knee' | 'midKick' | 'flyKnee', Key[]> = {
  // Teep : genou armé haut, jambe projetée talon en avant, hanches poussées, buste en arrière.
  teep: [
    START,
    k(0.08, { y: -0.03, bx: 0.04, tx: 0.04, legA: PUSH_OFF(0), legB: SUP() }),
    k(0.2, { y: -0.03, tx: -0.08, yaw: 0.12, legA: { hx: -1.35, hz: 0, knee: 2.15 }, legB: SUP(), armA: { sx: -0.85, inw: 0.3, ex: -2.2 } }),
    k(0.3, { y: -0.01, tx: -0.2, yaw: 0.2, bz: 0.04, hx: 0.06, legA: { hx: -1.45, hz: 0, knee: 1.1, ank: -0.2, ...aim(1.1, 0.9, 0, 0.5) }, legB: SUP(0, -0.1, 0.15), armA: { sx: -0.65, inw: 0.15, ex: -1.8 } }),
    k(hitAt('teep'), { y: 0.02, tx: -0.34, yaw: 0.28, bz: 0.08, hx: 0.12, legA: { hx: -1.5, hz: 0, knee: 0.04, ank: -0.3, ...aim(1.1, 0.9) }, legB: SUP(0, -0.1, 0.3), armA: { sx: -0.45, inw: 0.05, ex: -1.4 } }),
    // La poussée : hanches qui restent engagées, jambe encore tendue
    k(0.49, { y: 0.02, tx: -0.3, yaw: 0.25, bz: 0.08, hx: 0.1, legA: { hx: -1.45, hz: 0, knee: 0.3, ank: -0.3, ...aim(1.1, 0.9, 0, 0.5) }, legB: SUP(0, -0.1, 0.3), armA: { sx: -0.5, inw: 0.1, ex: -1.5 } }),
    k(0.66, { y: -0.02, tx: -0.12, yaw: 0.12, legA: { hx: -1.2, hz: 0, knee: 1.9 }, legB: SUP(), armA: { sx: -0.8, inw: 0.25, ex: -2.1 } }),
    k(0.82, { legA: { hx: -0.45, hz: 0, knee: 0.8, ank: 0.15 }, legB: SUP() }),
    k(0.93, { legA: SET_DOWN(0), legB: SUP() }),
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

  // Middle kick : pas d'armé du genou, toute la hanche tourne, jambe presque tendue, tibia dans les côtes,
  // bras du même côté jeté vers le bas, sur la pointe du pied d'appui.
  midKick: [
    START,
    k(0.08, { yaw: 0.05, y: -0.03, bx: 0.05, legA: PUSH_OFF(0.2), legB: SUP() }),
    k(0.18, { yaw: 0.2, y: -0.02, legA: { hx: 0.2, hz: 0.3, knee: 0.4 }, legB: SUP(), armA: { sx: -1.5, inw: 0.1, ex: -1.2 } }),
    k(0.32, { yaw: 0.8, roll: -0.2, ty: -0.28, hy: -0.4, y: 0.02, legA: { hx: -0.25, hz: 1.0, knee: 0.4, ank: 0.35, ...aim(1.2, 0.75, 0, 0.5) }, legB: SUP(0, -0.1, 0.35), armA: { sx: 0.1, inw: -0.3, ex: -0.6 } }),
    k(hitAt('midKick'), {
      yaw: 1.35,
      roll: -0.38,
      ty: -0.5,
      hy: -0.7,
      y: 0.04,
      legA: { hx: -0.45, hz: 1.42, knee: 0.22, ank: 0.5, ...aim(1.2, 0.75) },
      legB: SUP(0, -0.1, 0.5),
      armA: { sx: 0.9, inw: -0.5, ex: -0.15 },
    }),
    // Le tibia traverse : la hanche continue de tourner après l'impact
    k(0.55, { yaw: 1.6, roll: -0.32, ty: -0.5, hy: -0.85, y: 0.04, legA: { hx: -0.5, hz: 1.25, knee: 0.4, ank: 0.5, ...aim(1.2, 0.75, 0, 0.4) }, legB: SUP(0, -0.1, 0.45), armA: { sx: 0.8, inw: -0.5, ex: -0.25 } }),
    k(0.67, { yaw: 1.7, roll: -0.2, ty: -0.45, hy: -0.9, legA: { hx: -0.5, hz: 0.9, knee: 0.9 }, legB: SUP(0, -0.1, 0.3), armA: { sx: 0.4, inw: -0.4, ex: -0.6 } }),
    k(0.8, { yaw: 1.0, roll: -0.06, ty: -0.25, hy: -0.5, legA: { hx: -0.25, hz: 0.45, knee: 0.6 }, legB: SUP() }),
    k(0.92, { yaw: 0.35, ty: -0.08, hy: -0.15, legA: SET_DOWN(0.15), legB: SUP() }),
    END,
  ],

  // Morsure du Cobra : flexion, feinte du genou gauche qui fait décoller, puis le genou droit frappe en vol,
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
}
