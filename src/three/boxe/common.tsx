/** Outils communs aux arènes de Boxe Royale : ambiance du public, assombrissement, portique et fond du plan large. */
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../../game/boxe/SimContext'
import { canvasTex } from '../commun/envKit'
import { RING } from './ringSize'
import type { ArenaFx } from './theme'

/** Niveau du sol de la salle (le tapis du ring est à 0). */
export const FLOOR_Y = -RING.height

/** Ambiance du public (0,22 à 1) : elle monte avec les coups, à fond sur un K.O. ou une fin de manche. */
export function useHype() {
  const sim = useSim()
  const hype = useRef(0.3)
  useEffect(
    () =>
      sim.on((e) => {
        if (e.type === 'hit') hype.current = Math.min(1, hype.current + (e.strong ? 0.55 : 0.12))
        if (e.type === 'ko' || (e.type === 'phase' && e.phase !== 'intro')) hype.current = 1
      }),
    [sim],
  )
  useFrame((_, dt) => {
    hype.current = Math.max(0.22, hype.current - dt * 0.35)
  })
  return hype
}

/**
 * Lumières, brume et fonds peints (`userData.dim`) d'une arène : ils s'éteignent pendant le lancement d'une spéciale.
 * Une lumière animée écrit sa valeur dans `userData.full`.
 */
export function Dim({ fx, children }: { fx: ArenaFx; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const was = useRef(false)
  useFrame(({ scene }) => {
    const on = fx.dim > 0.004
    if (!on && !was.current) return
    was.current = on
    const k = on ? 1 - 0.78 * fx.dim : 1
    ref.current?.traverse((o) => {
      const l = o as THREE.Light
      if (l.isLight) {
        l.userData.full ??= l.intensity
        l.intensity = l.userData.full * k
      } else if (o.userData.dim) {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial
        m.userData.full ??= m.color.clone()
        m.color.copy(m.userData.full).multiplyScalar(k)
      }
    })
    for (const c of [scene.fog?.color, scene.background instanceof THREE.Color ? scene.background : null]) {
      if (!c) continue
      const full = ((scene.userData.dimFull ??= new Map()) as Map<THREE.Color, THREE.Color>).get(c) ?? c.clone()
      scene.userData.dimFull.set(c, full)
      c.copy(full).multiplyScalar(k)
    }
  })
  return <group ref={ref}>{children}</group>
}

/** Groupe décalé en hauteur : `rest` pendant le combat, 0 au plan large. Portique hissé sur ses câbles, fond abaissé. */
export function Lift({ fx, rest, children }: { fx: ArenaFx; rest: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const k = fx.wide * fx.wide * (3 - 2 * fx.wide)
    if (ref.current) ref.current.position.y = rest * (1 - k)
  })
  return <group ref={ref}>{children}</group>
}

/** Fond peint sur un cylindre : `paint` reçoit un canvas large, dont le milieu fait face à la caméra. */
export function Backdrop({ paint, radius, y, h, w = 4096, ch = 768, arc = Math.PI * 2 }: { paint: (g: CanvasRenderingContext2D, w: number, h: number) => void; radius: number; y: number; h: number; w?: number; ch?: number; arc?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = ch
    paint(c.getContext('2d')!, w, ch)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    // Vu de l'intérieur du cylindre : sens inversé
    t.repeat.x = -1
    t.offset.x = 1
    return t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position-y={y + h / 2} userData={{ dim: true }} renderOrder={-2}>
      <cylinderGeometry args={[radius, radius, h, 96, 1, true, Math.PI - arc / 2, arc]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} toneMapped={false} transparent depthWrite={false} />
    </mesh>
  )
}

