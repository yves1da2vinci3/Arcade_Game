/**
 * Images des cartes du salon : public/lobby/cartes/{jeu}-fond.webp et {jeu}-sujet.webp.
 *
 * node scripts/build-cartes.mjs <dossier> [jeu…]   (sans jeu : tous)
 * Le dossier contient les captures : {jeu}.png (page /dev/cartes?sujet={jeu}, 450 × 600 à l'échelle 2, fond transparent) et
 * relais-decor.png (page /dev/relais?section=3, sans l'interface, 1280 × 720 à l'échelle 2, vers 6 s de jeu). Les autres fonds viennent des images d'arènes du jeu.
 */
import { mkdirSync, statSync } from 'node:fs'
import sharp from 'sharp'

const [dir, ...voulus] = process.argv.slice(2)
if (!dir) throw new Error('dossier des captures manquant')
const out = 'public/lobby/cartes'
mkdirSync(out, { recursive: true })
const [W, H] = [600, 800]

/** `zone` : part de l'image gardée [gauche, haut, largeur, hauteur], de 0 à 1. */
const JEUX = {
  boxe: { accent: '#f07b3f', src: 'public/boxe/arenas/tokyo.jpg', zone: [0.27, 0, 0.42, 1] },
  quiz: { accent: '#b18cff' },
  dodge: { accent: '#3fc8ff', src: 'public/dodge/arenas/gymnase.jpg', zone: [0.3, 0, 0.42, 1] },
  chase: { accent: '#ff2a4b', src: 'public/chase/arenas/stade.jpg', zone: [0.28, 0, 0.42, 1] },
  relais: { accent: '#ff8a3d', src: `${dir}/relais-decor.png`, zone: [0.3, 0, 0.238, 0.562] },
  // cartes-decor.png : fait par scripts/cartes/jeux.mjs
  cartes: { accent: '#ffc94d', src: `${dir}/cartes-decor.png`, zone: [0.03, 0.14, 0.34, 0.8] },
}

const rayons = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2
  const p = (d) => `${300 + Math.cos(a + d) * 900},${330 + Math.sin(a + d) * 900}`
  return `<polygon points="300,330 ${p(0)} ${p(0.17)}" fill="#c9a4ff" opacity="0.2"/>`
}).join('')
const points = Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 197) % 600}" cy="${(i * 331) % 800}" r="${1.5 + (i % 4) * 1.3}" fill="${['#fff', '#ff7bd5', '#6fd0ff', '#ffd76a'][i % 4]}" opacity="${0.35 + (i % 5) * 0.12}"/>`).join('')
const PLATEAU = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="41%" r="75%"><stop offset="0" stop-color="#b46bff"/><stop offset="0.45" stop-color="#5a22b8"/><stop offset="1" stop-color="#160638"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${rayons}${points}<circle cx="300" cy="330" r="215" fill="none" stroke="#ff7bd5" stroke-width="9" opacity="0.55"/><circle cx="300" cy="330" r="248" fill="none" stroke="#6fd0ff" stroke-width="4" opacity="0.5"/></svg>`

const voile = (c) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0616" stop-opacity="0.15"/><stop offset="0.5" stop-color="${c}" stop-opacity="0.12"/><stop offset="1" stop-color="#0c0616" stop-opacity="0.85"/></linearGradient><radialGradient id="v" cx="50%" cy="42%" r="70%"><stop offset="0.5" stop-color="#0c0616" stop-opacity="0"/><stop offset="1" stop-color="#0c0616" stop-opacity="0.55"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#b)"/><rect width="100%" height="100%" fill="url(#v)"/></svg>`,
  )

let total = 0
for (const [jeu, { accent, src, zone }] of Object.entries(JEUX)) {
  if (voulus.length && !voulus.includes(jeu)) continue
  let fond = sharp(src ?? Buffer.from(PLATEAU))
  if (zone) {
    const m = await fond.metadata()
    const [l, t, w, h] = [zone[0] * m.width, zone[1] * m.height, zone[2] * m.width, zone[3] * m.height].map(Math.round)
    fond = fond.extract({ left: l, top: t, width: w, height: h })
  }
  // Léger flou : le décor recule, le sujet se détache
  const image = await fond.resize(W, H, { fit: 'cover' }).blur(src ? 1.6 : 0.6).modulate({ saturation: 1.18, brightness: 1.05 }).toBuffer()
  await sharp(image).composite([{ input: voile(accent) }]).webp({ quality: 74 }).toFile(`${out}/${jeu}-fond.webp`)

  // Le haut vide est coupé : la tête touche le bord de l'image, la carte sait de combien elle dépasse
  const brut = sharp(`${dir}/${jeu}.png`)
  const { width, height } = await brut.metadata()
  const { info } = await sharp(await brut.toBuffer()).trim({ threshold: 8 }).toBuffer({ resolveWithObject: true })
  const haut = Math.max(0, -info.trimOffsetTop - 6)
  const bas = jeu === 'quiz' ? Math.min(height, haut + info.height + 12) : height
  await sharp(`${dir}/${jeu}.png`).extract({ left: 0, top: haut, width, height: bas - haut }).resize({ height: 880 }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${out}/${jeu}-sujet.webp`)
  const poids = ['fond', 'sujet'].map((n) => Math.round(statSync(`${out}/${jeu}-${n}.webp`).size / 1024))
  total += poids[0] + poids[1]
  console.log(jeu, `fond ${poids[0]} Ko, sujet ${poids[1]} Ko`)
}
console.log('total', total, 'Ko')
