/**
 * Poids de la peau : le bras ne tire plus le flanc, la cuisse ne tire plus le bassin.
 *
 * Au repos, le flanc touche presque le bras. Un partage des poids fait à vol d'oiseau donne donc une part du flanc à
 * l'épaule, et le maillot s'étire en aile dès que le bras monte. Ici la distance au coude est mesurée le long de la
 * peau : elle passe par l'aisselle, et le flanc redevient loin du bras.
 *
 * `fixSkin` ne change que JOINTS_0 et WEIGHTS_0. `stretch` mesure l'étirement des arêtes dans des poses d'essai.
 */
import { Matrix4, Vector3 } from 'three'

const smooth = (a, b, x) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (b - a))))
const ARM = /^(sh|el|hand|dig\w+)[LR]$/
const LEG = /^(leg|knee|foot)[LR]$/

/** Peau du modèle au repos, en mètres : sommets confondus réunis, voisins par les arêtes. */
export function readSkin(doc) {
  const skin = doc.getRoot().listSkins()[0]
  const joints = skin.listJoints()
  const names = joints.map((j) => j.getName())
  const world = joints.map((j) => new Matrix4().fromArray(j.getWorldMatrix()))
  const rest = world.map((m, i) => m.clone().multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, []))))
  const at = Object.fromEntries(names.map((n, i) => [n, new Vector3().setFromMatrixPosition(world[i])]))
  const nb = names.length
  const verts = [] // { prim, i, id }
  const pos = []
  const nor = []
  const weights = []
  const known = new Map()
  const tris = []
  const t = new Vector3()
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getSkin() || !node.getMesh()) continue
    for (const prim of node.getMesh().listPrimitives()) {
      const [P, N, J, W] = ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'].map((k) => prim.getAttribute(k))
      const ids = new Int32Array(P.getCount())
      for (let i = 0; i < ids.length; i++) {
        const j = J.getElement(i, [])
        const w = W.getElement(i, [])
        const p = new Vector3()
        for (let k = 0; k < 4; k++) if (w[k]) p.addScaledVector(t.fromArray(P.getElement(i, [])).applyMatrix4(rest[j[k]]), w[k])
        const key = p.toArray().map((v) => Math.round(v * 5e3)).join()
        let id = known.get(key)
        if (id === undefined) {
          known.set(key, (id = pos.length))
          pos.push(p)
          nor.push(new Vector3())
          const all = new Float32Array(nb)
          j.forEach((b, k) => (all[b] += w[k]))
          weights.push(all)
        }
        if (N) nor[id].add(t.fromArray(N.getElement(i, [])))
        ids[i] = id
        verts.push({ prim, i, id })
      }
      const I = prim.getIndices().getArray()
      for (let i = 0; i < I.length; i += 3) tris.push([ids[I[i]], ids[I[i + 1]], ids[I[i + 2]]])
    }
  }
  const near = pos.map(() => new Set())
  for (const [a, b, c] of tris) for (const [x, y] of [[a, b], [b, c], [c, a]]) if (x !== y) (near[x].add(y), near[y].add(x))
  nor.forEach((n) => n.normalize())
  return { names, world, at, verts, pos, nor, weights, tris, near: near.map((s) => [...s]) }
}

/** Morceaux séparés (bretelle, col, ourlet) : reliés à la peau la plus proche qui regarde du même côté. */
function bridges(skin, reach = 0.03) {
  const { pos, nor, near } = skin
  const part = new Int32Array(pos.length).fill(-1)
  let parts = 0
  for (let s = 0; s < pos.length; s++) {
    if (part[s] >= 0) continue
    const queue = [s]
    part[s] = parts
    while (queue.length) for (const v of near[queue.pop()]) if (part[v] < 0) (part[v] = parts), queue.push(v)
    parts++
  }
  const links = near.map((n) => n.slice())
  if (parts === 1) return { links, parts }
  const cell = (p) => p.toArray().map((v) => Math.floor(v / reach))
  const grid = new Map()
  pos.forEach((p, i) => {
    const k = cell(p).join()
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(i)
  })
  pos.forEach((p, i) => {
    const [x, y, z] = cell(p)
    let best = -1
    let d = reach
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++)
      for (const v of grid.get([x + a, y + b, z + c].join()) ?? []) {
        // Le bras et le flanc se font face : leurs normales s'opposent, ils ne sont pas reliés
        if (part[v] === part[i] || nor[v].dot(nor[i]) < 0.5) continue
        const e = p.distanceTo(pos[v])
        if (e < d) (d = e), (best = v)
      }
    if (best >= 0) links[i].push(best), links[best].push(i)
  })
  return { links, parts }
}

