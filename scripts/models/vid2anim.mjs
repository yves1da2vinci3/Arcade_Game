/**
 * Lecture des clips produits par `vid2anim` (video-to-motion/) : un .glb par animation, squelette Mixamo à 25 os
 * (`mixamorig:Hips`…) en mètres, repère Y haut, face à +Z, sans maillage ni peau.
 *
 * Renvoie une scène three de la même forme qu'un FBX lu par `loadFbx` (os `isBone`, `animations`), pour passer
 * par `fbxDocument({ load: loadVid2anim, proxyMesh: true })` puis `mannequinClips` : maillage de substitution,
 * cuisson sur le squelette du jeu, transposition sur le boxeur.
 */
import { NodeIO } from '@gltf-transform/core'
import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'

/** @param {string} path */
export async function loadVid2anim(path) {
  const root = (await new NodeIO().read(path)).getRoot()
  const scene = new Group()
  const make = (node) => {
    const bone = new Bone()
    bone.name = node.getName()
    bone.position.fromArray(node.getTranslation())
    bone.quaternion.fromArray(node.getRotation())
    bone.scale.fromArray(node.getScale())
    node.listChildren().forEach((c) => bone.add(make(c)))
    return bone
  }
  root.listScenes()[0].listChildren().forEach((n) => scene.add(make(n)))

  const anim = root.listAnimations()[0]
  if (!anim) throw new Error(`${path} : aucune animation`)
  const tracks = anim.listChannels().map((c) => {
    const s = c.getSampler()
    const times = Array.from(s.getInput().getArray())
    const values = Array.from(s.getOutput().getArray())
    const rot = c.getTargetPath() === 'rotation'
    const name = `${c.getTargetNode().getName()}.${rot ? 'quaternion' : 'position'}`
    return rot ? new QuaternionKeyframeTrack(name, times, values) : new VectorKeyframeTrack(name, times, values)
  })
  scene.animations = [new AnimationClip(anim.getName(), -1, tracks)]
  return scene
}
