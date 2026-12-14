/**
 * Zui Quan, boxe de l'homme ivre (Jin-Soo) : le buste part en arrière avant chaque coup (il tangue, on croit
 * qu'il tombe), puis tout repart d'un coup sec. Mains en coupe, comme s'il tenait un bol de vin.
 * - coup de pied ivre (`drunkKick`) et coup de pied volant (`flyingKick`) : ces deux coups de pied sont joués par
 *   la mocap du modèle (look.moveClips) ; ces poses en sont le repli (modèle procédural, portraits) et
 *   suivent la même chronologie (impact au pied le plus haut) ;
 * - coupe de vin (`cupStrike`) : crochet montant, main en coupe, sorti d'un penché en arrière ;
 * - chute de l'ivrogne (`drunkFall`) : il se laisse tomber en arrière, une main vers le sol, et frappe à
 *   hauteur de genou (fin de combo) ;
 * - roulade ivre (`drunkSweep`, balayage) : il perd l'équilibre, s'effondre accroupi sur sa jambe d'appui, une
 *   main au sol, la coupe toujours à la bouche, et la jambe tendue fauche les chevilles au ras du sol en
 *   pivotant ; il se relève en titubant ;
 * - gourde fracassée (`gourdSmash`) : les deux mains montent au-dessus de la tête et s'abattent ;
 * - Les Huit Immortels (`eightImmortals`, spéciale) : une gorgée, sept frappes en coupe alternées en
 *   tanguant, puis un coup de pied sauté.
 */
import type { ArmPose, Key } from '../moves'
import { BACK, END, PUSH_OFF, SET_DOWN, START, SUP, aim, hitAt, k } from './util'

/** Main en coupe portée à la bouche (il boit). */
const CUP_MOUTH: ArmPose = { sx: -1.45, inw: 0.6, ex: -2.35, wx: 0.8 }
/** Main en coupe armée bas, poignet cassé vers l'avant. */
const CUP_LOW: ArmPose = { sx: -0.5, inw: 0.2, ex: -2.0, wx: 0.7 }
/** Bras lancé en arrière, contrepoids d'un coup de pied buste couché. */
const FLING: ArmPose = { sx: 0.35, inw: -0.35, ex: -0.35 }
/** Bras levé au-dessus de la tête (gourde brandie). */
const OVERHEAD: ArmPose = { sx: -2.9, inw: 0.3, ex: -0.6 }
/** Frappe en coupe tendue (Huit Immortels). */
const CUP_STRIKE: ArmPose = { sx: -1.55, inw: 0.3, ex: -0.15, wx: 0.6 }

/** Sept frappes alternées en tanguant (spéciale) : une main par impact, l'autre revient en coupe. */
function immortalStrikes(): Key[] {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = i % 2 === 0
    const strike = { ...CUP_STRIKE, ...aim(i % 3 === 2 ? 1.1 : 1.4) }
    return k(hitAt('eightImmortals', i), {
      yaw: a ? 0.3 : -0.25,
      ty: a ? 0.3 : -0.25,
      tx: 0.1 + (i % 2) * 0.08,
      roll: a ? -0.08 : 0.1,
      y: -0.05,
      bz: 0.03 + i * 0.015,
      hx: 0.06,
      armA: a ? strike : CUP_MOUTH,
      armB: a ? CUP_MOUTH : strike,
    })
  })
}