/** Distance le long de la peau depuis des sommets de départ (Dijkstra, tas binaire). */
function walk(pos, links, seeds) {
  const D = new Float64Array(pos.length).fill(Infinity)
  const heap = []
  const push = (d, v) => {
    let i = heap.push([d, v]) - 1
    while (i && heap[(i - 1) >> 1][0] > heap[i][0]) ([heap[i], heap[(i - 1) >> 1]] = [heap[(i - 1) >> 1], heap[i]]), (i = (i - 1) >> 1)
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ; ) {
        let m = i
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c
        if (m === i) break
        ;[heap[i], heap[m]] = [heap[m], heap[i]]
        i = m
      }
    }
    return top
  }
  for (const s of seeds) (D[s] = 0), push(0, s)
  while (heap.length) {
    const [d, v] = pop()
    if (d > D[v]) continue
    for (const u of links[v]) {
      const e = d + pos[v].distanceTo(pos[u])
      if (e < D[u] - 1e-9) (D[u] = e), push(e, u)
    }
  }
  return D
}

/** Poses d'essai : bras montés de côté à `arm` degrés (0 : le long du corps), tendus devant à `front` degrés, cuisses levées de `leg` degrés. */
export const POSES = { 'bras 90°': { arm: 90 }, 'bras 135°': { arm: 135 }, 'bras devant': { front: 90 }, 'cuisse 90°': { leg: 90 } }

function posed({ names, at }, { arm, front, leg }) {
  const out = names.map(() => new Matrix4())
  const turn = (bone, axis, angle, kids) => {
    const o = at[bone]
    const m = new Matrix4().makeTranslation(o.x, o.y, o.z).multiply(new Matrix4().makeRotationAxis(axis, angle)).multiply(new Matrix4().makeTranslation(-o.x, -o.y, -o.z))
    names.forEach((n, i) => kids.test(n) && n.endsWith(bone.slice(-1)) && (out[i] = m))
  }
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    if (arm !== undefined) {
      const a = at['el' + s].clone().sub(at['sh' + s])
      turn('sh' + s, new Vector3(0, 0, 1), g * ((arm * Math.PI) / 180 - Math.atan2(a.x * g, -a.y)), ARM)
    }
    if (front) turn('sh' + s, new Vector3(1, 0, 0), (-front * Math.PI) / 180, ARM)
    if (leg) turn('leg' + s, new Vector3(1, 0, 0), (-leg * Math.PI) / 180, LEG)
  }
  return out
}

const zoneOf = ({ at }, pose) => (pose.leg ? [at.legL.y - 0.4, at.legL.y + 0.25] : [at.legL.y + 0.1, at.shL.y + 0.1])

/** Peau déformée par une pose. */
function bend({ pos, weights }, M, only) {
  const t = new Vector3()
  return pos.map((p, i) => {
    if (only && !only[i]) return null
    const q = new Vector3()
    weights[i].forEach((w, b) => w && q.addScaledVector(t.copy(p).applyMatrix4(M[b]), w))
    return q
  })
}

/** Arêtes étirées dans une pose : part au-delà de `limit`, pire rapport et sa place. */
export function stretch(skin, pose, limit = 2) {
  const { pos, near } = skin
  const to = bend(skin, posed(skin, pose))
  const [lo, hi] = zoneOf(skin, pose)
  const bad = []
  let n = 0
  let over = 0
  let worst = 0
  let where = null
  pos.forEach((p, a) => {
    if (p.y < lo || p.y > hi) return
    for (const b of near[a]) {
      const l = p.distanceTo(pos[b])
      if (b < a || l < 0.004) continue
      const k = to[a].distanceTo(to[b]) / l
      n++
      if (k > limit) over++, bad.push([a, b, k])
      if (k > worst) (worst = k), (where = p)
    }
  })
  return { part: over / Math.max(1, n), worst, where, bad }
}

