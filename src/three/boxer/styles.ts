/**
 * Styles de combat : garde, appuis, rebond et marche propres à chaque perso.
 * Utilisés partout où le boxeur est en garde : ring, portraits du choix des persos, galerie.
 *
 * Garde « orthodoxe » : pied et bras gauches devant. Le bassin se met de profil (`blade`),
 * le buste se redresse en partie et la tête reste face à l'adversaire.
 */
import type { CharacterId } from '../../game/characters'
import type { LegPose } from './moves'

/**
 * Position du centre d'un gant en garde, résolue en angles par IK (`armIK`, BoxerModel.tsx).
 * Repère de la poitrine, en mètres pour un boxeur de référence (mis à la taille des bras du modèle) :
 * x vers la gauche du boxeur depuis l'axe du corps, y au-dessus de la ligne des épaules, z devant.
 * Repères : menton ≈ +0,10, yeux ≈ +0,22 ; le visage est ≈ 0,10 devant la ligne des épaules.
 * `pole` : direction du coude (x positif = vers l'extérieur du corps, y négatif = vers le bas).
 */
export interface GloveTarget {
  x: number
  y: number
  z: number
  pole: [number, number, number]
  /** Poignet : positif = gant cassé vers l'avant. */
  wx?: number
}

export interface FightStyle {
  /** Gant avant (gauche) et arrière (droit) en garde. */
  lead: GloveTarget
  rear: GloveTarget
  /** Bouton Garde maintenu : gant gauche (le droit est son miroir). */
  block: GloveTarget
  /** Appuis : jambe avant (gauche) et arrière (droite). Les pieds restent ancrés au sol. */
  legLead: LegPose
  legRear: LegPose
  /** Profil du bassin (radians, positif = épaule gauche vers l'avant). */
  blade: number
  /** Inclinaison du buste vers l'avant, voûte de la poitrine, menton rentré. */
  lean: number
  chest: number
  headX: number
  /** Abaissement du bassin (genoux fléchis). */
  crouch: number
  /** Rebond : fréquence (rad/s), amplitude verticale, balancement latéral du bassin. */
  bounce: { freq: number; amp: number; sway: number }
  /** Marche : cadence et amplitude du pas. */
  walk: { freq: number; stride: number }
  /** Jeu de jambes en déplacement (pas chassés) : longueur d'un cycle (unités du modèle), hauteur du pied levé, creux du bassin aux appuis. */
  footwork: { len: number; lift: number; dip: number }
  /** Esquive propre au style (signature lisible depuis le canapé, cf. `dashPose` dans BoxerModel.tsx). */
  dash: DashId
}

/**
 * Signatures d'esquive : pas chassé lourd (titan), petit saut pivoté (nova), slip arrière-latéral (flash),
 * esquive muay jambe chargée (kobra), irimi en diagonale (ken), pas pivoté du Wing Chun (mantis), tenkan d'aïkido
 * (lotus), chute ivre rattrapée (jinsoo), esquiva de capoeira.
 */
export type DashId = 'titan' | 'nova' | 'flash' | 'kobra' | 'ken' | 'mantis' | 'lotus' | 'jinsoo' | 'esquiva'

/**
 * Capoeira : jamais immobile. À l'arrêt, la ginga (showClips.ts) remplace cette garde ; elle sert
 * de point de départ aux coups, à la marche et à la garde haute : bas sur les appuis, pieds écartés,
 * un bras replié devant le visage, l'autre ouvert en balancier.
 * Garde de Zumbi (Ken était capoeiriste avant de passer au karaté).
 */
export const CAPOEIRA_STYLE: FightStyle = {
  lead: { x: -0.02, y: 0.1, z: 0.34, pole: [0.6, -0.55, 0] },
  rear: { x: -0.3, y: -0.34, z: 0.2, pole: [0.6, -0.6, -0.4] },
  block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
  legLead: { hx: -0.22, hz: 0.2, knee: 0.5, plant: 1 },
  legRear: { hx: 0.26, hz: 0.2, knee: 0.5, ank: 0.3, plant: 1 },
  blade: 0.25,
  lean: 0.2,
  chest: 0.04,
  headX: 0.02,
  crouch: -0.14,
  bounce: { freq: 3.7, amp: 0.03, sway: 0.08 },
  walk: { freq: 10, stride: 0.6 },
  footwork: { len: 0.5, lift: 0.05, dip: 0.04 },
  dash: 'esquiva',
}

