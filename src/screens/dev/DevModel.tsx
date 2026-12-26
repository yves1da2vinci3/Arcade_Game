/**
 * Outil de développement : galerie des poses d'un boxeur (/dev/model?c=titan&view=front).
 * ?moves=1 : tous les coups de son kit ; ?react=tete|corps|jambe|lourd : coup encaissé décomposé (&hside=L : en miroir) ;
 * ?react=grab|held : saisie décomposée (lanceur, victime) ; ?clip=nom&len=s&n=k : un clip du modèle en k instants ; ?combo=i : son combo n° i joué en boucle ; ?all=i : la pose n° i pour chaque perso.
 * Sert à contrôler la déformation d'un modèle riggé (épaules, coudes, genoux), et les modèles de bonus (?bonus=1).
 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera } from '@react-three/drei'
import * as THREE from 'three'
import { useSearchParams } from 'react-router-dom'
import { CHARACTERS, CHARACTER_IDS, isCharacterId, type CharacterId } from '../../game/boxe/characters'
import type { FighterState, HitZone, Side } from '../../game/boxe/sim'
import { RULES, type BonusType } from '../../game/boxe/config'
import { KITS, clipP, type MoveDef } from '../../game/boxe/kits'
import { BoxerModel, animateRig, createBoxerMats, useBoxerRig } from '../../three/boxe/boxer/BoxerModel'
import { BonusMesh } from '../../three/commun/bonusModels'
import { dancePeriod, ENTRANCE_WALK, evalDance, evalEntrance } from '../../three/boxe/boxer/showClips'
import { ENTRANCE_TIME } from '../../game/boxe/sim'

const BONUS_TYPES: BonusType[] = ['gold', 'drink', 'boots']

export type Pose = {
  label: string
  state: FighterState
  t: number
  guard?: boolean
  winner?: boolean
  side?: Side
  move?: MoveDef
  /** Combo joué en boucle, enchaîné comme en combat. */
  combo?: MoveDef[]
  show?: 'dance' | 'entrance'
  /** Instant figé du coup, en secondes (planche ?strip). */
  at?: number
  /** Autre GLB que celui du perso (?model=, rig livré par le Studio 3D). */
  model?: string
  /** Coup encaissé : zone (planche ?react). */
  zone?: HitZone
  /** Clip du modèle joué tel quel, figé à cet avancement (planche ?clip). */
  clip?: { name: string; p: number }
}

/** Instant de la dernière touche d'un coup. */
const lastHit = (m: MoveDef) => m.hits[m.hits.length - 1].at

/** Poses de base d'un perso : garde, ses deux coups de base et sa spéciale à l'impact, esquive, touché, K.O., victoire. */
function posesOf(c: CharacterId): Pose[] {
  const kit = KITS[c]
  const basic = (id: string, label: string): Pose => ({ label, state: 'move', t: 0, move: kit.moves[id] })
  return [
    { label: 'repos', state: 'idle', t: 0 },
    { label: 'garde', state: 'idle', t: 0, guard: true },
    basic(kit.L, `G : ${kit.moves[kit.L].name}`),
    basic(kit.R, `D : ${kit.moves[kit.R].name}`),
    basic(kit.special, kit.moves[kit.special].name),
    { label: 'esquive', state: 'dash', t: 0.1 },
    { label: 'touché', state: 'hit', t: 0.02 },
    { label: 'K.O.', state: 'ko', t: 1 },
    { label: 'victoire', state: 'idle', t: 0, winner: true },
  ]
}

/**
 * ?moves=1 : tous les coups du kit du perso. Avec &p=0..1 la phase est figée (&p=hit : chaque coup
 * à son instant d'impact), sinon ils bouclent.
 */
/** ?strip=i : le coup n° i du kit décomposé en 7 instants figés, de l'appel au retour en garde. */
function stripOf(c: CharacterId, i: number): Pose[] {
  const moves = Object.values(KITS[c].moves)
  const m = moves[i % moves.length]
  const hit = m.hits[0].at
  const end = lastHit(m)
  const times = [0, hit * 0.45, hit * 0.8, hit, (hit + end) / 2 + (end === hit ? (m.duration - hit) * 0.25 : 0), end + (m.duration - end) * 0.55, m.duration]
  return times.map((t, k) => ({ label: `${k === 3 ? m.name + ' · ' : ''}${t.toFixed(2)} s`, state: 'move', t: 0, move: m, at: t }))
}

