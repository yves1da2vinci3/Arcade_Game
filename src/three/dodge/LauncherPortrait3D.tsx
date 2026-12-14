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
import { launcherOf } from '../../game/dodge/launchers'
import type { BallId, LauncherId } from '../../game/dodge/types'
import { LauncherPortrait } from '../../components/LauncherPortrait'
import { BallMesh } from './BallMesh'
import { trick, type Trick } from './ballTricks'
import { palmWorld, setArm, setRot, useLauncherRig } from './launcherRig'

export type LauncherFraming = 'full' | 'bust'
/** rest : debout, balle en main ; win : célébration en boucle (vainqueur). */
export type LauncherMood = 'rest' | 'win'

const FRAMING: Record<LauncherFraming, { pos: [number, number, number]; look: number; fov: number }> = {
  // assez de marge en haut pour la balle brandie
  full: { pos: [0.35, 1.15, 5.0], look: 1.08, fov: 28 },
  bust: { pos: [0.25, 1.75, 2.9], look: 1.4, fov: 26 },
}

const UP = new THREE.Vector3(0, 1, 0)
/** Balle des portraits : plus petite que sur le terrain, pour tenir dans la main. */
const PORTRAIT_BALL = 0.11

function LauncherScene({
  id,
  framing,
  seed,
  celebrate,
  mood,
  ballId,
}: {
  id: LauncherId
  framing: LauncherFraming
  seed: number
  celebrate: number
  mood: LauncherMood
  ballId: BallId
}) {
  const rig = useLauncherRig(id)
  const l = launcherOf(id)
  const model = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Group>(null)
  const cam = useRef<THREE.PerspectiveCamera>(null)
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }), [])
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

    // Geste de balle propre au lanceur ; la célébration (verrouillage, vainqueur) passe devant
    const cheer = mood === 'win' || s.cheer > 0
    let tr: Trick = trick(id, t)
    let hop = 0
    if (cheer) {
      // Balle brandie au-dessus de la tête, poing gauche qui pompe
      const pump = Math.sin(t * 9)
      tr = {
        pose: { L: [-0.55 - pump * 0.25, 0, 0.35, -1.75], R: [-2.6, 0, -0.12, -0.85], lean: -0.05, twist: 0, knee: 0.1, headX: -0.1 },
        ball: { mode: 'handR' },
        spin: 2,
      }
      hop = Math.abs(Math.sin(t * 4.5)) * 0.05
    }
    const { pose } = tr
    const breathe = Math.sin(t * 2) * 0.012
    setRot(rig.torso, (pose.lean + breathe) * 0.5, pose.twist * 0.4 + Math.sin(t * 0.7) * 0.03)
    setRot(rig.chest, (pose.lean + breathe) * 0.5, pose.twist * 0.6)
    setRot(rig.head, pose.headX - pose.lean * 0.4, -pose.twist * 0.4 + Math.sin(t * 0.5) * 0.06)
    // Genoux fléchis selon le geste, appui un peu décalé ; pieds à plat
    const hipL = -0.06 - pose.knee * 0.5
    const hipR = -0.02 - pose.knee * 0.5
    const kneeL = 0.1 + pose.knee
    const kneeR = 0.05 + pose.knee
    setRot(rig.legL, hipL, 0, 0.03)
    setRot(rig.legR, hipR, 0, -0.03)
    setRot(rig.kneeL, kneeL)
    setRot(rig.kneeR, kneeR)
    setRot(rig.footL, -(hipL + kneeL))
    setRot(rig.footR, -(hipR + kneeR))
    setArm(rig.armL, ...pose.L)
    setArm(rig.armR, ...pose.R)

    const g = model.current
    if (!g) return
    const pop = 1 - s.swap
    const scale = 0.85 + 0.15 * (1 - Math.pow(1 - pop, 3))
    g.scale.setScalar(scale)
    // l'accroupi abaisse le corps (les pieds restent au sol)
    g.position.y = hop - pose.knee * 0.12
    g.rotation.y = 0.3 + Math.sin(t * 0.6) * 0.15 - s.swap * 1.2
    g.updateWorldMatrix(true, true)

    const b = ball.current
    if (!b) return
    const r = PORTRAIT_BALL * scale
    const p = tr.ball
    if (p.mode === 'onHandR') b.position.copy(rig.armR.hand.getWorldPosition(tmp.a).addScaledVector(UP, r + 0.08 * scale))
    else if (p.mode === 'local') b.position.copy(g.localToWorld(tmp.a.set(...p.pos)))
    else if (p.mode !== 'toss') b.position.copy(palmWorld(p.mode === 'handR' ? rig.armR : rig.armL, r, tmp.a))
    else {
      const from = palmWorld(p.from === 'R' ? rig.armR : rig.armL, r, tmp.a)
      const to = palmWorld(p.to === 'R' ? rig.armR : rig.armL, r, tmp.b)
      b.position.lerpVectors(from, to, p.q).addScaledVector(UP, 4 * p.peak * scale * p.q * (1 - p.q))
    }
    b.scale.setScalar(scale)
    b.rotation.y += dt * tr.spin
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
      <group ref={ball}>
        <Suspense fallback={null}>
          <BallMesh id={ballId} radius={PORTRAIT_BALL} />
        </Suspense>
      </group>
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
  ball = 'classic',
}: {
  id: LauncherId
  className?: string
  style?: CSSProperties
  iconSize?: number
  framing?: LauncherFraming
  seed?: number
  celebrate?: number
  mood?: LauncherMood
  /** Balle de la partie, avec laquelle le lanceur fait son geste. */
  ball?: BallId
}) {
  if (!launcherOf(id).model) return <LauncherPortrait id={id} className={className} iconSize={iconSize} />
  return (
    <div className={className} style={style}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <LauncherPortrait id={id} bare style={{ position: 'absolute', inset: 0 }} />
        <View style={{ position: 'absolute', inset: 0 }}>
          <Suspense fallback={null}>
            <LauncherScene id={id} framing={framing} seed={seed} celebrate={celebrate} mood={mood} ballId={ball} />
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
