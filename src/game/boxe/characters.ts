/** Les boxeurs jouables : fiche, statistiques, bonus de gameplay et apparence 3D. */
import type { ClipId } from './kits'

export type CharacterId = 'titan' | 'nova' | 'flash' | 'kobra' | 'ken' | 'mantis' | 'lotus' | 'jinsoo' | 'zumbi'

export interface CharacterLook {
  skin: string
  /** Échelle globale du modèle. */
  scale: number
  /** Largeur d'épaules / volume du buste (1 = gabarit moyen). */
  shoulders: number
  chest: number
  hair: 'curly' | 'locs' | 'spiky' | 'braid' | 'bald'
  hairColor: string
  /** Couleur des locks (Nova), si différente des cheveux. */
  locColor?: string
  beadColor?: string
  beard?: boolean
  headwear: { kind: 'band' | 'visor' | 'hood' | 'none'; color: string }
  top: { kind: 'tank' | 'bra' | 'jacket'; color: string; trim: string; inner?: string }
  gloves: { L: string; R: string; glow?: string; metalR?: boolean; tape?: boolean; bare?: boolean }
  bottoms: { kind: 'shorts' | 'pants'; color: string; trim: string }
  boots: string
  /** Ceinture (sinon la bordure du short). */
  belt?: string
  /** Modèle glTF riggé (remplace le modèle procédural, qui sert alors de repli pendant le chargement). */
  model?: string
  /**
   * Animation du modèle glTF jouée telle quelle en danse de victoire (ex. le flare de Mantis),
   * à la place des poses de showClips.ts. Cuite sur le squelette du jeu par scripts/models/rigged.mjs.
   */
  danceClip?: string
  /**
   * Danse jouée une seule fois (à la cadence `rate`), puis tenue : sa fin, à partir de la fraction `from` (0..1), va
   * et vient lentement au lieu de reboucler sur le début (Kobra : elle reste à genoux, bras au ciel).
   * Absent : la danse tourne en boucle.
   */
  danceHold?: { from: number; rate: number }
  /**
   * Coups joués par l'animation du modèle glTF du même nom (mocap de Jin-Soo), calée sur l'avancement du coup,
   * par-dessus la pose du rig (clips de poses en repli). Cuites par scripts/models/rigged.mjs (`bakeClip`).
   */
  moveClips?: ClipId[]
  /**
   * Animations capturées du modèle glTF jouées hors des coups (Nova) : garde, déplacements, blocage, coup
   * encaissé, K.O. Cf. `animateRig` (BoxerModel.tsx). Absent : pose du rig procédural.
   */
  mocap?: MocapLook
}

/** Clip du modèle : nom de l'animation glTF et durée (secondes). `speed` : vitesse de marche naturelle (m/s). */
interface MocapClip {
  clip: string
  dur: number
  speed?: number
  /** Joué en boucle (sur son temps) plutôt qu'une fois puis tenu. */
  loop?: boolean
  /** Esquive (`dash`) jouée face à l'adversaire (Ken : plongeon sur place), sans tourner vers la direction du dash. */
  facing?: boolean
  /**
   * Entrée : part du geste (après la marche, 0..1) où le clip démarre ; avant, sa première image est tenue. Pour
   * qu'une acrobatie ou un bras devant le visage tombe dans le plan large, pas pendant le gros plan de la réplique.
   */
  from?: number
}

