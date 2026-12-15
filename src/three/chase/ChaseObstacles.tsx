/**
 * Obstacles d'une arène de Chat & Souris, habillés selon leur `skin` (caisse, plinthe, conteneur…), et portique
 * central (truss carré, corde, tapis). Les boîtes de collision restent celles de la simulation (arena.ts).
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { alongX, LOW_BAR_H, RIG_H, RIG_HALF, SWING_H, type Obstacle } from '../../game/chase/arena'
import type { ChaseSim } from '../../game/chase/sim'
import { drawConcrete, drawCorrugated, drawHazard, drawPlanks, grain, useTex } from './envKit'

/** Teintes propres à une arène. */
export interface ObstaclePalette {
  plinth: string
  plinthTop: string
  wood: string
  steel: string
  rail: string
  truss: string
  mat: string
  rope: string
}

const YELLOW = '#ffd21f'

function useHazard(rx: number, ry: number) {
  return useTex(64, drawHazard, [rx, ry], [rx, ry])
}

function Crate({ o, wood }: { o: Obstacle; wood: string }) {
  const tex = useTex(
    256,
    (g, s) => {
      drawPlanks(wood, 5)(g, s)
      g.strokeStyle = 'rgba(40,24,10,0.85)'
      g.lineWidth = 18
      g.strokeRect(9, 9, s - 18, s - 18)
      g.beginPath()
      g.moveTo(16, 16)
      g.lineTo(s - 16, s - 16)
      g.stroke()
    },
    [1, 1],
    [wood],
  )
  return (
    <mesh position={[o.x, o.h / 2, o.z]} castShadow receiveShadow>
      <boxGeometry args={[o.hw * 2, o.h, o.hd * 2]} />
      <meshStandardMaterial map={tex} roughness={0.85} />
    </mesh>
  )
}

/** Plinthe de gym : tronc de pyramide, dessus rembourré. */
function Plinth({ o, pal }: { o: Obstacle; pal: ObstaclePalette }) {
  return (
    <group position={[o.x, 0, o.z]} scale={[o.hw * 2, 1, o.hd * 2]}>
      <mesh position-y={o.h / 2 - 0.05} rotation-y={Math.PI / 4} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.74, o.h - 0.1, 4]} />
        <meshStandardMaterial color={pal.plinth} roughness={0.75} flatShading />
      </mesh>
      <mesh position-y={o.h - 0.05} rotation-y={Math.PI / 4} castShadow>
        <cylinderGeometry args={[0.6, 0.62, 0.1, 4]} />
        <meshStandardMaterial color={pal.plinthTop} roughness={0.6} flatShading />
      </mesh>
    </group>
  )
}

