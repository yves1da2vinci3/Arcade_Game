/**
 * Outils communs aux scripts de construction des modèles (build-nova, build-launchers, build-bonus, build-balls, models/rigged.mjs).
 *
 * Conventions : figure de 1,9 de haut (avant look.scale), pieds à y = 0, face vers +z,
 * gauche du personnage = +x. Le squelette reprend les articulations du rig procédural
 * (corps, buste, poitrine, tête, épaule / coude / main G et D, hanche / genou / pied G et D).
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'

/** Lecteur / écrivain glTF avec compression meshopt. */
export async function createIO() {
  await MeshoptSimplifier.ready
  await MeshoptEncoder.ready
  return new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
  })
}

export function bbox(p) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[i + k])
      max[k] = Math.max(max[k], p[i + k])
    }
  return { min, max }
}

export function fmtBox(b) {
  return `[${b.min.map((v) => v.toFixed(3))}] → [${b.max.map((v) => v.toFixed(3))}]`
}

/** Met la figure à la hauteur voulue, centrée en x et z, pieds à y = 0 (en place). */
export function normalize(pos, height) {
  const box = bbox(pos)
  const scale = height / (box.max[1] - box.min[1])
  const cx = (box.min[0] + box.max[0]) / 2
  const cz = (box.min[2] + box.max[2]) / 2
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (pos[i] - cx) * scale
    pos[i + 1] = (pos[i + 1] - box.min[1]) * scale
    pos[i + 2] = (pos[i + 2] - cz) * scale
  }
  /** Même transformation pour un point isolé (ex. articulation du fichier source). */
  const apply = (p) => [(p[0] - cx) * scale, (p[1] - box.min[1]) * scale, (p[2] - cz) * scale]
  return { src: box, scale, apply }
}

export const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Moyenne (x, z) des sommets d'une tranche horizontale filtrée. */
export function sliceCenter(pos, y, filter) {
  let sx = 0, sz = 0, n = 0
  for (let i = 0; i < pos.length; i += 3)
    if (Math.abs(pos[i + 1] - y) < 0.025 && filter(pos[i])) {
      sx += pos[i]
      sz += pos[i + 2]
      n++
    }
  return n ? [sx / n, sz / n] : [0, 0]
}

/**
 * Identifiant canonique par position : les sommets dédoublés aux coutures d'UV
 * (même position) reçoivent le même identifiant.
 */
export function positionIds(pos) {
  const ids = new Int32Array(pos.length / 3)
  const map = new Map()
  for (let i = 0; i < ids.length; i++) {
    const k = `${Math.round(pos[3 * i] * 1e5)},${Math.round(pos[3 * i + 1] * 1e5)},${Math.round(pos[3 * i + 2] * 1e5)}`
    let id = map.get(k)
    if (id === undefined) map.set(k, (id = map.size))
    ids[i] = id
  }
  return { ids, count: map.size }
}

/** Union-find sur un tableau d'identifiants. */
export function unionFind(n) {
  const parent = new Int32Array(n).map((_, i) => i)
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]]
    return a
  }
  const union = (a, b) => {
    a = find(a)
    b = find(b)
    if (a !== b) parent[b] = a
  }
  return { find, union }
}

/**
 * Simplifie un personnage texturé (POSITION, NORMAL, TEXCOORD_0) en deux parties : au-dessus de
 * `headFrac` (fraction de la hauteur) la tête garde `headTris` triangles, le reste du corps
 * `totalTris - headTris`. Les bords de découpe sont verrouillés des deux côtés, donc les deux
 * parties restent soudées.
 *
 * Les atlas des fichiers générés sont découpés en centaines de petites îles d'UV : si leurs
 * coutures restent figées, meshopt ne descend pas sous ~130 k triangles et écrase les zones lisses
 * (aisselles). Le mode « Permissive » autorise les fusions à travers les coutures ; normales et UV
 * comptent dans l'erreur, ce qui garde relief et texture en place.
 *
 * `extra` : autres attributs par sommet à conserver ({ nom: { array, size } }), compactés de même.
 */
