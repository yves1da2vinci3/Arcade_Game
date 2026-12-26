/**
 * Kickboxing (Flash) : clips de poses joués en repli pendant le chargement de son modèle, dont les coups sont des
 * captures (look.moveClips). Low kick, superman punch et rafale sont écrits ici ; les autres reprennent la boxe et le
 * circulaire haut du taekwondo, calés sur les impacts de ses captures.
 */
import type { Key } from '../moves'
import { BOXE } from './boxe'
import { TAEKWONDO } from './taekwondo'
import { BACK, END, PUSH_OFF, SET_DOWN, START, STRAIGHT, SUP, SWING, aim, hitAt, k, retime } from './util'

const COCK = { sx: -0.95, inw: 0.3, ex: -2.15 }
/** Direct visé à la tête. */
const PUNCH = { ...STRAIGHT, ...aim(1.5) }

const POSES: Record<'flashLow' | 'flashSuperman' | 'flashFlurry', Key[]> = {
  // Low kick : la jambe arrière fauche bas, tibia dans la cuisse, bras du même côté en contrepoids.
  flashLow: [
    START,
    k(0.08, { yaw: 0.12, y: -0.03, bx: 0.04, legA: PUSH_OFF(0.15), legB: SUP() }),
    k(0.2, { yaw: 0.35, y: -0.03, legA: { hx: -0.35, hz: 0.5, knee: 1.2 }, legB: SUP(), armA: { sx: -0.6, inw: 0.1, ex: -1.6 } }),
    k(0.33, { yaw: 0.7, roll: -0.1, ty: -0.22, y: -0.05, hy: -0.3, legA: { hx: -0.5, hz: 0.7, knee: 0.65, ank: 0.2, ...aim(0.45, 0.75, 0, 0.5) }, legB: SUP(0, -0.1, 0.2), armA: { sx: -0.1, inw: -0.2, ex: -1.0 } }),
    k(hitAt('flashLow'), {
      yaw: 1.0,
      roll: -0.2,
      ty: -0.4,
      y: -0.07,
      hy: -0.5,
      legA: { hx: -0.55, hz: 0.78, knee: 0.16, ank: 0.3, ...aim(0.45, 0.75) },
      legB: SUP(0, -0.1, 0.3),
      armA: SWING,
    }),
    // Le tibia traverse : la jambe poursuit son arc après l'impact
    k(0.54, { yaw: 1.1, roll: -0.18, ty: -0.42, y: -0.06, hy: -0.5, legA: { hx: -0.45, hz: 0.62, knee: 0.4, ank: 0.3, ...aim(0.45, 0.75, 0, 0.4) }, legB: SUP(0, -0.1, 0.3), armA: SWING }),
    k(0.7, { yaw: 0.65, roll: -0.08, ty: -0.25, y: -0.04, hy: -0.35, legA: { hx: -0.3, hz: 0.4, knee: 0.85 }, legB: SUP(), armA: { sx: -0.3, inw: -0.2, ex: -1.1 } }),
    k(0.86, { yaw: 0.25, ty: -0.08, hy: -0.1, legA: SET_DOWN(0.15), legB: SUP() }),
    END,
  ],

  // Superman punch : feinte de genou, ciseau (jambe lancée en arrière) qui fait décoller,
  // direct plongeant en vol, réception genoux fléchis.
  flashSuperman: [
    START,
    k(hitAt('flashSuperman') * 0.3, { y: -0.05, tx: 0.05, ty: -0.12, legA: { hx: -0.95, hz: 0, knee: 1.65 }, legB: { hx: -0.15, hz: 0, knee: 0.4 }, armA: { sx: -0.85, inw: 0.25, ex: -2.25 } }),
    k(hitAt('flashSuperman') * 0.62, {
      y: 0.12,
      tx: 0.3,
      ty: -0.25,
      hx: 0.1,
      legA: { hx: 0.6, hz: 0, knee: 0.45 },
      legB: { hx: -0.4, hz: 0, knee: 0.75 },
      armA: { sx: -0.75, inw: 0.1, ex: -2.35 },
      armB: { sx: -1.15, inw: 0.05, ex: -0.75 },
    }),
    k(hitAt('flashSuperman'), {
      y: 0.2,
      yaw: 0.25,
      tx: 0.62,
      ty: 0.6,
      hx: 0.2,
      hy: -0.4,
      legA: { hx: 0.7, hz: 0, knee: 0.35 },
      legB: { hx: -0.3, hz: 0, knee: 0.55 },
      armA: { sx: -1.78, sy: 0, inw: 0.06, ex: -0.04, ...aim(1.5) },
      armB: { sx: -0.95, inw: 0.55, ex: -2.4 },
    }),
    k(0.74, { y: -0.08, yaw: 0.15, tx: 0.32, ty: 0.3, legA: { hx: -0.25, hz: 0, knee: 0.6 }, legB: { hx: -0.3, hz: 0, knee: 0.65 }, armA: { sx: -1.35, inw: 0.1, ex: -1.1 } }),
    k(0.9, { y: -0.035, tx: 0.14 }),
    END,
  ],

  // Rafale Éclair : droite, gauche, droite, gauche à toute vitesse, puis un direct appuyé de tout le corps.
  flashFlurry: [
    START,
    k(hitAt('flashFlurry', 0), { yaw: 0.3, ty: 0.35, tx: 0.14, bz: 0.03, armA: PUNCH, armB: COCK }),
    k(hitAt('flashFlurry', 1), { yaw: -0.3, ty: -0.35, tx: 0.16, bz: 0.05, armA: COCK, armB: PUNCH }),
    k(hitAt('flashFlurry', 2), { yaw: 0.3, ty: 0.35, tx: 0.18, bz: 0.07, armA: PUNCH, armB: COCK }),
    k(hitAt('flashFlurry', 3), { yaw: -0.32, ty: -0.38, tx: 0.2, bz: 0.09, armA: COCK, armB: PUNCH }),
    k(0.55, { yaw: -0.6, ty: -0.3, tx: 0.16, y: -0.08, bz: 0.08, armA: { sx: -0.5, inw: 0, ex: -2.2 }, armB: BACK }),
    k(hitAt('flashFlurry', 4), { yaw: 0.62, ty: 0.65, tx: 0.32, cx: 0.1, y: -0.06, bz: 0.14, hx: 0.12, armA: { sx: -1.6, inw: 0.2, ex: -0.03, ...aim(1.5) } }),
    k(0.9, { yaw: 0.3, ty: 0.25, tx: 0.16, bz: 0.05, armA: BACK }),
    END,
  ],
}

export const KICKBOXING: Record<
  'flashJab' | 'flashLow' | 'flashOneTwo' | 'flashLowHeavy' | 'flashFeint' | 'flashThunder' | 'flashHigh' | 'flashHook' | 'flashSuperman' | 'flashFlurry',
  Key[]
> = {
  ...POSES,
  flashJab: BOXE.jab,
  flashOneTwo: retime(BOXE.cross, hitAt('cross'), hitAt('flashOneTwo')),
  flashLowHeavy: retime(POSES.flashLow, hitAt('flashLow'), hitAt('flashLowHeavy')),
  flashFeint: retime(BOXE.hook, hitAt('hook'), hitAt('flashFeint', 2)),
  flashThunder: retime(BOXE.overhand, hitAt('overhand'), hitAt('flashThunder', 1)),
  flashHigh: retime(TAEKWONDO.highKick, hitAt('highKick'), hitAt('flashHigh')),
  flashHook: retime(BOXE.hook, hitAt('hook'), hitAt('flashHook')),
}
