/** Guirlandes de lanternes de papier : elles se balancent sur leur fil. Partagées par le Temple et le Toit de Tokyo. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { canvasTex } from '../commun/envKit'

type V3 = [number, number, number]
export interface LanternString {
  a: V3
  b: V3
  n: number
  sag: number
}
const point = ({ a, b, sag }: LanternString, t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)

const RED = new THREE.Color(1.35, 0.2, 0.09)
const CREAM = new THREE.Color(1.5, 1.12, 0.72)

/** `mixed` : lanternes rouges et crème en alternance. */
export function Lanterns({ strings, size = 0.3, mixed = false }: { strings: LanternString[]; size?: number; mixed?: boolean }) {
  const globes = useRef<THREE.InstancedMesh>(null)
  const caps = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => strings.flatMap((s) => Array.from({ length: s.n }, (_, i) => point(s, (i + 0.5) / s.n))), [strings])
  const o = useMemo(() => new THREE.Object3D(), [])
  // Papier plissé, plus clair autour de la flamme
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        const k = g.createLinearGradient(0, 0, 0, s)
        for (const [at, c] of [[0, '#5a5048'], [0.3, '#d8d0c8'], [0.55, '#ffffff'], [0.8, '#cfc6bc'], [1, '#50463e']] as const) k.addColorStop(at, c)
        g.fillStyle = k
        g.fillRect(0, 0, s, s)
        g.fillStyle = 'rgba(60,20,10,0.4)'
        for (let y = 8; y < s; y += 13) g.fillRect(0, y, s, 2.5)
      }),
    [],
  )
  const cap = useMemo(() => new THREE.CylinderGeometry(0.15, 0.15, 0.84, 12, 1), [])
  const wires = useMemo(() => strings.map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => point(s, i / 20))), 24, 0.022, 4)), [strings])
  useEffect(() => () => tex.dispose(), [tex])
  useEffect(() => () => cap.dispose(), [cap])
  useEffect(() => () => wires.forEach((w) => w.dispose()), [wires])
  useEffect(() => {
    const m = globes.current
    if (!m) return
    list.forEach((_, i) => m.setColorAt(i, mixed && i % 2 ? CREAM : RED))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [list, mixed])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    list.forEach((p, i) => {
      o.position.copy(p)
      o.rotation.set(Math.sin(t * 1.1 + i * 1.3) * 0.08, 0, Math.sin(t * 0.8 + i * 2.1) * 0.1)
      o.translateY(-size * 1.15)
      o.scale.setScalar(size / 0.37)
      o.updateMatrix()
      globes.current?.setMatrixAt(i, o.matrix)
      caps.current?.setMatrixAt(i, o.matrix)
    })
    if (globes.current) globes.current.instanceMatrix.needsUpdate = true
    if (caps.current) caps.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={globes} args={[undefined, undefined, list.length]} frustumCulled={false}>
        <sphereGeometry args={[0.37, 18, 12]} />
        <meshBasicMaterial map={tex} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={caps} args={[cap, undefined, list.length]} frustumCulled={false}>
        <meshStandardMaterial color="#2a1812" />
      </instancedMesh>
      {wires.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial color="#1a1014" />
        </mesh>
      ))}
    </>
  )
}
