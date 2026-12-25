/** Couche de neige des toits : une seule nappe par toit, épaisse par endroits, qui laisse voir les tuiles ailleurs. */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { dessus, type SolidDef } from '../../game/relais/terrain'
import { monde } from './chemin'
import { matiere } from './materiaux'

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 41.3 + y * 289.1) * 43758.5453
  return s - Math.floor(s)
}
const bruit = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [x - i, y - j].map((f) => f * f * (3 - 2 * f))
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
/** Du bord du faîte à la rive : [distance vers la caméra, hauteur des tuiles]. */
const PLAT: [number, number][] = [[-1.04, -0.06], [-1, 0.008], [0, 0.012], [0.8, 0.012]]
const PAN = Array.from({ length: 13 }, (_, i): [number, number] => {
  const d = 0.86 + (i / 12) * 1.72
  return [d, d < 1 ? -0.03 : -0.02 - ((d - 1) / 1.5) * 0.84]
})

const RANGS = [...PLAT, ...PAN]

function nappe(s: SolidDef) {
  const w = s.x1 - s.x0
  const n = Math.max(2, Math.round(w / 0.17))
  const pos: number[] = []
  const idx: number[] = []
  const v = new THREE.Vector3()
  const rows = RANGS.length + 2
  for (let i = 0; i <= n; i++) {
    const x = s.x0 + (i / n) * w
    const y = dessus(s, x)
    const bout = Math.min(1, Math.min(i, n - i) / 1.5)
    for (const [d, h] of PLAT) {
      monde(x, y + h, d, v)
      pos.push(v.x, v.y, v.z)
    }
    PAN.forEach(([d, h], j) => {
      const u = j / (PAN.length - 1)
      // Elle tient au faîte et s'amasse à la rive ; entre les deux, elle a glissé par plaques
      const tas = 0.62 * bruit(x * 0.55, d * 0.9) + 0.38 * bruit(x * 1.7 + 9, d * 1.8)
      const k = tas + 0.62 * Math.max(0, 1 - u * 4.2) + 0.5 * Math.max(0, u * 2.2 - 1.2) - 0.62
      const ep = (0.04 + Math.min(0.17, Math.max(-0.4, k * 0.75))) * bout + (1 - bout) * -0.12
      monde(x, y + h + ep + (u < 0.1 ? -0.02 : 0.05), d, v)
      pos.push(v.x, v.y, v.z)
    })
    // Bourrelet de la rive, puis le dessous
    const [d, h] = RANGS[RANGS.length - 1]
    const e = 0.62 * bruit(x * 0.55, d * 0.9) + 0.38 * bruit(x * 1.7 + 9, d * 1.8)
    for (const [dz, dy] of [[0.06, -0.02 - 0.06 * e], [-0.02, -0.14]]) {
      monde(x, y + h + dy, d + dz, v)
      pos.push(v.x, v.y, v.z)
    }
    if (i) for (let j = 0; j < rows - 1; j++) {
      const a = (i - 1) * rows + j
      idx.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, (_, i) => [((Math.floor(i / rows) / n) * w) / 2.2, (i % rows) / 11]).flat(), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function NeigeToits({ sols }: { sols: SolidDef[] }) {
  const geos = useMemo(() => sols.map(nappe), [sols])
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  return (
    <>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={matiere('snow')} receiveShadow />
      ))}
    </>
  )
}
