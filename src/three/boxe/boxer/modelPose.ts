/**
 * Pose d'un modèle glTF riggé, sans React ni navigateur : lecture de ses animations, correction de leur racine, et
 * application du rig procédural puis des clips sur les os. Sert au rendu (GltfBoxer.tsx) et au contrôle de fluidité
 * (scripts/check-motion.ts), qui juge ainsi exactement ce qui s'affiche.
 */
import * as THREE from 'three'
import type { CharacterLook } from '../../../game/boxe/characters'
import type { BoxerRig, ModelClip, RigDims } from './BoxerModel'

const DOWN = new THREE.Vector3(0, -1, 0)
const q = new THREE.Quaternion()
const v = new THREE.Vector3()
const e = new THREE.Euler()

/** Piste d'une animation du modèle : os visé, rotation ou position, interpolant (échantillonnage à la demande). */
interface ClipTrack {
  bone: THREE.Bone
  kind: 'quaternion' | 'position'
  it: Sampler
}
interface Sampler {
  evaluate(t: number): ArrayLike<number>
}

/**
 * Lecture lissée d'une piste (B-spline cubique). Les captures sont à 30 images par seconde : lues en ligne droite
 * d'une image clé à l'autre, la vitesse des membres casse à chaque clé, et l'œil voit un geste haché. Une piste aux
 * clés irrégulières est d'abord ramenée à un pas régulier (son écart médian).
 */
