/**
 * Portraits 3D des lanceurs (écrans de choix, podium).
 *
 * Un seul <Canvas> plein écran, transparent, posé AU-DESSUS de l'interface (sans capter les clics), dessine
 * toutes les <View> : un seul contexte WebGL. Le fond dégradé reste en CSS dans la carte (LauncherPortrait
 * « nu ») ; seul le personnage est dessiné par-dessus, donc les coins arrondis des cartes restent nets.
 */
import { Suspense, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, View } from '@react-three/drei'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
import { launcherOf } from '../../game/dodge/launchers'
import type { LauncherId } from '../../game/dodge/types'
import { LauncherPortrait } from '../../components/LauncherPortrait'
import { palmWorld, setArm, setRot, useLauncherRig } from './launcherRig'

export type LauncherFraming = 'full' | 'bust'
/** rest : debout, balle en main ; win : célébration en boucle (vainqueur). */
export type LauncherMood = 'rest' | 'win'

const FRAMING: Record<LauncherFraming, { pos: [number, number, number]; look: number; fov: number }> = {
  // assez de marge en haut pour la balle brandie
  full: { pos: [0.35, 1.15, 5.0], look: 1.08, fov: 28 },
  bust: { pos: [0.25, 1.75, 2.9], look: 1.4, fov: 26 },
}

type ArmPose = [number, number, number, number]

function LauncherScene({
  id,
  framing,
  seed,
  celebrate,
  mood,
}: {
  id: LauncherId
  framing: LauncherFraming
  seed: number
  celebrate: number
  mood: LauncherMood
}) {
  const rig = useLauncherRig(id)
  const l = launcherOf(id)
  const model = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Mesh>(null)
  const cam = useRef<THREE.PerspectiveCamera>(null)
  const palm = useMemo(() => new THREE.Vector3(), [])
  const f = FRAMING[framing]
  const st = useRef({ cheer: 0, swap: 1 })

  // Changement de lanceur : petit « pop » d'entrée ; verrouillage : célébration
  useEffect(() => {
    st.current.swap = 1
  }, [id])
  useEffect(() => {
    if (celebrate) st.current.cheer = 2.6
  }, [celebrate])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime + seed * 2.3
    const s = st.current
    s.cheer = Math.max(0, s.cheer - dt)
    s.swap = Math.max(0, s.swap - dt * 3)
    // Cadre plus haut que large : on recule la caméra pour garder la largeur du corps
    const c = cam.current
    if (c) {
      const k = Math.min(1.6, Math.max(1, 0.8 / c.aspect))
      c.position.set(f.pos[0] * k, f.look + (f.pos[1] - f.look) * k, f.pos[2] * k)
      c.lookAt(0, f.look, 0)
    }

    const cheer = mood === 'win' || s.cheer > 0
    const breathe = Math.sin(t * 2)
    let L: ArmPose = [0.05, 0, 0.14 + breathe * 0.02, -0.4]
    let R: ArmPose = [-0.35, 0, -0.2, -1.35 + breathe * 0.04]
    let lean = 0.05 + breathe * 0.012
    let hop = 0
    if (cheer) {
      // Balle brandie au-dessus de la tête, poing gauche qui pompe
      const pump = Math.sin(t * 9)
      R = [-2.6, 0, -0.12, -0.85]
      L = [-0.55 - pump * 0.25, 0, 0.35, -1.75]
      lean = -0.05
      hop = Math.abs(Math.sin(t * 4.5)) * 0.05
    }
    setRot(rig.torso, lean * 0.5, Math.sin(t * 0.7) * 0.05)
    setRot(rig.chest, lean * 0.5)
    setRot(rig.head, -lean * 0.4 + Math.sin(t * 0.9) * 0.03, Math.sin(t * 0.5) * 0.08)
    // Appui un peu décalé sur une jambe, genoux souples
    setRot(rig.legL, -0.06, 0, 0.03)
    setRot(rig.legR, -0.02, 0, -0.03)
    setRot(rig.kneeL, 0.1)
    setRot(rig.kneeR, 0.05)
    setRot(rig.footL, -0.04)
    setRot(rig.footR, -0.02)
    setArm(rig.armL, ...L)
    setArm(rig.armR, ...R)

    const g = model.current
    if (g) {
      const pop = 1 - s.swap
      g.scale.setScalar(0.85 + 0.15 * (1 - Math.pow(1 - pop, 3)))
      g.position.y = hop
      g.rotation.y = 0.3 + Math.sin(t * 0.6) * 0.15 - s.swap * 1.2
      g.updateWorldMatrix(true, true)
    }
    const b = ball.current
    if (b) {
      b.position.copy(palmWorld(rig.armR, DODGE.ballRadius, palm))
      b.rotation.y += dt * 1.5
    }
  })

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault position={f.pos} fov={f.fov} near={0.1} far={30} />
      <ambientLight intensity={0.9} color="#a58be6" />
      <hemisphereLight args={['#d8c8ff', '#1a0f2e', 1]} />
      <directionalLight position={[1.5, 3, 3]} intensity={2.8} color="#fff3e8" />
      <pointLight position={[-1.6, 1.8, -0.6]} intensity={16} distance={6} color={l.accent} />
      <pointLight position={[1.6, 1.2, -0.8]} intensity={10} distance={6} color="#ff4fd8" />
      <group ref={model}>
        <primitive object={rig.root} />
      </group>
      <mesh ref={ball}>
        <sphereGeometry args={[DODGE.ballRadius, 24, 16]} />
        <meshStandardMaterial color="#ffb21f" emissive="#ff9a1f" emissiveIntensity={0.6} roughness={0.35} />
      </mesh>
    </>
  )
}

/**
 * Portrait d'un lanceur : fond dégradé (CSS) + personnage 3D dessiné par <LauncherPortraitCanvas>.
 * Sans modèle, repli 2D (dégradé + initiale).
 */
export function LauncherPortrait3D({
  id,
  className,
  style,
  iconSize,
  framing = 'full',
  seed = 0,
  celebrate = 0,
  mood = 'rest',
}: {
  id: LauncherId
  className?: string
  style?: CSSProperties
  iconSize?: number
  framing?: LauncherFraming
  seed?: number
  celebrate?: number
  mood?: LauncherMood
}) {
  if (!launcherOf(id).model) return <LauncherPortrait id={id} className={className} iconSize={iconSize} />
  return (
    <div className={className} style={style}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <LauncherPortrait id={id} bare style={{ position: 'absolute', inset: 0 }} />
        <View style={{ position: 'absolute', inset: 0 }}>
          <Suspense fallback={null}>
            <LauncherScene id={id} framing={framing} seed={seed} celebrate={celebrate} mood={mood} />
          </Suspense>
        </View>
      </div>
    </div>
  )
}

/** Canvas plein écran, transparent, AU-DESSUS de l'interface : il ne dessine que les personnages. */
export function LauncherPortraitCanvas() {
  return (
    <Canvas
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 30 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      eventSource={document.body}
    >
      <View.Port />
    </Canvas>
  )
}
