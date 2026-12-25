/**
 * Portiques du centre de Chat & Souris : un par arène (poteaux aux mêmes places que dans arenas.ts), tapis de
 * réception, barres de fer ; et la corde, qui suit le coureur accroché puis se balance seule.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ChaseRunner, ChaseSim } from '../../game/chase/sim'
import type { Kit } from './kit'

type V3 = [number, number, number]

/** Profilé en I, d'un point à un autre (horizontal ou vertical). */
export function ibeam(k: Kit, mat: string, a: V3, b: V3, h: number, w: number, color: string) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const dir = B.clone().sub(A)
  const len = dir.length()
  dir.normalize()
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(up, dir).normalize()
  const m = new THREE.Matrix4().makeBasis(side, new THREE.Vector3().crossVectors(dir, side), dir)
  const put = (x: number, y: number, sx: number, sy: number) => {
    const g = new THREE.BoxGeometry(sx, sy, len).toNonIndexed()
    g.translate(x, y, 0)
    g.applyMatrix4(m)
    k.add(mat, g, A.clone().add(B).multiplyScalar(0.5).toArray() as V3, { uv: 1.2, color })
  }
  put(0, h / 2 - 0.02, w, 0.04)
  put(0, -h / 2 + 0.02, w, 0.04)
  put(0, 0, 0.03, h - 0.06)
}

function bolts(k: Kit, x: number, y: number, z: number, s: number, color = '#3a3d42') {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('steel', x + a * s, y, z + b * s, 0.022, 0.04, { seg: 6, color })
}

/** Tapis de mousse aux bords arrondis, coutures. */
function foamMat(k: Kit, mat: string, w: number, d: number, h: number, color: string, seam: string) {
  k.slab(mat, 0, 0, 0, w, h, d, { color, bevel: 0.035, uv: 1.4, ao: 0.25 })
  for (const s of [-1, 1]) {
    k.slab('dark', 0, h - 0.035, (s * d) / 2, w - 0.06, 0.012, 0.008, { color: seam })
    k.slab('dark', (s * w) / 2, h - 0.035, 0, 0.008, 0.012, d - 0.06, { color: seam })
  }
}

/** Abidjan : deux poteaux en treillis, face à la caméra, et leur poutre ; barres de fer vers les blocs de béton. */
export function rigAbidjan(k: Kit) {
  const c = '#8b929b'
  for (const s of [-1, 1]) {
    k.truss('steel', [s * 1.5, 0.04, -s * 1.5], [s * 1.5, 3.85, -s * 1.5], 0.34, { color: c, r: 0.032 })
    k.slab('steel', s * 1.5, 0, -s * 1.5, 0.62, 0.04, 0.62, { color: '#4a4e55', ry: Math.PI / 4 })
    bolts(k, s * 1.5, 0.05, -s * 1.5, 0.24)
  }
  k.truss('steel', [-1.68, 4, 1.68], [1.68, 4, -1.68], 0.34, { color: c, r: 0.032 })
  k.cyl('steel', 0, 4, 0, 0.1, 0.4, { color: '#3c4046' })
  foamMat(k, 'canvas', 2.4, 2.4, 0.14, '#e6dcc4', '#8d7b5c')
  // Barres d'élan, du portique aux blocs du niveau 2
  ironBar(k, [-1.5, 2.36, 1.5], [-5.62, 2.36, -1.74])
  ironBar(k, [1.5, 2.36, -1.5], [-1.74, 2.36, -5.62])
}

/** Barre de fer, brides aux deux bouts. */
export function ironBar(k: Kit, a: V3, b: V3, color = '#aeb3ba') {
  k.bar('steel', a, b, 0.036, { color, seg: 10 })
  for (const p of [a, b]) k.sphere('steel', p[0], p[1], p[2], 0.075, { color: '#4b4f55', seg: 10 })
}

