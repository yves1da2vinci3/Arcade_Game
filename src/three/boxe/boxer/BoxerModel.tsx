/**
 * Modèle 3D d'un boxeur, construit en primitives à partir de la fiche `look` du personnage.
 * Partagé par le ring (combat) et les portraits (écrans de sélection).
 */
import { Suspense, useMemo, useRef, type RefObject } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { CHARACTERS, PATIN_LOOK, type CharacterId, type CharacterLook } from '../../../game/boxe/characters'
import type { ClipId } from '../../../game/boxe/kits'
import { RULES } from '../../../game/boxe/config'
import { slamProgress } from '../../../game/boxe/slam'
import { clamp, shortAngle, smooth } from '../../../game/math'
import { DRUNK_PERIOD, type FighterState, type HitZone, type Side } from '../../../game/boxe/sim'
import { GltfBoxer } from './GltfBoxer'
import { BASE_POSE, type ArmPose, type LegPose, type MovePose } from './moves'
import { evalMove } from './clips'
import { evalDance, evalStance } from './showClips'
import { STYLES, type DashId, type GloveTarget } from './styles'

type G = THREE.Group

// ───────────────────────── Matériaux ─────────────────────────

export interface BoxerMats {
  skin: THREE.MeshStandardMaterial
  hair: THREE.MeshStandardMaterial
  top: THREE.MeshStandardMaterial
  trim: THREE.MeshStandardMaterial
  inner: THREE.MeshStandardMaterial
  bottoms: THREE.MeshStandardMaterial
  bottomsTrim: THREE.MeshStandardMaterial
  belt: THREE.MeshStandardMaterial
  gloveL: THREE.MeshPhysicalMaterial
  gloveR: THREE.MeshPhysicalMaterial
  cuff: THREE.MeshStandardMaterial
  boot: THREE.MeshStandardMaterial
  headwear: THREE.MeshStandardMaterial
  bead: THREE.MeshStandardMaterial
  locs: THREE.MeshStandardMaterial
  dark: THREE.MeshStandardMaterial
  eye: THREE.MeshStandardMaterial
  /** Lueur propre aux gants (Nova), à laquelle s'ajoutent les effets. */
  gloveGlow: THREE.Color
}

export function createBoxerMats(look: CharacterLook): BoxerMats {
  const std = (color: string, roughness = 0.5, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra })
  // Mains nues (Ken) : pas de vernis de cuir
  const bare = !!look.gloves.bare
  const glove = (color: string, metal: boolean) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: bare ? 0.6 : metal ? 0.22 : 0.25,
      metalness: metal ? 0.9 : 0,
      clearcoat: bare ? 0 : 1,
      clearcoatRoughness: 0.12,
    })
  return {
    skin: std(look.skin, 0.55),
    hair: std(look.hairColor, 0.75),
    top: std(look.top.color, 0.5, { side: THREE.DoubleSide }),
    trim: std(look.top.trim, 0.4, { emissive: look.top.kind === 'jacket' ? look.top.trim : '#000000', emissiveIntensity: 0.35 }),
    inner: std(look.top.inner ?? '#16161f', 0.6),
    bottoms: std(look.bottoms.color, 0.45),
    bottomsTrim: std(look.bottoms.trim, 0.35),
    belt: look.belt ? std(look.belt, 0.3, { metalness: 0.7 }) : std(look.bottoms.trim, 0.35),
    gloveL: glove(look.gloves.L, false),
    gloveR: glove(look.gloves.R, !!look.gloves.metalR),
    cuff: std(look.gloves.tape ? '#efe9dc' : '#f4f0ff', 0.6),
    boot: std(look.boots, 0.45),
    headwear: std(look.headwear.color, 0.45, { side: THREE.DoubleSide }),
    bead: std(look.beadColor ?? '#ffd23a', 0.3, { metalness: 0.6 }),
    locs: std(look.locColor ?? look.hairColor, 0.6),
    dark: std('#120c14', 0.4),
    eye: std('#f6f2ee', 0.3),
    // Sur un modèle texturé, les gants ont déjà leur couleur : la lueur reste un halo léger
    gloveGlow: new THREE.Color(look.gloves.glow ?? '#000000').multiplyScalar(look.gloves.glow ? (look.model ? 0.35 : 1.4) : 0),
  }
}

const WHITE = new THREE.Color('#ffffff')
const GOLD = new THREE.Color('#ffc233')
const CYAN = new THREE.Color('#3fd0ff')
const tmp = new THREE.Color()

interface MatFx {
  flash: number
  power: boolean
  charge: number
  speedBuff: boolean
  accent: string
  t: number
}

/** Effets de matériaux : flash d'impact, Gant d'Or, charge de la spéciale, Bottes Éclair. */
export function updateBoxerMats(m: BoxerMats, fx: MatFx) {
  const flash = fx.flash
  for (const mat of [m.skin, m.top, m.bottoms]) mat.emissive.copy(WHITE).multiplyScalar(flash)
  for (const g of [m.gloveL, m.gloveR]) {
    g.emissive.copy(m.gloveGlow).multiplyScalar(0.85 + Math.sin(fx.t * 3) * 0.15)
    if (fx.power) g.emissive.add(tmp.copy(GOLD).multiplyScalar(1.2 + Math.sin(fx.t * 10) * 0.5))
    if (fx.charge > 0) g.emissive.add(tmp.set(fx.accent).multiplyScalar(0.4 + fx.charge * 3))
    if (flash > 0) g.emissive.add(tmp.copy(WHITE).multiplyScalar(flash))
  }
  m.boot.emissive.copy(CYAN).multiplyScalar(fx.speedBuff ? 1.6 + Math.sin(fx.t * 12) * 0.5 : 0)
}

// ───────────────────────── Squelette + animation ─────────────────────────

interface ArmRefs {
  sh: RefObject<G | null>
  el: RefObject<G | null>
  /** Poignet (le gant suit). */
  hand: RefObject<G | null>
}

/** Mesures des jambes du modèle (unités du modèle, avant `look.scale`), pour l'IK des pieds ancrés. */
export interface RigDims {
  hipL: THREE.Vector3
  hipR: THREE.Vector3
  thigh: number
  shin: number
  /** Hauteur de la cheville au repos (repère du corps). */
  ankleY: number
  scale: number
  /** Bras : épaule → coude, coude → centre du gant, écart de l'épaule à l'axe du corps (pour l'IK des gardes). */
  upper: number
  fore: number
  shoulderX: number
  /** Chaîne du buste, pour la visée des bras : buste (repère du corps), poitrine (repère du buste, null si le modèle n'en a pas), épaules (repère de la poitrine). */
  torso?: THREE.Vector3
  chest?: THREE.Vector3 | null
  shL?: THREE.Vector3
  shR?: THREE.Vector3
}

/** Mesures de bras par défaut, tant que le modèle n'a pas donné les siennes. */
const ARM_DEFAULT = { upper: 0.29, fore: 0.33, shoulderX: 0.19 }

export interface BoxerRig {
  body: RefObject<G | null>
  torso: RefObject<G | null>
  /** Poitrine : entre le buste et la tête / les épaules (colonne courbée). */
  chest: RefObject<G | null>
  head: RefObject<G | null>
  legL: RefObject<G | null>
  legR: RefObject<G | null>
  /** Genoux (enfants des hanches) : flexion du tibia. */
  kneeL: RefObject<G | null>
  kneeR: RefObject<G | null>
  /** Chevilles (enfants des genoux). */
  footL: RefObject<G | null>
  footR: RefObject<G | null>
  armL: ArmRefs
  armR: ArmRefs
  /** Jeu de jambes : avancement du pas chassé, en cycles (partie fractionnaire = phase). */
  walk: { current: number }
  /** Poids du jeu de jambes (0 à l'arrêt) et dernière direction du déplacement (repère du boxeur). */
  step: { current: { w: number; dx: number; dz: number } }
  /** Renseigné par le modèle chargé ; sans mesures, pas d'IK (jambes en cinématique directe). */
  dims: { current: RigDims | null }
  /** Gardes du style résolues en angles pour ce modèle (recalculées si le perso ou les mesures changent). */
  guards: { current: { dims: RigDims | null; char: CharacterId; lead: ArmPose; rear: ArmPose; block: ArmPose; blockR: ArmPose } | null }
  /**
   * Animation du modèle glTF jouée par-dessus le rig (danse de victoire `look.danceClip`, ex. le flare
   * de Mantis ; coups capturés `look.moveClips` de Jin-Soo) : nom, temps écoulé depuis son début (s), poids
   * du fondu (0 à 1). Null : rig seul.
   */
  clip: { current: ModelClip | null }
  /**
   * K.O. et relevé capturés (communs à tous les modèles, cf. `stateClip`) : dernier état vu, chute tirée au
   * K.O., temps écoulé depuis le début du relevé (null : pas de relevé) et sa durée. `from` : état précédent
   * (une projection arrive au sol déjà couchée, sans rejouer la chute).
   */
  koMem: { current: { state: FighterState | null; from: FighterState | null; pick: number; up: number | null; upLen: number; roll: number | null; rollClip?: string; turning?: -1 | 0 | 1 } }
  /**
   * Tangage de l'ivresse (Jin-Soo) à ajouter au buste par-dessus une animation capturée (GltfBoxer) : penché
   * arrière (`lean`, rad, négatif en arrière) et roulis (`roll`). Nuls hors de l'ivresse.
   */
  sway: { current: { lean: number; roll: number } }
  /**
   * Descente de la tête sous sa hauteur au repos (m, monde), mesurée par le modèle chargé (GltfBoxer) : grande
   * quand le perso s'agenouille (wai kru, salut de victoire). 0 tant qu'il n'y a pas de modèle.
   */
  headDrop: { current: number }
  /**
   * Écart horizontal du buste à la position du boxeur (m, monde), mesuré par le modèle chargé : grand quand un
   * clip déplace le corps (macaco de Zumbi). La caméra de l'entrée le suit. Nul sans modèle.
   */
  bodyShift: { current: THREE.Vector3 }
}

/**
 * Animation du modèle en cours. `p` (coup capturé) : avancement du coup, l'animation est jouée une fois,
 * calée dessus ; sinon elle boucle sur `t`. `prev` : animation précédente, figée, sous le fondu d'entrée
 * (un coup capturé enchaîné sur un autre ne repasse pas par la pose du rig).
 */
export interface ModelClip {
  name: string
  t: number
  w: number
  p?: number
  /** Danse jouée une fois puis tenue (`look.danceHold`) : fraction où commence le va-et-vient de la fin. */
  hold?: number
  /** Animation d'avant, encore visible sous le fondu, elle-même au-dessus de la sienne si elle a été coupée en plein fondu. */
  prev?: Omit<ModelClip, 'key' | 'fade'>
  /** Vitesse d'avancement de `p` (1/s), pour prolonger le geste sous le fondu suivant. */
  v?: number
  /** Sens de rotation suivi par chaque os pendant le fondu (tenu par `applyPose`). */
  arcs?: Map<object, Float32Array>
  /** Fondu d'entrée du coup (s). */
  fade?: number
  /** Identité de l'état joué (animations d'état `look.mocap` : « fwd » et « back » partagent un clip). */
  key?: string
  /** Animation d'état (`look.mocap`) : elle porte tout le corps, comme un coup capturé. */
  full?: boolean
}

/** Durées des fondus d'entrée et de sortie d'une animation glTF (secondes). */
const CLIP_FADE_IN = 0.35
const CLIP_FADE_OUT = 0.3
/** Coup capturé : fondu d'entrée sur l'essentiel du démarrage (pose entière avant l'impact), entre ce minimum et `STATE_CLIP_FADE` ; retour plus souple. */
const MOVE_CLIP_FADE_MIN = 0.06
const MOVE_CLIP_FADE_OUT = 0.2
/** Animations d'état (`look.mocap`) : fondu court d'un état à l'autre. */
const STATE_CLIP_FADE = 0.12
/** Fin d'entrée (`look.mocap.entranceIdle`) : fondu long de la pose procédurale vers la garde, le temps d'un pas. */
const ENTRANCE_IDLE_FADE = 0.45
/**
 * K.O. capturés, présents dans tous les modèles de boxeurs (cuits sur Lotus, partagés par
 * scripts/build-knockouts.mjs) : une chute tirée au hasard à chaque K.O., jouée une fois puis figée au sol.
 */
