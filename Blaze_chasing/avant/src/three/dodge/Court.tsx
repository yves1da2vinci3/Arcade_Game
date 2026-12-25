import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { COVER_HEIGHT, DODGE, type Cover } from '../../game/dodge/config'
import { useDodge } from './context'

const W = DODGE.halfW
const D = DODGE.halfD
const LINE = 0.07
const CYAN = '#3fd0ff'
const PINK = '#ff4fd8'
const VIOLET = '#9b5cff'

/** Bande néon posée au sol, de (x1, z1) à (x2, z2). */
function Line({ a, b, color, w = LINE }: { a: [number, number]; b: [number, number]; color: string; w?: number }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  return (
    <mesh position={[(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2]} rotation={[-Math.PI / 2, 0, -ang]}>
      <planeGeometry args={[len, w]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

function Arc({ x, z, r, start, length, color }: { x: number; z: number; r: number; start: number; length: number; color: string }) {
  return (
    <mesh position={[x, 0.012, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - LINE / 2, r + LINE / 2, 64, 1, start, length]} />
      <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/** Arche lumineuse derrière la ligne de fond du camp bleu (décor façon but de stade), avec un léger halo au sol. */
function Arch() {
  const color = PINK
  const glow = new THREE.Color(color).multiplyScalar(2.4)
  return (
    <group position={[W + 1.3, 0, 0]} rotation-y={-Math.PI / 2}>
      {/* Cadre : deux montants et une traverse, néon */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 2.2, 1.25, 0]}>
          <boxGeometry args={[0.16, 2.5, 0.16]} />
          <meshBasicMaterial color={glow} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 2.5, 0]}>
        <boxGeometry args={[4.56, 0.16, 0.16]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
      {/* Filet sombre en fond */}
      <mesh position={[0, 1.25, 0.6]}>
        <boxGeometry args={[4.4, 2.4, 0.05]} />
        <meshStandardMaterial color="#120a22" transparent opacity={0.8} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.006, -0.2]} rotation-x={-Math.PI / 2} material={glowMat(color)}>
        <circleGeometry args={[2.6, 40]} />
      </mesh>
    </group>
  )
}

/**
 * Abri (cahier § 5.4) : panneau bas sombre, bandeau néon sur le dessus, lisible de loin.
 * Rendu par `DodgeArena` (layout de la manche, rétractation en fin de manche).
 */
export function CoverPanel({ c }: { c: Cover }) {
  const color = c.x < 0 ? CYAN : PINK
  const neon = useMemo(() => new THREE.Color(color).multiplyScalar(2.2), [color])
  if (c.kind === 'column') {
    // Colonne lumineuse : fût sombre cerclé de trois anneaux néon, chapeau allumé
    const r = c.hw - 0.03
    return (
      <group position={[c.x, 0, c.z]}>
        <mesh position-y={COVER_HEIGHT / 2} castShadow receiveShadow>
          <cylinderGeometry args={[r, r + 0.04, COVER_HEIGHT, 24]} />
          <meshStandardMaterial color="#1b1030" roughness={0.4} metalness={0.4} />
        </mesh>
        {[0.25, 0.7, 1.15].map((y) => (
          <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
            <torusGeometry args={[r + 0.02, 0.025, 8, 28]} />
            <meshBasicMaterial color={neon} toneMapped={false} />
          </mesh>
        ))}
        <mesh position-y={COVER_HEIGHT + 0.03}>
          <cylinderGeometry args={[r + 0.03, r + 0.03, 0.06, 24]} />
          <meshBasicMaterial color={neon} toneMapped={false} />
        </mesh>
        <mesh position-y={0.012} rotation-x={-Math.PI / 2} material={glowMat(color)}>
          <circleGeometry args={[r + 0.5, 28]} />
        </mesh>
      </group>
    )
  }
  if (c.kind === 'cube') {
    // Cube lumineux : bloc sombre, arêtes néon
    const w = c.hw * 2
    const h = COVER_HEIGHT - 0.1
    const e = 0.05
    const edges: [number, number, number, number, number, number][] = []
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        edges.push([(a * w) / 2, h / 2, (b * w) / 2, e, h, e])
        edges.push([0, b > 0 ? h : 0.02, (a * w) / 2, w, e, e])
        edges.push([(a * w) / 2, b > 0 ? h : 0.02, 0, e, e, w])
      }
    return (
      <group position={[c.x, 0, c.z]}>
        <mesh position-y={h / 2} castShadow receiveShadow>
          <boxGeometry args={[w - 0.02, h, w - 0.02]} />
          <meshStandardMaterial color="#1b1030" roughness={0.45} metalness={0.35} />
        </mesh>
        {edges.map(([x, y, z, sx, sy, sz], i) => (
          <mesh key={i} position={[x, y, z]}>
            <boxGeometry args={[sx, sy, sz]} />
            <meshBasicMaterial color={neon} toneMapped={false} />
          </mesh>
        ))}
        <mesh position-y={0.012} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w + 0.5, w + 0.5]} />
          <meshBasicMaterial color={color} transparent opacity={0.22} toneMapped={false} depthWrite={false} />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh position-y={COVER_HEIGHT / 2} castShadow receiveShadow>
        <boxGeometry args={[c.hw * 2, COVER_HEIGHT, c.hd * 2]} />
        <meshStandardMaterial color="#1b1030" roughness={0.45} metalness={0.35} />
      </mesh>
      <mesh position-y={COVER_HEIGHT + 0.04}>
        <boxGeometry args={[c.hw * 2 + 0.04, 0.08, c.hd * 2 + 0.04]} />
        <meshBasicMaterial color={neon} toneMapped={false} />
      </mesh>
      {/* Liseré au pied et ombre de contact */}
      <mesh position-y={0.012} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[c.hw * 2 + 0.5, c.hd * 2 + 0.5]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Halo doux au sol : disque additif dont l'opacité décroît du centre vers le bord. */
const glowCache = new Map<string, THREE.MeshBasicMaterial>()
function glowMat(color: string) {
  let m = glowCache.get(color)
  if (!m) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(255,255,255,0.55)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    const tex = new THREE.CanvasTexture(c)
    m = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    glowCache.set(color, m)
  }
  return m
}

/** Écart muret / ligne de contour. */
const WALL_GAP = 0.45
const EDGE = 0.22
/** Profondeur des zones de camp (départs), aux deux extrémités. */
const CAMP = 3.4

/** Stade : pelouse synthétique sombre à bandes, lignes néon, zones de camp, murets, arches lumineuses (les abris changent à chaque manche). */
export function Court() {
  const floorMat = useMemo(() => {
    // Pelouse : bandes tondues alternées (texture procédurale), 2 bandes par motif de 4 m
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = 'hsl(258, 38%, 17%)'
    g.fillRect(0, 0, 128, 64)
    g.fillStyle = 'hsl(258, 38%, 21%)'
    g.fillRect(128, 0, 128, 64)
    // Grain
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.18})`
      g.fillRect(Math.random() * 256, Math.random() * 64, 2, 1)
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set((W * 2 + 1.2) / 4, 1)
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 })
  }, [])
  return (
    <group>
      {/* Sol autour du stade : très sombre, pour que la pelouse ressorte */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[100, 70]} />
        <meshStandardMaterial color="#07040d" roughness={0.7} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={floorMat}>
        <planeGeometry args={[W * 2 + 1.2, D * 2 + 1.2]} />
      </mesh>
      {/* Zones de camp : teinte du bord de départ, sans label d'équipe */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W - CAMP / 2), 0.006, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[CAMP, D * 2]} />
          <meshBasicMaterial color={s < 0 ? CYAN : PINK} transparent opacity={0.1} toneMapped={false} depthWrite={false} />
        </mesh>
      ))}
      {/* Contour : lignes épaisses, lisibles de loin */}
      <Line a={[-W - EDGE / 2, -D]} b={[W + EDGE / 2, -D]} color={VIOLET} w={EDGE} />
      <Line a={[-W - EDGE / 2, D]} b={[W + EDGE / 2, D]} color={VIOLET} w={EDGE} />
      <Line a={[-W, -D]} b={[-W, D]} color={CYAN} w={EDGE * 1.3} />
      <Line a={[W, -D]} b={[W, D]} color={PINK} w={EDGE} />
      {/* Les deux côtés proches de la caméra : pas de muret (il cacherait le jeu), une large bande néon au sol */}
      <mesh position={[0, 0.008, D + WALL_GAP]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[W * 2 + WALL_GAP * 2, 0.5]} />
        <meshBasicMaterial color={VIOLET} transparent opacity={0.28} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[-W - WALL_GAP, 0.007, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.5, D * 2 + WALL_GAP * 2]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.32} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[-W - 2.4, 0.006, 0]} rotation-x={-Math.PI / 2} material={glowMat(CYAN)}>
        <circleGeometry args={[2.8, 40]} />
      </mesh>
      {/* Ligne médiane, rond central et point de remise en jeu */}
      <Line a={[0, -D]} b={[0, D]} color={VIOLET} w={0.16} />
      <Arc x={0} z={0} r={2.4} start={0} length={Math.PI * 2} color={VIOLET} />
      <Arc x={0} z={0} r={0.25} start={0} length={Math.PI * 2} color={VIOLET} />
      {/* Lignes de camp et surfaces de réparation stylisées */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Line a={[s * (W - CAMP), -D]} b={[s * (W - CAMP), D]} color={s < 0 ? CYAN : PINK} />
          <Line a={[s * W, -2.6]} b={[s * (W - 1.6), -2.6]} color={s < 0 ? CYAN : PINK} />
          <Line a={[s * W, 2.6]} b={[s * (W - 1.6), 2.6]} color={s < 0 ? CYAN : PINK} />
          <Line a={[s * (W - 1.6), -2.6]} b={[s * (W - 1.6), 2.6]} color={s < 0 ? CYAN : PINK} />
          <Arc x={s * (W - CAMP)} z={0} r={1.6} start={s > 0 ? Math.PI / 2 : -Math.PI / 2} length={Math.PI} color={s < 0 ? CYAN : PINK} />
        </group>
      ))}
      {/* Murets néon (pas devant la caméra), rapprochés de la ligne, bandeau lumineux épais */}
      {[
        { p: [0, 0.35, -D - WALL_GAP] as const, s: [W * 2 + WALL_GAP * 2 + 0.3, 0.7, 0.3] as const, c: VIOLET },
        { p: [W + WALL_GAP, 0.35, 0] as const, s: [0.3, 0.7, D * 2 + WALL_GAP * 2] as const, c: PINK },
      ].map((m, i) => (
        <group key={i}>
          <mesh position={[m.p[0], m.p[1], m.p[2]]}>
            <boxGeometry args={[m.s[0], m.s[1], m.s[2]]} />
            <meshStandardMaterial color="#160c28" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[m.p[0], 0.76, m.p[2]]}>
            <boxGeometry args={[m.s[0] + 0.02, 0.12, m.s[2] + 0.02]} />
            {/* couleur au-delà de 1 : le bloom fait briller le bandeau */}
            <meshBasicMaterial color={new THREE.Color(m.c).multiplyScalar(2.2)} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Arch />
    </group>
  )
}

/** Couleurs du public, assombries et désaturées : la foule reste en retrait du jeu. */
const SHIRTS = ['#ff4fd8', '#3fd0ff', '#f7c548', '#6fd8a0', '#b79bff', '#ff9f6b', '#e8e8f0', '#2a2440'].map((c) =>
  new THREE.Color(c).lerp(new THREE.Color('#3a2c52'), 0.45).multiplyScalar(0.45),
)
const SKINS = ['#f1c7a0', '#d9a074', '#a9714b', '#7a4a2c', '#5a3520'].map((c) => new THREE.Color(c).multiplyScalar(0.5))
const ROWS = 3
const SEAT = 0.75
/** Part de places vides. */
const EMPTY = 0.3

/** Gradin du premier plan, à droite (il ne couvre pas le terrain) : début, longueur, recul. */
const FRONT = { x: 3.5, w: 14, z: D + 4.6 }

/** Public en gradins autour du terrain, qui saute quand ça tape. */
export function DodgeCrowd() {
  const { fx } = useDodge()
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const fans = useMemo(() => {
    const list: { x: number; y: number; z: number; rot: number; phase: number; speed: number }[] = []
    for (let row = 0; row < ROWS; row++) {
      const h = 0.5 + row * 0.55
      // Fond
      const zb = -D - 2 - row * 0.9
      for (let x = -W - 3; x <= W + 3; x += SEAT) if (Math.random() > EMPTY) list.push({ x: x + (Math.random() - 0.5) * 0.15, y: h, z: zb, rot: 0, phase: Math.random() * 6.28, speed: 6 + Math.random() * 5 })
      // Côtés
      for (const s of [-1, 1]) {
        const xs = s * (W + 3.2 + row * 0.9)
        for (let z = -D - 1.5; z <= D - 0.5; z += SEAT)
          if (Math.random() > EMPTY) list.push({ x: xs, y: h, z: z + (Math.random() - 0.5) * 0.15, rot: (-s * Math.PI) / 2, phase: Math.random() * 6.28, speed: 6 + Math.random() * 5 })
      }
      // Premier plan, à droite
      for (let x = FRONT.x; x <= FRONT.x + FRONT.w; x += SEAT)
        if (Math.random() > EMPTY) list.push({ x: x + (Math.random() - 0.5) * 0.15, y: h, z: FRONT.z + row * 0.9, rot: Math.PI, phase: Math.random() * 6.28, speed: 6 + Math.random() * 5 })
    }
    return list
  }, [])
  const stands = useMemo(
    () =>
      Array.from({ length: ROWS }, (_, row) => ({
        back: { pos: [0, (0.5 + row * 0.55) / 2, -D - 2 - row * 0.9] as [number, number, number], size: [W * 2 + 7, 0.5 + row * 0.55, 0.9] as [number, number, number] },
        front: { pos: [FRONT.x + FRONT.w / 2, (0.5 + row * 0.55) / 2, FRONT.z + row * 0.9] as [number, number, number], size: [FRONT.w + 1, 0.5 + row * 0.55, 0.9] as [number, number, number] },
        side: [-1, 1].map((s) => ({ pos: [s * (W + 3.2 + row * 0.9), (0.5 + row * 0.55) / 2, -0.7] as [number, number, number], size: [0.9, 0.5 + row * 0.55, D * 2 + 1.6] as [number, number, number] })),
      })),
    [],
  )

  useEffect(() => {
    const c = new THREE.Color()
    fans.forEach((_, i) => {
      bodies.current?.setColorAt(i, c.copy(SHIRTS[i % SHIRTS.length]))
      heads.current?.setColorAt(i, c.copy(SKINS[(i * 7) % SKINS.length]))
    })
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true
  }, [fans])

  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const H = fx.hype
    const b = bodies.current
    const h = heads.current
    if (!b || !h) return
    fans.forEach((f, i) => {
      const y = f.y + Math.max(0, Math.sin(t * f.speed + f.phase)) * 0.18 * H
      dummy.position.set(f.x, y + 0.36, f.z)
      dummy.rotation.set(0, f.rot, 0)
      dummy.updateMatrix()
      b.setMatrixAt(i, dummy.matrix)
      dummy.position.y = y + 0.82
      dummy.updateMatrix()
      h.setMatrixAt(i, dummy.matrix)
    })
    b.instanceMatrix.needsUpdate = true
    h.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {stands.map((r, i) => (
        <group key={i}>
          <mesh position={r.back.pos}>
            <boxGeometry args={r.back.size} />
            <meshStandardMaterial color="#100920" roughness={0.9} />
          </mesh>
          <mesh position={r.front.pos}>
            <boxGeometry args={r.front.size} />
            <meshStandardMaterial color="#100920" roughness={0.9} />
          </mesh>
          {r.side.map((s, k) => (
            <mesh key={k} position={s.pos}>
              <boxGeometry args={s.size} />
              <meshStandardMaterial color="#100920" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      <instancedMesh ref={bodies} args={[undefined, undefined, fans.length]}>
        <capsuleGeometry args={[0.17, 0.36, 3, 8]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, fans.length]}>
        <sphereGeometry args={[0.13, 10, 8]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  )
}