/** Dojo : poteaux de bois cerclés de fer, poutres ajourées, tatami. Le coin avant est en porte-à-faux, comme sur l'image. */
export function rigDojo(k: Kit) {
  const R = 1.75
  const H = 4.2
  for (const [x, z] of [[-R, -R], [-R, R], [R, -R]] as const) {
    k.slab('wood', x, 0, z, 0.3, H, 0.3, { color: '#54351f', uv: 0.9, bevel: 0.03, ao: 0.35 })
    for (const y of [0.0, 1.3, 2.7]) {
      k.slab('steel', x, y, z, 0.35, 0.16, 0.35, { color: '#26282d', bevel: 0.015 })
      for (const a of [-0.1, 0.1]) for (const s of [-1, 1]) {
        k.sphere('steel', x + a, y + 0.08, z + s * 0.18, 0.02, { color: '#70757d', seg: 6 })
        k.sphere('steel', x + s * 0.18, y + 0.08, z + a, 0.02, { color: '#70757d', seg: 6 })
      }
    }
  }
  for (const [x, z] of [[-R, -R], [-R, R], [R, -R], [R, R]] as const) {
    k.slab('steel', x, H - 0.34, z, 0.4, 0.44, 0.4, { color: '#24262b', bevel: 0.03 })
    k.slab('steel', x, H + 0.1, z, 0.24, 0.1, 0.24, { color: '#33363c', bevel: 0.02 })
  }
  // Poutres ajourées : deux semelles, losanges de fer
  const beam = (a: V3, b: V3) => {
    for (const y of [H, H - 0.3]) k.bar('steel', [a[0], y, a[2]], [b[0], y, b[2]], 0.045, { square: true, color: '#2c2f35' })
    const n = 9
    for (let i = 0; i < n; i++) {
      const at = (u: number, y: number): V3 => [a[0] + (b[0] - a[0]) * u, y, a[2] + (b[2] - a[2]) * u]
      k.bar('steel', at(i / n, i % 2 ? H : H - 0.3), at((i + 1) / n, i % 2 ? H - 0.3 : H), 0.022, { square: true, color: '#3a3e45' })
    }
  }
  beam([-R, 0, -R], [R, 0, -R])
  beam([-R, 0, -R], [-R, 0, R])
  beam([R, 0, -R], [R, 0, R])
  beam([-R, 0, R], [R, 0, R])
  k.bar('steel', [-R, H - 0.1, -R], [R, H - 0.1, R], 0.05, { square: true, color: '#2c2f35' })
  // Tatami : trois nattes ourlées
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.78
    k.slab('tatami', x, 0, 0, 0.76, 0.14, 2.3, { color: '#b9bd6c', uv: 0.76, bevel: 0.015, ao: 0.2 })
    for (const s of [-1, 1]) k.slab('dark', x + s * 0.35, 0.139, 0, 0.05, 0.006, 2.28, { color: '#3d4a22' })
  }
  ironBar(k, [-R, 2.36, -R], [-5.3, 2.36, 0.72], '#8b9098')
  ironBar(k, [-R, 2.36, -R], [0.72, 2.36, -5.3], '#8b9098')
  for (const [x, z] of [[-5.3, 0.72], [0.72, -5.3]] as const) k.slab('wood', x, 1.2, z, 0.14, 1.3, 0.14, { color: '#54351f', uv: 0.9, bevel: 0.015 })
}

/** Cargo : grand portique de poutres en I, goussets en biais, rouille. */
export function rigCargo(k: Kit) {
  const H = 4.3
  const X = 2.192
  const Z = 1.061
  const c = '#6f6a66'
  k.at([0, 0, 0], Math.PI / 4, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        ibeam(k, 'rust', [sx * X, 0, sz * Z], [sx * X, H, sz * Z], 0.34, 0.3, c)
        k.slab('rust', sx * X, 0, sz * Z, 0.6, 0.05, 0.6, { color: '#57524e' })
        bolts(k, sx * X, 0.07, sz * Z, 0.23)
        k.bar('rust', [sx * X, H - 0.75, sz * Z], [sx * (X - 0.75), H - 0.1, sz * Z], 0.05, { square: true, color: c })
        k.bar('rust', [sx * X, H - 0.6, sz * Z], [sx * X, H - 0.1, sz * (Z - 0.6)], 0.045, { square: true, color: c })
      }
    for (const sz of [-1, 1]) ibeam(k, 'rust', [-X - 0.25, H + 0.1, sz * Z], [X + 0.25, H + 0.1, sz * Z], 0.36, 0.3, c)
    for (const sx of [-1, 0, 1]) ibeam(k, 'rust', [sx * X, H + 0.1, -Z], [sx * X, H + 0.1, Z], 0.3, 0.24, c)
    for (let i = -5; i <= 5; i++) for (const sz of [-1, 1]) k.cyl('steel', i * 0.42, H + 0.3, sz * Z, 0.02, 0.03, { seg: 6, color: '#8c857c' })
  })
  foamMat(k, 'canvas', 2.4, 2.4, 0.14, '#b9b099', '#5d5646')
}