const KO_CLIPS = [
  { clip: 'koA', dur: 2.25 },
  { clip: 'koB', dur: 2.4 },
  { clip: 'koC', dur: 1.75 },
]
/** Chute du balayage (état `down`, 0,9 s) : bascule jouée en 0,45 s, puis au sol. */
const FALL_CLIP = { clip: 'fall', dur: 0.45 }
/** Relevé, au retour en garde après un K.O. (nouvelle manche, reset de l'entraînement) ou un balayage. */
const GETUP_CLIP = 'getUp'
const GETUP_AFTER_KO = 2
const GETUP_AFTER_DOWN = 1.1

export function useBoxerRig(): BoxerRig {
  return {
    body: useRef<G>(null),
    torso: useRef<G>(null),
    chest: useRef<G>(null),
    head: useRef<G>(null),
    legL: useRef<G>(null),
    legR: useRef<G>(null),
    kneeL: useRef<G>(null),
    kneeR: useRef<G>(null),
    footL: useRef<G>(null),
    footR: useRef<G>(null),
    armL: { sh: useRef<G>(null), el: useRef<G>(null), hand: useRef<G>(null) },
    armR: { sh: useRef<G>(null), el: useRef<G>(null), hand: useRef<G>(null) },
    walk: useRef(0),
    step: useRef({ w: 0, dx: 0, dz: 1 }),
    dims: useRef<RigDims | null>(null),
    guards: useRef(null),
    clip: useRef(null),
    koMem: useRef({ state: null, from: null, pick: 0, up: null, upLen: 1, roll: null }),
    sway: useRef({ lean: 0, roll: 0 }),
    headDrop: useRef(0),
    bodyShift: useRef(new THREE.Vector3()),
  }
}


/** Poses de bras des actions : tangage épaule (sx), rotation de l'humérus (sy), rotation vers l'intérieur (inw), flexion coude (ex). */
const STUN: ArmPose = { sx: -0.18, inw: -0.18, ex: -0.45 }
const KO: ArmPose = { sx: -0.15, inw: -1.0, ex: -0.25 }
const HIT: ArmPose = { sx: -0.65, inw: -0.1, ex: -1.3 }
/** Esquive de Ken : bras tendu vers le sol, à l'extérieur. */
const ESQUIVA_FLOOR: ArmPose = { sx: -0.9, inw: -0.45, ex: -0.25 }

const mix = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({
  sx: a.sx + (b.sx - a.sx) * t,
  sy: (a.sy ?? 0) + ((b.sy ?? 0) - (a.sy ?? 0)) * t,
  inw: a.inw + (b.inw - a.inw) * t,
  ex: a.ex + (b.ex - a.ex) * t,
  wx: (a.wx ?? 0) + ((b.wx ?? 0) - (a.wx ?? 0)) * t,
  wz: (a.wz ?? 0) + ((b.wz ?? 0) - (a.wz ?? 0)) * t,
})
/**
 * Suivi d'une articulation vers sa cible : ressort amorti critique (solution exacte, stable quel que soit
 * le pas). Contrairement à un amortissement simple, la vitesse reste continue quand la cible change d'un
 * coup (coup suivant d'une suite, retour de jambe, changement d'état) : le membre freine et repart au lieu
 * de changer de vitesse en une image. Pulsation 2λ : même retard qu'un amortissement simple de taux λ.
 */
const _vel = new WeakMap<object, { x: number; y: number; z: number }>()
function follow(o: THREE.Euler | THREE.Vector3, axis: 'x' | 'y' | 'z', target: number, lambda: number, dt: number) {
  let v = _vel.get(o)
  if (!v) _vel.set(o, (v = { x: 0, y: 0, z: 0 }))
  const w = 2 * lambda
  const d = o[axis] - target
  const k = v[axis] + w * d
  const e = Math.exp(-w * dt)
  o[axis] = target + (d + k * dt) * e
  v[axis] = (v[axis] - w * k * dt) * e
}
const mixLeg = (a: LegPose, b: LegPose, t: number): LegPose => ({
  hx: a.hx + (b.hx - a.hx) * t,
  hz: a.hz + (b.hz - a.hz) * t,
  knee: a.knee + (b.knee - a.knee) * t,
  ank: (a.ank ?? 0) + ((b.ank ?? 0) - (a.ank ?? 0)) * t,
  plant: (a.plant ?? 0) + ((b.plant ?? 0) - (a.plant ?? 0)) * t,
  hy: (a.hy ?? 0) + ((b.hy ?? 0) - (a.hy ?? 0)) * t,
})

function applyArm(r: ArmRefs, side: Side, p: ArmPose, dt: number, lambda: number) {
  const sh = r.sh.current
  const el = r.el.current
  if (!sh || !el) return
  const s = side === 'L' ? -1 : 1
  follow(sh.rotation, 'x', p.sx, lambda, dt)
  follow(sh.rotation, 'y', (p.sy ?? 0) * s, lambda, dt)
  follow(sh.rotation, 'z', p.inw * s, lambda, dt)
  follow(el.rotation, 'x', p.ex, lambda, dt)
  const hand = r.hand.current
  if (hand) {
    follow(hand.rotation, 'x', p.wx ?? 0, lambda, dt)
    follow(hand.rotation, 'z', (p.wz ?? 0) * s, lambda, dt)
  }
}

// ───────────────────────── IK des jambes ─────────────────────────

const _v = new THREE.Vector3()
const _t = new THREE.Vector3()
const _h = new THREE.Vector3()
const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const Y_AXIS = new THREE.Vector3(0, 1, 0)
/** Cheville → base des orteils (unités du modèle). */
const FOREFOOT = 0.11

/** Pied (cheville) d'une jambe aux angles donnés, dans le repère du corps (unités du modèle). */
function footFK(hip: THREE.Vector3, a: number, b: number, hx: number, hz: number, knee: number, out: THREE.Vector3) {
  // Tibia replié dans le plan sagittal, puis abduction (z) et tangage (x) de la hanche (ordre Euler XYZ)
  out.set(0, -a - b * Math.cos(knee), -b * Math.sin(knee))
  out.applyEuler(_e.set(hx, 0, hz))
  return out.add(hip)
}

/**
 * Angles de hanche / genou pour que la cheville atteigne `d` (repère du corps, depuis la hanche).
 * Renvoie hx, hz (rotation brute de la hanche) et la flexion du genou.
 */
function legIK(d: THREE.Vector3, a: number, b: number) {
  const L = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, d.length()))
  const knee = Math.acos(THREE.MathUtils.clamp((L * L - a * a - b * b) / (2 * a * b), -1, 1))
  const vy = -a - b * Math.cos(knee)
  const vz = -b * Math.sin(knee)
  const n = d.length() || 1
  const dx = (d.x / n) * L
  const dy = (d.y / n) * L
  const dz = (d.z / n) * L
  // Abduction (z) : seule la composante x du vecteur jambe en dépend (x = -vy·sin hz)
  const hz = Math.asin(THREE.MathUtils.clamp(-dx / vy, -1, 1))
  // Après l'abduction, la composante (y, z) du vecteur jambe tourne de hx autour de x
  const cy = Math.cos(hz) * vy
  const hx = Math.atan2(dz, dy) - Math.atan2(vz, cy)
  return { hx: Math.atan2(Math.sin(hx), Math.cos(hx)), hz, knee }
}

// ───────────────────────── IK des bras (gardes) ─────────────────────────

const _n = new THREE.Vector3()
const _m = new THREE.Vector3()
const _u = new THREE.Vector3()
const _f = new THREE.Vector3()
const _w = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _M = new THREE.Matrix4()
const _E = new THREE.Euler()

/**
 * Angles d'un bras pour que le centre du gant atteigne `target` (repère de la poitrine, depuis l'épaule),
 * coude écarté vers `pole`. Bras de longueur `a`, avant-bras (jusqu'au centre du gant) de longueur `b`.
 * Convention de `applyArm` : épaule en Euler XYZ (y et z multipliés par le côté), coude qui plie vers z local.
 */
export function armIK(target: THREE.Vector3, pole: THREE.Vector3, a: number, b: number, side: Side): ArmPose {
  const s = side === 'L' ? -1 : 1
  const d = THREE.MathUtils.clamp(target.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4)
  _n.copy(target).normalize()
  // Direction du coude : composante du pôle perpendiculaire à l'axe épaule → gant
  _m.copy(pole).addScaledVector(_n, -pole.dot(_n))
  if (_m.lengthSq() < 1e-8) _m.set(0, -1, 0).addScaledVector(_n, _n.y)
  _m.normalize()
  const ca = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
  _u.copy(_n).multiplyScalar(ca).addScaledVector(_m, Math.sqrt(1 - ca * ca))
  _f.copy(_n).multiplyScalar(d).addScaledVector(_u, -a).normalize()
  // Repère de l'épaule : -y le long du bras, z dans le plan de flexion du coude
  _w.copy(_f).addScaledVector(_u, -_f.dot(_u))
  if (_w.lengthSq() < 1e-8) _w.copy(_m).negate()
  _w.normalize()
  _y.copy(_u).negate()
  _x.crossVectors(_y, _w)
  _M.makeBasis(_x, _y, _w)
  _E.setFromRotationMatrix(_M, 'XYZ')
  return { sx: _E.x, sy: _E.y * s, inw: _E.z * s, ex: -Math.acos(THREE.MathUtils.clamp(_u.dot(_f), -1, 1)) }
}

const _gt = new THREE.Vector3()
const _gp = new THREE.Vector3()
const _at = new THREE.Vector3()
const _as = new THREE.Vector3()
const _qb = new THREE.Quaternion()
const _qt = new THREE.Quaternion()
const _qc = new THREE.Quaternion()

/** Résout une cible de gant du style (repère de la poitrine, x vers la gauche du boxeur) pour un bras. */
function solveGlove(g: GloveTarget, side: Side, dims: RigDims | null, scaleArm: number): ArmPose {
  const arm = dims ?? ARM_DEFAULT
  const sh = side === 'L' ? arm.shoulderX : -arm.shoulderX
  // Cibles écrites pour un boxeur de référence : mises à la taille de ses bras
  _gt.set(g.x * scaleArm - sh, g.y * scaleArm, g.z * scaleArm)
  const out = side === 'L' ? 1 : -1
  _gp.set(g.pole[0] * out, g.pole[1], g.pole[2])
  return { ...armIK(_gt, _gp, arm.upper, arm.fore, side), wx: g.wx ?? 0 }
}

/** Gardes du style pour ce rig (cache invalidé si le perso ou les mesures changent). */
function guardsOf(rig: BoxerRig, char: CharacterId) {
  const dims = rig.dims.current
  const c = rig.guards.current
  if (c && c.char === char && c.dims === dims) return c
  const st = STYLES[char]
  const arm = dims ?? ARM_DEFAULT
  const k = (arm.upper + arm.fore) / (ARM_DEFAULT.upper + ARM_DEFAULT.fore)
  const mirror = (g: GloveTarget): GloveTarget => ({ ...g, x: -g.x })
  const next = {
    dims,
    char,
    lead: solveGlove(st.lead, 'L', dims, k),
    rear: solveGlove(st.rear, 'R', dims, k),
    block: solveGlove(st.block, 'L', dims, k),
    blockR: solveGlove(mirror(st.block), 'R', dims, k),
  }
  rig.guards.current = next
  return next
}

