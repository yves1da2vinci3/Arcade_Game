/**
 * Construit les modèles des 3 bonus du ring (public/models/bonus_<type>.glb) :
 *   - gold  : Gant_or/       (archive Gant_en_or.zip)   — gant de boxe doré ;
 *   - drink : Canette/       (archive canette.zip)      — canette de boisson énergisante ;
 *   - boots : Botte_eclair/  (archive botte_eclair.zip) — paire de bottes éclair, avec texture émissive.
 *
 * Chaque source est un objet seul texturé en PBR (couleur, normales, métal / rugosité en 2048²),
 * ~500 k triangles. Ce script :
 *   1. le simplifie (~12 k triangles) en gardant normales et UV ;
 *   2. le normalise : plus grande dimension = 1, centré en x / z, posé sur y = 0 ;
 *   3. réduit les textures (couleur 1024², normales, métal / rugosité et émissive 512²) ;
 *   4. écrit un glTF statique compressé (meshopt).
 *
 * Les fichiers base_basic_shaded.glb (éclairage figé) ne sont pas utilisés.
 *
 * Usage : npm run build:bonus
 */
import { Document } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { bbox, createIO, fmtBox, simplifyPbr } from './models/common.mjs'

const BONUSES = [
  { type: 'gold', src: 'Gant_or/base_basic_pbr.glb' },
  { type: 'drink', src: 'Canette/base_basic_pbr.glb' },
  { type: 'boots', src: 'Botte_eclair/base_basic_pbr.glb', emissive: 'Botte_eclair/texture_emissive.png' },
]
const TARGET_TRIS = 12000

const jpeg = (input, size, quality) => sharp(input).resize(size, size).removeAlpha().jpeg({ quality, mozjpeg: true }).toBuffer()

const io = await createIO()

for (const { type, src, emissive } of BONUSES) {
  const log = (...a) => console.log(`[bonus ${type}]`, ...a)
  const srcPrim = (await io.read(src)).getRoot().listMeshes()[0].listPrimitives()[0]

  // 1. Simplification (pas de zone dense : headFrac = 1)
  const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: 1, headTris: 0, totalTris: TARGET_TRIS, log })

  // 2. Normalisation
  const box = bbox(pos)
  const size = Math.max(...[0, 1, 2].map((k) => box.max[k] - box.min[k]))
  const cx = (box.min[0] + box.max[0]) / 2
  const cz = (box.min[2] + box.max[2]) / 2
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (pos[i] - cx) / size
    pos[i + 1] = (pos[i + 1] - box.min[1]) / size
    pos[i + 2] = (pos[i + 2] - cz) / size
  }
  log('boîte normalisée :', fmtBox(bbox(pos)), '—', pos.length / 3, 'sommets,', idx.length / 3, 'triangles')

  // 3. Textures
  const mat = srcPrim.getMaterial()
  const images = {
    color: await jpeg(mat.getBaseColorTexture().getImage(), 1024, 85),
    normal: await jpeg(mat.getNormalTexture().getImage(), 512, 90),
    metalRough: await jpeg(mat.getMetallicRoughnessTexture().getImage(), 512, 90),
    ...(emissive && { emissive: await jpeg(fs.readFileSync(emissive), 512, 88) }),
  }
  log('textures :', Object.entries(images).map(([k, b]) => `${k} ${(b.length / 1024).toFixed(0)} Ko`).join(', '))

  // 4. Export
  const doc = new Document()
  const buffer = doc.createBuffer()
  const acc = (t, array) => doc.createAccessor().setType(t).setArray(array).setBuffer(buffer)
  const tex = (k) => doc.createTexture(`${type}_${k}`).setImage(images[k]).setMimeType('image/jpeg')
  const material = doc
    .createMaterial(`bonus_${type}`)
    .setBaseColorTexture(tex('color'))
    .setNormalTexture(tex('normal'))
    .setMetallicRoughnessTexture(tex('metalRough'))
    .setRoughnessFactor(1)
    .setMetallicFactor(1)
  if (images.emissive) material.setEmissiveTexture(tex('emissive')).setEmissiveFactor([1, 1, 1])
  const prim = doc
    .createPrimitive()
    .setMaterial(material)
    .setIndices(acc('SCALAR', idx))
    .setAttribute('POSITION', acc('VEC3', pos))
    .setAttribute('NORMAL', acc('VEC3', nor))
    .setAttribute('TEXCOORD_0', acc('VEC2', uv))
  const node = doc.createNode(`bonus_${type}`).setMesh(doc.createMesh(`bonus_${type}`).addPrimitive(prim))
  doc.createScene(type).addChild(node)

  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize())
  const out = `public/models/bonus_${type}.glb`
  await io.write(out, doc)
  log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko')
}
