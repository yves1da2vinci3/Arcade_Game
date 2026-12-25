/**
 * Morceaux de décor partagés par les arènes de Chat & Souris et du dodgeball : repère écran, horizon peint, ciel, soleil et ses
 * ombres, sol unique peint au canvas, public animé, palmiers. L'architecture, elle, est propre à chaque arène.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ChaseSim } from '../../game/chase/sim'
import { canvasTex, rng } from './envKit'
import type { Kit } from './kit'

const D = Math.SQRT1_2
/** Repère de la caméra : `r` vers la droite de l'écran, `f` vers la caméra → (x, z) du monde. */
export const rf = (r: number, f: number): [number, number] => [(r + f) * D, (f - r) * D]

/**
 * Bande d'horizon (image) sur un fond courbe au bout de la vue ; les bords se prolongent en miroir. `dir` : angle du
 * centre de l'image autour du terrain (0 : vers +z) ; par défaut, en face de la caméra de Chat & Souris.
 */
export function Horizon({ src, y = 1.5, h = 11.4, radius = 62, arc = 1.95, tint = '#ffffff', dir = (5 * Math.PI) / 4 }: { src: string; y?: number; h?: number; radius?: number; arc?: number; tint?: string; dir?: number }) {
  const base = useTexture(src)
  const n = 1.7
  const tex = useMemo(() => {
    const t = base.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.MirroredRepeatWrapping
    // Vue de l'intérieur du cylindre : sens inversé, image centrée
    t.repeat.set(-n, 1)
    t.offset.set(0.5 + n / 2, 0)
    t.needsUpdate = true
    return t
  }, [base])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position-y={y}>
      <cylinderGeometry args={[radius, radius, h, 72, 1, true, dir - (arc * n) / 2, arc * n]} />
      <meshBasicMaterial map={tex} color={tint} side={THREE.BackSide} fog={false} toneMapped={false} />
    </mesh>
  )
}

