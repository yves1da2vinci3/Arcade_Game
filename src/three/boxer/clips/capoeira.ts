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
  // Meia-lua de frente : la jambe monte tendue sur le côté et balaie devant le visage vers l'intérieur.
  meiaLua: [
    START,
    k(0.2, { tx: -0.06, legA: { hx: -0.7, hz: 0.75, knee: 0.15 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.36, { tx: -0.18, yaw: 0.1, y: 0.02, legA: { hx: -1.6, hz: 0.7, knee: 0.05, ...aim(1.45, 0.7, -0.55) }, legB: SUP(0, -0.1, 0.3), armA: OPEN, armB: FACE }),
    k(hitAt('meiaLua'), { tx: -0.26, yaw: 0.12, y: 0.03, legA: { hx: -2.05, hz: 0.05, knee: 0.03, ...aim(1.65, 0.8) }, legB: SUP(0, -0.1, 0.35), armA: OPEN, armB: FACE }),
    k(0.63, { tx: -0.16, yaw: 0, legA: { hx: -1.5, hz: -0.5, knee: 0.1, ...aim(1.2, 0.7, 0.5) }, legB: SUP(), armA: { sx: -0.6, inw: -0.4, ex: -0.8 }, armB: FACE }),
    k(0.83, { legA: { hx: -0.4, hz: -0.15, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Queixada : pas croisé, la jambe part de l'intérieur, monte et balaie vers l'extérieur.
  queixada: [
    START,
    k(0.18, { yaw: -0.45, ty: -0.2, legA: { hx: -0.6, hz: -0.5, knee: 0.3 }, legB: SUP(), armA: FACE, armB: OPEN }),
    k(0.34, { yaw: -0.2, tx: -0.16, y: 0.02, legA: { hx: -1.55, hz: -0.5, knee: 0.06, ...aim(1.4, 0.7, 0.5) }, legB: SUP(0, -0.1, 0.3), armA: FACE, armB: OPEN }),
    k(hitAt('queixada'), { yaw: 0.25, tx: -0.26, y: 0.03, legA: { hx: -2.05, hz: 0.1, knee: 0.03, ...aim(1.65, 0.8) }, legB: SUP(0, -0.1, 0.35), armA: FACE, armB: OPEN }),
    k(0.64, { yaw: 0.5, tx: -0.14, legA: { hx: -1.4, hz: 0.8, knee: 0.1, ...aim(1.2, 0.7, -0.55) }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.84, { yaw: 0.2, legA: { hx: -0.3, hz: 0.3, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Martelo : genou armé, hanche retournée, le cou-de-pied fouette haut pendant que le buste se couche à l'opposé.
  martelo: [
    START,
    k(hitAt('martelo') * 0.45, { yaw: 0.6, roll: -0.2, legA: { hx: -1.0, hz: 0.9, knee: 2.1 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(hitAt('martelo'), {
      yaw: 1.25,
      roll: -0.55,
      ty: -0.35,
      tz: -0.2,
      hy: -0.75,
      y: 0.04,
      legA: { hx: -0.7, hz: 1.62, knee: 0.04, ank: 0.5, ...aim(1.7, 0.7) },
      legB: SUP(0, -0.1, 0.4),
      armA: { sx: 0.25, inw: -0.9, ex: -0.3 },
      armB: FACE,
    }),
    k(0.67, { yaw: 1.3, roll: -0.3, ty: -0.3, hy: -0.8, legA: { hx: -0.7, hz: 1.1, knee: 1.7 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.87, { yaw: 0.5, hy: -0.3, legA: { hx: -0.2, hz: 0.25, knee: 0.5 }, legB: SUP() }),
    END,
  ],

  // Armada : on tourne le dos, regard par-dessus l'épaule, et la jambe arrière fauche à l'horizontale en fin de tour.
  armada: [
    START,
    k(0.16, { yaw: -1.0, ty: -0.5, y: -0.05, legA: { hx: 0.05, hz: 0.15, knee: 0.35 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.34, { yaw: -2.9, ty: -0.4, hy: -1.2, y: -0.03, legA: { hx: 0.2, hz: 0.5, knee: 0.3 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(hitAt('armada'), {
      yaw: -4.55,
      roll: -0.42,
      ty: -0.2,
      hy: -0.9,
      y: 0.03,
      legA: { hx: -0.25, hz: 1.62, knee: 0.04, ...aim(1.65, 0.8) },
      legB: SUP(0, -0.1, 0.35),
      armA: { sx: 0.2, inw: -0.8, ex: -0.3 },
      armB: FACE,
    }),
    k(0.72, { yaw: -5.5, roll: -0.2, hy: -0.3, legA: { hx: -0.3, hz: 0.8, knee: 0.6 }, legB: SUP(), armA: OPEN, armB: FACE }),
    k(0.88, { yaw: -6.1, legA: { hx: 0, hz: 0.2, knee: 0.4 }, legB: SUP() }),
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

  // Meia-lua de compasso : pas croisé, le buste plonge, les deux mains touchent le sol,
  // et le talon de la jambe arrière décrit un grand cercle à hauteur de tête.
  compasso: [
    START,
    k(0.14, { yaw: -0.9, y: -0.1, tx: 0.3, legA: { hx: 0.2, hz: 0.1, knee: 0.4 }, legB: SUP() }),
    k(0.3, { yaw: -2.6, y: -0.28, tx: 1.1, hy: -1.0, hx: -0.3, legA: { hx: 0.5, hz: 0.3, knee: 0.2 }, legB: SUP(), armA: FLOOR, armB: FLOOR }),
    k(0.44, { yaw: -3.6, y: -0.3, tx: 1.3, hy: -1.0, hx: -0.4, legA: { hx: 0.9, hz: 0.9, knee: 0.05 }, legB: SUP(), armA: FLOOR, armB: FLOOR }),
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
    k(0.72, { yaw: -5.5, y: -0.2, tx: 0.8, hy: -0.4, legA: { hx: -0.2, hz: 0.9, knee: 0.5 }, legB: SUP(), armA: { sx: -1.2, inw: -0.2, ex: -0.6 }, armB: { sx: -1.2, inw: -0.2, ex: -0.6 } }),
    k(0.88, { yaw: -6.1, y: -0.08, tx: 0.3, legB: SUP() }),
    END_TURN(-1),
  ],
}