interface MocapLook {
  /** Garde au repos (boucle). */
  idle: string
  /**
   * Pas en arrière et pas chassés, sur place, en boucle ; la marche avant rejoue le recul à l'envers.
   * Absents (Zumbi) : en déplacement, la garde au repos (`idle`, la ginga) est jouée plus vite.
   */
  back?: MocapClip
  left?: MocapClip
  right?: MocapClip
  /**
   * Marche sur place jouée dans toutes les directions (Jin-Soo : marche titubante), cadence selon la vitesse ;
   * à reculons, jouée à l'envers. `back` / `left` / `right` passent avant s'ils existent.
   */
  walk?: MocapClip
  /** Marche avant sur place, en boucle (Lotus) : sinon le recul (`back`) rejoué à l'envers. */
  fwd?: MocapClip
  /** Blocage : le geste monte puis reste tenu sur sa dernière image (ou boucle, `loop`). */
  guard: MocapClip
  /** Coup dévié (`mods.parry`), joué une fois. Absent : la garde reste tenue. */
  parry?: MocapClip
  /** Coup encaissé, joué une fois. Absent : rig procédural. */
  hit?: MocapClip
  /** K.O. : chute jouée une fois, puis figée au sol. Absent : rig procédural (la racine fait la chute). */
  ko?: MocapClip
  /** Geste d'entrée sur le ring, après la marche, étiré sur la durée du geste. Absent : pose procédurale. */
  entrance?: MocapClip
  /**
   * Part du geste d'entrée (après la marche, 0..1) à partir de laquelle la garde capturée (`idle`) prend le relais de la
   * pose procédurale (Nova : après son salut), pour enchaîner sur le combat sans changer de pose.
   */
  entranceIdle?: number
  /**
   * Esquive capturée (Jin-Soo : roulade), jouée une fois sur `dur` secondes depuis le début du dash (plus long
   * que le dash lui-même : la réception), le boxeur tourné vers sa direction d'esquive. Absent : esquive procédurale.
   */
  dash?: MocapClip & {
    /** Un geste par direction d'esquive, dans le repère du boxeur (Titan) : remplace `clip`. */
    dirs?: { fwd: string; back: string; left: string; right: string }
  }
  /** Pivot sur place vers sa gauche ou sa droite, en boucle, quand il tourne à l'arrêt ; `speed` : vitesse naturelle (rad/s). */
  turn?: { left: MocapClip; right: MocapClip }
}

export interface CharacterMods {
  /** Multiplicateur de dégâts (dérivé de la Force). */
  dmg: number
  /** Multiplicateur de vitesse de déplacement (dérivé de la Vitesse). */
  speed: number
  knockback: number
  dashCooldown: number
  staminaRegen: number
  guardReduction: number
  /** Bonus de dégâts d'un coup porté juste après un blocage réussi. */
  counterBonus: number
  /** La fenêtre de contre (counterBonus) s'ouvre aussi à la fin d'une esquive, pas seulement après un blocage. */
  dashCounter: boolean
  /**
   * Mains collantes (Lotus) : une garde levée depuis peu dévie le coup (aucun dégât, l'attaquant est sonné,
   * riposte ouverte) ; un coup lourd est retourné en projection.
   */
  parry: boolean
  /**
   * Ivresse (Jin-Soo) : il tangue en permanence (phase `sway` du snapshot). Penché en arrière, au repos et
   * sans garde, les coups hauts passent dans le vide ; sa marche titube (vitesse de 0,8× à 1,2×).
   */
  sway: boolean
  /** Bonus de dégâts d'un contre : coup qui touche un adversaire en plein démarrage de son coup. */
  counterHit: number
  /** Piège de l'ivrogne : GAUCHE qui a touché s'annule vers DROITE entre 60 et 85 % du coup (kit : `piege`). */
  trap: boolean
  /**
   * Esquiva (Zumbi) : sa garde est accroupie au ras du sol ; les coups hauts (hors balayage et spéciale)
   * passent au-dessus de lui au lieu d'être bloqués, et sa riposte s'ouvre.
   */
  lowGuard: boolean
}

interface Character {
  id: CharacterId
  name: string
  /** Nom complet, s'il diffère du nom court des cartes (fiche du perso). */
  fullName?: string
  /** Style de combat (garde et animations : three/boxe/boxer/styles.ts ; coups : game/boxe/kits.ts). */
  className: string
  tagline: string
  /** Réplique de l'entrée sur le ring (sous-titre). */
  quote: string
  /** Nom de la spéciale (bouton à recharge longue : game/boxe/kits.ts). */
  special: string
  accent: string
  stats: { force: number; vitesse: number }
  perk: string
  mods: CharacterMods
  look: CharacterLook
}

const dmgFromForce = (f: number) => 0.55 + f * 0.0055
const speedFromVitesse = (v: number) => 0.6 + v * 0.005

const BASE_MODS = { knockback: 1, dashCooldown: 1.5, staminaRegen: 1, guardReduction: 0.8, counterBonus: 0, dashCounter: false, parry: false, sway: false, counterHit: 0, trap: false, lowGuard: false }

