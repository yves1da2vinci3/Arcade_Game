/** Pièces Sculta : `Piece` pour ce qui bouge, `Fixe` pour le décor immobile, fusionné par matière. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { matiere, sansOmbre } from './materiaux'
import type { PieceId } from './listePieces'

const url = (id: PieceId) => `${import.meta.env.BASE_URL}models/relais/decor/${id}.glb`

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

/** `n` exemplaires de la même pièce, replacés à chaque image par `at`. */
export function Essaim({ id, n, at }: { id: PieceId; n: number; at: (i: number, o: THREE.Object3D) => void }) {
  const { scene } = useGLTF(url(id))
  const list = useMemo(() => parts(scene), [scene])
  const ref = useRef<THREE.Group>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    for (let i = 0; i < n; i++) {
      at(i, o)
      o.updateMatrix()
      for (const c of ref.current?.children ?? []) (c as THREE.InstancedMesh).setMatrixAt(i, o.matrix)
    }
    for (const c of ref.current?.children ?? []) (c as THREE.InstancedMesh).instanceMatrix.needsUpdate = true
  })
  return (
    <group ref={ref}>
      {list.map((p) => (
        <instancedMesh key={p.mat} args={[p.geo, matiere(p.mat), n]} castShadow receiveShadow frustumCulled={false} />
      ))}
    </group>
  )
}

export interface Pose {
  id: PieceId
  at: [number, number, number]
  ry?: number
  /** Pente, dans le plan du parcours. */
  rz?: number
  s?: number | [number, number, number]
  /** Teinte multipliée à la couleur de la matière. */
  tint?: string
}

export function Fixe({ poses, shadow = true }: { poses: Pose[]; shadow?: boolean }) {
  const ids = useMemo(() => [...new Set(poses.map((p) => p.id))], [poses])
  const files = useGLTF(ids.map(url))
  const merged = useMemo(() => {
    const src = new Map(ids.map((id, i) => [id as string, parts(files[i].scene)]))
    const by = new Map<string, THREE.BufferGeometry[]>()
    const m = new THREE.Matrix4()
    for (const p of poses) {
      const s = typeof p.s === 'object' ? p.s : [p.s ?? 1, p.s ?? 1, p.s ?? 1]
      m.compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.ry ?? 0, p.rz ?? 0, 'YXZ')), new THREE.Vector3(...s))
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