/** Ciel : dégradé vertical, des hauteurs vers l'horizon. */
export function Sky({ stops, radius = 110 }: { stops: [number, string][]; radius?: number }) {
  const tex = useMemo(
    () =>
      canvasTex(256, (g, s) => {
        const k = g.createLinearGradient(0, 0, 0, s)
        for (const [o, c] of stops) k.addColorStop(o, c)
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh userData={{ dim: true }}>
      <sphereGeometry args={[radius, 24, 24]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

/** Lumière principale et ses ombres, cadrées sur le terrain. */
export function KeyLight({ from, color, intensity, range = 13, size = 2048 }: { from: [number, number, number]; color: string; intensity: number; range?: number; size?: number }) {
  return (
    <directionalLight
      position={from}
      color={color}
      intensity={intensity}
      castShadow
      shadow-mapSize={[size, size]}
      shadow-camera-left={-range}
      shadow-camera-right={range}
      shadow-camera-top={range}
      shadow-camera-bottom={-range}
      shadow-camera-near={1}
      shadow-camera-far={60}
      shadow-bias={-0.0005}
      shadow-normalBias={0.03}
    />
  )
}

export interface FloorPen {
  g: CanvasRenderingContext2D
  /** Pixels par mètre. */
  m: number
  /** Côté du canvas (px). */
  s: number
  /** Rectangle en coordonnées du monde. */
  rect: (x0: number, z0: number, x1: number, z1: number) => void
  /** Trait en coordonnées du monde. */
  line: (pts: [number, number][], w: number, color: string, close?: boolean) => void
  px: (x: number) => number
  rnd: (a: number, b: number) => number
}

/** Sol unique de `half`×2 mètres, peint en coordonnées du monde. `area` [x0, z0, x1, z1] : n'en garder que ce rectangle. */
export function Floor({ half, area, res = 2048, paint, y = 0, rough = 0.9, metal = 0, roughPaint, bump = 0 }: { half: number; area?: [number, number, number, number]; res?: number; paint: (p: FloorPen) => void; y?: number; rough?: number; metal?: number; roughPaint?: (p: FloorPen) => void; bump?: number }) {
  const [map, rmap] = useMemo(() => {
    const make = (fn: (p: FloorPen) => void, srgb: boolean, size: number) => {
      const t = canvasTex(
        size,
        (g, s) => {
          const m = s / (half * 2)
          const px = (v: number) => (v + half) * m
          const R = rng(41)
          fn({
            g,
            m,
            s,
            px,
            rnd: (a, b) => a + R() * (b - a),
            rect: (x0, z0, x1, z1) => g.fillRect(px(x0), px(z0), (x1 - x0) * m, (z1 - z0) * m),
            line: (pts, w, color, close) => {
              g.strokeStyle = color
              g.lineWidth = w * m
              g.lineJoin = 'miter'
              g.beginPath()
              pts.forEach(([x, z], i) => (i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z))))
              if (close) g.closePath()
              g.stroke()
            },
          })
        },
        [1, 1],
        srgb,
      )
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
      return t
    }
    return [make(paint, true, res), roughPaint ? make(roughPaint, false, 1024) : null]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(
    () => () => {
      map.dispose()
      rmap?.dispose()
    },
    [map, rmap],
  )
  const geo = useMemo(() => {
    const [x0, z0, x1, z1] = area ?? [-half, -half, half, half]
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0)
    g.rotateX(-Math.PI / 2)
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
    const p = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + half) / (half * 2), 1 - (p.getZ(i) + half) / (half * 2))
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position-y={y} receiveShadow>
      <meshStandardMaterial map={map} roughnessMap={rmap} bumpMap={bump ? map : null} bumpScale={bump} roughness={rmap ? 1 : rough} metalness={metal} />
    </mesh>
  )
}

// ───────────── Public ─────────────

export interface Fan {
  x: number
  y: number
  z: number
  rot: number
  /** Lève les bras quand l'ambiance monte. */
  up?: boolean
  s?: number
}

const SHIRTS = ['#d9463c', '#2f6fc1', '#e8b53a', '#3a9d62', '#d86aa0', '#e9e4da', '#7a55c8', '#e07a30', '#27324a', '#8c2f3a', '#5f6b78', '#2c8c94']
const SKINS = ['#3b2418', '#54331f', '#6f452c', '#8f5c3b', '#b98258', '#d9a47c']
const GREY = new THREE.Color('#4a4d58')
const PANTS = ['#22283a', '#3a4660', '#4d4238', '#1b1b20', '#6b6252', '#2f3b33']

/** Silhouette (≈ 1,7 m) : jambes, buste, bras, tête, cheveux ; `part` choisit la teinte, `posUp` les bras levés. */
function fanGeometry(far: boolean) {
  const build = (up: boolean) => {
    const parts: THREE.BufferGeometry[] = []
    const put = (g: THREE.BufferGeometry, part: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
      const q = g.index ? g.toNonIndexed() : g
      q.deleteAttribute('uv')
      q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)))
      q.setAttribute('part', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count).fill(part), 1))
      parts.push(q)
    }
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, part: number) => {
      const g = new THREE.CylinderGeometry(r * 0.85, r, a.distanceTo(b), 5, 1)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
      const c = a.clone().add(b).multiplyScalar(0.5)
      put(g, part, [c.x, c.y, c.z])
    }
    if (far) {
      // Au loin : une quarantaine de triangles suffit
      const box = (w: number, h: number, d: number, part: number, pos: [number, number, number], rot?: [number, number, number]) => put(new THREE.BoxGeometry(w, h, d), part, pos, rot)
      box(0.3, 0.84, 0.17, 1, [0, 0.42, 0])
      box(0.4, 0.6, 0.23, 0, [0, 1.12, 0])
      put(new THREE.IcosahedronGeometry(0.135, 0), 2, [0, 1.59, 0.02])
      box(0.23, 0.12, 0.22, 3, [0, 1.7, -0.02])
      for (const s of [-1, 1]) box(0.1, 0.56, 0.1, 0, up ? [s * 0.3, 1.6, 0.04] : [s * 0.26, 1.1, 0.08], up ? [0.1, 0, s * -0.25] : [-0.4, 0, s * 0.12])
      return mergeGeometries(parts)!
    }
    for (const s of [-1, 1]) {
      limb(new THREE.Vector3(s * 0.1, 0, 0), new THREE.Vector3(s * 0.09, 0.82, 0), 0.085, 1)
      const sh = new THREE.Vector3(s * 0.22, 1.36, 0)
      const el = up ? new THREE.Vector3(s * 0.36, 1.62, 0.04) : new THREE.Vector3(s * 0.3, 1.1, 0.04)
      const ha = up ? new THREE.Vector3(s * 0.3, 1.92, 0.08) : new THREE.Vector3(s * 0.16, 0.98, 0.24)
      limb(sh, el, 0.065, 0)
      limb(el, ha, 0.048, 2)
    }
    const torso = new THREE.CylinderGeometry(0.2, 0.165, 0.62, 7, 1)
    torso.scale(1.1, 1, 0.66)
    put(torso, 0, [0, 1.12, 0])
    put(new THREE.IcosahedronGeometry(0.125, 1), 2, [0, 1.6, 0.01])
    put(new THREE.SphereGeometry(0.138, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.52), 3, [0, 1.62, -0.015], [-0.25, 0, 0])
    return mergeGeometries(parts)!
  }
  const a = build(false)
  const b = build(true)
  a.setAttribute('posUp', b.getAttribute('position'))
  return a
}

