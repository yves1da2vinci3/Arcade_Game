/** Eau : surface des bains, chutes d'eau du canyon, vapeur. Shaders légers, sans reflet calculé. */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RelaisSim } from '../../game/relais/sim'
import { canvasTex, rng } from '../commun/envKit'
import { monde } from './chemin'
import type { RelaisFx } from './scene'

const NOISE = /* glsl */ `
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`

const surface = () =>
  new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]),
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float t; varying vec3 vW;${NOISE}
void main() {
  vec2 p = vW.xz;
  float a = n(p * 1.1 + vec2(t * 0.35, t * 0.12)) + 0.5 * n(p * 2.7 - vec2(t * 0.3, t * 0.42));
  float b = n(p * vec2(0.8, 2.4) + vec2(-t * 0.25, a * 1.6));
  vec3 e = normalize(cameraPosition - vW);
  float fres = pow(1.0 - clamp(e.y, 0.0, 1.0), 3.0);
  vec3 col = mix(vec3(0.045, 0.23, 0.25), vec3(0.16, 0.46, 0.46), a * 0.55);
  col = mix(col, vec3(0.42, 0.66, 0.64), fres * 0.5);
  // Lignes claires des rides, éclats chauds des lanternes
  float r = smoothstep(0.035, 0.0, abs(a - 0.78)) * 0.5 + smoothstep(0.02, 0.0, abs(b - 0.55)) * 0.35;
  col += vec3(0.7, 0.92, 0.9) * r * 0.35;
  float g = smoothstep(0.72, 1.0, n(p * vec2(2.6, 8.0) + vec2(t * 0.5 + a * 2.0, -t * 0.4 + b * 2.5))) * smoothstep(0.45, 0.7, n(p * 0.16 + 3.0));
  col += vec3(1.5, 0.85, 0.36) * g * 0.6;
  gl_FragColor = vec4(col, 0.93);
#include <fog_fragment>
}`,
  })
const rideau = () =>
  new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, k: { value: 1 }, a: { value: 0.9 } }]),
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec2 vU; varying vec3 vP;
void main() { vU = uv; vP = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float t, k, a; varying vec2 vU; varying vec3 vP;${NOISE}
void main() {
  float s = n(vec2(vP.x * 5.0, vP.y * 0.5 + t * 4.2)) * 0.6 + n(vec2(vP.x * 14.0, vP.y * 0.9 + t * 6.0)) * 0.4;
  float edge = smoothstep(0.0, 0.16, vU.x + (s - 0.5) * 0.12) * smoothstep(1.0, 0.84, vU.x + (s - 0.5) * 0.12);
  // Elle s'arrête par le haut et repart de même
  float cut = smoothstep(1.0 - k - 0.08, 1.0 - k + 0.02, 1.0 - vU.y + (s - 0.5) * 0.1 + (k > 0.98 ? 1.0 : 0.0));
  vec3 col = mix(vec3(0.42, 0.66, 0.72), vec3(0.96, 1.0, 1.0), smoothstep(0.3, 0.75, s));
  gl_FragColor = vec4(col, a * edge * cut * smoothstep(0.02, 0.35, k) * (0.55 + 0.45 * s) * smoothstep(0.0, 0.08, vU.y));
#include <fog_fragment>
}`,
  })

/** Hauteur affichée ; dans une section sans eau à elle, elle dort au fond. */
const niveau = (sim: RelaisSim) => (sim.eau > -50 ? sim.eau : -5.2)

/** Niveau de l'eau : suit la vanne. En 2D, la coupe se voit sur la tranche. */
export function Bassin({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const top = useRef<THREE.Mesh>(null)
  const cut = useRef<THREE.Mesh>(null)
  const mat = useMemo(surface, [])
  const deep = useMemo(() => new THREE.MeshBasicMaterial({ color: '#2f7f82', transparent: true, opacity: 0.6, depthWrite: false }), [])
  useFrame(({ clock }) => {
    mat.uniforms.t.value = clock.elapsedTime
    const y = niveau(sim) + Math.sin(clock.elapsedTime * 0.8) * 0.02
    top.current?.position.set(fx.focus.x, y, fx.focus.z)
    const c = cut.current
    if (!c) return
    c.visible = fx.plat > 0.02
    monde(fx.s, y - 5, 1.75, c.position)
    c.rotation.y = fx.cap
    deep.opacity = 0.62 * fx.plat
  })
  return (
    <>
      <mesh ref={top} rotation-x={-Math.PI / 2} material={mat} renderOrder={1}>
        <planeGeometry args={[130, 130]} />
      </mesh>
      <mesh ref={cut} material={deep} renderOrder={3}>
        <planeGeometry args={[70, 10]} />
      </mesh>
    </>
  )
}

/** Chute d'eau. `force` : 0 arrêtée, 1 en plein (toujours pleine sans elle). */
export function Chute({ w, h, force, alpha = 0.9 }: { w: number; h: number; force?: () => number; alpha?: number }) {
  const mat = useMemo(rideau, [])
  mat.uniforms.a.value = alpha
  useFrame(({ clock }) => {
    mat.uniforms.t.value = clock.elapsedTime
    if (force) mat.uniforms.k.value = force()
  })
  return (
    <mesh material={mat} renderOrder={2}>
      <planeGeometry args={[w, h]} />
    </mesh>
  )
}

/** Volutes qui montent de l'eau, autour du cadre. */
export function Vapeur({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const ref = useRef<THREE.Group>(null)
  const tex = useMemo(
    () =>
      canvasTex(128, (g, s) => {
        g.clearRect(0, 0, s, s)
        const R = rng(8)
        for (let i = 0; i < 26; i++) {
          const [t, d, r] = [R() * 6.28, s * 0.3 * R(), s * (0.1 + 0.1 * R())]
          const [x, y] = [s / 2 + Math.cos(t) * d, s / 2 + Math.sin(t) * d * 0.7]
          const k = g.createRadialGradient(x, y, 0, x, y, r)
          k.addColorStop(0, 'rgba(232,248,244,0.16)')
          k.addColorStop(1, 'rgba(232,248,244,0)')
          g.fillStyle = k
          g.fillRect(0, 0, s, s)
        }
      }),
    [],
  )
  const puffs = useMemo(() => {
    const R = rng(12)
    return Array.from({ length: 22 }, (_, i) => ({ x: i * 2.1, z: [-1.9, -3.6, -5.5, 2.3][i % 4], s: 2.4 + R() * 2.2, v: 0.09 + R() * 0.07, a: R() }))
  }, [])
  useFrame(({ clock }) => {
    ref.current?.children.forEach((c, i) => {
      const p = puffs[i]
      const u = (clock.elapsedTime * p.v + p.a) % 1
      const x = fx.s + ((((p.x - fx.s) % 46) + 46) % 46) - 23
      monde(x + Math.sin(u * 4 + i) * 0.5, niveau(sim) + 0.2 + u * 3.4, p.z, c.position)
      c.scale.setScalar(p.s * (0.6 + u))
      ;(c as THREE.Sprite).material.opacity = Math.sin(u * Math.PI) * (p.z > 0 ? 0.35 : 0.85) * (1 - 0.8 * fx.plat)
    })
  })
  return (
    <group ref={ref}>
      {puffs.map((_, i) => (
        <sprite key={i} renderOrder={4}>
          <spriteMaterial map={tex} depthWrite={false} transparent fog={false} />
        </sprite>
      ))}
    </group>
  )
}
