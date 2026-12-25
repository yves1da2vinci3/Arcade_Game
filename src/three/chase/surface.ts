/**
 * Peau d'un perso, pour que les mains et les corps se touchent sans se traverser.
 *
 * Au premier usage d'un modèle, chaque os reçoit une table : la distance de son axe à la peau, selon la hauteur le long de l'os et
 * l'angle autour de lui. Elle est lue sur le vrai maillage, donc juste pour chaque carrure, et suit l'os dans toutes les poses.
 */
import * as THREE from 'three'

const NH = 12
const NA = 24
/** Os et point vers lequel va leur axe (sans suivant : vertical). */
const PARTS: Record<string, string | null> = { body: null, torso: null, chest: null, head: null, shL: 'elL', shR: 'elR', elL: 'handL', elR: 'handR', legL: 'kneeL', legR: 'kneeR', kneeL: 'footL', kneeR: 'footR', handL: 'digMiddle1L', handR: 'digMiddle1R' }

export interface Part {
  name: string
  /** Axe de l'os et repère autour de lui, dans le repère de l'os. */
  u: THREE.Vector3
  e1: THREE.Vector3
  e2: THREE.Vector3
  lo: number
  hi: number
  r: Float32Array
}
export type Skin = Part[]

const CACHE = new WeakMap<THREE.BufferGeometry, { skin: Skin; hands: Record<string, THREE.Vector3[]> }>()

function build(meshes: THREE.SkinnedMesh[]) {
  const skel = meshes[0].skeleton
  const pts = new Map<string, THREE.Vector3[]>()
  const v = new THREE.Vector3()
  for (const m of meshes) {
    const { position, skinIndex, skinWeight } = m.geometry.attributes
    // Les sommets peuvent servir à plusieurs morceaux : seulement ceux de ce morceau
    const ix = m.geometry.index!
    const seen = new Set<number>()
    for (let k = 0; k < ix.count; k++) seen.add(ix.getX(k))
    for (const i of seen) {
      let b = 0
      let w = -1
      for (let k = 0; k < 4; k++)
        if (skinWeight.getComponent(i, k) > w) {
          w = skinWeight.getComponent(i, k)
          b = skinIndex.getComponent(i, k)
        }
      const name = skel.bones[b].name
      if (!(name in PARTS)) continue
      v.fromBufferAttribute(position, i).applyMatrix4(m.bindMatrix).applyMatrix4(skel.boneInverses[b])
      const l = pts.get(name)
      if (l) l.push(v.clone())
      else pts.set(name, [v.clone()])
    }
  }
  const out: Skin = []
  for (const [name, to] of Object.entries(PARTS)) {
    const list = pts.get(name)
    if (!list || list.length < 20) continue
    const next = to ? skel.bones.find((b) => b.name === to) : null
    const u = next ? next.position.clone().normalize() : new THREE.Vector3(0, 1, 0)
    const e1 = new THREE.Vector3(0, 0, 1).addScaledVector(u, -u.z).normalize()
    const e2 = new THREE.Vector3().crossVectors(u, e1)
    const h = list.map((p) => p.dot(u)).sort((a, b) => a - b)
    const lo = h[Math.floor(h.length * 0.01)]
    const hi = h[Math.floor(h.length * 0.99)]
    const r = new Float32Array(NH * NA)
    for (const p of list) {
      const i = Math.min(NH - 1, Math.max(0, Math.floor(((p.dot(u) - lo) / (hi - lo)) * NH)))
      const a = Math.atan2(p.dot(e2), p.dot(e1)) / (Math.PI * 2) + 1
      const j = Math.floor(a * NA) % NA
      r[i * NA + j] = Math.max(r[i * NA + j], Math.hypot(p.dot(e1), p.dot(e2)))
    }
    // Cases vides : moyenne des voisines connues
    for (let pass = 0; pass < NA && r.some((x) => x === 0); pass++) {
      const old = r.slice()
      for (let i = 0; i < NH; i++)
        for (let j = 0; j < NA; j++) {
          if (old[i * NA + j]) continue
          let s = 0
          let n = 0
          for (const [di, dj] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const x = i + di < 0 || i + di >= NH ? 0 : old[(i + di) * NA + ((j + dj + NA) % NA)]
            if (x) {
              s += x
              n++
            }
          }
          if (n) r[i * NA + j] = s / n
        }
    }
    out.push({ name, u, e1, e2, lo, hi, r })
  }
  return { skin: out, hands: { L: pts.get('handL') ?? [], R: pts.get('handR') ?? [] } }
}

