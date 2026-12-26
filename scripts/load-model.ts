/** Charge le squelette et les animations d'un modèle de boxeur sans navigateur (ni maillage ni textures), pour les contrôles. */
import * as THREE from 'three'
import { CHARACTERS, type CharacterId } from '../src/game/boxe/characters'
import { poseModel } from '../src/three/boxe/boxer/modelPose'
import { NodeIO, type Node } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

export async function loadModel(char: CharacterId) {
  const look = CHARACTERS[char].look
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(`public${look.model}`)
  const root = new THREE.Group()
  const bones: Record<string, THREE.Bone> = {}
  const add = (n: Node, parent: THREE.Object3D) => {
    const b = new THREE.Bone()
    b.name = n.getName()
    b.position.fromArray(n.getTranslation())
    b.quaternion.fromArray(n.getRotation())
    b.scale.fromArray(n.getScale())
    parent.add(b)
    bones[b.name] = b
    for (const c of n.listChildren()) add(c, b)
  }
  for (const n of doc.getRoot().listScenes()[0].listChildren()) add(n, root)
  const animations = doc.getRoot().listAnimations().map((a) => {
    const tracks = a.listChannels().flatMap((ch) => {
      const node = ch.getTargetNode()?.getName()
      const input = ch.getSampler()?.getInput()
      const output = ch.getSampler()?.getOutput()
      const path = ch.getTargetPath()
      if (!node || !input || !output || (path !== 'rotation' && path !== 'translation')) return []
      const times = Array.from({ length: input.getCount() }, (_, i) => input.getScalar(i))
      const values = Array.from({ length: output.getCount() }, (_, i) => output.getElement(i, [])).flat()
      return [path === 'rotation' ? new THREE.QuaternionKeyframeTrack(`${node}.quaternion`, times, values) : new THREE.VectorKeyframeTrack(`${node}.position`, times, values)]
    })
    return new THREE.AnimationClip(a.getName(), -1, tracks)
  })
  return poseModel(root, bones, animations, look)
}
