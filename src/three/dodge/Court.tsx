import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DODGE } from '../../game/dodge/config'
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

/** Panier lumineux derrière une ligne de fond (décor), avec un léger halo au sol. */
function Hoop({ side }: { side: 1 | -1 }) {
  const color = side > 0 ? CYAN : PINK
  return (
    <group position={[side * (W + 1.6), 0, -0.4]} rotation-y={(-side * Math.PI) / 2}>
      <mesh position={[0, 1.6, 0]}>
        <boxGeometry args={[0.12, 3.2, 0.12]} />
        <meshStandardMaterial color="#20123a" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.3, 0.1]}>
        <boxGeometry args={[1.8, 1.05, 0.06]} />
        <meshStandardMaterial color="#1a0f2e" transparent opacity={0.75} roughness={0.2} />
      </mesh>
      <mesh position={[0, 3.3, 0.14]}>
        <ringGeometry args={[0.5, 0.56, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.95, 0.45]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.28, 0.025, 8, 32]} />
        <meshBasicMaterial color="#ff8a2e" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.006, 0.3]} rotation-x={-Math.PI / 2} material={glowMat(color)}>
        <circleGeometry args={[1.6, 40]} />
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

/** Proportions des raquettes et du cercle central, à l'échelle du terrain (dessinées pour halfD = 4,1). */
const K = D / 4.1
const KEY_L = 2.6 * K
const KEY_W = 1.6 * K
/** Écart muret / ligne de contour. */
const WALL_GAP = 0.45
const EDGE = 0.22

/** Terrain : parquet violet, lignes néon, murets lumineux, filet, paniers. */
export function Court() {
  const floorMat = useMemo(() => {
    // Parquet : lattes légèrement contrastées (texture procédurale)
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const g = c.getContext('2d')!
    for (let i = 0; i < 32; i++) {
      const l = 22 + Math.random() * 6
      g.fillStyle = `hsl(268, 52%, ${l}%)`
      g.fillRect(i * 16, 0, 16, 256)
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.fillRect(i * 16, 0, 1, 256)
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    // ~2,4 m de texture : des lattes de même largeur quelle que soit la taille du terrain
    tex.repeat.set((W * 2) / 4.8, (D * 2) / 4.1)
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.15 })
  }, [])
  return (
    <group>
      {/* Sol du gymnase : très sombre, pour que le parquet ressorte */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[80, 60]} />
        <meshStandardMaterial color="#07040d" roughness={0.7} />
      </mesh>
      {/* Parquet du terrain */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={floorMat}>
        <planeGeometry args={[W * 2 + 1.2, D * 2 + 1.2]} />
      </mesh>
      {/* Contour : lignes épaisses, lisibles de loin */}
      <Line a={[-W - EDGE / 2, -D]} b={[W + EDGE / 2, -D]} color={CYAN} w={EDGE} />
      <Line a={[-W - EDGE / 2, D]} b={[W + EDGE / 2, D]} color={CYAN} w={EDGE} />
      <Line a={[-W, -D]} b={[-W, D]} color={PINK} w={EDGE} />
      <Line a={[W, -D]} b={[W, D]} color={PINK} w={EDGE} />
      {/* Côté caméra : pas de muret (il cacherait le jeu), une large bande néon au sol */}
      <mesh position={[0, 0.008, D + WALL_GAP]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[W * 2 + WALL_GAP * 2, 0.5]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.28} toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Ligne médiane + filet bas */}
      <Line a={[0, -D]} b={[0, D]} color={CYAN} w={0.16} />
      <mesh position={[0, 0.16, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[D * 2, 0.3]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.16} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.31, 0]}>
        <boxGeometry args={[0.04, 0.03, D * 2]} />
        <meshBasicMaterial color={CYAN} toneMapped={false} />
      </mesh>
      <Arc x={0} z={0} r={1.5 * K} start={0} length={Math.PI * 2} color={CYAN} />
      <Arc x={0} z={0} r={0.45 * K} start={0} length={Math.PI * 2} color={VIOLET} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Line a={[s * W, -KEY_W]} b={[s * (W - KEY_L), -KEY_W]} color={PINK} />
          <Line a={[s * W, KEY_W]} b={[s * (W - KEY_L), KEY_W]} color={PINK} />
          <Line a={[s * (W - KEY_L), -KEY_W]} b={[s * (W - KEY_L), KEY_W]} color={PINK} />
          <Arc x={s * (W - KEY_L)} z={0} r={KEY_W} start={s > 0 ? Math.PI / 2 : -Math.PI / 2} length={Math.PI} color={PINK} />
          <Arc x={s * W} z={0} r={D * 0.92} start={s > 0 ? Math.PI / 2 : -Math.PI / 2} length={Math.PI} color={VIOLET} />
        </group>
      ))}
      {/* Murets néon (pas devant la caméra), rapprochés de la ligne, bandeau lumineux épais */}
      {[
        { p: [0, 0.35, -D - WALL_GAP] as const, s: [W * 2 + WALL_GAP * 2 + 0.3, 0.7, 0.3] as const, c: CYAN },
        { p: [-W - WALL_GAP, 0.35, 0] as const, s: [0.3, 0.7, D * 2 + WALL_GAP * 2] as const, c: PINK },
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
      <Hoop side={1} />
      <Hoop side={-1} />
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

/** Public en gradins derrière et sur les côtés du terrain, qui saute quand ça tape. */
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
    }
    return list
  }, [])
  const stands = useMemo(
    () =>
      Array.from({ length: ROWS }, (_, row) => ({
        back: { pos: [0, (0.5 + row * 0.55) / 2, -D - 2 - row * 0.9] as [number, number, number], size: [W * 2 + 7, 0.5 + row * 0.55, 0.9] as [number, number, number] },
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
