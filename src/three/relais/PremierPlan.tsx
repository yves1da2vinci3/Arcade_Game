/**
 * Premier plan flou des zones en 2.5D : branches, lanternes et piliers qui passent tout près de la caméra pendant qu'elle tourne.
 * Chacun s'efface dès qu'il approche des persos à l'écran.
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { hauteur, SECTIONS, vueDe } from '../../game/relais/level'
import type { RelaisSim } from '../../game/relais/sim'
import { canvasTex, rng } from '../commun/envKit'
import { monde } from './chemin'
import type { RelaisFx } from './scene'
import { THEMES, type Theme } from './themes'

type Sorte = 'branche' | 'lanterne' | 'pilier'
type Piece = [Sorte, number, number, number, number]
/** Section du gong. Abscisse, hauteur au-dessus du sol, distance vers la caméra, taille. */
const GONG: Piece[] = [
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

/** Ailleurs : une pièce tous les 5 m environ, dans les zones en relief seulement. */
function semer(section: number): Piece[] {
  if (section === 2) return GONG
  const s = SECTIONS[section]
  const R = rng(section + 31)
  const out: Piece[] = []
  let ground = 0
  for (let x = s.start - 1, i = 0; x < s.end + 6; x += 4.4 + R() * 1.6, i++) {
    if (hauteur(x) > -50) ground = hauteur(x)
    if (vueDe(section, x) !== '2.5D') continue
    const kind = (['branche', 'lanterne', 'branche', 'pilier', 'lanterne'] as const)[i % 5]
    const h = { branche: 4.3, pilier: 1, lanterne: 4.6 }[kind]
    out.push([kind, x, ground + h, 4.4 + R() * 0.8, { branche: 3.7, pilier: 7, lanterne: 1.25 }[kind]])
  }
  return out
}

/** Dessins de quelques dizaines de points : l'agrandissement fait le flou. */
function dessins({ tige, feuilles, pilier: bois }: Theme['devant']): Record<Sorte, THREE.Texture> {
  const branche = canvasTex(72, (g, s) => {
    const R = rng(4)
    g.clearRect(0, 0, s, s)
    g.strokeStyle = tige
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(s, 12)
    g.quadraticCurveTo(s * 0.6, 14, s * 0.14, 40)
    g.stroke()
    for (let i = 0; i < 46; i++) {
      const u = R()
      g.fillStyle = feuilles[i % 3]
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
    k.addColorStop(0, `rgba(${bois[0]},0)`)
    k.addColorStop(0.3, `rgba(${bois[0]},0.95)`)
    k.addColorStop(0.7, `rgba(${bois[1]},0.95)`)
    k.addColorStop(1, `rgba(${bois[1]},0)`)
    g.fillStyle = k
    g.fillRect(0, 2, s, s)
  })
  return { branche, lanterne, pilier }
}

export function PremierPlan({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const list = useMemo(() => sim.rangs.map((k) => [k, semer(k)] as const).filter(([, l]) => l.length), [sim])
  const tex = useMemo(() => dessins(THEMES[sim.map].devant), [sim])
  return (
    <>
      {list.map(([k, l]) => (
        <Rideau key={k} sim={sim} fx={fx} section={k} liste={l} tex={tex} />
      ))}
    </>
  )
}

function Rideau({ sim, fx, section, liste, tex }: { sim: RelaisSim; fx: RelaisFx; section: number; liste: Piece[]; tex: Record<Sorte, THREE.Texture> }) {
  const camera = useThree((s) => s.camera)
  const ref = useRef<THREE.Group>(null)
  const pts = useMemo(() => liste.map(([, x, y, z]) => monde(x, y, z)), [liste])
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), p: [new THREE.Vector3(), new THREE.Vector3()] }), [])
  useFrame(() => {
    const g = ref.current
    if (!g) return
    g.visible = sim.section === section && fx.plat < 0.6
    if (!g.visible) return
    sim.duo.forEach((p, i) => monde(p.x, p.y + 0.9, 0, tmp.p[i]).project(camera))
    g.children.forEach((c, i) => {
      const [kind, , , , size] = liste[i]
      tmp.v.copy(pts[i])
      const depth = tmp.v.distanceTo(camera.position)
      tmp.v.project(camera)
      // Demi-encombrement à l'écran, en largeur ; un pilier barre toute la hauteur
      const half = (kind === 'pilier' ? 0.1 : 0.42) * (size / depth) * 1.9
      const far = Math.min(...tmp.p.map((p) => Math.hypot(tmp.v.x - p.x, kind === 'pilier' ? 0 : (tmp.v.y - p.y) * 0.75)))
      // Un pilier ne coupe jamais la scène entre les deux équipiers
      const between = kind === 'pilier' && (tmp.v.x - tmp.p[0].x) * (tmp.v.x - tmp.p[1].x) < 0
      const o = between ? 0 : Math.min(1, Math.max(0, (far - half - 0.12) / 0.2)) * Math.min(1, Math.max(0, (depth - 2) / 1.5))
      const m = (c as THREE.Sprite).material
      m.opacity += (o * (kind === 'pilier' ? 0.7 : 0.92) * Math.max(0, 1 - fx.plat * 2) - m.opacity) * 0.12
      c.visible = o > 0.01 || m.opacity > 0.01
    })
  }, -0.2)
  return (
    <group ref={ref}>
      {liste.map(([kind, , , , size], i) => (
        <sprite key={i} position={pts[i]} scale={[size, kind === 'pilier' ? 30 : size, 1]} renderOrder={5}>
          <spriteMaterial map={tex[kind]} depthWrite={false} fog={false} transparent opacity={0} />
        </sprite>
      ))}
    </group>
  )
}
