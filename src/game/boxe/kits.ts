/**
 * Kits de coups : chaque boxeur a ses propres coups, selon son art martial.
 *
 * Manette : 2 coups de base (GAUCHE / DROITE), 2 techniques à recharge courte, 1 spéciale à recharge longue.
 * Les coups de base s'enchaînent en suites de 3 (« combos ») : la suite G/D choisit les coups joués,
 * et le dernier coup d'une suite complète est majoré (cf. sim.ts).
 *
 * Chaque coup joue un clip d'animation (three/boxe/boxer/clips/). `CLIP_AT` donne les instants d'impact
 * du clip (temps normalisé 0..1) : la simulation compte la touche à cet instant, quelle que soit
 * la durée choisie pour le coup.
 */
import type { CharacterId } from './characters'
import type { HitZone } from './sim'

export type Side = 'L' | 'R'
/** Boutons d'attaque de la manette. */
export type ActionId = 'L' | 'R' | 'T1' | 'T2' | 'SP'
export const ACTION_IDS: ActionId[] = ['L', 'R', 'T1', 'T2', 'SP']
/** Famille du coup : son d'impact, retour visuel. `slash` : entaille d'une lame (aucun perso ne s'en sert plus). */
export type MoveKind = 'punch' | 'kick' | 'elbow' | 'knee' | 'sweep' | 'slash'

/** Instants d'impact de chaque clip (0..1). Les clips placent leur clé d'extension maximale ici. */
export const CLIP_AT = {
  // Boxe anglaise
  jab: [0.38],
  cross: [0.42],
  hook: [0.45],
  bodyHook: [0.46],
  uppercut: [0.42],
  overhand: [0.5],
  // Titan : captures Mixamo de son modèle (look.moveClips), 1 image de clip = 1 image de jeu ; impacts : Titan/cascadeur/outils/coups.py
  titanJab: [0.4118],
  titanCross: [0.4167],
  titanHook: [0.4583],
  titanBody: [0.4643],
  titanUppercut: [0.3684],
  titanThunder: [0.4286],
  // Flash (kickboxing) : captures Mixamo de son modèle (look.moveClips), 1 image de clip = 1 image de jeu ; impacts : Flash/cascadeur/outils/coups.py
  flashJab: [0.3846],
  flashLow: [0.4167],
  flashOneTwo: [0.2581, 0.5806],
  flashLowHeavy: [0.4375],
  flashFeint: [0.2308, 0.4231, 0.6923],
  flashThunder: [0.2778, 0.5833],
  flashHigh: [0.4762],
  flashHook: [0.3913],
  flashSuperman: [0.4348],
  flashFlurry: [0.1039, 0.2208, 0.3377, 0.4545, 0.6364],
  // Taekwondo — fraction d'impact ~0,55 : l'armé se lit avant le claquement
  snapKick: [0.55],
  roundKick: [0.55],
  highKick: [0.55],
  sideKick: [0.55],
  axeKick: [0.56],
  backKick: [0.55],
  tornado: [0.35, 0.55],
  // Nova : animations capturées de son modèle (Mixamo, look.moveClips), impacts relevés par scripts/build-nova.mjs
  // (poing ou pied le plus en avant). Le tourbillon touche à chaque passage du pied devant elle.
  novaJab: [0.385],
  novaCross: [0.31],
  novaSide: [0.4],
  novaRound: [0.476],
  novaJump: [0.678],
  novaFlying: [0.361],
  novaHurricane: [0.246, 0.492, 0.747, 0.98],
  // Double coup de pied (mannequin Unreal, Kick/) : le même pied au corps, puis à la tête sans reposer
  novaDouble: [0.19, 0.35],
  // Muay-thaï
  teep: [0.55],
  elbow: [0.34],
  spinElbow: [0.52],
  knee: [0.42],
  midKick: [0.55],
  flyKnee: [0.55],
  downElbow: [0.42],
  clinchKnee: [0.34, 0.68],
  venomStrike: [0.22, 0.55, 0.78],
  // Karaté full contact (Kyokushin) : anciens clips de poses de Ken, base de ses clips de repli (clips/ken.ts)
  tsuki: [0.38],
  gyakuZuki: [0.42],
  ashiBarai: [0.45],
  ushiroMawashi: [0.55],
  ichigeki: [0.52],
  // Ken (Kyokushin), riggé sur Mixamo : ses coups sont des animations capturées du modèle (look.moveClips), impacts
  // relevés par scripts/build-ken.mjs (poing placé par `warp`, cheville la plus en avant ou talon qui tombe)
  kenJab: [0.4],
  kenCross: [0.42],
  // Crochet (0,27 s) puis retour en garde : 0,68 s
  kenHook: [0.39],
  kenMma: [0.436],
  // Talon qui retombe, à 1,2 m
  kenAxe: [0.55],
  // Back kick : talon D à 1,4 m ; push kick : pied D poussé à 0,9 m
  kenBack: [0.405],
  kenPush: [0.524],
  // Fin de l'appel (pied G), puis pied D, G, D du pédalage en l'air (Flying Bicycle Kick)
  kenSpecial: [0.154, 0.324, 0.462, 0.61],
  // Kobra (muay-thaï) : clips posés par build-kobra-cascadeur.mjs. Dans un combo, chaque coup commence sur la pose où
  // le jeu coupe le précédent. Impacts mesurés sur le perso (coude, genou ou pied le plus avancé vers l'adversaire)
  kobraElbowUp: [0.45],
  kobraElbow: [0.45],
  kobraKnee: [0.4],
  kobraClinch: [0.4],
  kobraFlyKnee: [0.5],
  kobraSpin: [0.45],
  kobraKick: [0.48],
  kobraTeep: [0.55],
  kobraElbowDown: [0.5],
  kobraMiddle: [0.45],
  // Fureur du Cobra : coude, saisie de la nuque, genou haut
  kobraSpecial: [0.305, 0.49, 0.62],
  // Boxe de la mante (Koffi, id `mantis`) : gestes du moine Shaolin (build-mantis-cascadeur.mjs, look.moveClips). Chaque
  // coup d'une suite commence sur la pose où le jeu coupe le précédent : changer un repère ou une récupération ici
  // demande de refaire le raccord du coup suivant (Mantis/cascadeur/outils)
  mantisPique: [0.37],
  // Crochet droit armé derrière la hanche, ramené devant en fente basse
  mantisCrochet: [0.5],
  // Crochet droit sur un pas, puis les deux crochets ensemble
  mantisDouble: [0.16, 0.47],
  // Main gauche qui monte de la hanche, puis posture de la mante sur une jambe
  mantisUppercut: [0.37],
  // Pied droit à mi-hauteur, puis coup de pied direct du gauche à hauteur de poitrine
  mantisLow: [0.37],
  mantisLateral: [0.25],
  mantisCoude: [0.35],
  // Bras droit qui s'abat en grand cercle, buste enroulé
  mantisX: [0.35],
  // Descente au ras du sol, puis la jambe gauche tendue balaie en arc
  mantisFauche: [0.5],
  // Posture sur une jambe, puis crochet gauche qui s'abat en posture basse
  mantisDescendant: [0.55],
  // Saut tournant (quatre crochets), puis coup de pied direct du gauche, pied à 0,92 m devant à hauteur de tête
  mantisCiseaux: [0.19, 0.26, 0.42, 0.57, 0.8],
  // Wing Chun & Aïkido (Lotus)
  chainPunch: [0.36],
  palmStrike: [0.42],
  pakSao: [0.48],
  // Trois paumes visibles, une seule touche comptée (la dernière) : le coup final d'un combo garde sa majoration
  palmTriple: [0.6],
  kotegaeshi: [0.52],
  stopKick: [0.45],
  irimiNage: [0.55],
  // Posture tenue jusqu'à 60 %, puis renvoi des deux paumes
  lotusStance: [0.78],
  dragonWhirl: [0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.84],
  // Lotus : kung-fu à paumes ouvertes, animations capturées du modèle (look.moveClips), posées par
  // scripts/build-lotus-cascadeur.mjs. Les clips sont calés sur ces fractions (Lotus/cascadeur/outils/clips2.py)
  lotusPunch: [0.5],
  lotusCrescent: [0.426],
  // Posture sur une jambe tenue jusqu'à 55 % (contre), puis riposte de la paume droite
  lotusBlock: [0.72],
  lotusSweep: [0.486],
  lotusElbow: [0.45],
  lotusBody: [0.314],
  lotusPush: [0.62],
  lotusDouble: [0.583],
  // Huit frappes de paume visibles et comptées, la dernière lourde
  lotusCombo: [0.09, 0.196, 0.335, 0.441, 0.62, 0.714, 0.824, 0.918],
  // Capoeira de Zumbi, riggé sur Mixamo : ses coups sont des animations capturées du modèle (look.moveClips),
  // impacts relevés par scripts/build-zumbi.mjs (cheville la plus en avant, ou la plus haute)
  zumbiMartelo: [0.37],
  zumbiBencao: [0.49],
  zumbiRasteira: [0.36],
  zumbiCompasso: [0.69],
  // Roda de Fogo (clip enchaîné, build-zumbi.mjs) : les deux jambes de l'aú qui retombent, l'armada,
  // puis le talon de la meia-lua de compasso arrière (finale, fait tomber)
  zumbiRoda: [0.27, 0.352, 0.628, 0.911],
  zumbiArmada: [0.77],
  zumbiMartelo3: [0.37],
  zumbiChao: [0.53],
  zumbiRasteira2: [0.556],
  // Zui Quan, boxe de l'homme ivre (Jin-Soo) : animations Mixamo de son modèle (look.moveClips), impacts
  // relevés à la construction du modèle
  jinsooKick: [0.35],
  // Clips GVHMR (drunken_martialarts_animset) : impacts relevés à la construction
  gvKick: [0.636],
  gvStrike1: [0.59],
  // Style de Jin-Soo : scripts/build-jinsoo-cascadeur.mjs cale chaque clip sur ces impacts
  // Coupe de vin : paume gauche en coupe, puis revers du droit
  jinsooCoupe: [0.172, 0.758],
  jinsooHook: [0.34],
  jinsooSweep: [0.578],
  // Roue : pied droit puis pied gauche qui passent devant
  jinsooCartwheel: [0.606, 0.7],
  jinsooDrop: [0.417],
  // Genou qui monte sur un pied, bras en grue
  jinsooKnee: [0.23],
  jinsooClub: [0.36],
  // Chute de l'ivrogne (faite main) : le pied droit part du sol, adossé à la main gauche
  jinsooFall: [0.37],
  // Suite continue : revers bas, revers montant, crochet, revers dos tourné, puis le plongeon des deux mains
  jinsooImmortals: [0.231, 0.339, 0.537, 0.678, 0.81],
  // Anciens clips de poses de Jin-Soo (clips/drunken.ts) : repli de ses coups pendant le chargement, et base
  // du coup de pied volant de Nova
  drunkKick: [0.4],
  flyingKick: [0.37],
  cupStrike: [0.45],
  drunkFall: [0.55],
  drunkSweep: [0.48],
  gourdSmash: [0.5],
  eightImmortals: [0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.84],
  // Capoeira (en réserve pour un futur perso, cf. CAPOEIRA_KIT)
  meiaLua: [0.55],
  martelo: [0.55],
  queixada: [0.55],
  armada: [0.55],
  rasteira: [0.45],
  compasso: [0.56],
} as const