export const CHARACTERS: Record<CharacterId, Character> = {
  titan: {
    id: 'titan',
    name: 'Titan',
    className: 'Boxe anglaise',
    tagline: 'Boxe anglaise • Coups dévastateurs',
    quote: "Un seul coup. C'est tout ce qu'il me faut.",
    special: 'Coup de Tonnerre',
    accent: '#ffd23a',
    stats: { force: 95, vitesse: 55 },
    perk: 'Recul des coups ×1,3',
    mods: { ...BASE_MODS, dmg: dmgFromForce(95), speed: speedFromVitesse(55), knockback: 1.3 },
    look: {
      skin: '#5a3620',
      scale: 1.08,
      shoulders: 1.22,
      chest: 1.12,
      hair: 'curly',
      hairColor: '#140c08',
      beard: true,
      headwear: { kind: 'band', color: '#e0262f' },
      top: { kind: 'tank', color: '#d6232f', trim: '#f4f1ea' },
      gloves: { L: '#ece8e2', R: '#ece8e2', tape: true },
      bottoms: { kind: 'shorts', color: '#c81e2a', trim: '#f4f1ea' },
      boots: '#d32a2e',
      belt: '#e0b23a',
      model: `${import.meta.env.BASE_URL}models/titan.glb`,
      danceClip: 'dance',
      // Captures Mixamo de son propre modèle (New_Titan/), assemblées par Titan/cascadeur/outils
      moveClips: ['titanJab', 'titanCross', 'titanHook', 'titanBody', 'titanUppercut', 'titanThunder'],
      mocap: {
        idle: 'idle',
        fwd: { clip: 'walk', dur: 0.933, speed: 0.98 },
        back: { clip: 'back', dur: 0.833, speed: 0.83 },
        left: { clip: 'left', dur: 0.8, speed: 0.65 },
        right: { clip: 'right', dur: 0.833, speed: 0.83 },
        turn: { left: { clip: 'turnL', dur: 0.6, speed: 1.95 }, right: { clip: 'turnR', dur: 0.6, speed: 2.73 } },
        guard: { clip: 'guard', dur: 2.2, loop: true },
        hit: { clip: 'stun', dur: 1.55 },
        dash: { clip: 'dashF', dur: 0.5, facing: true, dirs: { fwd: 'dashF', back: 'dashB', left: 'dashL', right: 'dashR' } },
        entrance: { clip: 'entrance', dur: 4.32 },
      },
    },
  },
  nova: {
    id: 'nova',
    name: 'Nova',
    className: 'Taekwondo',
    tagline: 'Taekwondo • Esquives ultra-rapides',
    quote: "Tu me vois ? Plus maintenant.",
    special: 'Pas de Comète',
    accent: '#4fd8ff',
    stats: { force: 70, vitesse: 92 },
    perk: 'Esquive rechargée en 1 s',
    mods: { ...BASE_MODS, dmg: dmgFromForce(70), speed: speedFromVitesse(92), dashCooldown: 1.0 },
    look: {
      skin: '#6e4128',
      scale: 0.96,
      shoulders: 0.92,
      chest: 0.92,
      hair: 'locs',
      hairColor: '#1a1210',
      locColor: '#1fb5a8',
      beadColor: '#ffd23a',
      headwear: { kind: 'visor', color: '#3fd0ff' },
      top: { kind: 'bra', color: '#141820', trim: '#3fd0ff' },
      gloves: { L: '#59dcff', R: '#59dcff', glow: '#2fc8ff' },
      bottoms: { kind: 'shorts', color: '#16a3b8', trim: '#0d2630' },
      boots: '#e8f6ff',
      model: `${import.meta.env.BASE_URL}models/nova.glb`,
      danceClip: 'dance',
      // Rig Mixamo : tous ses coups et ses états sont des animations capturées (scripts/build-nova.mjs)
      moveClips: ['novaJab', 'novaCross', 'novaSide', 'novaRound', 'novaJump', 'novaFlying', 'novaHurricane', 'novaDouble'],
      mocap: {
        idle: 'idle',
        entranceIdle: 0.51,
        back: { clip: 'back', dur: 0.8, speed: 0.78 },
        left: { clip: 'left', dur: 0.667, speed: 3.6 },
        right: { clip: 'right', dur: 0.667, speed: 3.6 },
        guard: { clip: 'guard', dur: 1.6, loop: true },
        hit: { clip: 'hit', dur: 1.1 },
      },
    },
  },
  flash: {
    id: 'flash',
    name: 'Flash',
    className: 'Kickboxing',
    tagline: 'Kickboxing • Combos en rafale',
    quote: "Cligne des yeux. C'est déjà fini.",
    special: 'Rafale Éclair',
    accent: '#ffd23a',
    stats: { force: 65, vitesse: 96 },
    perk: 'Endurance régénérée ×1,35',
    mods: { ...BASE_MODS, dmg: dmgFromForce(65), speed: speedFromVitesse(96), staminaRegen: 1.35 },
    look: {
      skin: '#d9a272',
      scale: 1.0,
      shoulders: 1.0,
      chest: 1.0,
      hair: 'spiky',
      hairColor: '#15121c',
      headwear: { kind: 'none', color: '#000000' },
      top: { kind: 'jacket', color: '#2140b8', trim: '#ffd23a', inner: '#16161f' },
      gloves: { L: '#1c1c24', R: '#f2b51d', metalR: true },
      bottoms: { kind: 'pants', color: '#1a2350', trim: '#f2b51d' },
      boots: '#15121c',
      model: `${import.meta.env.BASE_URL}models/flash.glb`,
      danceClip: 'dance',
      // Captures Mixamo de son propre modèle (New_Flash/, New_Titan/), assemblées par Flash/cascadeur/outils
      moveClips: ['flashJab', 'flashLow', 'flashOneTwo', 'flashLowHeavy', 'flashFeint', 'flashThunder', 'flashHigh', 'flashHook', 'flashSuperman', 'flashFlurry'],
      mocap: {
        idle: 'idle',
        fwd: { clip: 'walk', dur: 0.933, speed: 0.98 },
        back: { clip: 'back', dur: 0.833, speed: 0.83 },
        left: { clip: 'left', dur: 0.8, speed: 0.65 },
        right: { clip: 'right', dur: 0.833, speed: 0.83 },
        turn: { left: { clip: 'turnL', dur: 0.6, speed: 1.95 }, right: { clip: 'turnR', dur: 0.6, speed: 2.73 } },
        guard: { clip: 'guard', dur: 2.97, loop: true },
        hit: { clip: 'stun', dur: 1.55 },
        dash: { clip: 'dashF', dur: 0.5, facing: true, dirs: { fwd: 'dashF', back: 'dashB', left: 'dashL', right: 'dashR' } },
        entrance: { clip: 'entrance', dur: 4.27 },
      },
    },
  },
  kobra: {
    id: 'kobra',
    name: 'Kobra',
    className: 'Muay-thaï',
    tagline: 'Muay-thaï • Contre-attaque',
    quote: "Le cobra ne prévient qu'une fois.",
    special: 'Fureur du Cobra',
    accent: '#3dff9a',
    stats: { force: 82, vitesse: 78 },
    perk: 'Garde 88 % · riposte +30 % après blocage ou esquive',
    mods: { ...BASE_MODS, dmg: dmgFromForce(82), speed: speedFromVitesse(78), guardReduction: 0.88, counterBonus: 0.3, dashCounter: true },
    look: {
      skin: '#b9794e',
      scale: 0.98,
      shoulders: 0.95,
      chest: 0.95,
      hair: 'braid',
      hairColor: '#1a120e',
      headwear: { kind: 'hood', color: '#2a9a4e' },
      top: { kind: 'bra', color: '#141a16', trim: '#2fc46f' },
      gloves: { L: '#2fc46f', R: '#2fc46f' },
      bottoms: { kind: 'shorts', color: '#1f7a3e', trim: '#121212' },
      boots: '#151515',
      model: `${import.meta.env.BASE_URL}models/kobra.glb`,
      danceClip: 'dance',
      // Wai kru de victoire : descente à genoux, prière, puis bras levés au ciel, tenus (atteints avant la fin du match, 4,5 s)
      danceHold: { from: 0.93, rate: 1.35 },
      // Clips posés par build-kobra-cascadeur.mjs : garde de trois quarts mains ouvertes, pieds fixes, pas courts sans
      // quitter la garde, genou levé en blocage, retrait en esquive, wai kru à genoux en entrée et en victoire (`dance`).
      // `speed` : allure où le pied posé ne glisse pas (allure du clip × échelle du perso)
      moveClips: ['kobraElbowUp', 'kobraElbow', 'kobraKnee', 'kobraClinch', 'kobraFlyKnee', 'kobraSpin', 'kobraKick', 'kobraTeep', 'kobraElbowDown', 'kobraMiddle', 'kobraSpecial'],
      mocap: {
        idle: 'idle',
        fwd: { clip: 'walk', dur: 0.5, speed: 1.62 },
        back: { clip: 'back', dur: 0.5, speed: 1.62 },
        left: { clip: 'left', dur: 0.5, speed: 1.62 },
        right: { clip: 'right', dur: 0.5, speed: 1.62 },
        guard: { clip: 'guard', dur: 0.35 },
        dash: { clip: 'dash', dur: 0.7, facing: true },
        entrance: { clip: 'entrance', dur: 5.43 },
      },
    },
  },
  ken: {
    id: 'ken',
    name: 'Ken',
    fullName: 'Kai',
    className: 'Karaté full contact',
    tagline: 'Karaté Kyokushin • Posture basse, frappes sèches, brise-garde',
    quote: 'Un coup. Une victoire. Osu !',
    special: 'Ichigeki',
    accent: '#ff7a3d',
    stats: { force: 82, vitesse: 80 },
    // Corps endurci au makiwara et au kumite à mains nues
    perk: 'Garde de fer : bloque 85 % des dégâts',
    mods: { ...BASE_MODS, dmg: dmgFromForce(82), speed: speedFromVitesse(80), guardReduction: 0.85 },
    // Repli procédural pendant le chargement : cheveux argentés, blouson de cuir, treillis, mains nues bandées
    look: {
      skin: '#c98f62',
      scale: 1.02,
      shoulders: 1.04,
      chest: 1.0,
      hair: 'spiky',
      hairColor: '#c9c9cf',
      beard: true,
      headwear: { kind: 'none', color: '#000000' },
      top: { kind: 'jacket', color: '#2b2b2e', trim: '#4a4a50', inner: '#161618' },
      gloves: { L: '#c98f62', R: '#c98f62', tape: true, bare: true },
      bottoms: { kind: 'pants', color: '#3a3b36', trim: '#23241f' },
      boots: '#26231f',
      belt: '#4a3b2a',
      model: `${import.meta.env.BASE_URL}models/ken.glb`,
      danceClip: 'dance',
      // Rig Mixamo : coups capturés (Mixamo et mannequin Unreal), garde basse, blocage des deux bras, plongeon en
      // esquive ; pas repris de Nova ; salut (main au front) en entrée et en victoire (scripts/build-ken.mjs)
      moveClips: ['kenJab', 'kenCross', 'kenHook', 'kenMma', 'kenAxe', 'kenBack', 'kenPush', 'kenSpecial'],
      mocap: {
        idle: 'idle',
        back: { clip: 'back', dur: 0.8, speed: 0.78 },
        left: { clip: 'left', dur: 0.667, speed: 3.6 },
        right: { clip: 'right', dur: 0.667, speed: 3.6 },
        guard: { clip: 'guard', dur: 0.35 },
        dash: { clip: 'dash', dur: 0.7, facing: true },
        entrance: { clip: 'dance', dur: 2.8 },
      },
    },
  },
  mantis: {
    id: 'mantis',
    name: 'Koffi',
    className: 'Mante religieuse',
    tagline: 'Boxe de la mante • Piques, crochets et parade',
    quote: 'La mante ne court pas. Elle attend, puis elle frappe.',
    special: 'Rafale de la mante',
    accent: '#8fe05a',
    stats: { force: 75, vitesse: 98 },
    // La mante esquive ou dévie, et frappe dans le même souffle
    perk: 'Parade : garde au bon moment ; riposte +35 % après une esquive ou une parade',
    mods: { ...BASE_MODS, dmg: dmgFromForce(75), speed: speedFromVitesse(98), counterBonus: 0.35, dashCounter: true, parry: true },
    // Repli procédural pendant le chargement : tête nue, haut moulant vert, pantalon cargo noir, mitaines, baskets vertes
    look: {
      skin: '#5a3620',
      scale: 1.0,
      shoulders: 0.98,
      chest: 0.96,
      hair: 'curly',
      hairColor: '#140c08',
      headwear: { kind: 'none', color: '#000000' },
      top: { kind: 'tank', color: '#2f7a45', trim: '#16161a' },
      gloves: { L: '#1c1c20', R: '#1c1c20' },
      bottoms: { kind: 'pants', color: '#1b1b1e', trim: '#2a2a2e' },
      boots: '#2f7a45',
      model: `${import.meta.env.BASE_URL}models/mantis.glb`,
      // Koffi, corps moulant livré par le Studio 3D (projet koffi_v2). Gestes du moine Shaolin posés dessus par
      // scripts/build-mantis-cascadeur.mjs : relivrer depuis le studio remettrait l'ancien style. La rafale, la victoire
      // et les coups reçus viennent encore du studio. Entrée : démonstration de mante (bras ouverts,
      // balayage des crochets, posture basse), finie dans la garde. Victoire (`dance`) : grand cercle des mains, poing
      // contre paume devant la poitrine. Dès le contact les bras ne bougent plus : seul le corps respire (danceHold).
      danceClip: 'dance',
      danceHold: { from: 0.72, rate: 1 },
      moveClips: ['mantisPique', 'mantisCrochet', 'mantisDouble', 'mantisUppercut', 'mantisLow', 'mantisLateral', 'mantisCoude', 'mantisX', 'mantisFauche', 'mantisDescendant', 'mantisCiseaux'],
      mocap: {
        // Garde mante en fente basse, deux mains en crochet. Déplacements en pas chassés dans cette garde
        // (Mantis/cascadeur/outils/pas_garde.py) : cadence calée sur la vitesse (`speed`, m/s du modèle), pieds posés sans glisse
        idle: 'idle',
        walk: { clip: 'walk', dur: 0.55, speed: 1.0 },
        left: { clip: 'left', dur: 0.55, speed: 0.818 },
        right: { clip: 'right', dur: 0.55, speed: 0.818 },
        guard: { clip: 'guard', dur: 0.24 },
        // Crochets qui remontent et chassent le coup
        parry: { clip: 'parry', dur: 0.45 },
        entrance: { clip: 'entrance', dur: 3.6 },
        // Accroupi au plus bas à la moitié du clip : à la fin de l'invulnérabilité
        dash: { clip: 'dash', dur: 0.55, facing: true },
      },
    },
  },
  lotus: {
    id: 'lotus',
    name: 'Lotus',
    fullName: 'Mei-Lin',
    className: 'Kung-fu & Aïkido',
    tagline: 'Kung-fu & Aïkido • Dévie et projette',
    quote: 'Ta force sera ta chute.',
    special: 'Rafale du Dragon Blanc',
    accent: '#ff3b5c',
    stats: { force: 70, vitesse: 90 },
    // Elle ne bloque pas en force : elle dévie d'un geste circulaire et retourne l'élan de l'adversaire
    perk: 'Mains collantes : garde au bon moment = coup dévié ; posture du Lotus = coup retourné en projection',
    mods: { ...BASE_MODS, dmg: dmgFromForce(70), speed: speedFromVitesse(90), guardReduction: 0.85, counterBonus: 0.3, parry: true },
    // Repli procédural pendant le chargement : haut sans manches blanc et cramoisi, pantalon de kung-fu noir,
    // bandes aux poignets, chaussons noirs, tresse haute
    look: {
      skin: '#e3bf9a',
      scale: 0.97,
      shoulders: 0.9,
      chest: 0.94,
      hair: 'braid',
      hairColor: '#141012',
      headwear: { kind: 'none', color: '#141012' },
      top: { kind: 'tank', color: '#f4f1ea', trim: '#c8102e' },
      gloves: { L: '#f4f1ea', R: '#f4f1ea', tape: true, bare: true },
      bottoms: { kind: 'pants', color: '#16151a', trim: '#c8102e' },
      boots: '#111114',
      belt: '#d4a537',
      model: `${import.meta.env.BASE_URL}models/lotus.glb`,
      // Coups, états et entrée (bisou soufflé, puis garde) capturés (scripts/build-lotus-cascadeur.mjs) ; victoire Mixamo
      danceClip: 'dance',
      moveClips: ['lotusPunch', 'lotusCrescent', 'lotusBlock', 'lotusSweep', 'lotusElbow', 'lotusBody', 'lotusPush', 'lotusDouble', 'lotusCombo'],
      mocap: {
        idle: 'idle',
        // Déplacements en pas chassés légers dans la garde (Lotus/cascadeur/outils/pas_garde.py) : cadence calée
        // sur la vitesse (`speed`, m/s du modèle), pieds posés sans glisse
        fwd: { clip: 'walkFwd', dur: 0.5, speed: 1.9 },
        back: { clip: 'back', dur: 0.5, speed: 1.9 },
        left: { clip: 'left', dur: 0.5, speed: 1.9 },
        right: { clip: 'right', dur: 0.5, speed: 1.9 },
        // Coup encaissé étourdi : capturé d'une vidéo de kung-fu féminin
        hit: { clip: 'hit', dur: 1 },
        // Avant-bras croisés devant le visage, tenus tant que la garde est levée
        guard: { clip: 'guard', dur: 0.24 },
        // Bras avant qui balaie le coup vers l'extérieur et le bas
        parry: { clip: 'parry', dur: 0.45 },
        entrance: { clip: 'entrance', dur: 4.57 },
        // Accroupie au plus bas vers la moitié du clip, bras ouverts
        dash: { clip: 'dash', dur: 0.55, facing: true },
      },
    },
  },
  jinsoo: {
    id: 'jinsoo',
    name: 'Jin-Soo',
    className: 'Zui Quan (homme ivre)',
    tagline: 'Boxe de l’homme ivre • Tangue, esquive et piège',
    quote: 'Je ne tombe jamais… je change de place.',
    special: 'Les Huit Immortels',
    accent: '#8c9bff',
    stats: { force: 76, vitesse: 88 },
    // Il ne bloque pas mieux qu'un autre : il esquive en tanguant et punit ceux qui frappent trop tôt
    perk: 'Ivresse : penché en arrière, esquive les coups hauts ; contre et riposte +20 %',
    mods: { ...BASE_MODS, dmg: dmgFromForce(76), speed: speedFromVitesse(88), counterBonus: 0.2, dashCounter: true, sway: true, counterHit: 0.2, trap: true },
    // Repli procédural pendant le chargement : tenue bleu marine à liserés rouges et or, bandes rouges aux
    // poignets, chaussons noirs, cheveux noirs en bataille
    look: {
      skin: '#e8b996',
      scale: 1,
      shoulders: 1,
      chest: 0.98,
      hair: 'spiky',
      hairColor: '#121012',
      headwear: { kind: 'none', color: '#121012' },
      top: { kind: 'tank', color: '#2b3566', trim: '#b3171f' },
      gloves: { L: '#b3171f', R: '#b3171f', tape: true, bare: true },
      bottoms: { kind: 'pants', color: '#2b3566', trim: '#d2a64a' },
      boots: '#111114',
      belt: '#b3171f',
      model: `${import.meta.env.BASE_URL}models/jinsoo.glb`,
      danceClip: 'dance',
      // Tous ses coups sont des animations de son modèle (scripts/build-jinsoo-cascadeur.mjs) : captures de boxe de
      // l'homme ivre, qui partent de sa garde et y reviennent
      moveClips: ['gvKick', 'jinsooCoupe', 'gvStrike1', 'jinsooSweep', 'jinsooCartwheel', 'jinsooDrop', 'jinsooKnee', 'jinsooClub', 'jinsooFall', 'jinsooImmortals'],
      // Idle ivre, marche titubante, buste renversé mains hautes (garde), roulade (esquive), étourdi qui titube,
      // gorgée d'entrée : tous partent de la même garde. Le tangage de la simulation (esquive passive) s'ajoute
      // au buste par-dessus (BoxerRig.sway, GltfBoxer)
      mocap: {
        idle: 'gvIdle',
        walk: { clip: 'gvWalk', dur: 3, speed: 0.89 },
        guard: { clip: 'guard', dur: 0.3 },
        dash: { clip: 'dash', dur: 0.75, facing: true },
        hit: { clip: 'hit', dur: 1 },
        // Gorgée dans le plan large : le gros plan de la réplique garde le visage dégagé
        entrance: { clip: 'jinsooSwig', dur: 1.65, from: 0.47 },
      },
    },
  },
  zumbi: {
    id: 'zumbi',
    name: 'Zumbi',
    className: 'Capoeira',
    tagline: 'Capoeira • Ginga, esquive basse et coups circulaires',
    quote: 'Tu frappes dans le vide. Moi, je danse.',
    special: 'Roda de Fogo',
    accent: '#3fbf5a',
    stats: { force: 72, vitesse: 88 },
    // Il ne bloque pas les coups hauts : il plonge sous eux en esquiva et repart en ginga
    perk: 'Esquiva : en garde, accroupi au ras du sol, les coups hauts passent au-dessus de lui',
    mods: { ...BASE_MODS, dmg: dmgFromForce(72), speed: speedFromVitesse(88), counterBonus: 0.15, lowGuard: true },
    // Repli procédural pendant le chargement : torse nu, abadá (pantalon de capoeira) blanc cassé, pieds nus
    look: {
      skin: '#5a3e2e',
      scale: 1,
      shoulders: 1,
      chest: 0.98,
      hair: 'bald',
      hairColor: '#17140f',
      headwear: { kind: 'none', color: '#17140f' },
      top: { kind: 'tank', color: '#5a3e2e', trim: '#5a3e2e' },
      gloves: { L: '#5a3e2e', R: '#5a3e2e', bare: true },
      bottoms: { kind: 'pants', color: '#d8d6c4', trim: '#3fbf5a' },
      boots: '#5a3e2e',
      belt: '#3fbf5a',
      model: `${import.meta.env.BASE_URL}models/zumbi.glb`,
      // Rig Mixamo : coups, ginga, garde basse, coup encaissé, entrée et victoire capturés (scripts/build-zumbi.mjs)
      danceClip: 'dance',
      moveClips: ['zumbiMartelo', 'zumbiBencao', 'zumbiRasteira', 'zumbiCompasso', 'zumbiRoda', 'zumbiArmada', 'zumbiMartelo3', 'zumbiChao', 'zumbiRasteira2'],
      mocap: {
        idle: 'idle',
        guard: { clip: 'guard', dur: 0.7 },
        hit: { clip: 'hit', dur: 1.6 },
        // Ginga pendant le gros plan, macaco dans le plan large (sinon il sort du cadre pendant la réplique)
        entrance: { clip: 'entrance', dur: 3.3, from: 0.44 },
      },
    },
  },
}