export function simplifyPbr(prim, { headFrac, headTris, totalTris, extra = {}, keepSeams = false, log }) {
  const P0 = prim.getAttribute('POSITION').getArray()
  const N0 = prim.getAttribute('NORMAL').getArray()
  const T0 = prim.getAttribute('TEXCOORD_0').getArray()
  const I0 = prim.getIndices().getArray()
  log('source :', P0.length / 3, 'sommets,', I0.length / 3, 'triangles')
  const box = bbox(P0)
  log('boîte source :', fmtBox(box))
  const headY = box.min[1] + (box.max[1] - box.min[1]) * headFrac
  const head = [], body = []
  for (let t = 0; t < I0.length; t += 3) {
    const cy = (P0[3 * I0[t] + 1] + P0[3 * I0[t + 1] + 1] + P0[3 * I0[t + 2] + 1]) / 3
    ;(cy > headY ? head : body).push(I0[t], I0[t + 1], I0[t + 2])
  }
  // Attributs pris en compte dans l'erreur : normale (relief) et UV (texture)
  const nv0 = P0.length / 3
  const attr = new Float32Array(nv0 * 5)
  for (let v = 0; v < nv0; v++) attr.set([N0[3 * v], N0[3 * v + 1], N0[3 * v + 2], T0[2 * v], T0[2 * v + 1]], 5 * v)
  const weights = [0.3, 0.3, 0.3, 2, 2]
  // Partie déjà sous la cible (source déjà simplifiée, ex. Lotus repassée par Mixamo) : gardée telle quelle
  // 'Permissive' fusionne par-dessus les coutures de la texture : quelques triangles débordent alors de leur îlot et
  // montrent le fond noir de l'atlas (petites taches). `keepSeams` l'interdit sur le corps ; pas sur la tête, dont
  // les cheveux ont trop de coutures pour descendre à la cible
  const simp = (list, target, flags) =>
    target * 3 >= list.length
      ? Uint32Array.from(list)
      : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(list), P0, 3, attr, 5, weights, null, target * 3, 0.01, flags)[0]
  const h = simp(head, headTris, ['LockBorder', 'Permissive'])
  const bd = simp(body, totalTris - headTris, keepSeams ? ['LockBorder'] : ['LockBorder', 'Permissive'])
  log('simplifié :', h.length / 3, 'triangles (tête) +', bd.length / 3, '(corps)')
  // Compactage des sommets utilisés
  const used = new Map()
  const p = [], n = [], t = []
  const ex = Object.fromEntries(Object.keys(extra).map((k) => [k, []]))
  const idx = new Uint32Array(h.length + bd.length)
  ;[...h, ...bd].forEach((v, i) => {
    let id = used.get(v)
    if (id === undefined) {
      id = p.length / 3
      used.set(v, id)
      p.push(P0[3 * v], P0[3 * v + 1], P0[3 * v + 2])
      n.push(N0[3 * v], N0[3 * v + 1], N0[3 * v + 2])
      t.push(T0[2 * v], T0[2 * v + 1])
      for (const [k, { array, size }] of Object.entries(extra)) for (let c = 0; c < size; c++) ex[k].push(array[size * v + c])
    }
    idx[i] = id
  })
  return {
    idx,
    pos: Float32Array.from(p),
    nor: Float32Array.from(n),
    uv: Float32Array.from(t),
    extra: Object.fromEntries(Object.entries(ex).map(([k, a]) => [k, Float32Array.from(a)])),
  }
}

/**
 * Tête symétrique : au-dessus de `fromY`, le côté `keep` (+1 = x > 0, gauche du personnage ; -1 = droite)
 * est gardé et recopié en miroir de l'autre côté, à la place de l'original (coiffure qui part d'un seul côté).
 * S'applique à la primitive source (POSITION, NORMAL, TEXCOORD_0), avant simplification.
 *
 * Les triangles sont découpés le long des plans y = fromY et x = 0, sans recouvrement :
 * - partout, la partie sous fromY est gardée telle quelle ;
 * - au-dessus, la partie du côté gardé est conservée puis recopiée (x, normale x opposés, mêmes UV,
 *   sens des triangles inversé) ;
 * - les sommets créés sur une arête découpée sont partagés par les deux triangles voisins (pas de fente) ;
 * - sur le plan x = 0, original et copie partagent les mêmes sommets, normale ramenée dans le plan
 *   (pas d'arête vive au milieu du visage) ;
 * - au bord y = fromY du côté remplacé, les sommets de coupe sont aimantés (`weld`) sur ceux de la copie :
 *   le cou étant symétrique à quelques millimètres près, la jonction se referme.
 * Pas d'attribut TANGENT : three calcule le repère de la normal map avec les dérivées, la copie reste juste.
 */
