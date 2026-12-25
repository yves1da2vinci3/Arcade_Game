/** Éclaboussures, poudreuse et éclats de glace : un seul lot de grains, lancés par les événements de la simulation. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RelaisSim, Runner } from '../../game/relais/sim'
import { monde } from './chemin'

const N = 160
export function Gerbes({ sim }: { sim: RelaisSim }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const st = useMemo(() => ({ i: 0, o: new THREE.Object3D(), c: new THREE.Color(), poudre: 0, list: Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 9, dur: 1, s: 0.05 })) }), [])
  const lancer = (x: number, y: number, n: number, up: number, wide: number, size: number, color: string, vx = 0) => {
    for (let k = 0; k < n; k++) {
      const g = st.list[st.i]
      const a = Math.random() * Math.PI * 2
      const r = wide * (0.3 + Math.random() * 0.7)
      monde(x + Math.cos(a) * 0.2, y, Math.sin(a) * 0.2, g.p)
      monde(x + Math.cos(a) * 0.2 + Math.cos(a) * r + vx, y, Math.sin(a) * (0.2 + r), g.v).sub(g.p)
      g.v.y = up * (0.45 + Math.random() * 0.55)
      g.t = 0
      g.dur = 0.45 + Math.random() * 0.45
      g.s = size * (0.6 + Math.random() * 0.8)
      ref.current?.setColorAt(st.i, st.c.set(color))
      st.i = (st.i + 1) % N
    }
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }
  useEffect(
    () =>
      sim.on((e) => {
        const p: Runner | undefined = 'who' in e ? sim.players[e.who] : undefined
        if (!p) return
        if (e.type === 'splash') lancer(p.x, sim.eau, 60, 6, 1.7, 0.075, '#d8fbff')
        else if (e.type === 'glacon') lancer(p.x, p.y + 1.4, 26, 2.4, 2, 0.06, '#d4ecff')
        else if (e.type === 'land' && p.grounded?.glisse) lancer(p.x, p.y + 0.05, 14, 1.5, 1.2, 0.07, '#ffffff')
        else if (e.type === 'land' && (p.grounded?.kind === 'baquet' || p.grounded?.kind === 'radeau')) lancer(p.x, sim.eau + 0.1, 16, 2.6, 1.8, 0.055, '#d8fbff')
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sim],
  )
  useFrame((_, raw) => {
    const m = ref.current
    if (!m) return
    const dt = Math.min(raw, 0.05)
    // Poudreuse sous les pieds de qui glisse
    st.poudre += dt
    if (st.poudre > 0.05) {
      st.poudre = 0
      for (const p of sim.duo) if (p.state === 'run' && p.grounded?.glisse && Math.abs(p.vx) > 2.5) lancer(p.x - 0.2 * p.face, p.y + 0.04, 3, 1.3, 0.4, 0.04, '#ffffff', -0.5 * Math.sign(p.vx))
    }
    st.list.forEach((g, i) => {
      g.t += dt
      const k = 1 - g.t / g.dur
      if (k > 0) {
        g.v.y -= 11 * dt
        g.p.addScaledVector(g.v, dt)
      }
      st.o.position.copy(g.p)
      st.o.scale.setScalar(k > 0 ? g.s * Math.min(1, k * 2.5) : 0)
      st.o.updateMatrix()
      m.setMatrixAt(i, st.o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial roughness={0.35} transparent opacity={0.9} emissive="#9fc6e8" emissiveIntensity={0.25} />
    </instancedMesh>
  )
}