/** Stade : cadre de truss aluminium sur quatre socles noirs, poutre et crochet, tapis noirs et bleus. */
export function rigStade(k: Kit) {
  const R = 1.8
  const H = 4.2
  const c = '#a8adb4'
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.slab('pad', sx * R, 0, sz * R, 0.46, 0.95, 0.46, { color: '#1c1d22', bevel: 0.03, ao: 0.3 })
      k.slab('steel', sx * R, 0.95, sz * R, 0.4, 0.04, 0.4, { color: '#54585f' })
      k.truss('steel', [sx * R, 0.97, sz * R], [sx * R, H - 0.16, sz * R], 0.28, { color: c })
      k.box('steel', sx * R, H, sz * R, 0.34, 0.34, 0.34, { color: '#7c8188', bevel: 0.02 })
    }
  for (const s of [-1, 1]) {
    k.truss('steel', [-R, H, s * R], [R, H, s * R], 0.28, { color: c })
    k.truss('steel', [s * R, H, -R], [s * R, H, R], 0.28, { color: c })
  }
  ibeam(k, 'steel', [-R, H + 0.28, 0], [R, H + 0.28, 0], 0.22, 0.18, '#4c5057')
  k.box('steel', 0, H + 0.06, 0, 0.2, 0.22, 0.16, { color: '#26282d', bevel: 0.02 })
  k.torus('steel', 0, H - 0.12, 0, 0.09, 0.025, { color: '#c9ced5' })
  // Tapis : noir au centre, bleu devant, liserés rayés
  k.slab('pad', 0, 0, 0, 2.7, 0.14, 2.7, { color: '#2a2b31', bevel: 0.03, uv: 1.4 })
  for (const [x, z, w, d] of [[0, 1.39, 2.7, 0.06], [1.39, 0, 0.06, 2.7]] as const) k.slab('hazard', x, 0, z, w, 0.135, d, { uv: 0.3 })
  for (const s of [-0.45, 0.45]) k.slab('dark', s, 0.139, 0, 0.012, 0.004, 2.66, { color: '#101115' })
}

/** Hauteur d'accroche de la corde affichée, et son angle (rad) pendant l'accroche puis le balancement du coureur. */
export const rope = { top: 4 }
export function ropeAngle(p: ChaseRunner) {
  const u = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : 1
  return p.state === 'hang' ? -0.14 * u * u * (3 - 2 * u) : 0.06 - 0.2 * Math.cos(Math.PI * u)
}

/** Corde torsadée pendue à `top` : suit le coureur accroché, puis se balance en pendule amorti. */
export function Rope({ sim, top, color = '#c89d5c', hook = false }: { sim: ChaseSim; top: number; color?: string; hook?: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ a: 0, v: 0, dx: 1, dz: 0 })
  const len = top - 0.75
  rope.top = top
  const geo = useMemo(() => {
    // Deux torons enroulés
    const strand = (ph: number) => {
      class Helix extends (THREE.Curve as unknown as new () => THREE.Curve<THREE.Vector3>) {
        getPoint(t: number, out = new THREE.Vector3()) {
          const a = t * len * 13 + ph
          return out.set(Math.cos(a) * 0.022, -t * len, Math.sin(a) * 0.022)
        }
      }
      return new THREE.TubeGeometry(new Helix(), Math.round(len * 46), 0.027, 5)
    }
    return [strand(0), strand(Math.PI)]
  }, [len])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }), [color])
  useFrame(({ clock }, rawDt) => {
    const g = ref.current
    if (!g) return
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const p = sim.active.find((r) => r && (r.state === 'hang' || r.state === 'swing') && r.swing?.kind === 'rope')
    if (p) {
      // Accroché : un peu en arrière, puis emporté vers l'avant
      s.a = ropeAngle(p)
      s.v = 0
      s.dx = p.dirX
      s.dz = p.dirZ
    } else {
      s.v += (-5.2 * s.a - 0.55 * s.v) * dt
      s.a += s.v * dt
    }
    const idle = Math.sin(clock.elapsedTime * 0.9) * 0.012
    // Bascule autour de l'axe horizontal perpendiculaire à la direction d'élan
    g.rotation.set(-(s.a + idle) * s.dz, 0, (s.a + idle) * s.dx)
  })
  return (
    <group ref={ref} position-y={top}>
      {geo.map((x, i) => (
        <mesh key={i} geometry={x} material={mat} castShadow />
      ))}
      {[0.06, len - 1.15, len - 0.06].map((y, i) => (
        <mesh key={y} position-y={-y} material={mat} castShadow scale={[1, i === 1 ? 0.8 : 1.3, 1]}>
          <sphereGeometry args={[i === 1 ? 0.07 : 0.1, 10, 8]} />
        </mesh>
      ))}
      {hook && (
        <mesh position-y={0.05}>
          <torusGeometry args={[0.07, 0.02, 8, 16]} />
          <meshStandardMaterial color="#c9ced5" metalness={0.8} roughness={0.3} />
        </mesh>
      )}
    </group>
  )
}