export function mirrorHead(prim, { fromY, keep = 1, weld = 0.006, log }) {
  const P0 = prim.getAttribute('POSITION').getArray()
  const N0 = prim.getAttribute('NORMAL').getArray()
  const T0 = prim.getAttribute('TEXCOORD_0').getArray()
  const I0 = prim.getIndices().getArray()
  const p = Array.from(P0), n = Array.from(N0), t = Array.from(T0)
  const nv0 = P0.length / 3

  // Sommet interpolé sur l'arête (a, b), partagé par les triangles voisins (une entrée par plan et par arête)
  const cache = new Map()
  const cut = (plane, a, b, fa, fb) => {
    const key = `${plane}:${Math.min(a, b)}:${Math.max(a, b)}`
    let v = cache.get(key)
    if (v !== undefined) return v
    const u = fa / (fa - fb)
    const lerp = (arr, size) => {
      for (let c = 0; c < size; c++) arr.push(arr[size * a + c] + (arr[size * b + c] - arr[size * a + c]) * u)
    }
    lerp(p, 3)
    lerp(n, 3)
    lerp(t, 2)
    v = p.length / 3 - 1
    const l = Math.hypot(n[3 * v], n[3 * v + 1], n[3 * v + 2]) || 1
    for (let c = 0; c < 3; c++) n[3 * v + c] /= l
    if (plane === 'y') p[3 * v + 1] = fromY
    else p[3 * v] = 0
    cache.set(key, v)
    return v
  }
  // Polygone (liste de sommets) découpé à f(v) >= 0 (Sutherland-Hodgman)
  const clip = (poly, plane, f) => {
    const out = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      const fa = f(a), fb = f(b)
      if (fa >= 0) out.push(a)
      if ((fa >= 0) !== (fb >= 0) && fa !== 0 && fb !== 0) out.push(cut(plane, a, b, fa, fb))
    }
    return out
  }
  const below = (v) => fromY - p[3 * v + 1]
  const above = (v) => p[3 * v + 1] - fromY
  const side = (v) => keep * p[3 * v]
  const fan = (poly, list) => {
    for (let i = 1; i + 1 < poly.length; i++) list.push(poly[0], poly[i], poly[i + 1])
  }

  const out = [], half = []
  let removed = 0
  for (let k = 0; k < I0.length; k += 3) {
    const tri = [I0[k], I0[k + 1], I0[k + 2]]
    if (tri.every((v) => below(v) >= 0)) {
      out.push(...tri)
      continue
    }
    fan(clip(tri, 'y', below), out)
    const top = clip(clip(tri, 'y', above), 'x', side)
    fan(top, half)
    if (!top.length) removed++
  }

  // Copie en miroir du côté gardé
  const mirror = new Map()
  let seam = 0
  const mirrored = (v) => {
    let m = mirror.get(v)
    if (m !== undefined) return m
    if (Math.abs(p[3 * v]) < 1e-6) {
      // Sur le plan de symétrie : sommet partagé, normale ramenée dans le plan
      n[3 * v] = 0
      const l = Math.hypot(n[3 * v + 1], n[3 * v + 2]) || 1
      n[3 * v + 1] /= l
      n[3 * v + 2] /= l
      m = v
      seam++
    } else {
      p.push(-p[3 * v], p[3 * v + 1], p[3 * v + 2])
      n.push(-n[3 * v], n[3 * v + 1], n[3 * v + 2])
      t.push(t[2 * v], t[2 * v + 1])
      m = p.length / 3 - 1
    }
    mirror.set(v, m)
    return m
  }
  const copy = []
  for (let k = 0; k < half.length; k += 3) copy.push(mirrored(half[k]), mirrored(half[k + 2]), mirrored(half[k + 1]))

  // Jonction du cou côté remplacé : sommets de coupe aimantés sur ceux de la copie
  const rim = [...new Set(copy)].filter((v) => p[3 * v + 1] === fromY && side(v) < 0)
  const cell = weld
  const grid = new Map()
  for (const v of rim) {
    const key = `${Math.round(p[3 * v] / cell)},${Math.round(p[3 * v + 2] / cell)}`
    ;(grid.get(key) ?? grid.set(key, []).get(key)).push(v)
  }
  let welded = 0
  for (const v of new Set(out)) {
    if (v < nv0 || p[3 * v + 1] !== fromY || side(v) >= 0) continue
    const gx = Math.round(p[3 * v] / cell), gz = Math.round(p[3 * v + 2] / cell)
    let best = -1, bd = weld
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const w of grid.get(`${gx + a},${gz + b}`) ?? []) {
          const d = Math.hypot(p[3 * w] - p[3 * v], p[3 * w + 2] - p[3 * v + 2])
          if (d < bd) (bd = d), (best = w)
        }
    if (best >= 0) {
      p[3 * v] = p[3 * best]
      p[3 * v + 2] = p[3 * best + 2]
      welded++
    }
  }

  const idx = [...out, ...half, ...copy]
  prim.getAttribute('POSITION').setArray(Float32Array.from(p))
  prim.getAttribute('NORMAL').setArray(Float32Array.from(n))
  prim.getAttribute('TEXCOORD_0').setArray(Float32Array.from(t))
  prim.getIndices().setArray(Uint32Array.from(idx))
  log(
    `tête symétrique au-dessus de ${fromY} (côté ${keep > 0 ? 'gauche, x > 0' : 'droit, x < 0'} gardé) :`,
    `${I0.length / 3} → ${idx.length / 3} triangles (${half.length / 3} gardés + copie, ${removed} retirés),`,
    `${seam} sommets sur l'axe, ${welded} / ${rim.length} sommets du cou aimantés`,
  )
}

