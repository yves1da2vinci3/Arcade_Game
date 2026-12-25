/**
 * Ajoute des doigts articulés à un modèle du jeu déjà riggé à 16 os : trois os par doigt (`digIndex1L` … `digThumb3R`, mêmes noms
 * que les persos du Studio 3D). Le maillage, les textures et les autres os ne changent pas.
 *
 * Les doigts sont trouvés dans le maillage de la main : la distance au poignet, mesurée le long de la peau, a un maximum à chaque
 * bout de doigt ; un doigt est ce qui entoure ce maximum jusqu'à la jonction avec le voisin. Deux doigts collés dans le maillage
 * (majeur et annulaire de Blaze) n'en font qu'un.
 *
 * Usage : node scripts/add-fingers.mjs <modèle.glb> [sortie.glb]   (sans effet sur un modèle qui a déjà ses doigts)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'

const [, , SRC, OUT = SRC] = process.argv
const log = (...a) => console.log('[doigts]', ...a)
const sub = (a, b) => a.map((v, i) => v - b[i])
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(...a)
const unit = (a) => a.map((v) => v / (len(a) || 1))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mean = (l) => l.reduce((s, p) => add(s, p), [0, 0, 0]).map((v) => v / l.length)
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(SRC)
const root = doc.getRoot()
const skin = root.listSkins()[0]
const joints = skin.listJoints()
if (joints.some((j) => j.getName().startsWith('dig'))) {
  log(SRC, 'a déjà ses doigts')
  process.exit(0)
}
const ibm = skin.getInverseBindMatrices()
const mats = joints.map((_, i) => ibm.getElement(i, []))
const prims = root.listMeshes().flatMap((m) => m.listPrimitives())
const newIbm = []

for (const side of ['L', 'R']) {
  const hand = joints.findIndex((j) => j.getName() === 'hand' + side)
  const M = mats[hand]
  // Sommets de la main (repère de l'os, en mètres), soudés par position
  const ids = new Map()
  const P = []
  const refs = []
  const edges = []
  for (const prim of prims) {
    const pos = prim.getAttribute('POSITION')
    const jo = prim.getAttribute('JOINTS_0')
    const we = prim.getAttribute('WEIGHTS_0')
    const of = new Int32Array(pos.getCount()).fill(-1)
    for (let i = 0; i < of.length; i++) {
      const j = jo.getElement(i, [])
      const w = we.getElement(i, [])
      if (j.reduce((s, x, k) => s + (x === hand ? w[k] : 0), 0) < 0.6) continue
      const p = pos.getElement(i, [])
      const q = [0, 1, 2].map((k) => p[k] * M[k * 5] + M[12 + k])
      const key = q.map((v) => Math.round(v * 5000)).join()
      if (!ids.has(key)) {
        ids.set(key, P.length)
        P.push(q)
        refs.push([])
      }
      of[i] = ids.get(key)
      refs[of[i]].push([prim, i])
    }
    const ix = prim.getIndices().getArray()
    for (let t = 0; t < ix.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const u = of[ix[t + a]]
      const v = of[ix[t + b]]
      if (u >= 0 && v >= 0 && u !== v) edges.push([u, v])
    }
  }
  const near = P.map(() => [])
  for (const [u, v] of edges) {
    near[u].push(v)
    near[v].push(u)
  }
  // Distance au poignet le long de la peau
  const axis = unit(mean(P))
  const h = P.map((p) => dot(p, axis))
  const low = [...h].sort((a, b) => a - b)[Math.floor(h.length * 0.04)]
  const D = P.map((_, i) => (h[i] <= low ? 0 : Infinity))
  const done = new Uint8Array(P.length)
  for (;;) {
    let u = -1
    for (let i = 0; i < P.length; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i
    if (u < 0) break
    done[u] = 1
    for (const v of near[u]) D[v] = Math.min(D[v], D[u] + len(sub(P[u], P[v])))
  }
  // Doigts : composantes qui naissent à un bout et vivent jusqu'à leur jonction
  const order = P.map((_, i) => i).filter((i) => D[i] < Infinity).sort((a, b) => D[b] - D[a])
  const up = new Int32Array(P.length).fill(-1)
  const find = (i) => (up[i] === i ? i : (up[i] = find(up[i])))
  const comp = new Map()
  const found = []
  for (const i of order) {
    up[i] = i
    comp.set(i, { tip: i, list: [i] })
    for (const v of near[i]) {
      if (up[v] < 0) continue
      const a = find(i)
      const b = find(v)
      if (a === b) continue
      const [A, B] = [comp.get(a), comp.get(b)]
      const [old, young, o, y] = D[A.tip] >= D[B.tip] ? [A, B, a, b] : [B, A, b, a]
      if (D[young.tip] - D[i] > 0.016) {
        found.push({ tip: young.tip, end: D[i], list: [...young.list] })
        if (!old.end) old.end = D[i], old.at = [...old.list]
      }
      up[y] = o
      for (const x of young.list) old.list.push(x)
      comp.delete(y)
    }
  }
  const main = [...comp.values()].sort((a, b) => b.list.length - a.list.length)[0]
  if (main.end) found.push({ tip: main.tip, end: main.end, list: main.at })
  // Rubans et plis du poignet écartés : un doigt finit loin du poignet
  const fingers = found.filter((f) => D[f.tip] > 0.1 && h[f.tip] > 0.08)
  if (main.end || fingers.length > 5) fingers.sort((a, b) => D[b.tip] - D[a.tip]).splice(5)
  if (fingers.length < 4) throw new Error(`${SRC} ${side} : ${fingers.length} doigts trouvés`)
  const thumb = fingers.reduce((a, b) => (h[b.tip] < h[a.tip] ? b : a))
  const rest = fingers.filter((f) => f !== thumb).sort((a, b) => P[b.tip][2] - P[a.tip][2])
  thumb.name = 'Thumb'
  rest.forEach((f, k) => (f.name = (rest.length === 4 ? ['Index', 'Middle', 'Ring', 'Pinky'] : ['Index', 'Middle', 'Pinky'])[k]))
  const span = Math.max(...fingers.map((f) => D[f.tip]))

  for (const f of fingers) {
    // Axe du doigt : courbe qui passe par le bout, le milieu et la jonction, prolongée jusqu'à la phalange
    f.len = D[f.tip] - f.end
    f.own = new Set(f.list)
    const slice = (d) => {
      let l = []
      for (let e = 0.005; l.length < 5 && e < 0.03; e += 0.003) l = f.list.filter((i) => Math.abs(D[f.tip] - D[i] - d) < e)
      return mean(l.map((i) => P[i]))
    }
    const A = P[f.tip]
    const B = slice(f.len * 0.5)
    const C = slice(f.len * 0.9)
    const line = (u) => {
      // u : 0 au bout, 1 à la jonction ; au-delà, tout droit
      if (u > 0.9) return add(C, sub(C, B), (u - 0.9) / 0.4)
      const [a, b, c] = [((u - 0.5) * (u - 0.9)) / 0.45, (u * (u - 0.9)) / -0.2, (u * (u - 0.5)) / 0.36]
      return A.map((v, k) => v * a + B[k] * b + C[k] * c)
    }
    f.all = f === thumb ? f.len * 1.45 : Math.min(f.len * 2.6, Math.max(f.len * 1.3, span * 0.3))
    const at = (k) => line((k * f.all) / f.len)
    f.q = f === thumb ? [at(1), at(0.6), at(0.3), at(0)] : [at(1), at(0.56), at(0.28), at(0)]
    f.r = mean(f.list.map((i) => [len(sub(P[i], line((D[f.tip] - D[i]) / f.len))), 0, 0]))[0]
  }
  log(SRC.split('/').pop(), side, fingers.map((f) => `${f.name} ${(f.all * 100).toFixed(1)} cm`).join(', '))

  // Os
  const first = new Map()
  for (const f of fingers) {
    let parent = joints[hand]
    let from = [0, 0, 0]
    first.set(f, mats.length + newIbm.length)
    for (let k = 0; k < 3; k++) {
      const n = doc.createNode(`dig${f.name}${k + 1}${side}`).setTranslation(sub(f.q[k], from))
      parent.addChild(n)
      skin.addJoint(n)
      const m = [...M]
      for (let c = 0; c < 3; c++) m[12 + c] -= f.q[k][c]
      newIbm.push(m)
      parent = n
      from = f.q[k]
    }
  }

  // Poids : le long de chaque doigt, fondu de 8 mm à chaque articulation ; à la base, partagé entre voisins
  /** Position le long du doigt (m depuis la première articulation) et distance à son axe. */
  const along = (f, p) => {
    let best = { lat: Infinity }
    let s0 = 0
    for (let k = 0; k < 3; k++) {
      const d = sub(f.q[k + 1], f.q[k])
      const L = len(d)
      const u = dot(sub(p, f.q[k]), d) / (L * L)
      const v = Math.min(k === 2 ? 9 : 1, Math.max(k ? 0 : -9, u))
      const lat = len(sub(p, add(f.q[k], d, v)))
      if (lat < best.lat) best = { lat, s: s0 + v * L }
      s0 += L
    }
    const l1 = len(sub(f.q[1], f.q[0]))
    return { ...best, l1, l2: l1 + len(sub(f.q[2], f.q[1])) }
  }
  for (let i = 0; i < P.length; i++) {
    const own = fingers.find((f) => f.own.has(i))
    const parts = []
    for (const f of own ? [own] : fingers) {
      const a = along(f, P[i])
      const near = own ? 1 : f === thumb ? 1 - smooth((a.lat - f.r) / 0.012) : 1 - smooth((a.lat - f.r * 1.4) / 0.014)
      const g = near * smooth((a.s + 0.012) / 0.024)
      if (g > 0.01) parts.push({ f, a, g, k: Math.exp(-((a.lat / 0.01) ** 2)) + 1e-9 })
    }
    if (!parts.length) continue
    const sum = parts.reduce((s, x) => s + x.k, 0)
    const add4 = new Map()
    let fingersW = 0
    for (const { f, a, g, k } of parts) {
      const w = (g * k) / sum
      fingersW += w
      const w2 = smooth((a.s - a.l1 + 0.008) / 0.016)
      const w3 = smooth((a.s - a.l2 + 0.008) / 0.016)
      const j = first.get(f)
      for (const [b, v] of [[j, w * (1 - w2)], [j + 1, w * w2 * (1 - w3)], [j + 2, w * w3]]) if (v > 0.004) add4.set(b, v)
    }
    for (const [prim, v] of refs[i]) {
      const J = prim.getAttribute('JOINTS_0')
      const W = prim.getAttribute('WEIGHTS_0')
      const jo = J.getElement(v, [])
      const we = W.getElement(v, [])
      const mix = new Map()
      jo.forEach((x, k) => we[k] > 0 && mix.set(x, (mix.get(x) ?? 0) + we[k]))
      const wh = mix.get(hand)
      mix.set(hand, wh * (1 - fingersW))
      for (const [b, x] of add4) mix.set(b, x * wh)
      const top = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4)
      while (top.length < 4) top.push([0, 0])
      const tot = top.reduce((s, x) => s + x[1], 0)
      const q = top.map((x) => Math.round((x[1] / tot) * 255))
      q[0] += 255 - q.reduce((s, x) => s + x, 0)
      J.setElement(v, top.map((x) => x[0]))
      W.setElement(v, q.map((x) => x / 255))
    }
  }
}

const all = new Float32Array(16 * joints.length + 16 * newIbm.length)
mats.concat(newIbm).forEach((m, i) => all.set(m, i * 16))
skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(all).setBuffer(ibm.getBuffer() ?? root.listBuffers()[0]))
await io.write(OUT, doc)
log('écrit', OUT)
