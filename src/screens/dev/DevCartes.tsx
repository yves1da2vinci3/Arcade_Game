/**
 * Outil de développement : sujets détourés des cartes du salon (/dev/cartes?sujet=boxe|quiz|dodge|chase|relais|cartes).
 * Fond transparent, une pose figée par jeu, même lumière partout. Images livrées : public/lobby/cartes/{jeu}-sujet.webp.
 * `?sujet=figure&qui=titan` : buste d'un perso, pour les figures du paquet Arcade (scripts/cartes/figures.mjs).
 * `?sujet=dos&qui=rush` : dos d'un paquet de cartes. `?sujet=paquet&qui=neon` : toutes les faces d'un paquet.
 * `?sujet=cartes` : l'éventail des jeux de cartes ; avec `&qui=rush|huit|kems`, l'image d'un des trois jeux.
 * Réglages d'essai : &qui=, &clip=, &t= (s), &yaw=, &cam=x,y,z, &vers=x,y,z, &fov=.
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBox, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { gameOf } from '../../game/games'
import { KITS } from '../../game/boxe/kits'
import type { CharacterId } from '../../game/boxe/characters'
import type { ChaseCharId } from '../../game/chase/types'
import type { LauncherId } from '../../game/dodge/types'
import type { GameMode } from '../../net/protocol'
import { LAUNCHERS } from '../../game/dodge/launchers'
import { BallMesh } from '../../three/dodge/BallMesh'
import { palmWorld, useLauncherRig } from '../../three/dodge/launcherRig'
import { useChaseRig } from '../../three/chase/chaseRig'
import { gripBall, setHand } from '../../three/commun/doigts'
import { Carte, type Dos } from '../../components/cartes/Carte'
import { paquet52, paquetRush } from '../../game/cartes/paquets'
import type { Paquet } from '../../game/cartes/types'
import { DosCarte } from './dos'
import { Posed } from './DevModel'
import { SujetCartes } from './SujetCartes'

type V3 = [number, number, number]
interface Plan {
  qui: string
  clip: string
  t: number
  yaw: number
  cam: V3
  vers: V3
  fov: number
}
/** Pose et cadrage retenus pour chaque carte. */
type EnScene = Exclude<GameMode, 'cartes'> | 'figure'
const PLANS: Record<EnScene, Plan> = {
  figure: { qui: 'titan', clip: '', t: 0.4, yaw: 0.3, cam: [0, 1.5, 3.1], vers: [0, 1.38, 0], fov: 24 },
  boxe: { qui: 'titan', clip: 'jab', t: 0, yaw: 0.25, cam: [0.45, 1.05, 2.65], vers: [0.1, 1.2, 0], fov: 38 },
  quiz: { qui: '', clip: '', t: 0, yaw: 0, cam: [0, 0.3, 8.6], vers: [0, 0.35, 0], fov: 32 },
  dodge: { qui: 'vortex', clip: 'throw_blaze', t: 1.3, yaw: 0, cam: [0.4, 1.0, 3.0], vers: [0.05, 1.32, 0], fov: 38 },
  chase: { qui: 'mantis', clip: 'sprint', t: 0.22, yaw: 0.35, cam: [0.3, 0.8, 3.1], vers: [-0.12, 1.12, 0], fov: 38 },
  relais: { qui: 'zumbi', clip: 'jump', t: 0.42, yaw: 0.2, cam: [0.35, 0.8, 2.9], vers: [-0.02, 1.22, 0], fov: 38 },
}
/** Chat & Souris : le chat, lancé sur les talons de la souris. */
const CHAT: Plan = { ...PLANS.chase, qui: 'blaze', clip: 'lunge', t: 0.25, yaw: 0.25 }

function Oeil({ plan }: { plan: Plan }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  useEffect(() => {
    camera.position.set(...plan.cam)
    camera.fov = plan.fov
    camera.lookAt(...plan.vers)
    camera.updateProjectionMatrix()
  }, [camera, plan])
  return null
}

/** Ombre et éclairage communs : clé chaude en haut à gauche, deux contre-jours à la couleur du jeu. */
function Lumiere({ accent }: { accent: string }) {
  return (
    <>
      <ambientLight intensity={0.55} color="#c9b8ff" />
      <hemisphereLight args={['#efe4ff', '#1a0f2e', 0.9]} />
      <directionalLight position={[-2, 3.4, 3.4]} intensity={3} color="#fff1df" />
      <spotLight position={[2.6, 2.6, -2.4]} intensity={90} distance={12} angle={0.8} penumbra={1} color={accent} />
      <spotLight position={[-2.8, 1.8, -2.2]} intensity={70} distance={12} angle={0.8} penumbra={1} color={accent} />
    </>
  )
}

