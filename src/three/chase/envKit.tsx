/**
 * Kit des décors de Chat & Souris : textures dessinées au canvas (aucun fichier à charger), foule instanciée,
 * blocs d'immeubles, palmiers. Partagé par les 4 arènes (envs/).
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

type Draw = (g: CanvasRenderingContext2D, s: number) => void

/** Texture canvas carrée, répétée `repeat` fois. */
export function canvasTex(size: number, draw: Draw, repeat: [number, number] = [1, 1], srgb = true) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function useTex(size: number, draw: Draw, repeat: [number, number] = [1, 1], deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => canvasTex(size, draw, repeat), deps)
  useEffect(() => () => t.dispose(), [t])
  return t
}

/** Grain : petites taches claires et sombres. */
export function grain(g: CanvasRenderingContext2D, s: number, n: number, alpha = 0.18) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`
    const r = 1 + Math.random() * 2.5
    g.fillRect(Math.random() * s, Math.random() * s, r, r)
  }
}

/** Rayures jaunes et noires (danger). */
export const drawHazard: Draw = (g, s) => {
  g.fillStyle = '#141414'
  g.fillRect(0, 0, s, s)
  g.fillStyle = '#ffd21f'
  const w = s / 4
  for (let i = -s; i < s * 2; i += w * 2) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + w, 0)
    g.lineTo(i + w + s, s)
    g.lineTo(i + s, s)
    g.closePath()
    g.fill()
  }
}

/** Planches de bois (lames horizontales). */
export function drawPlanks(base: string, n: number): Draw {
  return (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    const h = s / n
    for (let k = 0; k < n; k++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`
      g.fillRect(0, k * h, s, h)
      g.fillStyle = 'rgba(0,0,0,0.45)'
      g.fillRect(0, k * h, s, 2)
      // veines
      g.strokeStyle = 'rgba(0,0,0,0.12)'
      for (let v = 0; v < 3; v++) {
        g.beginPath()
        const y = k * h + Math.random() * h
        g.moveTo(0, y)
        g.bezierCurveTo(s * 0.3, y + 4, s * 0.6, y - 4, s, y + 2)
        g.stroke()
      }
    }
    grain(g, s, 600, 0.1)
  }
}

/** Dalles (pierre, tapis) en damier de deux teintes, joints. */
export function drawTiles(a: string, b: string, joint: string, n: number, jw = 3): Draw {
  return (g, s) => {
    const w = s / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = (i + j) % 2 ? a : b
        g.fillRect(i * w, j * w, w, w)
      }
    grain(g, s, 1500, 0.12)
    g.fillStyle = joint
    for (let i = 0; i <= n; i++) {
      g.fillRect(i * w - jw / 2, 0, jw, s)
      g.fillRect(0, i * w - jw / 2, s, jw)
    }
  }
}

/** Tôle ondulée (conteneurs) : nervures verticales. */
export function drawCorrugated(base: string): Draw {
  return (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    for (let x = 0; x < s; x += 8) {
      g.fillStyle = 'rgba(255,255,255,0.12)'
      g.fillRect(x, 0, 3, s)
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.fillRect(x + 4, 0, 3, s)
    }
    // rouille et salissures
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(110,60,30,${Math.random() * 0.25})`
      g.beginPath()
      g.arc(Math.random() * s, Math.random() * s, 2 + Math.random() * 10, 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** Béton : base unie, taches et fissures. */
export function drawConcrete(base: string, stains = 30): Draw {
  return (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < stains; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`
      g.beginPath()
      g.arc(Math.random() * s, Math.random() * s, 10 + Math.random() * 50, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = 'rgba(0,0,0,0.25)'
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      let x = Math.random() * s
      let y = Math.random() * s
      g.moveTo(x, y)
      for (let k = 0; k < 6; k++) {
        x += (Math.random() - 0.5) * 40
        y += (Math.random() - 0.5) * 40
        g.lineTo(x, y)
      }
      g.stroke()
    }
    grain(g, s, 3000, 0.12)
  }
}

