import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { WarmGate, WarmUp, useWarmGate } from '../commun/WarmUp'
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type ChromaticAberrationEffect } from 'postprocessing'
import * as THREE from 'three'
import { applyCine } from '../commun/cine'
import type { BoxeArenaId } from '../../game/boxe/arenas'
import { SimContext, useSim } from '../../game/boxe/SimContext'
import { MATCH_END_TIME, ROUND_END_TIME, type BoxingSim } from '../../game/boxe/sim'
import { RING_ROT } from '../../game/boxe/config'
import { CHARACTERS, PATIN_LOOK } from '../../game/boxe/characters'
import { Ring } from './Ring'
import { Boxer } from './Boxer'
import { PowerUp } from './PowerUp'
import { HitFx } from './HitFx'
import { SCENES } from './scenes'
import type { ArenaFx, ArenaScene } from './theme'
import { bodyShifts, ENTRANCE_CLOSE_END, entrancePos, entranceShot, headDrops, ringToWorld, spotlightOf } from './spotlight'

import { ENTRANCE_WALK } from './boxer/showClips'

/** Descente maximale de la caméra qui suit la tête du boxeur mis en avant (m). */
const DROP_MAX = 0.75
/** Écart du buste (m) que la caméra de l'entrée ignore : elle ne suit que les grands déplacements du corps (acrobaties). */
const SHIFT_DEAD = 0.25

const CAM_POS = new THREE.Vector3(0, 10.2, 12.4)
const LOOK_AT = new THREE.Vector3(0, -0.2, 0.6)

/** Cadrage du combat : distance de la caméra (m) et plongée (rad) du plus serré au plus large. */
const FRAME = {
  /** Duel : près des boxeurs, presque à leur hauteur. */
  duel: { near: 7.4, far: 14.2, low: 0.5, high: 0.7 },
  /** 3 boxeurs et plus : plan large, resserré seulement si le groupe est ramassé. */
  melee: { near: 11.5, far: 15.8, low: 0.62, high: 0.72 },
}
/** Poursuite du lanceur d'une spéciale : au-dessus de lui, côté caméra. */
const SPOT_AT = new THREE.Vector3(0.8, 3, 2.4)
/** Plan large d'ouverture de manche : il s'arrête quand il reste ce temps avant le gong (s), le temps de descendre. */
const WIDE_UNTIL = 1.2
/** Demi-angle de vue vertical (focale de 40°). */
const TAN_V = Math.tan((20 * Math.PI) / 180)

function SimDriver() {
  const sim = useSim()
  const gate = useWarmGate()
  // Arrêtée tant que l'arène se prépare (rideau, WarmUp.tsx)
  useFrame((_, dt) => gate.current && sim.step(dt), -1)
  return null
}

/** Plan de combat : position et point visé (repère monde) pour cadrer les boxeurs debout et le bonus au sol. */
function frameFight(sim: BoxingSim, aspect: number, t: number, pos: THREE.Vector3, look: THREE.Vector3, tmp: THREE.Vector3) {
  let n = 0
  let x0 = 99
  let x1 = -99
  let z0 = 99
  let z1 = -99
  const add = (x: number, z: number) => {
    ringToWorld(x, 0, z, tmp)
    x0 = Math.min(x0, tmp.x)
    x1 = Math.max(x1, tmp.x)
    z0 = Math.min(z0, tmp.z)
    z1 = Math.max(z1, tmp.z)
  }
  // À deux, celui qui tombe reste dans le cadre jusqu'à la fin de la manche
  const duo = sim.fighters.filter((f) => !f.gone).length === 2
  for (const f of sim.fighters) {
    if (f.gone || (f.state === 'ko' && !duo)) continue
    n++
    add(f.x, f.z)
  }
  if (n < 2) {
    pos.copy(CAM_POS)
    look.copy(LOOK_AT)
    return
  }
  if (sim.bonus) add(sim.bonus.x, sim.bonus.z)
  const F = n === 2 ? FRAME.duel : FRAME.melee
  const pitch0 = (F.low + F.high) / 2
  // Largeur : écart des boxeurs plus une marge ; hauteur : profondeur vue en plongée, corps et bandeau du haut
  const needW = (x1 - x0 + 3.6) / (2 * TAN_V * aspect)
  const needH = ((z1 - z0) * Math.sin(pitch0) + 4.6) / (2 * TAN_V)
  const d = THREE.MathUtils.clamp(Math.max(needW, needH), F.near, F.far)
  const k = (d - F.near) / (F.far - F.near)
  // Duel dans l'axe de la caméra : un peu plus de hauteur, pour que le boxeur de devant ne cache pas l'autre
  const inLine = n === 2 ? THREE.MathUtils.clamp(1 - (x1 - x0) / 1.4, 0, 1) : 0
  const pitch = F.low + (F.high - F.low) * k + 0.15 * inLine
  // Le point visé passe au-dessus des têtes quand le plan est serré : les cartes du haut ne cachent personne
  look.set((x0 + x1) / 2, 1.55 - 1.5 * k, (z0 + z1) / 2 + 0.3 * k)
  pos.set(look.x + Math.sin(t * 0.13) * 0.35, look.y + Math.sin(pitch) * d + Math.sin(t * 0.21) * 0.12, look.z + Math.cos(pitch) * d)
}

