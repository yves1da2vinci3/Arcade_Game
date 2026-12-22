/**
 * Portraits 3D des boxeurs pour les écrans de sélection.
 * Un seul <Canvas> plein écran (derrière l'UI) dessine toutes les <View> : un seul contexte WebGL.
 */
import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, View } from '@react-three/drei'
import * as THREE from 'three'
import { CHARACTERS, type CharacterId } from '../game/characters'
import { KITS, clipP, type MoveDef } from '../game/kits'
import type { FighterState, Side } from '../game/sim'
import { BoxerModel, animateRig, createBoxerMats, updateBoxerMats, useBoxerRig } from './boxer/BoxerModel'
import { STYLES } from './boxer/styles'
import { evalDefeat } from './boxer/showClips'

/** Ombre douce posée sous les pieds (ou les genoux) : sans elle, un perso vu en pied semble flotter. */
function makeShadow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(6,2,14,0.85)')
  g.addColorStop(0.5, 'rgba(6,2,14,0.45)')
  g.addColorStop(1, 'rgba(6,2,14,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function makeBackdrop(accent: string) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(256, 200, 10, 256, 256, 380)
  g.addColorStop(0, accent)
  g.addColorStop(0.18, 'rgba(120,70,200,0.9)')
  g.addColorStop(0.55, '#2a1548')
  g.addColorStop(1, '#120a22')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  // halos de projecteurs (bokeh)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 512
    const y = Math.random() * 300
    const r = 4 + Math.random() * 16
    const b = ctx.createRadialGradient(x, y, 0, x, y, r)
    const col = ['#ff4fd8', '#4fd8ff', '#ffd23a', '#b48cff', accent][i % 5]
    b.addColorStop(0, col)
    b.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = 0.25 + Math.random() * 0.4
    ctx.fillStyle = b
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // rayons diagonaux
  ctx.globalAlpha = 0.12
  ctx.strokeStyle = '#ffffff'
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = 6 + i * 4
    ctx.beginPath()
    ctx.moveTo(60 + i * 90, -20)
    ctx.lineTo(-80 + i * 90, 540)
    ctx.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export type PortraitFraming = 'bust' | 'head' | 'wide' | 'full'

/** fight : garde du style et ses enchaînements ; win : danse de victoire en boucle ; defeat : tête basse, bras ballants (perdants du podium). */
export type PortraitMood = 'fight' | 'win' | 'defeat'

const FRAMING: Record<PortraitFraming, { pos: [number, number, number]; look: number; fov: number }> = {
  bust: { pos: [0.25, 1.95, 3.2], look: 1.45, fov: 25 },
  head: { pos: [0.12, 1.95, 2.3], look: 1.62, fov: 22 },
  wide: { pos: [0.3, 1.6, 4.4], look: 1.05, fov: 28 },
  /** En pied, caméra à hauteur de hanches : la garde se lit des pieds aux gants. */
  full: { pos: [0.35, 1.0, 4.7], look: 1.02, fov: 28 },
}

/** Contenu 3D d'un portrait : fond néon, éclairage studio, boxeur en garde de son style, qui enchaîne ses coups typiques. */
export function PortraitScene({
  charId,
  framing = 'bust',
  seed = 0,
  celebrate = 0,
  mood = 'fight',
}: {
  charId: CharacterId
  framing?: PortraitFraming
  seed?: number
  celebrate?: number
  mood?: PortraitMood
}) {
  const character = CHARACTERS[charId]
  const rig = useBoxerRig()
  const mats = useMemo(() => createBoxerMats(character.look), [character])
  const backdrop = useMemo(() => makeBackdrop(character.accent), [character])
  const shadow = useMemo(makeShadow, [])
  const model = useRef<THREE.Group>(null)
  const cam = useRef<THREE.PerspectiveCamera>(null)
  const f = FRAMING[framing]
  const st = useRef({
    state: 'idle' as FighterState,
    stateT: 0,
    side: 'L' as Side,
    move: null as MoveDef | null,
    /** Combo en cours (coups restants) ; nouveau combo du perso quand `next` tombe à 0. */
    queue: [] as MoveDef[],
    next: 1.2 + seed * 0.7,
    cheer: 0,
    swap: 0,
    /** Rotation d'appoint du modèle : en garde, il se tourne pour qu'on voie sa garde de trois-quarts. */
    turn: 0,
    /** Descente lissée de la tête (salut à genoux) : le cadre descend et se rapproche avec elle. */
    drop: 0,
  })

  // Changement de perso : petit « pop » d'entrée
  useEffect(() => {
    st.current.swap = 1
  }, [charId])
  // Verrouillage : célébration
  useEffect(() => {
    if (celebrate) st.current.cheer = 3.2
  }, [celebrate])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = state.clock.elapsedTime + seed * 3.1
    const s = st.current
    // Cadre plus haut que large : on recule la caméra pour garder la largeur du buste
    const c = cam.current
    if (c) {
      const k = Math.min(1.6, Math.max(1, 0.8 / c.aspect))
      // Une garde fléchie (≤ 15 cm) ne bouge pas le cadre ; un perso à genoux le fait descendre (de moitié en pied)
      s.drop = THREE.MathUtils.damp(s.drop, Math.max(0, rig.headDrop.current - 0.15), 5, dt)
      const whole = framing === 'full' || framing === 'wide'
      const low = whole ? s.drop * 0.5 : s.drop
      const near = whole ? Math.max(0.7, 1 - s.drop * 0.3) : 1
      c.position.set(f.pos[0] * k * near, f.look - low + (f.pos[1] - f.look) * k, f.pos[2] * k * near)
      c.lookAt(0, f.look - low, 0)
    }
    s.stateT += dt
    s.cheer = Math.max(0, s.cheer - dt)
    // Le portrait joue les vrais combos du perso (game/kits.ts), enchaînés comme en combat :
    // le coup suivant part peu après la touche, sans attendre la fin du geste
    const last = s.move ? s.move.hits[s.move.hits.length - 1].at + 0.1 : 0
    const dur = s.move ? (s.queue.length ? Math.min(s.move.duration, last) : s.move.duration) : 0
    if (s.state !== 'idle' && s.stateT > dur) {
      s.state = 'idle'
      s.stateT = 0
    }
    s.next -= dt
    if (mood === 'fight' && s.state === 'idle' && s.cheer <= 0 && (s.queue.length || s.next <= 0)) {
      if (!s.queue.length) {
        const kit = KITS[charId]
        const combo = kit.combos[Math.floor(Math.random() * kit.combos.length)]
        s.queue = combo.moves.map((id) => kit.moves[id])
        s.next = 2.6 + Math.random() * 2.5
      }
      s.move = s.queue.shift()!
      s.side = s.move.side
      s.state = 'move'
      s.stateT = 0
    }
    const winner = mood === 'win' || s.cheer > 0
    const show = mood === 'defeat' && !winner ? evalDefeat(charId, t) : null
    animateRig(
      rig,
      {
        state: winner ? 'idle' : s.state,
        stateT: s.stateT,
        side: s.side,
        guard: false,
        moving: 0,
        speedBuff: false,
        winner,
        seed,
        char: charId,
        move: s.state === 'move' && s.move ? { clip: s.move.clip, p: clipP(s.move, s.stateT) } : null,
        show,
      },
      t,
      dt,
    )
    updateBoxerMats(mats, { flash: 0, power: false, charge: 0, speedBuff: false, accent: character.accent, t })
    if (model.current) {
      s.swap = Math.max(0, s.swap - dt * 3)
      const pop = 1 - s.swap
      model.current.scale.setScalar(0.85 + 0.15 * (1 - Math.pow(1 - pop, 3)))
      s.turn = THREE.MathUtils.damp(s.turn, winner || mood !== 'fight' ? 0 : STYLES[charId].blade * 0.55, 4, dt)
      model.current.rotation.y = 0.25 + s.turn + Math.sin(t * 0.6) * 0.12 - s.swap * 1.2
    }
  })

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault position={f.pos} fov={f.fov} near={0.1} far={30} />
      <mesh position={[0, 1.4, -1.6]}>
        <planeGeometry args={[6, 6]} />
        <meshBasicMaterial map={backdrop} toneMapped={false} />
      </mesh>
      <ambientLight intensity={0.6} color="#8a6bd8" />
      <hemisphereLight args={['#c8b4ff', '#1a0f2e', 0.8]} />
      <directionalLight position={[1.5, 3, 3]} intensity={2.6} color="#fff3e8" />
      <pointLight position={[-1.6, 1.8, -0.6]} intensity={14} distance={6} color={character.accent} />
      <pointLight position={[1.6, 1.2, -0.8]} intensity={10} distance={6} color="#ff4fd8" />
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.9, 1.5]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={model}>
        <BoxerModel look={character.look} rig={rig} mats={mats} />
      </group>
    </>
  )
}

/** Zone DOM où s'affiche un portrait (dessiné par <PortraitCanvas>). */
export function Portrait({
  className,
  style,
  ...props
}: {
  className?: string
  style?: CSSProperties
  charId: CharacterId
  framing?: PortraitFraming
  seed?: number
  celebrate?: number
  mood?: PortraitMood
}) {
  return (
    <View className={className} style={style}>
      <PortraitScene {...props} />
    </View>
  )
}

/** Canvas plein écran placé SOUS l'interface : les cartes laissent leur zone portrait transparente. */
export function PortraitCanvas() {
  return (
    <Canvas
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 0 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      eventSource={document.body}
    >
      <View.Port />
    </Canvas>
  )
}