/** Peau du modèle d'une instance, et sommets de ses mains (repère de l'os) ; calculés une fois par modèle. */
export function skinOf(root: THREE.Object3D): { skin: Skin; hands: Record<string, THREE.Vector3[]> } {
  const meshes: THREE.SkinnedMesh[] = []
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh)
  })
  if (!meshes.length) return { skin: [], hands: { L: [], R: [] } }
  const key = meshes[0].geometry
  let s = CACHE.get(key)
  if (!s) CACHE.set(key, (s = build(meshes)))
  return s
}

/** Peau d'une instance dans sa pose du moment : à refaire quand les os ont bougé. */
export interface Posed {
  p: Part
  m: THREE.Matrix4
  inv: THREE.Matrix4
}
export function posed(skin: Skin, bones: Record<string, THREE.Object3D>, only?: (name: string) => boolean): Posed[] {
  return skin.filter((p) => !only || only(p.name)).map((p) => ({ p, m: bones[p.name].matrixWorld, inv: bones[p.name].matrixWorld.clone().invert() }))
}

const l = new THREE.Vector3()

/** Rayon de la peau autour d'un os, à la hauteur `t` (0 à 1) et à l'angle `a` (tours), entre les cases voisines. */
function radius(p: Part, t: number, a: number) {
  const y = Math.min(NH - 1, Math.max(0, t * NH - 0.5))
  const x = (((a * NA - 0.5) % NA) + NA) % NA
  const i = Math.min(NH - 2, Math.floor(y))
  const j = Math.floor(x)
  const fy = y - i
  const fx = x - j
  const at = (m: number, n: number) => p.r[m * NA + (n % NA)]
  return (at(i, j) * (1 - fx) + at(i, j + 1) * fx) * (1 - fy) + (at(i + 1, j) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
}

/** Profondeur du point `at` (monde) sous la peau, négative dehors ; `out` reçoit la direction de sortie. `-1` : loin du corps. */
export function depthIn(body: Posed[], at: THREE.Vector3, out: THREE.Vector3): number {
  let best = -1
  for (const { p, m, inv } of body) {
    l.copy(at).applyMatrix4(inv)
    const t = (l.dot(p.u) - p.lo) / (p.hi - p.lo)
    if (t < 0 || t > 1) continue
    const x = l.dot(p.e1)
    const y = l.dot(p.e2)
    const d = radius(p, t, Math.atan2(y, x) / (Math.PI * 2)) - Math.hypot(x, y)
    if (d <= best) continue
    best = d
    out.copy(p.e1).multiplyScalar(x).addScaledVector(p.e2, y).transformDirection(m)
  }
  return best
}

/** Ramène le point `at` (monde) sur la peau autour de l'os `name`, tourné de `turn` (rad) autour de lui ; `normal` : sortie de la peau. */
export function toSkin(body: Posed[], name: string, at: THREE.Vector3, normal: THREE.Vector3, turn = 0): boolean {
  const b = body.find((s) => s.p.name === name)
  if (!b) return false
  const { p, m, inv } = b
  l.copy(at).applyMatrix4(inv)
  const h = Math.min(p.hi, Math.max(p.lo, l.dot(p.u)))
  const a = Math.atan2(l.dot(p.e2), l.dot(p.e1)) + turn
  const r = radius(p, (h - p.lo) / (p.hi - p.lo), a / (Math.PI * 2))
  normal.copy(p.e1).multiplyScalar(Math.cos(a)).addScaledVector(p.e2, Math.sin(a))
  at.copy(p.u).multiplyScalar(h).addScaledVector(normal, r).applyMatrix4(m)
  normal.transformDirection(m)
  return true
}

/** Points de la peau d'un perso (monde), pour mesurer si deux corps se traversent. */
export function eachPoint(skin: Skin, bones: Record<string, THREE.Object3D>, names: string[], f: (p: THREE.Vector3, name: string) => void) {
  const v = new THREE.Vector3()
  for (const p of skin) {
    if (!names.includes(p.name)) continue
    for (let i = 1; i < NH; i += 3)
      for (let j = 0; j < NA; j += 3) {
        const a = ((j + 0.5) / NA) * Math.PI * 2
        const r = p.r[i * NA + j]
        v.copy(p.u)
          .multiplyScalar(p.lo + ((i + 0.5) / NH) * (p.hi - p.lo))
          .addScaledVector(p.e1, Math.cos(a) * r)
          .addScaledVector(p.e2, Math.sin(a) * r)
          .applyMatrix4(bones[p.name].matrixWorld)
        f(v, p.name)
      }
  }
}