export type ClipId = keyof typeof CLIP_AT

/** Réglage facultatif d'une touche ; absent, elle suit le coup (hauteur, côté, famille) et les règles communes. */
export interface HitTune {
  /** Hauteur de l'impact (m). */
  h?: number
  /** Membre qui frappe. */
  side?: Side
  kind?: MoveKind
  /** Réaction de la cible. */
  zone?: HitZone
  /** Arrêt sur image (s), hors garde. */
  stop?: number
  /** Secousse de la caméra (0 à 1), hors garde. */
  shake?: number
}

interface MoveHit {
  /** Instant de la touche (secondes depuis le début du coup). */
  at: number
  dmg: number
  knockback: number
  /** Cette touche fait tomber la cible, comme un balayage (projection finale d'une spéciale), sans passer la garde. */
  down?: boolean
  fx?: HitTune
}

export interface MoveDef {
  id: string
  /** Nom affiché (fiche du perso, bulle du combo). */
  name: string
  /** Libellé du bouton de la manette, sur une ou deux lignes. */
  label: [string, string?]
  clip: ClipId
  /** Membre qui frappe : les clips sont écrits pour le côté droit et mis en miroir pour le gauche. */
  side: Side
  kind: MoveKind
  /** Durée du coup quand il porte (s) : démarrage, touches, récupération. Raté ou bloqué, la fin change (sim.ts). */
  duration: number
  /** Récupération après la dernière touche (s). */
  recovery: number
  /** Fenêtre où chaque touche peut encore porter si elle n'a trouvé personne (s). */
  active: number
  /** Avance de l'attaquant (s) sur sa cible une fois les deux libres : coup porté, puis coup bloqué (négative = punissable). */
  onHit: number
  onBlock: number
  range: number
  hits: MoveHit[]
  /** Distance parcourue avant la première touche. */
  lunge: number
  stamina: number
  cooldown: number
  /** Coup lourd : arrêt sur image, grosse gerbe, vibration forte de la manette. */
  heavy: boolean
  /** Hauteur de l'impact (mètres), pour les effets. */
  height: number
  /**
   * Demi-ouverture du coup (degrés) : 30 pour un coup droit, qu'un pas de côté évite s'il est lent ; 60 pour un
   * coup circulaire, qui rattrape la cible. Cf. CIRCULAR.
   */
  arc: number
  color: string
  word?: string
  special?: boolean
  /** Balayage : passe sous la garde et fait tomber. */
  sweep?: boolean
  /** Brise-garde : la garde n'absorbe que la moitié, et coûte cher en endurance. */
  guardBreak?: boolean
  /** Endurance retirée à la cible (coup au corps). */
  drain?: number
  /** Ralentit la cible (secondes) : coup dans la jambe. */
  slow?: number
  /**
   * Posture de contre (Lotus) : un coup reçu pendant cette fenêtre (fraction du coup) est dévié puis retourné
   * en projection, même léger (hors balayage et spéciale). Cf. `resolveHit`, sim.ts.
   */
  counter?: [number, number]
  /**
   * Coup suivi (spéciale longue de Zumbi) : jusqu'à sa dernière touche, l'attaquant reste tourné vers
   * l'adversaire le plus proche et le rejoint s'il s'éloigne. Cf. `TRACK_*`, sim.ts.
   */
  track?: boolean
  /**
   * Coup au corps-à-corps (Fureur du Cobra : coude, saisie, genou), avec `track` : distance à la cible (m)
   * où l'attaquant se place. L'élan du départ l'en approche, puis le suivi l'y ramène entre les touches. Sans
   * cela, le genou du clip, frappé sur place, partirait dans le vide à la distance de portée.
   */
  close?: number
  /** Distance minimale entre les corps au moment de la touche (m), quand le buste plonge en avant. Cf. CLIP_GAP. */
  gap?: number
  /**
   * Avec `track` et `close` : lancé à portée, le coup rattrape sa cible dès le départ, même si elle marche
   * (la roue de Zumbi dure près d'une seconde avant la première touche). L'esquive au dash reste possible.
   */
  chase?: boolean
}

export interface ComboDef {
  name: string
  seq: Side[]
  /** Identifiants des coups joués à chaque appui. */
  moves: string[]
}

export interface Kit {
  moves: Record<string, MoveDef>
  /** Coups de base des boutons GAUCHE et DROITE. */
  L: string
  R: string
  /** Techniques (recharge courte). */
  tech: [string, string]
  /** Spéciale (recharge longue). */
  special: string
  combos: ComboDef[]
}

/** Couleurs des boutons : coups de base, technique 1, technique 2. La spéciale prend la couleur du perso. */
const BASIC_COLOR = '#ffd27a'
export const TECH_COLORS = ['#6fd8a0', '#ff9f6b'] as const

/** Recharge de la spéciale (secondes). Elle démarre chaque manche à moitié chargée. */
const SPECIAL_COOLDOWN = 8