interface RigInput {
  state: FighterState
  stateT: number
  side: Side
  guard: boolean
  moving: number
  speedBuff: boolean
  winner: boolean
  seed: number
  /** Perso : style de combat (garde, appuis, rebond) et danse de victoire. */
  char?: CharacterId
  /** Coup en cours (état `move`) : clip joué, avancement (0..1) et démarrage (s), qui règle le fondu d'entrée. */
  move?: { clip: ClipId; p: number; startup?: number } | null
  /** État `hit` : durée de l'étourdissement. */
  stunFor?: number
  /** Coup encaissé : zone touchée, côté du coup (celui de l'attaquant) et numéro de la touche (relance la réaction). */
  hitZone?: HitZone
  hitSide?: Side
  hitSeq?: number
  /** Temps écoulé depuis le dernier coup bloqué (s) : recul de la garde. */
  blockT?: number
  /** Temps écoulé depuis la dernière parade réussie (s) : geste `look.mocap.parry`. */
  parryT?: number
  /** État `grab` : adversaire tenu (la projection se joue) ou non (bras tendus, saisie ratée). */
  grabbing?: boolean
  /** État `held` : horloge du lanceur (s depuis la prise), pour que les deux corps restent synchrones. */
  heldT?: number
  /** Entrée sur le ring : avancement du geste après la marche (0..1), pour le geste capturé (`look.mocap.entrance`). */
  entrance?: number
  /** Pose « spectacle » imposée (entrée sur le ring, danse de victoire : showClips.ts), sans miroir. */
  show?: MovePose | null
  /**
   * Vitesse du boxeur dans son propre repère (x vers sa gauche, z devant), en unités du modèle par seconde.
   * Absente (portraits) : déplacement vers l'avant d'après `moving`.
   */
  vel?: { x: number; z: number }
  /**
   * Esquive en cours ou qui se termine : direction dans le repère du boxeur (lat > 0 vers sa gauche),
   * avancement `p` (0 au départ, 1 à la fin du dash, poursuivi un instant pour la réception).
   */
  dash?: { lat: number; fwd: number; p: number } | null
  /** Vitesse de rotation sur lui-même (rad/s, > 0 vers sa gauche) : pivot capturé (`look.mocap.turn`). */
  turn?: number
  /** Patin d'entraînement : marche raide de mannequin, esquive de Titan. */
  dummy?: boolean
  /** Ivresse (Jin-Soo, `mods.sway`) : horloge du tangage de la simulation (Fighter.swayT), pour un buste synchrone. */
  sway?: number
}

/** Marche du patin : petits pas, bassin fixe. */
const DUMMY_FOOTWORK = { len: 0.32, lift: 0.03, dip: 0.01 }
/** Après la fin du dash : durée de la réception, en fractions de la durée de l'esquive. */
export const DASH_TAIL = 0.8

const _fL = new THREE.Vector3()
const _fR = new THREE.Vector3()

/** Cheville d'une jambe de garde posée au sol, dans le repère du parent du bassin (unités mises à l'échelle). */
function stanceAnkle(dims: RigDims, side: Side, leg: LegPose, yaw: number, out: THREE.Vector3) {
  footFK(side === 'L' ? dims.hipL : dims.hipR, dims.thigh, dims.shin, leg.hx, leg.hz * (side === 'L' ? 1 : -1), leg.knee, out)
  out.y = dims.ankleY + FOREFOOT * Math.sin(Math.max(0, leg.ank ?? 0))
  return out.multiplyScalar(dims.scale).applyAxisAngle(Y_AXIS, yaw)
}

/**
 * Pas chassé, phase u (0..1) d'un cycle : le pied de tête part (0 → 0,4) pendant que l'autre pousse,
 * double appui, puis le pied de queue le rejoint (0,5 → 0,9), double appui.
 * Décalages le long du déplacement en fractions de la longueur du cycle, nuls en moyenne : le corps avance
 * d'un cycle par tour, le pied posé recule donc à sa vitesse dans le repère du boxeur (il ne glisse pas au sol).
 * `upLead` / `upTrail` : levée du pied (0 posé, 1 au plus haut).
 */
function chasse(u: number) {
  return {
    lead: smooth(u / 0.4) - 0.8 - (u - 0.5),
    trail: smooth((u - 0.5) / 0.4) - 0.3 - (u - 0.5),
    upLead: u < 0.4 ? Math.sin((Math.PI * u) / 0.4) : 0,
    upTrail: u >= 0.5 && u < 0.9 ? Math.sin((Math.PI * (u - 0.5)) / 0.4) : 0,
  }
}

/**
 * Pose les deux pieds en pas chassé le long de (dx, dz) (repère du boxeur, unitaire) à partir des appuis `L` / `R`.
 * Le pied de tête est celui qui est déjà le plus en avant dans la direction du déplacement (jamais de croisé).
 * `len` : longueur du cycle, `lift` : hauteur du pied levé (unités du modèle), `w` : poids (0 = appuis seuls).
 * Renvoie la levée de chaque pied (pointe du pied qui suit).
 */
function placeChasse(dims: RigDims, L: LegPose, R: LegPose, yaw: number, u: number, dx: number, dz: number, len: number, lift: number, w: number) {
  stanceAnkle(dims, 'L', L, yaw, _fL)
  stanceAnkle(dims, 'R', R, yaw, _fR)
  const leadL = (_fL.x - _fR.x) * dx + (_fL.z - _fR.z) * dz >= 0
  const c = chasse(u)
  const oL = (leadL ? c.lead : c.trail) * len * dims.scale * w
  const oR = (leadL ? c.trail : c.lead) * len * dims.scale * w
  const upL = (leadL ? c.upLead : c.upTrail) * w
  const upR = (leadL ? c.upTrail : c.upLead) * w
  _fL.x += dx * oL
  _fL.z += dz * oL
  _fL.y += upL * lift * dims.scale
  _fR.x += dx * oR
  _fR.z += dz * oR
  _fR.y += upR * lift * dims.scale
  return { upL, upR }
}

/** Creux du bassin à chaque pose de pied du pas chassé (phases 0,42 et 0,92). */
const stepDip = (u: number) => {
  const b = (c: number) => {
    const d = Math.abs(u - c)
    return d < 0.14 ? Math.cos((d / 0.14) * (Math.PI / 2)) : 0
  }
  return b(0.42) + b(0.92)
}

/**
 * Signature d'esquive d'un style, en écarts à la garde : hauteur, buste, inclinaisons, pivot, bassin, tête,
 * bras, jambes (ancrées ou non) et pas chassé éventuel. `s` : côté (+1 vers la gauche du boxeur), `p` : avancement.
 */
interface DashSig {
  lift: number
  lean: number
  roll: number
  bodyRoll: number
  yaw: number
  bx: number
  bz: number
  headX: number
  arms: [ArmPose, ArmPose]
  legs: { L: LegPose; R: LegPose } | null
  /** Pas chassé pendant l'esquive : longueur, hauteur du pied, direction penchée vers l'avant (irimi). */
  chasse?: { len: number; lift: number; fwd: number }
}

function dashSig(id: DashId, s: number, p: number, st: (typeof STYLES)[CharacterId], gd: { lead: ArmPose; rear: ArmPose; block: ArmPose; blockR: ArmPose }): DashSig {
  const planted = { L: { ...st.legLead, plant: 1 }, R: { ...st.legRear, plant: 1 } }
  const bell = Math.sin(Math.PI * clamp(p))
  switch (id) {
    case 'titan':
      // Pas chassé lourd : il reste bas et compact, épaules montées derrière les deux gants, menton rentré
      return { lift: -0.09, lean: 0.12, roll: -s * 0.07, bodyRoll: 0, yaw: 0, bx: s * 0.07, bz: 0, headX: 0.15, arms: [gd.block, gd.blockR], legs: planted, chasse: { len: 0.34, lift: 0.045, fwd: 0 } }
    case 'nova':
      // Petit saut pivoté : le bassin monte en cloche, genoux repliés, hanches qui tournent vers le côté
      return {
        lift: 0.17 * bell - 0.03,
        lean: -0.08,
        roll: -s * 0.1,
        bodyRoll: -s * 0.05,
        yaw: s * 0.9,
        bx: 0,
        bz: 0,
        headX: -0.05,
        arms: [gd.lead, gd.rear],
        legs: { L: { hx: -0.55, hz: 0.12, knee: 1.1, ank: 0.3, plant: 0 }, R: { hx: 0.25, hz: 0.12, knee: 1.35, ank: 0.3, plant: 0 } },
      }
    case 'flash':
      // Slip arrière-latéral : la tête sort de la ligne, buste couché sur le côté, pieds qui restent au sol
      return { lift: -0.12, lean: -0.16, roll: -s * 0.4, bodyRoll: -s * 0.1, yaw: s * 0.15, bx: s * 0.1, bz: -0.06, headX: 0.08, arms: [gd.block, gd.blockR], legs: planted }
    case 'kobra':
      // Esquive muay : buste en arrière, coudes fermés devant le visage, jambe avant chargée (genou haut)
      return {
        lift: -0.08,
        lean: -0.28,
        roll: -s * 0.16,
        bodyRoll: -s * 0.04,
        yaw: -s * 0.2,
        bx: s * 0.05,
        bz: -0.05,
        headX: 0.1,
        arms: [gd.block, gd.blockR],
        legs: { L: { hx: -1.05, hz: 0.12, knee: 1.75, ank: 0.2, plant: 0 }, R: planted.R },
      }
    case 'ken':
      // Irimi : pas court en diagonale vers l'avant, bassin qui se met de face, poings serrés devant le menton
      return {
        lift: -0.1,
        lean: 0.2,
        roll: -s * 0.08,
        bodyRoll: 0,
        yaw: st.blade * 0.65,
        bx: s * 0.05,
        bz: 0.06,
        headX: 0.05,
        arms: [mix(gd.lead, gd.block, 0.5), mix(gd.rear, gd.blockR, 0.5)],
        legs: planted,
        chasse: { len: 0.28, lift: 0.03, fwd: 0.6 },
      }
    case 'mantis':
      // Pas pivoté du Wing Chun (chuen ma, Chum Kiu) : il reste droit et bas sur ses appuis, pivote les hanches d'un
      // quart de tour pour sortir de la ligne, petit pas chassé sur le côté ; bras avant en bong sao, l'autre en garde
      return {
        lift: -0.05,
        lean: 0.02,
        roll: -s * 0.04,
        bodyRoll: 0,
        yaw: s * 0.7,
        bx: s * 0.06,
        bz: 0,
        headX: 0.05,
        arms: [mix(gd.lead, gd.block, 0.5), gd.rear],
        legs: planted,
        chasse: { len: 0.3, lift: 0.03, fwd: 0 },
      }
    case 'lotus':
      // Tenkan d'aïkido : pivot circulaire sur les appuis, bassin bas, le bras avant balaie en arc pour
      // accompagner le coup qui passe ; la tête reste sur l'adversaire
      return {
        lift: -0.12,
        lean: 0.1,
        roll: -s * 0.1,
        bodyRoll: 0,
        yaw: s * 1.3,
        bx: s * 0.06,
        bz: 0,
        headX: 0,
        arms: [{ sx: -1.3, sy: 0.6, inw: -0.4, ex: -0.5 }, gd.rear],
        legs: planted,
      }
    case 'jinsoo':
      // Chute ivre rattrapée : il bascule bas sur le côté comme s'il tombait, bras qui battent pour se
      // rattraper (l'un vers le haut, l'autre vers le sol), puis se redresse d'un coup de reins
      return {
        lift: -0.22 * bell - 0.04,
        lean: -0.12 + 0.3 * bell,
        roll: -s * (0.35 + 0.15 * bell),
        bodyRoll: -s * 0.14 * bell,
        yaw: s * 0.35,
        bx: s * 0.12,
        bz: 0,
        headX: -0.12,
        arms: [
          { sx: -2.2 + 0.6 * bell, sy: 0.9, inw: -0.6, ex: -0.4, wx: 0.6 },
          { sx: 0.35, sy: -0.5, inw: -0.3, ex: -0.2 },
        ],
        legs: { L: { ...st.legLead, knee: 0.7 + 0.3 * bell, plant: 1 }, R: { ...st.legRear, knee: 0.9, plant: 1 } },
        chasse: { len: 0.4, lift: 0.07, fwd: 0 },
      }
    default:
      // Esquiva de capoeira : très bas sur les appuis, buste couché, un bras devant le visage, l'autre vers le sol
      return { lift: -0.34, lean: 0.62 - st.lean, roll: -0.22, bodyRoll: 0, yaw: 0, bx: 0, bz: 0, headX: -0.25 - st.headX, arms: [gd.block, ESQUIVA_FLOOR], legs: planted }
  }
}

