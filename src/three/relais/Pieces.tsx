/** Pièces Sculta : `Piece` pour ce qui bouge, `Fixe` pour le décor immobile, fusionné par matière. */
import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { matiere, sansOmbre } from './materiaux'
import { PIECES, type PieceId } from './listePieces'

const url = (id: PieceId) => `${import.meta.env.BASE_URL}models/relais/decor/${id}.glb`
for (const id of PIECES) useGLTF.preload(url(id))

type Part = { mat: string; geo: THREE.BufferGeometry }
const parts = (scene: THREE.Object3D) => {
  const out: Part[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) out.push({ mat: (m.material as THREE.Material).name, geo: m.geometry })
  })
  return out
}

export function Piece({ id, shadow = true }: { id: PieceId; shadow?: boolean }) {
  const { scene } = useGLTF(url(id))
  const list = useMemo(() => parts(scene), [scene])
  return (
    <>
      {list.map((p) => (
        <mesh key={p.mat} geometry={p.geo} material={matiere(p.mat)} castShadow={shadow && !sansOmbre(p.mat)} receiveShadow />
      ))}
    </>
  )
}

export interface Pose {
  id: PieceId
  at: [number, number, number]
  ry?: number
  s?: number | [number, number, number]
  /** Teinte multipliée à la couleur de la matière. */
  tint?: string
}

export function Fixe({ poses, shadow = true }: { poses: Pose[]; shadow?: boolean }) {
  const files = useGLTF(PIECES.map(url))
  const merged = useMemo(() => {
    const src = new Map(PIECES.map((id, i) => [id as string, parts(files[i].scene)]))
    const by = new Map<string, THREE.BufferGeometry[]>()
    const m = new THREE.Matrix4()
    for (const p of poses) {
      const s = typeof p.s === 'object' ? p.s : [p.s ?? 1, p.s ?? 1, p.s ?? 1]
      m.compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry ?? 0), new THREE.Vector3(...s))
      const tint = p.tint ? new THREE.Color(p.tint) : null
      for (const q of src.get(p.id)!) {
        const g = q.geo.clone().applyMatrix4(m)
        if (tint) {
          const c = g.getAttribute('color')
          for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b)
        }
        const l = by.get(q.mat)
        if (l) l.push(g)
        else by.set(q.mat, [g])
      }
    }
    return [...by].map(([mat, l]) => {
      const geo = mergeGeometries(l)!
      for (const g of l) g.dispose()
      return { mat, geo }
    })
    // Décor constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files])
  useEffect(() => () => merged.forEach((p) => p.geo.dispose()), [merged])
  return (
    <>
      {merged.map((p) => (
        <mesh key={p.mat} geometry={p.geo} material={matiere(p.mat)} castShadow={shadow && !sansOmbre(p.mat)} receiveShadow />
      ))}
    </>
  )
}
