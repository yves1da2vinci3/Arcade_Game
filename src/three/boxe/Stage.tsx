import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { SpotLight } from '@react-three/drei'
import * as THREE from 'three'
import { useSim } from '../../game/boxe/SimContext'
import { segmentMatrix } from './Ring'
import { fontsReady, makeNeonSign, makeScreenTexture } from './textures'

/** Couleurs néon des quatre côtés du ring. */
export const SIDE_COLORS = ['#ff4fd8', '#3fd0ff', '#ff9a3d', '#a04fff']

const TRUSS_Y = 7.2
const TRUSS_HALF = 5.4
const TRUSS_W = 0.42

/** Structure de truss (poutre treillis) générée en segments instanciés. */
function Truss() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const segments = useMemo(() => {
    const segs: [THREE.Vector3, THREE.Vector3][] = []
    const beam = (a: THREE.Vector3, b: THREE.Vector3, up: THREE.Vector3) => {
      const dir = new THREE.Vector3().subVectors(b, a)
      const len = dir.length()
      dir.normalize()
      const side = new THREE.Vector3().crossVectors(dir, up).normalize().multiplyScalar(TRUSS_W / 2)
      const u = up.clone().normalize().multiplyScalar(TRUSS_W / 2)
      const offs = [side.clone().add(u), side.clone().sub(u), side.clone().negate().sub(u), side.clone().negate().add(u)]
      offs.forEach((o) => segs.push([a.clone().add(o), b.clone().add(o)]))
      const n = Math.max(2, Math.round(len / TRUSS_W))
      for (let i = 0; i < n; i++) {
        const p0 = a.clone().addScaledVector(dir, (i / n) * len)
        const p1 = a.clone().addScaledVector(dir, ((i + 1) / n) * len)
        for (let k = 0; k < 4; k++) {
          const o0 = offs[k]
          const o1 = offs[(k + 1) % 4]
          segs.push(i % 2 ? [p0.clone().add(o0), p1.clone().add(o1)] : [p0.clone().add(o1), p1.clone().add(o0)])
        }
      }
    }
    const H = TRUSS_HALF
    const corners = [
      new THREE.Vector3(-H, TRUSS_Y, -H),
      new THREE.Vector3(H, TRUSS_Y, -H),
      new THREE.Vector3(H, TRUSS_Y, H),
      new THREE.Vector3(-H, TRUSS_Y, H),
    ]
    // Portique en « L » derrière le ring : les poutres avant masqueraient le combat.
    beam(corners[0], corners[1], new THREE.Vector3(0, 1, 0))
    beam(corners[1], corners[2], new THREE.Vector3(0, 1, 0))
    for (const c of [corners[0], corners[1], corners[2]]) {
      const base = c.clone().setY(-1.1)
      beam(base, c, new THREE.Vector3(1, 0, 0))
    }
    return segs
  }, [])

  useEffect(() => {
    const m = new THREE.Matrix4()
    segments.forEach(([a, b], i) => ref.current?.setMatrixAt(i, segmentMatrix(a, b, 1, m)))
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [segments])

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, segments.length]}>
      <cylinderGeometry args={[0.022, 0.022, 1, 6]} />
      <meshStandardMaterial color="#3a3550" metalness={0.9} roughness={0.3} />
    </instancedMesh>
  )
}

/** Projecteur avec cône volumétrique, qui balaie lentement. */
function Spot({ pos, color, sweep, intensity = 60 }: { pos: [number, number, number]; color: string; sweep: number; intensity?: number }) {
  const light = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35 + sweep
    target.position.set(Math.sin(t) * 2.2, 0, Math.cos(t * 1.3) * 2.2)
    target.updateMatrixWorld()
  })
  return (
    <group>
      <primitive object={target} />
      <mesh position={pos}>
        <cylinderGeometry args={[0.16, 0.22, 0.38, 14]} />
        <meshStandardMaterial color="#15121f" metalness={0.8} roughness={0.3} emissive={color} emissiveIntensity={0.4} />
      </mesh>
      <SpotLight
        ref={light}
        position={pos}
        target={target}
        color={color}
        angle={0.32}
        penumbra={0.6}
        distance={16}
        attenuation={9}
        anglePower={4}
        radiusTop={0.15}
        radiusBottom={2.6}
        opacity={0.22}
        intensity={intensity}
        volumetric
      />
    </group>
  )
}

