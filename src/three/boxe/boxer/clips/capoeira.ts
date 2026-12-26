/**
 * Capoeira (Ken) : coups de pied circulaires, jambe tendue, toujours en rotation.
 * Meia-lua de frente (croissant de l'extérieur vers l'intérieur), queixada (l'inverse), martelo
 * (fouetté, buste couché à l'opposé), armada (croissant retourné), rasteira (balayage au ras du sol)
 * et meia-lua de compasso (mains au sol, talon lancé en cercle).
 * Les bras servent de balancier : l'un protège le visage, l'autre part à l'opposé de la jambe.
 */
import type { ArmPose, Key } from '../moves'
import { END, END_TURN, START, SUP, aim, hitAt, k } from './util'

/** Bras replié devant le visage, et bras ouvert sur le côté en balancier. */
const FACE: ArmPose = { sx: -1.25, inw: 0.75, ex: -1.45 }
const OPEN: ArmPose = { sx: -0.15, inw: -0.9, ex: -0.3 }
/** Bras tendu vers le sol (main posée). */
const FLOOR: ArmPose = { sx: -1.5, inw: -0.1, ex: -0.1 }

export const CAPOEIRA: Record<'meiaLua' | 'martelo' | 'queixada' | 'armada' | 'rasteira' | 'compasso', Key[]> = {
  // Meia-lua de frente : charge, jambe qui monte, puis balayage vers l'intérieur.
  meiaLua: [
    START,
    k(0.08, { y: -0.05, tx: 0.04, legA: { hx: -0.25, hz: 0.3, knee: 0.4 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.18, { y: -0.04, tx: -0.02, legA: { hx: -0.55, hz: 0.55, knee: 0.25 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.3, { y: -0.02, tx: -0.08, legA: { hx: -1.0, hz: 0.75, knee: 0.12 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.4, { y: -0.01, tx: -0.12, yaw: 0.04, legA: { hx: -1.35, hz: 0.72, knee: 0.08 }, legB: SUP(0, -0.1, 0.18), armA: OPEN, armB: FACE }),
    k(0.48, { tx: -0.18, yaw: 0.08, y: 0.01, legA: { hx: -1.65, hz: 0.55, knee: 0.05, ...aim(1.45, 0.72, -0.35, 0.25) }, legB: SUP(0, -0.1, 0.25), armA: OPEN, armB: FACE }),
    k(0.52, { tx: -0.22, yaw: 0.1, y: 0.02, legA: { hx: -1.9, hz: 0.25, knee: 0.04, ...aim(1.58, 0.78, -0.15, 0.55) }, legB: SUP(0, -0.1, 0.3), armA: OPEN, armB: FACE }),
    k(hitAt('meiaLua'), { tx: -0.26, yaw: 0.12, y: 0.025, legA: { hx: -2.05, hz: 0.05, knee: 0.03, ...aim(1.65, 0.8) }, legB: SUP(0, -0.1, 0.35), armA: OPEN, armB: FACE }),
    k(0.62, { tx: -0.22, yaw: 0.08, y: 0.015, legA: { hx: -1.85, hz: -0.15, knee: 0.05, ...aim(1.5, 0.75, 0.2, 0.7) }, legB: SUP(0, -0.1, 0.28), armA: OPEN, armB: FACE }),
    k(0.72, { tx: -0.14, yaw: 0.02, legA: { hx: -1.4, hz: -0.45, knee: 0.12, ...aim(1.2, 0.7, 0.45, 0.3) }, legB: SUP(), armA: { sx: -0.6, inw: -0.4, ex: -0.8 }, armB: FACE }),
    k(0.85, { legA: { hx: -0.6, hz: -0.2, knee: 0.35 }, legB: SUP() }),
    k(0.95, { legA: { hx: -0.2, hz: -0.05, knee: 0.4 }, legB: SUP() }),
    END,
  ],

  // Queixada : pas croisé, charge intérieure, balayage vers l'extérieur.
  queixada: [
    START,
    k(0.08, { yaw: -0.2, ty: -0.08, y: -0.05, legA: { hx: -0.25, hz: -0.2, knee: 0.4 }, legB: SUP(), armA: FACE, armB: OPEN }),
    k(0.18, { yaw: -0.4, ty: -0.18, y: -0.04, legA: { hx: -0.6, hz: -0.45, knee: 0.3 }, legB: SUP(), armA: FACE, armB: OPEN }),
    k(0.3, { yaw: -0.45, ty: -0.2, legA: { hx: -1.0, hz: -0.5, knee: 0.15 }, legB: SUP(), armA: FACE, armB: OPEN }),
    k(0.4, { yaw: -0.3, tx: -0.1, y: 0, legA: { hx: -1.35, hz: -0.5, knee: 0.08 }, legB: SUP(0, -0.1, 0.18), armA: FACE, armB: OPEN }),
    k(0.48, { yaw: -0.1, tx: -0.18, y: 0.015, legA: { hx: -1.7, hz: -0.3, knee: 0.05, ...aim(1.45, 0.75, 0.3, 0.25) }, legB: SUP(0, -0.1, 0.25), armA: FACE, armB: OPEN }),
    k(0.52, { yaw: 0.1, tx: -0.23, y: 0.02, legA: { hx: -1.9, hz: -0.05, knee: 0.04, ...aim(1.58, 0.8, 0.1, 0.55) }, legB: SUP(0, -0.1, 0.3), armA: FACE, armB: OPEN }),
    k(hitAt('queixada'), { yaw: 0.25, tx: -0.26, y: 0.025, legA: { hx: -2.05, hz: 0.1, knee: 0.03, ...aim(1.65, 0.8) }, legB: SUP(0, -0.1, 0.35), armA: FACE, armB: OPEN }),
    k(0.62, { yaw: 0.38, tx: -0.2, y: 0.015, legA: { hx: -1.8, hz: 0.35, knee: 0.06, ...aim(1.45, 0.75, -0.2, 0.7) }, legB: SUP(0, -0.1, 0.28), armA: FACE, armB: OPEN }),
    k(0.72, { yaw: 0.48, tx: -0.12, legA: { hx: -1.3, hz: 0.7, knee: 0.12, ...aim(1.2, 0.7, -0.45, 0.3) }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.85, { yaw: 0.22, legA: { hx: -0.5, hz: 0.35, knee: 0.35 }, legB: SUP() }),
    k(0.95, { yaw: 0.06, legA: { hx: -0.12, hz: 0.1, knee: 0.4 }, legB: SUP() }),
    END,
  ],

  // Martelo : armé tenu, buste qui se couche, puis fouetté.
  martelo: [
    START,
    k(0.06, { yaw: -0.08, y: -0.05, roll: 0.02, legA: { hx: -0.3, hz: 0.3, knee: 1.2 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.16, { yaw: 0.2, roll: -0.08, y: -0.04, legA: { hx: -0.7, hz: 0.65, knee: 1.9 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.28, { yaw: 0.5, roll: -0.15, legA: { hx: -0.95, hz: 0.9, knee: 2.1 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.38, { yaw: 0.65, roll: -0.22, ty: -0.12, hy: -0.3, y: -0.015, legA: { hx: -1.0, hz: 1.0, knee: 2.05 }, legB: SUP(0, -0.1, 0.2), armA: { sx: -0.1, inw: -0.4, ex: -0.6 }, armB: FACE }),
    k(0.46, { yaw: 0.9, roll: -0.35, ty: -0.22, tz: -0.1, hy: -0.5, y: 0.01, legA: { hx: -0.85, hz: 1.3, knee: 1.2, ank: 0.35, ...aim(1.7, 0.7, 0, 0.25) }, legB: SUP(0, -0.1, 0.28), armA: { sx: 0.05, inw: -0.6, ex: -0.45 }, armB: FACE }),
    k(0.51, { yaw: 1.1, roll: -0.48, ty: -0.3, tz: -0.16, hy: -0.65, y: 0.02, legA: { hx: -0.75, hz: 1.5, knee: 0.45, ank: 0.45, ...aim(1.7, 0.7, 0, 0.55) }, legB: SUP(0, -0.1, 0.35), armA: { sx: 0.18, inw: -0.8, ex: -0.35 }, armB: FACE }),
    k(hitAt('martelo'), {
      yaw: 1.25,
      roll: -0.55,
      ty: -0.35,
      tz: -0.2,
      hy: -0.75,
      y: 0.03,
      legA: { hx: -0.7, hz: 1.62, knee: 0.04, ank: 0.5, ...aim(1.7, 0.7) },
      legB: SUP(0, -0.1, 0.4),
      armA: { sx: 0.25, inw: -0.9, ex: -0.3 },
      armB: FACE,
    }),
    k(0.62, { yaw: 1.3, roll: -0.48, ty: -0.34, hy: -0.78, y: 0.025, legA: { hx: -0.7, hz: 1.5, knee: 0.3, ank: 0.45, ...aim(1.7, 0.7, 0, 0.7) }, legB: SUP(0, -0.1, 0.35), armA: { sx: 0.2, inw: -0.8, ex: -0.35 }, armB: FACE }),
    k(0.72, { yaw: 1.2, roll: -0.3, ty: -0.28, hy: -0.65, legA: { hx: -0.7, hz: 1.15, knee: 1.1 }, legB: SUP(0, -0.1, 0.2), armA: OPEN, armB: FACE }),
    k(0.85, { yaw: 0.7, roll: -0.1, hy: -0.35, legA: { hx: -0.35, hz: 0.55, knee: 1.2 }, legB: SUP() }),
    k(0.95, { yaw: 0.25, hy: -0.1, legA: { hx: -0.1, hz: 0.2, knee: 0.45 }, legB: SUP() }),
    END,
  ],

  // Armada : regard, tour lent, puis fauchage horizontal.
  armada: [
    START,
    k(0.06, { yaw: -0.25, ty: -0.12, y: -0.06, hy: -0.35, legA: { hx: 0.05, hz: 0.1, knee: 0.3 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.14, { yaw: -0.85, ty: -0.4, y: -0.05, hy: -0.7, legA: { hx: 0.05, hz: 0.15, knee: 0.35 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.24, { yaw: -1.7, ty: -0.48, hy: -0.95, y: -0.04, legA: { hx: 0.1, hz: 0.3, knee: 0.35 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.34, { yaw: -2.7, ty: -0.4, hy: -1.15, y: -0.03, legA: { hx: 0.18, hz: 0.5, knee: 0.4 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.42, { yaw: -3.5, roll: -0.1, ty: -0.32, hy: -1.1, y: -0.015, legA: { hx: 0.1, hz: 0.8, knee: 0.5 }, legB: SUP(0, -0.1, 0.15), armA: OPEN, armB: FACE }),
    k(0.48, { yaw: -4.0, roll: -0.25, ty: -0.26, hy: -1.0, y: 0.005, legA: { hx: -0.05, hz: 1.2, knee: 0.4, ...aim(1.65, 0.8, 0, 0.25) }, legB: SUP(0, -0.1, 0.25), armA: { sx: 0, inw: -0.55, ex: -0.45 }, armB: FACE }),
    k(0.52, { yaw: -4.35, roll: -0.36, ty: -0.22, hy: -0.92, y: 0.015, legA: { hx: -0.18, hz: 1.48, knee: 0.18, ...aim(1.65, 0.8, 0, 0.55) }, legB: SUP(0, -0.1, 0.3), armA: { sx: 0.12, inw: -0.7, ex: -0.35 }, armB: FACE }),
    k(hitAt('armada'), {
      yaw: -4.55,
      roll: -0.42,
      ty: -0.2,
      hy: -0.9,
      y: 0.025,
      legA: { hx: -0.25, hz: 1.62, knee: 0.04, ...aim(1.65, 0.8) },
      legB: SUP(0, -0.1, 0.35),
      armA: { sx: 0.2, inw: -0.8, ex: -0.3 },
      armB: FACE,
    }),
    k(0.62, { yaw: -5.0, roll: -0.32, ty: -0.14, hy: -0.65, y: 0.015, legA: { hx: -0.28, hz: 1.35, knee: 0.3, ...aim(1.65, 0.8, 0, 0.65) }, legB: SUP(0, -0.1, 0.25), armA: { sx: 0.12, inw: -0.65, ex: -0.4 }, armB: FACE }),
    k(0.74, { yaw: -5.55, roll: -0.15, hy: -0.3, legA: { hx: -0.25, hz: 0.8, knee: 0.7 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.86, { yaw: -5.95, hy: -0.1, legA: { hx: -0.08, hz: 0.35, knee: 0.45 }, legB: SUP() }),
    k(0.95, { yaw: -6.2, legA: { hx: 0, hz: 0.12, knee: 0.35 }, legB: SUP() }),
    END_TURN(-1),
  ],

  // Rasteira : on s'accroupit sur la jambe d'appui, une main au sol, et l'autre jambe fauche les chevilles.
  rasteira: [
    START,
    k(0.2, { y: -0.3, tx: 0.25, yaw: 0.3, legA: { hx: -0.6, hz: 0.9, knee: 0.3 }, legB: SUP(0.1, 0), armA: { sx: -1.3, inw: -0.3, ex: -1.2 }, armB: { sx: -0.5, inw: -0.4, ex: -0.5 } }),
    k(hitAt('rasteira'), {
      y: -0.5,
      yaw: 0.9,
      roll: -0.25,
      tx: 0.2,
      hy: -0.6,
      legA: { hx: -1.2, hz: 0.5, knee: 0.05, ank: 0.4, ...aim(0.12, 0.95) },
      legB: SUP(0.1, 0, 0.5),
      armA: { sx: -1.4, inw: -0.3, ex: -1.2 },
      armB: { sx: -0.2, inw: -0.5, ex: -0.1 },
    }),
    k(0.66, { y: -0.46, yaw: 1.2, roll: -0.2, tx: 0.2, hy: -0.8, legA: { hx: -1.2, hz: -0.2, knee: 0.1, ank: 0.4, ...aim(0.12, 0.8, 0.5) }, legB: SUP(0.1, 0, 0.5), armA: { sx: -1.3, inw: -0.2, ex: -1.3 }, armB: { sx: -0.2, inw: -0.5, ex: -0.1 } }),
    k(0.86, { y: -0.16, yaw: 0.4, tx: 0.12, legA: { hx: -0.3, hz: 0.1, knee: 0.6 }, legB: SUP() }),
    END,
  ],

  // Meia-lua de compasso : plongée lente, mains au sol, puis grand cercle du talon.
  compasso: [
    START,
    k(0.06, { yaw: -0.3, y: -0.06, tx: 0.1, hy: -0.15, legA: { hx: 0.1, hz: 0.08, knee: 0.35 }, legB: SUP() }),
    k(0.14, { yaw: -0.9, y: -0.12, tx: 0.3, hy: -0.45, legA: { hx: 0.2, hz: 0.12, knee: 0.35 }, legB: SUP() }),
    k(0.24, { yaw: -1.9, y: -0.22, tx: 0.75, hy: -0.85, hx: -0.2, legA: { hx: 0.35, hz: 0.2, knee: 0.25 }, legB: SUP(), armA: FLOOR, armB: FLOOR }),
    k(0.34, { yaw: -2.85, y: -0.28, tx: 1.15, hy: -1.0, hx: -0.3, legA: { hx: 0.5, hz: 0.4, knee: 0.18 }, legB: SUP(), armA: FLOOR, armB: FLOOR }),
    k(0.42, { yaw: -3.5, y: -0.3, tx: 1.28, hy: -1.0, hx: -0.38, legA: { hx: 0.75, hz: 0.8, knee: 0.08 }, legB: SUP(), armA: FLOOR, armB: FLOOR }),
    k(0.48, { yaw: -3.95, y: -0.3, tx: 1.28, roll: -0.08, hy: -0.95, hx: -0.4, legA: { hx: 0.65, hz: 1.2, knee: 0.05, ...aim(1.5, 0.85, 0, 0.25) }, legB: SUP(0, -0.1, 0.12), armA: FLOOR, armB: FLOOR }),
    k(0.52, { yaw: -4.25, y: -0.29, tx: 1.26, roll: -0.14, hy: -0.92, hx: -0.4, legA: { hx: 0.5, hz: 1.5, knee: 0.04, ...aim(1.5, 0.85, 0, 0.55) }, legB: SUP(0, -0.1, 0.16), armA: FLOOR, armB: FLOOR }),
    k(hitAt('compasso'), {
      yaw: -4.5,
      y: -0.28,
      tx: 1.25,
      roll: -0.2,
      hy: -0.9,
      hx: -0.4,
      legA: { hx: 0.35, hz: 1.75, knee: 0.02, ...aim(1.5, 0.85) },
      legB: SUP(0, -0.1, 0.2),
      armA: FLOOR,
      armB: FLOOR,
    }),
    k(0.64, { yaw: -4.95, y: -0.24, tx: 1.0, hy: -0.65, hx: -0.28, legA: { hx: 0.12, hz: 1.4, knee: 0.18, ...aim(1.5, 0.85, 0, 0.55) }, legB: SUP(0, -0.1, 0.14), armA: FLOOR, armB: FLOOR }),
    k(0.74, { yaw: -5.5, y: -0.18, tx: 0.7, hy: -0.35, legA: { hx: -0.15, hz: 0.9, knee: 0.45 }, legB: SUP(), armA: { sx: -1.2, inw: -0.2, ex: -0.6 }, armB: { sx: -1.2, inw: -0.2, ex: -0.6 } }),
    k(0.86, { yaw: -5.95, y: -0.08, tx: 0.35, hy: -0.12, legA: { hx: -0.05, hz: 0.35, knee: 0.4 }, legB: SUP() }),
    k(0.95, { yaw: -6.2, y: -0.03, tx: 0.12, legB: SUP() }),
    END_TURN(-1),
  ],
}