function smoothTrack(tr: THREE.KeyframeTrack): Sampler {
  const linear = tr.InterpolantFactoryMethodLinear() as unknown as Sampler
  const { times } = tr
  if (times.length < 4) return linear
  const size = tr.getValueSize()
  const start = times[0]
  const span = times[times.length - 1] - start
  let last = times.length - 1
  let step = span / last
  let val = Float32Array.from(tr.values)
  if (times.some((t, i) => Math.abs(t - start - i * step) > step * 0.1)) {
    const gaps = Array.from(times.subarray(1), (t, i) => t - times[i]).sort((a, b) => a - b)
    last = Math.max(3, Math.round(span / gaps[gaps.length >> 1]))
    step = span / last
    val = new Float32Array((last + 1) * size)
    for (let i = 0; i <= last; i++) val.set(linear.evaluate(start + i * step), i * size)
  }
  if (size === 4) {
    // Quaternions voisins du même côté, pour pouvoir les moyenner
    for (let i = 4; i < val.length; i += 4) {
      if (val[i] * val[i - 4] + val[i + 1] * val[i - 3] + val[i + 2] * val[i - 2] + val[i + 3] * val[i - 1] < 0) for (let k = 0; k < 4; k++) val[i + k] *= -1
    }
  }
  const out = new Float32Array(size)
  return {
    evaluate(t) {
      const x = THREE.MathUtils.clamp((t - start) / step, 0, last)
      const i = Math.min(last - 1, Math.floor(x))
      const u = x - i
      const w = [(1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u * u + 4) / 6, (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6, u ** 3 / 6]
      out.fill(0)
      for (let j = 0; j < 4; j++) {
        const at = THREE.MathUtils.clamp(i - 1 + j, 0, last) * size
        for (let k = 0; k < size; k++) out[k] += w[j] * val[at + k]
      }
      if (size === 4) {
        const n = Math.hypot(out[0], out[1], out[2], out[3]) || 1
        for (let k = 0; k < 4; k++) out[k] /= n
      }
      return out
    },
  }
}

/** Correction horizontale de la racine d'un clip, échantillonnée : x, z à chaque pas (cf. `anchorClips`). */
type RootShift = Float32Array
const SHIFT_STEPS = 48
/**
 * Écart maximal du bassin à la position du boxeur (m du modèle) : libre jusqu'à `free`, amorti ensuite, jamais
 * au-delà de `max`.
 */
const DRIFT = { free: 0.25, max: 0.4 }
const softDrift = (d: number) => (d <= DRIFT.free ? d : DRIFT.free + (DRIFT.max - DRIFT.free) * Math.tanh((d - DRIFT.free) / (DRIFT.max - DRIFT.free)))
/** Départ d'un coup décalé de plus que cela (m) : le clip est ramené sous le boxeur. */
const START_DRIFT = 0.35

/**
 * Garde le corps là où la simulation le place. Certaines captures se déplacent d'elles-mêmes (jusqu'à 3 m pour le
 * genou volant de Jin-Soo, 1,4 m pour la ginga de Zumbi) : le boxeur traversait son adversaire, puis revenait d'un
 * bond à la fin du clip. Coups, garde, repos et esquive : bassin ramené près de l'axe, geste intact. Relevé : part
 * de l'endroit où la chute l'a laissé, et finit sur sa position.
 */
function anchorClips(clips: ReturnType<typeof modelClips>, bones: Record<string, THREE.Bone>, look: CharacterLook) {
  const { body, legL, legR } = bones
  if (!body || !legL || !legR) return
  const mid = new THREE.Vector3().addVectors(legL.position, legR.position).multiplyScalar(0.5)
  const rest = { p: body.position.clone(), q: body.quaternion.clone() }
  const path = (name: string) => {
    const clip = clips.get(name)
    if (!clip) return null
    const pos = clip.tracks.find((t) => t.bone === body && t.kind === 'position')
    const rot = clip.tracks.find((t) => t.bone === body && t.kind === 'quaternion')
    return Array.from({ length: SHIFT_STEPS + 1 }, (_, i) => {
      const t = (i / SHIFT_STEPS) * clip.duration
      const o = new THREE.Vector3().copy(mid).applyQuaternion(rot ? q.fromArray(rot.it.evaluate(t) as unknown as number[]) : rest.q)
      return o.add(pos ? v.fromArray(pos.it.evaluate(t) as unknown as number[]) : rest.p)
    })
  }
  const set = (name: string, want: (o: THREE.Vector3, u: number, all: THREE.Vector3[]) => [number, number]) => {
    const all = path(name)
    const clip = clips.get(name)
    if (!all || !clip) return
    clip.shift = new Float32Array(all.length * 2)
    all.forEach((o, i) => {
      const [x, z] = want(o, i / SHIFT_STEPS, all)
      clip.shift![2 * i] = x - o.x
      clip.shift![2 * i + 1] = z - o.z
    })
  }
  const near = (x: number, z: number, k = 1): [number, number] => {
    const d = Math.hypot(x, z)
    const f = d > 1e-4 ? (softDrift(d) / d) * k : 1
    return [x * f, z * f]
  }
  const once = [...(look.moveClips ?? []), look.mocap?.guard.clip, look.mocap?.dash?.clip, ...Object.values(look.mocap?.dash?.dirs ?? {})]
  for (const name of new Set(once)) {
    if (!name) continue
    const held = name === look.mocap?.guard.clip
    set(name, (o, u, all) => {
      const far = Math.hypot(all[0].x, all[0].z) > START_DRIFT
      // Fin du geste : retour progressif sous le boxeur, la garde qui suit ne le fait plus sauter
      const back = THREE.MathUtils.smoothstep(u, 0.75, 1)
      return near(o.x - (far ? all[0].x : 0), o.z - (far ? all[0].z : 0), held ? 1 : 1 - back)
    })
  }
  if (look.mocap) {
    set(look.mocap.idle, (o, _u, all) => {
      const mx = all.reduce((a, p) => a + p.x, 0) / all.length
      const mz = all.reduce((a, p) => a + p.z, 0) / all.length
      const far = Math.hypot(mx, mz) > DRIFT.free
      return near(o.x - (far ? mx : 0), o.z - (far ? mz : 0))
    })
  }
  const fall = path('fall')?.at(-1)
  if (fall) set('getUp', (o, u, all) => {
    const end = all[all.length - 1]
    return [o.x + (fall.x - all[0].x) * (1 - u) - end.x * u, o.z + (fall.z - all[0].z) * (1 - u) - end.z * u]
  })
}

/** Animations du fichier, par nom, réduites aux pistes de rotation / position des os. */
function modelClips(animations: THREE.AnimationClip[], bones: Record<string, THREE.Bone>) {
  const clips = new Map<string, { duration: number; tracks: ClipTrack[]; shift?: RootShift }>()
  for (const a of animations) {
    const tracks: ClipTrack[] = []
    for (const tr of a.tracks) {
      const [node, prop] = tr.name.split('.')
      const bone = bones[node]
      if (bone && (prop === 'quaternion' || prop === 'position')) tracks.push({ bone, kind: prop, it: smoothTrack(tr) })
    }
    clips.set(a.name, { duration: a.duration, tracks })
  }
  return clips
}

/**
 * Applique l'animation `c` sur les os, avec son poids. `p` défini (coup capturé) : instant p × durée, joué
 * une fois ; sinon l'animation boucle sur `t`.
 */
/** Durée (s, temps du clip) d'un va-et-vient de la pose tenue en fin de danse. */
const HOLD_PERIOD = 5

/**
 * Mélange la rotation d'un os vers `to` en gardant le sens de rotation choisi au début du fondu. Sans cela, quand
 * les deux gestes tournent pendant le fondu et que leur écart passe le demi-tour (coup retourné), le plus court
 * chemin change de côté et le corps saute d'une image à l'autre.
 */
function blendArc(bone: THREE.Bone, to: THREE.Quaternion, w: number, arcs: Map<object, Float32Array>, key: object) {
  const from = bone.quaternion
  const m = arcs.get(key)
  if (m) {
    if (from.x * m[0] + from.y * m[1] + from.z * m[2] + from.w * m[3] < 0) from.set(-from.x, -from.y, -from.z, -from.w)
    if (to.x * m[4] + to.y * m[5] + to.z * m[6] + to.w * m[7] < 0) to.set(-to.x, -to.y, -to.z, -to.w)
  } else if (from.dot(to) < 0) to.set(-to.x, -to.y, -to.z, -to.w)
  const mem = m ?? new Float32Array(8)
  from.toArray(mem, 0)
  to.toArray(mem, 4)
  if (!m) arcs.set(key, mem)
  const a = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1))
  const s = Math.sin(a)
  if (s < 1e-3) return void from.slerp(to, w)
  const u = Math.sin((1 - w) * a) / s
  const k = Math.sin(w * a) / s
  from.set(from.x * u + to.x * k, from.y * u + to.y * k, from.z * u + to.z * k, from.w * u + to.w * k).normalize()
}