/**
 * Caméra : elle cadre les boxeurs debout et se rapproche quand ils sont proches (jamais de rotation autour du
 * ring : le joystick ne correspondrait plus). Légère dérive, tremblements sur les gros coups, petit zoom vers
 * l'impact, plongée sur le lanceur d'une spéciale. Entrées façon arcade en 3 plans coupés net (arrivée en
 * contre-plongée, gros plan sur le visage en lent travelling pendant la réplique, pose signature en pied) ;
 * chaque manche s'ouvre sur un plan large de l'arène ; victoire en plan large, puis rapproché, puis travelling circulaire autour du boxeur qui danse.
 */
function CameraRig({ fx, wide }: { fx: ArenaFx; wide: ArenaScene['wide'] }) {
  const sim = useSim()
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const st = useMemo(
    () => ({
      pos: CAM_POS.clone(),
      look: LOOK_AT.clone(),
      target: new THREE.Vector3(),
      tmp: new THREE.Vector3(),
      tmp2: new THREE.Vector3(),
      want: new THREE.Vector3(),
      wantLook: new THREE.Vector3(),
      walk: { x: 0, z: 0 },
      /** Plan en cours (entrée : boxeur × plan) : un changement de plan coupe net, sans glissement. */
      shot: '',
      fov: 40,
      /** Descente lissée de la tête du boxeur mis en avant (perso à genoux) : les plans d'entrée et de victoire la suivent. */
      drop: 0,
      /** Écart lissé du buste du boxeur présenté (macaco de Zumbi) : les plans de l'entrée le gardent dans le cadre. */
      shift: new THREE.Vector3(),
    }),
    [],
  )
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    fx.shake = Math.max(0, fx.shake - dt * 2.2)
    fx.punch = Math.max(0, fx.punch - dt * 3.2)
    const s = fx.shake * fx.shake

    // Plan de combat par défaut
    let wantPos = st.want
    let wantLook = st.wantLook
    let lam = 3
    let shotFov = 40
    let shot = ''
    frameFight(sim, camera.aspect, t, st.want, st.wantLook, st.tmp)
    const spot = spotlightOf(sim)
    // Tête du boxeur mis en avant : une garde basse (≤ 15 cm) ne bouge pas la caméra, un genou au sol la descend.
    // Bornée à la hauteur d'un salut à genoux : une acrobatie tête en bas (macaco de Zumbi) ne fait pas plonger la caméra
    st.drop = THREE.MathUtils.damp(st.drop, spot ? THREE.MathUtils.clamp((headDrops[spot.idx] ?? 0) - 0.15, 0, DROP_MAX) : 0, 6, dt)
    const d = st.drop
    // Lancement d'une spéciale : la caméra fond sur le lanceur, puis revient d'elle-même au plan de combat
    const casting = sim.superT > 0 && sim.phase === 'fight' ? sim.fighters[sim.superWho] : null
    fx.dim = THREE.MathUtils.damp(fx.dim, casting ? 1 : 0, casting ? 22 : 6, dt)
    if (casting) {
      ringToWorld(casting.x, 0, casting.z, st.target)
      // Au-delà de 2 boxeurs l'arrêt est plus court : simple rapprochement
      const near = sim.fighters.filter((f) => !f.gone && f.state !== 'ko').length <= 2 ? 0.8 : 0.4
      st.tmp.set(st.target.x, 2.5, st.target.z + 4.8)
      st.want.lerp(st.tmp, near)
      st.wantLook.lerp(st.tmp.set(st.target.x, 1.35, st.target.z), near)
      lam = 13
    } else if (fx.dim > 0.02) lam = 6
    if (spot?.kind === 'entrance') {
      const f = sim.fighters[spot.idx]
      const p = sim.entranceT / sim.entranceTime
      const k = entranceShot(p)
      shot = `${spot.idx}:${k}`
      const at = entrancePos(f, p, st.walk)
      ringToWorld(at.x, 0, at.z, st.target)
      const T = st.target
      // Corps déplacé par le clip (au-delà de SHIFT_DEAD) : le cadre le suit
      const b = bodyShifts[spot.idx]
      const l = b ? Math.hypot(b.x, b.z) : 0
      st.tmp.set(0, 0, 0)
      if (b && l > SHIFT_DEAD) st.tmp.set(b.x, 0, b.z).multiplyScalar((l - SHIFT_DEAD) / l)
      st.shift.lerp(st.tmp, 1 - Math.exp(-6 * dt))
      T.add(st.shift)
      if (k === 0) {
        // Arrivée : caméra basse dans le ring, devant le boxeur et de côté, qui le regarde arriver d'en bas
        const q = p / ENTRANCE_WALK
        const len = Math.hypot(f.x, f.z) || 1
        const ix = -f.x / len
        const iz = -f.z / len
        const dist = 2.9 - q * 0.5
        ringToWorld(at.x + ix * dist - iz * 1.1, 0.42, at.z + iz * dist + ix * 1.1, st.want)
        wantPos = st.want
        wantLook = st.wantLook.set(T.x, 1.95, T.z)
        lam = 8
        shotFov = 40
      } else {
        // Plans 2 et 3 filmés depuis l'intérieur du ring (côté centre), pour ne pas avoir les cordes devant.
        // `a` : angle de la caméra autour du boxeur, 0 = direction du centre du ring (repère monde).
        ringToWorld(-f.x, 0, -f.z, st.tmp2)
        const base = Math.atan2(st.tmp2.x, st.tmp2.z)
        if (k === 1) {
          // Gros plan : visage dans le tiers droit, lent travelling circulaire pendant la réplique
          const q = (p - ENTRANCE_WALK) / (ENTRANCE_CLOSE_END - ENTRANCE_WALK)
          const a = base - 0.42 + q * 0.5
          const r = 2.5 - q * 0.25
          wantPos = st.want.set(T.x + Math.sin(a) * r, 2.15 - d, T.z + Math.cos(a) * r)
          wantLook = st.wantLook.set(T.x - Math.cos(a) * 0.42, 2.0 - d, T.z + Math.sin(a) * 0.42)
          shotFov = 30
        } else {
          // Pose signature en pied, légère contre-plongée, lente poussée ; le boxeur dans le tiers droit
          const q = (p - ENTRANCE_CLOSE_END) / (1 - ENTRANCE_CLOSE_END)
          const a = base + 0.12
          // À genoux : visée au milieu du corps plus bas (genoux au sol dans le cadre), caméra un peu plus près
          const r = 4.4 - q * 0.5 - d * 0.4
          wantPos = st.want.set(T.x + Math.sin(a) * r, Math.max(0.6, 1.2 - d * 0.4), T.z + Math.cos(a) * r)
          wantLook = st.wantLook.set(T.x - Math.cos(a) * 0.95, 1.45 - d, T.z + Math.sin(a) * 0.95)
          shotFov = 38
        }
        lam = 20
      }
    } else if (spot) {
      const f = sim.fighters[spot.idx]
      ringToWorld(f.x, 0, f.z, st.target)
      const T = st.target
      // Victoire : plan large court, puis rapproché. Le boxeur reste dans le tiers droit, à côté du bandeau.
      const total = sim.phase === 'matchEnd' ? MATCH_END_TIME : ROUND_END_TIME
      const e = total - sim.phaseT
      const a = e < 1.6 ? -0.15 : -0.15 + (e - 1.6) * 0.35
      // À genoux (salut de victoire) : caméra plus basse et plus près, visée au corps descendu
      const r = (e < 0.9 ? 6.6 : 4.1) - d * 0.8
      wantPos = st.want.set(T.x + Math.sin(a) * r - 0.6, (e < 0.9 ? 3.2 : 2.3) - d * 0.6, T.z + Math.cos(a) * r)
      wantLook = st.wantLook.set(T.x - Math.cos(a) * (e < 0.9 ? 1.3 : 0.9), (e < 0.9 ? 1.5 : 1.55) - d * 0.6, T.z + Math.sin(a) * 0.9)
      lam = 3.2
    }
    // Ouverture de manche : toute l'arène, en légère poussée, puis descente vers le ring avant le gong
    const open = sim.phase === 'intro' && sim.phaseT > Math.min(WIDE_UNTIL, sim.training ? 0.8 : 9)
    if (open) {
      shot = `manche:${sim.round}`
      wantPos = st.want.set(...wide.pos)
      wantLook = st.wantLook.set(...wide.look)
      wantPos.lerp(wantLook, Math.max(0, 2.6 - sim.phaseT) * 0.025)
      shotFov = wide.fov
      lam = 6
    } else if (sim.phase === 'intro') lam = 4.6
    fx.wide = open ? 1 : Math.max(0, fx.wide - dt * 1.4)
    // Coupe franche à chaque changement de plan d'entrée, et au plan large
    if (shot && shot !== st.shot) {
      st.pos.copy(wantPos)
      st.look.copy(wantLook)
      st.fov = shotFov
    }
    st.shot = shot
    st.fov = THREE.MathUtils.damp(st.fov, shotFov, 3, dt)
    st.pos.x = THREE.MathUtils.damp(st.pos.x, wantPos.x, lam, dt)
    st.pos.y = THREE.MathUtils.damp(st.pos.y, wantPos.y, lam, dt)
    st.pos.z = THREE.MathUtils.damp(st.pos.z, wantPos.z, lam, dt)
    st.look.x = THREE.MathUtils.damp(st.look.x, wantLook.x, lam, dt)
    st.look.y = THREE.MathUtils.damp(st.look.y, wantLook.y, lam, dt)
    st.look.z = THREE.MathUtils.damp(st.look.z, wantLook.z, lam, dt)

    // Impact : la caméra plonge brièvement vers le point touché
    const p = fx.punch * fx.punch
    camera.position.set(
      st.pos.x + (fx.focus.x - st.pos.x) * p * 0.16 + (Math.random() - 0.5) * s * 0.9,
      st.pos.y + (fx.focus.y - st.pos.y) * p * 0.16 + (Math.random() - 0.5) * s * 0.6,
      st.pos.z + (fx.focus.z - st.pos.z) * p * 0.16,
    )
    camera.lookAt(st.look.x + (fx.focus.x - st.look.x) * p * 0.3, st.look.y + (fx.focus.y - st.look.y) * p * 0.3, st.look.z + (fx.focus.z - st.look.z) * p * 0.3)
    const fov = st.fov - 5 * p
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    applyCine(camera)
  })
  return null
}

