/**
 * Portraits 3D des lanceurs (écrans de choix, podium).
 *
 * Un seul <Canvas> plein écran, transparent, posé AU-DESSUS de l'interface (sans capter les clics), dessine
 * toutes les <View> : un seul contexte WebGL. Le fond dégradé reste en CSS dans la carte (LauncherPortrait
 * « nu ») ; seul le personnage est dessiné par-dessus, donc les coins arrondis des cartes restent nets.
 *
 * Tout le corps vient de captures : la boucle `sel` du lanceur (élans de son lancer, balle lancée, passée ou posée), et sa
 * célébration `dance` au verrouillage et sur le podium. Ici, la balle suit les mains et les doigts se ferment dessus.
 */
import { Suspense, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, View } from '@react-three/drei'
import * as THREE from 'three'
import { launcherOf } from '../../game/dodge/launchers'
import type { BallId, LauncherId } from '../../game/dodge/types'
import { LauncherPortrait } from '../../components/LauncherPortrait'
import { BallMesh } from './BallMesh'
import { gripBall, setHand } from '../chase/doigts'
import { layPalm } from '../chase/tenue'
import { SELECT, useClipPlayer, type BallPlace } from './launcherClips'
import { palmWorld, useLauncherRig, type LauncherRig } from './launcherRig'

export type LauncherFraming = 'full' | 'bust'
/** rest : boucle du lanceur avec sa balle ; win : célébration en boucle (vainqueur). */
export type LauncherMood = 'rest' | 'win'

const FRAMING: Record<LauncherFraming, { pos: [number, number, number]; look: number; fov: number }> = {
  // assez de marge en haut pour la balle brandie
  full: { pos: [0.35, 1.15, 5.0], look: 1.08, fov: 28 },
  bust: { pos: [0.25, 1.75, 2.9], look: 1.4, fov: 26 },
}

/** Balle des portraits : plus petite que sur le terrain, pour tenir dans la main. */
const PORTRAIT_BALL = 0.11

const CLIP = { legs: 0, trunk: 0, armL: 0, armR: 0 }
const SIDES = ['L', 'R'] as const
/** Passage de la balle d'une place à l'autre (s). */
const PASS = 0.3
const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}
const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const v3 = new THREE.Vector3()
const v4 = new THREE.Vector3()

/** Centre de la balle selon sa place, dans la pose du clip. `g` : groupe du perso (face vers +z). */
function placeOf(p: BallPlace, rig: LauncherRig, g: THREE.Object3D, r: number, scale: number, out: THREE.Vector3) {
  if (p === 'R' || p === 'L') return palmWorld(p === 'R' ? rig.armR : rig.armL, r, out)
  // Bassin, dans le repère du perso
  const hip = g.worldToLocal(rig.legL.getWorldPosition(v1).add(rig.legR.getWorldPosition(v2)).multiplyScalar(0.5))
  if (p === 'sol') return g.localToWorld(out.set(hip.x, r / scale, hip.z + 0.5))
  palmWorld(rig.armR, r, out).add(palmWorld(rig.armL, r, v2)).multiplyScalar(0.5)
  // Devant le ventre, jamais dedans : le long du regard des hanches
  const face = v3.copy(rig.legL.getWorldPosition(v3)).sub(rig.legR.getWorldPosition(v4))
  face.set(-face.z, 0, face.x).normalize()
  const ahead = v4.copy(out).sub(g.localToWorld(hip)).dot(face)
  const min = 0.17 * scale + r
  return ahead < min ? out.addScaledVector(face, min - ahead) : out
}

