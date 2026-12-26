/**
 * Boxe anglaise (Titan, et les poings de Flash) : jab, direct, crochet, crochet au corps, uppercut,
 * et le « Coup de Tonnerre » (overhand plongeant). Les appuis restent ceux de la garde : tout part
 * de la rotation des hanches et des épaules.
 */
import type { Key } from '../moves'
import { BACK, END, HOOK, START, STRAIGHT, aim, hitAt, k } from './util'

export const BOXE: Record<'jab' | 'cross' | 'hook' | 'bodyHook' | 'uppercut' | 'overhand', Key[]> = {
  // Jab : bras avant qui part droit, épaule engagée, sans armé.
  jab: [
    START,
    k(hitAt('jab'), { yaw: 0.25, ty: 0.32, tx: 0.15, bz: 0.04, hx: 0.08, armA: { ...STRAIGHT, ...aim(1.5) } }),
    k(0.64, { yaw: 0.12, ty: 0.14, tx: 0.1, armA: BACK }),
    END,
  ],

  // Direct du bras arrière : la hanche et l'épaule passent devant, le poids va sur la jambe avant.
  cross: [
    START,
    k(hitAt('cross') * 0.45, { yaw: -0.45, ty: -0.12, y: -0.03, armA: { sx: -0.95, inw: 0.28, ex: -2.2 } }),
    k(hitAt('cross'), { yaw: 0.52, ty: 0.55, tx: 0.24, cx: 0.08, y: -0.05, bz: 0.1, hx: 0.12, armA: { sx: -1.58, inw: 0.22, ex: -0.04, ...aim(1.5) } }),
    k(0.7, { yaw: 0.25, ty: 0.22, tx: 0.14, y: -0.03, bz: 0.04, armA: BACK }),
    END,
  ],

  // Crochet : le coude monte à l'horizontale, tout le buste pivote d'un bloc.
  hook: [
    START,
    k(hitAt('hook') * 0.45, { yaw: -0.25, ty: -0.3, y: -0.04, armA: { sx: -1.25, sy: 0.6, inw: -0.15, ex: -1.5 } }),
    k(hitAt('hook'), { yaw: 0.5, ty: 0.75, tx: 0.12, y: -0.04, hx: 0.1, armA: { ...HOOK, ...aim(1.5, 0.45, 0.06), ap: 1 } }),
    k(0.7, { yaw: 0.32, ty: 0.42, y: -0.03, armA: { sx: -1.3, sy: 0.6, inw: 0.5, ex: -2.05 } }),
    END,
  ],

  // Crochet au corps : flexion des genoux, épaule plongée, poing à l'horizontale dans les côtes.
  bodyHook: [
    START,
    k(hitAt('bodyHook') * 0.45, { yaw: -0.6, ty: -0.22, y: -0.12, tx: 0.26, armA: { sx: -0.15, sy: 0.5, inw: -0.15, ex: -1.6 } }),
    k(hitAt('bodyHook'), { yaw: 0.55, ty: 0.6, y: -0.16, tx: 0.36, tz: 0.14, hx: 0.16, bz: 0.06, armA: { sx: -0.92, sy: 1.2, inw: 0.5, ex: -1.5, ...aim(1.1, 0.45, 0.05), ap: 0.8 } }),
    k(0.72, { yaw: 0.35, ty: 0.35, y: -0.1, tx: 0.24, armA: { sx: -0.9, sy: 0.6, inw: 0.45, ex: -1.9 } }),
    END,
  ],

  // Uppercut : on plie, le poing descend à la hanche, puis tout le corps remonte derrière lui.
  uppercut: [
    START,
    k(hitAt('uppercut') * 0.48, { yaw: -0.5, ty: -0.28, y: -0.15, tx: 0.3, armA: { sx: -0.25, inw: -0.05, ex: -2.05 } }),
    k(hitAt('uppercut'), { yaw: 0.45, ty: 0.5, y: 0.06, tx: -0.16, hx: -0.1, armA: { sx: -2.45, inw: 0.3, ex: -0.95, ...aim(1.5, 0.42) } }),
    k(0.62, { yaw: 0.5, ty: 0.55, y: 0.03, tx: -0.2, hx: -0.12, armA: { sx: -2.8, inw: 0.3, ex: -0.7, ...aim(1.75, 0.38) } }),
    k(0.85, { yaw: 0.15, ty: 0.15, y: -0.03, armA: BACK }),
    END,
  ],

  // Coup de Tonnerre : grand armé derrière l'oreille, bond en avant, poing qui s'abat de haut en bas.
  overhand: [
    START,
    k(0.18, {
      yaw: -0.75,
      ty: -0.45,
      y: -0.1,
      tx: 0.1,
      armA: { sx: 0.45, inw: -0.5, ex: -1.6 },
      armB: { sx: -1.5, inw: 0.1, ex: -0.3 },
    }),
    k(0.36, {
      yaw: -0.3,
      ty: -0.2,
      y: 0.1,
      tx: 0.05,
      armA: { sx: -2.6, inw: -0.3, ex: -1.3 },
      armB: { sx: -1.3, inw: 0.2, ex: -0.8 },
      legA: { hx: 0.4, hz: 0.06, knee: 0.5 },
      legB: { hx: -0.6, hz: 0.06, knee: 0.9 },
    }),
    k(hitAt('overhand'), {
      yaw: 0.7,
      ty: 0.75,
      y: -0.1,
      tx: 0.55,
      cx: 0.15,
      hx: 0.15,
      armA: { sx: -1.35, inw: 0.35, ex: -0.22, ...aim(1.5, 0.85), ap: 0.9 },
      legA: { hx: 0.55, hz: 0.06, knee: 0.5, ank: 0.5, plant: 1 },
      legB: { hx: -0.7, hz: 0.06, knee: 0.9, plant: 1 },
    }),
    k(0.72, {
      yaw: 0.75,
      ty: 0.8,
      y: -0.14,
      tx: 0.6,
      cx: 0.18,
      hx: 0.15,
      armA: { sx: -1.0, inw: 0.4, ex: -0.3, ...aim(1.1, 0.8), ap: 0.6 },
      legA: { hx: 0.55, hz: 0.06, knee: 0.5, ank: 0.5, plant: 1 },
      legB: { hx: -0.7, hz: 0.06, knee: 0.9, plant: 1 },
    }),
    k(0.9, { yaw: 0.2, ty: 0.2, y: -0.05, tx: 0.2, armA: BACK }),
    END,
  ],
}

/** Repli de Titan (chargement du modèle, patin d'entraînement) : ses coups sont des captures (look.moveClips). */
export const TITAN: Record<'titanJab' | 'titanCross' | 'titanHook' | 'titanBody' | 'titanUppercut' | 'titanThunder', Key[]> = {
  titanJab: BOXE.jab,
  titanCross: BOXE.cross,
  titanHook: BOXE.hook,
  titanBody: BOXE.bodyHook,
  titanUppercut: BOXE.uppercut,
  titanThunder: BOXE.overhand,
}