/**
 * Anime le squelette à partir de l'état du boxeur (coup, garde, touché, K.O., victoire…).
 * La garde suit le style de combat du perso (styles.ts) ; les coups suivent les clips de `clips/`,
 * raccordés à cette garde (les membres que le clip ne cite pas y restent).
 * Les pieds ancrés (`plant`) sont tenus au sol par IK pendant que le bassin bouge.
 */
/** Animation d'état à jouer : clip, identité, cadence, et avancement (joué une fois) en fonction de son temps. */
interface MocapWant {
  key: string
  name: string
  rate: number
  p?: (t: number) => number
  /** Durée du fondu d'entrée (défaut `STATE_CLIP_FADE`). */
  fade?: number
}

/** Réaction au coup encaissé, selon la zone touchée (build-fight-anims.mjs) ; suffixe `M` : coup venu de l'autre côté. */
const HIT_CLIPS: Record<HitZone, string> = { tete: 'hitHead', corps: 'hitBody', jambe: 'hitLeg', lourd: 'hitHeavy' }
/** Fondu d'une réaction : presque sec, pour que le choc se lise pendant l'arrêt sur image. */
const HIT_FADE = 0.05
/** Avancement au moment du choc : le corps plie déjà pendant l'arrêt sur image. */
const HIT_START = 0.12
/** Avancement du geste de parade au moment du contact. */
const PARRY_START = 0.3
/** Recul de la garde après un coup bloqué : durée (s) et angle (rad). */
const BLOCK_RECOIL = { time: 0.3, lean: 0.2 }
/**
 * Body slam (build-fight-anims.mjs), ramené sur l'horloge de la simulation (RULES.grab) :
 *   - `grab` (1,25 s) : mains tendues (0 → 0,2), prise tenue devant (→ 0,6), puis soulevé, pivot et impact
 *     (0,63 → 1,25). Saisie ratée : les bras se referment sur le vide et reviennent ;
 *   - `slamEnd` (0,71 s), après l'impact : à genou (0 → 0,33), puis retour en garde (0,36 → 0,71). Il part de
 *     l'orientation pivotée par la simulation : la bascule de clip et le pivot tombent sur la même image.
 */
const GRAB_LEN = 1.25
const SLAM_END_LEN = 0.71
const span = (t: number, t0: number, t1: number, a: number, b: number) => a + (b - a) * clamp((t - t0) / (t1 - t0))
function grabTime(t: number, holding: boolean) {
  const g = RULES.grab
  if (!holding) return t < g.startup ? span(t, 0, g.startup, 0, 0.2) : t < g.startup + 0.1 ? span(t, g.startup, g.startup + 0.1, 0.2, 0.32) : span(t, g.startup + 0.1, g.startup + g.whiff, 0.32, 0)
  return t < g.tech ? span(t, 0, g.tech, 0.2, 0.6) : span(t, g.tech, g.slam, 0.633, GRAB_LEN)
}
const slamEndTime = (t: number) => (t < 0.3 ? span(t, 0, 0.3, 0, 0.33) : span(t, 0.3, RULES.grab.end - RULES.grab.slam, 0.363, SLAM_END_LEN))
/** Victime tenue : elle se débat (début de `held`, 0 → 0,22 s sur 0,69), puis chute `fall` pendant le vol (slam.ts). */
const HELD_STRUGGLE = 0.22 / 0.69

/**
 * Animation d'état capturée du modèle pour l'état du boxeur, hors coups, esquive et entrée procédurale :
 *   - tout perso à modèle glTF : coup encaissé selon la zone, saisie et projection, chute K.O. tirée au hasard,
 *     chute du balayage, relevé (`rig.koMem`) ;
 *   - persos à animations d'état (`look.mocap` : Nova, Lotus) : geste d'entrée, garde, déplacements,
 *     blocage, étourdissement.
 * Null : pas d'animation d'état (rig procédural).
 */
function stateClip(f: RigInput, look: CharacterLook, mem: BoxerRig['koMem']['current'], sp: number, vx: number, vz: number): MocapWant | null {
  const m = look.mocap
  // Geste d'entrée (Lotus : bisou soufflé), calé sur l'avancement de l'entrée ; prime sur la pose procédurale
  const entrance = m?.entrance
  if (entrance && f.entrance !== undefined) {
    const from = entrance.from ?? 0
    return { key: 'entrance', name: entrance.clip, rate: 1, p: () => clamp(((f.entrance ?? 1) - from) / (1 - from)) }
  }
  if (m?.entranceIdle !== undefined && f.entrance !== undefined && f.entrance >= m.entranceIdle) return { key: 'idle', name: m.idle, rate: 1, fade: ENTRANCE_IDLE_FADE }
  // Esquive capturée (roulade de Jin-Soo) : jouée une fois depuis le début du dash, réception comprise
  if (m?.dash && mem.roll !== null && !f.show) {
    const d = m.dash
    return { key: 'dash', name: mem.rollClip ?? d.clip, rate: 1, p: () => clamp((mem.roll ?? d.dur) / d.dur) }
  }
  if (f.show || f.dash) return null
  if (look.model) {
    // Projeté : il arrive au sol déjà couché (fin du clip `held`), même K.O.
    if ((f.state === 'ko' || f.state === 'down') && mem.from === 'held') return { key: 'thrown', name: FALL_CLIP.clip, rate: 1, p: () => 1 }
    if (f.state === 'hit') {
      const len = Math.max(0.35, f.stunFor ?? 0.5)
      const zone = f.hitZone ?? 'corps'
      // Un coup de la droite arrive sur le côté gauche : la jambe gauche cède, la tête part vers la droite
      const name = HIT_CLIPS[zone] + ((f.hitSide === 'L') !== (zone === 'tete') ? 'M' : '')
      return { key: `hit${f.hitSeq ?? 0}`, name, rate: 1, fade: HIT_FADE, p: () => HIT_START + (1 - HIT_START) * Math.pow(clamp(f.stateT / len), 0.75) }
    }
    if (f.state === 'grab') {
      // Après l'impact : clip suivant, sans fondu (la racine vient de pivoter)
      if (f.grabbing && f.stateT >= RULES.grab.slam) return { key: 'slamEnd', name: 'slamEnd', rate: 1, fade: 1e-3, p: () => slamEndTime(f.stateT - RULES.grab.slam) / SLAM_END_LEN }
      return { key: f.grabbing ? 'grabHold' : 'grab', name: 'grab', rate: 1, fade: 0.07, p: () => grabTime(f.stateT, !!f.grabbing) / GRAB_LEN }
    }
    if (f.state === 'held') {
      const u = slamProgress(f.heldT ?? 0)
      if (u < 0) return { key: 'held', name: 'held', rate: 1, fade: 0.08, p: () => clamp((f.heldT ?? 0) / RULES.grab.tech) * HELD_STRUGGLE }
      return { key: 'slamFall', name: FALL_CLIP.clip, rate: 1, fade: 0.06, p: () => clamp(slamProgress(f.heldT ?? 0)) }
    }
    if (f.state === 'ko') {
      // Chute jouée une fois, puis figée au sol
      const c = KO_CLIPS[mem.pick] ?? KO_CLIPS[0]
      return { key: `ko${mem.pick}`, name: c.clip, rate: 1, p: () => clamp(f.stateT / c.dur) }
    }
    if (f.state === 'down') return { key: 'fall', name: FALL_CLIP.clip, rate: 1, p: () => clamp(f.stateT / FALL_CLIP.dur) }
    if (f.state === 'idle' && mem.up !== null) return { key: 'getUp', name: GETUP_CLIP, rate: 1, p: () => clamp((mem.up ?? mem.upLen) / mem.upLen) }
  }
  if (!m) return null
  switch (f.state) {
    case 'stun': {
      // Étourdi (endurance vide) : geste calé sur la durée
      if (!m.hit) return null
      const len = Math.max(0.35, f.stunFor ?? 0.5)
      return { key: 'hit', name: m.hit.clip, rate: 1, p: () => clamp(f.stateT / len) }
    }
    case 'idle': {
      // Coup dévié : la paume part déjà levée, le coup vient d'arriver
      const pa = m.parry
      if (pa && f.parryT !== undefined && f.parryT < pa.dur) return { key: 'parry', name: pa.clip, rate: 1, fade: HIT_FADE, p: () => PARRY_START + (1 - PARRY_START) * clamp((f.parryT ?? 0) / pa.dur) }
      // Blocage : le geste monte puis reste tenu (ou boucle : garde haute qui respire)
      const g = m.guard
      if (f.guard) return { key: 'guard', name: g.clip, rate: 1, p: g.loop ? undefined : (t) => clamp(t / g.dur) }
      if (sp > 0.25) {
        // Déplacement : clip de l'axe dominant, cadence suivant la vitesse ; la marche avant rejoue le recul à l'envers
        const side = Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? m.left : m.right) : vz > 0 && m.fwd ? m.fwd : m.back
        // Marche toutes directions (Jin-Soo) : jouée à l'envers à reculons
        const c = side ?? m.walk
        // Sans clip de déplacement (Zumbi) : la garde au repos (ginga) s'accélère avec la vitesse
        if (!c) return { key: 'idle', name: m.idle, rate: Math.min(1.8, Math.max(1, 0.8 + sp * 0.25)) }
        // Marche : à reculons franchement (pas en pas chassé), jouée à l'envers
        const walk = c === m.walk && !side
        const key = c === m.back ? (vz > 0 ? 'fwd' : 'back') : walk ? (vz < -0.5 * sp ? 'walkBack' : 'walk') : c.clip
        const rate = Math.min(2.2, Math.max(0.6, sp / (c.speed ?? sp)))
        const loop = (t: number) => (t / c.dur) % 1
        return { key, name: c.clip, rate, p: key === 'fwd' || key === 'walkBack' ? (t) => 1 - loop(t) : loop }
      }
      // Il tourne sur place : petits pas de pivot (seuil plus bas pour en sortir que pour y entrer)
      if (m.turn) {
        const w = f.turn ?? 0
        mem.turning = Math.abs(w) > (mem.turning ? 0.45 : 0.9) ? (w > 0 ? 1 : -1) : 0
        if (mem.turning) {
          const c = mem.turning > 0 ? m.turn.left : m.turn.right
          return { key: c.clip, name: c.clip, rate: Math.min(2.2, Math.max(0.6, Math.abs(w) / (c.speed ?? 2))), p: (t) => (t / c.dur) % 1 }
        }
      }
      return { key: 'idle', name: m.idle, rate: 1 }
    }
    default:
      return null
  }
}

/** Geste sous un fondu : il continue sur son élan, en ralentissant, au lieu de se figer d'un coup. */
function runOn(prev: ModelClip['prev'], dt: number) {
  if (!prev) return
  runOn(prev.prev, dt)
  if (prev.p !== undefined && prev.v) {
    prev.p = clamp(prev.p + prev.v * dt)
    prev.v *= Math.exp(-RUN_ON * dt)
  } else if (prev.p === undefined) prev.t += dt
}
/** Au-delà, les gestes les plus anciens d'une suite de fondus coupés ne se voient plus. */
const UNDER_MAX = 3
/** Animation affichée, à garder sous la suivante avec ce qu'elle recouvrait encore : la pose repart exactement d'où elle est. */
function under(clip: ModelClip | null): ModelClip['prev'] {
  if (!clip || clip.w <= 0) return undefined
  const { key: _key, fade: _fade, ...prev } = clip
  let last: ModelClip['prev'] = prev
  for (let i = 1; last && i < UNDER_MAX; i++) last = last.prev
  if (last) last.prev = undefined
  return prev
}
/** Amortissement de cet élan (1/s). */
const RUN_ON = 10

