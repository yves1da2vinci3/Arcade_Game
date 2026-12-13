/**
 * Outil de développement : galerie des poses d'un boxeur (/dev/model?c=titan&view=front).
 * Sert à contrôler la déformation d'un modèle riggé (épaules, coudes, genoux), et les modèles de bonus (?bonus=1).
 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera } from '@react-three/drei'
import * as THREE from 'three'
import { useSearchParams } from 'react-router-dom'
import { CHARACTERS, CHARACTER_IDS, isCharacterId, type CharacterId } from '../../game/characters'
import type { FighterState, Side } from '../../game/sim'
import { RULES, STRIKES, type BonusType, type StrikeId } from '../../game/config'
import { BoxerModel, animateRig, createBoxerMats, useBoxerRig } from '../../three/boxer/BoxerModel'
import { BonusMesh } from '../../three/bonusModels'
import { dancePeriod, evalDance, evalEntrance } from '../../three/boxer/showClips'
import { ENTRANCE_TIME } from '../../game/sim'

const BONUS_TYPES: BonusType[] = ['gold', 'drink', 'boots']

type Pose = { label: string; state: FighterState; t: number; guard?: boolean; winner?: boolean; side?: Side; strike?: StrikeId; show?: 'dance' | 'entrance' }

const POSES: Pose[] = [
  { label: 'repos', state: 'idle', t: 0 },
  { label: 'garde', state: 'idle', t: 0, guard: true },
  { label: 'jab G', state: 'jab', t: RULES.jab.duration / 2, side: 'L' },
  { label: 'charge D', state: 'charge', t: RULES.uppercut.chargeTime, side: 'R' },
  { label: 'uppercut D', state: 'uppercut', t: RULES.uppercut.duration * 0.4, side: 'R' },
  { label: 'touché', state: 'hit', t: 0.02 },
  { label: 'K.O.', state: 'ko', t: 1 },
  { label: 'victoire', state: 'idle', t: 0, winner: true },
]

/**
 * ?moves=1 : les coups spéciaux, côté droit. Avec &p=0..1 la phase est figée (&p=hit : chaque coup
 * à son instant d'impact), sinon ils bouclent.
 */
const MOVES: Pose[] = (Object.keys(STRIKES) as StrikeId[]).map((id) => ({ label: id, state: 'strike', t: 0, side: 'R', strike: id }))

function Posed({ charId, pose, x, yaw, bind, phase }: { charId: keyof typeof CHARACTERS; pose: Pose; x: number; yaw: number; bind: boolean; phase: number | 'hit' | null }) {
  const character = CHARACTERS[charId]
  const rig = useBoxerRig()
  const mats = useMemo(() => createBoxerMats(character.look), [character])
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    if (bind) return // pose de liaison du modèle (aucune animation)
    let state = pose.state
    let stateT = pose.t
    // ?show=dance|entrance : danse de victoire en boucle, ou entrée (boucle avec 0,6 s de pause) ; &p=0..1 fige
    let show = null
    if (pose.show === 'dance') show = evalDance(charId, phase !== null && phase !== 'hit' ? phase * dancePeriod(charId) : clock.elapsedTime)
    else if (pose.show === 'entrance') {
      const k = phase !== null && phase !== 'hit' ? phase : Math.min(1, (clock.elapsedTime % (ENTRANCE_TIME + 0.6)) / ENTRANCE_TIME)
      show = evalEntrance(charId, k)
    }
    if (pose.strike) {
      // Coup en boucle (0,6 s de garde entre deux) ou figé à la phase demandée
      const d = STRIKES[pose.strike].duration
      stateT = phase === 'hit' ? STRIKES[pose.strike].hitAt : phase !== null ? phase * d : clock.elapsedTime % (d + 0.6)
      if (stateT > d) state = 'idle'
    }
    animateRig(
      rig,
      { state, stateT, side: pose.side ?? 'L', guard: !!pose.guard, moving: 0, speedBuff: false, winner: !!pose.winner, seed: 0, char: charId, strike: pose.strike, show },
      0.3,
      phase !== null ? 0.05 : Math.min(dt, 0.05),
    )
    if (g.current && pose.state === 'ko') g.current.rotation.x = -Math.PI / 2.2
  })
  return (
    <group position={[x, 0, 0]} rotation-y={yaw}>
      <group ref={g}>
        <BoxerModel look={character.look} rig={rig} mats={mats} />
      </group>
    </group>
  )
}

