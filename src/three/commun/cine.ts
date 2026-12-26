import type * as THREE from 'three'

/**
 * Caméra de cinéma, outil de développement (tournage de la vidéo promo, arcade-party-promo/capture).
 * Si `window.__cine` est une fonction, elle est appelée à la fin de chaque rig de caméra, après le plan du jeu,
 * et peut imposer position, visée et champ. Sans elle (cas normal, et toujours en production), rien ne change.
 */
type CineFn = (camera: THREE.PerspectiveCamera) => void

export function applyCine(camera: THREE.Camera) {
  if (!import.meta.env.DEV) return
  const fn = (window as unknown as { __cine?: CineFn }).__cine
  if (typeof fn !== 'function') return
  const cam = camera as THREE.PerspectiveCamera
  const fov = cam.fov
  fn(cam)
  if (cam.fov !== fov) cam.updateProjectionMatrix()
}
