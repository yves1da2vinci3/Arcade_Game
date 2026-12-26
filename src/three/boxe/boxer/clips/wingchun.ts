/**
 * Wing Chun & Aïkido (Lotus) : tout passe par la ligne centrale, sans grand armé. Le poids passe d'une
 * jambe à l'autre à chaque frappe, et la main libre reste en garde devant la gorge (jamais pendante).
 * - poing en chaîne (`chainPunch`) : poing vertical qui part du sternum, coude bas, droit sur la ligne centrale ;
 * - déviation (`pakSao`) : la main B balaie la garde adverse vers l'intérieur, la main A frappe dans l'ouverture ;
 * - paume (`palmStrike`) : paume ouverte, poignet cassé en arrière, poussée du bassin (paume du dragon) ;
 * - triple paume (`palmTriple`) : trois poussées alternées au plexus en avançant (seule la 3ᵉ compte comme touche) ;
 * - Kotegaeshi (`kotegaeshi`) : les deux mains saisissent le poignet, pivot des hanches, torsion vers le bas ;
 * - coup de pied d'arrêt (`stopKick`, jeet tek) : genou levé, talon droit dans le genou adverse, buste droit,
 *   les deux mains restent en garde ;
 * - irimi-nage (`irimiNage`) : entrée sur le côté, main B à la nuque, avant-bras A en travers du cou, puis
 *   bassin qui descend et bras qui balaie vers le bas et l'arrière (l'adversaire est renversé) ;
 * - posture du Lotus (`lotusStance`) : garde basse tenue, bras avant en bong sao (coude haut, avant-bras incliné),
 *   puis rotation circulaire et renvoi des deux paumes. La simulation saute au renvoi quand la posture contre
 *   un coup (fin de la fenêtre à 60 %) : la posture tenue reste presque immobile, pour que le saut ne se voie pas ;
 * - Tourbillon du Dragon Blanc (`dragonWhirl`, spéciale) : absorption circulaire, six poings en chaîne en
 *   avançant, puis saisie et projection.
 */
import type { ArmPose, Key } from '../moves'
import { BACK, END, START, SUP, aim, hitAt, k } from './util'

/** Poing vertical tendu sur la ligne centrale. */
const CENTER: ArmPose = { sx: -1.55, inw: 0.34, ex: -0.05 }
/**
 * Main de garde arrière (wu sao) : paume dressée devant la gorge, à mi-bras, pas collée au buste
 * (sinon elle se confond avec le torse vu de la caméra).
 */
const WU: ArmPose = { sx: -1.4, inw: 0.3, ex: -1.25, wx: -0.35 }
/** Paume ouverte tendue, poignet cassé en arrière. */
const PALM: ArmPose = { sx: -1.5, inw: 0.25, ex: -0.1, wx: -0.9 }
/** Paume armée devant la poitrine, coude bas, déjà un peu en avant. */
const PALM_SET: ArmPose = { sx: -1.1, inw: 0.28, ex: -1.6, wx: -0.6 }

/** Main avant de garde (man sao), tendue paume dressée. */
const MAN: ArmPose = { sx: -1.45, inw: 0.25, ex: -0.6, wx: -0.35 }
/** Bras en bong sao : coude haut et en dehors, avant-bras incliné vers l'intérieur (bras en aile). */
const BONG: ArmPose = { sx: -1.35, sy: 1.1, inw: 0.55, ex: -1.15, wx: 0.2 }
/** Posture du Lotus tenue (bassin bas, bong sao devant, wu sao derrière). */
const STANCE = { y: -0.1, tx: 0.04, bz: 0.02, armA: BONG, armB: WU }

/** Six poings en chaîne alternés (spéciale) : un poing par impact, l'autre se replie, le bassin avance. */
function chainBurst(): Key[] {
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const a = i % 2 === 0
    const punch = { ...CENTER, ...aim(1.3) }
    return k(hitAt('dragonWhirl', i), {
      yaw: a ? 0.12 : -0.12,
      ty: a ? 0.14 : -0.14,
      tx: 0.16,
      y: -0.05,
      bz: 0.04 + i * 0.02,
      hx: 0.06,
      armA: a ? punch : WU,
      armB: a ? WU : punch,
    })
  })
}

export const WINGCHUN: Record<
  'chainPunch' | 'palmStrike' | 'pakSao' | 'palmTriple' | 'kotegaeshi' | 'stopKick' | 'irimiNage' | 'lotusStance' | 'dragonWhirl',
  Key[]