interface Opts {
  /**
   * Images à 60 par seconde : démarrage (jusqu'à la première touche), récupération (après la dernière), avance si le
   * coup porte, avance s'il est bloqué. C'est ici que se règle l'équilibre d'un perso.
   */
  f?: [startup: number, recovery: number, onHit: number, onBlock: number]
  /** Coup à plusieurs touches : images entre la première et la dernière. */
  span?: number
  /** Sans `f` (kit en réserve) : durée totale (s), touches placées aux impacts du clip. */
  dur?: number
  dmg: number | number[]
  range: number
  kb: number | number[]
  sta: number
  cd?: number
  lunge?: number
  heavy?: boolean
  h?: number
  arc?: number
  word?: string
  color?: string
  label?: [string, string?]
  special?: boolean
  sweep?: boolean
  guardBreak?: boolean
  drain?: number
  slow?: number
  /** La dernière touche fait tomber (projection). */
  downLast?: boolean
  /** Réglage par touche (Flash). */
  fx?: HitTune[]
  counter?: [number, number]
  track?: boolean
  close?: number
  chase?: boolean
}

/** Clips des coups circulaires (crochets, coups tournants, balayages). Les autres sont droits. */
const CIRCULAR = new Set<ClipId>([
  ...(['hook', 'bodyHook', 'roundKick', 'highKick', 'axeKick', 'tornado', 'novaRound', 'novaHurricane'] as const),
  ...(['elbow', 'spinElbow', 'midKick', 'ashiBarai', 'ushiroMawashi', 'mantisCrochet', 'mantisCoude', 'mantisFauche', 'mantisCiseaux'] as const),
  ...(['lotusCrescent', 'lotusSweep', 'dragonWhirl', 'zumbiMartelo', 'zumbiRasteira', 'zumbiCompasso', 'zumbiRoda', 'zumbiArmada'] as const),
  ...(['zumbiMartelo3', 'zumbiChao', 'zumbiRasteira2', 'jinsooKick', 'jinsooCoupe', 'jinsooHook', 'jinsooSweep', 'jinsooCartwheel', 'gvKick', 'gvStrike1'] as const),
  ...(['jinsooClub', 'jinsooImmortals', 'meiaLua', 'martelo', 'queixada', 'armada', 'rasteira', 'compasso'] as const),
  ...(['flashLow', 'flashOneTwo', 'flashLowHeavy', 'flashFeint', 'flashThunder', 'flashHigh', 'flashHook', 'flashFlurry'] as const),
  ...(['kenHook', 'kenMma', 'kenAxe', 'kobraElbow', 'kobraSpin', 'kobraMiddle'] as const),
])

/**
 * Coups où le buste ou la tête plongent loin devant les appuis : écart des corps (m, ring) qui évite de traverser
 * l'adversaire. Mesuré sur les clips (avancée du buste jusqu'à la touche, à l'échelle du ring, plus l'épaisseur des
 * deux corps) ; en dessous de 1,04 m, la distance normale entre deux boxeurs suffit.
 */
const CLIP_GAP: Partial<Record<ClipId, number>> = {
  kenHook: 1.4,
  // La cible, courbée par la touche précédente, revient vers Flash qui plonge
  flashFeint: 1.13,
  flashFlurry: 1.13,
  jinsooKnee: 1.26,
  jinsooDrop: 1.21,
  jinsooImmortals: 1.22,
  zumbiArmada: 1.19,
  zumbiCompasso: 1.19,
  zumbiChao: 1.17,
  lotusBlock: 1.12,
  novaJab: 1.11,
}

const DEFAULT_HEIGHT: Record<MoveKind, number> = { punch: 1.4, kick: 1.2, elbow: 1.45, knee: 1.1, sweep: 0.25, slash: 1.35 }

/** Une image de jeu (s). */
export const FRAME = 1 / 60
/** Marge sous l'image exacte : les pas additionnés de la simulation n'arrivent pas une image trop tard. */
const EPS = 1e-4
/** Images pendant lesquelles une touche peut encore porter. */
const ACTIVE = 3

function move(id: string, name: string, clip: ClipId, side: Side, kind: MoveKind, o: Opts): MoveDef {
  const marks = CLIP_AT[clip]
  const dmg = Array.isArray(o.dmg) ? o.dmg : [o.dmg]
  const first = marks[0]
  const last = marks[Math.min(dmg.length, marks.length) - 1]
  const dur = o.dur ?? 0.5
  const [startup, recovery, onHit, onBlock] = o.f ?? [(first * dur) / FRAME, ((1 - last) * dur) / FRAME, 5, o.special ? -18 : o.heavy ? -12 : -4]
  const span = dmg.length > 1 ? (o.span ?? ((last - first) * dur) / FRAME) : 0
  const at = (i: number) => +((startup + (last > first ? (span * (marks[Math.min(i, marks.length - 1)] - first)) / (last - first) : 0)) * FRAME - EPS).toFixed(6)
  const kb = Array.isArray(o.kb) ? o.kb : dmg.map(() => o.kb as number)
  return {
    id,
    name,
    label: o.label ?? [name.toUpperCase()],
    clip,
    side,
    kind,
    duration: +((startup + span + recovery) * FRAME - EPS).toFixed(6),
    recovery: recovery * FRAME,
    active: ACTIVE * FRAME,
    onHit: onHit * FRAME,
    onBlock: onBlock * FRAME,
    range: o.range,
    hits: dmg.map((d, i) => ({ at: at(i), dmg: d, knockback: kb[i] ?? kb[kb.length - 1], ...(o.downLast && i === dmg.length - 1 ? { down: true } : {}), ...(o.fx?.[i] ? { fx: o.fx[i] } : {}) })),
    lunge: o.lunge ?? 0,
    stamina: o.sta,
    cooldown: o.cd ?? 0.3,
    heavy: o.heavy ?? false,
    height: o.h ?? DEFAULT_HEIGHT[kind],
    arc: o.arc ?? (CIRCULAR.has(clip) ? 60 : 30),
    color: o.color ?? BASIC_COLOR,
    word: o.word,
    special: o.special,
    sweep: o.sweep,
    guardBreak: o.guardBreak,
    drain: o.drain,
    slow: o.slow,
    counter: o.counter,
    track: o.track,
    close: o.close,
    gap: CLIP_GAP[clip],
    chase: o.chase,
  }
}

/** Part du geste jouée au départ : l'armé est un peu retenu, puis le membre accélère vers l'impact. */
const WINDUP = 0.8

/**
 * Avancement du clip (0 à 1) à l'instant `t` du coup. Les temps de jeu (démarrage, récupération) ne sont pas ceux de
 * l'animation d'origine : chaque tronçon est étiré à part, pour que l'impact visible tombe sur l'image de la touche.
 * `recovery` : récupération réelle, plus longue quand le coup est raté.
 */
export function clipP(m: MoveDef, t: number, recovery = m.recovery): number {
  const marks = CLIP_AT[m.clip]
  const n = m.hits.length
  if (t <= 0) return 0
  if (t < m.hits[0].at) {
    const u = t / m.hits[0].at
    return marks[0] * u * (WINDUP + (1 - WINDUP) * u)
  }
  for (let i = 1; i < n; i++) {
    const a = m.hits[i - 1].at
    if (t < m.hits[i].at) return marks[i - 1] + ((marks[i] - marks[i - 1]) * (t - a)) / (m.hits[i].at - a)
  }
  const end = marks[Math.min(n, marks.length) - 1]
  return Math.min(1, end + ((1 - end) * (t - m.hits[n - 1].at)) / Math.max(recovery, FRAME))
}

const kit = (list: MoveDef[], k: Omit<Kit, 'moves'>): Kit => ({ moves: Object.fromEntries(list.map((m) => [m.id, m])), ...k })
const [T1, T2] = TECH_COLORS

