/**
 * Transfert d'animations cuites d'un modèle de boxeur à un autre (même squelette de jeu à 16 os, cf. rigged.mjs).
 * Sert aux K.O. communs (build-knockouts.mjs, cuits sur Lotus) et au backfist de Jin-Soo (cuit sur le
 * mannequin Unreal, build-jinsoo.mjs).
 *
 * Les squelettes de jeu n'ont pas de rotation de repos, mais leurs poses de repos diffèrent (bras en A plus ou
 * moins ouverts, en T pour Mixamo). Chaque image est donc transposée :
 *   - rotations monde W de la source, puis W' = W · A, où A amène la direction de repos du segment de la cible
 *     (épaule → coude, coude → poignet, hanche → genou, genou → cheville) sur celle de la source ; la main suit
 *     l'alignement du coude, le pied celui du genou, le tronc et la tête n'en ont pas ;
 *     (option `trunk` : bassin, buste et tête alignés sur leur repère de repos, cf. `trunkFrame` ; option `twist` : les
 *     jambes et les pieds tournent d'abord avec le bassin, sans quoi une source au repos de profil les visse de 90°) ;
 *   - rotations locales q' = W'_parent⁻¹ · W' ;
 *   - translation du bassin mise à l'échelle de la hauteur de hanche de la cible.
 * Les animations du même nom sont remplacées dans la cible.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'

/** Segment de chaque os : l'enfant qui donne sa direction de repos (main et pied : celle du parent). */
const SEGMENT = { shL: 'elL', elL: 'handL', handL: 'elL', legL: 'kneeL', kneeL: 'footL', footL: 'kneeL' }
for (const [a, b] of Object.entries({ ...SEGMENT })) SEGMENT[a.replace(/L$/, 'R')] = b.replace(/L$/, 'R')

/** Os du squelette de jeu, parents d'abord : nom, parent, nœud, position de repos (monde). */
export function skeleton(doc) {
  const joints = doc.getRoot().listSkins()[0].listJoints()
  const names = new Set(joints.map((j) => j.getName()))
  const out = []
  const visit = (n) => {
    if (names.has(n.getName())) {
      const p = n.getParentNode()
      out.push({ name: n.getName(), parent: p && names.has(p.getName()) ? p.getName() : null, node: n, at: new Vector3(...n.getWorldTranslation()) })
    }
    n.listChildren().forEach(visit)
  }
  const roots = joints.filter((j) => !j.getParentNode() || !names.has(j.getParentNode().getName()))
  roots.forEach(visit)
  return out
}

const segDir = (sk, name) => {
  const b = sk.find((o) => o.name === name)
  const c = sk.find((o) => o.name === SEGMENT[name])
  // Main et pied : direction du segment parent (coude → poignet, genou → cheville)
  return name.startsWith('hand') || name.startsWith('foot') ? b.at.clone().sub(c.at).normalize() : c.at.clone().sub(b.at).normalize()
}
/**
 * Repère de repos d'un os du tronc, tiré des positions : axe x sur la ligne des hanches (bassin) ou des
 * épaules (buste, tête), axe y vers le haut du tronc.
 */
const TRUNK = { body: ['legR', 'legL', 'torso', 'chest'], torso: ['legR', 'legL', 'torso', 'head'], chest: ['shR', 'shL', 'chest', 'head'], head: ['shR', 'shL', 'chest', 'head'] }
const trunkFrame = (sk, name) => {
  const at = (n) => sk.find((o) => o.name === n).at
  const [r, l, lo, hi] = TRUNK[name]
  const x = at(l).clone().sub(at(r)).normalize()
  const z = new Vector3().crossVectors(x, at(hi).clone().sub(at(lo))).normalize()
  const y = new Vector3().crossVectors(z, x)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}
const hipY = (sk) => sk.find((o) => o.name === 'legL').at.y

/** Retire les animations nommées d'un document (avec leurs accesseurs, s'ils ne servent plus). */
export function removeAnimations(doc, names) {
  const root = doc.getRoot()
  for (const a of root.listAnimations().filter((x) => names.includes(x.getName()))) {
    const accs = a.listSamplers().flatMap((s) => [s.getInput(), s.getOutput()])
    a.listSamplers().forEach((s) => s.dispose())
    a.dispose()
    for (const acc of new Set(accs)) if (acc && acc.listParents().every((p) => p === root)) acc.dispose()
  }
}

/** Ajoute une animation au document : temps, rotations locales par os, translation du bassin (optionnelle). */
export function writeAnimation(doc, name, times, rot, bodyT) {
  const root = doc.getRoot()
  const buffer = root.listBuffers()[0]
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const nodeOf = new Map(skeleton(doc).map((b) => [b.name, b.node]))
  const anim = doc.createAnimation(name)
  const input = acc('SCALAR', Float32Array.from(times))
  const add = (bone, path, values) => {
    const s = doc.createAnimationSampler().setInput(input).setOutput(acc(path === 'rotation' ? 'VEC4' : 'VEC3', values)).setInterpolation('LINEAR')
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodeOf.get(bone)).setTargetPath(path).setSampler(s))
  }
  for (const [bone, values] of rot) add(bone, 'rotation', values)
  if (bodyT) add('body', 'translation', bodyT)
  return anim
}

