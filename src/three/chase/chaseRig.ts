/**
 * Modèle d'un perso de Chat & Souris et ses animations de course.
 *
 * Le modèle texturé (squelette de jeu à 16 os) et le fichier d'animations du mode (public/models/chase/{id}.glb,
 * scripts/build-chase.mjs) sont chargés séparément : les pistes visent les os par leur nom, donc un clip cuit sur
 * Blaze joue sur n'importe quel perso du mode. Les clips sont « sur place » : la simulation déplace le perso en
 * x / z, le clip ne porte que la hauteur du bassin (sauts, glissade, accroche).
 */
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { CHASE_CHARS } from '../../game/chase/chars'
import type { ChaseCharId } from '../../game/chase/types'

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
  | 'turn180'
  | 'jump'
  | 'fall'
  | 'climbUp'
  | 'climbHigh'
  | 'dodgeL'
  | 'dodgeR'
  | 'vault'
  | 'slide'
  | 'wallRun'
  | 'hang'
  | 'swing'
  | 'lunge'
  | 'grab'
  | 'stumble'
  | 'roll'
  | 'caught'
  | 'flip'
  | 'taunt'

export interface ChaseRig {
  root: THREE.Object3D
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
    const mixer = new THREE.AnimationMixer(root)
    const actions: ChaseRig['actions'] = {}
    for (const clip of anims.animations) {
      const a = mixer.clipAction(clip)
      a.enabled = true
      actions[clip.name as ChaseClip] = a
    }
    return { root, mixer, actions }
  }, [model, anims])
}