export const KITS: Record<CharacterId, Kit> = {
  // Boxe anglaise : que des poings, courte portée, gros dégâts. Le corps à corps est son terrain.
  titan: kit(
    [
      move('jab', 'Jab', 'titanJab', 'L', 'punch', { f: [7, 10, 5, -2], dmg: 7, range: 1.55, kb: 1, lunge: 0.1, sta: 3, cd: 0.28 }),
      move('direct', 'Direct', 'titanCross', 'R', 'punch', { f: [10, 14, 6, -4], dmg: 10, range: 1.65, kb: 1.8, lunge: 0.2, sta: 5, cd: 0.4 }),
      move('crochet', 'Crochet', 'titanHook', 'L', 'punch', { f: [11, 14, 6, -5], dmg: 12, range: 1.5, kb: 2.4, lunge: 0.15, sta: 6, cd: 0.4 }),
      move('corps', 'Crochet au corps', 'titanBody', 'R', 'punch', {
        f: [13, 15, 8, -4],
        dmg: 16,
        range: 1.45,
        kb: 2.2,
        lunge: 0.25,
        sta: 12,
        cd: 2.5,
        h: 1.05,
        drain: 14,
        word: 'AU CORPS !',
        color: T1,
        label: ['CROCHET', 'AU CORPS'],
      }),
      move('uppercut', 'Uppercut', 'titanUppercut', 'R', 'punch', { f: [14, 24, 8, -10], dmg: 20, range: 1.5, kb: 5.5, lunge: 0.2, sta: 16, cd: 3.5, heavy: true, h: 1.55, word: 'UPPERCUT !', color: T2 }),
      move('tonnerre', 'Coup de Tonnerre', 'titanThunder', 'R', 'punch', {
        f: [24, 32, 10, -18],
        dmg: 30,
        range: 2,
        kb: 9,
        lunge: 0.9,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.55,
        word: 'TONNERRE !',
        special: true,
        label: ['COUP DE', 'TONNERRE'],
      }),
    ],
    {
      L: 'jab',
      R: 'direct',
      tech: ['corps', 'uppercut'],
      special: 'tonnerre',
      combos: [
        { name: 'Le Marteau', seq: ['L', 'L', 'R'], moves: ['jab', 'jab', 'direct'] },
        { name: 'Un-Deux-Trois', seq: ['L', 'R', 'L'], moves: ['jab', 'direct', 'crochet'] },
        { name: 'Démolisseur', seq: ['R', 'L', 'R'], moves: ['direct', 'crochet', 'uppercut'] },
      ],
    },
  ),

  // Taekwondo (Nova) : jab et cross rapides pour entrer, puis les pieds à longue portée pour finir. Chaque coup joue
  // une animation capturée de son modèle (look.moveClips, scripts/build-nova.mjs).
  nova: kit(
    [
      // Poings rapides en entrée, pieds de taekwondo pour finir (animations capturées de son modèle)
      move('jab', 'Jab', 'novaJab', 'L', 'punch', { f: [7, 11, 3, -2], dmg: 7, range: 1.55, kb: 1, lunge: 0.12, sta: 2.5, cd: 0.24, h: 1.35 }),
      move('direct', 'Cross', 'novaCross', 'R', 'punch', { f: [10, 15, 3, -5], dmg: 10, range: 1.6, kb: 1.6, lunge: 0.18, sta: 4, cd: 0.34, h: 1.4 }),
      move('circulaire', 'Circulaire', 'novaRound', 'L', 'kick', { f: [16, 20, 4, -10], dmg: 15, range: 1.95, kb: 3, lunge: 0.35, sta: 7, cd: 0.45, heavy: true, h: 1.2 }),
      move('bondissant', 'Coup de pied bondissant', 'novaJump', 'R', 'kick', { f: [26, 22, 4, -11], dmg: 15, range: 2.0, kb: 4, lunge: 0.9, sta: 9, cd: 0.5, heavy: true, h: 1.35, label: ['PIED', 'BONDISSANT'] }),
      // Fin d'« Expulsion » : dubal dangsong, le même pied au corps puis à la tête, le second repousse loin
      move('double', 'Double coup de pied', 'novaDouble', 'R', 'kick', { f: [16, 22, 4, -8], span: 9, dmg: [6, 9], range: 2.0, kb: [0.5, 6.5], lunge: 0.3, sta: 8, cd: 0.5, h: 1.3, label: ['DOUBLE', 'COUP DE PIED'] }),
      move('lateral', 'Latéral', 'novaSide', 'R', 'kick', { f: [15, 25, 4, -8], dmg: 16, range: 2.2, kb: 7.5, lunge: 0.3, sta: 12, cd: 2.5, h: 1.25, word: 'DEHORS !', color: T1, label: ['PIED', 'LATÉRAL'] }),
      // Coup de pied volant : traverse la distance, passe la garde à moitié et fait tomber
      move('envol', 'Coup de pied volant', 'novaFlying', 'L', 'kick', {
        f: [20, 34, 0, -14],
        dmg: 16,
        range: 2.1,
        kb: 3,
        lunge: 1.6,
        sta: 14,
        cd: 3.5,
        heavy: true,
        h: 1.5,
        guardBreak: true,
        downLast: true,
        word: 'ENVOL !',
        color: T2,
        label: ['PIED', 'VOLANT'],
      }),
      // Tourbillon qui avance : une touche à chaque passage du pied, la dernière repousse loin
      move('comete', 'Pas de Comète', 'novaHurricane', 'L', 'kick', {
        f: [22, 30, 8, -20], span: 66,
        dmg: [6, 6, 6, 16],
        range: 2.1,
        kb: [0.5, 0.5, 0.5, 8.5],
        lunge: 2,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.1,
        word: 'COMÈTE !',
        special: true,
        label: ['PAS DE', 'COMÈTE'],
      }),
    ],
    {
      L: 'jab',
      R: 'direct',
      tech: ['lateral', 'envol'],
      special: 'comete',
      combos: [
        { name: 'Éventail', seq: ['L', 'L', 'R'], moves: ['jab', 'jab', 'circulaire'] },
        { name: 'La Toupie', seq: ['L', 'R', 'R'], moves: ['jab', 'direct', 'bondissant'] },
        { name: 'Expulsion', seq: ['R', 'L', 'R'], moves: ['direct', 'jab', 'double'] },
      ],
    },
  ),

  // Kickboxing : poings et jambes mêlés, il gagne au volume. Un appui peut lancer plusieurs coups ; chacun a son
  // arrêt et sa secousse (`fx`), de plus en plus forts jusqu'au coup final. Le geste d'un coup part de celui qui le
  // précède dans ses combos : l'ordre des combos et les images `f` suivent Flash/cascadeur/outils/coups.py.
  flash: kit(
    [
      move('jab', 'Jab', 'flashJab', 'L', 'punch', { f: [5, 8, 2, -1], dmg: 6, range: 1.5, kb: 0.9, lunge: 0.1, sta: 2.5, cd: 0.22, fx: [{ stop: 0.05, shake: 0.28 }] }),
      move('low', 'Low kick', 'flashLow', 'R', 'kick', { f: [10, 14, 3, -5], dmg: 8, range: 1.75, kb: 1.2, lunge: 0.15, sta: 5, cd: 0.36, h: 0.6, slow: 1.2, label: ['LOW', 'KICK'], fx: [{ stop: 0.08, shake: 0.4 }] }),
      move('undeux', 'Direct, crochet au foie', 'flashOneTwo', 'R', 'punch', {
        f: [8, 13, 4, -3], span: 10,
        dmg: [5, 4],
        range: 1.6,
        kb: [0.4, 0.8],
        lunge: 0.2,
        sta: 5,
        cd: 0.32,
        fx: [{ stop: 0.06, shake: 0.4 }, { stop: 0.1, shake: 0.6, h: 1.05, side: 'L' }],
      }),
      move('lowLourd', 'Low kick lourd', 'flashLowHeavy', 'R', 'kick', {
        f: [14, 18, 4, -6],
        dmg: 8,
        range: 1.8,
        kb: 2,
        lunge: 0.3,
        sta: 6,
        cd: 0.42,
        h: 0.6,
        slow: 1.6,
        label: ['LOW', 'LOURD'],
        fx: [{ stop: 0.16, shake: 0.9, zone: 'jambe' }],
      }),
      move('feinte', 'Corps, corps, tête', 'flashFeint', 'L', 'punch', {
        f: [12, 16, 4, -6], span: 24,
        dmg: [3, 3, 10],
        range: 1.65,
        kb: [0.3, 0.3, 3.2],
        lunge: 0.3,
        sta: 8,
        cd: 0.45,
        h: 1.5,
        fx: [{ stop: 0.07, shake: 0.45, h: 1.05 }, { stop: 0.09, shake: 0.55, h: 1.05, side: 'R' }, { stop: 0.17, shake: 0.95 }],
      }),
      move('foudre', 'Uppercut, droite par-dessus', 'flashThunder', 'R', 'punch', {
        f: [10, 15, 4, -5], span: 11,
        dmg: [4, 6],
        range: 1.6,
        kb: [0.3, 1],
        lunge: 0.25,
        sta: 6,
        cd: 0.38,
        h: 1.5,
        fx: [{ stop: 0.09, shake: 0.55, side: 'L' }, { stop: 0.12, shake: 0.7 }],
      }),
      move('high', 'High kick', 'flashHigh', 'R', 'kick', { f: [20, 22, 4, -8], dmg: 14, range: 2.05, kb: 3.5, lunge: 0.25, sta: 8, cd: 0.45, h: 1.7, fx: [{ stop: 0.18, shake: 1 }] }),
      move('crochet', 'Crochet', 'flashHook', 'L', 'punch', { f: [9, 14, 5, -3], dmg: 14, range: 1.5, kb: 2.6, lunge: 0.2, sta: 9, cd: 2.2, word: 'CROCHET !', color: T1, fx: [{ stop: 0.12, shake: 0.7 }] }),
      move('superman', 'Superman punch', 'flashSuperman', 'R', 'punch', { f: [20, 26, 4, -13], dmg: 20, range: 2.2, kb: 6, lunge: 1.5, sta: 18, cd: 4, heavy: true, h: 1.55, word: 'SUPER !', color: T2, label: ['SUPER', 'MAN'], fx: [{ stop: 0.16, shake: 0.95 }] }),
      // Quatre grands crochets en marchant, puis le genou gauche au corps, hanche jetée en avant
      move('rafale', 'Rafale Éclair', 'flashFlurry', 'L', 'punch', {
        f: [8, 28, 6, -18], span: 41,
        dmg: [3, 3, 3, 3, 11],
        range: 1.75,
        kb: [0.3, 0.3, 0.3, 0.3, 7],
        lunge: 0.45,
        sta: 24,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        word: 'ÉCLAIR !',
        special: true,
        label: ['RAFALE', 'ÉCLAIR'],
        fx: [
          { stop: 0.05, shake: 0.4 },
          { stop: 0.06, shake: 0.5, side: 'R' },
          { stop: 0.07, shake: 0.6 },
          { stop: 0.09, shake: 0.7, side: 'R' },
          { stop: 0.2, shake: 1, h: 1.1, kind: 'knee' },
        ],
      }),
    ],
    {
      L: 'jab',
      R: 'low',
      tech: ['crochet', 'superman'],
      special: 'rafale',
      combos: [
        { name: 'Un-Deux-Low', seq: ['L', 'L', 'R'], moves: ['jab', 'undeux', 'lowLourd'] },
        { name: 'La Feinte', seq: ['L', 'R', 'L'], moves: ['jab', 'low', 'feinte'] },
        { name: 'Coup de Foudre', seq: ['R', 'L', 'R'], moves: ['low', 'foudre', 'high'] },
      ],
    },
  ),

  // Muay-thaï (« les 8 membres ») : contre-attaquante à la garde hermétique. Coups de la vidéo de
  // référence et de captures Mixamo et MotionSmith (build-kobra-cascadeur.mjs). Hors L et R, aucun coup
  // n'est dans deux combos : pieds à longue distance, coudes puis saut, genou puis jambe circulaire. `kobraKick` est réservé à T2, `kobraSpecial` à la spéciale.
  kobra: kit(
    [
      move('sokNgat', 'Coude montant', 'kobraElbowUp', 'L', 'elbow', { f: [9, 13, 4, -2], dmg: 6, range: 1.55, kb: 1, lunge: 0.25, sta: 2.5, cd: 0.25, h: 1.45, label: ['COUDE', 'MONTANT'] }),
      move('sokTat', 'Coude horizontal', 'kobraElbow', 'R', 'elbow', { f: [12, 16, 5, -5], dmg: 8, range: 1.9, kb: 3.2, lunge: 0.4, sta: 5, cd: 0.4, label: ['COUDE', 'HORIZONTAL'] }),
      move('kaoTrong', 'Genou montant', 'kobraKnee', 'L', 'knee', { f: [10, 22, 5, -6], dmg: 12, range: 1.35, kb: 2, lunge: 0.3, sta: 6, cd: 0.4, h: 1.05, drain: 6, label: ['GENOU', 'MONTANT'] }),
      move('khaoLoi', 'Genou volant', 'kobraFlyKnee', 'R', 'knee', { f: [20, 22, 4, -8], dmg: 13, range: 1.6, kb: 2.6, lunge: 0.5, sta: 6, cd: 0.4, h: 1.2, label: ['GENOU', 'VOLANT'] }),
      move('retourne', 'Pied retourné', 'kobraSpin', 'R', 'kick', { f: [18, 26, 5, -12], dmg: 16, range: 1.95, kb: 4, lunge: 0.25, sta: 9, cd: 0.5, heavy: true, h: 1.2, label: ['PIED', 'RETOURNÉ'] }),
      move('teep', 'Teep', 'kobraTeep', 'L', 'kick', { f: [17, 18, 3, -4], dmg: 12, range: 1.9, kb: 1.6, lunge: 0, sta: 6, cd: 0.4, h: 1.15, label: ['TEEP'] }),
      move('sokSap', 'Coude plongeant', 'kobraElbowDown', 'R', 'elbow', { f: [15, 16, 4, -6], dmg: 12, range: 1.6, kb: 1.4, lunge: 0.45, sta: 6, cd: 0.4, h: 1.5, label: ['COUDE', 'PLONGEANT'] }),
      move('teTat', 'Middle kick', 'kobraMiddle', 'R', 'kick', { f: [18, 24, 5, -10], dmg: 15, range: 1.9, kb: 4, lunge: 0, sta: 8, cd: 0.5, heavy: true, h: 1.15, label: ['MIDDLE', 'KICK'] }),
      move('clinch', 'Clinch du Cobra', 'kobraClinch', 'L', 'knee', {
        f: [20, 26, 14, -10],
        dmg: 16,
        range: 1.4,
        kb: 2.5,
        lunge: 0.45,
        sta: 12,
        cd: 2.8,
        guardBreak: true,
        drain: 8,
        h: 1.05,
        word: 'CLINCH !',
        color: T1,
        label: ['CLINCH', 'DU COBRA'],
      }),
      // Course d'élan, puis pied droit de face à hauteur de buste
      move('grandPied', 'Grand coup de pied du Cobra', 'kobraKick', 'R', 'kick', {
        f: [26, 28, 5, -14],
        dmg: 18,
        range: 1.8,
        kb: 4.5,
        lunge: 0.8,
        sta: 12,
        cd: 3.2,
        heavy: true,
        h: 1.3,
        word: 'CHOK DEE !',
        color: T2,
        label: ['GRAND', 'COUP DE PIED'],
      }),
      // Coude, saisie en fente, genou : trois touches, même total de dégâts qu'avant (34)
      move('fureur', 'Fureur du Cobra', 'kobraSpecial', 'L', 'knee', {
        f: [37, 44, 8, -20], span: 38,
        dmg: [9, 10, 15],
        range: 1.9,
        // Saisie : les deux premières touches gardent l'adversaire collé, le genou final le projette
        kb: [0, 0.1, 8],
        lunge: 0.6,
        track: true,
        close: 0.7,
        sta: 26,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.5,
        word: 'SSSNAP !',
        special: true,
        label: ['FUREUR', 'DU COBRA'],
      }),
    ],
    {
      L: 'sokNgat',
      R: 'sokTat',
      tech: ['clinch', 'grandPied'],
      special: 'fureur',
      combos: [
        { name: 'La Morsure Rapide', seq: ['L', 'L', 'R'], moves: ['sokNgat', 'teep', 'retourne'] },
        { name: 'Tempête de Coudes', seq: ['L', 'R', 'L'], moves: ['sokNgat', 'sokSap', 'khaoLoi'] },
        { name: 'Brise-Côtes', seq: ['R', 'L', 'R'], moves: ['sokTat', 'kaoTrong', 'teTat'] },
      ],
    },
  ),

  // Karaté full contact (Kyokushin), tout en animations capturées (look.moveClips, scripts/build-ken.mjs) : striker
  // lourd, posture basse. Les poings vont au corps, les pieds au corps et à la tête.
  // - GAUCHE : seiken, jab au corps, rapide ; DROITE : gyaku-zuki, direct arrière sec ;
  // - T1 : kakato-otoshi, le talon tombe comme une hache et casse la garde ;
  // - T2 : ushiro-mawashi-geri, coup de pied tournant à la tête, repousse loin ;
  // - SP : Ichigeki, bond puis pédalage en l'air (Flying Bicycle Kick) : quatre pieds, le dernier met au tapis.
  // Les suites n'utilisent que des coups à elles (jamais ceux des boutons T) et finissent chacune autrement :
  // repousser loin (back kick), crochet plongeant, vider l'endurance (push kick).
  ken: kit(
    [
      move('seiken', 'Seiken-zuki', 'kenJab', 'L', 'punch', { f: [7, 11, 4, -2], dmg: 7, range: 1.55, kb: 1, lunge: 0.12, sta: 3, cd: 0.28, h: 1.1, label: ['SEIKEN', 'ZUKI'] }),
      move('gyaku', 'Gyaku-zuki', 'kenCross', 'R', 'punch', { f: [10, 13, 5, -4], dmg: 10, range: 1.6, kb: 2, lunge: 0.2, sta: 5, cd: 0.38, h: 1.25, label: ['GYAKU', 'ZUKI'] }),
      // Crochet plongeant au corps
      move('kagi', 'Kagi-zuki', 'kenHook', 'R', 'punch', { f: [12, 18, 5, -6], dmg: 13, range: 1.5, kb: 3.2, lunge: 0.35, sta: 6, cd: 0.4, h: 1.05, label: ['KAGI', 'ZUKI'] }),
      // Coup de pied arrière : pivot, talon dans le ventre, repousse loin
      move('ushiroGeri', 'Ushiro-geri', 'kenBack', 'R', 'kick', { f: [18, 24, 5, -11], dmg: 14, range: 1.95, kb: 5, lunge: 0.25, sta: 7, cd: 0.45, heavy: true, h: 1.3, label: ['USHIRO', 'GERI'] }),
      // Coup de pied poussé de face (genou armé), au ventre : coupe le souffle
      move('maegeri', 'Mae-geri', 'kenPush', 'R', 'kick', { f: [16, 17, 4, -5], dmg: 12, range: 1.9, kb: 3, lunge: 0.2, sta: 6, cd: 0.42, h: 0.95, drain: 14, label: ['MAE', 'GERI'] }),
      move('kakato', 'Kakato-otoshi', 'kenAxe', 'R', 'kick', {
        f: [26, 24, 6, -10],
        dmg: 16,
        range: 1.8,
        kb: 2.5,
        lunge: 0.3,
        sta: 13,
        cd: 3.2,
        heavy: true,
        guardBreak: true,
        h: 1.6,
        word: 'KAKATO !',
        color: T1,
        label: ['KAKATO', 'OTOSHI'],
      }),
      move('ushiro', 'Ushiro-mawashi-geri', 'kenMma', 'R', 'kick', {
        f: [21, 28, 5, -13],
        dmg: 19,
        range: 2.05,
        kb: 5.5,
        lunge: 0.25,
        sta: 15,
        cd: 3.4,
        heavy: true,
        h: 1.65,
        word: 'USHIRO !',
        color: T2,
        label: ['USHIRO', 'MAWASHI'],
      }),
      // Bond, puis quatre pieds en l'air (pédalage) ; le dernier met au tapis
      move('ichigeki', 'Ichigeki', 'kenSpecial', 'R', 'kick', {
        f: [15, 38, 0, -18], span: 44,
        dmg: [7, 6, 6, 12],
        range: 2.1,
        kb: [0.3, 0.3, 0.3, 8],
        lunge: 1.6,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.3,
        downLast: true,
        word: 'ICHIGEKI !',
        special: true,
        label: ['ICHIGEKI'],
      }),
    ],
    {
      L: 'seiken',
      R: 'gyaku',
      tech: ['kakato', 'ushiro'],
      special: 'ichigeki',
      combos: [
        { name: 'Sanbon', seq: ['L', 'R', 'R'], moves: ['seiken', 'gyaku', 'ushiroGeri'] },
        { name: 'Kumite', seq: ['R', 'L', 'R'], moves: ['gyaku', 'seiken', 'kagi'] },
        { name: 'Osu', seq: ['L', 'L', 'R'], moves: ['seiken', 'kagi', 'maegeri'] },
      ],
    },
  ),

  // Boxe de la mante religieuse (Koffi, id `mantis`), mains nues, toujours en crochets, fentes basses et postures sur une
  // jambe. T1 : balayage tournant au ras du sol, passe sous la garde et met au tapis ; T2 : crochet qui s'abat depuis la
  // posture sur une jambe. Sa garde dévie au bon moment (mods.parry). Clips : build-mantis-cascadeur.mjs.
  mantis: kit(
    [
      move('pique', 'Pique rapide', 'mantisPique', 'L', 'punch', { f: [8, 9, 4, -1], dmg: 7, range: 1.6, kb: 0.9, lunge: 0.12, sta: 2.5, cd: 0.26, h: 1.4 }),
      move('crochet', 'Crochet poignet', 'mantisCrochet', 'R', 'punch', { f: [10, 12, 4, -2], dmg: 11, range: 1.55, kb: 1.6, lunge: 0.2, sta: 4.5, cd: 0.34, h: 1.45 }),
      move('double', 'Double pique', 'mantisDouble', 'R', 'punch', { f: [8, 11, 4, -2], span: 9, dmg: [3, 5], range: 1.6, kb: [0.3, 1.2], lunge: 0.15, sta: 3.5, cd: 0.3, h: 1.4 }),
      move('uppercut', 'Uppercut', 'mantisUppercut', 'L', 'punch', { f: [14, 16, 5, -5], dmg: 15, range: 1.5, kb: 3, lunge: 0.3, sta: 7, cd: 0.42, h: 1.2 }),
      move('low', 'Low check kick', 'mantisLow', 'R', 'kick', { f: [11, 13, 4, -3], dmg: 10, range: 1.8, kb: 1.2, lunge: 0.12, sta: 4.5, cd: 0.34, h: 0.8, label: ['LOW', 'CHECK KICK'] }),
      move('lateral', 'Coup de pied latéral', 'mantisLateral', 'L', 'kick', { f: [14, 16, 5, -5], dmg: 14, range: 1.85, kb: 3, lunge: 0.15, sta: 7, cd: 0.42, h: 1.45, label: ['PIED', 'LATÉRAL'] }),
      move('coude', 'Crochet court', 'mantisCoude', 'L', 'punch', { f: [9, 12, 4, -3], dmg: 10, range: 1.35, kb: 1.2, lunge: 0.25, sta: 4, cd: 0.32, h: 1.4, label: ['CROCHET', 'COURT'] }),
      move('croise', 'Coude croisé', 'mantisX', 'R', 'punch', { f: [14, 16, 5, -5], dmg: 15, range: 1.45, kb: 3, lunge: 0.35, sta: 7, cd: 0.42, h: 1.35, label: ['COUDE', 'CROISÉ'] }),
      move('fauche', 'Balayage tournant', 'mantisFauche', 'R', 'sweep', {
        f: [34, 22, 0, -10],
        dmg: 12,
        range: 1.7,
        kb: 1,
        lunge: 0.35,
        sta: 14,
        cd: 4,
        heavy: true,
        sweep: true,
        h: 0.3,
        word: 'FAUCHÉ !',
        color: T1,
        label: ['BALAYAGE', 'TOURNANT'],
      }),
      move('descendant', 'Crochet descendant', 'mantisDescendant', 'L', 'punch', { f: [28, 22, 5, -10], dmg: 19, range: 1.8, kb: 5, lunge: 0.9, sta: 15, cd: 3.6, heavy: true, h: 1.3, word: 'MARTEAU !', color: T2, label: ['CROCHET', 'DESCENDANT'] }),
      move('ciseaux', 'Rafale de la mante', 'mantisCiseaux', 'R', 'punch', {
        f: [21, 24, 8, -18], span: 66,
        dmg: [4, 4, 4, 6, 14],
        range: 1.9,
        kb: [0.3, 0.3, 0.3, 0.5, 8.5],
        lunge: 1.3,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.3,
        word: 'RAFALE !',
        special: true,
        label: ['RAFALE', 'DE LA MANTE'],
      }),
    ],
    {
      L: 'pique',
      R: 'crochet',
      tech: ['fauche', 'descendant'],
      special: 'ciseaux',
      combos: [
        { name: 'Piques', seq: ['L', 'L', 'R'], moves: ['pique', 'double', 'uppercut'] },
        { name: 'Jambes', seq: ['L', 'R', 'L'], moves: ['pique', 'low', 'lateral'] },
        { name: 'Ciseaux', seq: ['R', 'L', 'R'], moves: ['crochet', 'coude', 'croise'] },
      ],
    },
  ),

  // Kung-fu & Aïkido, tout en animations capturées (look.moveClips, scripts/build-lotus-cascadeur.mjs ; les clips de wingchun.ts restent en réserve) :
  // - GAUCHE : poing en chaîne, rapide et haut ; DROITE : croissant intérieur, coup de pied haut et long ;
  // - T1 : posture du Lotus (sur une jambe, main avant haute, puis riposte de la paume droite), un coup reçu pendant la posture est dévié puis retourné en projection (`counter`) ;
  // - T2 : fauchage, balayage au ras du sol qui fait tomber.
  // Les trois combos finissent chacun autrement : repousser loin (paume du dragon), vider l'endurance (au corps,
  // après le coude qui brise la garde), mettre au sol (double coup de pied sauté). Sa garde dévie aussi au bon moment (mods.parry).
  lotus: kit(
    [
      move('chaine', 'Poing en chaîne', 'lotusPunch', 'L', 'punch', { f: [6, 9, 3, -2], dmg: 6, range: 1.5, kb: 0.8, lunge: 0.12, sta: 2.5, cd: 0.22, h: 1.35, label: ['POING', 'EN CHAÎNE'] }),
      // Croissant intérieur : la jambe droite balaie devant, à hauteur de tête
      move('croissant', 'Croissant intérieur', 'lotusCrescent', 'R', 'kick', { f: [14, 24, 3, -8], dmg: 9, range: 1.9, kb: 2, lunge: 0.2, sta: 5, cd: 0.4, h: 1.45, label: ['CROISSANT', 'INTÉRIEUR'] }),
      // Coude plongeant : la paume droite plonge par-dessus la garde
      move('coude', 'Coude plongeant', 'lotusElbow', 'R', 'punch', { f: [12, 16, 4, -5], dmg: 9, range: 1.35, kb: 1.6, lunge: 0.25, sta: 4, cd: 0.36, h: 1.45, guardBreak: true }),
      // Fente basse, paume gauche au corps, main droite haute
      move('corps', 'Direct au corps', 'lotusBody', 'L', 'punch', { f: [10, 18, 4, -6], dmg: 10, range: 1.5, kb: 2, lunge: 0.2, sta: 7, cd: 0.42, h: 1.05, drain: 14 }),
      // Les bras s'ouvrent derrière, puis les deux paumes poussent en fente
      move('paume', 'Paume du dragon', 'lotusPush', 'R', 'punch', { f: [20, 18, 5, -10], dmg: 14, range: 1.6, kb: 5.5, lunge: 0.6, sta: 8, cd: 0.45, heavy: true, h: 1.25 }),
      // Double coup de pied sauté : seul le second (pied droit, haut) compte
      move('double', 'Double coup de pied', 'lotusDouble', 'R', 'kick', { f: [27, 26, 0, -13], dmg: 15, range: 1.95, kb: 2, lunge: 0.9, sta: 9, cd: 0.5, heavy: true, h: 1.6, downLast: true }),
      move('posture', 'Posture du Lotus', 'lotusBlock', 'R', 'punch', {
        f: [36, 18, 3, -6],
        dmg: 5,
        range: 1.45,
        kb: 2,
        lunge: 0.05,
        sta: 6,
        cd: 3,
        h: 1.2,
        counter: [0.08, 0.55],
        color: T1,
        label: ['POSTURE', 'DU LOTUS'],
      }),
      move('fauchage', 'Fauchage du Lotus', 'lotusSweep', 'R', 'sweep', {
        f: [24, 30, 0, -14],
        dmg: 12,
        range: 1.6,
        kb: 1,
        lunge: 0.25,
        sta: 14,
        cd: 4,
        heavy: true,
        sweep: true,
        h: 0.2,
        word: 'FAUCHÉ !',
        color: T2,
        label: ['FAUCHAGE', 'DU LOTUS'],
      }),
      move('tourbillon', 'Rafale du Dragon Blanc', 'lotusCombo', 'R', 'punch', {
        f: [9, 20, 0, -18], span: 79,
        dmg: [3, 3, 3, 3, 3, 3, 3, 9],
        range: 1.7,
        kb: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 7],
        lunge: 0.5,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.3,
        downLast: true,
        word: 'DRAGON BLANC !',
        special: true,
        label: ['RAFALE', 'DU DRAGON'],
      }),
    ],
    {
      L: 'chaine',
      R: 'croissant',
      tech: ['posture', 'fauchage'],
      special: 'tourbillon',
      combos: [
        { name: 'Lien Wan Kuen', seq: ['L', 'L', 'L'], moves: ['chaine', 'chaine', 'paume'] },
        { name: 'Porte ouverte', seq: ['L', 'R', 'L'], moves: ['chaine', 'coude', 'corps'] },
        { name: 'Fleur de Lotus', seq: ['R', 'L', 'R'], moves: ['croissant', 'chaine', 'double'] },
      ],
    },
  ),

  // Zui Quan (boxe de l'homme ivre) : il tangue, titube, et frappe d'un coup sec quand on ne l'attend pas.
  // Poings et pieds alternent : GAUCHE = coup de pied ivre (mocap du modèle), DROITE = coupe de vin (crochet
  // puis revers du même poing, deux touches). « Retour de bâton » s'ouvre sur elle : quatre touches en trois
  // appuis, le final garde sa majoration (sim.ts).
  // Le coup de pied volant (mocap) n'est pas un coup de base : technique T2 (`envol`, fait tomber), fin du combo
  // « Sourire de l'ivrogne » (`volant`). Piège de l'ivrogne : GAUCHE qui touche, puis DROITE entre 60 et 85 %
  // du coup, annule vers le genou volant qui fait tomber (`piege`, mods.trap, sim.ts).
  // Aucun combo ne commence par G D : cette suite est réservée au piège.
  jinsoo: kit(
    [
      move('pied', 'Coup de pied ivre', 'gvKick', 'L', 'kick', { f: [22, 11, 6, -3], dmg: 12, range: 1.75, kb: 1.2, lunge: 0.15, sta: 3.5, cd: 0.3, h: 1.5, label: ['COUP DE PIED', 'IVRE'] }),
      // Coupe de vin : paume gauche en coupe, puis revers du droit
      move('coupe', 'Coupe de vin', 'jinsooCoupe', 'R', 'punch', { f: [9, 11, 4, -3], span: 32, dmg: [6, 8], range: 1.55, kb: [0.4, 1.6], lunge: 0.2, sta: 5, cd: 0.45, h: 1.45, label: ['COUPE', 'DE VIN'] }),
      // Milieu des suites : le crochet seul (une touche ; la Coupe de vin en ferait quatre en trois appuis)
      move('crochet', 'Crochet de l’ivrogne', 'gvStrike1', 'R', 'punch', { f: [13, 10, 5, -3], dmg: 12, range: 1.55, kb: 1.6, lunge: 0.2, sta: 4, cd: 0.36, h: 1.45, label: ['CROCHET', 'IVRE'] }),
      // Fins de combo : recharge courte (elle devient celle des coups de base après la suite), sans chute
      // Chute de l'ivrogne : il se jette au sol sur l'adversaire, puis se relève
      move('chute', 'Chute de l’ivrogne', 'jinsooFall', 'R', 'kick', { f: [20, 26, 4, -10], dmg: 15, range: 1.7, kb: 4.5, lunge: 0.4, sta: 8, cd: 0.5, heavy: true, h: 1.1, label: ['CHUTE DE', 'L’IVROGNE'] }),
      move('volant', 'Coup de pied plongé', 'jinsooDrop', 'R', 'kick', { f: [28, 34, 4, -12], dmg: 17, range: 1.9, kb: 5, lunge: 1.2, sta: 7, cd: 0.5, heavy: true, h: 1.2, label: ['COUP DE PIED', 'PLONGÉ'] }),
      move('gourde', 'Gourde fracassée', 'jinsooClub', 'R', 'punch', { f: [14, 17, 5, -10], dmg: 17, range: 1.6, kb: 4.5, lunge: 0.3, sta: 8, cd: 0.5, heavy: true, h: 1.5 }),
      // Piège : GAUCHE qui a touché, annulé par DROITE vers le genou volant, qui fait tomber
      move('piege', 'Piège de l’ivrogne', 'jinsooKnee', 'L', 'knee', { f: [16, 40, 0, -12], dmg: 14, range: 1.7, kb: 3, lunge: 0.6, sta: 7, cd: 0.8, heavy: true, h: 1.4, downLast: true, word: 'PIÈGE IVRE !', label: ['PIÈGE', 'IVRE'] }),
      move('roulade', 'Roulade ivre', 'jinsooSweep', 'R', 'sweep', { f: [25, 18, 0, -8], dmg: 8, range: 1.7, kb: 0.6, lunge: 0.35, sta: 12, cd: 4, sweep: true, word: 'AU SOL !', color: T1, label: ['ROULADE', 'IVRE'] }),
      // Technique : la roue passe les jambes par-dessus, deux touches, la seconde fait tomber
      move('roue', 'Roue de l’ivrogne', 'jinsooCartwheel', 'R', 'kick', { f: [44, 20, 0, -10], span: 7, dmg: [7, 11], range: 1.9, kb: [0.5, 3], lunge: 1.2, sta: 12, cd: 3.5, heavy: true, h: 1.3, downLast: true, word: 'ROUE IVRE !', color: T2, label: ['ROUE DE', 'L’IVROGNE'] }),
      // Spéciale : une suite continue, quatre revers et crochets en tournant, puis un plongeon des deux mains qui fait
      // tomber. Suivie : un pas de côté ne la fait pas passer à côté (cf. Roda de Fogo de Zumbi)
      move('immortels', 'Les Huit Immortels', 'jinsooImmortals', 'R', 'punch', {
        f: [60, 34, 0, -18], span: 115,
        dmg: [6, 6, 6, 7, 16],
        range: 1.8,
        kb: [0.3, 0.3, 0.3, 0.3, 7],
        lunge: 0.9,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.4,
        downLast: true,
        track: true,
        word: 'HUIT IMMORTELS !',
        special: true,
        label: ['LES HUIT', 'IMMORTELS'],
      }),
    ],
    {
      L: 'pied',
      R: 'coupe',
      tech: ['roulade', 'roue'],
      special: 'immortels',
      combos: [
        { name: 'La Gourde qui roule', seq: ['L', 'L', 'L'], moves: ['pied', 'crochet', 'chute'] },
        { name: 'Sourire de l’ivrogne', seq: ['L', 'L', 'R'], moves: ['pied', 'crochet', 'volant'] },
        { name: 'Retour de bâton', seq: ['R', 'L', 'R'], moves: ['coupe', 'pied', 'gourde'] },
      ],
    },
  ),

  // Capoeira, tout en animations capturées (Mixamo, look.moveClips ; CAPOEIRA_KIT reste en réserve) :
  // - GAUCHE : martelo, fouetté haut et rapide ; DROITE : bênção, pied poussé qui repousse ;
  // - T1 : rasteira, fauchage au ras du sol (fait tomber) ; T2 : meia-lua de compasso, main au sol, brise la garde ;
  // - spéciale : aú, roue qui traverse l'adversaire (trois touches, la dernière repousse loin).
  // Les combos finissent chacun autrement : armada (repousse), martelo do chão (brise la garde), rasteira (au sol).
  // Sa garde basse laisse passer les coups hauts au-dessus de lui (mods.lowGuard).
  zumbi: kit(
    [
      move('martelo', 'Martelo', 'zumbiMartelo', 'L', 'kick', { f: [10, 16, 3, -4], dmg: 9, range: 1.85, kb: 1.3, lunge: 0.12, sta: 3.5, cd: 0.3, h: 1.5 }),
      move('bencao', 'Bênção', 'zumbiBencao', 'R', 'kick', { f: [15, 20, 4, -6], dmg: 12, range: 1.9, kb: 3, lunge: 0.2, sta: 5, cd: 0.4, h: 1.2 }),
      move('rodado', 'Martelo rodado', 'zumbiMartelo3', 'L', 'kick', { f: [15, 22, 3, -7], dmg: 13, range: 1.9, kb: 1.6, lunge: 0.35, sta: 5, cd: 0.4, h: 1.4, label: ['MARTELO', 'RODADO'] }),
      move('armada', 'Armada', 'zumbiArmada', 'R', 'kick', { f: [30, 20, 4, -12], dmg: 16, range: 2, kb: 5.5, lunge: 0.4, sta: 8, cd: 0.5, heavy: true, h: 1.45 }),
      move('chao', 'Martelo do chão', 'zumbiChao', 'R', 'kick', { f: [27, 26, 5, -12], dmg: 17, range: 1.9, kb: 3.5, lunge: 0.3, sta: 9, cd: 0.5, heavy: true, h: 1.35, guardBreak: true, label: ['MARTELO', 'DO CHÃO'] }),
      move('tesoura', 'Rasteira de frente', 'zumbiRasteira2', 'R', 'sweep', { f: [20, 22, 0, -9], dmg: 13, range: 1.8, kb: 0.8, lunge: 0.35, sta: 8, cd: 0.5, sweep: true, h: 0.2, label: ['RASTEIRA', 'DE FRENTE'] }),
      move('rasteira', 'Rasteira', 'zumbiRasteira', 'L', 'sweep', { f: [16, 30, 0, -10], dmg: 8, range: 1.75, kb: 0.6, lunge: 0.3, sta: 12, cd: 4, sweep: true, h: 0.2, word: 'AU TAPIS !', color: T1 }),
      move('compasso', 'Meia-lua de compasso', 'zumbiCompasso', 'R', 'kick', {
        f: [32, 22, 5, -14],
        dmg: 16,
        range: 2.05,
        kb: 5,
        lunge: 0.5,
        sta: 14,
        cd: 3.5,
        heavy: true,
        guardBreak: true,
        h: 1.3,
        word: 'COMPASSO !',
        color: T2,
        label: ['MEIA-LUA', 'DE COMPASSO'],
      }),
      // Spéciale : aú vers l'adversaire (une touche par jambe), armada, puis meia-lua de compasso arrière qui fait tomber.
      // Clip de 4,5 s joué en 3,2 s. `close` : portée réelle du pied (0,9 m du bassin, à l'échelle du ring) ; l'élan y
      // amène Zumbi, le suivi l'y garde, et l'adversaire n'est presque pas repoussé avant la finale.
      move('roda', 'Roda de Fogo', 'zumbiRoda', 'R', 'kick', {
        f: [52, 24, 0, -20], span: 123,
        dmg: [7, 7, 10, 16],
        range: 1.7,
        close: 1.15,
        chase: true,
        kb: [0, 0, 0.1, 9],
        lunge: 2,
        sta: 25,
        cd: SPECIAL_COOLDOWN,
        heavy: true,
        h: 1.4,
        downLast: true,
        // 3,2 s de geste : sans suivi, un pas de côté pendant l'aú fait tout passer à côté
        track: true,
        word: 'RODA DE FOGO !',
        special: true,
        label: ['RODA', 'DE FOGO'],
      }),
    ],
    {
      L: 'martelo',
      R: 'bencao',
      tech: ['rasteira', 'compasso'],
      special: 'roda',
      combos: [
        { name: 'La Roda', seq: ['L', 'R', 'R'], moves: ['martelo', 'bencao', 'armada'] },
        { name: 'Malandro', seq: ['R', 'L', 'R'], moves: ['bencao', 'rodado', 'chao'] },
        { name: 'Au Tapis', seq: ['L', 'L', 'R'], moves: ['martelo', 'martelo', 'tesoura'] },
      ],
    },
  ),
}

