import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../../game/boxe/SimContext'
import type { BonusType } from '../../game/boxe/config'
import { BonusMesh } from '../commun/bonusModels'
import { makeGlowTexture } from './textures'

const COLORS: Record<BonusType, string> = { gold: '#ffc233', drink: '#3dff9a', boots: '#3fd0ff' }

/**
 * Bonus qui apparaît au centre du ring : flotte, tourne et éclaire le tapis.
 * Modèles texturés (bonusModels.tsx) ; les formes procédurales servent de repli pendant le chargement.
 * La lumière reste hors du groupe masqué, éteinte sans bonus : si elle apparaissait avec lui, le nombre de
 * lumières changerait et three.js recompilerait tous les matériaux de l'arène en plein combat (gel de l'image).
 */
export function PowerUp() {
  const sim = useSim()
  const group = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  const models = useRef<Record<BonusType, THREE.Group | null>>({ gold: null, drink: null, boots: null })
  const glowTex = useMemo(() => makeGlowTexture(), [])

  const mats = useMemo(
    () => ({
      gold: new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 1, roughness: 0.18, emissive: '#ff9900', emissiveIntensity: 0.6 }),
      goldCuff: new THREE.MeshStandardMaterial({ color: '#fff3c4', metalness: 0.4, roughness: 0.3, emissive: '#ffd060', emissiveIntensity: 0.4 }),
      can: new THREE.MeshStandardMaterial({ color: '#1fbf6a', metalness: 0.7, roughness: 0.25, emissive: '#3dff9a', emissiveIntensity: 0.5 }),
      canTop: new THREE.MeshStandardMaterial({ color: '#d8dde6', metalness: 1, roughness: 0.2 }),
      bolt: new THREE.MeshStandardMaterial({ color: '#fff35c', emissive: '#ffe600', emissiveIntensity: 2.5 }),
      boot: new THREE.MeshStandardMaterial({ color: '#2aa6e6', metalness: 0.3, roughness: 0.3, emissive: '#3fd0ff', emissiveIntensity: 0.7 }),
      wing: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#bff4ff', emissiveIntensity: 1.5, side: THREE.DoubleSide }),
    }),
    [],
  )

  const appear = useRef(0)

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const b = sim.bonus
    const g = group.current
    if (!g) return
    appear.current = THREE.MathUtils.damp(appear.current, b ? 1 : 0, b ? 6 : 14, dt)
    const s = appear.current
    g.visible = s > 0.01
    if (light.current) light.current.intensity = 6 * s
    if (!b) return
    g.position.set(b.x, 0, b.z)
    for (const k of Object.keys(models.current) as BonusType[]) {
      const m = models.current[k]
      if (m) m.visible = k === b.type
    }
    const pop = s < 0.98 ? 1 + Math.sin(s * Math.PI) * 0.4 : 1
    if (spin.current) {
      spin.current.rotation.y = t * 2.2
      spin.current.position.y = 0.85 + Math.sin(t * 3) * 0.12
      spin.current.scale.setScalar(s * pop)
    }
    const col = COLORS[b.type]
    if (glow.current) {
      ;(glow.current.material as THREE.MeshBasicMaterial).color.set(col).multiplyScalar(1.6 + Math.sin(t * 6) * 0.4)
      glow.current.scale.setScalar(s * (1.0 + Math.sin(t * 6) * 0.08))
    }
    if (ring.current) {
      ;(ring.current.material as THREE.MeshBasicMaterial).color.set(col).multiplyScalar(2.5)
      ring.current.rotation.z = t * 1.5
      const k = (t * 0.8) % 1
      ring.current.scale.setScalar(0.4 + k * 1.2)
      ;(ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * s
    }
    if (light.current) {
      light.current.color.set(col)
      light.current.position.set(b.x, 1.1, b.z)
    }
  })

  return (
    <>
      <pointLight ref={light} position={[0, 1.1, 0]} intensity={0} distance={4} decay={2} />
      <group ref={group} visible={false}>
        <mesh ref={glow} rotation-x={-Math.PI / 2} position={[0, 0.015, 0]}>
          <planeGeometry args={[2.2, 2.2]} />
          <meshBasicMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.55, 0.62, 48]} />
          <meshBasicMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        <group ref={spin}>
          {(['gold', 'drink', 'boots'] as const).map((k) => {
            const Fallback = FALLBACK[k]
            return (
              <group key={k} ref={(el) => void (models.current[k] = el)}>
                <Suspense fallback={<Fallback mats={mats} />}>
                  <BonusMesh type={k} size={SIZE[k]} />
                </Suspense>
              </group>
            )
          })}
        </group>
      </group>
    </>
  )
}

/** Plus grande dimension de chaque modèle texturé sur le ring. */
const SIZE: Record<BonusType, number> = { gold: 0.85, drink: 0.8, boots: 0.95 }

type Mats = Record<'gold' | 'goldCuff' | 'can' | 'canTop' | 'bolt' | 'boot' | 'wing', THREE.Material>

/** Formes procédurales, affichées pendant le chargement des modèles texturés. */
const FALLBACK: Record<BonusType, (p: { mats: Mats }) => React.JSX.Element> = {
  // Gant d'Or
  gold: ({ mats }) => (
    <>
      <mesh material={mats.gold} scale={[1, 1.05, 1.2]} castShadow>
        <sphereGeometry args={[0.24, 32, 24]} />
      </mesh>
      <mesh material={mats.gold} position={[0.16, 0.05, 0.1]}>
        <sphereGeometry args={[0.1, 16, 12]} />
      </mesh>
      <mesh material={mats.goldCuff} position={[0, -0.24, 0]}>
        <cylinderGeometry args={[0.15, 0.17, 0.18, 24]} />
      </mesh>
    </>
  ),
  // Boisson Énergisante
  drink: ({ mats }) => (
    <>
      <mesh material={mats.can} castShadow>
        <cylinderGeometry args={[0.15, 0.15, 0.46, 28]} />
      </mesh>
      <mesh material={mats.canTop} position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.13, 0.15, 0.04, 28]} />
      </mesh>
      <mesh material={mats.bolt} position={[0, 0, 0.152]} scale={0.9}>
        <shapeGeometry args={[boltShape()]} />
      </mesh>
    </>
  ),
  // Bottes Éclair
  boots: ({ mats }) => (
    <>
      <mesh material={mats.boot} position={[0, -0.05, 0.06]} castShadow>
        <boxGeometry args={[0.22, 0.16, 0.42]} />
      </mesh>
      <mesh material={mats.boot} position={[0, 0.14, -0.06]}>
        <boxGeometry args={[0.2, 0.3, 0.2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.wing} position={[s * 0.16, 0.18, -0.1]} rotation={[0, s * 0.5, s * 0.4]}>
          <planeGeometry args={[0.24, 0.12]} />
        </mesh>
      ))}
    </>
  ),
}

function boltShape() {
  const s = new THREE.Shape()
  s.moveTo(0.03, 0.16)
  s.lineTo(-0.07, -0.01)
  s.lineTo(0.0, -0.01)
  s.lineTo(-0.03, -0.16)
  s.lineTo(0.08, 0.03)
  s.lineTo(0.01, 0.03)
  s.closePath()
  return s
}