/** Ambiance du public pendant un duel de Chat & Souris : temps forts, dernières secondes, soutien aux coureurs. */
function chaseEnergy(sim: ChaseSim, calm: number) {
  const hot = sim.phase === 'matchEnd' || sim.phase === 'roundEnd' ? 1 : sim.phase === 'freeze' ? 0.8 : 0
  const tense = sim.phase === 'play' ? 0.15 + (sim.time < 5 ? 0.3 : 0) : 0
  const sup = Math.max(0, ...sim.active.map((p) => (p ? Math.max(p.support, p.boostT > 0 ? 1 : 0) : 0)))
  return Math.min(1, Math.max(hot, calm + tense + sup * 0.6))
}

/**
 * Public : un seul maillage instancié, animé dans le shader. Son ambiance suit le duel (`sim`), ou `energy` (0 à 1)
 * pour un autre jeu. `shirts` et `pants` : couleurs des vêtements.
 */
export function Fans({ list, sim, energy, calm = 0.25, dim = 1, mute = 0, far = false, shirts = SHIRTS, pants = PANTS }: { list: Fan[]; shirts?: string[]; pants?: string[]; sim?: ChaseSim; energy?: () => number; far?: boolean; calm?: number; dim?: number; mute?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const uni = useMemo(() => ({ uT: { value: 0 }, uE: { value: calm } }), [calm])
  const geo = useMemo(() => {
    const g = fanGeometry(far)
    const R = rng(list.length + 5)
    const n = list.length
    const arr = { aShirt: new Float32Array(n * 3), aPants: new Float32Array(n * 3), aSkin: new Float32Array(n * 3), aHair: new Float32Array(n * 3) }
    const misc = new Float32Array(n * 3)
    const c = new THREE.Color()
    const pick = (l: string[]) => l[Math.floor(R() * l.length)]
    list.forEach((f, i) => {
      c.set(pick(shirts)).lerp(GREY, mute).toArray(arr.aShirt, i * 3)
      c.set(pick(pants)).toArray(arr.aPants, i * 3)
      c.set(pick(SKINS)).toArray(arr.aSkin, i * 3)
      c.set(R() < 0.85 ? '#141014' : '#4a2f1c').toArray(arr.aHair, i * 3)
      misc.set([f.up ? 1 : 0, R() * 6.28, 5 + R() * 4], i * 3)
    })
    for (const [k, v] of Object.entries(arr)) g.setAttribute(k, new THREE.InstancedBufferAttribute(v, 3))
    g.setAttribute('aMisc', new THREE.InstancedBufferAttribute(misc, 3))
    return g
  }, [list, mute, far, shirts, pants])
  const mat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(dim, dim, dim) })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uni.uT
      sh.uniforms.uE = uni.uE
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float part; attribute vec3 posUp, aShirt, aPants, aSkin, aHair, aMisc; uniform float uT, uE; varying vec3 vFan;')
        .replace(
          '#include <begin_vertex>',
          `float up = aMisc.x * clamp(uE * 1.5 - 0.1 + sin(uT * aMisc.z * 0.7 + aMisc.y) * 0.3, 0.0, 1.0);
          vec3 transformed = mix(position, posUp, up);
          transformed.y += max(0.0, sin(uT * aMisc.z + aMisc.y)) * 0.16 * uE;
          transformed.x += sin(uT * 1.3 + aMisc.y) * 0.02 * transformed.y;
          vFan = part < 0.5 ? aShirt : part < 1.5 ? aPants : part < 2.5 ? aSkin : aHair;`,
        )
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFan;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vFan;')
    }
    return m
  }, [uni, dim])
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    list.forEach((f, i) => {
      o.position.set(f.x, f.y, f.z)
      o.rotation.y = f.rot
      o.scale.setScalar(f.s ?? 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }, [list])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  useFrame((_, dt) => {
    const want = sim ? chaseEnergy(sim, calm) : Math.min(1, calm + (energy?.() ?? 0))
    uni.uE.value += (want - uni.uE.value) * Math.min(1, dt * 4)
    uni.uT.value += Math.min(dt, 0.05)
  })
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} frustumCulled={false} receiveShadow />
}

