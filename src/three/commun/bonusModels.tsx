/**
 * Modèles 3D des bonus (gant en or, canette, bottes éclair), construits par scripts/build-bonus.mjs.
 *
 * Utilisés sur le ring (PowerUp) et en icônes dans l'interface TV (BonusIcon). Chaque fichier
 * est normalisé : plus grande dimension = 1, centré en x / z, posé sur y = 0.
 */
import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { BonusType } from '../game/config'

export const BONUS_MODEL_URL: Record<BonusType, string> = {
  gold: `${import.meta.env.BASE_URL}models/bonus_gold.glb`,
  drink: `${import.meta.env.BASE_URL}models/bonus_drink.glb`,
  boots: `${import.meta.env.BASE_URL}models/bonus_boots.glb`,
}

for (const url of Object.values(BONUS_MODEL_URL)) useGLTF.preload(url)

/**
 * Modèle d'un bonus, centré sur l'origine, de plus grande dimension `size`.
 * Suspend pendant le chargement : à placer sous un <Suspense>.
 */
export function BonusMesh({ type, size = 1 }: { type: BonusType; size?: number }) {
  const { scene } = useGLTF(BONUS_MODEL_URL[type])
  const object = useMemo(() => {
    // Clone léger : géométries et matériaux partagés entre le ring et les icônes
    const o = scene.clone()
    o.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) m.castShadow = true
    })
    return o
  }, [scene])
  const height = useMemo(() => new THREE.Box3().setFromObject(scene).max.y, [scene])
  return (
    <group scale={size}>
      <primitive object={object} position-y={-height / 2} />
    </group>
  )
}
