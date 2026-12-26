/**
 * Corde entre les deux équipiers. Libre : chaîne de points qui pend et se pose sur le décor. Tendue : elle suit les mains, puis
 * l'appui (poulie ou arête). Le trajet calculé dit aussi à chaque perso vers où tirer (`fx.next`).
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { dessus } from '../../game/relais/terrain'
import type { RelaisSim } from '../../game/relais/sim'
import { aplat, cap, monde } from './chemin'
import { matiere } from './materiaux'
import type { RelaisFx } from './scene'

const N = 56
const SIDES = 7
const RADIUS = 0.032

export function Corde({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const ref = useRef<THREE.Mesh>(null)
  const st = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const uv = new Float32Array(N * (SIDES + 1) * 2)
    const idx: number[] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; j <= SIDES; j++) {
        uv[(i * (SIDES + 1) + j) * 2] = j / SIDES
        if (i < N - 1 && j < SIDES) {
          const a = i * (SIDES + 1) + j
          idx.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2)
        }
      }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * (SIDES + 1) * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * (SIDES + 1) * 3), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * (SIDES + 1) * 3).fill(1), 3))
    g.setIndex(idx)
    return { g, p: Array.from({ length: N }, () => new THREE.Vector3()), q: Array.from({ length: N }, () => new THREE.Vector3()), rest: Array.from({ length: N }, () => new THREE.Vector3()), links: new Float32Array(N), team: '', tight: 0, len: 2 }
  }, [])
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: new THREE.Vector3(), n: new THREE.Vector3(), c: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1) }), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.033)
    const [J, A] = sim.duo
    const a = fx.bodies.get(A.idx)
    const b = fx.bodies.get(J.idx)
    const mesh = ref.current
    if (!a || !b || !mesh) return
    const { p, q, rest, links } = st
    const key = sim.teamTurn + sim.section
    const reset = st.team !== key
    st.team = key

    // ── Trajet : ceinture, mains, appuis, mains, ceinture ──
    const holder = [A, J].find((r) => r.state === 'plant' || r.state === 'pull')
    const prise = [A, J].find((r) => r.state === 'attrape')
    const via: THREE.Vector3[] = []
    const k = sim.lock
    if (k) via.push(tmp.c.set(k.pivot[0], k.pivot[1] - (k.pulley ? -0.17 : 0), 0).clone())
    else if (prise) {
      // Elle pend déjà le long du mur quand il la prend
      const haut = sim.mate(prise)
      via.push(new THREE.Vector3(prise.edgeX + prise.face * 0.3, haut.grounded ? dessus(haut.grounded, prise.edgeX + prise.face * 0.3) + 0.05 : haut.y, 0))
    } else if (holder?.post?.pulley) via.push(new THREE.Vector3(holder.post.pulley[0], holder.post.pulley[1] + 0.17, 0))
    // Calcul à plat, le long du parcours ; le tube est courbé à la fin, comme le chemin
    const flat = (r: typeof A) => (v: THREE.Vector3) => aplat(v, r.x, new THREE.Vector3())
    const path = [a.waist, ...[...a.hands].reverse()].map(flat(A)).concat(via, [...b.hands, b.waist].map(flat(J)))
    const bent = via[0] && monde(via[0].x, via[0].y, via[0].z)
    fx.next.set(A.idx, (fx.next.get(A.idx) ?? new THREE.Vector3()).copy(bent ?? b.hands[0] ?? b.waist))
    fx.next.set(J.idx, (fx.next.get(J.idx) ?? new THREE.Vector3()).copy(bent ?? a.hands[0] ?? a.waist))
    // Personne en face pour tendre : celui qui se plante tient la corde devant lui, un peu vers le bas
    if (!k && !via.length) for (const r of [A, J]) if (r.state === 'plant') monde(r.x + r.face * 3, r.y + 0.6, 0, fx.next.get(r.idx)!)

    const seg = path.slice(1).map((v, i) => v.distanceTo(path[i]))
    const total = seg.reduce((x, y) => x + y, 0)
    // Elle se tend d'un coup, mais mollit peu à peu
    st.tight += ((k ? 1 : 0) - st.tight) * (1 - Math.exp(-dt * (k ? 14 : 3.5)))
    const want = total * (1 + 0.1 * (1 - st.tight)) + 0.35 * (1 - st.tight)
    st.len = reset ? want : st.len + (want - st.len) * (1 - Math.exp(-dt * 8))
    // Quand ils se rapprochent, le mou est repris aussitôt
    st.len = Math.min(st.len, want * 1.03)
    // Tendue, elle se raidit tout de suite : pas de vagues quand le pendule se rapproche de l'appui
    if (k) st.len = Math.min(st.len, total * (1.004 + 0.3 * (1 - st.tight)))
    else st.len = Math.min(st.len, total * (1.01 + 0.6 * (1 - st.tight) ** 3))
    // Points tenus (bouts, mains, appuis) : chacun son maillon, même quand deux mains sont plus proches qu'un maillon
    const last = path.length - 1
    const pins: number[] = []
    let d = 0
    for (let i = 0; i <= last; i++) {
      if (i) d += seg[i - 1]
      pins.push(i === 0 ? 0 : i === last ? N - 1 : Math.max(pins[i - 1] + 1, Math.min(N - 1 - (last - i), Math.round((d / total) * (N - 1)))))
    }
    /** Place tendue et longueur de chaque maillon. */
    for (let k = 0; k < last; k++)
      for (let i = pins[k]; i <= pins[k + 1]; i++) {
        rest[i].copy(path[k]).lerp(path[k + 1], (i - pins[k]) / (pins[k + 1] - pins[k]))
        links[i] = (seg[k] * st.len) / total / (pins[k + 1] - pins[k])
      }
    for (let k = 1; k < last; k++) links[pins[k]] = (seg[k] * st.len) / total / (pins[k + 1] - pins[k])
    if (reset) for (let i = 0; i < N; i++) q[i].copy(p[i].copy(rest[i]))

    for (let i = 1; i < N - 1; i++) {
      tmp.t.copy(p[i])
      p[i].addScaledVector(tmp.a.subVectors(p[i], q[i]).clampLength(0, 0.4), 0.965)
      p[i].y -= 13 * dt * dt
      q[i].copy(tmp.t)
      if (st.tight > 0.02) p[i].lerp(rest[i], st.tight * 0.65)
    }
    for (let it = 0; it < 14; it++) {
      pins.forEach((i, k) => p[i].copy(path[k]))
      for (let i = 0; i < N - 1; i++) {
        tmp.a.subVectors(p[i + 1], p[i])
        const l = tmp.a.length() || 1e-4
        const e = ((l - links[i]) / l) * 0.5
        p[i].addScaledVector(tmp.a, e)
        p[i + 1].addScaledVector(tmp.a, -e)
      }
      // Une corde ne casse pas en zigzag : chaque point va un peu vers le milieu de ses voisins
      if (it < 11) for (let i = 1; i < N - 1; i++) p[i].lerp(tmp.a.addVectors(p[i - 1], p[i + 1]).multiplyScalar(0.5), 0.3)
    }
    pins.forEach((i, k) => p[i].copy(path[k]))
    // Posée sur le décor
    if (st.tight < 0.5)
      for (let i = 1; i < N - 1; i++)
        for (const s of sim.solids)
          if (s.on && s.kind !== 'porte' && s.kind !== 'panneau' && p[i].x > s.x0 && p[i].x < s.x1 && p[i].y < dessus(s, p[i].x) + 0.04 && p[i].y > dessus(s, p[i].x) - (s.thin ? 0.4 : 1.2)) {
            p[i].y = dessus(s, p[i].x) + 0.04
            q[i].lerp(p[i], 0.4)
          }

    // ── Tube ──
    const pos = st.g.getAttribute('position') as THREE.BufferAttribute
    const nor = st.g.getAttribute('normal') as THREE.BufferAttribute
    const uv = st.g.getAttribute('uv') as THREE.BufferAttribute
    let run = 0
    for (let i = 0; i < N; i++) {
      const prev = p[Math.max(0, i - 1)]
      tmp.t.subVectors(p[Math.min(N - 1, i + 1)], prev).normalize()
      tmp.n.crossVectors(tmp.t, tmp.z)
      if (tmp.n.lengthSq() < 1e-4) tmp.n.set(0, 1, 0)
      tmp.n.normalize()
      tmp.b.crossVectors(tmp.t, tmp.n).normalize()
      if (i) run += p[i].distanceTo(prev)
      const turn = cap(p[i].x)
      const [tc, ts] = [Math.cos(turn), Math.sin(turn)]
      for (let j = 0; j <= SIDES; j++) {
        const w = (j / SIDES) * Math.PI * 2
        const [c, s] = [Math.cos(w), Math.sin(w)]
        const id = i * (SIDES + 1) + j
        const [nx, ny, nz] = [tmp.n.x * c + tmp.b.x * s, tmp.n.y * c + tmp.b.y * s, tmp.n.z * c + tmp.b.z * s]
        nor.setXYZ(id, nx * tc + nz * ts, ny, nz * tc - nx * ts)
        monde(p[i].x + nx * RADIUS, p[i].y + ny * RADIUS, p[i].z + nz * RADIUS, tmp.a)
        pos.setXYZ(id, tmp.a.x, tmp.a.y, tmp.a.z)
        uv.setY(id, run * 7)
      }
    }
    // Dorée, plus vive quand elle se tend
    const effort = k && holder?.state === 'pull' && k.phase < 0.7 ? Math.sin((k.phase / 0.7) * Math.PI) : 0
    matiere('corde_or').emissiveIntensity = 1.15 + 0.95 * st.tight + 1.3 * effort
    pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true
  }, -0.3)
  return <mesh ref={ref} geometry={st.g} material={matiere('corde_or')} frustumCulled={false} castShadow />
}