/** Coup déclenché par un bouton, hors suite. */
export function buttonMove(k: Kit, a: ActionId): MoveDef {
  const id = a === 'L' ? k.L : a === 'R' ? k.R : a === 'T1' ? k.tech[0] : a === 'T2' ? k.tech[1] : k.special
  return k.moves[id]
}

/**
 * Coup joué par l'appui `side` après la suite `chain`.
 * Renvoie le coup de la suite si elle correspond au début d'un combo, sinon null (la suite repart de zéro).
 * `combo` est renseigné quand cet appui termine un combo.
 */
export function chainMove(k: Kit, chain: Side[], side: Side): { move: MoveDef; combo: ComboDef | null } | null {
  const n = chain.length
  const hit = k.combos.find((c) => c.seq.length > n && c.seq[n] === side && chain.every((s, i) => c.seq[i] === s))
  if (!hit) return null
  return { move: k.moves[hit.moves[n]], combo: hit.seq.length === n + 1 ? hit : null }
}

/** Lettres affichées pour une suite (manette, fiche du perso). */
export const seqLabel = (seq: Side[]) => seq.map((s) => (s === 'L' ? 'G' : 'D')).join(' ')

/** Noms des coups de base et des techniques d'un kit (fiche du perso). */
export const kitNames = (k: Kit): string[] => [k.L, k.R, ...k.tech].map((id) => k.moves[id].name)