/**
 * Textures PBR réduites en JPEG : couleur 2048², normales 1024², métal / rugosité 512² par défaut
 * (`size` : autres côtés, ex. couleur 1024² pour limiter la mémoire vidéo).
 */
export async function pbrTextures(material, log, size = {}) {
  const tex = (texture, side, quality) =>
    sharp(texture.getImage()).resize(side, side).removeAlpha().jpeg({ quality, mozjpeg: true }).toBuffer()
  const images = {
    color: await tex(material.getBaseColorTexture(), size.color ?? 2048, 82),
    normal: await tex(material.getNormalTexture(), size.normal ?? 1024, 90),
    metalRough: await tex(material.getMetallicRoughnessTexture(), size.metalRough ?? 512, 90),
  }
  log('textures :', Object.entries(images).map(([k, b]) => `${k} ${(b.length / 1024).toFixed(0)} Ko`).join(', '))
  return images
}

/** Fabrique de matériaux PBR pour `writeSkinned` (textures créées une fois, partagées par les primitives). */
export function pbrMaterial(name, images) {
  let textures
  return (doc, group) => {
    textures ??= Object.fromEntries(
      Object.entries(images).map(([k, b]) => [k, doc.createTexture(`${name}_${k}`).setImage(b).setMimeType('image/jpeg')]),
    )
    return doc
      .createMaterial(group)
      .setBaseColorTexture(textures.color)
      .setNormalTexture(textures.normal)
      .setMetallicRoughnessTexture(textures.metalRough)
      .setRoughnessFactor(1)
      .setMetallicFactor(1)
  }
}

/**
 * Squelette à partir des repères Y (hauteurs des articulations, genou compris) mesurés sur les tranches.
 * - armX : |x| au-delà duquel une tranche n'est plus que du bras (sous l'aisselle), nombre ou
 *   fonction de la hauteur (le torse s'élargit vers la taille) ;
 * - shoulderIn : décalage de l'épaule vers l'intérieur par rapport au centre du haut du bras ;
 * - legX : écart des hanches.
 * Repères optionnels : Y.chest (poitrine, défaut : 40 % de la taille à l'épaule), Y.ankle (cheville, défaut 0,12).
 */
