/**
 * Décor figé d'une arène : un `Kit` (kit.ts) rempli par `build`, fusionné par matière et affiché avec les matières
 * données. Tout est libéré au changement d'arène.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { canvasTex } from './envKit'
import { Kit } from './kit'
import type { Paint } from './paint'

export interface MatDef {
  paint?: Paint
  size?: number
  /** Relief tiré de la texture (0 : aucun). */
  bump?: number
  rough?: number
  metal?: number
  color?: string
  emissive?: string
  glow?: number
  /** Texture lumineuse (fenêtres, écrans). */
  glowMap?: boolean
  alpha?: boolean
  /** Transparence douce (décalcomanies). */
  blend?: boolean
  double?: boolean
  unlit?: boolean
  noShadow?: boolean
}

function makeMat(d: MatDef): THREE.Material {
  const map = d.paint ? canvasTex(d.size ?? 512, d.paint) : null
  const side = d.double ? THREE.DoubleSide : THREE.FrontSide
  const common = { map, side, color: d.color ?? '#ffffff', vertexColors: true, alphaTest: d.alpha ? 0.4 : 0, transparent: !!d.blend, depthWrite: !d.blend }
  if (d.unlit) return new THREE.MeshBasicMaterial({ ...common, toneMapped: false })
  return new THREE.MeshStandardMaterial({
    ...common,
    roughness: d.rough ?? 0.85,
    metalness: d.metal ?? 0,
    bumpMap: d.bump ? map : null,
    bumpScale: d.bump ?? 1,
    emissive: d.emissive ?? (d.glowMap ? '#ffffff' : '#000000'),
    emissiveMap: d.glowMap ? map : null,
    emissiveIntensity: d.glow ?? (d.emissive || d.glowMap ? 1 : 0),
    polygonOffset: !!d.blend,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}

/** `shadow={false}` : décor lointain, hors du cadre des ombres (il en reçoit, sans en projeter). */
export function Static({ build, mats, shadow = true }: { build: (k: Kit) => void; mats: Record<string, MatDef>; shadow?: boolean }) {
  const parts = useMemo(() => {
    const k = new Kit()
    build(k)
    return k.build().map(({ mat, geo }) => {
      const def = mats[mat]
      if (!def) throw new Error(`matière inconnue : ${mat}`)
      return { mat, geo, def, material: makeMat(def) }
    })
    // Décor constant : construit une fois par montage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(
    () => () => {
      for (const p of parts) {
        p.geo.dispose()
        ;(p.material as THREE.MeshStandardMaterial).map?.dispose()
        p.material.dispose()
      }
    },
    [parts],
  )
  return (
    <>
      {parts.map((p) => (
        <mesh key={p.mat} geometry={p.geo} material={p.material} castShadow={shadow && !p.def.unlit && !p.def.blend && !p.def.noShadow} receiveShadow={!p.def.unlit} />
      ))}
    </>
  )
}