function applyClip(clips: ReturnType<typeof modelClips>, c: NonNullable<ModelClip['prev']>) {
  if (c.prev) applyClip(clips, c.prev)
  const clip = clips.get(c.name)
  if (!clip || clip.duration <= 0) return
  const end = clip.duration
  let time = c.p !== undefined ? Math.min(1, Math.max(0, c.p)) * end : c.t % end
  // Danse tenue : jouée une fois, puis sa fin va et vient lentement (la pose respire, sans reprendre au début)
  if (c.hold !== undefined) time = c.t < end ? c.t : end - ((1 - c.hold) * end * (1 - Math.cos(((c.t - end) * 2 * Math.PI) / HOLD_PERIOD))) / 2
  // Fondu adouci aux deux bouts : ni départ ni arrivée secs
  const w = THREE.MathUtils.smoothstep(c.w, 0, 1)
  if (w <= 0) return
  if (w >= 1) c.arcs = undefined
  else c.arcs ??= new Map()
  for (const tr of clip.tracks) {
    const val = tr.it.evaluate(time) as ArrayLike<number>
    if (tr.kind === 'quaternion') {
      q.fromArray(val as number[])
      if (c.arcs) blendArc(tr.bone, q, w, c.arcs, tr)
      else tr.bone.quaternion.copy(q)
    }
    else {
      v.fromArray(val as number[])
      if (clip.shift && tr.bone.name === 'body') {
        const u = (time / end) * SHIFT_STEPS
        const i = Math.min(SHIFT_STEPS - 1, Math.floor(u))
        const k = u - i
        v.x += clip.shift[2 * i] * (1 - k) + clip.shift[2 * i + 2] * k
        v.z += clip.shift[2 * i + 1] * (1 - k) + clip.shift[2 * i + 3] * k
      }
      tr.bone.position.lerp(v, w)
    }
  }
}

