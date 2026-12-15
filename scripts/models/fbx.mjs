/**
 * Lecture des FBX de Mixamo sous Node et conversion en Document gltf-transform, pour le pipeline des
 * personnages riggés (rigged.mjs, `buildRigged` accepte ce Document à la place d'un fichier).
 *
 * Seul `FBXLoader` de three est disponible (ni Blender, ni FBX2glTF) : il tourne sous Node avec quelques
 * cales DOM, tant que le FBX n'embarque pas de texture (celles de Mixamo n'en ont pas : la texture est
 * fournie à part, cf. `textures`).
 *
 * Document produit (repère du monde, en mètres, sans le préfixe `mixamorig` dans les noms d'os) :
 *   - un maillage soudé (le FBX n'est pas indexé : le simplificateur a besoin de sommets partagés) avec
 *     POSITION, NORMAL, TEXCOORD_0 (v tel quel : les UV des exports Mixamo suivent déjà la convention glTF),
 *     JOINTS_0 / WEIGHTS_0 ;
 *   - le squelette dans sa pose de liaison (matrices inverses du FBX), sous un nœud racine qui porte le
 *     repère du parent des hanches ;
 *   - une animation glTF par clip (pistes LINEAR des os, nommées comme demandé) ;
 *   - un matériau PBR portant les textures données (lues par `pbrTextures`).
 */
import { Document } from '@gltf-transform/core'
import fs from 'node:fs'
import { Matrix4, Quaternion, Vector3 } from 'three'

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

const boneName = (n) => n.replace(/^mixamorig:?/, '')

/**
 * @param {object} o
 * @param {string} o.model        FBX avec la peau (maillage + squelette)
 * @param {{ file: string, name: string }[]} o.animations  FBX d'animation (même squelette) ; `file` peut être
 *   `o.model` pour reprendre l'animation du fichier principal
 * @param {{ color: Buffer, normal?: Buffer, metalRough?: Buffer, mime?: string }} o.textures
 * @param {(...a: unknown[]) => void} o.log
 */
export async function fbxDocument({ model, animations, textures, log }) {
  const { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
  const scene = await loadFbx(model)
  scene.updateMatrixWorld(true)
  let mesh = null
  scene.traverse((o) => {
    if (o.isSkinnedMesh && !mesh) mesh = o
  })
  if (!mesh) throw new Error(`${model} : aucun maillage riggé`)

  // ───── Géométrie : repère du monde, soudée ─────
  const geo = mesh.geometry.clone()
  geo.applyMatrix4(mesh.bindMatrix)
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) geo.deleteAttribute(k)
  const welded = mergeVertices(geo, 1e-5)
  const nv = welded.attributes.position.count
  log(`FBX ${model} : ${mesh.geometry.attributes.position.count} sommets → ${nv} soudés, ${welded.index.count / 3} triangles`)

  // ───── Squelette : pose de liaison (inverse des matrices inverses du FBX) ─────
  const bones = mesh.skeleton.bones
  const bindWorld = mesh.skeleton.boneInverses.map((m) => m.clone().invert())
  const index = new Map(bones.map((b, i) => [b, i]))
  const hips = bones.find((b) => boneName(b.name) === 'Hips') ?? bones[0]
  // Repère du parent des hanches (nœud « Armature » du FBX, souvent à l'échelle 0,01) : porté par la racine
  const rootWorld = hips.parent ? hips.parent.matrixWorld.clone() : new Matrix4()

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
    const pi = b.parent && index.has(b.parent) ? index.get(b.parent) : -1
    const parentWorld = pi >= 0 ? bindWorld[pi] : rootWorld
    const local = parentWorld.clone().invert().multiply(bindWorld[i])
    const p = new Vector3(), q = new Quaternion(), s = new Vector3()
    local.decompose(p, q, s)
    nodes[i].setTranslation(p.toArray()).setRotation(q.toArray()).setScale(s.toArray())
    ;(pi >= 0 ? nodes[pi] : root).addChild(nodes[i])
  })
  const ibm = new Float32Array(16 * bones.length)
  mesh.skeleton.boneInverses.forEach((m, i) => ibm.set(m.elements, 16 * i))
  const skin = doc.createSkin('skin').setSkeleton(root).setInverseBindMatrices(acc('MAT4', ibm))
  nodes.forEach((n) => skin.addJoint(n))

  // ───── Maillage + matériau ─────
  const A = welded.attributes
  const joints = new Uint16Array(nv * 4)
  for (let i = 0; i < nv * 4; i++) joints[i] = A.skinIndex.array[i]
  const mime = textures.mime ?? 'image/jpeg'
  const tex = (k) => textures[k] && doc.createTexture(k).setImage(textures[k]).setMimeType(mime)
  const material = doc.createMaterial('nova').setBaseColorTexture(tex('color'))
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
    const clip = (file === model ? scene : await loadFbx(file)).animations[0]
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
