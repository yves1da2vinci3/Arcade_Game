/** Marque lumineuse au sol, à la couleur du joueur, là où sa consigne l'envoie (guide.ts). Rien au-dessus du vide, rien pour un bot. */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { dessus } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { consigne } from '../../game/relais/guide'
import { cap, monde } from './chemin'

const ANNEAU = new THREE.TorusGeometry(1, 0.075, 8, 44).rotateX(Math.PI / 2)
/** Flèche vers le sol : lisible de profil, quand la vue plate écrase l'anneau. */
const FLECHE = new THREE.ConeGeometry(0.2, 0.32, 4).rotateX(Math.PI)

/** Sol sous cette abscisse, ou `null` au-dessus du vide. */
function sol(sim: RelaisSim, x: number) {
  let h: number | null = null
  for (const q of sim.solids) if (q.on && q.kind !== 'porte' && q.kind !== 'panneau' && x >= q.x0 && x <= q.x1) h = Math.max(h ?? -99, dessus(q, x))
  return h
}

export function Marques({ sim }: { sim: RelaisSim }) {
  return (
    <>
      {sim.players.map((p) => (
        <Marque key={p.idx} sim={sim} idx={p.idx} />
      ))}
    </>
  )
}

function Marque({ sim, idx }: { sim: RelaisSim; idx: number }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ x: 0, k: 0 })
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(sim.players[idx].color).multiplyScalar(1.35), transparent: true, depthWrite: false, toneMapped: false }), [sim, idx])
  useFrame(({ clock }, raw) => {
    const g = ref.current
    if (!g) return
    const p = sim.players[idx]
    const s = st.current
    const c = p.bot ? null : consigne(sim, p)
    const x = c?.x
    const h = x === undefined ? null : sol(sim, x)
    const show = x !== undefined && h !== null && Math.abs(p.x - x) > 0.5
    // La marque s'éteint avant de changer de place
    const moved = x !== undefined && Math.abs(x - s.x) > 0.05
    if (show && moved && s.k < 0.05) s.x = x
    const to = show && !(moved && s.x !== x) ? 1 : 0
    s.k += (to - s.k) * (1 - Math.exp(-Math.min(raw, 0.05) * 14))
    const y = sol(sim, s.x)
    g.visible = s.k > 0.02 && y !== null
    if (!g.visible) return
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 4.5)
    monde(s.x, y! + 0.05, 0, g.position)
    g.rotation.y = cap(s.x)
    // Deux marques au même endroit : l'une dans l'autre, une flèche plus haute que l'autre
    const ancre = p.role === 'ancre'
    const [anneau, fleche] = g.children
    anneau.scale.setScalar((ancre ? 0.6 : 0.44) * (0.92 + 0.1 * pulse))
    fleche.position.y = (ancre ? 0.72 : 0.3) + 0.14 * pulse
    mat.opacity = s.k
  })
  return (
    <group ref={ref}>
      <mesh geometry={ANNEAU} material={mat} renderOrder={2} />
      <mesh geometry={FLECHE} material={mat} renderOrder={3} />
    </group>
  )
}