function Effects({ fx, bloom, vignette }: { fx: ArenaFx; bloom: number; vignette: number }) {
  const ca = useRef<ChromaticAberrationEffect>(null)
  const offset = useMemo(() => new THREE.Vector2(0.0004, 0.0004), [])
  useFrame((_, dt) => {
    fx.aberr = Math.max(0, fx.aberr - dt * 0.03)
    const v = 0.0004 + fx.aberr
    offset.set(v, v * 0.6)
    if (ca.current) ca.current.offset = offset
  })
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={bloom} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.75} />
      <ChromaticAberration ref={ca} offset={offset} radialModulation={false} modulationOffset={0} />
      <Vignette offset={0.25} darkness={vignette} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

/** Lancement d'une spéciale : la salle s'éteint (`Dim`, dans chaque décor), une poursuite éclaire le lanceur. */
function SpecialSpot({ fx, envIntensity }: { fx: ArenaFx; envIntensity: number }) {
  const scene = useThree((s) => s.scene)
  const sim = useSim()
  const spot = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const caster = sim.fighters[sim.superWho]
    if (spot.current) {
      spot.current.intensity = caster ? 55 * fx.dim : 0
      if (caster) ringToWorld(caster.x, 0, caster.z, spot.current.position).add(SPOT_AT)
    }
    scene.environmentIntensity = envIntensity * (1 - 0.78 * fx.dim)
  })
  return <pointLight ref={spot} intensity={0} distance={7} color="#fff3e0" />
}

