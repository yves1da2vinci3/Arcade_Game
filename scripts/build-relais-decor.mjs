/**
 * Pièces de décor du Relais des Lanternes : scripts/relais/decor/*.sculta → public/models/relais/decor/*.glb, plus la liste
 * des pièces dans src/three/relais/listePieces.ts.
 *
 * Moteur `sculta-3d` (GPL-3.0) : outil de fabrication seulement, jamais importé par le jeu. Unités en mètres, z vers le haut,
 * face avant vers −y. Après Sculta : une primitive par matière et des UV en mètres (chaque triangle est projeté selon sa
 * face), pour que les textures peintes du jeu aient partout la même échelle ; le fil du bois suit la longueur de la pièce.
 *
 * Usage : npm run build:relais-decor -- [pièce] [--preview dossier]
 */
import fs from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { loadSculta } from 'sculta-3d'

const SRC = 'scripts/relais/decor'
const OUT = 'public/models/relais/decor'
const args = process.argv.slice(2)
const pi = args.indexOf('--preview')
const preview = pi >= 0 ? args.splice(pi, 2)[1] : null
const [only] = args
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const engine = await loadSculta()

/** Par sommet, la pièce connexe dont il fait partie : axe le plus long et tirage au sort. */
function pieces(P, I) {
  const parent = new Map()
  const key = (v) => `${P[3 * v].toFixed(4)},${P[3 * v + 1].toFixed(4)},${P[3 * v + 2].toFixed(4)}`
  const find = (a) => {
    while (parent.get(a) !== a) {
      parent.set(a, parent.get(parent.get(a)))
      a = parent.get(a)
    }
    return a
  }
  const keys = Array.from({ length: P.length / 3 }, (_, v) => key(v))
  for (const k of keys) if (!parent.has(k)) parent.set(k, k)
  for (let t = 0; t < I.length; t += 3) for (const j of [1, 2]) parent.set(find(keys[I[t + j]]), find(keys[I[t]]))
  const info = new Map()
  keys.forEach((k, v) => {
    const r = find(k)
    if (!info.has(r)) info.set(r, { min: [9e9, 9e9, 9e9], max: [-9e9, -9e9, -9e9] })
    const b = info.get(r)
    for (let c = 0; c < 3; c++) {
      b.min[c] = Math.min(b.min[c], P[3 * v + c])
      b.max[c] = Math.max(b.max[c], P[3 * v + c])
    }
  })
  let n = 0
  for (const b of info.values()) {
    const size = b.max.map((x, c) => x - b.min[c])
    b.long = size.indexOf(Math.max(...size))
    b.seed = Math.abs((Math.sin(++n * 12.9898 + b.min[0] * 78.233 + b.min[2] * 37.719) * 43758.5453) % 1)
  }
  return keys.map((k) => info.get(find(k)))
}

async function bake(bytes, file, id) {
  const src = await io.readBinary(bytes)
  const groups = new Map()
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = node.getWorldMatrix()
    for (const p of mesh.listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? 'default'
      if (!groups.has(name)) groups.set(name, { pos: [], nor: [], uv: [], col: [], idx: [], seen: new Map() })
      const g = groups.get(name)
      const P = p.getAttribute('POSITION').getArray()
      const N = p.getAttribute('NORMAL').getArray()
      const I = p.getIndices()?.getArray() ?? Uint32Array.from({ length: P.length / 3 }, (_, i) => i)
      const piece = pieces(P, I)
      const grain = name.startsWith('wood')
      const pt = (v) => [0, 1, 2].map((r) => m[r] * P[3 * v] + m[4 + r] * P[3 * v + 1] + m[8 + r] * P[3 * v + 2] + m[12 + r])
      const nt = (v) => {
        const n = [0, 1, 2].map((r) => m[r] * N[3 * v] + m[4 + r] * N[3 * v + 1] + m[8 + r] * N[3 * v + 2])
        const l = Math.hypot(...n) || 1
        return n.map((x) => x / l)
      }
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [pt(I[t]), pt(I[t + 1]), pt(I[t + 2])]
        const e = b.map((x, k) => x - a[k])
        const f = c.map((x, k) => x - a[k])
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
        const axis = [0, 1, 2].reduce((k, j) => (Math.abs(n[j]) > Math.abs(n[k]) + 1e-9 ? j : k), 0)
        const s = Math.sign(n[axis]) || 1
        const { long, seed } = piece[I[t]]
        ;[a, b, c].forEach((q, k) => {
          let uv = axis === 0 ? [-s * q[2], q[1]] : axis === 1 ? [q[0], -s * q[2]] : [s * q[0], q[1]]
          if (grain && axis !== long && (axis === 1 ? long === 2 : long === 1)) uv = [uv[1], uv[0]]
          uv = [uv[0] + seed * 3.7, uv[1] + seed * 7.3]
          const nn = nt(I[t + k])
          const key = [...q, ...nn, ...uv].map((x) => Math.round(x * 1e4)).join()
          let v = g.seen.get(key)
          if (v === undefined) {
            v = g.pos.length / 3
            g.seen.set(key, v)
            g.pos.push(...q)
            g.nor.push(...nn)
            g.uv.push(uv[0], uv[1])
            const shade = grain ? 0.76 + seed * 0.32 : 0.92 + seed * 0.12
            g.col.push(shade, shade, shade)
          }
          g.idx.push(v)
        })
      }
    }
  }
  const doc = new Document()
  const buffer = doc.createBuffer()
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const mesh = doc.createMesh(id)
  let tris = 0
  for (const [name, g] of groups) {
    tris += g.idx.length / 3
    mesh.addPrimitive(doc.createPrimitive().setMaterial(doc.createMaterial(name)).setIndices(acc('SCALAR', Uint32Array.from(g.idx))).setAttribute('POSITION', acc('VEC3', Float32Array.from(g.pos))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(g.nor))).setAttribute('COLOR_0', acc('VEC3', Float32Array.from(g.col))).setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(g.uv))))
  }
  doc.createScene(id).addChild(doc.createNode(id).setMesh(mesh))
  await doc.transform(reorder({ encoder: MeshoptEncoder }))
  await io.write(file, doc)
  return { tris, ko: Math.round(fs.statSync(file).size / 1024), mats: [...groups.keys()] }
}

fs.mkdirSync(OUT, { recursive: true })
const ids = fs.readdirSync(SRC).filter((f) => f.endsWith('.sculta')).map((f) => f.slice(0, -7)).sort()
for (const id of ids) {
  if (only && id !== only) continue
  try {
    const session = engine.createSession()
    const obs = session.eval(fs.readFileSync(`${SRC}/${id}.sculta`, 'utf8'), { strict: true })
    if (!obs.ok) throw new Error(obs.text)
    const r = await bake(session.exportSceneBytes('glb'), `${OUT}/${id}.glb`, id)
    if (preview) fs.writeFileSync(`${preview}/${id}.png`, session.exportScenePngBytes(480))
    console.log(`${id} : ${r.tris} triangles, ${r.ko} Ko, ${r.mats.join(' ')}`)
  } catch (e) {
    process.exitCode = 1
    console.error(`${id} : ÉCHEC ${String(e.message ?? e).slice(0, 500)}`)
  }
}
fs.writeFileSync(
  'src/three/relais/listePieces.ts',
  `/** Pièces modelées avec Sculta (public/models/relais/decor). Écrit par scripts/build-relais-decor.mjs, ne pas modifier à la main. */\n// prettier-ignore\nexport const PIECES = ${JSON.stringify(ids).replaceAll('"', "'")} as const\nexport type PieceId = (typeof PIECES)[number]\n`,
)
