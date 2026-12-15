/**
 * Portraits 3D des persos de Chat & Souris (choix, podium) : modèle texturé qui joue ses clips de course.
 * Même principe que les portraits du Dodgeball : un seul <Canvas> plein écran, transparent, au-dessus de
 * l'interface, dessine toutes les <View> (un seul contexte WebGL) ; le fond dégradé reste en CSS dans la carte.
 */
import { Suspense, useEffect, useRef, type CSSProperties } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, View } from '@react-three/drei'
import * as THREE from 'three'
import { chaseCharOf } from '../../game/chase/chars'
import type { ChaseCharId } from '../../game/chase/types'
import { useChaseRig, type ChaseClip } from './chaseRig'

/** rest : souffle sur place ; win : célébration en boucle (vainqueur). */
export type ChaseMood = 'rest' | 'win'

function PortraitScene({ id, seed, celebrate, mood }: { id: ChaseCharId; seed: number; celebrate: number; mood: ChaseMood }) {
  const rig = useChaseRig(id)
  const c = chaseCharOf(id)
  const model = useRef<THREE.Group>(null)
  const cam = useRef<THREE.PerspectiveCamera>(null)
  const st = useRef<{ cur: ChaseClip | null; cheer: number; swap: number }>({ cur: null, cheer: 0, swap: 1 })

  useEffect(() => {
    st.current.swap = 1
  }, [id])
  useEffect(() => {
    if (celebrate) st.current.cheer = 1.1
  }, [celebrate])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    s.cheer = Math.max(0, s.cheer - dt)
    s.swap = Math.max(0, s.swap - dt * 3)
    const cm = cam.current
    if (cm) {
      const k = Math.min(1.6, Math.max(1, 0.8 / cm.aspect))
      cm.position.set(0.35 * k, 1.05 + 0.1 * k, 5 * k)
      cm.lookAt(0, 1.0, 0)
    }
    // Verrouillage : salto ; vainqueur : provocation en boucle ; sinon respiration
    const want: ChaseClip = mood === 'win' ? 'taunt' : s.cheer > 0 ? 'flip' : 'idle'
    const next = rig.actions[want] ?? rig.actions.idle
    if (next && s.cur !== want) {
      const prev = s.cur ? rig.actions[s.cur] : null
      next.reset().play()
      if (want === 'flip') next.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true
      if (prev && prev !== next) prev.crossFadeTo(next, 0.15, false)
      else if (want === 'idle') next.time = (seed * 0.37) % next.getClip().duration
      s.cur = want
    }
    rig.mixer.update(dt)
    const g = model.current
    if (!g) return
    const pop = 1 - s.swap
    g.scale.setScalar(0.85 + 0.15 * (1 - Math.pow(1 - pop, 3)))
    g.rotation.y = 0.35 + Math.sin(state.clock.elapsedTime * 0.6 + seed) * 0.15 - s.swap * 1.2
  })

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault position={[0.35, 1.15, 5]} fov={28} near={0.1} far={30} />
      <ambientLight intensity={0.9} color="#b8b0d8" />
      <hemisphereLight args={['#e0d8ff', '#1a0f2e', 1]} />
      <directionalLight position={[1.5, 3, 3]} intensity={2.8} color="#fff3e8" />
      <pointLight position={[-1.6, 1.8, -0.6]} intensity={16} distance={6} color={c.accent} />
      <pointLight position={[1.6, 1.2, -0.8]} intensity={10} distance={6} color="#00E5FF" />
      <group ref={model}>
        <primitive object={rig.root} />
      </group>
    </>
  )
}

/** Portrait d'un perso : fond dégradé (CSS) + modèle 3D dessiné par <ChasePortraitCanvas>. */
export function ChasePortrait3D({
  id,
  className,
  style,
  seed = 0,
  celebrate = 0,
  mood = 'rest',
}: {
  id: ChaseCharId
  className?: string
  style?: CSSProperties
  seed?: number
  celebrate?: number
  mood?: ChaseMood
}) {
  const c = chaseCharOf(id)
  return (
    <div className={className} style={style}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${c.accent} 45%, #241238), #120a1f 75%)`,
          }}
        />
        <View style={{ position: 'absolute', inset: 0 }}>
          <Suspense fallback={null}>
            <PortraitScene id={id} seed={seed} celebrate={celebrate} mood={mood} />
          </Suspense>
        </View>
      </div>
    </div>
  )
}

/** Canvas plein écran, transparent, AU-DESSUS de l'interface : il ne dessine que les persos. */
export function ChasePortraitCanvas() {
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
