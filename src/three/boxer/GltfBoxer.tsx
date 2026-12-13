/**
 * Boxeur à partir d'un modèle glTF riggé (ex. Titan, construit par scripts/build-titan.mjs).
 *
 * Le squelette du fichier reprend les articulations du rig procédural (corps, buste, tête,
 * épaules, coudes, hanches, genoux). On garde donc `animateRig` tel quel : il anime des groupes vides
 * (invisibles) et leurs rotations sont recopiées chaque image sur les os du modèle.
 * Seule correction : au repos, les bras du modèle pendent légèrement écartés (pose en A),
 * alors que le rig procédural suppose des bras verticaux.
 */
import { useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { CHARACTERS, type CharacterLook } from '../../game/characters'
import type { BoxerMats, BoxerRig } from './BoxerModel'

// Préchargement dès que la scène 3D est chargée
for (const c of Object.values(CHARACTERS)) if (c.look.model) useGLTF.preload(c.look.model)

const DOWN = new THREE.Vector3(0, -1, 0)
const q = new THREE.Quaternion()

interface ArmBones {
  sh: THREE.Bone
  el: THREE.Bone
  /** Rabat le bras du modèle à la verticale (pose de repos du rig procédural). */
  restSh: THREE.Quaternion
  restShInv: THREE.Quaternion
  /** Aligne l'avant-bras du modèle sur le bras, vers le bas. */
  restEl: THREE.Quaternion
}

function armBones(bones: Record<string, THREE.Bone>, side: 'L' | 'R'): ArmBones {
  const sh = bones['sh' + side]
  const el = bones['el' + side]
  const hand = bones['hand' + side]
  // Les os du fichier n'ont pas de rotation de repos : les translations locales donnent les directions.
  const upper = el.position.clone().normalize()
  const fore = hand.position.clone().normalize()
  const restSh = new THREE.Quaternion().setFromUnitVectors(upper, DOWN)
  return {
    sh,
    el,
    restSh,
    restShInv: restSh.clone().invert(),
    restEl: new THREE.Quaternion().setFromUnitVectors(fore, DOWN),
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
    return {
      root,
      torso: bones.torso,
      head: bones.head,
      legL: bones.legL,
      legR: bones.legR,
      // Absents d'un modèle sans genoux : ignorés
      kneeL: bones.kneeL as THREE.Bone | undefined,
      kneeR: bones.kneeR as THREE.Bone | undefined,
      armL: armBones(bones, 'L'),
      armR: armBones(bones, 'R'),
    }
  }, [gltf, mats])

  // Le rig procédural a ses rotations de garde dès la première image
  useLayoutEffect(() => {
    model.root.updateMatrixWorld(true)
  }, [model])

  useFrame(() => {
    const copy = (bone: THREE.Bone, g: THREE.Group | null) => g && bone.quaternion.copy(g.quaternion)
    copy(model.torso, rig.torso.current)
    copy(model.head, rig.head.current)
    copy(model.legL, rig.legL.current)
    copy(model.legR, rig.legR.current)
    if (model.kneeL) copy(model.kneeL, rig.kneeL.current)
    if (model.kneeR) copy(model.kneeR, rig.kneeR.current)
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
    }
  })

  // Groupes vides animés par `animateRig` (même hiérarchie que le modèle procédural)
  return (
    <group ref={rig.body} scale={look.scale}>
      <primitive object={model.root} />
      <group ref={rig.legL}>
        <group ref={rig.kneeL} />
      </group>
      <group ref={rig.legR}>
        <group ref={rig.kneeR} />
      </group>
      <group ref={rig.torso}>
        <group ref={rig.head} />
        <group ref={rig.armL.sh}>
          <group ref={rig.armL.el} />
        </group>
        <group ref={rig.armR.sh}>
          <group ref={rig.armR.el} />
        </group>
      </group>
    </group>
  )
}