export const STYLES: Record<CharacterId, FightStyle> = {
  // Boxe anglaise, poids lourd : accroupi, coudes serrés au corps, menton rentré, épaules roulées.
  titan: {
    // Gant avant à hauteur du menton, bien devant ; gant arrière sous le menton ; coudes serrés aux côtes
    lead: { x: 0.1, y: 0.03, z: 0.38, pole: [0.2, -1, -0.1] },
    rear: { x: -0.12, y: 0.01, z: 0.22, pole: [0.15, -1, -0.1] },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.34, hz: 0.08, knee: 0.42, plant: 1 },
    legRear: { hx: 0.3, hz: 0.08, knee: 0.42, ank: 0.2, plant: 1 },
    blade: 0.38,
    lean: 0.2,
    chest: 0.14,
    headX: 0.12,
    crouch: -0.07,
    bounce: { freq: 4.2, amp: 0.022, sway: 0.035 },
    walk: { freq: 9, stride: 0.5 },
    footwork: { len: 0.4, lift: 0.05, dip: 0.03 },
    dash: 'titan',
  },
  // Taekwondo : de profil, mains basses, poids sur la jambe arrière, rebonds hauts et élastiques.
  nova: {
    // Bras avant bas et long devant (hauteur du plexus), gant arrière devant la poitrine
    lead: { x: 0.16, y: -0.36, z: 0.42, pole: [0.3, -1, -0.2] },
    rear: { x: -0.06, y: -0.08, z: 0.22, pole: [0.3, -1, 0] },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.4, hz: 0.03, knee: 0.22, ank: 0.25, plant: 1 },
    legRear: { hx: 0.34, hz: 0.05, knee: 0.42, ank: 0.25, plant: 1 },
    blade: 1.05,
    lean: -0.02,
    chest: -0.03,
    headX: 0.05,
    crouch: -0.03,
    bounce: { freq: 6.6, amp: 0.06, sway: 0 },
    walk: { freq: 12, stride: 0.6 },
    footwork: { len: 0.5, lift: 0.11, dip: 0.02 },
    dash: 'nova',
  },
  // Kickboxing : garde haute, gants aux tempes, profil léger, sautillement rapide sur l'avant du pied.
  flash: {
    // Garde haute, gants à hauteur des joues de part et d'autre du visage, gant avant plus loin
    lead: { x: 0.14, y: 0.14, z: 0.42, pole: [0.3, -1, 0] },
    rear: { x: -0.12, y: 0.1, z: 0.2, pole: [0.3, -1, 0] },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.3, hz: 0.05, knee: 0.28, ank: 0.15, plant: 1 },
    legRear: { hx: 0.3, hz: 0.06, knee: 0.32, ank: 0.35, plant: 1 },
    blade: 0.5,
    lean: 0.1,
    chest: 0.04,
    headX: 0.12,
    crouch: -0.03,
    bounce: { freq: 8.6, amp: 0.04, sway: 0.01 },
    walk: { freq: 13, stride: 0.55 },
    footwork: { len: 0.48, lift: 0.085, dip: 0.02 },
    dash: 'flash',
  },
  // Muay-thaï : presque de face, droite et haute, garde hermétique, jambe avant légère (talon levé),
  // balancement rythmé d'un côté à l'autre plutôt que des rebonds.
  kobra: {
    // Garde hermétique (« Iron Fang ») : gants hauts collés au visage, à hauteur des yeux,
    // coudes serrés contre les côtes, avant-bras verticaux qui couvrent les flancs
    lead: { x: 0.09, y: 0.16, z: 0.27, pole: [0.15, -1, -0.15] },
    rear: { x: -0.1, y: 0.15, z: 0.2, pole: [0.15, -1, -0.15] },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.14, hz: 0.03, knee: 0.24, ank: 0.55, plant: 1 },
    legRear: { hx: 0.12, hz: 0.06, knee: 0.2, plant: 1 },
    blade: 0.16,
    lean: 0,
    chest: 0.02,
    // Menton rentré derrière les gants
    headX: 0.16,
    crouch: -0.01,
    bounce: { freq: 2.3, amp: 0.014, sway: 0.06 },
    walk: { freq: 9.5, stride: 0.45 },
    footwork: { len: 0.4, lift: 0.06, dip: 0.015 },
    dash: 'kobra',
  },
  // Karaté full contact (Kyokushin) : debout, presque de face, poings fermés hauts devant le menton,
  // coudes serrés qui protègent les côtes (les poings frappent au corps, les pieds vont à la tête).
  // Appuis à largeur d'épaules, petit sautillement sur place.
  ken: {
    // Poing avant devant le menton, à distance de bras plié ; poing arrière contre la joue
    lead: { x: 0.08, y: 0.06, z: 0.36, pole: [0.15, -1, -0.15] },
    rear: { x: -0.1, y: 0.06, z: 0.18, pole: [0.15, -1, -0.15] },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.26, hz: 0.06, knee: 0.3, plant: 1 },
    legRear: { hx: 0.24, hz: 0.08, knee: 0.32, ank: 0.25, plant: 1 },
    blade: 0.35,
    lean: 0.06,
    chest: 0.02,
    headX: 0.1,
    crouch: -0.04,
    bounce: { freq: 5.2, amp: 0.025, sway: 0.02 },
    walk: { freq: 10.5, stride: 0.55 },
    footwork: { len: 0.44, lift: 0.035, dip: 0.025 },
    dash: 'ken',
  },
  // Wing Chun aux couteaux papillon (Koffi) : garde mesurée sur le clip extrait de sa garde (`horse_stance_guard`,
  // Chum Kiu, video-to-motion/tools/pose_report.py) : buste droit (4°), bassin tourné d'environ 20°, appuis
  // écartés, genoux fléchis (0,4), poids au centre. Les deux lames devant le sternum, coudes bas, la main avant
  // plus loin que la main arrière. Les coups codés à la main (clips/mantis.ts) partent de ces appuis.
  mantis: {
    lead: { x: 0.08, y: 0.0, z: 0.5, pole: [0.3, -1, -0.1], wx: 0.2 },
    rear: { x: -0.04, y: 0.03, z: 0.34, pole: [0.3, -1, -0.1], wx: 0.2 },
    block: { x: 0.07, y: 0.28, z: 0.2, pole: [0.2, -1, 0.2], wx: 0.2 },
    legLead: { hx: -0.05, hz: 0.18, knee: 0.42, plant: 1 },
    legRear: { hx: 0.12, hz: 0.1, knee: 0.4, ank: 0.05, plant: 1 },
    blade: 0.35,
    lean: 0.07,
    chest: 0.03,
    headX: 0.05,
    crouch: -0.06,
    bounce: { freq: 2.2, amp: 0.008, sway: 0.03 },
    walk: { freq: 10, stride: 0.5 },
    footwork: { len: 0.42, lift: 0.03, dip: 0.015 },
    dash: 'mantis',
  },
  // Wing Chun (Lotus) : presque de face, tout sur la ligne centrale. Main avant tendue devant le sternum
  // (man sao), main arrière juste derrière elle (wu sao), coudes bas. Genoux fléchis et rentrés
  // (yee jee kim yeung ma), poids au centre ; elle se déplace en pas glissés, sans rebond.
  lotus: {
    // Man sao / wu sao à hauteur de gorge, bien devant elle : paume avant dressée sur la ligne centrale,
    // main arrière à mi-bras, coudes bas. Hors de la masse du buste, les mains restent lisibles de la caméra.
    lead: { x: 0.06, y: 0.06, z: 0.5, pole: [0.25, -1, -0.1], wx: -0.35 },
    rear: { x: -0.02, y: 0.11, z: 0.32, pole: [0.3, -1, -0.1], wx: -0.4 },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.14, hz: 0.06, knee: 0.5, plant: 1 },
    legRear: { hx: 0.12, hz: 0.07, knee: 0.5, ank: 0.1, plant: 1 },
    blade: 0.18,
    lean: 0.04,
    chest: 0.03,
    headX: 0.08,
    crouch: -0.07,
    // Souple sur les genoux : léger rebond et transfert du poids d'une jambe à l'autre
    bounce: { freq: 2.2, amp: 0.014, sway: 0.035 },
    walk: { freq: 10, stride: 0.45 },
    footwork: { len: 0.38, lift: 0.03, dip: 0.02 },
    dash: 'lotus',
  },
  // Zui Quan : garde de l'homme ivre. Main avant en coupe près de la bouche (il boit), main arrière basse et
  // ouverte, poids sur la jambe arrière, buste en retrait. Le tangage s'y ajoute (mods.sway, BoxerModel.tsx).
  jinsoo: {
    lead: { x: 0.02, y: 0.1, z: 0.22, pole: [0.35, -0.8, 0.1], wx: 0.6 },
    rear: { x: -0.14, y: -0.36, z: 0.16, pole: [0.5, -0.8, -0.2], wx: -0.2 },
    block: { x: 0.07, y: 0.24, z: 0.17, pole: [0.05, -1, 0.3] },
    legLead: { hx: -0.2, hz: 0.05, knee: 0.25, ank: 0.15, plant: 1 },
    legRear: { hx: 0.14, hz: 0.1, knee: 0.6, ank: 0.1, plant: 1 },
    blade: 0.3,
    lean: -0.05,
    chest: -0.02,
    headX: 0.02,
    crouch: -0.06,
    bounce: { freq: 1.6, amp: 0.01, sway: 0.04 },
    walk: { freq: 8, stride: 0.5 },
    footwork: { len: 0.44, lift: 0.05, dip: 0.035 },
    dash: 'jinsoo',
  },
  // Capoeira (Zumbi) : ginga à l'arrêt (showClips.ts), esquiva en dash
  zumbi: CAPOEIRA_STYLE,
}