function Tires({ o }: { o: Obstacle }) {
  const n = 3
  const r = Math.min(o.hw, o.hd) * 0.82
  return (
    <group position={[o.x, 0, o.z]}>
      {Array.from({ length: n }, (_, k) => (
        <mesh key={k} position-y={0.13 + k * 0.24} rotation-x={Math.PI / 2} castShadow receiveShadow>
          <torusGeometry args={[r * 0.72, r * 0.3, 10, 22]} />
          <meshStandardMaterial color="#1b1b1d" roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}

function Pallets({ o, wood }: { o: Obstacle; wood: string }) {
  const layers = Math.round(o.h / 0.15)
  return (
    <group position={[o.x, 0, o.z]}>
      {Array.from({ length: layers }, (_, k) => (
        <group key={k} position-y={k * 0.15}>
          <mesh position-y={0.13} castShadow receiveShadow>
            <boxGeometry args={[o.hw * 2, 0.03, o.hd * 2]} />
            <meshStandardMaterial color={wood} roughness={0.9} />
          </mesh>
          {[-1, 0, 1].map((s) => (
            <mesh key={s} position={[s * (o.hw - 0.06), 0.06, 0]} castShadow>
              <boxGeometry args={[0.1, 0.11, o.hd * 2]} />
              <meshStandardMaterial color={wood} roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function SolidBox({ o, color, edge, metal = 0.2 }: { o: Obstacle; color: string; edge: string; metal?: number }) {
  return (
    <mesh position={[o.x, o.h / 2, o.z]} castShadow receiveShadow>
      <boxGeometry args={[o.hw * 2, o.h, o.hd * 2]} />
      <meshStandardMaterial color={color} roughness={0.55} metalness={metal} />
      <Edges color={edge} lineWidth={2.5} />
    </mesh>
  )
}

function Bench({ o, wood }: { o: Obstacle; wood: string }) {
  const ax = o.hw > o.hd
  return (
    <group position={[o.x, 0, o.z]}>
      <mesh position-y={o.h - 0.05} castShadow receiveShadow>
        <boxGeometry args={[o.hw * 2, 0.1, o.hd * 2]} />
        <meshStandardMaterial color={wood} roughness={0.7} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[ax ? s * (o.hw - 0.12) : 0, (o.h - 0.1) / 2, ax ? 0 : s * (o.hd - 0.12)]} castShadow>
          <boxGeometry args={[ax ? 0.1 : o.hw * 2, o.h - 0.1, ax ? o.hd * 2 : 0.1]} />
          <meshStandardMaterial color={wood} roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

/** Barre basse : tube métal (rail) ou planche à rayures (barrière). */
function LowBarMesh({ o, pal }: { o: Obstacle; pal: ObstaclePalette }) {
  const ax = o.hw > o.hd
  const len = (ax ? o.hw : o.hd) * 2 + 0.2
  const hazard = useHazard(len * 2, 1)
  if (o.skin === 'barrier')
    return (
      <mesh position={[o.x, o.h, o.z]} rotation-y={ax ? 0 : Math.PI / 2} castShadow>
        <boxGeometry args={[len, 0.2, 0.06]} />
        <meshStandardMaterial map={hazard} roughness={0.5} />
      </mesh>
    )
  return (
    <mesh position={[o.x, o.h, o.z]} rotation={ax ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.045, 0.045, len, 14]} />
      <meshStandardMaterial color={pal.rail} roughness={0.3} metalness={0.85} />
    </mesh>
  )
}

function PostMesh({ o, pal }: { o: Obstacle; pal: ObstaclePalette }) {
  if (o.skin === 'barrier')
    return (
      <mesh position={[o.x, LOW_BAR_H / 2, o.z]} castShadow>
        <boxGeometry args={[0.08, LOW_BAR_H, 0.3]} />
        <meshStandardMaterial color="#2a2a2a" roughness={0.6} />
      </mesh>
    )
  return (
    <mesh position={[o.x, o.h / 2, o.z]} castShadow>
      <cylinderGeometry args={[0.05, 0.05, o.h, 10]} />
      <meshStandardMaterial color={pal.rail} roughness={0.3} metalness={0.85} />
    </mesh>
  )
}

/** Mur de course : contreplaqué, conteneur, panneau noir à rayures ou palissade de bambou. */
function WallMesh({ o }: { o: Obstacle }) {
  const ax = alongX(o)
  const len = (ax ? o.hw : o.hd) * 2
  const thick = (ax ? o.hd : o.hw) * 2
  const hazard = useHazard(len * 1.5, 0.4)
  const skinTex = useTex(
    256,
    o.skin === 'container'
      ? drawCorrugated(o.x + o.z > 0 ? '#8c2f25' : '#2c4f7c')
      : o.skin === 'bamboo'
        ? (g, s) => {
            g.fillStyle = '#5b4a22'
            g.fillRect(0, 0, s, s)
            for (let x = 0; x < s; x += 16) {
              g.fillStyle = `hsl(${55 + Math.random() * 12}, 45%, ${38 + Math.random() * 10}%)`
              g.fillRect(x + 1, 0, 14, s)
              g.fillStyle = 'rgba(0,0,0,0.35)'
              for (let y = Math.random() * 60; y < s; y += 70) g.fillRect(x + 1, y, 14, 3)
            }
          }
        : o.skin === 'panel'
          ? (g, s) => {
              g.fillStyle = '#1b1c21'
              g.fillRect(0, 0, s, s)
              grain(g, s, 800, 0.08)
              g.strokeStyle = 'rgba(255,255,255,0.08)'
              g.strokeRect(s * 0.25, 0, s * 0.5, s)
            }
          : drawPlanks('#c79a5b', 3),
    [o.skin === 'container' ? len / 2.4 : len / 1.2, 1],
    [o.skin, len],
  )
  // Repère local : longueur selon x
  return (
    <group position={[o.x, 0, o.z]} rotation-y={ax ? 0 : Math.PI / 2}>
      <mesh position-y={o.h / 2} castShadow receiveShadow>
        <boxGeometry args={[len, o.h, thick]} />
        <meshStandardMaterial map={skinTex} roughness={o.skin === 'container' ? 0.6 : 0.8} metalness={o.skin === 'container' ? 0.35 : 0} />
        {o.skin !== 'container' && o.skin !== 'bamboo' && <Edges color={YELLOW} lineWidth={2} />}
      </mesh>
      {(o.skin === 'plywood' || o.skin === 'panel') &&
        [0.18, o.h - 0.18].map((y) =>
          [-1, 1].map((s) => (
            <mesh key={`${y}:${s}`} position={[0, y, s * (thick / 2 + 0.004)]} rotation-y={s < 0 ? Math.PI : 0}>
              <planeGeometry args={[len, 0.24]} />
              <meshStandardMaterial map={hazard} roughness={0.6} />
            </mesh>
          )),
        )}
    </group>
  )
}

function ObstacleMesh({ o, pal }: { o: Obstacle; pal: ObstaclePalette }) {
  if (o.kind === 'lowBar') return <LowBarMesh o={o} pal={pal} />
  if (o.kind === 'wallRun') return <WallMesh o={o} />
  if (o.kind === 'post') return o.skin === 'rig' ? null : <PostMesh o={o} pal={pal} />
  switch (o.skin) {
    case 'crate':
      return <Crate o={o} wood={pal.wood} />
    case 'plinth':
      return <Plinth o={o} pal={pal} />
    case 'tires':
      return <Tires o={o} />
    case 'pallets':
      return <Pallets o={o} wood={pal.wood} />
    case 'steel':
      return <SolidBox o={o} color={pal.steel} edge="#8d939b" metal={0.7} />
    case 'bench':
      return <Bench o={o} wood={pal.wood} />
    default:
      return <SolidBox o={o} color="#1d1e23" edge={YELLOW} />
  }
}

export function ChaseObstacles({ list, pal }: { list: Obstacle[]; pal: ObstaclePalette }) {
  return (
    <>
      {list.map((o, i) => (
        <ObstacleMesh key={i} o={o} pal={pal} />
      ))}
    </>
  )
}

/** Poutre en treillis (truss) : 4 membrures et croisillons, le long de x, longueur `len`. */
function Truss({ len, color, s = 0.28 }: { len: number; color: string; s?: number }) {
  const n = Math.max(2, Math.round(len / s))
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.8 }), [color])
  return (
    <group>
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <mesh key={`${a}${b}`} position={[0, (a * s) / 2, (b * s) / 2]} rotation-z={Math.PI / 2} material={mat} castShadow>
            <cylinderGeometry args={[0.025, 0.025, len, 6]} />
          </mesh>
        )),
      )}
      {Array.from({ length: n }, (_, k) => (
        <mesh key={k} position={[-len / 2 + ((k + 0.5) * len) / n, 0, s / 2]} rotation-z={k % 2 ? 0.8 : -0.8} material={mat}>
          <cylinderGeometry args={[0.014, 0.014, s * 1.3, 4]} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * Portique central : 4 poteaux en treillis, cadre en haut, corde au centre (elle suit le coureur qui s'y balance)
 * et tapis de réception.
 */
export function CenterRig({ sim, pal }: { sim: ChaseSim; pal: ObstaclePalette }) {
  const rope = useRef<THREE.Group>(null)
  const ropeLen = RIG_H - 0.9
  const rig = RIG_HALF
  useFrame(() => {
    const g = rope.current
    if (!g) return
    // Balancement de la corde : suit le coureur accroché (accroche, balancement, envol)
    const p = sim.active.find((r) => r.state === 'hang' || r.state === 'swing' || r.state === 'release')
    let ang = 0
    let ax = 1
    let az = 0
    if (p) {
      const u = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : 1
      ang = p.state === 'hang' ? -0.35 * u : p.state === 'swing' ? -0.35 + 0.9 * Math.sin((u * Math.PI) / 2) : 0.55 * (1 - u)
      ax = p.dirX
      az = p.dirZ
    }
    // Rotation autour de l'axe horizontal perpendiculaire à la direction d'envol
    g.rotation.set(ang * az, 0, -ang * ax)
  })
  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} position={[sx * rig, RIG_H / 2, sz * rig]} rotation-z={Math.PI / 2}>
            <Truss len={RIG_H} color={pal.truss} s={0.24} />
          </group>
        )),
      )}
      {[-1, 1].map((s) => (
        <group key={`x${s}`} position={[0, RIG_H, s * rig]}>
          <Truss len={rig * 2 + 0.24} color={pal.truss} />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={`z${s}`} position={[s * rig, RIG_H, 0]} rotation-y={Math.PI / 2}>
          <Truss len={rig * 2 + 0.24} color={pal.truss} />
        </group>
      ))}
      {/* Barre de fer du milieu, d'où pend la corde */}
      <mesh position={[0, RIG_H, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.05, 0.05, rig * 2, 12]} />
        <meshStandardMaterial color="#9aa0a8" roughness={0.3} metalness={0.9} />
      </mesh>
      <group ref={rope} position={[0, RIG_H, 0]}>
        <mesh position-y={-ropeLen / 2} castShadow>
          <cylinderGeometry args={[0.035, 0.035, ropeLen, 8]} />
          <meshStandardMaterial color={pal.rope} roughness={0.95} />
        </mesh>
        <mesh position-y={-(RIG_H - SWING_H) + 0.02}>
          <torusGeometry args={[0.05, 0.025, 6, 12]} />
          <meshStandardMaterial color={pal.rope} roughness={0.95} />
        </mesh>
        <mesh position-y={-ropeLen}>
          <sphereGeometry args={[0.09, 10, 8]} />
          <meshStandardMaterial color={pal.rope} roughness={0.95} />
        </mesh>
      </group>
      {/* Tapis de réception */}
      <mesh position-y={0.06} receiveShadow castShadow>
        <boxGeometry args={[2.2, 0.12, 2.2]} />
        <meshStandardMaterial color={pal.mat} roughness={0.9} />
      </mesh>
    </group>
  )
}

/** Dalle de béton (sol générique). */
export function useConcrete(base: string, repeat: number) {
  return useTex(512, drawConcrete(base), [repeat, repeat], [base, repeat])
}