export function animateRig(rig: BoxerRig, f: RigInput, t: number, dt: number) {
  const body = rig.body.current
  const torso = rig.torso.current
  const head = rig.head.current
  if (!body || !torso || !head) return
  // Au tapis (balayage) : même pose qu'un K.O., la racine du boxeur fait la chute
  const ko = f.state === 'ko' || f.state === 'down'
  const char = f.char ?? 'titan'
  const st = STYLES[char]
  const gd = guardsOf(rig, char)

  // Jeu de jambes : la phase du pas chassé avance avec la distance parcourue (un cycle = `len`)
  const fw = f.dummy ? DUMMY_FOOTWORK : st.footwork
  const stp = rig.step.current
  const vx = f.vel?.x ?? 0
  const vz = f.vel?.z ?? (f.moving > 0.08 ? f.moving * 2 : 0)
  const sp = Math.hypot(vx, vz)
  const walkOn = f.state === 'idle' && sp > 0.25
  let phaseU = rig.walk.current - Math.floor(rig.walk.current)
  // Pieds en double appui (fin de chaque demi-pas)
  const resting = (phaseU >= 0.4 && phaseU < 0.5) || phaseU >= 0.9
  if (walkOn) {
    stp.dx = vx / sp
    stp.dz = vz / sp
    // Pas latéraux plus courts : les pieds ne se croisent pas
    rig.walk.current += (sp * dt) / (fw.len * (1 - 0.3 * Math.abs(stp.dx)))
  } else if (!resting && stp.w > 0.02) rig.walk.current += dt * 3 // à l'arrêt, le pied en l'air finit son pas
  phaseU = rig.walk.current - Math.floor(rig.walk.current)
  stp.w += ((walkOn ? 1 : resting || f.state !== 'idle' ? 0 : stp.w) - stp.w) * (1 - Math.exp(-10 * dt))

  // Garde du style : bras avant = gauche, bassin de profil, buste et tête qui se remettent face à l'adversaire
  let pl: ArmPose = gd.lead
  let pr: ArmPose = gd.rear
  let lean = st.lean
  let twist = st.blade * 0.35
  let roll = 0
  let lift = BASE_POSE.y + st.crouch
  let lambda = 16
  let bodyYaw = -st.blade
  let bodyRoll = 0
  let headX: number | null = null
  let headY = st.blade * 0.65
  let chestX = st.chest
  let chestY = 0
  let chestZ = 0
  // Balancement latéral du bassin (muay-thaï surtout) et rebond
  const phase = t * st.bounce.freq + f.seed * 1.7
  let bx = ko ? 0 : Math.sin(phase * 0.5) * st.bounce.sway
  let bz = 0
  let bounce = ko ? 0 : (Math.sin(phase) * 0.5 + 0.5) * st.bounce.amp
  /** Jambes imposées (clip, ou appuis de la garde) ; null = jambes relâchées / K.O. en cinématique directe. */
  let legs: { L: LegPose; R: LegPose } | null = { L: st.legLead, R: st.legRear }
  /** Chevilles posées explicitement (pas chassé), repère du parent du bassin ; priment sur l'appui de la pose. */
  let feet: { L: THREE.Vector3; R: THREE.Vector3 } | null = null
  let toe = { L: 0, R: 0 }
  const restArm = (side: Side) => (side === 'L' ? gd.lead : gd.rear)
  const dims = rig.dims.current

  // Pose spectacle (entrée, danse) ; un vainqueur sans pose imposée danse quand même
  let show = !ko && f.show ? f.show : null
  if (!show && !ko && f.winner) show = evalDance(char, t)
  // Danse de victoire portée par le modèle glTF (flare de Mantis) : fondu d'entrée, puis de sortie
  // Le patin prend la garde de Titan, pas son modèle ni ses captures
  const look = f.dummy ? PATIN_LOOK : CHARACTERS[char].look
  const danceClip = look.danceClip
  // Coup joué par la mocap du modèle (Jin-Soo, Nova) : calé sur l'avancement du coup, joué une fois
  const capt = !ko && f.state === 'move' && f.move && look.moveClips?.includes(f.move.clip) ? f.move : null
  const clip = rig.clip.current
  let want: MocapWant | null = null
  // K.O. et relevé : chute tirée à l'entrée en K.O. ; relevé au retour en garde, interrompu par la garde ou un déplacement
  const mem = rig.koMem.current
  if (f.state !== mem.state) {
    if (f.state === 'ko') mem.pick = Math.floor(Math.random() * KO_CLIPS.length)
    mem.up = f.state === 'idle' && (mem.state === 'ko' || mem.state === 'down') ? 0 : null
    mem.upLen = mem.state === 'down' ? GETUP_AFTER_DOWN : GETUP_AFTER_KO
    mem.from = mem.state
    mem.state = f.state
  } else if (mem.up !== null) {
    mem.up += dt
    if (mem.up >= mem.upLen || f.guard || sp > 0.6) mem.up = null
  }
  // Roulade capturée (`look.mocap.dash`) : lancée avec le dash, poursuivie pendant la réception, interrompue
  // par un coup, un coup reçu ou la garde
  const rollClip = look.mocap?.dash
  if (rollClip && f.state === 'dash' && (mem.roll === null || mem.roll >= rollClip.dur)) {
    mem.roll = 0
    const { lat, fwd } = f.dash ?? { lat: 0, fwd: 1 }
    const dirs = rollClip.dirs
    mem.rollClip = !dirs ? undefined : Math.abs(lat) > Math.abs(fwd) ? (lat > 0 ? dirs.left : dirs.right) : fwd > 0 ? dirs.fwd : dirs.back
  } else if (mem.roll !== null) {
    mem.roll += dt
    if (!rollClip || mem.roll >= rollClip.dur || (f.state !== 'dash' && f.state !== 'idle') || f.guard) mem.roll = null
  }
  if (danceClip && !ko && f.winner) {
    if (clip && clip.name === danceClip) {
      clip.t += dt * (look.danceHold?.rate ?? 1)
      clip.w = Math.min(1, clip.w + dt / CLIP_FADE_IN)
    } else rig.clip.current = { name: danceClip, t: 0, w: 0, hold: look.danceHold?.from }
  } else if (capt) {
    const p = clamp(capt.p)
    if (clip && clip.name === capt.clip && clip.p !== undefined && p >= clip.p) {
      if (p > clip.p) clip.v = (p - clip.p) / Math.max(dt, 1e-3)
      clip.p = p
      clip.w = Math.min(1, clip.w + dt / clip.fade!)
      if (clip.w >= 1) clip.prev = undefined
      else runOn(clip.prev, dt)
    } else {
      // Nouveau coup : l'animation affichée continue dessous le temps du fondu
      const prev = under(clip)
      rig.clip.current = { name: capt.clip, t: 0, w: 0, p, prev, fade: THREE.MathUtils.clamp((f.move?.startup ?? 0) * 0.8, MOVE_CLIP_FADE_MIN, STATE_CLIP_FADE) }
    }
  } else if ((want = stateClip(f, look, mem, sp, vx, vz))) {
    // Animation d'état capturée (Nova) : même état, on avance ; sinon fondu court depuis l'image affichée
    const w = want
    if (clip && clip.key === w.key) {
      clip.t += dt * w.rate
      const was = clip.p
      clip.p = w.p?.(clip.t)
      // Boucle qui repart à zéro : on garde la vitesse d'avant
      if (clip.p !== undefined && was !== undefined && Math.abs(clip.p - was) < 0.5) clip.v = (clip.p - was) / Math.max(dt, 1e-3)
      clip.w = Math.min(1, clip.w + dt / (clip.fade ?? STATE_CLIP_FADE))
      if (clip.w >= 1) clip.prev = undefined
      else runOn(clip.prev, dt)
    } else {
      const prev = under(clip)
      rig.clip.current = { name: w.name, key: w.key, t: 0, w: 0, p: w.p?.(0), prev, full: true, fade: w.fade ?? (clip && !clip.key ? MOVE_CLIP_FADE_OUT : STATE_CLIP_FADE) }
    }
  } else if (clip) {
    clip.t += dt
    clip.w -= dt / (clip.full ? STATE_CLIP_FADE : clip.p !== undefined ? MOVE_CLIP_FADE_OUT : CLIP_FADE_OUT)
    if (clip.prev) clip.prev.w -= dt / MOVE_CLIP_FADE_OUT
    if (clip.w <= 0) rig.clip.current = null
  }
  // Garde animée du style (ginga de la capoeira) : à l'arrêt, hors garde haute
  if (!show && f.state === 'idle' && !f.guard && f.moving <= 0.08) show = evalStance(char, t + f.seed * 0.37)
  /** Pivot des pieds ancrés : celui du bassin en spectacle, celui de la garde pendant un coup (les hanches tournent sur des appuis fixes). */
  let plantYaw: number | null = null
  let inMove = false
  const dashOn = !show && !!f.dash && (f.state === 'dash' || f.state === 'idle')
  if (show) {
    pl = show.armB
    pr = show.armA
    legs = { L: show.legB, R: show.legA }
    lift = show.y
    // Tour le plus court vers la cible : un clip qui boucle après un tour complet (2π ≡ 0) ne se déroule pas à l'envers
    const cur = body.rotation.y
    bodyYaw = cur + Math.atan2(Math.sin(show.yaw - cur), Math.cos(show.yaw - cur))
    bodyRoll = show.roll
    lean = show.tx
    twist = show.ty
    roll = show.tz
    headX = show.hx
    headY = show.hy
    chestX = show.cx
    chestY = show.cy
    chestZ = show.cz
    bx = show.bx
    bz = show.bz
    bounce = 0
    lambda = 22
  } else if (dashOn && f.dash) {
    // Esquive : signature du style, montée vite, tenue, puis réception (le bassin amortit) et retour à la garde
    const d = f.dash
    const p = d.p
    const env = p < 0.22 ? smooth(p / 0.22) : p < 1 ? 1 : 1 - smooth((p - 1) / DASH_TAIL)
    const land = p > 0.85 ? Math.sin(Math.PI * clamp((p - 0.85) / 0.75)) : 0
    const s = Math.abs(d.lat) > 0.3 ? Math.sign(d.lat) : f.seed % 2 ? 1 : -1
    const sig = dashSig(f.dummy ? 'titan' : st.dash, s, p, st, gd)
    lift += sig.lift * env - land * 0.05 - (p < 0.15 ? Math.sin((Math.PI * p) / 0.15) * 0.03 : 0)
    lean = st.lean + sig.lean * env
    roll = sig.roll * env
    bodyRoll = sig.bodyRoll * env
    bodyYaw = -st.blade + sig.yaw * env
    bx = bx * (1 - env) + sig.bx * env
    bz = sig.bz * env
    headX = st.headX + sig.headX * env
    headY = st.blade * 0.65 - sig.yaw * env
    bounce *= 1 - env
    pl = mix(gd.lead, sig.arms[0], env)
    pr = mix(gd.rear, sig.arms[1], env)
    if (env > 0.1 && sig.legs) legs = sig.legs
    plantYaw = -st.blade
    if (sig.chasse && dims) {
      let dx = d.lat
      let dz = d.fwd + sig.chasse.fwd
      const n = Math.hypot(dx, dz) || 1
      dx /= n
      dz /= n
      const up = placeChasse(dims, st.legLead, st.legRear, -st.blade, Math.min(0.999, p / 1.1), dx, dz, sig.chasse.len, sig.chasse.lift, env)
      feet = { L: _fL, R: _fR }
      toe = { L: up.upL * 0.3, R: up.upR * 0.3 }
    }
    lambda = 26
  } else
    switch (f.state) {
      case 'move': {
        if (!f.move) break
        const p = clamp(f.move.p)
        const m = evalMove(f.move.clip, p)
        // Clips écrits pour un coup du côté droit : miroir pour le gauche
        const right = f.side === 'R'
        const mir = right ? 1 : -1
        // Raccord à la garde en début et fin de clip
        const w = smooth(p / 0.14) * smooth((1 - p) / 0.14)
        // Hauteur, buste et poitrine : écarts du clip ajoutés à la posture du style
        lift = st.crouch + m.y
        lean = st.lean + (m.tx - BASE_POSE.tx)
        roll = m.tz * mir
        bodyRoll = m.roll * mir
        chestX = st.chest + m.cx
        chestY = m.cy * mir
        chestZ = m.cz * mir
        bx = bx * (1 - w) + m.bx * mir
        bz = m.bz
        bounce *= 1 - w
        // Pivot des hanches, exprimé « côté qui frappe vers l'avant ». Bras / jambe arrière : pivot du clip tel quel,
        // raccordé à la garde aux extrémités. Bras / jambe avant : le clip s'ajoute au profil de la garde.
        const stance = -st.blade * mir
        const c = right ? m.yaw + (1 - w) * shortAngle(stance - m.yaw) : stance + m.yaw * (1 - stance / 1.6)
        const cur = body.rotation.y
        bodyYaw = cur + shortAngle(c * mir - cur)
        twist = right ? st.blade * 0.35 * (1 - w) + m.ty * w : st.blade * 0.35 + m.ty * mir
        headX = st.headX + m.hx
        // Tête : le regard voulu par le clip (somme de ses rotations), quel que soit le pivot réel du corps
        headY = THREE.MathUtils.clamp(shortAngle((m.yaw + m.ty + m.cy + m.hy) * mir - (c * mir + twist + chestY)), -1.4, 1.4)

        // Inclinaison latérale : le bassin pivote autour des hanches, pas autour du sol
        // (sinon un coup de pied buste couché emporte les hanches loin de la cible et de la jambe d'appui)
        const scale = dims?.scale ?? 1
        const hipY = (dims?.hipL.y ?? 0.85) * scale
        const yawGoal = c * mir
        bx += hipY * Math.sin(bodyRoll) * Math.cos(yawGoal)
        bz -= hipY * Math.sin(bodyRoll) * Math.sin(yawGoal)
        lift += hipY * (1 - Math.cos(bodyRoll))

        // Visée : cible du clip (repère du boxeur, unités du modèle) ramenée dans le repère du corps
        _qb.setFromEuler(_E.set(0, bodyYaw, bodyRoll)).invert()
        const aimPoint = (l: { ax?: number; ay?: number; az?: number }) =>
          _at
            .set((l.ax ?? 0) * mir, l.ay ?? 0, l.az ?? 0)
            .sub(_v.set(bx, bounce + lift, bz).divideScalar(scale))
            .applyQuaternion(_qb)
        const arm = (a: ArmPose, side: Side) => {
          const base = mix(a, restArm(side), clamp(a.g ?? 0))
          const aim = clamp(a.aim ?? 0)
          const sh = side === 'L' ? dims?.shL : dims?.shR
          if (aim <= 0 || !dims?.torso || !sh) return base
          // Épaule dans le repère du corps, sous le buste et la poitrine du clip
          _qt.setFromEuler(_E.set(lean, twist, roll))
          _as.copy(sh)
          if (dims.chest) {
            _qc.setFromEuler(_E.set(chestX, chestY, chestZ))
            _as.applyQuaternion(_qc).add(dims.chest)
            _qt.multiply(_qc)
          }
          _as.applyQuaternion(_qt).add(dims.torso)
          aimPoint(a).sub(_as).applyQuaternion(_qt.invert())
          // Coude : vers le bas et l'extérieur, levé à l'horizontale par `ap`
          const up = clamp(a.ap ?? 0)
          _gp.set((side === 'L' ? 1 : -1) * (0.35 + up), up - 1, -0.25)
          const ik = armIK(_at, _gp, dims.upper, dims.fore, side)
          return mix(base, { ...ik, wx: base.wx, wz: base.wz }, aim)
        }
        const leg = (l: LegPose, side: Side) => {
          const base = mixLeg(l, side === 'L' ? st.legLead : st.legRear, clamp(l.g ?? 0))
          const aim = clamp(l.aim ?? 0)
          if (aim <= 0 || !dims) return base
          const ik = legIK(aimPoint(l).sub(side === 'L' ? dims.hipL : dims.hipR), dims.thigh, dims.shin)
          const out = side === 'L' ? 1 : -1
          // Angle de visée pris au tour le plus proche de la hanche réelle : pendant un coup tournant la cible
          // passe derrière le bassin, l'angle franchit ±π et changerait de signe d'une image à l'autre
          const cur = (side === 'L' ? rig.legL : rig.legR).current?.rotation.x ?? base.hx
          const ikx = cur + shortAngle(ik.hx - cur)
          return { ...base, hx: base.hx + (ikx - base.hx) * aim, hz: base.hz + (ik.hz * out - base.hz) * aim, knee: base.knee + (ik.knee - base.knee) * aim }
        }
        pl = arm(right ? m.armB : m.armA, 'L')
        pr = arm(right ? m.armA : m.armB, 'R')
        legs = { L: leg(right ? m.legB : m.legA, 'L'), R: leg(right ? m.legA : m.legB, 'R') }
        plantYaw = -st.blade
        inMove = true
        // Fondu d'entrée : le coup part de la pose réelle (jambe encore tendue du coup précédent d'une suite)
        // au lieu de sauter à la garde du début du clip ; suivi serré ensuite, pour un impact net
        lambda = 8 + 37 * smooth(p / 0.3)
        break
      }
      case 'dash':
        // Sans direction d'esquive (portraits) : pas de côté générique, gants levés
        lean = 0.45
        pl = gd.block
        pr = gd.blockR
        legs = null
        break
      case 'hit': {
        // Sonné tant que dure l'étourdissement : la pose de recul s'efface sur la fin
        const h = Math.pow(1 - clamp(f.stateT / Math.max(0.28, f.stunFor ?? 0.28)), 0.6)
        pl = mix(gd.lead, HIT, h)
        pr = mix(gd.rear, HIT, h)
        lean = st.lean - 0.4 * h
        roll = 0.15 * h * (f.seed % 2 ? 1 : -1)
        lambda = 30
        break
      }
      case 'stun':
        pl = pr = STUN
        roll = Math.sin(t * 5) * 0.22
        lean = Math.sin(t * 3.3) * 0.12 - 0.05
        twist = Math.sin(t * 2.1) * 0.3
        bodyYaw = headY = chestX = 0
        legs = null
        bounce = 0
        lambda = 6
        break
      case 'ko':
        pl = pr = KO
        lean = 0
        bodyYaw = headY = chestX = twist = 0
        legs = null
        lambda = 6
        break
      default:
        if (f.guard) {
          pl = gd.block
          pr = gd.blockR
          lean = st.lean + 0.08
          lift -= 0.04
          headX = st.headX + 0.12
          bounce *= 0.4
        }
    }

  // Ivresse (Jin-Soo) : le buste tangue au rythme de la simulation. Penché en arrière (moitié haute de la
  // sinusoïde), il esquive les coups hauts : le penché s'accentue alors nettement. Roulis lent, tête qui
  // compense, bassin qui roule ; en marche, le roulis grandit (il titube). Atténué en garde haute.
  rig.sway.current.lean = 0
  rig.sway.current.roll = 0
  if (f.sway !== undefined && !show && !dashOn && !ko && f.state === 'idle') {
    const ph = (2 * Math.PI * f.sway) / DRUNK_PERIOD
    const back = Math.sin(ph)
    const side = Math.sin(ph * 0.5 + 0.7)
    const k = f.guard ? 0.35 : 1
    const walk = 1 + clamp(sp / 1.5)
    const dLean = -(0.14 * back + 0.14 * smooth((back - 0.5) / 0.5)) * k
    const dRoll = 0.09 * side * k * walk
    lean += dLean
    roll += dRoll
    // Repris par GltfBoxer par-dessus l'animation capturée (idle ivre de Jin-Soo) : l'esquive reste visible
    rig.sway.current.lean = dLean
    rig.sway.current.roll = dRoll
    bodyRoll += 0.04 * side * k * walk
    bx += 0.04 * side * k
    headX = (headX ?? st.headX) + 0.12 * back * k
    lift -= 0.025 * Math.max(0, back) * k
  }

  // Coup bloqué : la garde encaisse, le buste recule d'un coup puis revient
  if (f.blockT !== undefined && f.blockT < BLOCK_RECOIL.time && f.state === 'idle' && !show && !dashOn) {
    const k = f.blockT / BLOCK_RECOIL.time
    const back = -BLOCK_RECOIL.lean * (1 - k) * (1 - k)
    lean += back
    rig.sway.current.lean += back
    lambda = 34
  }

  // Déplacement en garde : pas chassés posés par IK, bassin qui creuse à chaque appui, buste vers le pas
  if (!show && !inMove && !dashOn && f.state === 'idle' && stp.w > 0.01 && dims && legs) {
    const w = stp.w
    const up = placeChasse(dims, legs.L, legs.R, -st.blade, phaseU, stp.dx, stp.dz, fw.len * (1 - 0.3 * Math.abs(stp.dx)), fw.lift, w)
    feet = { L: _fL, R: _fR }
    toe = { L: up.upL * 0.35, R: up.upR * 0.35 }
    plantYaw = -st.blade
    bounce = bounce * (1 - 0.6 * w) - fw.dip * stepDip(phaseU) * w
    if (!f.dummy) {
      lean += 0.07 * stp.dz * w
      roll -= 0.05 * stp.dx * w
    }
  }

  // Jambes : clip ou appuis de la garde (avec pieds ancrés), sinon marche / K.O.
  const legPose = (side: Side) => {
    const out = side === 'L' ? 1 : -1
    const lp = legs?.[side]
    if (lp) return { hx: lp.hx, hz: lp.hz * out, knee: lp.knee, ank: (lp.ank ?? 0) + toe[side], plant: feet ? 1 : (lp.plant ?? 0), hy: (lp.hy ?? 0) * out }
    if (ko) return { hx: side === 'L' ? 0.2 : -0.2, hz: 0, knee: 0.1, ank: 0, plant: 0, hy: 0 }
    // Jambes relâchées (étourdi) : appuis de la garde à moitié
    const base = side === 'L' ? st.legLead : st.legRear
    return { hx: base.hx * 0.5, hz: base.hz * out, knee: base.knee * 0.6, ank: 0, plant: 0, hy: 0 }
  }
  const targets = { L: legPose('L'), R: legPose('R') }

  // Bassin : hauteur, déplacement, rotations (avant l'IK, qui en dépend)
  follow(body.position, 'y', bounce + lift, 20, dt)
  follow(body.position, 'x', bx, 16, dt)
  follow(body.position, 'z', bz, 16, dt)
  // Après une pirouette (entrée de Nova), revenir au tour le plus proche plutôt que de la dérouler à l'envers
  if (!show && !inMove && Math.abs(body.rotation.y) > Math.PI) body.rotation.y -= Math.PI * 2 * Math.round(body.rotation.y / (Math.PI * 2))
  follow(body.rotation, 'y', bodyYaw, legs ? lambda : 14, dt)
  follow(body.rotation, 'z', bodyRoll, legs ? lambda : 14, dt)
  // Coup capturé : la mocap porte tout le corps (racine comprise, face à l'adversaire). Le bassin du rig est
  // ramené au neutre à proportion du fondu, pour que pivot et décalage de la garde ne s'y ajoutent pas.
  const mc = rig.clip.current
  if (mc && (mc.p !== undefined || mc.full)) {
    const pw = mc.prev && (mc.prev.p !== undefined || mc.prev.full) ? clamp(mc.prev.w) : 0
    const wN = clamp(mc.w + pw * (1 - clamp(mc.w)))
    body.rotation.y -= shortAngle(body.rotation.y) * wN
    body.rotation.z *= 1 - wN
    body.position.x *= 1 - wN
    body.position.y *= 1 - wN
    body.position.z *= 1 - wN
  }

  const legRig = (side: Side, ref: RefObject<G | null>, kneeRef: RefObject<G | null>, footRef: RefObject<G | null>) => {
    const hip = ref.current
    if (!hip) return
    const g = targets[side]
    let { hx, hz, knee } = g
    const placed = feet?.[side]
    if (dims && (g.plant > 0 || placed)) {
      // Pied ancré : cheville tenue là où la pose la met au sol avec le bassin au repos (seul son pivot
      // vertical compte : profil de la garde) ; la jambe suit ensuite le bassin réel (déhanché, accroupi).
      // Pas chassé : cheville placée directement (`feet`).
      const hipLocal = side === 'L' ? dims.hipL : dims.hipR
      if (placed) _t.copy(placed)
      else {
        footFK(hipLocal, dims.thigh, dims.shin, hx, hz, knee, _t)
        // Talon levé (pointe au sol) : la cheville monte de la longueur de l'avant-pied
        _t.y = dims.ankleY + FOREFOOT * Math.sin(Math.max(0, g.ank))
        _t.multiplyScalar(dims.scale).applyAxisAngle(Y_AXIS, plantYaw ?? body.rotation.y)
      }
      // Hanche réelle dans le repère du parent du corps
      _h.copy(hipLocal).multiplyScalar(dims.scale).applyQuaternion(body.quaternion).add(body.position)
      _v.subVectors(_t, _h).applyQuaternion(_q.copy(body.quaternion).invert()).divideScalar(dims.scale)
      const ik = legIK(_v, dims.thigh, dims.shin)
      hx += (ik.hx - hx) * g.plant
      hz += (ik.hz - hz) * g.plant
      knee += (ik.knee - knee) * g.plant
    }
    const lam = legs ? Math.max(lambda, 22) : 18
    // Plus court chemin : une jambe levée très haut (retourné, ushiro) passe au-delà de ±π, la cible saute
    // alors de 2π ; sans ce raccord la jambe ferait un tour complet en quelques images
    follow(hip.rotation, 'x', hip.rotation.x + shortAngle(hx - hip.rotation.x), lam, dt)
    follow(hip.rotation, 'z', hz, lam, dt)
    // Cuisse tournée sur son axe (pied levé ramené dans l'axe), seulement quand la pose le demande
    follow(hip.rotation, 'y', g.hy, lam, dt)
    if (kneeRef.current) follow(kneeRef.current.rotation, 'x', knee, lam, dt)
    // Cheville : pied à plat quand il est ancré, plus la pointe (talon levé) de la pose
    const foot = footRef.current
    if (foot) follow(foot.rotation, 'x', -(hx + knee) * g.plant + g.ank, lam, dt)
  }
  legRig('L', rig.legL, rig.kneeL, rig.footL)
  legRig('R', rig.legR, rig.kneeR, rig.footR)

  applyArm(rig.armL, 'L', pl, dt, lambda)
  applyArm(rig.armR, 'R', pr, dt, lambda)
  follow(torso.rotation, 'x', lean, 14, dt)
  follow(torso.rotation, 'y', twist, lambda > 20 ? 30 : 14, dt)
  follow(torso.rotation, 'z', roll, 12, dt)
  const chest = rig.chest.current
  if (chest) {
    follow(chest.rotation, 'x', chestX, lambda, dt)
    follow(chest.rotation, 'y', chestY, lambda, dt)
    follow(chest.rotation, 'z', chestZ, lambda, dt)
  }
  follow(head.rotation, 'x', headX ?? (f.state === 'hit' ? -0.35 : st.headX), 14, dt)
  follow(head.rotation, 'y', headY, 14, dt)
}