/** Pire étirement autour de chaque sommet, toutes poses d'essai confondues (arêtes de moins de 4 mm comptées comme 4 mm). */
function stress(skin, mats) {
  const { pos, near } = skin
  const out = new Float32Array(pos.length)
  Object.values(POSES).forEach((pose, m) => {
    const [lo, hi] = zoneOf(skin, pose)
    const only = pos.map((p) => p.y > lo - 0.05 && p.y < hi + 0.05)
    const to = bend(skin, mats[m], only)
    pos.forEach((p, a) => {
      if (!only[a]) return
      for (const b of near[a]) {
        if (!only[b]) continue
        const l = p.distanceTo(pos[b])
        const k = (to[a].distanceTo(to[b]) + Math.max(0, 0.004 - l)) / Math.max(l, 0.004)
        if (k > out[a]) out[a] = k
      }
    })
  })
  return out
}

/**
 * Corrige les poids. `flank` : début et fin du fondu du bras sur le flanc (m, le long de la peau, comptés depuis
 * l'aisselle) ; `relax` : passes de lissage là où une pose d'essai étire encore une arête au-delà de `limit`.
 */
export function fixSkin(skin, { flank = [-0.08, 0.03], relax = 60, limit = 1.5 } = {}) {
  const { names, at, pos, weights, near } = skin
  const { links, parts } = bridges(skin)
  const before = weights.map((w) => w.slice())
  const kind = names.map((n) => (ARM.test(n) ? 'arm' + n.slice(-1) : LEG.test(n) ? 'leg' + n.slice(-1) : 'trunk'))
  const sum = (w, k) => w.reduce((s, v, b) => s + (kind[b] === k ? v : 0), 0)
  const trunk = kind.flatMap((k, b) => (k === 'trunk' ? [b] : []))
  const need = new Set()

  const pits = []
  for (const s of ['L', 'R']) {
    const g = s === 'L' ? 1 : -1
    const group = 'arm' + s
    const [A, B] = [at['sh' + s], at['el' + s]]
    const len = A.distanceTo(B)
    const dir = A.clone().sub(B).divideScalar(len)
    // Départ : anneau de peau autour du coude
    const seeds = pos.flatMap((p, i) => {
      const u = p.clone().sub(B).dot(dir)
      return Math.abs(u) < 0.03 && sum(before[i], group) > 0.9 && p.clone().sub(B).addScaledVector(dir, -u).length() < 0.16 ? [i] : []
    })
    if (!seeds.length) throw new Error(`pas de peau autour du coude ${s}`)
    const D = walk(pos, links, seeds)
    // Aisselle : le plus haut point de peau qui regarde vers le bas, entre le bras et le tronc
    const pit = pos.reduce((m, p, i) => (skin.nor[i].y < -0.6 && Number.isFinite(D[i]) && D[i] > 0.05 && p.y < A.y && p.x * g > A.x * g - 0.05 && p.x * g < A.x * g + 0.07 && Math.abs(p.z - A.z) < 0.07 && (m < 0 || p.y > pos[m].y) ? i : m), -1)
    if (pit < 0) throw new Error(`aisselle introuvable ${s}`)
    pits.push(pos[pit])
    pos.forEach((p, i) => {
      const have = sum(weights[i], group)
      // Avant-bras et main : rien à changer
      const low = names.reduce((x, n, b) => (kind[b] === group && !n.startsWith('sh') ? x + before[i][b] : x), 0)
      if (!have || low > 0.02 || !Number.isFinite(D[i])) return
      // Sous l'aisselle, le bras s'efface en descendant le flanc ; au-dessus, l'épaule garde ses poids
      const fade = smooth(D[pit] + flank[0], D[pit] + flank[1], D[i]) * (1 - smooth(pos[pit].y, A.y, p.y))
      const keep = Math.min(have, 1 - fade)
      if (have - keep < 0.004) return
      kind.forEach((k, b) => k === group && (weights[i][b] *= keep / have))
      need.add(i)
    })
  }

  // Part rendue au tronc : partagée entre ses os comme la peau voisine qui lui appartient déjà
  const share = before.map((w) => {
    const t = trunk.reduce((x, b) => x + w[b], 0)
    return t > 0.55 ? trunk.map((b) => w[b] / t) : null
  })
  let open = [...need].filter((i) => !share[i])
  for (let pass = 0; open.length && pass < 200; pass++) {
    const got = open.map((i) => {
      const n = links[i].map((v) => share[v]).filter(Boolean)
      return n.length ? trunk.map((_, k) => n.reduce((x, r) => x + r[k], 0) / n.length) : null
    })
    open.forEach((i, k) => got[k] && (share[i] = got[k]))
    open = open.filter((_, k) => !got[k])
  }
  for (const i of need) {
    const miss = 1 - weights[i].reduce((a, b) => a + b, 0)
    trunk.forEach((b, k) => (weights[i][b] += miss * (share[i]?.[k] ?? (names[b] === 'chest' ? 1 : 0))))
  }

  // Lissage, seulement autour des arêtes encore étirées
  // Le dessus de l'épaule garde ses poids : un fondu plus large s'y creuserait bras levés
  const cap = Math.min(at.shL.y, at.shR.y) - 0.05
  const free = pos.map((p, i) => p.y < cap || Math.abs(p.x) < 0.1 || (skin.nor[i].y < 0.25 && p.y < cap + 0.06))
  const mix = (zone, part) => {
    const next = [...zone].filter((i) => free[i]).map((i) => {
      const n = near[i]
      const m = new Float32Array(names.length)
      for (const v of n) weights[v].forEach((w, b) => (m[b] += w / n.length))
      return [i, m]
    })
    for (const [i, m] of next) weights[i].forEach((w, b) => (weights[i][b] = w + (m[b] - w) * part))
  }
  const grow = (zone, n) => {
    for (let k = 0; k < n; k++) for (const i of [...zone]) for (const v of near[i]) zone.add(v)
    return zone
  }
  for (let k = 0; k < 4; k++) mix(grow(new Set(need), 1), 0.5)
  // Aisselle : lissage libre, le défaut doit s'étaler même s'il empire un instant
  for (let pass = 0; pass < relax; pass++) {
    const zone = new Set()
    for (const pose of Object.values(POSES)) if (!pose.leg) for (const [a, b] of stretch(skin, pose, limit).bad) zone.add(a), zone.add(b)
    if (!zone.size) break
    mix(grow(zone, 2), 0.5)
  }
  // Partout ensuite : un sommet que le lissage étire davantage reprend ses poids : les ourlets, déjà rigides, ne bougent pas
  const mats = Object.values(POSES).map((p) => posed(skin, p))
  let was = stress(skin, mats)
  for (let pass = 0; pass < relax; pass++) {
    const zone = new Set()
    was.forEach((k, i) => k > limit && zone.add(i))
    if (!zone.size) break
    grow(zone, 2)
    const old = new Map([...zone].map((i) => [i, weights[i].slice()]))
    mix(zone, 0.5)
    const now = stress(skin, mats)
    for (const [i, w] of old) if (now[i] > limit && now[i] > was[i] + 1e-3) weights[i] = w
    was = stress(skin, mats)
  }

  // Quatre os par sommet, sur 8 bits : le reste d'arrondi va au plus fort, la somme fait toujours 255
  let changed = 0
  weights.forEach((w, i) => {
    if (w.every((v, b) => Math.abs(v - before[i][b]) < 0.004)) return void (weights[i] = before[i])
    const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4)
    const s = top.reduce((x, b) => x + w[b], 0)
    const q = top.map((b) => Math.round((w[b] / s) * 255))
    q[0] += 255 - q.reduce((a, b) => a + b, 0)
    weights[i] = new Float32Array(names.length)
    top.forEach((b, k) => (weights[i][b] = q[k] / 255))
    changed++
  })
  return { changed, parts, pits }
}

/** Réécrit les poids dans le document. */
export function writeSkin(skin) {
  for (const { prim, i, id } of skin.verts) {
    const w = skin.weights[id]
    const top = [...w.keys()].filter((b) => w[b] > 0).sort((a, b) => w[b] - w[a]).slice(0, 4)
    prim.getAttribute('JOINTS_0').setElement(i, [0, 1, 2, 3].map((k) => top[k] ?? 0))
    prim.getAttribute('WEIGHTS_0').setElement(i, [0, 1, 2, 3].map((k) => (top[k] === undefined ? 0 : w[top[k]])))
  }
}