function Lanceur({ plan }: { plan: Plan }) {
  const id = plan.qui as LauncherId
  const rig = useLauncherRig(id)
  const { animations } = useGLTF(LAUNCHERS[id].anims!)
  const g = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Group>(null)
  const mixer = useMemo(() => new THREE.AnimationMixer(rig.root), [rig])
  useEffect(() => {
    mixer.clipAction(animations.find((a) => a.name === plan.clip)!).reset().play()
  }, [mixer, animations, plan.clip])
  useFrame(() => {
    mixer.setTime(plan.t)
    g.current!.updateWorldMatrix(true, true)
    const c = palmWorld(rig.armR, 0.14, new THREE.Vector3())
    gripBall(rig.hands.R, c, 0.14, 1)
    setHand(rig.hands.L, 0.15, 0.6)
    ball.current!.position.copy(c)
  })
  return (
    <>
      <group ref={g} rotation-y={plan.yaw}>
        <primitive object={rig.root} />
      </group>
      <group ref={ball}>
        <BallMesh id="gold" radius={0.14} />
      </group>
    </>
  )
}

/** Coureur (Chat & Souris) ou Sauteur du Relais, sa corde dorée nouée à la taille. */
function Coureur({ plan, corde }: { plan: Plan; corde?: boolean }) {
  const rig = useChaseRig(plan.qui as ChaseCharId)
  const tube = useRef<THREE.Mesh>(null)
  const g = useRef<THREE.Group>(null)
  useEffect(() => {
    rig.actions[plan.clip as 'jump']?.reset().play()
  }, [rig, plan.clip])
  useFrame(() => {
    rig.mixer.setTime(plan.t)
    setHand(rig.hands.L, corde ? 0.1 : 0.55, 0.3)
    setHand(rig.hands.R, corde ? 0.1 : 0.55, 0.3)
    g.current!.updateWorldMatrix(true, true)
    if (!corde || !tube.current || tube.current.userData.fait === plan) return
    const b = rig.bones
    const w = b.legL.getWorldPosition(new THREE.Vector3()).add(b.legR.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5)
    const dos = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), plan.yaw)
    w.y += 0.12
    const a = w.clone().addScaledVector(dos, 0.13)
    const pts = [a, a.clone().addScaledVector(dos, 0.35).add(new THREE.Vector3(-0.05, -0.18, 0)), a.clone().add(new THREE.Vector3(-0.75, -0.42, -0.3)), a.clone().add(new THREE.Vector3(-1.3, 0.1, -0.2)), a.clone().add(new THREE.Vector3(-1.9, 0.9, -0.3))]
    tube.current.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.022, 10)
    tube.current.userData.fait = plan
  })
  return (
    <>
      <group ref={g} rotation-y={plan.yaw}>
        <primitive object={rig.root} />
      </group>
      {corde && (
        <mesh ref={tube}>
          <meshStandardMaterial color="#ffc53d" emissive="#ff9a1f" emissiveIntensity={1.1} roughness={0.5} />
        </mesh>
      )}
    </>
  )
}