// ───────────────────────── Géométrie ─────────────────────────

function Arm({ side, refs, x, y, mats, look }: { side: Side; refs: ArmRefs; x: number; y: number; mats: BoxerMats; look: CharacterLook }) {
  const inward = side === 'L' ? -1 : 1
  const jacket = look.top.kind === 'jacket'
  const upper = jacket ? mats.top : mats.skin
  const glove = side === 'L' ? mats.gloveL : mats.gloveR
  const bulk = look.shoulders
  return (
    <group ref={refs.sh} position={[x, y, 0]}>
      <mesh material={upper} castShadow scale={bulk}>
        <sphereGeometry args={[0.11, 16, 12]} />
      </mesh>
      <mesh position={[0, -0.14, 0]} material={upper} castShadow scale={[bulk, 1, bulk]}>
        <capsuleGeometry args={[0.08, 0.16, 4, 12]} />
      </mesh>
      {jacket && (
        <mesh position={[0, -0.25, 0]} rotation-x={Math.PI / 2} material={mats.trim}>
          <torusGeometry args={[0.083, 0.018, 8, 18]} />
        </mesh>
      )}
      <group ref={refs.el} position={[0, -0.29, 0]}>
        <mesh position={[0, -0.12, 0]} material={mats.skin} castShadow scale={[bulk, 1, bulk]}>
          <capsuleGeometry args={[0.07, 0.14, 4, 12]} />
        </mesh>
        {look.gloves.tape && (
          <mesh position={[0, -0.16, 0]} material={mats.cuff} scale={[bulk, 1, bulk]}>
            <cylinderGeometry args={[0.078, 0.08, 0.1, 14]} />
          </mesh>
        )}
        <group ref={refs.hand} position={[0, -0.17, 0]}>
        <group position={[0, -0.14, 0]} scale={0.95 + (bulk - 1) * 0.6}>
          <mesh material={glove} scale={[1, 1.05, 1.15]} castShadow>
            <sphereGeometry args={[0.158, 28, 20]} />
          </mesh>
          <mesh position={[inward * 0.1, 0.04, 0.07]} material={glove}>
            <sphereGeometry args={[0.064, 14, 10]} />
          </mesh>
          <mesh position={[0, 0.135, 0]} material={look.gloves.tape ? mats.cuff : glove}>
            <cylinderGeometry args={[0.097, 0.114, 0.1, 20]} />
          </mesh>
          <mesh position={[0, 0.16, 0]} material={mats.cuff}>
            <cylinderGeometry args={[0.1, 0.1, 0.025, 20]} />
          </mesh>
        </group>
        </group>
      </group>
    </group>
  )
}