/** ?react=… : réaction à un coup, ou saisie, en 8 instants figés. */
function reactOf(what: string, side: Side): Pose[] {
  const state: FighterState = what === 'grab' ? 'grab' : what === 'held' ? 'held' : 'hit'
  const len = state === 'grab' ? RULES.grab.end : state === 'held' ? RULES.grab.slam : 0.5
  return Array.from({ length: 8 }, (_, i) => ({ label: `${what} ${((i / 7) * len).toFixed(2)} s`, state, t: 0, at: (i / 7) * len, side, zone: what as HitZone }))
}

const movesOf = (c: CharacterId): Pose[] => Object.values(KITS[c].moves).map((m) => ({ label: m.name, state: 'move', t: 0, move: m }))

/** Os qui porte le coup, selon sa famille. */
const STRIKE_BONE: Record<MoveDef['kind'], string> = { punch: 'hand', kick: 'foot', sweep: 'foot', elbow: 'el', knee: 'knee', slash: 'el' }
const probe = new THREE.Vector3()

export function Posed({ charId, pose, x, yaw, bind, phase, measure }: { charId: keyof typeof CHARACTERS; pose: Pose; x: number; yaw: number; bind: boolean; phase: number | 'hit' | null; measure?: boolean }) {
  const base = CHARACTERS[charId]
  const character = useMemo(() => (pose.model ? { ...base, look: { ...base.look, model: pose.model } } : base), [base, pose.model])
  const rig = useBoxerRig()
  const mats = useMemo(() => createBoxerMats(character.look), [character])
  const g = useRef<THREE.Group>(null)
  const outer = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    if (bind) return // pose de liaison du modèle (aucune animation)
    let state = pose.state
    let stateT = pose.at ?? pose.t
    // ?show=dance|entrance : danse de victoire en boucle, ou entrée (boucle avec 0,6 s de pause) ; &p=0..1 fige
    let show = null
    let entrance: number | undefined
    if (pose.show === 'dance') show = evalDance(charId, phase !== null && phase !== 'hit' ? phase * dancePeriod(charId) : clock.elapsedTime)
    else if (pose.show === 'entrance') {
      const k = phase !== null && phase !== 'hit' ? phase : Math.min(1, (clock.elapsedTime % (ENTRANCE_TIME + 0.6)) / ENTRANCE_TIME)
      show = evalEntrance(charId, k)
      if (k >= ENTRANCE_WALK) entrance = (k - ENTRANCE_WALK) / (1 - ENTRANCE_WALK)
    }
    let move = pose.move
    if (pose.combo) {
      // Combo en boucle : chaque coup laisse la place au suivant peu après sa touche, 0,9 s de garde à la fin
      const spans = pose.combo.map((m, i) => (i < pose.combo!.length - 1 ? lastHit(m) + 0.1 : m.duration))
      let u = clock.elapsedTime % (spans.reduce((a, b) => a + b, 0) + 0.9)
      move = undefined
      state = 'idle'
      for (let i = 0; i < spans.length; i++) {
        if (u < spans[i]) {
          move = pose.combo[i]
          state = 'move'
          stateT = u
          break
        }
        u -= spans[i]
      }
    } else if (move) {
      // Coup en boucle (0,6 s de garde entre deux) ou figé à la phase demandée
      const d = move.duration
      stateT = pose.at !== undefined ? pose.at : phase === 'hit' ? lastHit(move) : phase !== null ? phase * d : clock.elapsedTime % (d + 0.6)
      if (stateT > d) state = 'idle'
    }
    animateRig(
      rig,
      {
        state,
        stateT,
        side: move?.side ?? pose.side ?? 'L',
        guard: !!pose.guard,
        moving: 0,
        speedBuff: false,
        // La danse portée par le modèle glTF (flare de Mantis) ne joue que pour un vainqueur
        winner: !!pose.winner || pose.show === 'dance',
        seed: 0,
        char: charId,
        move: state === 'move' && move ? { clip: move.clip, p: clipP(move, stateT) } : null,
        show,
        entrance,
        stunFor: 0.5,
        hitZone: pose.zone,
        hitSide: pose.side,
        // Esquive : signature du style tenue à mi-course, vers la gauche du perso
        dash: state === 'dash' ? { lat: 1, fwd: 0, p: 0.5 } : null,
        grabbing: state === 'grab',
        heldT: stateT,
      },
      0.3,
      phase !== null || pose.at !== undefined ? 0.05 : Math.min(dt, 0.05),
    )
    if (pose.clip) rig.clip.current = { name: pose.clip.name, key: 'dev', t: 0, w: 1, p: pose.clip.p, full: true }
    if (g.current && pose.state === 'ko') g.current.rotation.x = -Math.PI / 2.2
    // ?measure=1 : position de l'os qui frappe dans le repère du perso (x = sa gauche, z = devant lui), lue par les scripts
    if (measure && move && outer.current) {
      const at = (name: string) => {
        const b = outer.current!.getObjectByName(name)
        if (!b) return null
        outer.current!.worldToLocal(b.getWorldPosition(probe))
        return [probe.x, probe.y, probe.z].map((v) => Math.round(v * 100) / 100)
      }
      const w = window as unknown as { __measure?: Record<string, unknown> }
      ;(w.__measure ??= {})[pose.label] = { kind: move.kind, side: move.side, limb: at(STRIKE_BONE[move.kind] + move.side), head: at('head'), range: move.range, height: move.height }
    }
  })
  return (
    <group ref={outer} position={[x, 0, 0]} rotation-y={yaw}>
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
  const listOf = params.get('moves') ? movesOf : posesOf
  const strip = params.get('strip')
  const react = params.get('react')
  const clipName = params.get('clip')
  const list = clipName
    ? Array.from({ length: Number(params.get('n') ?? 8) }, (_, i): Pose => {
        const p = i / (Number(params.get('n') ?? 8) - 1)
        return { label: `${(p * Number(params.get('len') ?? 1)).toFixed(2)} s`, state: 'idle' as FighterState, t: 0, clip: { name: clipName, p } }
      })
    : react ? reactOf(react, params.get('hside') === 'L' ? 'L' : 'R') : strip !== null ? stripOf(charId, Number(strip)) : listOf(charId)
  const comboIdx = params.get('combo')
  const showKind = params.get('show') as 'dance' | 'entrance' | null
  /** ?all=i : la pose n° i de la liste pour chaque perso (comparer les gardes de style). */
  const all = params.get('all')
  const lineup = !!showKind || all !== null || params.get('combo') !== null
  // &chars=titan,nova : seulement ces persos dans la rangée (gros plans)
  const chars = params.get('chars')?.split(',') ?? CHARACTER_IDS
  let poses: Pose[] = showKind
    ? CHARACTER_IDS.filter((id) => chars.includes(id)).map((id) => ({ label: id, state: 'idle' as FighterState, t: 0, show: showKind }))
    : all !== null
      ? CHARACTER_IDS.map((id) => ({ ...listOf(id)[Number(all)], label: id }))
      : comboIdx !== null
        ? CHARACTER_IDS.filter((id) => chars.includes(id)).map((id) => {
            const kit = KITS[id]
            const combo = kit.combos[Number(comboIdx) % kit.combos.length]
            return { label: id, state: 'idle' as FighterState, t: 0, combo: combo.moves.map((m) => kit.moves[m]) }
          })
      : only
      ? list.filter((_, i) => only.includes(i))
      : list
  // ?model=/models/pilot/zumbi.glb : GLB livré par le Studio 3D à la place de celui du perso ;
  // &compare=1 : chaque pose deux fois, modèle du jeu puis modèle livré, côte à côte
  const model = params.get('model')
  if (model) {
    const url = `${import.meta.env.BASE_URL}${model.replace(/^\//, '')}`
    poses = params.get('compare')
      ? poses.flatMap((q) => [{ ...q, label: `${q.label} · jeu` }, { ...q, label: `${q.label} · studio`, model: url }])
      : poses.map((q) => ({ ...q, model: url }))
  }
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
            <Posed key={p.label} charId={lineup ? (p.label.split(' · ')[0] as CharacterId) : charId} pose={p} x={(i - (poses.length - 1) / 2) * 1.55} yaw={yaw} bind={!!params.get('bind')} phase={phase} measure={!!params.get('measure')} />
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
