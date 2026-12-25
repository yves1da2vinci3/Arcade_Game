/**
 * Premier plan flou de la section 3 : branches, lanternes et piliers qui passent tout près de la caméra pendant qu'elle tourne.
 * Chacun s'efface dès qu'il approche des persos à l'écran.
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { RelaisSim } from '../../game/relais/sim'
import { canvasTex, rng } from '../chase/envKit'
import { monde } from './chemin'

type Sorte = 'branche' | 'lanterne' | 'pilier'
/** Abscisse, hauteur au-dessus du sol, distance vers la caméra, taille. */
const LISTE: [Sorte, number, number, number, number][] = [
  ['branche', 94, 4.1, 4.6, 3.6],
  ['pilier', 99.5, 0.2, 5.2, 7],
  ['lanterne', 103, 4.4, 4.8, 1.3],
  ['branche', 107.5, 4.5, 5, 3.8],
  ['pilier', 111.5, 1.5, 4.8, 7],
  ['lanterne', 114.5, 5.4, 4.2, 1.2],
  ['branche', 121, 8.6, 4.4, 3.8],
  ['pilier', 124.5, 4.6, 5, 7],
  ['lanterne', 128, 8.2, 4.4, 1.3],
  ['branche', 134.5, 8.4, 5.4, 4.2],
  ['lanterne', 138.5, 7.3, 4.2, 1.2],
  ['branche', 141.5, 7.9, 4.4, 3.4],
]

/** Dessins de quelques dizaines de points : l'agrandissement fait le flou. */
function dessins(): Record<Sorte, THREE.Texture> {
  const branche = canvasTex(72, (g, s) => {
    const R = rng(4)
    g.clearRect(0, 0, s, s)
    g.strokeStyle = 'rgba(48,24,40,0.95)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(s, 12)
    g.quadraticCurveTo(s * 0.6, 14, s * 0.14, 40)
    g.stroke()
    for (let i = 0; i < 46; i++) {
      const u = R()
      g.fillStyle = ['rgba(232,120,160,0.75)', 'rgba(196,84,128,0.75)', 'rgba(255,168,190,0.7)'][i % 3]
      g.beginPath()
      g.arc(8 + u * (s - 18), 38 - u * 24 + (R() - 0.4) * 22, 2.5 + R() * 3, 0, 7)
      g.fill()
    }
  })
  const lanterne = canvasTex(40, (g, s) => {
    g.clearRect(0, 0, s, s)
    const k = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.46)
    k.addColorStop(0, 'rgba(255,232,180,0.95)')
    k.addColorStop(0.55, 'rgba(255,184,110,0.8)')
    k.addColorStop(1, 'rgba(255,140,80,0)')
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  })
  const pilier = canvasTex(48, (g, s) => {
    g.clearRect(0, 0, s, s)
    const k = g.createLinearGradient(s * 0.4, 0, s * 0.6, 0)
    k.addColorStop(0, 'rgba(92,20,28,0)')
    k.addColorStop(0.3, 'rgba(120,26,30,0.95)')
    k.addColorStop(0.7, 'rgba(70,14,30,0.95)')
    k.addColorStop(1, 'rgba(50,10,26,0)')
    g.fillStyle = k
    g.fillRect(0, 2, s, s)
  })
  return { branche, lanterne, pilier }
}

export function PremierPlan({ sim }: { sim: RelaisSim }) {
  const camera = useThree((s) => s.camera)
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(dessins, [])
  const pts = useMemo(() => LISTE.map(([, x, y, z]) => monde(x, y, z)), [])
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), p: [new THREE.Vector3(), new THREE.Vector3()] }), [])
  useFrame(() => {
    const g = ref.current
    if (!g) return
    g.visible = sim.section === 2
    if (!g.visible) return
    sim.duo.forEach((p, i) => monde(p.x, p.y + 0.9, 0, tmp.p[i]).project(camera))
    g.children.forEach((c, i) => {
      const [kind, , , , size] = LISTE[i]
      tmp.v.copy(pts[i])
      const depth = tmp.v.distanceTo(camera.position)
      tmp.v.project(camera)
      // Demi-encombrement à l'écran, en largeur ; un pilier barre toute la hauteur
      const half = (kind === 'pilier' ? 0.1 : 0.42) * (size / depth) * 1.9
      const far = Math.min(...tmp.p.map((p) => Math.hypot(tmp.v.x - p.x, kind === 'pilier' ? 0 : (tmp.v.y - p.y) * 0.75)))
      const o = Math.min(1, Math.max(0, (far - half - 0.12) / 0.2)) * Math.min(1, Math.max(0, (depth - 2) / 1.5))
      const m = (c as THREE.Sprite).material
      m.opacity = o * 0.92
      c.visible = o > 0.01
    })
  }, -0.2)
  return (
    <group ref={ref}>
      {LISTE.map(([kind, , , , size], i) => (
        <sprite key={i} position={pts[i]} scale={[size, kind === 'pilier' ? 30 : size, 1]} renderOrder={5}>
          <spriteMaterial map={tex[kind]} depthWrite={false} fog={false} transparent />
        </sprite>
      ))}
    </group>
  )
}
