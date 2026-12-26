/**
 * Images des trois jeux et des trois paquets de cartes : public/cartes/jeux/{rush,huit,kems,classique,arcade,neon}.webp.
 *
 * node scripts/cartes/jeux.mjs <dossier>
 * Le dossier contient les captures {nom}.png de /dev/cartes?sujet=cartes&qui={nom} (450 × 600 à l'échelle 2, fond transparent).
 * Il reçoit aussi cartes-decor.png, le fond de la carte du salon (scripts/build-cartes.mjs).
 */
import { mkdirSync, statSync } from 'node:fs'
import sharp from 'sharp'

const dir = process.argv[2]
if (!dir) throw new Error('dossier des captures manquant')
const out = 'public/cartes/jeux'
mkdirSync(out, { recursive: true })
const [W, H] = [840, 800]

/** Table rendue, avec ses néons allumés d'une couleur. */
async function table(nom, couleur) {
  const base = sharp(`public/cartes/tables/${nom}.webp`)
  const { width, height } = await base.metadata()
  const masque = await sharp(`public/cartes/tables/${nom}-neon.webp`).ensureAlpha().extractChannel(3).resize(width, height).toBuffer()
  const neon = await sharp({ create: { width, height, channels: 3, background: couleur } }).joinChannel(masque).png().toBuffer()
  return base.composite([{ input: neon }]).modulate({ brightness: 1.35, saturation: 1.15 }).png().toBuffer()
}
const degrade = (a, b, extra = '') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${extra}</svg>`)
const anneau = (r, c, w, o) => `<circle cx="420" cy="380" r="${r}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`

const huit = await table('huit', '#ffd76a')
const FONDS = {
  rush: degrade('#6a35c9', '#170a35', anneau(330, '#5fe0f5', 26, 0.25) + anneau(330, '#bdf6ff', 7, 0.95) + anneau(372, '#ff6fa8', 22, 0.25) + anneau(372, '#ffd0e2', 5, 0.9)),
  huit,
  kems: await table('kems', '#8fe9ff'),
  classique: degrade('#2f8a5c', '#0c2b1f'),
  arcade: degrade('#c4602c', '#2b1020'),
  neon: degrade('#40289a', '#0b0620'),
}
await sharp(huit).toFile(`${dir}/cartes-decor.png`)

for (const [nom, fond] of Object.entries(FONDS)) {
  // Mascottes comprises pour un jeu, cartes seules et plus grandes pour un paquet
  const paquet = ['classique', 'arcade', 'neon'].includes(nom)
  const sujet = await sharp(`${dir}/${nom}.png`)
    .extract(paquet ? { left: 0, top: 310, width: 900, height: 620 } : { left: 12, top: 330, width: 876, height: 740 })
    .resize({ width: paquet ? 820 : 830 })
    .toBuffer()
  const { width, height } = await sharp(sujet).metadata()
  await sharp(fond)
    .resize(W, H, { fit: 'cover' })
    .composite([{ input: sujet, left: Math.round((W - width) / 2), top: Math.round((H - height) / 2) - 10 }])
    .webp({ quality: 80 })
    .toFile(`${out}/${nom}.webp`)
  console.log(nom, Math.round(statSync(`${out}/${nom}.webp`).size / 1024), 'Ko')
}
