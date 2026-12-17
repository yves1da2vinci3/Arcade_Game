/**
 * Boxeur à partir d'un modèle glTF riggé (construit par scripts/models).
 *
 * Le squelette du fichier reprend les articulations du rig procédural (corps, buste, poitrine, tête,
 * épaules, coudes, poignets, hanches, genoux, chevilles). On garde donc `animateRig` tel quel : il anime
 * des groupes vides (invisibles) et leurs rotations sont recopiées chaque image sur les os du modèle.
 * Seule correction : au repos, les bras du modèle pendent légèrement écartés (pose en A),
 * alors que le rig procédural suppose des bras verticaux.
 * Les translations des os donnent aussi les mesures des jambes pour l'IK des pieds ancrés.
 *
 * Un modèle peut aussi porter ses propres animations, déjà reciblées sur ce squelette (scripts/models/rigged.mjs,
 * ex. le flare de Mantis, les coups capturés de Jin-Soo). Quand `rig.clip` en désigne une, elle est échantillonnée
 * et appliquée par-dessus la pose du rig, avec le poids du fondu.
 */
import { useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { CHARACTERS, PATIN_LOOK, type CharacterLook } from '../../game/characters'
import type { BoxerMats, BoxerRig, RigDims } from './BoxerModel'

// Préchargement dès que la scène 3D est chargée
for (const look of [...Object.values(CHARACTERS).map((c) => c.look), PATIN_LOOK]) if (look.model) useGLTF.preload(look.model)

const DOWN = new THREE.Vector3(0, -1, 0)
const q = new THREE.Quaternion()
const v = new THREE.Vector3()
const e = new THREE.Euler()
const hv = new THREE.Vector3()
const hs = new THREE.Vector3()
const bv = new THREE.Vector3()
const rv = new THREE.Vector3()

/** Piste d'une animation du modèle : os visé, rotation ou position, interpolant (échantillonnage à la demande). */
interface ClipTrack {
  bone: THREE.Bone
  kind: 'quaternion' | 'position'
  it: THREE.Interpolant
}

/** Animations du fichier, par nom, réduites aux pistes de rotation / position des os. */
function modelClips(animations: THREE.AnimationClip[], bones: Record<string, THREE.Bone>) {
  const clips = new Map<string, { duration: number; tracks: ClipTrack[] }>()
  for (const a of animations) {
    const tracks: ClipTrack[] = []
    for (const tr of a.tracks) {
      const [node, prop] = tr.name.split('.')
      const bone = bones[node]
      if (bone && (prop === 'quaternion' || prop === 'position')) tracks.push({ bone, kind: prop, it: tr.InterpolantFactoryMethodLinear() }) // pistes cuites en LINEAR (slerp pour les quaternions)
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

function applyClip(clips: ReturnType<typeof modelClips>, c: { name: string; t: number; w: number; p?: number; hold?: number }) {
  const clip = clips.get(c.name)
  if (!clip || clip.duration <= 0) return
  const end = clip.duration
  let time = c.p !== undefined ? Math.min(1, Math.max(0, c.p)) * end : c.t % end
  // Danse tenue : jouée une fois, puis sa fin va et vient lentement (la pose respire, sans reprendre au début)
  if (c.hold !== undefined) time = c.t < end ? c.t : end - ((1 - c.hold) * end * (1 - Math.cos(((c.t - end) * 2 * Math.PI) / HOLD_PERIOD))) / 2
  const w = Math.min(1, Math.max(0, c.w))
  if (w <= 0) return
  for (const tr of clip.tracks) {
    const val = tr.it.evaluate(time) as ArrayLike<number>
    if (tr.kind === 'quaternion') tr.bone.quaternion.slerp(q.fromArray(val as number[]), w)
    else tr.bone.position.lerp(v.fromArray(val as number[]), w)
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

export function GltfBoxer({ look, rig, mats }: { look: CharacterLook; rig: BoxerRig; mats: BoxerMats }) {
  const gltf = useGLTF(look.model!)

  const model = useMemo(() => {
    const root = cloneSkinned(gltf.scene)
    const bones: Record<string, THREE.Bone> = {}
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone
      const mesh = o as THREE.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      mesh.castShadow = true
      mesh.frustumCulled = false // les os déplacent les sommets hors de la boîte de repos
      // Matériaux du perso (effets de flash, de charge, de bonus) avec la texture du modèle
      const src = mesh.material as THREE.MeshStandardMaterial
      const target =
        src.name === 'gloveL' ? mats.gloveL : src.name === 'gloveR' ? mats.gloveR : src.name === 'boots' ? mats.boot : mats.skin
      target.map = src.map
      target.normalMap = src.normalMap
      target.roughnessMap = src.roughnessMap
      target.metalnessMap = src.metalnessMap
      target.color.set('#ffffff')
      target.roughness = src.roughness
      target.metalness = src.metalness
      // Couleurs de sommet (ombrage des cavités) si le modèle en a
      target.vertexColors = !!mesh.geometry.getAttribute('color')
      target.needsUpdate = true
      mesh.material = target
    })
    const clips = modelClips(gltf.animations, bones)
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
  }, [gltf, mats, look.scale])

  // Le rig procédural a ses rotations de garde dès la première image
  useLayoutEffect(() => {
    model.root.updateMatrixWorld(true)
    rig.dims.current = model.dims
  }, [model, rig])

  useFrame(() => {
    // Descente de la tête (pose de l'image précédente, assez pour la caméra qui la lisse) : repère du modèle,
    // ramenée à l'échelle du monde
    model.head.getWorldPosition(hv)
    model.root.worldToLocal(hv)
    rig.headDrop.current = Math.max(0, model.headRestY - hv.y) * model.root.getWorldScale(hs).y
    model.torso.getWorldPosition(bv)
    model.root.getWorldPosition(rv)
    rig.bodyShift.current.set(bv.x - rv.x, 0, bv.z - rv.z)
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
    // l'animation précédente, figée, d'abord (fondu d'un coup capturé à l'autre), puis l'animation en cours
    const c = rig.clip.current
    if (c) {
      if (c.prev) applyClip(model.clips, c.prev)
      applyClip(model.clips, c)
      // Tangage de l'ivresse (Jin-Soo) : ajouté au buste par-dessus l'animation, à proportion de son poids (le
      // rig procédural, dessous, le porte déjà) ; le penché en arrière qui esquive reste synchrone avec la sim
      const sw = rig.sway.current
      const w = Math.min(1, Math.max(0, c.w))
      if (w > 0 && (sw.lean !== 0 || sw.roll !== 0)) model.torso.quaternion.premultiply(q.setFromEuler(e.set(sw.lean * w, 0, sw.roll * w)))
    }
  })

  // Groupes vides animés par `animateRig` (même hiérarchie que le modèle procédural)
  return (
    <group ref={rig.body} scale={look.scale}>
      <primitive object={model.root} />
      <group ref={rig.legL}>
        <group ref={rig.kneeL}>
          <group ref={rig.footL} />
        </group>
      </group>
      <group ref={rig.legR}>
        <group ref={rig.kneeR}>
          <group ref={rig.footR} />
        </group>
      </group>
      <group ref={rig.torso}>
        <group ref={rig.chest}>
          <group ref={rig.head} />
          <group ref={rig.armL.sh}>
            <group ref={rig.armL.el}>
              <group ref={rig.armL.hand} />
            </group>
          </group>
          <group ref={rig.armR.sh}>
            <group ref={rig.armR.el}>
              <group ref={rig.armR.hand} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