export function buildBones(pos, Y, { armX, shoulderIn = 0.05, legX = 0.13 }) {
  spineDefaults(Y)
  const armC = (s, y) => {
    const limit = typeof armX === 'function' ? armX(y) : armX
    return sliceCenter(pos, y, (x) => s * x > limit)
  }
  const bones = []
  const bone = (name, parent, p) => (bones.push({ name, parent, p }), bones.length - 1)
  const zTorso = sliceCenter(pos, Y.waist, (x) => Math.abs(x) < 0.2)[1]
  const B = {}
  B.body = bone('body', -1, [0, 0, 0])
  B.torso = bone('torso', B.body, [0, Y.waist, zTorso])
  B.head = bone('head', B.torso, [0, Y.neck, sliceCenter(pos, Y.neck, (x) => Math.abs(x) < 0.12)[1]])
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const top = armC(s, Y.armTop)
    const el = armC(s, Y.elbow)
    const wr = armC(s, Y.wrist + 0.01)
    B['sh' + side] = bone('sh' + side, B.torso, [top[0] - s * shoulderIn, Y.shoulder, top[1]])
    B['el' + side] = bone('el' + side, B['sh' + side], [el[0], Y.elbow, el[1]])
    B['hand' + side] = bone('hand' + side, B['el' + side], [wr[0], Y.wrist, wr[1]])
    const leg = sliceCenter(pos, 0.6, (x) => s * x > 0.03)
    B['leg' + side] = bone('leg' + side, B.body, [s * legX, Y.hip, leg[1]])
  }
  // Entrejambe : point le plus bas du maillage sur l'axe (|x| < 1,2 cm), pour contrôler le repère des hanches
  let crotch = Infinity
  for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) < 0.012 && pos[i + 1] > 0.3 && pos[i + 1] < 1.1) crotch = Math.min(crotch, pos[i + 1])
  // Genoux en fin de liste (les indices des autres os ne bougent pas) : centre de la tranche de chaque jambe
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const k = sliceCenter(pos, Y.knee, (x) => s * x > 0.02)
    B['knee' + side] = bone('knee' + side, B['leg' + side], [k[0], Y.knee, k[1]])
  }
  addSpineAndFeet(bones, B, Y, (side, s) => {
    const a = sliceCenter(pos, Y.ankle, (x) => s * x > 0.02)
    return [a[0], Y.ankle, a[1]]
  }, sliceCenter(pos, Y.chest, (x) => Math.abs(x) < 0.15)[1])
  return { bones, B, crotch }
}

/** Valeurs par défaut des repères de la poitrine et des chevilles. */
export function spineDefaults(Y) {
  if (Y.chest === undefined) Y.chest = Y.waist + (Y.shoulder - Y.waist) * 0.4
  if (Y.ankle === undefined) Y.ankle = 0.12
}

/**
 * Poitrine et pieds, ajoutés après les genoux (les indices des 13 premiers os ne changent pas).
 * La poitrine s'intercale entre le buste et la tête / les épaules : la colonne peut se courber.
 */
export function addSpineAndFeet(bones, B, Y, anklePos, chestZ) {
  spineDefaults(Y)
  B.chest = bones.push({ name: 'chest', parent: B.torso, p: [0, Y.chest, chestZ] }) - 1
  bones[B.head].parent = B.chest
  bones[B.shL].parent = B.chest
  bones[B.shR].parent = B.chest
  for (const [side, s] of [['L', 1], ['R', -1]]) B['foot' + side] = bones.push({ name: 'foot' + side, parent: B['knee' + side], p: anklePos(side, s) }) - 1
}

