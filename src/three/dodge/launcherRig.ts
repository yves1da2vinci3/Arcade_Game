/**
 * Modèle glTF riggé d'un lanceur (construit par scripts/build-launchers.mjs) et pose de ses os.
 *
 * Le squelette reprend les articulations des boxeurs : body, torso, chest, head, sh / el / hand L-R,
 * leg / knee / foot L-R. Les os n'ont pas de rotation de repos ; le modèle est en pose en A.
 *
 * Repère du modèle : face vers +z, gauche du personnage = +x, pieds à y = 0, 1,9 de haut.
 * Conventions d'angle (radians, ordre XYZ) utilisées par `setArm` / `setRot` :
 * - bras : la pose nulle est le bras pendant à la verticale (la pose en A est compensée) ;
 *   x < 0 : bras vers l'avant, x > 0 : vers l'arrière (puis au-dessus de la tête) ;
 *   z > 0 écarte le bras gauche, z < 0 écarte le bras droit ;
 * - coude : x < 0 plie l'avant-bras vers l'avant ;
 * - hanche : x < 0 jambe vers l'avant ; genou : x > 0 plie le tibia vers l'arrière ;
 * - buste / poitrine : x > 0 penche vers l'avant ; y > 0 tourne l'épaule droite vers l'avant.
 */
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ballInPalm, type HandRig } from '../chase/doigts'
import { holderOf, type Holder } from '../chase/tenue'
import { LAUNCHERS } from '../../game/dodge/launchers'
import type { LauncherId } from '../../game/dodge/types'

// Préchargement dès que la scène 3D est chargée
for (const l of Object.values(LAUNCHERS)) if (l.model) useGLTF.preload(l.model)

const DOWN = new THREE.Vector3(0, -1, 0)
const e = new THREE.Euler()
const q = new THREE.Quaternion()

export interface LauncherArm {
  sh: THREE.Bone
  el: THREE.Bone
  hand: THREE.Bone
  /** Paume et doigts. */
  rig: HandRig | null
  /** Rabat le bras du modèle à la verticale. */
  restSh: THREE.Quaternion
  restShInv: THREE.Quaternion
  /** Aligne l'avant-bras du modèle sur la verticale. */
  restEl: THREE.Quaternion
}

export interface LauncherRig extends Holder {
  root: THREE.Object3D
  body: THREE.Bone
  torso: THREE.Bone
  chest: THREE.Bone
  head: THREE.Bone
  legL: THREE.Bone
  legR: THREE.Bone
  kneeL: THREE.Bone
  kneeR: THREE.Bone
  footL: THREE.Bone
  footR: THREE.Bone
  armL: LauncherArm
  armR: LauncherArm
  /** Matériau propre à cette instance (partagé par ses 4 primitives) : grisé, flash au touché. */
  mat: THREE.MeshStandardMaterial
}

function arm(bones: Record<string, THREE.Bone>, side: 'L' | 'R', rig: HandRig | null): LauncherArm {
  const sh = bones['sh' + side]
  const el = bones['el' + side]
  const hand = bones['hand' + side]
  // Sans rotation de repos, les translations locales donnent les directions du bras et de l'avant-bras
  const restSh = new THREE.Quaternion().setFromUnitVectors(el.position.clone().normalize(), DOWN)
  const restEl = new THREE.Quaternion().setFromUnitVectors(hand.position.clone().normalize(), DOWN)
  return { sh, el, hand, rig, restSh, restShInv: restSh.clone().invert(), restEl }
}

/** Instance du modèle d'un lanceur (suspend tant que le fichier charge). */
export function useLauncherRig(id: LauncherId): LauncherRig {
  const gltf = useGLTF(LAUNCHERS[id].model!)
  return useMemo(() => {
    const root = cloneSkinned(gltf.scene)
    const bones: Record<string, THREE.Bone> = {}
    let mat: THREE.MeshStandardMaterial | null = null
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone
      const mesh = o as THREE.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      mesh.castShadow = true
      mesh.frustumCulled = false // les os déplacent les sommets hors de la boîte de repos
      // Les 4 primitives ont les mêmes textures : un seul matériau par instance
      mat ??= (mesh.material as THREE.MeshStandardMaterial).clone()
      mesh.material = mat
    })
    const b = bones
    const holder = holderOf(root, bones)
    return {
      ...holder,
      root,
      body: b.body,
      torso: b.torso,
      chest: b.chest,
      head: b.head,
      legL: b.legL,
      legR: b.legR,
      kneeL: b.kneeL,
      kneeR: b.kneeR,
      footL: b.footL,
      footR: b.footR,
      armL: arm(b, 'L', holder.hands.L ?? null),
      armR: arm(b, 'R', holder.hands.R ?? null),
      mat: mat!,
    }
  }, [gltf])
}

/** Rotation d'un os (repère du modèle). */
export function setRot(bone: THREE.Bone, x: number, y = 0, z = 0) {
  bone.quaternion.setFromEuler(e.set(x, y, z))
}

/** Bras : épaule (x, y, z) depuis le bras pendant à la verticale, puis flexion du coude (x < 0 : vers l'avant). */
export function setArm(a: LauncherArm, x: number, y: number, z: number, elbow: number) {
  // épaule = rotation voulue × correction de repos
  a.sh.quaternion.setFromEuler(e.set(x, y, z)).multiply(a.restSh)
  // coude = (correction d'épaule)⁻¹ × flexion × correction de l'avant-bras
  q.setFromEuler(e.set(elbow, 0, 0)).multiply(a.restEl)
  a.el.quaternion.multiplyQuaternions(a.restShInv, q)
  // poignet dans l'axe de l'avant-bras
  a.hand.quaternion.identity()
}

const elbowW = new THREE.Vector3()
const dir = new THREE.Vector3()
/**
 * Centre (monde) d'une balle de rayon r tenue dans la main : contre la paume et la base des doigts ; sans doigts, au-delà du
 * poignet, dans l'axe de l'avant-bras.
 */
export function palmWorld(a: LauncherArm, r: number, out: THREE.Vector3) {
  if (a.rig) return ballInPalm(a.rig, r, out)
  a.hand.getWorldPosition(out)
  a.el.getWorldPosition(elbowW)
  dir.subVectors(out, elbowW).normalize()
  return out.addScaledVector(dir, 0.07 + r * 0.8)
}
