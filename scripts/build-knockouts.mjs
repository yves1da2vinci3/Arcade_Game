/**
 * Partage les K.O. capturés de Lotus avec tous les modèles de boxeurs (public/models/*.glb).
 *
 * Les animations « Knocked Out », « Knocked Out (1) », « Standing Death Left 02 » et « Getting Up » ont été
 * téléchargées sur le rig Mixamo de Lotus et sont cuites dans lotus.glb (build-lotus.mjs) :
 *   koA, koB, koC : chutes K.O. (une tirée au hasard à chaque K.O.) ; fall : chute du balayage ;
 *   getUp : relevé (retour après un K.O. ou un balayage). Cf. `stateClip` dans BoxerModel.tsx.
 *
 * Les sources des autres persos ne sont plus là, mais tous les modèles ont le même squelette de jeu (16 os,
 * sans rotation de repos, bras en A à quelques degrés près). Chaque image est donc transposée :
 *   - rotations monde W de Lotus, puis W' = W · A, où A amène la direction de repos du segment du perso
 *     (épaule → coude, coude → poignet, hanche → genou, genou → cheville) sur celle de Lotus ; la main suit
 *     l'alignement du coude, le pied celui du genou, le tronc et la tête n'en ont pas ;
 *   - rotations locales q' = W'_parent⁻¹ · W' ;
 *   - translation du bassin mise à l'échelle de la hauteur de hanche du perso.
 * Le glb est réécrit (compression meshopt), maillage intact ; les animations du même nom sont remplacées.
 *
 * Usage : npm run build:knockouts (à relancer après chaque build de boxeur, ce que font les scripts npm)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { Quaternion, Vector3 } from 'three'
import { createIO } from './models/common.mjs'

const SRC = 'public/models/lotus.glb'
const CLIPS = ['koA', 'koB', 'koC', 'fall', 'getUp']
const TARGETS = ['titan', 'nova', 'flash', 'kobra', 'ken', 'mantis', 'jinsoo', 'zumbi', 'pantin']
/** Segment de chaque os : l'enfant qui donne sa direction de repos (main et pied : celle du parent). */
const SEGMENT = { shL: 'elL', elL: 'handL', handL: 'elL', legL: 'kneeL', kneeL: 'footL', footL: 'kneeL' }
for (const [a, b] of Object.entries({ ...SEGMENT })) SEGMENT[a.replace(/L$/, 'R')] = b.replace(/L$/, 'R')
const log = (...a) => console.log('[knockouts]', ...a)

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

/** Os du squelette de jeu, parents d'abord : nom, parent, position de repos (monde). */
function skeleton(doc) {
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

const src = await io.read(SRC)
const srcSk = skeleton(src)
const hipY = (sk) => sk.find((o) => o.name === 'legL').at.y
const clips = CLIPS.map((name) => {
  const a = src.getRoot().listAnimations().find((x) => x.getName() === name)
  if (!a) throw new Error(`${SRC} : animation absente ${name} (lancer npm run build:lotus)`)
  const tracks = new Map()
  let times = null
  for (const c of a.listChannels()) {
    tracks.set(`${c.getTargetNode().getName()}.${c.getTargetPath()}`, c.getSampler().getOutput().getArray())
    times ??= c.getSampler().getInput().getArray()
  }
  return { name, times, tracks }
})

for (const who of TARGETS) {
  const file = `public/models/${who}.glb`
  if (!fs.existsSync(file)) {
    log(`${file} absent : ignoré`)
    continue
  }
  const doc = await io.read(file)
  const root = doc.getRoot()
  const sk = skeleton(doc)
  // Même squelette de jeu (noms et parents) que Lotus
  const bad = srcSk.filter((s) => {
    const t = sk.find((o) => o.name === s.name)
    return !t || t.parent !== s.parent
  })
  if (bad.length || sk.length !== srcSk.length) throw new Error(`${file} : squelette différent de celui de Lotus (${bad.map((b) => b.name).join(', ')})`)
  const align = new Map(sk.map((b) => [b.name, SEGMENT[b.name] ? new Quaternion().setFromUnitVectors(segDir(sk, b.name), segDir(srcSk, b.name)) : new Quaternion()]))
  const scale = hipY(sk) / hipY(srcSk)
  const nodeOf = new Map(sk.map((b) => [b.name, b.node]))

  // Anciennes versions retirées (avec leurs accesseurs, s'ils ne servent plus)
  for (const a of root.listAnimations().filter((x) => CLIPS.includes(x.getName()))) {
    const accs = a.listSamplers().flatMap((s) => [s.getInput(), s.getOutput()])
    a.listSamplers().forEach((s) => s.dispose())
    a.dispose()
    for (const acc of new Set(accs)) if (acc && acc.listParents().every((p) => p === root)) acc.dispose()
  }

  const buffer = root.listBuffers()[0]
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  for (const c of clips) {
    const n = c.times.length
    const rot = new Map(sk.map((b) => [b.name, new Float32Array(n * 4)]))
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
    const anim = doc.createAnimation(c.name)
    const input = acc('SCALAR', Float32Array.from(c.times))
    const add = (name, path, values) => {
      const s = doc.createAnimationSampler().setInput(input).setOutput(acc(path === 'rotation' ? 'VEC4' : 'VEC3', values)).setInterpolation('LINEAR')
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodeOf.get(name)).setTargetPath(path).setSampler(s))
    }
    for (const [name, values] of rot) add(name, 'rotation', values)
    const bodyT = c.tracks.get('body.translation')
    if (bodyT) add('body', 'translation', Float32Array.from(bodyT, (v) => v * scale))
  }
  const before = fs.statSync(file).size
  await io.write(file, doc)
  const deg = (name) => ((2 * Math.acos(Math.min(1, Math.abs(align.get(name).w))) * 180) / Math.PI).toFixed(0)
  log(`${who} : ${CLIPS.join(', ')} ; hanche ×${scale.toFixed(2)}, alignement épaule ${deg('shL')}°, coude ${deg('elL')}°, hanche ${deg('legL')}° ; ${(before / 1024).toFixed(0)} → ${(fs.statSync(file).size / 1024).toFixed(0)} Ko`)
}
