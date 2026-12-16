/**
 * Lecture des FBX de Mixamo sous Node et conversion en Document gltf-transform, pour le pipeline des
 * personnages riggés (rigged.mjs, `buildRigged` accepte ce Document à la place d'un fichier).
 *
 * Seul `FBXLoader` de three est disponible (ni Blender, ni FBX2glTF) : il tourne sous Node avec quelques
 * cales DOM, tant que le FBX n'embarque pas de texture (celles de Mixamo n'en ont pas : la texture est
 * fournie à part, cf. `textures`).
 *
 * Document produit (repère du monde, en mètres, sans le préfixe `mixamorig` dans les noms d'os) :
 *   - un maillage soudé (le FBX n'est pas indexé : le simplificateur a besoin de sommets partagés ; un modèle
 *     en plusieurs maillages, comme Lotus, est fusionné sur un squelette unique) avec
 *     POSITION, NORMAL, TEXCOORD_0 (v tel quel : les UV des exports Mixamo suivent déjà la convention glTF),
 *     JOINTS_0 / WEIGHTS_0 ;
 *   - le squelette dans sa pose de liaison (matrices inverses du FBX), sous un nœud racine qui porte le
 *     repère du parent des hanches ;
 *   - une animation glTF par clip (pistes LINEAR des os, nommées comme demandé) ;
 *   - un matériau PBR portant les textures données (lues par `pbrTextures`).
 */
import { Document } from '@gltf-transform/core'
import fs from 'node:fs'
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'

/** Cales DOM minimales pour FBXLoader (aucune image n'est décodée : les FBX de Mixamo n'en ont pas). */
function shimDom() {
  if (globalThis.document) return
  globalThis.self ??= globalThis
  globalThis.window ??= globalThis
  globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) }
}

/** Charge un FBX (scène three : groupe, os, maillages, `animations`). */
export async function loadFbx(path) {
  shimDom()
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const buf = fs.readFileSync(path)
  return new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
}

const mixamoName = (n) => n.replace(/^mixamorig:?/, '')

/** Segments du maillage de substitution : os principaux du tronc et des membres (nom Mixamo, sans suffixe `~`). */
const PROXY_BONE = /^(Hips|Spine\d?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase))$/

/**
 * Maillage de substitution d'un squelette sans peau (`proxyMesh`) : une boîte de chaque os principal vers chacun de
 * ses enfants principaux (largeur : un quart de la longueur), plus une boîte pour la tête. Repère du monde, pose de
 * liaison `bindWorld`. Renvoie un objet de la forme d'un SkinnedMesh, lu comme les autres maillages plus bas.
 */
function proxySkin(bones, bindWorld, boneName, index, parentOf, log) {
  const P = [], N = [], UV = [], SI = [], SW = []
  const at = (i) => new Vector3().setFromMatrixPosition(bindWorld[i])
  const box = (a, b, bi, width) => {
    const axis = b.clone().sub(a)
    const len = axis.length()
    if (len < 1e-6) return
    const u = axis.clone().normalize()
    const side = Math.abs(u.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
    const v = new Vector3().crossVectors(u, side).normalize().multiplyScalar(width / 2)
    const w = new Vector3().crossVectors(u, v).normalize().multiplyScalar(width / 2)
    const c = [a, b].flatMap((e) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => e.clone().addScaledVector(v, x).addScaledVector(w, y)))
    const faces = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    for (const [q0, q1, q2, q3] of faces) {
      const n = new Vector3().crossVectors(c[q1].clone().sub(c[q0]), c[q2].clone().sub(c[q0])).normalize()
      for (const k of [q0, q1, q2, q0, q2, q3]) {
        P.push(c[k].x, c[k].y, c[k].z)
        N.push(n.x, n.y, n.z)
        UV.push(0.5, 0.5)
        SI.push(bi, 0, 0, 0)
        SW.push(1, 0, 0, 0)
      }
    }
  }
  let segs = 0
  bones.forEach((b, i) => {
    const name = boneName(b.name)
    if (!PROXY_BONE.test(name)) return
    const pi = parentOf(b)
    if (pi >= 0 && PROXY_BONE.test(boneName(bones[pi].name))) {
      const len = at(pi).distanceTo(at(i))
      box(at(pi), at(i), pi, Math.max(len * 0.35, 0.04 * len + 1e-3))
      segs++
    }
    if (name === 'Head') {
      const neck = bones.findIndex((n) => boneName(n.name) === 'Neck')
      const up = neck >= 0 ? at(i).sub(at(neck)) : new Vector3(0, 0.1, 0)
      box(at(i), at(i).addScaledVector(up, 2), i, up.length() * 2)
      segs++
    }
  })
  log(`maillage de substitution : ${segs} segments, ${P.length / 3} sommets`)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(P), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(UV), 2))
  geometry.setAttribute('skinIndex', new BufferAttribute(new Float32Array(SI), 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(SW), 4))
  // Indices déjà dans l'ordre de `bones`, géométrie déjà dans le repère du monde
  return { geometry, bindMatrix: new Matrix4(), skeleton: { bones, boneInverses: [] } }
}