export function LauncherScene({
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
  const clips = useClipPlayer(id, rig)
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), out: new THREE.Vector3(), n: new THREE.Vector3() }), [])
  const f = FRAMING[framing]
  const st = useRef({ cheer: 0, swap: 1, t: (seed * 2.3) % SELECT[id].dur, gala: 0, air: new THREE.Vector3(), flying: false, camX: 0 })

  // Changement de lanceur : petit « pop » d'entrée ; verrouillage : célébration
  useEffect(() => {
    st.current.swap = 1
  }, [id])
  useEffect(() => {
    if (celebrate) st.current.cheer = 2.6
  }, [celebrate])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const g = model.current
    const b = ball.current
    if (!g || !b) return
    s.cheer = Math.max(0, s.cheer - dt)
    s.swap = Math.max(0, s.swap - dt * 3)
    const cheer = mood === 'win' || s.cheer > 0
    const { dur, ball: keys } = SELECT[id]
    // La boucle reprend au début après une célébration
    if (cheer && s.gala > 0.98) s.t = 0
    if (!cheer) s.t = (s.t + dt) % dur
    s.gala += ((cheer ? 1 : 0) - s.gala) * (1 - Math.exp(-dt * 9))
    clips.update(cheer ? { clip: 'dance', rate: 1, w: CLIP, fade: 0.3 } : { clip: 'sel', time: s.t, w: CLIP, fade: 0.4 }, dt)

    const pop = 1 - s.swap
    const scale = 0.85 + 0.15 * (1 - Math.pow(1 - pop, 3))
    g.scale.setScalar(scale)
    g.rotation.y = 0.2 - s.swap * 1.2
    g.updateWorldMatrix(true, true)

    // Cadre plus haut que large : on recule la caméra pour garder la largeur du corps ; elle suit les pas du lanceur
    rig.legL.getWorldPosition(tmp.a).add(rig.legR.getWorldPosition(tmp.b)).multiplyScalar(0.5)
    s.camX += (tmp.a.x - s.camX) * (1 - Math.exp(-dt * 4))
    const c = cam.current
    if (c) {
      const k = Math.min(1.6, Math.max(1, 0.8 / c.aspect))
      c.position.set(s.camX + f.pos[0] * k, f.look + (f.pos[1] - f.look) * k, f.pos[2] * k)
      c.lookAt(s.camX, f.look, 0)
    }

    // Balle : place d'avant et place du moment, passage en douceur
    const r = PORTRAIT_BALL * scale
    let i = keys.length - 1
    while (i > 0 && keys[i][0] > s.t) i--
    const [t0, now] = keys[i]
    const prev = keys[(i + keys.length - 1) % keys.length][1]
    const u = i === 0 && prev === now ? 1 : prev === 'air' ? 1 : smooth((s.t - t0) / PASS)
    const on = { L: 0, R: 0 }
    const want = tmp.out
    if (now === 'air') {
      // Vraie parabole : partie des mains, elle retombe là où elles l'attendent
      const T = (keys[i + 1]?.[0] ?? dur) - t0
      const q = Math.min(1, (s.t - t0) / T)
      placeOf('2', rig, g, r, scale, want)
      if (!s.flying) s.air.copy(want)
      v1.copy(s.air).lerp(want, q)
      v1.y += 0.5 * 9.81 * T * T * q * (1 - q) * scale
      want.copy(v1)
      on.L = on.R = Math.max(1 - smooth(q / 0.12), smooth((q - 0.86) / 0.14))
    } else {
      placeOf(now, rig, g, r, scale, want)
      if (u < 1) want.lerp(placeOf(prev, rig, g, r, scale, tmp.a), 1 - u)
      for (const q of SIDES) {
        const held = (p: BallPlace) => (p === '2' || p === 'air' ? 1 : 0)
        // Une main ne quitte la balle qu'une fois l'autre refermée dessus
        const away = now === 'sol' ? 1 - smooth((s.t - t0 - PASS) / 0.25) : now !== q && prev === q ? 1 - u : held(prev) * (1 - u)
        on[q] = held(now) ? (prev === 'sol' ? 1 : Math.min(1, held(prev) + u * 3)) : now === q ? (u < 1 ? 1 - smooth((u - 0.6) / 0.4) : 0) : away
      }
      // Avant de ramasser, les mains reviennent sur la balle
      const next = keys[i + 1]
      if (now === 'sol' && next) on.L = on.R = Math.max(on.L, smooth((s.t - next[0] + 0.3) / 0.3))
    }
    s.flying = now === 'air'
    if (s.gala > 0.001) {
      want.lerp(palmWorld(rig.armR, r, tmp.a), s.gala)
      on.L *= 1 - s.gala
      on.R = Math.max(on.R * (1 - s.gala), 4 * s.gala * (1 - s.gala))
      // Main au sol pendant la danse : la balle roule dessous, la main dessus
      if (want.y < r) {
        on.R = Math.max(on.R, Math.min(1, (r - want.y) / 0.05))
        want.y = r
      }
    }

    // Mains : posées de chaque côté de la balle, du côté où le clip les amène, doigts fermés dessus
    const k = 1 - Math.exp(-dt * 14)
    for (const q of SIDES) {
      const h = rig.hands[q]
      const single = s.gala > 0.5 ? q === 'R' : now === q
      if (on[q] > 0.01) {
        const arm = q === 'R' ? rig.armR : rig.armL
        const side = tmp.n.copy(rig.legL.getWorldPosition(tmp.a)).sub(rig.legR.getWorldPosition(tmp.b)).normalize().multiplyScalar(q === 'L' ? 1 : -1)
        const n = arm.hand.getWorldPosition(tmp.a).sub(want).normalize().lerp(side, 0.6).normalize().clone()
        layPalm(rig, q, tmp.b.copy(want).addScaledVector(n, r).clone(), n, 0.003, on[q])
      }
      if (on[q] > 0.5 || single) gripBall(h, want, r, k)
      else setHand(h, now === 'air' ? -0.1 : 0.3, now === 'air' ? 0.8 : 0.1, k)
    }
    b.position.copy(want)
    b.scale.setScalar(scale)
    if (now === 'air') b.rotation.x -= dt * 7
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