/**
 * Part « bras » de chaque sommet, pour un modèle dont les bras ne touchent pas le corps sous l'aisselle :
 * - sous `armTop`, chaque bras est une composante connexe du maillage coupé à cette hauteur
 *   (part 1 ou 0, quel que soit l'écart entre gant et short) ;
 * - au-dessus, seuil en |x| fondu : de (lo0, hi0) à l'aisselle vers (lo1, hi1) 10 cm plus haut,
 *   puis effacé entre fade[0] et fade[1] (haut de l'épaule).
 * `ids` : identifiant canonique par position (positionIds), pour franchir les coutures d'UV.
 */
export function componentArms(pos, idx, ids, idCount, { armTop, inner: [lo0, hi0, lo1, hi1], fade, log }) {
  const nv = pos.length / 3
  const inArm = new Uint8Array(nv)
  const { find, union } = unionFind(idCount)
  for (let t = 0; t < idx.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + ((k + 1) % 3)]
      if (pos[3 * a + 1] < armTop && pos[3 * b + 1] < armTop) union(ids[a], ids[b])
    }
  const comps = new Map()
  for (let i = 0; i < nv; i++) {
    if (pos[3 * i + 1] >= armTop) continue
    const r = find(ids[i])
    const c = comps.get(r) ?? { n: 0, sx: 0, minY: Infinity }
    c.n++
    c.sx += Math.abs(pos[3 * i])
    c.minY = Math.min(c.minY, pos[3 * i + 1])
    comps.set(r, c)
  }
  const arms = new Set([...comps].filter(([, c]) => c.sx / c.n > 0.2 && c.minY > 0.5 && c.n > 200).map(([r]) => r))
  log('composantes sous l\'aisselle :', [...comps.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((c) => `${c.n}${c.sx / c.n > 0.2 && c.minY > 0.5 ? ' (bras)' : ''}`).join(', '))
  if (arms.size !== 2) throw new Error(`2 bras attendus sous l'aisselle, ${arms.size} trouvés`)
  for (let i = 0; i < nv; i++) if (pos[3 * i + 1] < armTop && arms.has(find(ids[i]))) inArm[i] = 1

  return (i) => {
    const x = Math.abs(pos[3 * i]), y = pos[3 * i + 1]
    if (y < armTop) return inArm[i]
    const t = smooth(armTop, armTop + 0.1, y)
    const lo = lo0 + (lo1 - lo0) * t
    const hi = hi0 + (hi1 - hi0) * t
    return smooth(lo, hi, x) * (1 - smooth(fade[0], fade[1], y))
  }
}

/**
 * Poids d'un sommet : bras (épaule / coude), tête, torse, bassin, jambes, avec fondus aux
 * articulations. `arm` (0 à 1) est la part « bras » du sommet, calculée par le script du perso.
 */
export function weightsOf(B, Y, x, y, arm) {
  const side = x >= 0 ? 'L' : 'R'
  const fore = smooth(Y.elbow + 0.06, Y.elbow - 0.06, y)
  const head = smooth(Y.neck - 0.04, Y.neck + 0.05, y)
  const torso = smooth(Y.waist - 0.09, Y.waist + 0.04, y)
  // Jambe : fondu juste au-dessus de l'entrejambe (la cuisse entière suit la hanche). Au centre de
  // l'entrejambe, le poids reste au bassin : le short ne se déchire pas entre les deux jambes.
  let leg = smooth(Y.hip + 0.04, Y.hip - 0.07, y)
  if (Y.crotch !== undefined && y > Y.crotch - 0.03) leg *= smooth(0.0, 0.07, Math.abs(x))
  // Gant : suit le poignet (fondu de 6 cm) ; poitrine : moitié haute du buste ; pied : sous la cheville
  const hand = B['hand' + side] !== undefined && B.chest !== undefined ? smooth(Y.wrist + 0.03, Y.wrist - 0.03, y) : 0
  const chest = B.chest !== undefined ? smooth(Y.chest - 0.1, Y.chest + 0.1, y) : 0
  const foot = B['foot' + side] !== undefined ? smooth(Y.ankle + 0.035, Y.ankle - 0.03, y) : 0
  const w = new Map()
  const add = (b, v) => v > 1e-4 && w.set(b, (w.get(b) ?? 0) + v)
  add(B['sh' + side], arm * (1 - fore))
  add(B['el' + side], arm * fore * (1 - hand))
  if (hand) add(B['hand' + side], arm * fore * hand)
  const rest = 1 - arm
  add(B.head, rest * head)
  add(B.torso, rest * (1 - head) * torso * (1 - chest))
  if (chest) add(B.chest, rest * (1 - head) * torso * chest)
  // Cuisse / tibia : fondu de 10 cm autour du genou
  const shin = smooth(Y.knee + 0.05, Y.knee - 0.05, y)
  add(B['leg' + side], rest * (1 - torso) * leg * (1 - shin))
  add(B['knee' + side], rest * (1 - torso) * leg * shin * (1 - foot))
  if (foot) add(B['foot' + side], rest * (1 - torso) * leg * shin * foot)
  add(B.body, rest * (1 - torso) * (1 - leg))
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const sum = top.reduce((a, [, v]) => a + v, 0)
  return top.map(([b, v]) => [b, v / sum])
}