/** Texture de halo rond (additif). */
export const glowTex = (color: string, mid = 0.35) =>
  canvasTex(128, (g, s) => {
    const c = new THREE.Color(color)
    const rgb = (a: number) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`
    c.convertLinearToSRGB()
    const k = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    k.addColorStop(0, rgb(0.9))
    // Chute rapide puis longue traîne : pas de disque visible sur un décor sombre
    k.addColorStop(0.14, rgb(mid))
    k.addColorStop(0.34, rgb(mid * 0.34))
    k.addColorStop(0.62, rgb(mid * 0.08))
    k.addColorStop(1, rgb(0))
    g.fillStyle = k
    g.fillRect(0, 0, s, s)
  })

/** Halos fixes autour des lampes. */
export function Glows({ at, color, size = 1.6, opacity = 0.5 }: { at: [number, number, number][]; color: string; size?: number; opacity?: number }) {
  const tex = useMemo(() => glowTex(color), [color])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <>
      {at.map((p, i) => (
        <sprite key={i} position={p} scale={[size, size, 1]}>
          <spriteMaterial map={tex} blending={THREE.AdditiveBlending} depthWrite={false} opacity={opacity} fog={false} toneMapped={false} />
        </sprite>
      ))}
    </>
  )
}

/** Faisceaux de projecteurs : cônes additifs, du point `from` vers `to`. `sway` : balancement (rad). */
export function Beams({ list, opacity = 0.14 }: { list: { from: [number, number, number]; to: [number, number, number]; r: number; color: string; sway?: number }[]; opacity?: number }) {
  const ref = useRef<THREE.Group>(null)
  const beams = useMemo(
    () =>
      list.map((b) => {
        const A = new THREE.Vector3(...b.from)
        const d = new THREE.Vector3(...b.to).sub(A)
        const len = d.length()
        const geo = new THREE.CylinderGeometry(0.1, b.r, len, 20, 1, true).translate(0, -len / 2, 0)
        // Bords fondus : la paroi s'efface là où elle est vue de profil
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: new THREE.Color(b.color) }, uA: { value: opacity } },
          vertexShader: `varying vec2 vU; varying vec3 vN, vP;
            void main() { vU = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
          fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vU; varying vec3 vN, vP;
            void main() {
              float edge = pow(abs(dot(normalize(vN), normalize(-vP))), 1.6);
              float fall = vU.y * vU.y * 0.75 + vU.y * 0.25;
              gl_FragColor = vec4(uC, uA * 1.5 * edge * fall);
              #include <colorspace_fragment>
            }`,
        })
        return { ...b, geo, mat, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()) }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list],
  )
  useEffect(
    () => () =>
      beams.forEach((b) => {
        b.geo.dispose()
        b.mat.dispose()
      }),
    [beams],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current?.children.forEach((g, i) => {
      const b = beams[i]
      const m = (g.children[0] as THREE.Mesh).material as THREE.ShaderMaterial
      m.uniforms.uA.value = opacity * (0.85 + 0.15 * Math.sin(t * 0.8 + i * 1.7))
      g.children[0].rotation.set(Math.sin(t * 0.31 + i * 2.1) * (b.sway ?? 0), 0, Math.sin(t * 0.23 + i * 1.3) * (b.sway ?? 0))
    })
  })
  return (
    <group ref={ref}>
      {beams.map((b, i) => (
        <group key={i} position={b.from} quaternion={b.q}>
          <mesh geometry={b.geo}>
            <primitive object={b.mat} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Nuages de brume ou d'embruns : lutins qui montent doucement et se dissipent. */
export function Puffs({ at, color, size, opacity, rise = 0.6, life = 5, additive = false }: { at: [number, number, number][]; color: string; size: number; opacity: number; rise?: number; life?: number; additive?: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(() => glowTex(color, 0.5), [color])
  useEffect(() => () => tex.dispose(), [tex])
  useFrame(({ clock }) => {
    ref.current?.children.forEach((c, i) => {
      const p = at[i]
      const t = (clock.elapsedTime / life + (i * 0.618) % 1) % 1
      c.position.set(p[0] + Math.sin(i * 7.1 + t * 2) * size * 0.14, p[1] + t * rise, p[2])
      c.scale.setScalar(size * (0.7 + 0.6 * t))
      ;((c as THREE.Sprite).material as THREE.SpriteMaterial).opacity = opacity * Math.sin(Math.PI * t)
    })
  })
  return (
    <group ref={ref}>
      {at.map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={tex} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} depthWrite={false} toneMapped={false} fog={false} />
        </sprite>
      ))}
    </group>
  )
}
