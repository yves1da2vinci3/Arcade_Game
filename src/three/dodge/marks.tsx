/**
 * Marques au sol de Dodgeball Royale : porteur de la balle d'or (anneau doré et colonne de lumière), joueur brouillé
 * (anneau qui grésille), balle lâchée par un éliminé (éclair à sa couleur). Aucun texte.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { canvasTex } from '../commun/envKit'
import { useDodge } from './context'

const GOLD = new THREE.Color('#ffc23a')

/** Balle d'or : colonne de lumière sur son porteur (grande) ou sur la balle au sol (petite), anneau doré. */
export function GoldMark() {
  const { sim } = useDodge()
  const ref = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Group>(null)
  const st = useRef({ k: 0, held: 0 })
  const { tex, beamMat, ringMat } = useMemo(() => {
    const t = canvasTex(64, (g, s) => {
      const k = g.createLinearGradient(0, s, 0, 0)
      k.addColorStop(0, 'rgba(255,255,255,0.7)')
      k.addColorStop(0.35, 'rgba(255,255,255,0.22)')
      k.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = k
      g.fillRect(0, 0, s, s)
    })
    t.wrapT = THREE.ClampToEdgeWrapping
    return {
      tex: t,
      beamMat: new THREE.MeshBasicMaterial({ map: t, color: GOLD.clone().multiplyScalar(1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }),
      ringMat: new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(1.9), transparent: true, depthWrite: false, toneMapped: false }),
    }
  }, [])
  useEffect(
    () => () => {
      tex.dispose()
      beamMat.dispose()
      ringMat.dispose()
    },
    [tex, beamMat, ringMat],
  )
  useFrame(({ clock }, dt) => {
    const b = sim.balls.find((o) => o.gold)
    const g = ref.current
    if (!g || !beam.current || !ring.current) return
    const on = !!b && b.state !== 'flying' && b.state !== 'gone' && (sim.phase === 'play' || sim.phase === 'intro')
    const held = !!b && b.state === 'held'
    const s = st.current
    s.k += ((on ? 1 : 0) - s.k) * Math.min(1, dt * 10)
    s.held += ((held ? 1 : 0) - s.held) * Math.min(1, dt * 8)
    g.visible = s.k > 0.02
    if (!b || !g.visible) return
    const p = held ? sim.players[b.owner] : null
    g.position.set(p ? p.x : b.x, 0, p ? p.z : b.z)
    const t = clock.elapsedTime
    const hunt = sim.hunt ? 1 : 0
    beam.current.scale.set(0.5 + s.held * 0.5, 0.5 + s.held * 0.5 + hunt * 0.35, 0.5 + s.held * 0.5)
    beamMat.opacity = s.k * (0.36 + s.held * 0.1 + hunt * 0.15 + Math.sin(t * 5) * 0.07)
    ring.current.scale.setScalar((0.5 + s.held * 0.5) * (1 + Math.sin(t * 5) * 0.05))
    ring.current.rotation.z = t * 1.4
    ringMat.opacity = s.k * 0.95
  })
  return (
    <group ref={ref}>
      <group ref={beam}>
        <mesh position-y={1.9} material={beamMat}>
          <cylinderGeometry args={[0.6, 0.86, 3.8, 28, 1, true]} />
        </mesh>
      </group>
      <group ref={ring} rotation-x={-Math.PI / 2} position-y={0.03}>
        {/* Anneau fendu en quatre : sa rotation se voit */}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} material={ringMat}>
            <ringGeometry args={[0.84, 1.06, 20, 1, (i * Math.PI) / 2, Math.PI / 2 - 0.24]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Joueurs brouillés : deux anneaux brisés qui tressautent autour des pieds, à la couleur inversée. */
export function JamMarks() {
  const { sim } = useDodge()
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    sim.players.forEach((p, i) => {
      const g = refs.current[i]
      if (!g) return
      g.visible = p.jam > 0 && p.state !== 'out'
      if (!g.visible) return
      g.position.set(p.x, 0.045, p.z)
      g.children.forEach((c, k) => {
        c.visible = Math.random() > 0.25
        c.rotation.z = Math.random() * 6.28
        c.scale.setScalar(0.85 + k * 0.28 + Math.random() * 0.2)
      })
    })
  })
  return (
    <>
      {sim.players.map((_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} rotation-x={-Math.PI / 2} visible={false}>
          {[0, 1, 2].map((k) => (
            <mesh key={k}>
              <ringGeometry args={[0.8, 0.9 + k * 0.03, 5 + k * 2, 1, 0, 4.2]} />
              <meshBasicMaterial color={k === 1 ? '#ffffff' : '#c04bff'} toneMapped={false} transparent opacity={0.95} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}

/** Balles lâchées par les éliminés : onde et éclair vertical au bord du terrain, à leur couleur. */
export function GhostFlashes() {
  const { sim } = useDodge()
  const refs = useRef<(THREE.Group | null)[]>([])
  const st = useRef(Array.from({ length: 4 }, () => ({ t: 9 })))
  const next = useRef(0)
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type !== 'ghostDrop') return
        const i = next.current++ % st.current.length
        const g = refs.current[i]
        if (!g) return
        st.current[i].t = 0
        g.position.set(e.x, 0.05, e.z)
        const c = new THREE.Color(sim.players[e.who].color).multiplyScalar(2)
        g.children.forEach((m) => ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(c))
      }),
    [sim],
  )
  useFrame((_, dt) => {
    st.current.forEach((s, i) => {
      const g = refs.current[i]
      if (!g) return
      s.t += dt
      const k = s.t / 0.7
      g.visible = k < 1
      if (!g.visible) return
      const [ring, pole] = g.children as THREE.Mesh[]
      ring.scale.setScalar(0.4 + (1 - (1 - k) * (1 - k)) * 2.2)
      ;(ring.material as THREE.MeshBasicMaterial).opacity = 1 - k
      pole.scale.set(1 - k, 1 + k, 1 - k)
      ;(pole.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k)
    })
  })
  return (
    <>
      {st.current.map((_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} visible={false}>
          <mesh rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.8, 1, 40]} />
            <meshBasicMaterial transparent toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh position-y={1.2}>
            <cylinderGeometry args={[0.18, 0.3, 2.4, 16, 1, true]} />
            <meshBasicMaterial transparent toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </>
  )
}