> = {
  // Poing en chaîne : il part du sternum et file droit, l'autre main reste en garde derrière lui.
  chainPunch: [
    START,
    k(0.16, { yaw: -0.08, ty: -0.12, y: -0.03, bz: -0.02, armA: { sx: -1.25, inw: 0.32, ex: -1.4 }, armB: WU }),
    k(hitAt('chainPunch'), { yaw: 0.2, ty: 0.22, tx: 0.15, y: -0.05, bz: 0.1, hx: 0.07, armA: { ...CENTER, ...aim(1.35) }, armB: WU }),
    k(0.5, { yaw: 0.16, ty: 0.18, tx: 0.14, y: -0.04, bz: 0.09, hx: 0.05, armA: { ...CENTER, ex: -0.2, ...aim(1.35) }, armB: WU }),
    k(0.7, { yaw: 0.04, ty: 0.04, tx: 0.08, y: -0.02, bz: 0.03, armA: { sx: -1.3, inw: 0.32, ex: -1.3, wx: -0.2 }, armB: WU }),
    END,
  ],

  // Déviation (pak sao) : la main B écarte d'un geste circulaire, la main A frappe aussitôt dans l'ouverture.
  pakSao: [
    START,
    k(0.22, { yaw: -0.1, ty: -0.15, armA: { sx: -1.1, inw: 0.35, ex: -1.6 }, armB: { sx: -1.45, sy: 0.3, inw: 0.9, ex: -0.9, wx: -0.4 } }),
    k(hitAt('pakSao'), {
      yaw: 0.3,
      ty: 0.35,
      tx: 0.16,
      bz: 0.07,
      hx: 0.08,
      armA: { ...CENTER, ...aim(1.45) },
      armB: { sx: -1.2, sy: 0.2, inw: 1.05, ex: -1.3, wx: -0.5 },
    }),
    k(0.72, { yaw: 0.15, ty: 0.15, tx: 0.1, armA: BACK, armB: { sx: -1.3, inw: 0.5, ex: -1.2 } }),
    END,
  ],

  // Paume : armée près de la poitrine, puis poussée de tout le corps, poignet cassé en arrière.
  palmStrike: [
    START,
    k(0.2, {
      yaw: -0.3,
      ty: -0.2,
      y: -0.06,
      armA: { sx: -0.8, inw: 0.15, ex: -1.9, wx: -0.6 },
      armB: { sx: -1.5, inw: 0.25, ex: -0.6, wx: -0.5 },
    }),
    k(hitAt('palmStrike'), {
      yaw: 0.45,
      ty: 0.45,
      tx: 0.2,
      cx: 0.06,
      y: -0.08,
      bz: 0.13,
      hx: 0.1,
      armA: { ...PALM, ...aim(1.25) },
      armB: WU,
    }),
    k(0.66, { yaw: 0.25, ty: 0.22, tx: 0.13, y: -0.05, bz: 0.06, armA: { sx: -1.4, inw: 0.3, ex: -0.6, wx: -0.6 }, armB: WU }),
    END,
  ],

  // Triple paume au plexus : droite, gauche, droite, en avançant un peu à chaque poussée.
  palmTriple: [
    START,
    k(0.15, { y: -0.04, tx: 0.1, armA: PALM_SET, armB: PALM_SET }),
    k(0.3, { yaw: 0.25, ty: 0.25, tx: 0.18, y: -0.06, bz: 0.05, armA: { ...PALM, ...aim(1.15) }, armB: PALM_SET }),
    k(0.45, { yaw: -0.2, ty: -0.2, tx: 0.2, y: -0.06, bz: 0.1, armA: PALM_SET, armB: { ...PALM, ...aim(1.15) } }),
    k(hitAt('palmTriple'), {
      yaw: 0.35,
      ty: 0.4,
      tx: 0.26,
      cx: 0.08,
      y: -0.08,
      bz: 0.16,
      hx: 0.1,
      armA: { ...PALM, ...aim(1.15) },
      armB: { sx: -1.0, inw: 0.35, ex: -1.6, wx: -0.4 },
    }),
    k(0.8, { yaw: 0.15, ty: 0.15, tx: 0.12, bz: 0.06, armA: BACK, armB: BACK }),
    END,
  ],

  // Kotegaeshi : les deux mains cueillent le poignet, tirent, puis le bassin pivote et la torsion l'envoie au sol.
  kotegaeshi: [
    START,
    k(0.22, {
      yaw: 0.1,
      ty: 0.1,
      tx: 0.15,
      bz: 0.08,
      armA: { sx: -1.45, inw: 0.2, ex: -0.4, ...aim(1.2, 1.0, 0, 0.8) },
      armB: { sx: -1.35, inw: 0.5, ex: -0.6, ...aim(1.15, 0.95, 0.05, 0.8) },
    }),
    k(0.36, { yaw: -0.2, ty: -0.1, tx: 0.1, y: -0.03, bz: 0.06, armA: { sx: -1.3, inw: 0.35, ex: -0.9 }, armB: { sx: -1.3, inw: 0.55, ex: -0.9 } }),
    k(hitAt('kotegaeshi'), {
      yaw: 0.6,
      ty: 0.45,
      tx: 0.28,
      cx: 0.1,
      y: -0.18,
      bz: 0.1,
      hx: 0.12,
      roll: -0.1,
      // Bras presque tendus vers le bas-avant : les mains tordent le poignet loin du corps, bien visibles
      armA: { sx: -1.25, inw: 0.25, ex: -0.2, wx: 0.4 },
      armB: { sx: -1.3, inw: 0.38, ex: -0.3 },
      legA: { hx: -0.35, hz: 0.15, knee: 0.7, plant: 1 },
      legB: { hx: 0.4, hz: 0.12, knee: 0.6, plant: 1 },
    }),
    k(0.72, {
      yaw: 0.45,
      ty: 0.3,
      tx: 0.22,
      y: -0.13,
      bz: 0.06,
      armA: { sx: -1.1, inw: 0.25, ex: -0.4 },
      armB: { sx: -1.15, inw: 0.35, ex: -0.5 },
      legA: { hx: -0.3, hz: 0.14, knee: 0.6, plant: 1 },
      legB: { hx: 0.35, hz: 0.12, knee: 0.5, plant: 1 },
    }),
    END,
  ],

  // Coup de pied d'arrêt (jeet tek) : genou levé, talon droit dans le genou adverse, buste droit, mains en garde
  stopKick: [
    START,
    k(0.08, { y: -0.02, bz: -0.02, legA: { hx: -0.3, hz: 0.04, knee: 0.9, ank: 0.15 }, legB: SUP(), armA: MAN, armB: WU }),
    k(0.18, { y: -0.03, tx: -0.02, yaw: 0.05, legA: { hx: -1.0, hz: 0.02, knee: 1.75 }, legB: SUP(), armA: MAN, armB: WU }),
    k(0.3, { y: -0.04, tx: -0.04, yaw: 0.08, legA: { hx: -0.95, hz: 0.02, knee: 1.5, ...aim(0.5, 0.95, 0, 0) }, legB: SUP(0, -0.1, 0.05), armA: MAN, armB: WU }),
    k(0.38, { y: -0.04, tx: -0.07, yaw: 0.1, bz: 0.03, legA: { hx: -0.9, hz: 0.02, knee: 0.7, ank: -0.2, ...aim(0.5, 0.95, 0, 0.55) }, legB: SUP(0, -0.1, 0.08), armA: MAN, armB: WU }),
    k(hitAt('stopKick'), {
      y: -0.03,
      tx: -0.1,
      yaw: 0.12,
      bz: 0.06,
      hx: 0.04,
      legA: { hx: -0.85, hz: 0.02, knee: 0.05, ank: -0.35, ...aim(0.5, 0.95) },
      legB: SUP(0, -0.1, 0.1),
      armA: { ...MAN, sx: -1.5 },
      armB: WU,
    }),
    k(0.56, { y: -0.03, tx: -0.09, yaw: 0.11, bz: 0.05, legA: { hx: -0.85, hz: 0.02, knee: 0.2, ank: -0.3, ...aim(0.5, 0.95, 0, 0.7) }, legB: SUP(0, -0.1, 0.1), armA: MAN, armB: WU }),
    k(0.7, { y: -0.03, tx: -0.05, yaw: 0.07, bz: 0.02, legA: { hx: -0.95, hz: 0.02, knee: 1.6 }, legB: SUP(), armA: MAN, armB: WU }),
    k(0.85, { y: 0, legA: { hx: -0.75, hz: 0.04, knee: 1.5, ank: 0.1 }, legB: SUP(), armA: MAN, armB: WU }),
    k(0.93, { legA: { hx: -0.45, hz: 0.04, knee: 1.05, ank: 0.1 }, legB: SUP() }),
    END,
  ],

  // Irimi-nage : entrée sur le côté, main B à la nuque, avant-bras A en travers du cou, puis le bassin descend
  // et le bras balaie vers le bas et l'arrière : l'adversaire bascule par-dessus.
  irimiNage: [
    START,
    k(0.16, {
      yaw: -0.35,
      ty: -0.2,
      y: -0.06,
      bz: 0.1,
      tx: 0.08,
      armA: { sx: -0.7, inw: 0.15, ex: -1.3 },
      armB: { sx: -1.75, inw: 0.2, ex: -0.5, wx: -0.3 },
      legA: { hx: -0.3, hz: 0.14, knee: 0.45, plant: 1 },
      legB: { hx: 0.3, hz: 0.1, knee: 0.4, plant: 1 },
    }),
    k(0.36, {
      yaw: -0.05,
      ty: 0.05,
      y: -0.08,
      bz: 0.12,
      tx: 0.1,
      armA: { sx: -1.65, sy: 0.6, inw: 0.45, ex: -0.45 },
      armB: { sx: -1.45, inw: 0.55, ex: -1.2 },
      legA: { hx: -0.35, hz: 0.15, knee: 0.55, plant: 1 },
      legB: { hx: 0.35, hz: 0.11, knee: 0.45, plant: 1 },
    }),
    k(hitAt('irimiNage'), {
      yaw: 0.55,
      ty: 0.45,
      y: -0.16,
      tx: 0.18,
      bz: 0.12,
      hx: 0.08,
      roll: -0.06,
      armA: { sx: -1.15, sy: 0.9, inw: 0.15, ex: -0.2 },
      armB: { sx: -1.05, inw: 0.5, ex: -1.1 },
      legA: { hx: -0.45, hz: 0.16, knee: 0.8, plant: 1 },
      legB: { hx: 0.4, hz: 0.12, knee: 0.55, plant: 1 },
    }),
    k(0.72, {
      yaw: 0.65,
      ty: 0.45,
      y: -0.14,
      tx: 0.14,
      bz: 0.1,
      roll: -0.05,
      armA: { sx: -0.7, sy: 1.0, inw: 0.0, ex: -0.25 },
      armB: { sx: -1.1, inw: 0.4, ex: -1.2 },
      legA: { hx: -0.42, hz: 0.16, knee: 0.75, plant: 1 },
      legB: { hx: 0.38, hz: 0.12, knee: 0.5, plant: 1 },
    }),
    k(0.86, { yaw: 0.3, ty: 0.2, y: -0.06, tx: 0.06, bz: 0.04, armA: BACK, armB: WU, legA: { hx: -0.25, hz: 0.12, knee: 0.4, plant: 1 }, legB: { hx: 0.22, hz: 0.1, knee: 0.35, plant: 1 } }),
    END,
  ],

  // Posture du Lotus : garde basse tenue (bong sao), puis rotation circulaire et renvoi des deux paumes
  lotusStance: [
    START,
    k(0.12, STANCE),
    k(0.36, { ...STANCE, y: -0.11, ty: 0.03, bz: 0.03 }),
    k(0.6, STANCE),
    k(0.7, { y: -0.1, yaw: -0.3, ty: -0.25, tx: 0.06, armA: { sx: -1.0, sy: 0.5, inw: 0.7, ex: -1.4 }, armB: { sx: -1.5, inw: 0.1, ex: -0.9, wx: -0.4 } }),
    k(hitAt('lotusStance'), {
      y: -0.12,
      yaw: 0.15,
      ty: 0.2,
      tx: 0.2,
      bz: 0.1,
      hx: 0.08,
      armA: { ...PALM, ...aim(1.0, 1.1) },
      armB: { ...PALM, ...aim(0.95, 1.1) },
    }),
    k(0.9, { y: -0.06, yaw: 0.06, ty: 0.08, tx: 0.1, bz: 0.04, armA: { sx: -1.3, inw: 0.3, ex: -0.7, wx: -0.5 }, armB: WU }),
    END,
  ],

  // Tourbillon du Dragon Blanc : absorption circulaire, six poings en chaîne en avançant, saisie, projection.
  dragonWhirl: [
    START,
    k(0.1, { yaw: -0.6, ty: -0.3, y: -0.08, tx: 0.1, armA: { sx: -1.6, sy: 0.8, inw: -0.3, ex: -0.6 }, armB: { sx: -1.0, inw: 0.6, ex: -1.2 } }),
    k(0.17, { yaw: 0.2, ty: 0.1, y: -0.06, tx: 0.15, armA: { sx: -1.4, sy: 0.3, inw: 0.6, ex: -1.0 }, armB: { sx: -1.4, inw: 0.4, ex: -1.0 } }),
    ...chainBurst(),
    k(0.72, { yaw: -0.4, ty: -0.3, tx: 0.1, y: 0.02, bz: 0.12, armA: { sx: -2.2, inw: 0.2, ex: -0.8 }, armB: { sx: -2.1, inw: 0.3, ex: -0.9 } }),
    k(hitAt('dragonWhirl', 6), {
      yaw: 0.8,
      ty: 0.6,
      tx: 0.6,
      cx: 0.18,
      y: -0.2,
      bz: 0.15,
      hx: 0.15,
      armA: { sx: -0.9, inw: 0.4, ex: -0.3, ...aim(0.6, 0.9) },
      armB: { sx: -0.95, inw: 0.5, ex: -0.4 },
      legA: { hx: -0.45, hz: 0.15, knee: 0.8, plant: 1 },
      legB: { hx: 0.45, hz: 0.12, knee: 0.5, ank: 0.3, plant: 1 },
    }),
    k(0.93, { yaw: 0.5, ty: 0.3, tx: 0.35, y: -0.12, bz: 0.08, armA: BACK, armB: BACK }),
    END,
  ],
}