/**
 * @param {object} o
 * @param {string} o.model        FBX avec la peau (maillage + squelette)
 * @param {{ file: string, name: string }[]} o.animations  FBX d'animation (même squelette) ; `file` peut être
 *   `o.model` pour reprendre l'animation du fichier principal
 * @param {{ color: Buffer, normal?: Buffer, metalRough?: Buffer, mime?: string }} o.textures
 * @param {string} [o.material]  nom du matériau (défaut 'nova')
 * @param {boolean} [o.flipV]    retourne les UV (v → 1 − v)
 * @param {(name: string) => string} [o.rename]  noms d'os d'un autre squelette ramenés aux noms Mixamo (cf.
 *   `unrealToMixamo`, unreal.mjs) ; plusieurs os renommés pareil se fondent dans le premier
 * @param {boolean} [o.bindFromRest]  pose de liaison prise sur la pose de repos des os, et non sur celle de la
 *   peau : le backfist Unreal a une liaison dans d'autres axes d'os que ses pistes (écart repos / liaison ~1),
 *   ce qui tord tout le corps. Le maillage ne suit plus le squelette : à réserver à une source d'animation seule
 * @param {boolean} [o.proxyMesh]  FBX d'animation sans peau (captures MotionSmith, squelette UE5 seul) : un maillage
 *   de substitution est fabriqué, une boîte par segment d'os principal, poids rigides, dans la pose de repos (avec
 *   `bindFromRest`). Il ne sert qu'à passer dans le pipeline des persos riggés, pour cuire les animations
 * @param {(path: string) => Promise<import('three').Object3D>} [o.load]  lecteur de fichier (défaut : `loadFbx`) ;
 *   renvoie une scène three (os `isBone`, `animations`). Sert à lire d'autres formats (clips vid2anim, vid2anim.mjs)
 * @param {(...a: unknown[]) => void} o.log
 */