/** Pistes d'une animation du document : temps, valeurs par « os.chemin ». */
export function readAnimation(doc, name) {
  const a = doc.getRoot().listAnimations().find((x) => x.getName() === name)
  if (!a) return null
  const tracks = new Map()
  let times = null
  for (const c of a.listChannels()) {
    tracks.set(`${c.getTargetNode().getName()}.${c.getTargetPath()}`, c.getSampler().getOutput().getArray())
    times ??= c.getSampler().getInput().getArray()
  }
  return { name, times, tracks }
}

/**
 * Copie les animations `names` de `src` dans `target` (documents de boxeurs), transposées sur le squelette de
 * la cible. Renvoie les réglages appliqués (échelle de hanche, angles d'alignement en degrés).
 * @param {import('@gltf-transform/core').Document} src
 * @param {string[]} names
 * @param {import('@gltf-transform/core').Document} target
 * @param {{ label?: string, trunk?: boolean, twist?: boolean }} [o]  `trunk` : aligne aussi bassin, buste et tête sur leurs repères
 *   de repos (source dont la pose de repos n'est pas droite, de face : la garde de profil du backfist)
 *   `twist` : amène d'abord jambes et pieds dans le repère de repos du bassin, puis aligne leur direction. La seule
 *   direction laisse libre la rotation du segment sur lui-même (genou, tibia et pied de travers)
 */
export function transferClips(src, names, target, { label = 'source', trunk = false, twist = false } = {}) {
  const srcSk = skeleton(src)
  const sk = skeleton(target)
  // Même squelette de jeu (noms et parents). La cible peut avoir des os en plus (doigts et orteils des persos du
  // Studio 3D) : ils gardent leur rotation de repos pendant ces animations.
  const bad = srcSk.filter((s) => {
    const t = sk.find((o) => o.name === s.name)
    return !t || t.parent !== s.parent
  })
  if (bad.length) throw new Error(`squelette différent de celui de ${label} (${bad.map((b) => b.name).join(', ')})`)
  const extra = sk.filter((b) => !srcSk.some((s) => s.name === b.name))
  const clips = names.map((name) => {
    const c = readAnimation(src, name)
    if (!c) throw new Error(`${label} : animation absente ${name}`)
    return c
  })
  const pelvis = twist ? trunkFrame(srcSk, 'body').multiply(trunkFrame(sk, 'body').invert()) : null
  const alignOf = (name) => {
    if (pelvis && /^(leg|knee|foot)/.test(name)) return new Quaternion().setFromUnitVectors(segDir(sk, name).applyQuaternion(pelvis), segDir(srcSk, name)).multiply(pelvis)
    if (SEGMENT[name]) return new Quaternion().setFromUnitVectors(segDir(sk, name), segDir(srcSk, name))
    // A = Fsource · Fcible⁻¹ : amène le repère de repos de la cible sur celui de la source
    if (trunk && TRUNK[name]) return trunkFrame(srcSk, name).multiply(trunkFrame(sk, name).invert())
    return new Quaternion()
  }
  const align = new Map(sk.map((b) => [b.name, alignOf(b.name)]))
  const scale = hipY(sk) / hipY(srcSk)

  removeAnimations(target, names)
  for (const c of clips) {
    const n = c.times.length
    const rot = new Map(srcSk.map((b) => [b.name, new Float32Array(n * 4)]))
    for (const b of extra) {
      const r = b.node.getRotation()
      const v = new Float32Array(n * 4)
      for (let f = 0; f < n; f++) v.set(r, 4 * f)
      rot.set(b.name, v)
    }
    const W = new Map()
    const Wt = new Map()
    const q = new Quaternion()
    for (let f = 0; f < n; f++) {
      for (const b of srcSk) {
        const tr = c.tracks.get(`${b.name}.rotation`)
        q.set(...(tr ? tr.subarray(4 * f, 4 * f + 4) : [0, 0, 0, 1]))
        const w = b.parent ? W.get(b.parent).clone().multiply(q) : q.clone()
        W.set(b.name, w)
        const wt = w.clone().multiply(align.get(b.name))
        Wt.set(b.name, wt)
        const local = b.parent ? Wt.get(b.parent).clone().invert().multiply(wt) : wt
        const out = rot.get(b.name)
        // Continuité d'une image à l'autre (q et -q sont la même rotation)
        if (f > 0 && out[4 * f - 4] * local.x + out[4 * f - 3] * local.y + out[4 * f - 2] * local.z + out[4 * f - 1] * local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w)
        out.set([local.x, local.y, local.z, local.w], 4 * f)
      }
    }
    const bodyT = c.tracks.get('body.translation')
    writeAnimation(target, c.name, c.times, rot, bodyT ? Float32Array.from(bodyT, (v) => v * scale) : null)
  }
  const deg = (name) => (2 * Math.acos(Math.min(1, Math.abs(align.get(name).w))) * 180) / Math.PI
  return { scale, shoulder: deg('shL'), elbow: deg('elL'), hip: deg('legL'), chest: deg('chest') }
}