/** ?cam=ring : caméra haute et inclinée comme celle du ring, pour juger la lisibilité des gardes vues de haut. */
function RingAngle() {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    camera.position.set(0, 9.2, 11)
    camera.lookAt(0, 0.9, 0)
    camera.updateMatrixWorld()
  }, [camera])
  return null
}

/** ?clay=1 : remplace les matériaux par de l'argile grise, pour juger la sculpture seule. */
function Clay() {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const clay = new THREE.MeshStandardMaterial({ color: '#b9b4ae', roughness: 0.7 })
    const id = window.setInterval(() => scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && ((o as THREE.Mesh).material = clay)), 300)
    return () => window.clearInterval(id)
  }, [scene])
  return null
}

export function DevModel() {
  const [params] = useSearchParams()
  const c = params.get('c') ?? 'titan'
  const charId = isCharacterId(c) ? c : 'titan'
  const view = params.get('view') ?? 'front'
  const only = params.get('only')?.split(',').map(Number)
  const list = params.get('moves') ? MOVES : POSES
  const showKind = params.get('show') as 'dance' | 'entrance' | null
  /** ?all=i : la pose n° i de la liste pour chaque perso (comparer les gardes de style). */
  const all = params.get('all')
  const lineup = !!showKind || all !== null
  const poses = showKind
    ? CHARACTER_IDS.map((id) => ({ label: id, state: 'idle' as FighterState, t: 0, show: showKind }))
    : all !== null
      ? CHARACTER_IDS.map((id) => ({ ...list[Number(all)], label: id }))
      : only
      ? list.filter((_, i) => only.includes(i))
      : list
  const p = params.get('p')
  const phase = p === 'hit' ? 'hit' : p !== null ? Number(p) : null
  const zoom = Number(params.get('zoom') ?? 95)
  /** ?bonus=1 : les 3 modèles de bonus à la place des poses. */
  const bonus = !!params.get('bonus')
  const yaw = params.get('yaw') ? Number(params.get('yaw')) : view === 'side' ? Math.PI / 2 : view === 'back' ? Math.PI : view === 'three' ? 0.6 : 0
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#2a2238' }}>
      <Canvas shadows dpr={1}>
        <OrthographicCamera makeDefault position={[0, Number(params.get('y') ?? 1.1), 10]} zoom={zoom} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[2, 4, 5]} intensity={2.4} />
        <hemisphereLight args={['#ffffff', '#443355', 0.6]} />
        {params.get('clay') && <Clay />}
        {params.get('cam') === 'ring' && <RingAngle />}
        {bonus ? (
          <Suspense fallback={null}>
            {BONUS_TYPES.map((b, i) => (
              <group key={b} position={[(i - 1) * 1.55, 1.1, 0]} rotation-y={yaw}>
                <BonusMesh type={b} size={1.2} />
              </group>
            ))}
          </Suspense>
        ) : (
          poses.map((p, i) => (
            <Posed key={p.label} charId={lineup ? (p.label as CharacterId) : charId} pose={p} x={(i - (poses.length - 1) / 2) * 1.55} yaw={yaw} bind={!!params.get('bind')} phase={phase} />
          ))
        )}
      </Canvas>
      <div style={{ position: 'fixed', bottom: 8, left: 0, right: 0, display: 'flex', justifyContent: 'space-around', color: '#fff', font: '14px sans-serif' }}>
        {(bonus ? BONUS_TYPES : poses.map((p) => p.label)).map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  )
}
