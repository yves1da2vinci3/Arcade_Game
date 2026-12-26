/**
 * Modèle d'un perso de Chat & Souris et ses animations de course.
 *
 * Le modèle texturé (squelette de jeu à 16 os) et le fichier d'animations du mode (public/models/chase/{id}.glb,
 * scripts/build-chase.mjs) sont chargés séparément : les pistes visent les os par leur nom, donc un clip cuit sur
 * Blaze joue sur n'importe quel perso du mode. Les clips sont « sur place » : la simulation déplace le perso en
 * x / z, le clip porte la hauteur du bassin et l'écart au point simulé (appuis, accroche, prises).
 */
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { CHASE_CHARS } from '../../game/chase/chars'
import type { ChaseCharId } from '../../game/chase/types'
import { holderOf, type Holder } from '../commun/tenue'

for (const c of Object.values(CHASE_CHARS)) {
  useGLTF.preload(c.model)
  useGLTF.preload(c.anims)
}

export type ChaseClip =
  | 'idle'
  | 'ready'
  | 'jog'
  | 'run'
  | 'sprint'
  | 'lookBack'
  | 'turnL'
  | 'turnR'
  | 'jump'
  | 'fall'
  | 'land'
  | 'climbUp'
  | 'climbHigh'
  | 'dodgeL'
  | 'dodgeR'
  | 'vault'
  | 'slide'
  | 'wallRunL'
  | 'wallRunR'
  | 'hang'
  | 'swing'
  | 'release'
  | 'lunge'
  | 'stumble'
  | 'roll'
  | 'plaquageChat'
  | 'plaquageSouris'
  | 'ceintureChat'
  | 'ceintureSouris'
  | 'faceChat'
  | 'faceSouris'
  | 'flip'
  | 'taunt'

/** Hauteur de hanche de Blaze (m), sur qui les gestes sont montés. */
const BLAZE_HIP = 0.844

export interface ChaseRig extends Holder {
  root: THREE.Object3D
  /** Taille du perso par rapport à Blaze (hauteur de hanche) : longueur de foulée, points de prise. */
  size: number
  mixer: THREE.AnimationMixer
  actions: Partial<Record<ChaseClip, THREE.AnimationAction>>
}

/** Instance d'un perso et de son mixeur (suspend tant que les fichiers chargent). */
export function useChaseRig(id: ChaseCharId): ChaseRig {
  const c = CHASE_CHARS[id]
  const model = useGLTF(c.model)
  const anims = useGLTF(c.anims)
  return useMemo(() => {
    const root = cloneSkinned(model.scene)
    root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      // les os déplacent les sommets hors de la boîte de repos
      mesh.frustumCulled = false
    })
    const bones: ChaseRig['bones'] = {}
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o
    })
    const size = bones.legL ? bones.legL.getWorldPosition(new THREE.Vector3()).y / BLAZE_HIP : 1
    const mixer = new THREE.AnimationMixer(root)
    const actions: ChaseRig['actions'] = {}
    for (const clip of anims.animations) {
      const a = mixer.clipAction(clip)
      a.enabled = true
      actions[clip.name as ChaseClip] = a
    }
    return { root, size, mixer, actions, ...holderOf(root, bones) }
  }, [model, anims])
}