/** JOINTS_0 / WEIGHTS_0 de tous les sommets, d'après `weightsOf`, plus `skinInfo`. */
export function skinVertices(P, bones, B, Y, armOfVertex, gloveBelow = Y.wrist) {
  const nv = P.length / 3
  const JOINTS = new Uint8Array(nv * 4)
  const WEIGHTS = new Float32Array(nv * 4)
  for (let i = 0; i < nv; i++)
    weightsOf(B, Y, P[3 * i], P[3 * i + 1], armOfVertex(i)).forEach(([b, v], k) => {
      JOINTS[4 * i + k] = b
      WEIGHTS[4 * i + k] = v
    })
  return { JOINTS, WEIGHTS, ...skinInfo(P, bones, JOINTS, WEIGHTS, gloveBelow) }
}

/**
 * Pour des poids déjà calculés (4 par sommet, le plus fort en premier) : rattachement aux gants
 * (sommet sous `gloveBelow` dont l'os principal est un coude, 1 = gant G, -1 = gant D) et part
 * « bras » de chaque sommet (somme des poids épaule + coude). Les os de doigts (`dig…`, rigged.mjs) vont avec la main.
 */
export function skinInfo(P, bones, JOINTS, WEIGHTS, gloveBelow) {
  const nv = P.length / 3
  const glove = new Int8Array(nv)
  for (let i = 0; i < nv; i++) {
    const main = WEIGHTS[4 * i] && bones[JOINTS[4 * i]].name
    // Os principal du gant : l'avant-bras, ou la main quand elle est pondérée
    if (P[3 * i + 1] < gloveBelow && /^(el|hand|dig\w+)[LR]$/.test(main)) glove[i] = main.endsWith('L') ? 1 : -1
  }
  const armWeight = (i) => {
    let w = 0
    for (let k = 0; k < 4; k++) if (/^(sh|el|hand|dig)/.test(bones[JOINTS[4 * i + k]].name)) w += WEIGHTS[4 * i + k]
    return w
  }
  return { glove, armWeight }
}

/**
 * Répartit les triangles en primitives corps / gant G / gant D / bottes.
 * - Triangles mêlant bras et corps sous `cutBelow` retirés : ils s'étireraient en « rideaux »
 *   dès que le bras bouge (surfaces soudées dans le fichier source).
 * - Îlots de moins de 2 % du corps principal retirés (morceaux restés collés après la découpe).
 * `ids` : identifiant canonique de chaque sommet (sommets dédoublés = même identifiant).
 */