/**
 * Patin d'entraînement : mannequin de frappe en cuir noir capitonné, cibles blanches et numéros, liserés
 * rouges et fauves (modèle glTF). Il reprend le kit, la garde et
 * l'esquive de Titan. Les couleurs ci-dessous servent au modèle procédural affiché pendant le chargement.
 */
export const PATIN_LOOK: CharacterLook = {
  skin: '#b98a5a',
  scale: 1.04,
  shoulders: 1.1,
  chest: 1.05,
  hair: 'bald',
  hairColor: '#1a1718',
  headwear: { kind: 'none', color: '#1a1718' },
  top: { kind: 'tank', color: '#1c1a1b', trim: '#c0392b' },
  gloves: { L: '#1c1a1b', R: '#1c1a1b' },
  bottoms: { kind: 'shorts', color: '#1c1a1b', trim: '#b98a5a' },
  boots: '#141213',
  belt: '#d9b23a',
  model: `${import.meta.env.BASE_URL}models/pantin.glb`,
}

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[]

export function isCharacterId(v: string): v is CharacterId {
  return v in CHARACTERS
}

/** Persos par défaut : un différent par joueur, en boucle. */
export function defaultCharacters(n: number): CharacterId[] {
  return Array.from({ length: n }, (_, i) => CHARACTER_IDS[i % CHARACTER_IDS.length])
}