function Scene({ fx, def }: { fx: ArenaFx; def: ArenaScene }) {
  const sim = useSim()
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'hit') {
          const chained = e.combo >= 2
          fx.shake = Math.max(fx.shake, e.blocked ? 0.15 : e.shake !== undefined ? e.shake : e.strong ? 0.75 : chained ? 0.42 : 0.28)
          if (e.perfect) fx.shake = Math.max(fx.shake, 0.3)
          if ((e.strong || chained) && !e.blocked) {
            fx.aberr = e.strong ? 0.0035 : 0.0025
            fx.punch = 1
            ringToWorld(e.x, e.y, e.z, fx.focus)
          }
        } else if (e.type === 'ropes') {
          fx.shake = Math.max(fx.shake, 0.6)
        } else if (e.type === 'ko') {
          fx.shake = 1
          fx.aberr = 0.007
        }
      }),
    [sim, fx],
  )

  return (
    <>
      <SimDriver />
      <CameraRig fx={fx} wide={def.wide} />
      <SpecialSpot fx={fx} envIntensity={def.envIntensity} />
      <def.Env fx={fx} />
      <group rotation-y={RING_ROT}>
        <Ring theme={def.ring} />
        <PowerUp />
        {sim.fighters.map((f) => (
          <Boxer key={f.idx} idx={f.idx} />
        ))}
        <HitFx />
      </group>
      <Effects fx={fx} bloom={def.bloom} vignette={def.vignette} />
    </>
  )
}