export function splitPrimitives({ P, idx, ids, idCount, glove, armWeight, bootTop, cutBelow, log }) {
  const groups = { body: [], gloveL: [], gloveR: [], boots: [] }
  let cut = 0
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
    const wa = armWeight(a), wb = armWeight(b), wc = armWeight(c)
    const lowY = Math.min(P[3 * a + 1], P[3 * b + 1], P[3 * c + 1]) < cutBelow
    if (lowY && Math.max(wa, wb, wc) > 0.5 && Math.min(wa, wb, wc) < 0.5) {
      cut++
      continue
    }
    const cy = (P[3 * a + 1] + P[3 * b + 1] + P[3 * c + 1]) / 3
    const g = glove[a] + glove[b] + glove[c]
    const key = g >= 2 ? 'gloveL' : g <= -2 ? 'gloveR' : cy < bootTop ? 'boots' : 'body'
    groups[key].push(a, b, c)
  }
  log('triangles bras ↔ corps retirés :', cut)
  const all = Object.values(groups).flat()
  const { find, union } = unionFind(idCount)
  for (let t = 0; t < all.length; t += 3) {
    union(ids[all[t]], ids[all[t + 1]])
    union(ids[all[t]], ids[all[t + 2]])
  }
  const size = new Map()
  for (let t = 0; t < all.length; t += 3) {
    const r = find(ids[all[t]])
    size.set(r, (size.get(r) ?? 0) + 1)
  }
  const minSize = Math.max(...size.values()) * 0.02
  let dropped = 0
  for (const [k, list] of Object.entries(groups)) {
    const keep = []
    for (let t = 0; t < list.length; t += 3)
      if (size.get(find(ids[list[t]])) >= minSize) keep.push(list[t], list[t + 1], list[t + 2])
      else dropped++
    groups[k] = keep
  }
  log('îlots :', [...size.values()].sort((a, b) => b - a).slice(0, 8).join(', '), '→', dropped, 'triangles retirés')
  log('triangles :', Object.entries(groups).map(([k, v]) => `${k} ${v.length / 3}`).join(', '))
  return groups
}

/**
 * Écrit le glTF riggé et compressé.
 * - attributes : { NOM: { type, array, normalized? } }, partagés par toutes les primitives ;
 * - material(doc, groupe) : matériau de chaque primitive (nommé comme le groupe, lu par GltfBoxer) ;
 * - os : positions locales (par rapport au parent), matrices de liaison inverses = translations ;
 * - animations (option) : [{ name, times, tracks: [{ bone, path: 'rotation' | 'translation', values }] }],
 *   pistes linéaires sur les os (cf. bakeAnimation, rigged.mjs).
 */
export async function writeSkinned(io, { name, out, attributes, groups, bones, material, animations = [], log }) {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const attrs = Object.fromEntries(
    Object.entries(attributes).map(([k, a]) => [k, acc(a.type, a.array).setNormalized(!!a.normalized)]),
  )
  const mesh = doc.createMesh(name)
  for (const [group, list] of Object.entries(groups)) {
    if (!list.length) continue
    const prim = doc.createPrimitive().setMaterial(material(doc, group)).setIndices(acc('SCALAR', Uint32Array.from(list)))
    for (const [k, a] of Object.entries(attrs)) prim.setAttribute(k, a)
    mesh.addPrimitive(prim)
  }
  const nodes = bones.map((b) => {
    const pp = b.parent >= 0 ? bones[b.parent].p : [0, 0, 0]
    return doc.createNode(b.name).setTranslation([b.p[0] - pp[0], b.p[1] - pp[1], b.p[2] - pp[2]])
  })
  bones.forEach((b, i) => b.parent >= 0 && nodes[b.parent].addChild(nodes[i]))
  const ibm = new Float32Array(16 * bones.length)
  bones.forEach((b, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.p[0], -b.p[1], -b.p[2], 1], 16 * i))
  const skin = doc.createSkin(name).setSkeleton(nodes[0]).setInverseBindMatrices(acc('MAT4', ibm))
  nodes.forEach((n) => skin.addJoint(n))
  const meshNode = doc.createNode(name).setMesh(mesh).setSkin(skin)
  doc.createScene(name).addChild(nodes[0]).addChild(meshNode)
  for (const a of animations) {
    const anim = doc.createAnimation(a.name)
    const input = acc('SCALAR', a.times)
    for (const tr of a.tracks) {
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(acc(tr.path === 'rotation' ? 'VEC4' : 'VEC3', tr.values)).setInterpolation('LINEAR')
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes[tr.bone]).setTargetPath(tr.path).setSampler(sampler))
    }
  }

  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize())
  fs.mkdirSync('public/models', { recursive: true })
  await io.write(out, doc)
  log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko')
}
