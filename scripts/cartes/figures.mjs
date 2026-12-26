/**
 * Figures des paquets Classique et Arcade : public/cartes/figures/{classique|arcade}/{V|D|R}-{enseigne}.webp
 *
 * node scripts/cartes/figures.mjs classique <dossier>   {jack|queen|king}-{spades|hearts|diamonds|clubs}.png, 960 × 1440, tirés des
 *   « English pattern … .svg » de Dmitry Fomin sur Wikimedia Commons (CC0)
 * node scripts/cartes/figures.mjs arcade <dossier>      fig_{perso}.png, captures 500 × 600 à l'échelle 2, fond transparent, de
 *   /dev/cartes?sujet=figure&qui={perso} (Titan et Flash avec &clip=jab : leurs gants cachent le visage en garde)
 */
import { mkdirSync, statSync } from 'node:fs'
import sharp from 'sharp'

const [, , style, dir] = process.argv
if (!['classique', 'arcade'].includes(style) || !dir) throw new Error('usage : figures.mjs classique|arcade <dossier>')
const out = `public/cartes/figures/${style}`
mkdirSync(out, { recursive: true })
const [W, H] = [400, 640]
let total = 0
const ecrit = async (img, nom) => {
  await img.webp({ quality: 82 }).toFile(`${out}/${nom}.webp`)
  total += statSync(`${out}/${nom}.webp`).size
}

if (style === 'classique') {
  const [V, E] = [{ jack: 'V', queen: 'D', king: 'R' }, { spades: 'pique', hearts: 'coeur', diamonds: 'carreau', clubs: 'trefle' }]
  for (const [v, nv] of Object.entries(V))
    for (const [e, ne] of Object.entries(E)) {
      const { data, info } = await sharp(`${dir}/${v}-${e}.png`).flatten({ background: '#fff' }).extract({ left: 80, top: 80, width: 800, height: 1280 }).raw().toBuffer({ resolveWithObject: true })
      // Leur rouge clair devient celui de nos enseignes
      for (let i = 0; i < data.length; i += 3) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
        if (r < 235 || Math.abs(g - b) > 24) continue
        const t = Math.min(1, (255 - g) / 170)
        ;[213, 40, 59].forEach((c, k) => (data[i + k] = Math.round(255 + (c - 255) * t)))
      }
      await ecrit(sharp(data, { raw: info }).resize(W, H), `${nv}-${ne}`)
    }
} else {
  const TEINTE = { pique: ['#3b4a86', '#10142c'], coeur: ['#d8415a', '#4a0c1c'], carreau: ['#e59a35', '#5a2a08'], trefle: ['#3f9a68', '#0b3020'] }
  /** Perso, puis milieu et haut de la tête et largeur gardée, dans une image de 300 × 360. */
  const FIGURES = {
    'V-pique': ['flash', 143, 52, 176],
    'V-coeur': ['blaze', 162, 60, 176],
    'V-carreau': ['spark', 150, 37, 176],
    'V-trefle': ['jinsoo', 156, 108, 168],
    'D-pique': ['nova', 152, 62, 172],
    'D-coeur': ['lotus', 154, 127, 168],
    'D-carreau': ['vortex', 162, 45, 176],
    'D-trefle': ['kobra', 150, 67, 168],
    'R-pique': ['mantis', 126, 120, 170],
    'R-coeur': ['titan', 196, 43, 184],
    'R-carreau': ['ken', 150, 45, 176],
    'R-trefle': ['zumbi', 154, 50, 190],
  }
  for (const [nom, [qui, cx, haut, large]] of Object.entries(FIGURES)) {
    const [clair, sombre] = TEINTE[nom.slice(2)]
    const k = 1000 / 300
    const zone = { left: Math.round((cx - large / 2) * k), top: Math.round((haut - 13) * k), width: Math.round(large * k), height: Math.round(large * 0.8 * k) }
    // Marge autour de la capture : la zone peut dépasser le bord
    const large2 = await sharp(`${dir}/fig_${qui}.png`).extend({ left: 200, right: 200, top: 200, bottom: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
    const buste = await sharp(large2).extract({ ...zone, left: zone.left + 200, top: zone.top + 200 }).resize(W, H / 2).png().toBuffer()
    const rayons = Array.from({ length: 22 }, (_, i) => {
      const p = (d) => `${200 + Math.cos(((i + d) / 22) * 2 * Math.PI) * 600},${170 + Math.sin(((i + d) / 22) * 2 * Math.PI) * 600}`
      return `<polygon points="200,170 ${p(0)} ${p(0.5)}" fill="#fff" opacity="0.09"/>`
    }).join('')
    const fond = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H / 2}"><defs><radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${clair}"/><stop offset="1" stop-color="${sombre}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${rayons}<circle cx="200" cy="165" r="136" fill="none" stroke="#ffd98a" stroke-width="5" opacity="0.75"/></svg>`)
    const moitie = await sharp(fond).composite([{ input: buste }]).png().toBuffer()
    const bas = await sharp(moitie).rotate(180).png().toBuffer()
    // Séparation en biais : chaque moitié mord sur l'autre
    const masque = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H / 2}"><polygon points="0,0 400,0 400,300 0,320" fill="#fff"/></svg>`)
    const haute = await sharp(moitie).composite([{ input: masque, blend: 'dest-in' }]).png().toBuffer()
    const bande = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="-20" y="313" width="440" height="14" fill="#8a5f16"/><rect x="-20" y="315" width="440" height="10" fill="#ffd98a"/><rect x="2" y="2" width="396" height="636" fill="none" stroke="#ffd98a" stroke-width="4"/></svg>`)
    await ecrit(
      sharp({ create: { width: W, height: H, channels: 3, background: sombre } }).composite([
        { input: bas, top: H / 2, left: 0 },
        { input: haute, top: 0, left: 0 },
        { input: bande, top: 0, left: 0 },
      ]),
      nom,
    )
  }
}
console.log(style, Math.round(total / 1024), 'Ko')