/** Suspend tant que ces modèles ne sont pas chargés. */
function Cast({ models }: { models: string[] }) {
  useGLTF(models)
  return null
}

/** Modèles des boxeurs du match : la scène attend qu'ils soient tous là, le rideau ne se lève jamais sur un ring vide. */
const modelsOf = (sim: BoxingSim) => [...new Set(sim.fighters.map((f) => (f.dummy ? PATIN_LOOK : CHARACTERS[f.char].look).model))].filter((m): m is string => !!m)

export function Arena({ sim, arena, onReady }: { sim: BoxingSim; arena: BoxeArenaId; onReady?: () => void }) {
  const fx = useMemo<ArenaFx>(() => ({ shake: 0, aberr: 0, punch: 0, focus: new THREE.Vector3(), dim: 0, wide: 0 }), [])
  const gate = useRef(false)
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: CAM_POS.toArray(), fov: 40, near: 0.1, far: 260 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
    >
      <SimContext.Provider value={sim}>
        <WarmGate.Provider value={gate}>
          <Suspense fallback={null}>
            <Cast models={modelsOf(sim)} />
            <Scene key={arena} fx={fx} def={SCENES[arena]} />
            <WarmUp onReady={onReady} />
          </Suspense>
        </WarmGate.Provider>
      </SimContext.Provider>
    </Canvas>
  )
}
