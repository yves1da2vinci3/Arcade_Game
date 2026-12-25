/**
 * Balle 3D de Dodgeball Royale (modèle construit par scripts/build-balls.mjs, diamètre 1), mise à
 * l'échelle du rayon de jeu. La balle Éclair a une texture émissive qui pulse ; `heat` (0 à 1) la fait
 * rougeoyer (Classique) ou flamber en bleu (Éclair), pour le Super-Tir. La balle d'or luit en permanence.
 */
import { useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { BALLS, GOLD_BALL, ballOf } from '../../game/dodge/balls'
import { DODGE } from '../../game/dodge/config'
import type { BallId } from '../../game/dodge/types'

for (const b of [...Object.values(BALLS), GOLD_BALL]) useGLTF.preload(b.model)

const HOT_CLASSIC = new THREE.Color('#ff3d1f')
const GOLD = new THREE.Color('#ffb52e')
const WHITE = new THREE.Color('#ffffff')

export function BallMesh({ id, radius = DODGE.ballRadius, heat }: { id: BallId | 'gold'; radius?: number; heat?: RefObject<number> }) {
  const gold = id === 'gold'
  const glow = !gold && ballOf(id).glow
  const { scene } = useGLTF(gold ? GOLD_BALL.model : ballOf(id).model)
  const { obj, mats } = useMemo(() => {
    const o = scene.clone(true)
    const list: THREE.MeshStandardMaterial[] = []
    o.traverse((c) => {
      const m = c as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      m.material = mat
      list.push(mat)
    })
    return { obj: o, mats: list }
  }, [scene])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const h = heat?.current ?? 0
    for (const m of mats) {
      if (gold) {
        m.emissive.copy(GOLD)
        m.emissiveIntensity = 0.42 + Math.sin(t * 5) * 0.16 + h * 1.6
      } else if (glow) {
        // Texture émissive : pulsation, plus vive en Super-Tir (le bloom la fait briller)
        m.emissive.copy(WHITE)
        m.emissiveIntensity = 1.6 + Math.sin(t * 6) * 0.5 + h * 2.5
      } else {
        // Pas de texture émissive : lueur rouge uniforme en Super-Tir seulement
        m.emissive.copy(HOT_CLASSIC)
        m.emissiveIntensity = h * 2.2
      }
    }
  })

  return <primitive object={obj} scale={radius * 2} />
}