const CUBES: { l: string; c: string; at: V3; r: V3; s: number }[] = [
  { l: 'A', c: '#ff4f7b', at: [-0.95, -0.75, 0.3], r: [0.18, 0.5, 0.1], s: 1.45 },
  { l: 'B', c: '#3fa9ff', at: [0.85, -0.95, 0.1], r: [0.12, -0.45, -0.12], s: 1.3 },
  { l: 'C', c: '#ffc53d', at: [0.35, 0.55, 0], r: [0.28, 0.35, 0.22], s: 1.2 },
  { l: 'D', c: '#4fdc8f', at: [-0.7, 1.6, -0.2], r: [0.1, 0.55, -0.28], s: 0.95 },
]
/** Police des lettres : chargée avant de les peindre. */
function Cubes() {
  const [pret, setPret] = useState(false)
  useEffect(() => void document.fonts.load("800 370px 'Nunito'").then(() => setPret(true)), [])
  return pret ? CUBES.map((c) => <Cube key={c.l} {...c} />) : null
}
function Cube({ l, c, at, r, s }: (typeof CUBES)[number]) {
  const map = useMemo(() => {
    const k = document.createElement('canvas')
    k.width = k.height = 512
    const x = k.getContext('2d')!
    x.fillStyle = '#fff'
    x.font = "800 370px 'Nunito'"
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(l, 256, 280)
    const t = new THREE.CanvasTexture(k)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [l])
  const faces: V3[] = [[0, 0, 0], [0, Math.PI / 2, 0], [0, -Math.PI / 2, 0], [-Math.PI / 2, 0, 0]]
  return (
    <group position={at} rotation={r} scale={s}>
      <RoundedBox args={[1, 1, 1]} radius={0.14} smoothness={6}>
        <meshPhysicalMaterial color={c} roughness={0.28} clearcoat={1} clearcoatRoughness={0.15} emissive={c} emissiveIntensity={0.18} />
      </RoundedBox>
      {faces.map((f, i) => (
        <group key={i} rotation={f}>
          <mesh position={[0, 0, 0.502]}>
            <planeGeometry args={[0.86, 0.86]} />
            <meshStandardMaterial map={map} transparent roughness={0.4} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Toutes les faces d'un paquet, pour les juger d'un coup d'œil. */
function Planche({ qui }: { qui: string }) {
  const faces = qui === 'rush' ? paquetRush().filter((c, i, l) => l.findIndex((x) => x.v === c.v && x.c === c.c) === i) : paquet52()
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(13, 1fr)', gap: 8, padding: 8, background: '#1c5a3c' }}>
      {faces.map((c) => (
        <Carte key={c.id} carte={c} paquet={qui as Paquet} />
      ))}
      <Carte dos={qui as Dos} />
    </div>
  )
}

export function DevCartes() {
  const q = new URLSearchParams(location.search)
  const qui = q.get('qui') ?? 'classique'
  return q.get('sujet') === 'dos' ? <DosCarte id={qui as Dos} /> : q.get('sujet') === 'paquet' ? <Planche qui={qui} /> : q.get('sujet') === 'cartes' ? <SujetCartes qui={qui} /> : <Sujet />
}

function Sujet() {
  const plan = useMemo(() => {
    const q = new URLSearchParams(location.search)
    const base = PLANS[(q.get('sujet') as EnScene) ?? 'boxe']
    const n = (k: 't' | 'yaw' | 'fov') => (q.has(k) ? Number(q.get(k)) : base[k])
    const v = (k: 'cam' | 'vers') => (q.has(k) ? (q.get(k)!.split(',').map(Number) as V3) : base[k])
    return { qui: q.get('qui') ?? base.qui, clip: q.get('clip') ?? base.clip, t: n('t'), yaw: n('yaw'), fov: n('fov'), cam: v('cam'), vers: v('vers') }
  }, [])
  const jeu = (new URLSearchParams(location.search).get('sujet') as EnScene) ?? 'boxe'
  useEffect(() => {
    for (const e of [document.documentElement, document.body, document.getElementById('root')!]) e.style.background = 'transparent'
  }, [])
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas dpr={2} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}>
        <Oeil plan={plan} />
        <Lumiere accent={jeu === 'figure' ? '#ffd08a' : gameOf(jeu).accent} />
        <Suspense fallback={null}>
          {jeu === 'boxe' ? (
            <Posed charId={plan.qui as CharacterId} pose={{ label: 'carte', state: 'move', t: 0, move: KITS[plan.qui as CharacterId].moves[plan.clip] ?? Object.values(KITS[plan.qui as CharacterId].moves)[Number(plan.clip) || 0], at: plan.t || undefined }} x={0} yaw={plan.yaw} bind={false} phase="hit" />
          ) : jeu === 'figure' ? (
            plan.qui in KITS && plan.qui !== 'zumbi' ? (
              <Posed charId={plan.qui as CharacterId} pose={{ label: 'figure', state: plan.clip ? 'move' : 'idle', t: plan.t, move: KITS[plan.qui as CharacterId].moves[plan.clip] }} x={0} yaw={plan.yaw} bind={false} phase={plan.clip ? 'hit' : null} />
            ) : (
              <Coureur plan={{ ...plan, clip: 'idle' }} />
            )
          ) : jeu === 'dodge' ? (
            <Lanceur plan={plan} />
          ) : jeu === 'quiz' ? (
            <Cubes />
          ) : (
            <>
              <Coureur plan={plan} corde={jeu === 'relais'} />
              {jeu === 'chase' && (
                <group position={[-0.62, 0.05, -0.75]}>
                  <Coureur plan={CHAT} />
                </group>
              )}
            </>
          )}
        </Suspense>
      </Canvas>
    </div>
  )
}
