/**
 * Taekwondo (Nova) : tout se joue aux jambes. Coup de pied avant fouetté, circulaire, circulaire haut,
 * latéral, marteau (jambe levée à la verticale qui retombe), retourné, et le « Pas de Comète »
 * (circulaire, puis retourné sauté de l'autre jambe dans le même tour).
 * Les bras restent dans la garde basse du style.
 */
import type { Key } from '../moves'
import { END, END_TURN, START, SUP, SWING, aim, hitAt, k } from './util'

export const TAEKWONDO: Record<'snapKick' | 'roundKick' | 'highKick' | 'sideKick' | 'axeKick' | 'backKick' | 'tornado', Key[]> = {
  // Coup de pied avant fouetté : genou armé haut, la jambe claque et revient aussi vite.
  snapKick: [
    START,
    k(hitAt('snapKick') * 0.5, { tx: 0.02, legA: { hx: -1.3, hz: 0, knee: 2.0 }, legB: SUP() }),
    k(hitAt('snapKick'), { yaw: 0.15, tx: -0.14, y: 0.02, legA: { hx: -1.5, hz: 0, knee: 0.04, ank: 0.5, ...aim(1.15, 0.85) }, legB: SUP(0, -0.1, 0.3), armA: { sx: -0.2, inw: -0.2, ex: -0.7 } }),
    k(0.64, { tx: -0.04, legA: { hx: -1.2, hz: 0, knee: 1.85 }, legB: SUP() }),
    k(0.86, { legA: { hx: -0.3, hz: 0, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Circulaire au corps : genou armé sur le côté, pivot du pied d'appui, le cou-de-pied fouette.
  roundKick: [
    START,
    k(hitAt('roundKick') * 0.45, { yaw: 0.5, roll: -0.1, legA: { hx: -0.9, hz: 0.8, knee: 2.0 }, legB: SUP() }),
    k(hitAt('roundKick'), {
      yaw: 1.15,
      roll: -0.32,
      ty: -0.42,
      hy: -0.6,
      y: 0.02,
      legA: { hx: -0.6, hz: 1.35, knee: 0.05, ank: 0.5, ...aim(1.2, 0.8) },
      legB: SUP(0, -0.1, 0.35),
      armA: SWING,
    }),
    k(0.67, { yaw: 1.2, roll: -0.2, ty: -0.4, hy: -0.65, legA: { hx: -0.6, hz: 1.0, knee: 1.6 }, legB: SUP(), armA: { sx: 0.1, inw: -0.3, ex: -0.9 } }),
    k(0.87, { yaw: 0.5, ty: -0.15, hy: -0.25, legA: { hx: -0.2, hz: 0.25, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Circulaire haut : hanches retournées, jambe claquée tendue à hauteur de tête, buste incliné à l'opposé.
  highKick: [
    START,
    k(hitAt('highKick') * 0.45, { y: 0.01, yaw: 0.45, roll: -0.12, ty: -0.15, hy: -0.3, legA: { hx: -0.8, hz: 0.95, knee: 2.05 }, legB: SUP(), armA: { sx: -0.4, inw: -0.1, ex: -1.5 } }),
    k(hitAt('highKick'), {
      y: 0.06,
      yaw: 1.2,
      roll: -0.58,
      tx: -0.08,
      ty: -0.55,
      tz: -0.12,
      hy: -0.6,
      hx: 0.1,
      legA: { hx: -0.75, hz: 1.75, knee: 0.06, ank: 0.5, ...aim(1.8, 0.65) },
      legB: SUP(0, -0.1, 0.4),
      armA: { sx: 0.55, inw: -0.55, ex: -0.35 },
    }),
    k(0.7, { y: 0.02, yaw: 1.45, roll: -0.3, ty: -0.6, hy: -0.7, legA: { hx: -0.45, hz: 0.9, knee: 1.1 }, legB: SUP(), armA: { sx: 0.1, inw: -0.3, ex: -1.0 } }),
    k(0.86, { yaw: 0.5, ty: -0.2, hy: -0.2, legA: { hx: -0.2, hz: 0.25, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Latéral : genou ramené contre la poitrine, corps de profil, la jambe part en piston, talon devant.
  sideKick: [
    START,
    k(hitAt('sideKick') * 0.45, { yaw: 1.1, roll: -0.15, y: 0.01, legA: { hx: -1.1, hz: 0.7, knee: 2.15 }, legB: SUP() }),
    k(hitAt('sideKick'), {
      yaw: 1.5,
      roll: -0.5,
      ty: -0.2,
      hy: -1.15,
      y: 0.03,
      legA: { hx: -0.15, hz: 1.52, knee: 0.02, ank: -0.3, ...aim(1.2, 1.0) },
      legB: SUP(0, -0.1, 0.3),
      armA: { sx: -0.3, inw: -1.1, ex: -0.2 },
      armB: { sx: -1.0, inw: 0.6, ex: -1.9 },
    }),
    k(0.7, { yaw: 1.4, roll: -0.3, hy: -1.1, legA: { hx: -0.85, hz: 0.9, knee: 1.95 }, legB: SUP(), armA: { sx: -0.4, inw: -0.6, ex: -1.0 } }),
    k(0.88, { yaw: 0.6, hy: -0.5, legA: { hx: -0.3, hz: 0.3, knee: 0.6 }, legB: SUP() }),
    END,
  ],

  // Marteau : la jambe monte tendue à la verticale, puis retombe talon le premier.
  axeKick: [
    START,
    k(0.24, { tx: -0.12, y: 0.02, legA: { hx: -1.6, hz: 0.2, knee: 0.1 }, legB: SUP() }),
    k(0.42, { yaw: 0.2, tx: -0.3, y: 0.04, hx: -0.1, legA: { hx: -2.55, hz: 0.15, knee: 0.05, ank: -0.4, ...aim(2.3, 0.4) }, legB: SUP(0, -0.1, 0.4), armA: { sx: -0.1, inw: -0.4, ex: -0.4 }, armB: { sx: -0.1, inw: -0.4, ex: -0.4 } }),
    k(hitAt('axeKick'), { yaw: 0.15, tx: 0.06, y: -0.02, hx: 0.1, legA: { hx: -1.75, hz: 0.05, knee: 0, ank: -0.4, ...aim(1.55, 0.8) }, legB: SUP(), armA: { sx: -0.9, inw: 0.1, ex: -1.2 } }),
    k(0.72, { tx: 0.14, y: -0.07, legA: { hx: -0.9, hz: 0.03, knee: 0.15 }, legB: SUP() }),
    k(0.88, { tx: 0.1, y: -0.04, legA: { hx: -0.3, hz: 0.03, knee: 0.3 }, legB: SUP() }),
    END,
  ],

  // Retourné : on tourne le dos, regard par-dessus l'épaule, la jambe part droit derrière, talon devant.
  backKick: [
    START,
    k(0.18, { yaw: -1.2, ty: -0.5, y: -0.05, legA: { hx: 0.1, hz: 0.1, knee: 0.5 }, legB: SUP() }),
    k(0.36, { yaw: -2.7, ty: -0.3, tx: 0.35, hy: -1.2, y: -0.03, legA: { hx: -0.6, hz: 0.05, knee: 1.9 }, legB: SUP() }),
    k(hitAt('backKick'), {
      yaw: -3.3,
      ty: -0.15,
      tx: 0.75,
      hy: -1.25,
      y: 0,
      legA: { hx: 1.45, hz: 0.1, knee: 0.03, ank: -0.4, ...aim(1.15, 0.9) },
      legB: SUP(0, -0.1, 0.2),
      armA: { sx: -0.9, inw: 0.5, ex: -2.0 },
      armB: { sx: -0.9, inw: 0.5, ex: -2.0 },
    }),
    k(0.7, { yaw: -4.6, tx: 0.3, hy: -0.6, legA: { hx: 0.4, hz: 0.1, knee: 1.2 }, legB: SUP() }),
    k(0.88, { yaw: -5.9, legA: { hx: 0.1, hz: 0.1, knee: 0.4 }, legB: SUP() }),
    END_TURN(-1),
  ],

  // Pas de Comète : circulaire de la jambe arrière, puis le tour continue en l'air
  // et l'autre jambe part en retourné sauté.
  tornado: [
    START,
    k(0.14, { yaw: 0.4, y: -0.06, legA: { hx: -0.7, hz: 0.6, knee: 1.8 }, legB: SUP() }),
    k(hitAt('tornado', 0), {
      yaw: 1.15,
      roll: -0.3,
      ty: -0.4,
      hy: -0.6,
      y: 0.04,
      legA: { hx: -0.6, hz: 1.42, knee: 0.05, ank: 0.5, ...aim(1.2, 0.8) },
      legB: SUP(0, -0.1, 0.4),
      armA: SWING,
    }),
    k(0.48, { yaw: 2.2, y: 0.2, tx: 0.3, hy: 0.9, legA: { hx: -0.3, hz: 0.3, knee: 1.0 }, legB: { hx: -0.4, hz: 0.05, knee: 1.7 }, armA: { sx: -0.9, inw: 0.5, ex: -1.9 }, armB: { sx: -0.9, inw: 0.5, ex: -1.9 } }),
    k(hitAt('tornado', 1), {
      yaw: 3.35,
      y: 0.3,
      tx: 0.72,
      hy: 1.25,
      legA: { hx: -0.8, hz: 0.05, knee: 1.6 },
      legB: { hx: 1.45, hz: 0.1, knee: 0.03, ank: -0.4, ...aim(1.6, 0.85) },
      armA: { sx: -0.9, inw: 0.5, ex: -2.0 },
      armB: { sx: -0.9, inw: 0.5, ex: -2.0 },
    }),
    k(0.78, { yaw: 4.9, y: 0.06, tx: 0.3, hy: 0.5, legA: { hx: 0, hz: 0.05, knee: 0.5, plant: 1 }, legB: { hx: 0.3, hz: 0.1, knee: 0.8 } }),
    k(0.92, { yaw: 6.0, y: -0.1, tx: 0.16 }),
    END_TURN(1),
  ],
}
