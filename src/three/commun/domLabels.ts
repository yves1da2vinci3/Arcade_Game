import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

export interface DomLabel {
  /** Conteneur positionné chaque frame (ne pas styliser). */
  wrap: HTMLDivElement
  /** Élément visuel (classe CSS, texte, animations). */
  inner: HTMLDivElement
}

/**
 * Étiquettes DOM au-dessus de la scène, positionnées à la main chaque frame.
 * Plus léger que <Html> de drei : pas de racine React par étiquette.
 */
export function useDomLabels(count: number, className: string): DomLabel[] {
  const gl = useThree((s) => s.gl)
  const labels = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const wrap = document.createElement('div')
        Object.assign(wrap.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none', willChange: 'transform' })
        const inner = document.createElement('div')
        inner.className = className
        wrap.appendChild(inner)
        return { wrap, inner }
      }),
    [count, className],
  )
  useEffect(() => {
    const host = gl.domElement.parentElement
    labels.forEach((l) => host?.appendChild(l.wrap))
    return () => labels.forEach((l) => l.wrap.remove())
  }, [gl, labels])
  return labels
}

const v = new THREE.Vector3()

/** Place l'étiquette sur la projection écran d'un point du monde. `pad` évite les bandes HUD haut / bas. */
export function placeLabel(
  wrap: HTMLElement,
  world: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
  pad?: { top?: number; bottom?: number },
) {
  v.copy(world).project(camera)
  // Derrière la caméra, ou trop sur les bords : on masque plutôt que de laisser une pastille orpheline
  if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) {
    wrap.style.visibility = 'hidden'
    return
  }
  wrap.style.visibility = 'visible'
  const x = ((v.x + 1) / 2) * width
  let y = ((1 - v.y) / 2) * height
  if (pad) {
    const top = pad.top ?? 0
    const bottom = pad.bottom ?? 0
    y = Math.min(Math.max(y, top), Math.max(top, height - bottom))
  }
  wrap.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
}
