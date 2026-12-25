/** Zones en 2D : l'image devient une estampe, aplats de couleur, traits d'encre et grain de papier. `fx.plat` dose l'effet. */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform } from 'three'
import type { RelaisFx } from './scene'

const FRAG = /* glsl */ `
uniform float uK;
float lum(vec3 c) { return dot(min(c, vec3(1.0)), vec3(0.3, 0.55, 0.15)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uK < 0.004) { outputColor = inputColor; return; }
  vec2 t = texelSize * max(1.0, resolution.y / 900.0) * 1.15;
  vec3 a = texture2D(inputBuffer, uv + vec2(-t.x, -t.y)).rgb, b = texture2D(inputBuffer, uv + vec2(t.x, -t.y)).rgb;
  vec3 c = texture2D(inputBuffer, uv + vec2(-t.x, t.y)).rgb, d = texture2D(inputBuffer, uv + vec2(t.x, t.y)).rgb;
  float edge = length(vec2(lum(a) - lum(d), lum(b) - lum(c))) + 0.35 * (distance(min(a, 1.0), min(d, 1.0)) + distance(min(b, 1.0), min(c, 1.0)));
  float ink = smoothstep(0.14, 0.42, edge);
  vec3 col = inputColor.rgb;
  float l = max(1e-3, lum(col));
  float s = l * 6.0;
  float q = (floor(s) + smoothstep(0.35, 0.65, fract(s))) / 6.0;
  col *= mix(1.0, max(q, 0.05) / l, 0.85);
  col = mix(vec3(lum(col)), col, 1.22) * 1.06;
  col = mix(col, vec3(0.13, 0.07, 0.16), ink * 0.9);
  vec2 px = uv * resolution;
  float paper = grain(px * 0.35) * 0.5 + grain(px * vec2(0.045, 0.4)) * 0.5;
  col *= 0.95 + 0.1 * paper;
  col = mix(col, col * vec3(1.03, 1.0, 0.92) + vec3(0.018, 0.012, 0.0), 0.8);
  outputColor = vec4(mix(inputColor.rgb, col, uK), inputColor.a);
}`

class EstampeEffect extends Effect {
  constructor() {
    super('Estampe', FRAG, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['uK', new Uniform(0)]]) })
  }
}
export function Estampe({ fx }: { fx: RelaisFx }) {
  const e = useMemo(() => new EstampeEffect(), [])
  useFrame(() => void (e.uniforms.get('uK')!.value = fx.plat))
  return <primitive object={e} />
}
