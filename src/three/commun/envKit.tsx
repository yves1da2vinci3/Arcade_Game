/** Outils communs des décors de Chat & Souris : texture peinte au canvas, tirage pseudo-aléatoire stable. */
import * as THREE from 'three'

type Draw = (g: CanvasRenderingContext2D, s: number) => void

/** Texture canvas carrée, répétée `repeat` fois. */
export function canvasTex(size: number, draw: Draw, repeat: [number, number] = [1, 1], srgb = true) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Générateur pseudo-aléatoire stable (mêmes décors à chaque partie). */
export function rng(seed: number) {
  let x = seed || 1
  return () => {
    x = (x * 16807) % 2147483647
    return (x - 1) / 2147483646
  }
}
