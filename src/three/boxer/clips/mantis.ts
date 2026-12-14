/**
 * Mante religieuse, Tang Lang Quan (Mantis) : les lames sont fixées sur les avant-bras, donc chaque coup
 * est un mouvement de l'avant-bras (le poignet reste crocheté, `wx` positif = main cassée vers l'avant).
 * - griffe / revers (`mantisHook`) : crochet plongeant, la main monte puis s'abat vers l'avant ;
 * - taille (`mantisSlash`) : entaille horizontale, le bras part du côté opposé et traverse ;
 * - crochet de mante (`mantisGrab`) : la main avant accroche la garde et la tire vers le bas pendant
 *   que l'autre lame pique dans l'ouverture ;
 * - envol (`mantisLeap`) : bond, deux lames levées au-dessus de la tête, abattues en X à la réception ;
 * - croix (`mantisCross`) : les deux lames se croisent devant, en ciseaux ;
 * - ciseaux de la mante (`mantisScissor`, spéciale) : trois crochets alternés en avançant, puis les
 *   deux lames qui se referment.
 * Sa patte de mante réutilise le low kick du kickboxing.
 */
import type { ArmPose, Key } from '../moves'
import { END, START, aim, hitAt, k } from './util'

/** Bras armé : levé haut, coude plié, poignet crocheté (la lame pointe vers l'avant). */
const COCKED: ArmPose = { sx: -2.2, inw: 0.12, ex: -1.6, wx: 0.9 }
/** Bras ramené en garde de mante, crochet devant le visage. */
const RECOIL: ArmPose = { sx: -1.2, inw: 0.35, ex: -1.6, wx: 0.85 }
/** Crochet abattu : bras presque tendu vers l'avant et le bas, main cassée. */
const STRIKE: ArmPose = { sx: -1.45, inw: 0.2, ex: -0.35, wx: 0.6, ...aim(1.45) }
/** Lame ouverte sur le côté (avant de traverser), avant-bras à plat. */
const OPEN: ArmPose = { sx: -1.45, sy: 1.15, inw: -0.55, ex: -0.8, wx: 0.3 }
/** Lame refermée devant (bras croisés, en ciseaux). */
const CLOSED: ArmPose = { sx: -1.55, sy: 1.1, inw: 0.95, ex: -0.4, wx: 0.4 }

