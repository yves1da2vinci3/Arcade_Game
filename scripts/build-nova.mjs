/**
 * Construit public/models/nova.glb à partir du rig Mixamo de Nova (dossier Nova/, hors dépôt).
 *
 * Sources :
 *   - Nova/Nova_Fighting_Idle.fbx : le personnage riggé sur Mixamo (65 os `mixamorig*`, ~500 k triangles,
 *     UV, poids) et son animation « Fighting Idle » ;
 *   - Nova/Animations/*.fbx : animations Mixamo sans peau, même squelette ;
 *   - Nova/textures/ : couleur, normales et métal / rugosité du modèle d'origine (le passage par Mixamo les
 *     a perdues). Extraites une fois du nova.glb précédent si le dossier n'existe pas ; les UV du FBX
 *     tombent dessus sans retournement.
 *
 * Le FBX est converti en Document (models/fbx.mjs), puis passe par le pipeline des persos riggés
 * (models/rigged.mjs) : simplification, poids regroupés sur les os du jeu, couleur en 1024² (mémoire vidéo
 * d'un portable), et chaque animation reciblée sur le squelette du jeu :
 *   - coups (`look.moveClips`, calés sur l'avancement du coup, impacts dans CLIP_AT) : extrait joué une fois,
 *     déplacement retiré (`inPlace`), la simulation fait avancer le boxeur (`lunge`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : garde au repos, pas en arrière / chassés (sur place, en boucle ;
 *     le pas chassé vers la droite est le miroir du gauche), blocage, coup encaissé, K.O. ;
 *   - danse de victoire (`dance`).
 *
 * Usage : npm run build:nova (`-- --trace` : course des chevilles et poignets de chaque coup, image par image)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'

const DIR = 'Nova'
const OUT = 'public/models/nova.glb'
const TEX = `${DIR}/textures`
const log = (...a) => console.log('[nova]', ...a)

// ───────────── Textures d'origine (une fois) ─────────────

if (!fs.existsSync(`${TEX}/color.jpg`)) {
  await MeshoptDecoder.ready
  const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const prev = await io.read(OUT)
  fs.mkdirSync(TEX, { recursive: true })
  for (const t of prev.getRoot().listTextures()) fs.writeFileSync(`${TEX}/${t.getName().replace(/^nova_/, '')}.jpg`, t.getImage())
  log(`textures extraites de ${OUT} vers ${TEX}/`)
}

// ───────────── FBX → Document ─────────────

const anim = (file) => `${DIR}/Animations/${file}.fbx`
const MODEL = `${DIR}/Nova_Fighting_Idle.fbx`
const ANIMS = ['Lead Jab', 'Jab Cross', 'Side Kick', 'Roundhouse Kick', 'Kicking', 'Flying Kick', 'Hurricane Kick', 'Right Block', 'Hit To Body', 'Knocked Out', 'Left Strafe', 'Step Backward', 'Dancing Twerk']
const doc = await fbxDocument({
  model: MODEL,
  animations: [{ file: MODEL, name: 'Fighting Idle' }, ...ANIMS.map((n) => ({ file: anim(n), name: n }))],
  textures: {
    color: fs.readFileSync(`${TEX}/color.jpg`),
    normal: fs.readFileSync(`${TEX}/normal.jpg`),
    metalRough: fs.readFileSync(`${TEX}/metalRough.jpg`),
  },
  log,
})

const trace = process.argv.includes('--trace')

await buildRigged({
  name: 'nova',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête, cou et locks. */
  headFrac: 0.76,
  /** Poignets vers 0,95 (mitaines jusqu'à ~0,84) ; chaussures sous ~0,15. */
  gloveBelow: 0.96,
  bootTop: 0.15,
  cutBelow: 1.0,
  texSize: { color: 1024 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build) ──
    { from: 'Lead Jab', as: 'novaJab', start: 0.25, end: 0.9, once: true, trace },
    { from: 'Jab Cross', as: 'novaCross', start: 0.45, end: 1.15, once: true, trace },
    { from: 'Side Kick', as: 'novaSide', start: 0.2, end: 1.45, once: true, inPlace: { from: 0.25, to: 1.4 }, trace },
    { from: 'Roundhouse Kick', as: 'novaRound', start: 0.5, end: 1.55, once: true, inPlace: { from: 0.55, to: 1.5 }, trace },
    { from: 'Kicking', as: 'novaJump', start: 0.85, end: 2.35, once: true, inPlace: { from: 0.9, to: 2.3 }, trace },
    { from: 'Flying Kick', as: 'novaFlying', start: 0, end: 1.2, once: true, inPlace: { from: 0.05, to: 1.05 }, trace },
    { from: 'Hurricane Kick', as: 'novaHurricane', start: 0, end: 1.83, once: true, inPlace: { from: 0, to: 1.83, linear: true }, trace },
    // ── États ──
    { from: 'Fighting Idle', as: 'idle', start: 0, end: 3.3 },
    // Pas en boucle : la pose de fin rejoint celle du départ, sans fondu de bouclage (`once`), qui ramènerait
    // la racine au départ avant que son déplacement ne soit retiré
    { from: 'Step Backward', as: 'back', start: 0, end: 0.8, once: true, inPlace: { from: 0, to: 0.8, linear: true } },
    { from: 'Left Strafe', as: 'left', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true } },
    { from: 'Left Strafe', as: 'right', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true }, mirror: true },
    { from: 'Right Block', as: 'guard', start: 0, end: 0.55, once: true },
    { from: 'Hit To Body', as: 'hit', start: 0, end: 1.1, once: true },
    { from: 'Knocked Out', as: 'ko', start: 1.0, end: 4.0, once: true },
    { from: 'Dancing Twerk', as: 'dance', start: 0, end: 15.2 },
  ],
})