/** Point sur une sphère (coordonnées polaires, phi = 0 devant). */
function onSphere(r: number, theta: number, phi: number): [number, number, number] {
  return [r * Math.sin(theta) * Math.sin(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.cos(phi)]
}

function Hair({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const parts = useMemo(() => {
    const list: { pos: [number, number, number]; rot: [number, number, number]; kind: string; s: number }[] = []
    if (look.hair === 'curly') {
      for (let i = 0; i < 22; i++) {
        const theta = 0.25 + (i % 3) * 0.32 + Math.random() * 0.1
        const phi = (i / 22) * Math.PI * 2 * 3
        list.push({ pos: onSphere(0.195, theta, phi), rot: [0, 0, 0], kind: 'curl', s: 0.045 + Math.random() * 0.015 })
      }
    } else if (look.hair === 'spiky') {
      for (let i = 0; i < 13; i++) {
        const theta = 0.35 + (i % 3) * 0.33
        const phi = Math.PI + (i / 13 - 0.5) * Math.PI * 1.8
        const [x, y, z] = onSphere(0.17, theta, phi)
        const n = new THREE.Vector3(x, y, z).normalize().add(new THREE.Vector3(0, 0.6, -0.5)).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
        const e = new THREE.Euler().setFromQuaternion(q)
        list.push({ pos: [x, y, z], rot: [e.x, e.y, e.z], kind: 'spike', s: 0.85 + Math.random() * 0.4 })
      }
      // mèche avant
      list.push({ pos: [0.03, 0.17, 0.12], rot: [1.1, 0, -0.3], kind: 'spike', s: 0.9 })
    } else if (look.hair === 'locs') {
      // locks qui retombent derrière
      for (let i = 0; i < 12; i++) {
        const phi = Math.PI + (i / 11 - 0.5) * Math.PI * 1.3
        const [x, , z] = onSphere(0.19, Math.PI / 2, phi)
        list.push({ pos: [x, -0.08, z], rot: [Math.cos(phi) * -0.25, 0, Math.sin(phi) * 0.25], kind: 'loc', s: 0.9 + Math.random() * 0.3 })
      }
      // chignon de locks au-dessus de la visière
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2
        list.push({ pos: [Math.cos(a) * 0.05, 0.22, -0.08 + Math.sin(a) * 0.05], rot: [Math.sin(a) * 1.1 - 0.6, 0, -Math.cos(a) * 1.1], kind: 'bun', s: 0.8 })
      }
    }
    return list
  }, [look.hair])

  // Crâne lisse (patin d'entraînement)
  if (look.hair === 'bald') return null
  return (
    <group>
      <mesh material={mats.hair}>
        <sphereGeometry args={[0.198, 28, 16, 0, Math.PI * 2, 0, look.hair === 'locs' ? 1.25 : 1.15]} />
      </mesh>
      {parts.map((p, i) => {
        if (p.kind === 'curl')
          return (
            <mesh key={i} position={p.pos} material={mats.hair}>
              <sphereGeometry args={[p.s, 10, 8]} />
            </mesh>
          )
        if (p.kind === 'spike')
          return (
            <mesh key={i} position={p.pos} rotation={p.rot} material={mats.hair} scale={p.s}>
              <coneGeometry args={[0.055, 0.2, 8]} />
            </mesh>
          )
        if (p.kind === 'loc')
          return (
            <group key={i} position={p.pos} rotation={p.rot}>
              <mesh position={[0, -0.15 * p.s, 0]} material={mats.locs}>
                <capsuleGeometry args={[0.03, 0.26 * p.s, 3, 8]} />
              </mesh>
              <mesh position={[0, -0.3 * p.s - 0.03, 0]} material={mats.bead}>
                <sphereGeometry args={[0.03, 8, 6]} />
              </mesh>
            </group>
          )
        return (
          <group key={i} position={p.pos} rotation={p.rot}>
            <mesh position={[0, 0.06, 0]} material={mats.locs}>
              <capsuleGeometry args={[0.032, 0.09, 3, 8]} />
            </mesh>
            <mesh position={[0, 0.13, 0]} material={mats.bead}>
              <sphereGeometry args={[0.028, 8, 6]} />
            </mesh>
          </group>
        )
      })}
      {look.hair === 'braid' &&
        [
          [0.13, -0.06, -0.08, 0.065],
          [0.19, -0.16, -0.02, 0.062],
          [0.23, -0.26, 0.05, 0.058],
          [0.25, -0.36, 0.1, 0.054],
          [0.26, -0.46, 0.13, 0.05],
          [0.26, -0.56, 0.15, 0.045],
          [0.255, -0.65, 0.16, 0.04],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} material={mats.hair} scale={[1, 1.25, 1]}>
            <sphereGeometry args={[r, 12, 10]} />
          </mesh>
        ))}
    </group>
  )
}

function Headwear({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  switch (look.headwear.kind) {
    case 'band':
      return (
        <group>
          <mesh position={[0, 0.08, 0]} rotation-x={Math.PI / 2} material={mats.headwear}>
            <torusGeometry args={[0.2, 0.038, 10, 32]} />
          </mesh>
          <mesh position={[0.06, 0.06, -0.25]} rotation={[0.9, 0.4, 0.5]} material={mats.headwear}>
            <boxGeometry args={[0.07, 0.22, 0.02]} />
          </mesh>
          <mesh position={[-0.03, 0.03, -0.26]} rotation={[1.0, -0.4, -0.3]} material={mats.headwear}>
            <boxGeometry args={[0.065, 0.18, 0.02]} />
          </mesh>
        </group>
      )
    case 'visor':
      return (
        <group position={[0, 0.07, 0]}>
          <mesh rotation-x={Math.PI / 2} material={mats.headwear}>
            <torusGeometry args={[0.205, 0.03, 8, 32]} />
          </mesh>
          <mesh position={[0, -0.005, 0.15]} rotation-x={-Math.PI / 2 + 0.25} material={mats.headwear}>
            <circleGeometry args={[0.2, 24, Math.PI, Math.PI]} />
          </mesh>
        </group>
      )
    case 'hood':
      return (
        <group>
          <mesh material={mats.headwear}>
            <sphereGeometry args={[0.245, 28, 18, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, 2.1]} />
          </mesh>
          <mesh position={[0, -0.27, 0]} material={mats.headwear}>
            <cylinderGeometry args={[0.2, 0.36, 0.26, 28, 1, true, 0.75, Math.PI * 2 - 1.5]} />
          </mesh>
        </group>
      )
    default:
      return null
  }
}

// Profil du buste (rayon en fonction de la hauteur) : taille fine, dorsaux larges, épaules.
const PROFILE: [number, number][] = [
  [0, 0.25],
  [0.1, 0.255],
  [0.2, 0.275],
  [0.3, 0.31],
  [0.4, 0.345],
  [0.48, 0.355],
  [0.54, 0.33],
  [0.6, 0.22],
  [0.64, 0.1],
]
/** Aplatissement avant/arrière du buste. */
const TORSO_DEPTH = 0.7

function torsoRadius(look: CharacterLook, y: number) {
  let r = PROFILE[PROFILE.length - 1][1]
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [y0, r0] = PROFILE[i]
    const [y1, r1] = PROFILE[i + 1]
    if (y >= y0 && y <= y1) {
      r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
      break
    }
  }
  const k = Math.min(1, Math.max(0, (y - 0.25) / 0.3))
  return r * (look.chest + (look.shoulders - look.chest) * k)
}