/**
 * Doigts et orteils (modèles du Studio 3D, rigged.mjs `digits`) : le rig procédural ne les connaît pas. Hors
 * animation, ils tiennent la première pose de la garde, sinon ils garderaient la dernière pose jouée.
 */
function digitRest(clips: ReturnType<typeof modelClips>, bones: Record<string, THREE.Bone>) {
  const guard = clips.get('guard') ?? clips.get('idle')
  return Object.values(bones)
    .filter((b) => /^(dig\w+|toe)[LR]$/.test(b.name))
    .map((bone) => {
      const tr = bone.name.startsWith('dig') ? guard?.tracks.find((t) => t.bone === bone && t.kind === 'quaternion') : undefined
      const rest = bone.quaternion.clone()
      if (tr) rest.fromArray(Array.from(tr.it.evaluate(0) as ArrayLike<number>))
      return { bone, rest }
    })
}

interface ArmBones {
  sh: THREE.Bone
  el: THREE.Bone
  hand: THREE.Bone
  /** Rabat le bras du modèle à la verticale (pose de repos du rig procédural). */
  restSh: THREE.Quaternion
  restShInv: THREE.Quaternion
  /** Aligne l'avant-bras du modèle sur le bras, vers le bas. */
  restEl: THREE.Quaternion
  restElInv: THREE.Quaternion
}

function armBones(bones: Record<string, THREE.Bone>, side: 'L' | 'R'): ArmBones {
  const sh = bones['sh' + side]
  const el = bones['el' + side]
  const hand = bones['hand' + side]
  // Les os du fichier n'ont pas de rotation de repos : les translations locales donnent les directions.
  const upper = el.position.clone().normalize()
  const fore = hand.position.clone().normalize()
  const restSh = new THREE.Quaternion().setFromUnitVectors(upper, DOWN)
  const restEl = new THREE.Quaternion().setFromUnitVectors(fore, DOWN)
  return {
    sh,
    el,
    hand,
    restSh,
    restShInv: restSh.clone().invert(),
    restEl,
    restElInv: restEl.clone().invert(),
  }
}

/** Rayon approximatif d'un gant : le centre du gant est au-delà du poignet. */
const GLOVE_R = 0.07

/**
 * Mesures du modèle (repère du corps, unités du modèle) : jambes pour l'IK des pieds ancrés, bras pour
 * l'IK des gardes. Null si le modèle n'a pas de genoux / chevilles.
 */
function rigDims(bones: Record<string, THREE.Bone>, scale: number): RigDims | null {
  const { legL, legR, kneeL, footL, shL, shR, elL, handL, torso, chest } = bones
  if (!kneeL || !footL) return null
  return {
    hipL: legL.position.clone(),
    hipR: legR.position.clone(),
    thigh: kneeL.position.length(),
    shin: footL.position.length(),
    ankleY: legL.position.y + kneeL.position.y + footL.position.y,
    scale,
    upper: elL.position.length(),
    fore: handL.position.length() + GLOVE_R,
    shoulderX: Math.abs(shL.position.x),
    torso: torso.position.clone(),
    chest: chest ? chest.position.clone() : null,
    shL: shL.position.clone(),
    shR: shR.position.clone(),
  }
}

