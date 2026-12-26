/**
 * Petite icône 3D d'un bonus qui tourne sur elle-même (tutoriel).
 *
 * Un <Canvas> transparent par icône : il n'y en a jamais plus de 3 à l'écran. Pas en plein combat : ouvrir un
 * contexte 3D fige l'image (TvFight montre une image fixe).
 * offsetSize : la taille est lue sans les transformations CSS (animation d'entrée, ScaledStage).
 * Les bonus sont métalliques : un petit environnement de Lightformers (sans fichier HDR à télécharger)
 * leur donne des reflets. Les modèles sont préchargés (bonusModels.tsx) : rien n'est affiché le temps du chargement.
 */
import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import type * as THREE from 'three'
import type { BonusType } from '../game/boxe/config'
import { BonusMesh } from '../three/commun/bonusModels'

/** Inclinaison de départ : les bottes se voient mieux de trois-quarts. */
const TILT: Record<BonusType, number> = { gold: 0.12, drink: 0.12, boots: 0.3 }

function Spinner({ type }: { type: BonusType }) {
  const g = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (!g.current) return
    const t = state.clock.elapsedTime
    g.current.rotation.y = t * 1.6
    g.current.position.y = Math.sin(t * 2.4) * 0.04
  })
  return (
    <group rotation-x={TILT[type]}>
      <group ref={g}>
        <BonusMesh type={type} size={1.25} />
      </group>
    </group>
  )
}

export function BonusIcon({ type, size = 72, color }: { type: BonusType; size?: number; color?: string }) {
  return (
    <div style={{ width: size, height: size, position: 'relative', flex: 'none' }}>
      <Canvas dpr={[1, 2]} resize={{ offsetSize: true }} gl={{ antialias: true, alpha: true }} camera={{ position: [0, 0.35, 2.4], fov: 32 }} style={{ pointerEvents: 'none' }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 3, 3]} intensity={2.2} />
        <pointLight position={[-2, -1, 2]} intensity={6} color={color ?? '#ffffff'} />
        <Environment resolution={64} environmentIntensity={0.9}>
          <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 3, 2]} scale={[4, 1.5, 1]} />
          <Lightformer form="rect" intensity={2} color={color ?? '#ffd27a'} position={[-3, 0, 1]} scale={[1, 4, 1]} />
          <Lightformer form="rect" intensity={1.5} color="#8fb8ff" position={[3, 1, -2]} scale={[1, 4, 1]} />
        </Environment>
        <Suspense fallback={null}>
          <Spinner type={type} />
        </Suspense>
      </Canvas>
    </div>
  )
}