function NeonSign({ kind, color, color2, pos, rot, size }: { kind: Parameters<typeof makeNeonSign>[0]; color: string; color2?: string; pos: [number, number, number]; rot: number; size: [number, number] }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let alive = true
    fontsReady().then(() => alive && setTex(makeNeonSign(kind, color, color2)))
    return () => {
      alive = false
    }
  }, [kind, color, color2])
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const flick = useMemo(() => Math.random() * 10, [])
  useFrame(({ clock }) => {
    if (!mat.current) return
    const t = clock.elapsedTime + flick
    const off = Math.sin(t * 23) > 0.97 && Math.sin(t * 0.7) > 0.6
    mat.current.color.setScalar(off ? 0.4 : 2.4)
  })
  if (!tex) return null
  return (
    <mesh position={pos} rotation-y={rot}>
      <planeGeometry args={size} />
      <meshBasicMaterial ref={mat} map={tex} transparent toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

function Jumbotron({ pos, rot, title, sub, a, b }: { pos: [number, number, number]; rot: number; title: string; sub: string; a: string; b: string }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let alive = true
    fontsReady().then(() => alive && setTex(makeScreenTexture(title, sub, a, b)))
    return () => {
      alive = false
    }
  }, [title, sub, a, b])
  return (
    <group position={pos} rotation-y={rot}>
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[3.5, 2.1, 0.1]} />
        <meshStandardMaterial color="#0d0a16" metalness={0.6} roughness={0.4} />
      </mesh>
      {tex && (
        <mesh>
          <planeGeometry args={[3.3, 1.86]} />
          <meshBasicMaterial map={tex} toneMapped={false} color={[1.4, 1.4, 1.4]} />
        </mesh>
      )}
    </group>
  )
}

/** Structure + projecteurs : dans le repère du ring (parallèle aux cordes). */
export function Rig() {
  const H = TRUSS_HALF
  return (
    <group>
      <Truss />
      <Spot pos={[-H * 0.45, TRUSS_Y - 0.3, -H]} color="#ff6ad5" sweep={0} />
      <Spot pos={[H * 0.45, TRUSS_Y - 0.3, -H]} color="#ffffff" sweep={4} intensity={45} />
      <Spot pos={[H, TRUSS_Y - 0.3, -H * 0.45]} color="#6ad5ff" sweep={2} />
      <Spot pos={[H, TRUSS_Y - 0.3, H * 0.45]} color="#b48cff" sweep={1} />
    </group>
  )
}

/** Salle : murs, enseignes néon, écrans géants (repère monde, face caméra). */
export function Venue() {
  const roomCode = useSim().roomCode || '----'
  return (
    <group>
      {[0, 1, 2, 3].map((side) => (
        <mesh key={side} rotation-y={(side * Math.PI) / 2} position={[Math.sin((side * Math.PI) / 2) * 18.5, 4, Math.cos((side * Math.PI) / 2) * 18.5]}>
          <planeGeometry args={[40, 14]} />
          <meshStandardMaterial color="#140b22" roughness={0.95} side={THREE.BackSide} />
        </mesh>
      ))}

      <NeonSign kind="logo" color="#ff4fd8" color2="#4fd8ff" pos={[0, 7.4, -18.2]} rot={0} size={[8, 4]} />
      <NeonSign kind="glove" color="#ffc233" pos={[-6, 6.2, -18.2]} rot={0} size={[3.2, 3.2]} />
      <NeonSign kind="bolt" color="#4fd8ff" pos={[6.2, 6.2, -18.2]} rot={0} size={[3, 3]} />
      <NeonSign kind="ko" color="#ff9a3d" pos={[-18.2, 7, -2]} rot={Math.PI / 2} size={[4.5, 4.5]} />
      <NeonSign kind="gamepad" color="#b04fff" color2="#ff4fd8" pos={[-18.2, 6.8, -9]} rot={Math.PI / 2} size={[3.6, 3.6]} />
      <NeonSign kind="pow" color="#3dff9a" pos={[18.2, 6.8, -6]} rot={-Math.PI / 2} size={[3.6, 3.6]} />
      <NeonSign kind="glove" color="#ff4fd8" pos={[18.2, 6.4, 2]} rot={-Math.PI / 2} size={[3.2, 3.2]} />

      <Jumbotron pos={[-11.5, 6.6, -16.8]} rot={0.3} title="MÊLÉE" sub="GÉNÉRALE" a="#ff4fd8" b="#5b2bff" />
      <Jumbotron pos={[11.5, 6.6, -16.8]} rot={-0.3} title="SALLE" sub={roomCode} a="#22d3ee" b="#7c3aed" />
      <Jumbotron pos={[-16.8, 6.6, 4]} rot={Math.PI / 2 - 0.3} title="LIVE" sub="● REC" a="#f97316" b="#db2777" />
      <Jumbotron pos={[16.8, 6.6, 4]} rot={-Math.PI / 2 + 0.3} title="K.O. ?" sub="FAITES DU BRUIT" a="#10b981" b="#2563eb" />
    </group>
  )
}