function lathePoints(look: CharacterLook, y0: number, y1: number, off: number, steps = 14) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / steps
    return new THREE.Vector2(torsoRadius(look, y) + off, y)
  })
}

function Shell({ look, y0, y1, off, mat, phiStart = 0, phiLength = Math.PI * 2 }: { look: CharacterLook; y0: number; y1: number; off: number; mat: THREE.Material; phiStart?: number; phiLength?: number }) {
  const pts = useMemo(() => lathePoints(look, y0, y1, off), [look, y0, y1, off])
  return (
    <mesh scale={[1, 1, TORSO_DEPTH]} material={mat} castShadow>
      <latheGeometry args={[pts, 36, phiStart, phiLength]} />
    </mesh>
  )
}

/** Buste nu : volume en V + pectoraux et abdos. */
function Torso({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const front = (y: number) => torsoRadius(look, y) * TORSO_DEPTH
  // Muscles visibles seulement avec une brassière (sinon ils traversent le vêtement)
  const bare = look.top.kind === 'bra'
  return (
    <group>
      <Shell look={look} y0={0} y1={0.64} off={0} mat={mats.skin} />
      {bare && [-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.12 * look.shoulders, 0.42, front(0.42) - 0.035]} scale={[0.13 * look.shoulders, 0.085, 0.06]} material={mats.skin}>
          <sphereGeometry args={[1, 16, 12]} />
        </mesh>
      ))}
      {bare && [0.1, 0.18, 0.26].flatMap((y) =>
        [-1, 1].map((s) => (
          <mesh key={`${y}${s}`} position={[s * 0.05, y, front(y) - 0.012]} scale={[0.045, 0.034, 0.025]} material={mats.skin}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Top({ look, mats }: { look: CharacterLook; mats: BoxerMats }) {
  const straps = (mat: THREE.Material) =>
    [-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.17 * look.shoulders, 0.58, 0]} rotation-z={s * -0.35} material={mat}>
        <boxGeometry args={[0.065, 0.12, torsoRadius(look, 0.55) * TORSO_DEPTH * 2 + 0.03]} />
      </mesh>
    ))

  if (look.top.kind === 'tank')
    return (
      <group>
        <Shell look={look} y0={0.02} y1={0.53} off={0.018} mat={mats.top} />
        <Shell look={look} y0={0.49} y1={0.535} off={0.024} mat={mats.trim} />
        <Shell look={look} y0={0.02} y1={0.05} off={0.024} mat={mats.trim} />
        {straps(mats.top)}
        {/* inscription façon maillot */}
        <mesh position={[0, 0.33, torsoRadius(look, 0.33) * TORSO_DEPTH + 0.02]} material={mats.trim}>
          <boxGeometry args={[0.16, 0.025, 0.01]} />
        </mesh>
      </group>
    )
  if (look.top.kind === 'bra')
    return (
      <group>
        <Shell look={look} y0={0.3} y1={0.47} off={0.02} mat={mats.top} />
        <Shell look={look} y0={0.3} y1={0.33} off={0.026} mat={mats.trim} />
        {straps(mats.top)}
      </group>
    )
  // Veste ouverte façon blouson éclair
  const open = 0.42
  const edgeR = torsoRadius(look, 0.32) + 0.045
  const panelR = torsoRadius(look, 0.36) + 0.045
  return (
    <group>
      <Shell look={look} y0={0.02} y1={0.6} off={0.012} mat={mats.inner} />
      <Shell look={look} y0={0} y1={0.6} off={0.04} mat={mats.top} phiStart={open} phiLength={Math.PI * 2 - open * 2} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * edgeR * Math.sin(open), 0.3, edgeR * Math.cos(open) * TORSO_DEPTH]} rotation-y={s * open} material={mats.trim}>
          <boxGeometry args={[0.035, 0.6, 0.03]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={`b${s}`} position={[s * panelR * Math.sin(1.05), 0.36, panelR * Math.cos(1.05) * TORSO_DEPTH]} rotation-y={s * 1.05}>
          <mesh position={[0, 0.05, 0]} rotation-z={0.5} material={mats.trim}>
            <boxGeometry args={[0.035, 0.15, 0.02]} />
          </mesh>
          <mesh position={[0.012, -0.055, 0]} rotation-z={-0.4} material={mats.trim}>
            <boxGeometry args={[0.035, 0.15, 0.02]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.6, -0.02]} rotation-x={Math.PI / 2 - 0.2} scale={[1, TORSO_DEPTH + 0.15, 1]} material={mats.top}>
        <torusGeometry args={[0.15, 0.045, 10, 24, Math.PI * 1.5]} />
      </mesh>
    </group>
  )
}

/**
 * Modèle du boxeur : glTF riggé si le perso en a un, modèle procédural sinon. Rien pendant le chargement : l'ancien
 * bonhomme en blocs, habillé un instant avec la texture du vrai modèle, passait pour un bug d'affichage.
 */
export function BoxerModel({ look, rig, mats }: { look: CharacterLook; rig: BoxerRig; mats: BoxerMats }) {
  if (!look.model) return <ProceduralModel look={look} rig={rig} mats={mats} />
  return (
    <Suspense fallback={null}>
      <GltfBoxer look={look} rig={rig} mats={mats} />
    </Suspense>
  )
}

/** Mesures du modèle procédural (hanches à ±0,14 / 0,64, cuisse 0,3, cheville 0,22 sous le genou). */
const PROC = { hip: 0.14, hipY: 0.64, thigh: 0.3, shin: 0.22, chest: 0.26 }

function ProceduralModel({ look, rig, mats }: { look: CharacterLook; rig: BoxerRig; mats: BoxerMats }) {
  const armX = 0.37 * look.shoulders
  const pants = look.bottoms.kind === 'pants'
  // Le modèle de chargement d'un perso glTF ne doit pas écraser les mesures du vrai modèle
  if (!rig.dims.current || !look.model)
    rig.dims.current = {
      hipL: new THREE.Vector3(PROC.hip, PROC.hipY, 0),
      hipR: new THREE.Vector3(-PROC.hip, PROC.hipY, 0),
      thigh: PROC.thigh,
      shin: PROC.shin,
      ankleY: PROC.hipY - PROC.thigh - PROC.shin,
      scale: look.scale,
      upper: 0.29,
      fore: 0.31,
      shoulderX: armX,
    }
  return (
    <group ref={rig.body} scale={look.scale}>
      {/* Jambes */}
      {(
        [
          [rig.legL, rig.kneeL, rig.footL, 0.14],
          [rig.legR, rig.kneeR, rig.footR, -0.14],
        ] as const
      ).map(([ref, knee, foot, x]) => (
        <group key={x} ref={ref} position={[x, 0.64, 0]}>
          {/* Cuisse */}
          <mesh position={[0, -0.15, 0]} material={pants ? mats.bottoms : mats.skin} castShadow>
            <capsuleGeometry args={[pants ? 0.11 : 0.098, 0.14, 4, 10]} />
          </mesh>
          {/* Genou : tibia + botte */}
          <group ref={knee} position={[0, -0.3, 0]}>
            <mesh position={[0, -0.04, 0]} material={pants ? mats.bottoms : mats.skin} castShadow>
              <capsuleGeometry args={[pants ? 0.105 : 0.09, 0.1, 4, 10]} />
            </mesh>
            <mesh position={[0, -0.17, 0]} material={mats.boot}>
              <cylinderGeometry args={[0.095, 0.1, 0.12, 14]} />
            </mesh>
            {/* Cheville : la botte */}
            <group ref={foot} position={[0, -PROC.shin, 0]}>
              <RoundedBox args={[0.18, 0.16, 0.3]} radius={0.05} position={[0, PROC.shin - 0.27, 0.04]} material={mats.boot} castShadow />
            </group>
          </group>
        </group>
      ))}

      {/* Short / pantalon */}
      <mesh position={[0, 0.74, 0]} material={mats.bottoms} castShadow>
        <cylinderGeometry args={[0.27 * look.chest, 0.31 * look.chest, 0.3, 28]} />
      </mesh>
      {!pants && (
        <mesh position={[0, 0.6, 0]} material={mats.bottomsTrim}>
          <cylinderGeometry args={[0.315 * look.chest, 0.318 * look.chest, 0.035, 28, 1, true]} />
        </mesh>
      )}
      <mesh position={[0, 0.885, 0]} rotation-x={Math.PI / 2} material={mats.belt} scale={[1, 1, look.belt ? 1.8 : 1]}>
        <torusGeometry args={[0.265 * look.chest, 0.036, 10, 30]} />
      </mesh>

      {/* Buste */}
      <group ref={rig.torso} position={[0, 0.86, 0]}>
        <Torso look={look} mats={mats} />
        <mesh position={[0, 0.6, 0]} material={mats.skin}>
          <cylinderGeometry args={[0.085 * look.shoulders, 0.095 * look.shoulders, 0.14, 12]} />
        </mesh>
        <Top look={look} mats={mats} />

        {/* Poitrine : porte la tête et les bras */}
        <group ref={rig.chest} position={[0, PROC.chest, 0]}>
        {/* Tête */}
        <group ref={rig.head} position={[0, 0.77 - PROC.chest, 0.02]}>
          <mesh material={mats.skin} castShadow>
            <sphereGeometry args={[0.19, 32, 22]} />
          </mesh>
          <mesh position={[0, -0.08, 0.04]} scale={[0.155, 0.115, 0.145]} material={mats.skin}>
            <sphereGeometry args={[1, 18, 12]} />
          </mesh>
          <mesh position={[0, -0.01, 0.192]} material={mats.skin}>
            <sphereGeometry args={[0.036, 10, 8]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.068, 0.03, 0.162]} material={mats.eye}>
                <sphereGeometry args={[0.03, 12, 10]} />
              </mesh>
              <mesh position={[s * 0.066, 0.03, 0.188]} material={mats.dark}>
                <sphereGeometry args={[0.016, 10, 8]} />
              </mesh>
              <mesh position={[s * 0.072, 0.088, 0.168]} rotation-z={s * 0.28} material={mats.hair}>
                <boxGeometry args={[0.085, 0.022, 0.025]} />
              </mesh>
              <mesh position={[s * 0.19, 0, 0]} material={mats.skin}>
                <sphereGeometry args={[0.042, 10, 8]} />
              </mesh>
            </group>
          ))}
          {/* sourire en coin */}
          <mesh position={[0.01, -0.085, 0.17]} rotation-z={-0.12} material={mats.dark}>
            <boxGeometry args={[0.07, 0.012, 0.01]} />
          </mesh>
          {look.beard && (
            <>
              <mesh position={[0, -0.075, 0.035]} scale={[0.165, 0.13, 0.155]} material={mats.hair}>
                <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 1.45, 1.2]} />
              </mesh>
              <mesh position={[0, -0.055, 0.178]} material={mats.hair}>
                <boxGeometry args={[0.09, 0.022, 0.03]} />
              </mesh>
            </>
          )}
          <Hair look={look} mats={mats} />
          <Headwear look={look} mats={mats} />
        </group>

        <Arm side="L" refs={rig.armL} x={armX} y={0.5 - PROC.chest} mats={mats} look={look} />
        <Arm side="R" refs={rig.armR} x={-armX} y={0.5 - PROC.chest} mats={mats} look={look} />
        </group>
      </group>
    </group>
  )
}