export const MANTIS: Record<'mantisHook' | 'mantisSlash' | 'mantisGrab' | 'mantisLeap' | 'mantisCross' | 'mantisScissor', Key[]> = {
  // Griffe / Revers : la main crochetée monte, puis s'abat vers le visage en tirant l'épaule.
  mantisHook: [
    START,
    k(0.16, { yaw: -0.12, ty: -0.15, y: -0.02, armA: COCKED }),
    k(hitAt('mantisHook'), { yaw: 0.28, ty: 0.32, tx: 0.18, cx: 0.08, y: -0.04, bz: 0.06, hx: 0.08, armA: STRIKE }),
    k(0.62, { yaw: 0.15, ty: 0.15, tx: 0.12, armA: RECOIL }),
    END,
  ],

  // Taille : le bras part replié contre l'épaule opposée, puis la lame traverse à plat, à hauteur de buste.
  mantisSlash: [
    START,
    k(0.2, { yaw: -0.35, ty: -0.3, y: -0.03, armA: { sx: -1.4, sy: 1.2, inw: 1.1, ex: -1.9, wx: 0.5 } }),
    k(hitAt('mantisSlash'), { yaw: 0.45, ty: 0.5, tx: 0.16, y: -0.05, bz: 0.06, hx: 0.06, hy: -0.15, armA: { sx: -1.55, sy: 1.1, inw: 0.1, ex: -0.5, wx: 0.3, ...aim(1.3, 1.2, 0, 0.6) } }),
    // La lame poursuit sa course après l'impact
    k(0.58, { yaw: 0.55, ty: 0.55, tx: 0.14, y: -0.05, hy: -0.2, armA: { sx: -1.4, sy: 1.0, inw: -0.5, ex: -0.6, wx: 0.3 } }),
    k(0.76, { yaw: 0.25, ty: 0.25, tx: 0.1, armA: RECOIL }),
    END,
  ],

  // Crochet de mante : la main avant accroche la garde et la tire vers le bas, l'autre lame pique dans l'ouverture.
  mantisGrab: [
    START,
    k(0.28, { yaw: 0.2, ty: 0.2, tx: 0.14, bz: 0.05, armA: { sx: -1.8, inw: 0.25, ex: -0.15, wx: 1.0, ...aim(1.45) }, armB: RECOIL }),
    k(hitAt('mantisGrab'), {
      yaw: -0.3,
      ty: -0.35,
      tx: 0.22,
      cx: 0.1,
      y: -0.07,
      bz: 0.1,
      hx: 0.1,
      armA: { sx: -0.85, inw: 0.3, ex: -1.45, wx: 1.1 },
      armB: { sx: -1.6, inw: 0.15, ex: -0.1, wx: 0.4, ...aim(1.3) },
    }),
    k(0.66, { yaw: -0.18, ty: -0.2, tx: 0.14, y: -0.05, armA: { sx: -0.9, inw: 0.35, ex: -1.5, wx: 1.0 }, armB: { sx: -1.4, inw: 0.25, ex: -0.6, wx: 0.6 } }),
    k(0.84, { armA: RECOIL, armB: RECOIL }),
    END,
  ],

  // Envol : flexion, bond genoux repliés et lames levées, puis les deux lames s'abattent en X à la réception.
  mantisLeap: [
    START,
    k(0.14, { y: -0.14, tx: 0.2, cx: 0.08, legA: { hx: -0.2, hz: 0.08, knee: 0.75, plant: 1 }, legB: { hx: 0.25, hz: 0.08, knee: 0.8, plant: 1 }, armA: RECOIL, armB: RECOIL }),
    k(0.36, {
      y: 0.28,
      tx: -0.08,
      cx: -0.1,
      hx: -0.1,
      legA: { hx: -1.0, hz: 0.06, knee: 1.7, ank: 0.3 },
      legB: { hx: -0.45, hz: 0.06, knee: 1.3, ank: 0.3 },
      armA: { sx: -2.85, inw: -0.2, ex: -1.2, wx: 0.9 },
      armB: { sx: -2.85, inw: -0.2, ex: -1.2, wx: 0.9 },
    }),
    k(hitAt('mantisLeap'), {
      y: -0.12,
      tx: 0.4,
      cx: 0.18,
      hx: 0.15,
      bz: 0.08,
      legA: { hx: -0.5, hz: 0.08, knee: 0.95, plant: 1 },
      legB: { hx: 0.4, hz: 0.08, knee: 0.75, ank: 0.3, plant: 1 },
      armA: { sx: -1.05, inw: 0.7, ex: -0.4, wx: 0.6, ...aim(1.2, 1.2, 0, 0.5) },
      armB: { sx: -1.0, inw: 0.75, ex: -0.4, wx: 0.6 },
    }),
    k(0.74, { y: -0.08, tx: 0.25, cx: 0.1, legA: { hx: -0.35, hz: 0.08, knee: 0.7, plant: 1 }, legB: { hx: 0.3, hz: 0.08, knee: 0.6, plant: 1 }, armA: RECOIL, armB: RECOIL }),
    k(0.9, { y: -0.04, tx: 0.12 }),
    END,
  ],

  // Croix : les deux lames s'ouvrent sur les côtés, puis se referment devant, en ciseaux.
  mantisCross: [
    START,
    k(0.24, { y: -0.03, tx: 0.04, cx: -0.06, armA: OPEN, armB: OPEN }),
    k(hitAt('mantisCross'), { y: -0.06, tx: 0.2, cx: 0.1, bz: 0.08, hx: 0.08, armA: { ...CLOSED, ...aim(1.35, 1.2, 0, 0.5) }, armB: CLOSED }),
    k(0.68, { y: -0.05, tx: 0.16, armA: { ...CLOSED, inw: 1.05 }, armB: { ...CLOSED, inw: 1.05 } }),
    k(0.85, { armA: RECOIL, armB: RECOIL }),
    END,
  ],

  // Ciseaux de la Mante : trois crochets alternés en fondant sur la cible, puis les deux lames se referment.
  mantisScissor: [
    START,
    k(0.12, { yaw: -0.15, ty: -0.15, y: -0.05, tx: 0.12, armA: COCKED, armB: RECOIL }),
    k(hitAt('mantisScissor', 0), { yaw: 0.25, ty: 0.3, tx: 0.2, y: -0.05, bz: 0.04, armA: STRIKE, armB: COCKED }),
    k(hitAt('mantisScissor', 1), { yaw: -0.25, ty: -0.3, tx: 0.22, y: -0.05, bz: 0.06, armA: COCKED, armB: STRIKE }),
    k(hitAt('mantisScissor', 2), { yaw: 0.25, ty: 0.3, tx: 0.24, y: -0.06, bz: 0.08, armA: STRIKE, armB: COCKED }),
    k(0.63, { yaw: 0, ty: 0, tx: 0.12, cx: -0.08, y: -0.04, bz: 0.08, armA: OPEN, armB: OPEN }),
    k(hitAt('mantisScissor', 3), { tx: 0.34, cx: 0.16, y: -0.1, bz: 0.14, hx: 0.12, armA: { ...CLOSED, ...aim(1.35, 1.2, 0, 0.5) }, armB: CLOSED }),
    k(0.88, { tx: 0.18, cx: 0.06, y: -0.05, bz: 0.06, armA: RECOIL, armB: RECOIL }),
    END,
  ],
}
