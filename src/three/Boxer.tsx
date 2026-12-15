import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../game/SimContext'
import { RULES } from '../game/config'
import { CHARACTERS, PATIN_LOOK } from '../game/characters'
import type { Fighter } from '../game/sim'
import { makeFresnelMaterial, makeStarGeometry } from './materials'
import { makeBlobTexture } from './textures'
import { placeLabel, useDomLabels } from './domLabels'
import { BoxerModel, DASH_TAIL, animateRig, createBoxerMats, updateBoxerMats, useBoxerRig } from './boxer/BoxerModel'
import { ENTRANCE_WALK, evalDance, evalEntrance } from './boxer/showClips'
import { entrancePos, spotlightOf } from './spotlight'
import styles from './Boxer.module.css'

type G = THREE.Group

const damp = THREE.MathUtils.damp
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const GHOSTS = 6
/** Écart d'angle ramené à [-π, π]. */
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const walkPos = { x: 0, z: 0 }
/** Échelle visuelle du boxeur (le modèle est construit à ~1,75 m). */
export const BOXER_SCALE = 1.3

/** Boxeur sur le ring : modèle du personnage + animation pilotée par la simulation. */
export function Boxer({ idx }: { idx: number }) {
  const sim = useSim()
  const f0 = sim.fighters[idx]
  const character = CHARACTERS[f0.char]
  /** Patin d'entraînement : mannequin neutre sur le gabarit de Titan. */
  const look = f0.dummy ? PATIN_LOOK : character.look

  const root = useRef<G>(null)
  const follow = useRef<G>(null)
  const stars = useRef<G>(null)
  const halo = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const ghostRefs = useRef<(THREE.Mesh | null)[]>([])
  const dust = useRef<THREE.Mesh>(null)
  const rig = useBoxerRig()

  const mats = useMemo(() => createBoxerMats(look), [look])
  const fxMats = useMemo(
    () => ({
      halo: makeFresnelMaterial(f0.color, 0.9, 2.4),
      ghost: Array.from({ length: GHOSTS }, () => makeFresnelMaterial(character.accent, 0, 1.6)),
      star: new THREE.MeshStandardMaterial({ color: '#ffd54a', emissive: '#ffb800', emissiveIntensity: 3 }),
      ring: new THREE.MeshBasicMaterial({ color: new THREE.Color(f0.color).multiplyScalar(2.2), toneMapped: false, transparent: true }),
      // Poussière soulevée à la réception d'une esquive, teintée de la couleur du perso
      dust: new THREE.MeshBasicMaterial({ color: new THREE.Color(character.accent).lerp(new THREE.Color('#e8dcc4'), 0.45), transparent: true, depthWrite: false, opacity: 0 }),
    }),
    [f0, character],
  )
  const blob = useMemo(() => makeBlobTexture(), [])
  const [tag] = useDomLabels(1, styles.tag)
  useEffect(() => {
    tag.inner.textContent = f0.dummy ? 'PATIN' : `${f0.name} · ${character.name}`
    tag.inner.style.setProperty('--c', f0.color)
  }, [tag, f0, character])
  // Compteur de combo au-dessus du boxeur : « COMBO ×3 », puis le nom du combo sur le coup final
  const [comboTag] = useDomLabels(1, styles.combo)
  useEffect(() => {
    comboTag.inner.style.setProperty('--c', character.accent)
    return sim.on((e) => {
      if (e.type !== 'combo' || e.who !== idx) return
      const el = comboTag.inner
      el.replaceChildren()
      const count = document.createElement('span')
      count.textContent = `COMBO ×${e.count}`
      el.appendChild(count)
      if (e.name) {
        const name = document.createElement('b')
        name.textContent = `${e.name} !`
        el.appendChild(name)
      }
      el.dataset.big = e.name ? '1' : e.count >= 4 ? '1' : ''
      // Relance l'animation d'apparition à chaque touche
      el.classList.remove(styles.comboPop)
      void el.offsetWidth
      el.classList.add(styles.comboPop)
    })
  }, [sim, idx, comboTag, character])
  const tagPos = useMemo(() => new THREE.Vector3(), [])
  const starGeo = useMemo(() => makeStarGeometry(), [])

  const anim = useRef({
    ghosts: Array.from({ length: GHOSTS }, () => ({ x: 0, z: 0, r: 0, life: 0 })),
    ghostNext: 0,
    ghostTimer: 0,
    lastTag: '',
    yaw: f0.facing,
    /** Position précédente et vitesse lissée dans le repère du boxeur (jeu de jambes). */
    px: f0.x,
    pz: f0.z,
    vx: 0,
    vz: 0,
    /** Esquive : temps écoulé depuis son départ, direction dans le repère du boxeur, en cours ou non. */
    dashT: 99,
    dashLat: 0,
    dashFwd: 0,
    inDash: false,
    dustT: 0,
  })
  const camLocal = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const f: Fighter = sim.fighters[idx]
    const t = state.clock.elapsedTime
    const a = anim.current
    const r = root.current
    if (!r) return
    // Joueur parti en cours de match : il quitte le ring. Entrées : un boxeur n'apparaît qu'à sa présentation.
    const waiting = sim.phase === 'entrance' && idx > sim.entranceWho
    r.visible = !f.gone && !waiting
    // Pas d'étiquette pendant l'entrée, hors ring, au tapis (déjà « K.O. » sur la carte) ou sous un bandeau de manche
    const hideTag =
      sim.phase === 'entrance' || sim.phase === 'roundEnd' || sim.phase === 'matchEnd' || f.gone || f.state === 'ko' || f.state === 'down'
    if (hideTag) tag.wrap.style.visibility = 'hidden'
    if (f.gone || waiting) return

    const ko = f.state === 'ko'
    // Au tapis après un balayage : même chute qu'un K.O., puis il se relève
    const down = f.state === 'down'
    const winner = (sim.phase === 'roundEnd' && sim.roundWinner === idx) || (sim.phase === 'matchEnd' && sim.matchWinner === idx)

    // Entrée sur le ring ou victoire : le boxeur mis en avant se tourne vers la caméra et joue son clip
    const spot = spotlightOf(sim)
    const shown = spot?.idx === idx
    const entering = shown && spot.kind === 'entrance'
    const p = entering ? sim.entranceT / sim.entranceTime : 1
    const show = !shown ? null : entering ? evalEntrance(f.char, p) : evalDance(f.char, t)

    // Plan 1 de l'entrée : le boxeur arrive de l'extérieur du ring et marche jusqu'à sa place
    const walking = entering && p < ENTRANCE_WALK
    const w = walking ? entrancePos(f, p, walkPos) : f
    const wx = w.x
    const wz = w.z

    // Racine : position, orientation, chute K.O.
    r.position.x = wx
    r.position.z = wz
    let yawTarget = f.facing
    if (walking) yawTarget = Math.atan2(-f.x, -f.z)
    // Roulade capturée (Jin-Soo) : il roule dans le sens de son esquive, puis se retourne vers l'adversaire
    else if (look.mocap?.dash && rig.koMem.current.roll !== null && (f.dashX || f.dashZ)) yawTarget = Math.atan2(f.dashX, f.dashZ)
    else if (shown && r.parent) {
      r.parent.worldToLocal(camLocal.copy(state.camera.position))
      yawTarget = Math.atan2(camLocal.x - f.x, camLocal.z - f.z)
    }
    a.yaw += angleDiff(yawTarget, a.yaw) * (1 - Math.exp(-(shown ? 6 : 30) * dt))
    r.rotation.y = a.yaw
    // Modèle glTF : chute K.O. et chute du balayage capturées (animateRig), la racine reste debout ;
    // modèle procédural : la racine bascule
    const rootFall = !look.model && (ko || down)
    r.rotation.x = damp(r.rotation.x, rootFall ? -Math.PI / 2 + 0.06 : 0, ko ? 4.5 : 9, dt)
    const koProg = -r.rotation.x / (Math.PI / 2)
    r.position.y = 0.24 * BOXER_SCALE * koProg
    if (follow.current) follow.current.position.set(wx, 0, wz)

    // Vitesse réelle dans le repère du boxeur, en unités du modèle (le pied posé ne glisse pas)
    const unit = BOXER_SCALE * (rig.dims.current?.scale ?? look.scale)
    const ddx = (wx - a.px) / Math.max(dt, 1e-3)
    const ddz = (wz - a.pz) / Math.max(dt, 1e-3)
    a.px = wx
    a.pz = wz
    const cy = Math.cos(a.yaw)
    const sy = Math.sin(a.yaw)
    const kv = 1 - Math.exp(-12 * dt)
    a.vx += ((ddx * cy - ddz * sy) / unit - a.vx) * kv
    a.vz += ((ddx * sy + ddz * cy) / unit - a.vz) * kv

    // Esquive : direction figée au départ, avancement poursuivi après le dash pour la réception
    const dashDur = RULES.dash.duration / (sim.slowDash ? 0.7 : 1)
    if (f.state === 'dash') {
      if (!a.inDash) {
        a.inDash = true
        a.dashT = 0
        a.dashLat = f.dashX * cy - f.dashZ * sy
        a.dashFwd = f.dashX * sy + f.dashZ * cy
      }
    } else if (a.inDash) {
      a.inDash = false
      // Réception : la poussière se soulève là où il se pose
      a.dustT = 0.45
      if (dust.current) dust.current.position.set(wx, 0.03, wz)
    }
    a.dashT += dt
    const dashP = a.dashT / dashDur
    const dashing = f.state === 'dash' || (f.state === 'idle' && dashP < 1 + DASH_TAIL)

    animateRig(
      rig,
      {
        state: f.state,
        stateT: f.stateT,
        side: f.side,
        guard: f.guard,
        moving: walking ? 0.75 : f.moving,
        speedBuff: f.speed > 0,
        winner,
        seed: idx,
        char: f.char,
        move: f.state === 'move' && f.move ? { clip: f.move.clip, p: f.stateT / f.move.duration } : null,
        stunFor: f.stunFor,
        entrance: entering && !walking ? (p - ENTRANCE_WALK) / (1 - ENTRANCE_WALK) : undefined,
        show,
        vel: walking ? undefined : { x: a.vx, z: a.vz },
        dash: dashing && !show ? { lat: a.dashLat, fwd: a.dashFwd, p: f.state === 'dash' ? Math.min(dashP, 1) : dashP } : null,
        dummy: f0.dummy,
        sway: f.mods.sway ? f.swayT : undefined,
      },
      t,
      dt,
    )
    updateBoxerMats(mats, {
      flash: (f.flash / 0.16) * 1.6,
      power: f.power > 0,
      // Spéciale : les gants s'embrasent pendant l'armé, jusqu'à la touche
      charge: f.state === 'move' && f.move?.special ? clamp01(f.stateT / f.move.hits[0].at) * (f.hitIdx < f.move.hits.length ? 1 : 0.3) : 0,
      speedBuff: f.speed > 0,
      accent: character.accent,
      t,
    })

    // Anneau du joueur au sol
    if (ring.current) {
      ring.current.rotation.z += dt * 0.8
      fxMats.ring.opacity = ko ? 0.25 : 0.85 + Math.sin(t * 4 + idx) * 0.15
    }

    // Halo de garde
    if (halo.current) {
      const s = damp(halo.current.scale.x, f.guard ? 1 : 0, 18, dt)
      halo.current.scale.setScalar(Math.max(0.001, s))
      halo.current.visible = s > 0.02
      fxMats.halo.uniforms.uOpacity.value = 0.7 + Math.sin(t * 14) * 0.15
    }

    // Étoiles d'étourdissement
    if (stars.current) {
      stars.current.visible = f.state === 'stun'
      stars.current.rotation.y += dt * 4.5
    }

    // Images rémanentes (esquive, Bottes Éclair) à la couleur du perso
    a.ghostTimer -= dt
    const trailing = f.state === 'dash' || (f.speed > 0 && f.moving > 0.3)
    if (trailing && a.ghostTimer <= 0) {
      a.ghostTimer = f.state === 'dash' ? 0.025 : 0.07
      const g = a.ghosts[a.ghostNext]
      g.x = f.x
      g.z = f.z
      g.r = f.facing
      g.life = f.state === 'dash' ? 0.45 : 0.22
      a.ghostNext = (a.ghostNext + 1) % GHOSTS
    }
    a.ghosts.forEach((g, i) => {
      g.life = Math.max(0, g.life - dt)
      const m = ghostRefs.current[i]
      if (!m) return
      m.visible = g.life > 0
      m.position.set(g.x, 0.95 * BOXER_SCALE, g.z)
      m.rotation.y = g.r
      fxMats.ghost[i].uniforms.uOpacity.value = g.life * 2.2
    })

    // Poussière de réception : anneau qui s'étend et s'efface
    a.dustT = Math.max(0, a.dustT - dt)
    if (dust.current) {
      const k = 1 - a.dustT / 0.45
      dust.current.visible = a.dustT > 0
      dust.current.scale.setScalar(0.5 + k * 1.6)
      fxMats.dust.opacity = (1 - k) * 0.75
    }

    // Étiquette du pseudo
    if (follow.current) {
      tagPos.set(0, 2.35 * BOXER_SCALE * look.scale, 0)
      follow.current.localToWorld(tagPos)
      // Garde les pastilles sous les cartes HUD et au-dessus de la barre du bas
      const pad = { top: Math.min(200, state.size.height * 0.22), bottom: Math.min(120, state.size.height * 0.14) }
      if (!hideTag) placeLabel(tag.wrap, tagPos, state.camera, state.size.width, state.size.height, pad)
      tagPos.set(0, 2.82 * BOXER_SCALE * look.scale, 0)
      follow.current.localToWorld(tagPos)
      if (!hideTag) placeLabel(comboTag.wrap, tagPos, state.camera, state.size.width, state.size.height, pad)
    }
    if (hideTag) comboTag.wrap.style.visibility = 'hidden'
    const tagState = f.state === 'stun' ? 'stun' : f.hp <= RULES.dangerHp ? 'danger' : ''
    if (tagState !== a.lastTag) {
      a.lastTag = tagState
      tag.inner.dataset.state = tagState
    }
  })

  return (
    <>
      <group ref={root} scale={BOXER_SCALE}>
        <BoxerModel look={look} rig={rig} mats={mats} />
        <mesh ref={halo} position={[0, 1.0, 0.05]} material={fxMats.halo} visible={false}>
          <sphereGeometry args={[0.85, 32, 24]} />
        </mesh>
      </group>

      {/* Éléments qui suivent la position sans tourner */}
      <group ref={follow}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
          <planeGeometry args={[1.7, 1.7]} />
          <meshBasicMaterial map={blob} transparent depthWrite={false} />
        </mesh>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} material={fxMats.ring}>
          <ringGeometry args={[0.62, 0.7, 48, 1, 0, Math.PI * 1.7]} />
        </mesh>
        <group ref={stars} position={[0, 1.95 * BOXER_SCALE, 0]} scale={BOXER_SCALE} visible={false}>
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2
            return <mesh key={i} geometry={starGeo} material={fxMats.star} position={[Math.cos(a) * 0.3, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.3]} />
          })}
        </group>
      </group>

      <mesh ref={dust} rotation-x={-Math.PI / 2} material={fxMats.dust} visible={false}>
        <ringGeometry args={[0.35, 0.62, 40]} />
      </mesh>

      {/* Images rémanentes */}
      {fxMats.ghost.map((m, i) => (
        <mesh
          key={i}
          scale={BOXER_SCALE}
          ref={(el) => {
            ghostRefs.current[i] = el
          }}
          material={m}
          visible={false}
        >
          <capsuleGeometry args={[0.32, 0.9, 4, 12]} />
        </mesh>
      ))}
    </>
  )
}