export const DRUNKEN: Record<'drunkKick' | 'flyingKick' | 'cupStrike' | 'drunkFall' | 'drunkSweep' | 'gourdSmash' | 'eightImmortals', Key[]> = {
  // Coup de pied ivre (repli de la mocap) : le buste part en arrière, la jambe arrière monte d'un trait à la tête.
  drunkKick: [
    START,
    k(0.1, { tx: -0.1, y: -0.03, roll: 0.08, legA: PUSH_OFF(0.1), legB: SUP(), armB: CUP_MOUTH }),
    k(0.22, { tx: -0.2, y: -0.02, yaw: 0.12, roll: 0.05, legA: { hx: -1.0, hz: 0.1, knee: 1.8 }, legB: SUP(0, -0.1, 0.1), armA: { sx: 0.1, inw: -0.2, ex: -0.6 }, armB: CUP_MOUTH }),
    k(0.32, { tx: -0.3, yaw: 0.2, legA: { hx: -1.5, hz: 0.12, knee: 1.1, ...aim(1.45, 1.0, 0, 0.5) }, legB: SUP(0, -0.1, 0.2), armA: FLING, armB: CUP_MOUTH }),
    k(hitAt('drunkKick'), {
      tx: -0.38,
      yaw: 0.25,
      hx: 0.1,
      bz: 0.03,
      legA: { hx: -1.75, hz: 0.15, knee: 0.1, ank: -0.2, ...aim(1.45, 1.0) },
      legB: SUP(0, -0.1, 0.3),
      armA: FLING,
      armB: CUP_MOUTH,
    }),
    k(0.52, { tx: -0.32, yaw: 0.22, hx: 0.08, legA: { hx: -1.65, hz: 0.15, knee: 0.4, ...aim(1.4, 1.0, 0, 0.6) }, legB: SUP(0, -0.1, 0.25), armA: FLING, armB: CUP_MOUTH }),
    k(0.66, { tx: -0.16, yaw: 0.12, legA: { hx: -1.0, hz: 0.1, knee: 1.6 }, legB: SUP(0, -0.1, 0.1), armB: CUP_MOUTH }),
    k(0.82, { tx: -0.05, legA: { hx: -0.3, hz: 0.05, knee: 0.7, ank: 0.1 }, legB: SUP() }),
    k(0.93, { legA: SET_DOWN(0.1), legB: SUP() }),
    END,
  ],

  // Coup de pied volant (repli de la mocap) : appel accroupi, genou opposé qui monte, jambe tendue au sommet du saut,
  // réception accroupie.
  flyingKick: [
    START,
    k(0.08, { y: -0.12, tx: 0.18, legA: PUSH_OFF(0.1), legB: SUP(), armA: FLING, armB: FLING }),
    k(0.2, { y: 0.18, tx: 0.02, legA: { hx: 0.2, hz: 0.05, knee: 0.6 }, legB: { hx: -1.2, hz: 0.05, knee: 2.0 }, armA: { sx: -1.4, inw: 0.2, ex: -1.0 }, armB: { sx: -1.6, inw: 0.3, ex: -1.2 } }),
    k(0.3, { y: 0.36, tx: -0.18, yaw: 0.15, legA: { hx: -1.3, hz: 0.08, knee: 1.6, ...aim(1.5, 1.1, 0, 0.4) }, legB: { hx: 0.3, hz: 0.05, knee: 1.6 }, armA: { sx: -0.6, inw: -0.1, ex: -0.8 }, armB: { sx: -1.5, inw: 0.4, ex: -1.6 } }),
    k(hitAt('flyingKick'), {
      y: 0.44,
      tx: -0.34,
      yaw: 0.22,
      hx: 0.12,
      bz: 0.08,
      legA: { hx: -1.7, hz: 0.1, knee: 0.05, ank: -0.25, ...aim(1.5, 1.1) },
      legB: { hx: 0.4, hz: 0.05, knee: 1.8 },
      armA: FLING,
      armB: { sx: -1.5, inw: 0.4, ex: -1.6 },
    }),
    k(0.5, { y: 0.34, tx: -0.28, yaw: 0.18, legA: { hx: -1.6, hz: 0.1, knee: 0.3, ...aim(1.45, 1.1, 0, 0.6) }, legB: { hx: 0.35, hz: 0.05, knee: 1.6 }, armA: FLING, armB: { sx: -1.4, inw: 0.4, ex: -1.6 } }),
    k(0.64, { y: 0.1, tx: -0.08, yaw: 0.08, legA: { hx: -0.7, hz: 0.08, knee: 1.1 }, legB: { hx: 0.2, hz: 0.05, knee: 0.8 }, armA: { sx: -0.9, inw: 0.2, ex: -1.2 }, armB: { sx: -1.2, inw: 0.3, ex: -1.4 } }),
    k(0.76, { y: -0.14, tx: 0.16, legA: { hx: -0.3, hz: 0.08, knee: 0.9, plant: 1 }, legB: { hx: 0.15, hz: 0.06, knee: 0.9, plant: 1 }, armA: BACK, armB: BACK }),
    k(0.9, { y: -0.06, tx: 0.1, legA: SET_DOWN(0.08), legB: SUP() }),
    END,
  ],

  // Coupe de vin : penché en arrière comme s'il allait tomber, puis crochet montant, main en coupe, en se redressant.
  cupStrike: [
    START,
    k(0.2, { tx: -0.14, roll: 0.12, yaw: -0.35, ty: -0.3, y: -0.05, armA: CUP_LOW, armB: CUP_MOUTH }),
    k(hitAt('cupStrike'), {
      yaw: 0.35,
      ty: 0.45,
      tx: 0.18,
      roll: -0.08,
      y: -0.02,
      bz: 0.06,
      hx: 0.08,
      armA: { sx: -1.7, sy: 0.9, inw: 0.55, ex: -1.3, wx: 0.6, ...aim(1.45, 0.95), ap: 0.5 },
      armB: CUP_MOUTH,
    }),
    k(0.68, { yaw: 0.2, ty: 0.25, tx: 0.1, roll: 0.05, armA: { sx: -1.3, inw: 0.5, ex: -1.9, wx: 0.6 }, armB: CUP_MOUTH }),
    END,
  ],

  // Chute de l'ivrogne : il titube, se laisse tomber en arrière, une main vers le sol, et fauche à hauteur de genou.
  drunkFall: [
    START,
    k(0.15, { tx: -0.1, roll: 0.15, yaw: -0.2, y: -0.05, armA: CUP_LOW, armB: CUP_MOUTH }),
    k(0.34, {
      y: -0.32,
      tx: -0.24,
      roll: 0.1,
      yaw: -0.05,
      legA: { hx: -0.6, hz: 0.1, knee: 1.4 },
      legB: { hx: -0.3, hz: 0.1, knee: 1.5, plant: 1 },
      armA: { sx: -1.6, inw: 0.3, ex: -1.6, wx: 0.6 },
      armB: { sx: 0.4, inw: -0.5, ex: -0.2 },
    }),
    k(hitAt('drunkFall'), {
      y: -0.38,
      tx: -0.34,
      yaw: 0.3,
      roll: 0.05,
      hx: 0.15,
      legA: { hx: -1.35, hz: -0.1, knee: 0.05, ank: 0.2, ...aim(0.4, 1.0) },
      legB: { hx: -0.2, hz: 0.1, knee: 1.7, plant: 1 },
      armA: { sx: -1.2, inw: 0.2, ex: -1.4, wx: 0.6 },
      armB: { sx: 0.45, inw: -0.5, ex: -0.15 },
    }),
    k(0.7, { y: -0.32, tx: -0.28, yaw: 0.25, legA: { hx: -1.2, hz: -0.05, knee: 0.5, ...aim(0.4, 1.0, 0, 0.5) }, legB: { hx: -0.2, hz: 0.1, knee: 1.6, plant: 1 }, armB: { sx: 0.4, inw: -0.5, ex: -0.2 } }),
    k(0.85, { y: -0.14, tx: -0.08, yaw: 0.1, legA: { hx: -0.3, hz: 0.05, knee: 0.8 }, legB: SUP(), armA: BACK, armB: CUP_MOUTH }),
    END,
  ],

  // Roulade ivre : il titube vers son appui, s'effondre accroupi (buste en avant pour l'équilibre, main au sol),
  // et la jambe tendue fauche au ras du sol de l'extérieur vers l'intérieur pendant que le bassin pivote.
  drunkSweep: [
    START,
    // Il perd l'équilibre : roulis vers la jambe d'appui, bras libre qui part sur le côté
    k(0.14, { y: -0.06, tx: -0.08, roll: -0.16, hy: 0.15, bx: -0.05, legA: { hx: -0.1, hz: 0.3, knee: 0.4, ank: 0.3 }, legB: SUP(0.05, 0), armA: { sx: -0.4, inw: -0.8, ex: -0.4 }, armB: CUP_MOUTH }),
    // Effondrement : accroupi sur l'appui, la jambe qui fauchera s'ouvre sur le côté, la main cherche le sol
    k(0.3, {
      y: -0.3,
      tx: 0.24,
      yaw: 0.25,
      roll: -0.1,
      hy: -0.2,
      legA: { hx: -0.55, hz: 0.85, knee: 0.35, ank: 0.3 },
      legB: SUP(0.1, 0, 0.4),
      armA: { sx: -0.35, inw: -0.45, ex: -0.3 },
      armB: CUP_MOUTH,
    }),
    // Balayage : jambe tendue au ras du sol, main posée, regard sur les chevilles adverses
    k(hitAt('drunkSweep'), {
      y: -0.4,
      tx: 0.22,
      yaw: 0.85,
      roll: -0.15,
      hy: -0.55,
      hx: 0.1,
      legA: { hx: -1.2, hz: 0.45, knee: 0.05, ank: 0.4, ...aim(0.12, 0.95) },
      legB: SUP(0.1, 0, 0.5),
      armA: { sx: -0.2, inw: -0.5, ex: -0.1 },
      armB: CUP_MOUTH,
    }),
    k(0.64, {
      y: -0.38,
      tx: 0.2,
      yaw: 1.15,
      roll: -0.13,
      hy: -0.75,
      legA: { hx: -1.2, hz: -0.2, knee: 0.1, ank: 0.4, ...aim(0.12, 0.8, 0.5) },
      legB: SUP(0.1, 0, 0.5),
      armA: { sx: -0.2, inw: -0.5, ex: -0.1 },
      armB: CUP_MOUTH,
    }),
    // Il se relève sur la jambe qui a fauché : elle revient presque tendue sous lui pendant que le bassin
    // remonte (le pied traîne au ras du sol), et il se redresse en titubant
    k(0.74, { y: -0.18, tx: 0.16, yaw: 0.8, roll: -0.08, hy: -0.4, legA: { hx: -0.95, hz: 0.12, knee: 0.2, ank: 0.3 }, legB: SUP(0.1, 0, 0.4), armA: { sx: -0.3, inw: -0.5, ex: -0.2 }, armB: CUP_MOUTH }),
    k(0.84, { y: 0.04, tx: 0.1, yaw: 0.45, roll: 0.08, hy: -0.15, bx: 0.03, legA: { hx: -0.6, hz: 0.1, knee: 0.35, ank: 0.2 }, legB: SUP(), armA: { sx: -0.5, inw: -0.6, ex: -0.4 }, armB: CUP_MOUTH }),
    k(0.93, { y: 0.03, yaw: 0.12, roll: -0.08, legA: { hx: -0.25, hz: 0.08, knee: 0.5 }, legB: SUP(), armB: CUP_MOUTH }),
    END,
  ],

  // Gourde fracassée : sur la pointe des pieds, les deux mains brandies au-dessus de la tête, puis abattues ensemble.
  gourdSmash: [
    START,
    k(0.25, { tx: -0.18, y: 0.02, yaw: -0.1, hx: -0.1, legB: SUP(0, -0.1, 0.3), armA: OVERHEAD, armB: OVERHEAD }),
    k(hitAt('gourdSmash'), {
      tx: 0.4,
      y: -0.12,
      yaw: 0.1,
      hx: 0.2,
      bz: 0.1,
      legB: SUP(0, -0.1, 0.1),
      armA: { sx: -1.3, inw: 0.45, ex: -0.3, ...aim(1.3, 0.9) },
      armB: { sx: -1.3, inw: 0.5, ex: -0.35 },
    }),
    k(0.7, { tx: 0.3, y: -0.08, hx: 0.12, bz: 0.06, armA: { sx: -1.0, inw: 0.4, ex: -0.8 }, armB: { sx: -1.0, inw: 0.45, ex: -0.8 } }),
    END,
  ],

  // Les Huit Immortels : une gorgée, sept frappes en coupe alternées en tanguant, puis le coup de pied sauté.
  eightImmortals: [
    START,
    k(0.06, { tx: -0.15, roll: 0.1, armA: CUP_LOW, armB: CUP_MOUTH }),
    ...immortalStrikes(),
    k(0.7, { y: -0.14, tx: 0.16, yaw: 0, roll: 0, legA: PUSH_OFF(0.1), legB: SUP(), armA: FLING, armB: FLING }),
    k(hitAt('eightImmortals', 7), {
      y: 0.32,
      tx: -0.3,
      yaw: 0.2,
      hx: 0.12,
      bz: 0.1,
      legA: { hx: -1.7, hz: 0.1, knee: 0.05, ank: -0.2, ...aim(1.4, 1.1) },
      legB: { hx: 0.4, hz: 0.05, knee: 1.6 },
      armA: FLING,
      armB: { sx: -1.5, inw: 0.4, ex: -1.6 },
    }),
    k(0.92, { y: 0.04, tx: -0.05, legA: { hx: -0.6, hz: 0.08, knee: 1.0 }, legB: { hx: 0.2, hz: 0.05, knee: 0.7 }, armA: BACK, armB: BACK }),
    END,
  ],
}
