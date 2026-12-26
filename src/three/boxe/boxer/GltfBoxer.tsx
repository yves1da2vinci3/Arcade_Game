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
import { CHARACTERS, PATIN_LOOK, type CharacterLook } from '../../../game/boxe/characters'
import type { BoxerMats, BoxerRig } from './BoxerModel'
import { applyPose, poseModel } from './modelPose'

// Préchargement dès que la scène 3D est chargée
for (const look of [...Object.values(CHARACTERS).map((c) => c.look), PATIN_LOOK]) if (look.model) useGLTF.preload(look.model)

const hv = new THREE.Vector3()
const hs = new THREE.Vector3()
const bv = new THREE.Vector3()
const rv = new THREE.Vector3()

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
    return poseModel(root, bones, gltf.animations, look)
  }, [gltf, mats, look])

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
    applyPose(model, rig)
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
