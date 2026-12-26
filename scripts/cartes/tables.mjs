/**
 * Décors des tables : public/cartes/tables/{huit,kems}.webp et leur néon, un masque blanc transparent que la TV teinte.
 *
 * node scripts/cartes/tables.mjs <dossier des rendus de tables.py>
 */
import { mkdirSync, statSync } from 'node:fs'
import sharp from 'sharp'

const dir = process.argv[2]
if (!dir) throw new Error('dossier des rendus manquant')
const out = 'public/cartes/tables'
mkdirSync(out, { recursive: true })
/** Halo autour des tubes : [flou en pixels, force]. */
const HALO = [
  [1.3, 1.15],
  [7, 1.1],
  [26, 1.3],
  [80, 1.5],
]
for (const t of ['huit', 'kems']) {
  await sharp(`${dir}/${t}-base.png`).removeAlpha().resize(1920, 1080).webp({ quality: 84 }).toFile(`${out}/${t}.webp`)
  const tubes = await sharp(`${dir}/${t}-neon.png`).removeAlpha().greyscale().resize(1920, 1080).toBuffer()
  const somme = new Float32Array(1920 * 1080)
  for (const [flou, force] of HALO) {
    const px = await sharp(tubes).blur(flou).greyscale().raw().toBuffer()
    for (let i = 0; i < somme.length; i++) somme[i] += px[i] * force
  }
  const rgba = Buffer.alloc(somme.length * 4, 255)
  for (let i = 0; i < somme.length; i++) rgba[i * 4 + 3] = Math.min(255, somme[i])
  await sharp(rgba, { raw: { width: 1920, height: 1080, channels: 4 } }).webp({ quality: 60, alphaQuality: 80 }).toFile(`${out}/${t}-neon.webp`)
  console.log(t, ['', '-neon'].map((n) => `${Math.round(statSync(`${out}/${t}${n}.webp`).size / 1024)} Ko`).join(' + '))
}