/** Palmier : tronc courbe annelé, palmes retombantes (matière `frond`, transparente). */
export function palm(k: Kit, x: number, y: number, z: number, h: number, seed = 0) {
  const a = seed * 2.4
  const lean = 0.06 + 0.1 * Math.abs(Math.sin(seed * 3.1))
  const at = (t: number): [number, number, number] => [x + Math.cos(a) * lean * h * t * t, y + h * t, z + Math.sin(a) * lean * h * t * t]
  for (let i = 0; i < 7; i++) k.bar('wood', at(i / 7), at((i + 1.06) / 7), 0.17 - i * 0.013, { seg: 7, color: i % 2 ? '#7a5c3e' : '#6b4f35' })
  const [tx, ty, tz] = at(1)
  const n = 13
  for (let i = 0; i < n; i++) {
    const L = h * (0.34 + 0.07 * Math.sin(i * 2.3 + seed)) + 0.5
    const rise = i % 3 === 0 ? 0.75 : i % 3 === 1 ? 0.35 : 0.02
    const pts: [number, number][] = []
    for (let s = 0; s <= 5; s++) {
      const u = s / 5
      pts.push([u * L * (0.95 - 0.18 * u), rise * L * u - 0.95 * L * u * u * (0.75 + rise * 0.35)])
    }
    k.sheet('frond', pts, L * 0.42, [tx, ty, tz], (i / n) * Math.PI * 2 + seed, { color: i % 2 ? '#5f8a35' : '#79a03e' })
  }
  k.sphere('wood', tx, ty, tz, 0.2, { seg: 7, color: '#6d7a35' })
}

/** Feuille de palmier : nervure et folioles. */
export const frondPaint = (g: CanvasRenderingContext2D, s: number) => {
  g.clearRect(0, 0, s, s)
  g.lineCap = 'round'
  for (let i = 0; i < 30; i++) {
    const y = s * (1 - i / 30)
    const w = Math.sin(Math.min(1, (i + 3) / 22) * Math.PI * 0.5) * (1 - Math.max(0, i - 17) / 14) * s * 0.48
    for (const d of [-1, 1]) {
      g.strokeStyle = i % 2 ? '#f2ffd0' : '#c9e09a'
      g.lineWidth = s * 0.022
      g.beginPath()
      g.moveTo(s / 2, y)
      g.quadraticCurveTo(s / 2 + d * w * 0.6, y - s * 0.03, s / 2 + d * w, y - s * 0.075)
      g.stroke()
    }
  }
  g.strokeStyle = '#e6d79a'
  g.lineWidth = s * 0.03
  g.beginPath()
  g.moveTo(s / 2, s)
  g.lineTo(s / 2, 0)
  g.stroke()
}