export async function fbxDocument({ model, animations, textures, material: matName = 'nova', flipV = false, rename, bindFromRest = false, proxyMesh = false, load = loadFbx, log }) {
  const boneName = (n) => (rename ? rename(mixamoName(n)) : mixamoName(n))
  const { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
  const scene = await load(model)
  scene.updateMatrixWorld(true)
  /** @type {import('three').SkinnedMesh[]} */
  const meshes = []
  scene.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o)
  })
  if (!meshes.length && !proxyMesh) throw new Error(`${model} : aucun maillage riggé`)

  // ───── Squelette unique, par nom d'os ─────
  // Un modèle en plusieurs maillages (Lotus : corps, gants, bottes) a un squelette partiel par maillage, et
  // FBXLoader recrée alors un sous-os du même nom, enfant de l'os principal : on ne garde que les principaux.
  /** @type {import('three').Bone[]} */
  const bones = []
  const byBone = new Map()
  scene.traverse((o) => {
    if (o.isBone && !byBone.has(boneName(o.name))) {
      byBone.set(boneName(o.name), bones.length)
      bones.push(o)
    }
  })
  const index = (b) => byBone.get(boneName(b.name))
  const parentOf = (b) => {
    let p = b.parent
    while (p && p.isBone && boneName(p.name) === boneName(b.name)) p = p.parent
    return p && p.isBone ? index(p) : -1
  }
  const hips = bones.find((b) => boneName(b.name) === 'Hips') ?? bones[0]
  // Repère du parent du squelette (nœud « Armature » du FBX, souvent à l'échelle 0,01) : porté par la racine.
  // Les hanches sont l'os du haut chez Mixamo ; le mannequin Unreal a au-dessus un os `root`.
  let top = hips
  while (top.parent?.isBone) top = top.parent
  const rootWorld = top.parent ? top.parent.matrixWorld.clone() : new Matrix4()
  // Pose de liaison : celle d'un squelette qui contient l'os ; sinon (os sans peau) déduite de son parent
  /** @type {(Matrix4 | null)[]} */
  const bindWorld = bones.map(() => null)
  for (const m of meshes) m.skeleton.bones.forEach((b, i) => (bindWorld[index(b)] ??= m.skeleton.boneInverses[i].clone().invert()))
  let drift = 0
  bones.forEach((b, i) => {
    const pi = parentOf(b)
    const fromParent = (pi >= 0 ? bindWorld[pi] : rootWorld).clone().multiply(b.matrix)
    if (bindFromRest) bindWorld[i] = fromParent
    else if (bindWorld[i]) drift = Math.max(drift, fromParent.elements.reduce((d, e, k) => Math.max(d, Math.abs(e - bindWorld[i].elements[k])), 0))
    else bindWorld[i] = fromParent
  })
  if (meshes.length > 1) log(`FBX ${model} : ${meshes.length} maillages, ${bones.length} os ; écart repos / liaison ${drift.toExponential(1)}`)

  // ───── Géométrie : repère du monde, maillages fusionnés, soudée ─────
  if (!meshes.length) meshes.push(proxySkin(bones, bindWorld, boneName, index, parentOf, log))
  const parts = meshes.map((m) => {
    const g = m.geometry.clone().toNonIndexed()
    g.applyMatrix4(m.bindMatrix)
    const si = g.attributes.skinIndex
    for (let i = 0; i < si.array.length; i++) si.array[i] = index(m.skeleton.bones[si.array[i]])
    return g
  })
  const cat = (key, n) => {
    const out = new Float32Array(parts.reduce((k, g) => k + g.attributes.position.count * n, 0))
    let o = 0
    for (const g of parts) {
      const arr = g.attributes[key].array
      for (let i = 0; i < arr.length; i++) out[o + i] = arr[i]
      o += arr.length
    }
    return new BufferAttribute(out, n)
  }
  const geo = new BufferGeometry()
  for (const [key, n] of [['position', 3], ['normal', 3], ['uv', 2], ['skinIndex', 4], ['skinWeight', 4]]) geo.setAttribute(key, cat(key, n))
  if (flipV) for (let i = 1; i < geo.attributes.uv.array.length; i += 2) geo.attributes.uv.array[i] = 1 - geo.attributes.uv.array[i]
  // Pieds au sol : les animations Mixamo placent le sol à y = 0, alors qu'un modèle déposé centré (Lotus :
  // pieds à y = −1) garde ce décalage dans sa pose de liaison. Maillage et os sont remontés d'autant.
  geo.computeBoundingBox()
  const ground = -geo.boundingBox.min.y
  if (Math.abs(ground) > 0.01) {
    const lift = new Matrix4().makeTranslation(0, ground, 0)
    geo.applyMatrix4(lift)
    bindWorld.forEach((m) => m.premultiply(lift))
    log(`FBX ${model} : pose de liaison posée au sol (${ground >= 0 ? '+' : ''}${ground.toFixed(3)})`)
  }
  const welded = mergeVertices(geo, 1e-5)
  const nv = welded.attributes.position.count
  log(`FBX ${model} : ${geo.attributes.position.count} sommets → ${nv} soudés, ${welded.index.count / 3} triangles`)

  const doc = new Document()
  const buffer = doc.createBuffer()
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const root = doc.createNode('Armature')
  {
    const p = new Vector3(), q = new Quaternion(), s = new Vector3()
    rootWorld.decompose(p, q, s)
    root.setTranslation(p.toArray()).setRotation(q.toArray()).setScale(s.toArray())
  }
  const nodes = bones.map((b) => doc.createNode(boneName(b.name)))
  bones.forEach((b, i) => {
    const pi = parentOf(b)
    const parentWorld = pi >= 0 ? bindWorld[pi] : rootWorld
    const local = parentWorld.clone().invert().multiply(bindWorld[i])
    const p = new Vector3(), q = new Quaternion(), s = new Vector3()
    local.decompose(p, q, s)
    nodes[i].setTranslation(p.toArray()).setRotation(q.toArray()).setScale(s.toArray())
    ;(pi >= 0 ? nodes[pi] : root).addChild(nodes[i])
  })
  const ibm = new Float32Array(16 * bones.length)
  bindWorld.forEach((m, i) => ibm.set(m.clone().invert().elements, 16 * i))
  const skin = doc.createSkin('skin').setSkeleton(root).setInverseBindMatrices(acc('MAT4', ibm))
  nodes.forEach((n) => skin.addJoint(n))

  // ───── Maillage + matériau ─────
  const A = welded.attributes
  const joints = new Uint16Array(nv * 4)
  for (let i = 0; i < nv * 4; i++) joints[i] = A.skinIndex.array[i]
  const mime = textures.mime ?? 'image/jpeg'
  const tex = (k) => textures[k] && doc.createTexture(k).setImage(textures[k]).setMimeType(mime)
  const material = doc.createMaterial(matName).setBaseColorTexture(tex('color'))
  if (textures.normal) material.setNormalTexture(tex('normal'))
  if (textures.metalRough) material.setMetallicRoughnessTexture(tex('metalRough')).setRoughnessFactor(1).setMetallicFactor(1)
  const prim = doc
    .createPrimitive()
    .setMaterial(material)
    .setIndices(acc('SCALAR', Uint32Array.from(welded.index.array)))
    .setAttribute('POSITION', acc('VEC3', Float32Array.from(A.position.array)))
    .setAttribute('NORMAL', acc('VEC3', Float32Array.from(A.normal.array)))
    .setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(A.uv.array)))
    .setAttribute('JOINTS_0', acc('VEC4', joints))
    .setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(A.skinWeight.array)))
  const meshNode = doc.createNode('model').setMesh(doc.createMesh('model').addPrimitive(prim)).setSkin(skin)
  doc.createScene('scene').addChild(root).addChild(meshNode)

  // ───── Animations : pistes des os, par nom ─────
  const byName = new Map(nodes.map((n) => [n.getName(), n]))
  for (const { file, name } of animations) {
    const clip = (file === model ? scene : await load(file)).animations[0]
    if (!clip) throw new Error(`${file} : aucune animation`)
    const anim = doc.createAnimation(name)
    let used = 0
    for (const tr of clip.tracks) {
      const [node, prop] = tr.name.split('.')
      const target = byName.get(boneName(node))
      const path = prop === 'quaternion' ? 'rotation' : prop === 'position' ? 'translation' : prop === 'scale' ? 'scale' : null
      if (!target || !path) continue
      const sampler = doc
        .createAnimationSampler()
        .setInput(acc('SCALAR', Float32Array.from(tr.times)))
        .setOutput(acc(path === 'rotation' ? 'VEC4' : 'VEC3', Float32Array.from(tr.values)))
        .setInterpolation('LINEAR')
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(sampler))
      used++
    }
    log(`animation « ${name} » (${file.split('/').pop()}) : ${clip.duration.toFixed(2)} s, ${used} pistes`)
  }
  return doc
}