/** Contour blanc (ou de couleur) du terrain de 14 × 14 m, peint au sol. */
export function FieldLines({ color = '#f4efe6', y = 0.006, half = 7, w = 0.1, opacity = 0.85 }: { color?: string; y?: number; half?: number; w?: number; opacity?: number }) {
  const sides: [number, number, number, number][] = [
    [0, -half, half * 2 + w, w],
    [0, half, half * 2 + w, w],
    [-half, 0, w, half * 2],
    [half, 0, w, half * 2],
  ]
  return (
    <group position-y={y}>
      {sides.map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, 0, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[sx, sz]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export interface Spot {
  x: number
  y: number
  z: number
  rot: number
}

const SHIRTS = ['#e6463c', '#2f7de1', '#f2c230', '#33b36b', '#f07ab8', '#ffffff', '#8a5cf0', '#ff8a2a', '#1f2a44'].map((c) => new THREE.Color(c))
const SKINS = ['#3b2418', '#5c3a26', '#7a4c31', '#a56c46', '#c98d63', '#e0b48d'].map((c) => new THREE.Color(c))

/** Spectateurs instanciés (corps + tête) qui sautillent. */
export function Crowd({ spots, energy = 1 }: { spots: Spot[]; energy?: number }) {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const meta = useMemo(() => spots.map(() => ({ phase: Math.random() * 6.28, speed: 5 + Math.random() * 5 })), [spots])
  useEffect(() => {
    const c = new THREE.Color()
    spots.forEach((_, i) => {
      bodies.current?.setColorAt(i, c.copy(SHIRTS[(i * 5) % SHIRTS.length]))
      heads.current?.setColorAt(i, c.copy(SKINS[(i * 7) % SKINS.length]))
    })
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true
    if (heads.current?.instanceColor) heads.current.instanceColor.needsUpdate = true
  }, [spots])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const b = bodies.current
    const h = heads.current
    if (!b || !h) return
    const t = clock.elapsedTime
    spots.forEach((f, i) => {
      const m = meta[i]
      const y = f.y + Math.max(0, Math.sin(t * m.speed + m.phase)) * 0.12 * energy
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
      <instancedMesh ref={bodies} args={[undefined, undefined, spots.length]} frustumCulled={false}>
        <capsuleGeometry args={[0.18, 0.4, 3, 8]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, spots.length]} frustumCulled={false}>
        <sphereGeometry args={[0.13, 10, 8]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  )
}

export interface Building {
  x: number
  z: number
  w: number
  d: number
  h: number
  y: number
  color: string
}

/** Immeubles instanciés (boîtes colorées, fenêtres en texture partagée). */
export function Buildings({ list, windows, emissive = 0 }: { list: Building[]; windows: THREE.Texture; emissive?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    list.forEach((b, i) => {
      d.position.set(b.x, b.y + b.h / 2, b.z)
      d.scale.set(b.w, b.h, b.d)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.set(b.color))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [list])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length]} receiveShadow frustumCulled={false}>
      <boxGeometry />
      <meshStandardMaterial map={windows} emissiveMap={emissive ? windows : null} emissive={emissive ? '#ffcf8a' : '#000000'} emissiveIntensity={emissive} roughness={0.9} />
    </instancedMesh>
  )
}

/** Fenêtres : grille de carreaux sombres (ou allumés au hasard la nuit). */
export function drawWindows(wall: string, glass: string, lit = 0): Draw {
  return (g, s) => {
    g.fillStyle = wall
    g.fillRect(0, 0, s, s)
    const n = 4
    const w = s / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = Math.random() < lit ? '#ffd690' : glass
        g.fillRect(i * w + w * 0.25, j * w + w * 0.25, w * 0.5, w * 0.45)
      }
    grain(g, s, 300, 0.1)
  }
}

/** Palmier stylisé : tronc incliné, palmes en lames. */
export function Palm({ x, z, y = 0, h = 6, lean = 0.15, rot = 0 }: { x: number; z: number; y?: number; h?: number; lean?: number; rot?: number }) {
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position={[Math.sin(lean) * h * 0.5, h / 2, 0]} rotation-z={-lean} castShadow>
        <cylinderGeometry args={[0.12, 0.2, h, 7]} />
        <meshStandardMaterial color="#7a5a3a" roughness={0.9} />
      </mesh>
      <group position={[Math.sin(lean) * h, h, 0]}>
        {Array.from({ length: 7 }, (_, k) => (
          <mesh key={k} rotation={[0.9, (k / 7) * Math.PI * 2, 0]} position={[0, 0.1, 0]}>
            <coneGeometry args={[0.35, 2.4, 4, 1, true]} />
            <meshStandardMaterial color="#3f7a2e" roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Générateur pseudo-aléatoire stable (mêmes décors à chaque partie). */
export function rng(seed: number) {
  let x = seed || 1
  return () => {
    x = (x * 16807) % 2147483647
    return (x - 1) / 2147483646
  }
}