/** Prépare le modèle : os utiles, repos, mesures et animations. `root` est la racine du fichier, encore sans parent. */
export function poseModel(root: THREE.Object3D, bones: Record<string, THREE.Bone>, animations: THREE.AnimationClip[], look: CharacterLook) {
  const clips = modelClips(animations, bones)
  anchorClips(clips, bones, look)
  // Hauteur de la tête au repos, dans le repère du modèle (racine encore seule, sans parent)
  root.updateMatrixWorld(true)
  const headRestY = bones.head.getWorldPosition(new THREE.Vector3()).y
  return {
    root,
    headRestY,
    digits: digitRest(clips, bones),
    // Racine du squelette : seules les animations du modèle la déplacent (rendue à son repos chaque image)
    body: bones.body as THREE.Bone | undefined,
    bodyRest: bones.body ? { p: bones.body.position.clone(), q: bones.body.quaternion.clone() } : null,
    clips,
    torso: bones.torso,
    head: bones.head,
    legL: bones.legL,
    legR: bones.legR,
    // Absents d'un modèle sans genoux : ignorés
    kneeL: bones.kneeL as THREE.Bone | undefined,
    kneeR: bones.kneeR as THREE.Bone | undefined,
    // Absents d'un ancien modèle : ignorés
    chest: bones.chest as THREE.Bone | undefined,
    footL: bones.footL as THREE.Bone | undefined,
    footR: bones.footR as THREE.Bone | undefined,
    armL: armBones(bones, 'L'),
    armR: armBones(bones, 'R'),
    dims: rigDims(bones, look.scale),
  }
}

export type PosedModel = ReturnType<typeof poseModel>

/** Recopie la pose du rig sur les os, puis joue par-dessus l'animation en cours (`rig.clip`). */
export function applyPose(model: PosedModel, rig: BoxerRig) {
  if (model.body && model.bodyRest) {
    model.body.position.copy(model.bodyRest.p)
    model.body.quaternion.copy(model.bodyRest.q)
  }
  for (const d of model.digits) d.bone.quaternion.copy(d.rest)
  const copy = (bone: THREE.Bone, g: THREE.Group | null) => g && bone.quaternion.copy(g.quaternion)
  copy(model.torso, rig.torso.current)
  copy(model.head, rig.head.current)
  copy(model.legL, rig.legL.current)
  copy(model.legR, rig.legR.current)
  if (model.kneeL) copy(model.kneeL, rig.kneeL.current)
  if (model.kneeR) copy(model.kneeR, rig.kneeR.current)
  if (model.chest) copy(model.chest, rig.chest.current)
  if (model.footL) copy(model.footL, rig.footL.current)
  if (model.footR) copy(model.footR, rig.footR.current)
  for (const [bones, refs] of [
    [model.armL, rig.armL],
    [model.armR, rig.armR],
  ] as const) {
    const sh = refs.sh.current
    const el = refs.el.current
    if (!sh || !el) continue
    // épaule = rotation du rig × correction de repos
    bones.sh.quaternion.multiplyQuaternions(sh.quaternion, bones.restSh)
    // coude = (correction d'épaule)⁻¹ × rotation du rig × correction de l'avant-bras
    q.multiplyQuaternions(el.quaternion, bones.restEl)
    bones.el.quaternion.multiplyQuaternions(bones.restShInv, q)
    // poignet = (correction de l'avant-bras)⁻¹ × rotation du rig × correction de l'avant-bras
    const hand = refs.hand.current
    if (hand) {
      q.multiplyQuaternions(hand.quaternion, bones.restEl)
      bones.hand.quaternion.multiplyQuaternions(bones.restElInv, q)
    }
  }
  // Animation du modèle par-dessus la pose du rig (danse de victoire glTF, coups capturés de Jin-Soo) :
  // l'animation précédente d'abord (fondu d'un coup capturé à l'autre), puis l'animation en cours
  const c = rig.clip.current
  if (c) {
    applyClip(model.clips, c)
    // Tangage de l'ivresse (Jin-Soo) : ajouté au buste par-dessus l'animation, à proportion de son poids (le
    // rig procédural, dessous, le porte déjà) ; le penché en arrière qui esquive reste synchrone avec la sim
    const sw = rig.sway.current
    const w = Math.min(1, Math.max(0, c.w))
    if (w > 0 && (sw.lean !== 0 || sw.roll !== 0)) model.torso.quaternion.premultiply(q.setFromEuler(e.set(sw.lean * w, 0, sw.roll * w)))
  }
}
