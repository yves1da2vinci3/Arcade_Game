/**
 * Construit les balles de Dodgeball Royale (public/models/dodge/ball_<id>.glb) :
 *   - classic   : Ball_2/         — balle de gymnase noir et blanc, logo « DODGEBALL » ;
 *   - lightning : ball_lighting/  — balle néon bleue à éclairs, avec texture émissive (texture_emissive.png) ;
 *   - gold      : Balle_dor/      — balle d'or, seule à enlever une vie (toujours en jeu, pas au choix du salon).
 *
 * Chaque source est un objet seul texturé en PBR (couleur, normales, métal / rugosité en 2048²),
 * ~500 k triangles, ~1,8 m de diamètre. Ce script :
 *   1. le simplifie (~6 k triangles : petit à l'écran, 3 à 5 balles en jeu) en gardant normales et UV ;
 *   2. le normalise : centré sur l'origine, diamètre 1 (le jeu le met à l'échelle du rayon de balle) ;
 *   3. réduit les textures (couleur 1024², normales, métal / rugosité et émissive 512²) ;
 *   4. écrit un glTF statique compressé (meshopt).
 *
 * Les fichiers base_basic_shaded.glb (éclairage figé) ne sont pas utilisés.
 *
 * Usage : npm run build:balls (ou `node scripts/build-balls.mjs gold` pour une seule balle)
 */
import { Document } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
import { bbox, createIO, fmtBox, simplifyPbr } from './models/common.mjs'

const BALLS = [
  { id: 'classic', src: 'Ball_2/base_basic_pbr.glb' },
  { id: 'lightning', src: 'ball_lighting/base_basic_pbr.glb', emissive: 'ball_lighting/texture_emissive.png' },
  { id: 'gold', src: 'Balle_dor/base_basic_pbr.glb' },
]
const TARGET_TRIS = 6000
/** Balles demandées en argument (toutes par défaut). */
const only = process.argv.slice(2)

const jpeg = (input, size, quality) => sharp(input).resize(size, size).removeAlpha().jpeg({ quality, mozjpeg: true }).toBuffer()

const io = await createIO()
fs.mkdirSync('public/models/dodge', { recursive: true })

for (const { id, src, emissive } of BALLS) {
  if (only.length && !only.includes(id)) continue
  const log = (...a) => console.log(`[balle ${id}]`, ...a)
  const srcPrim = (await io.read(src)).getRoot().listMeshes()[0].listPrimitives()[0]

  // 1. Simplification (pas de zone dense : headFrac = 1)
  const { idx, pos, nor, uv } = simplifyPbr(srcPrim, { headFrac: 1, headTris: 0, totalTris: TARGET_TRIS, log })

  // 2. Normalisation : centre de la boîte à l'origine, plus grande dimension = 1
  const box = bbox(pos)
  const size = Math.max(...[0, 1, 2].map((k) => box.max[k] - box.min[k]))
  const c = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2)
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) pos[i + k] = (pos[i + k] - c[k]) / size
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
  const tex = (k) => doc.createTexture(`${id}_${k}`).setImage(images[k]).setMimeType('image/jpeg')
  const material = doc
    .createMaterial(`ball_${id}`)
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
  const node = doc.createNode(`ball_${id}`).setMesh(doc.createMesh(`ball_${id}`).addPrimitive(prim))
  doc.createScene(id).addChild(node)

  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize())
  const out = `public/models/dodge/ball_${id}.glb`
  await io.write(out, doc)
  log('écrit', out, (fs.statSync(out).size / 1024).toFixed(0), 'Ko')
}
