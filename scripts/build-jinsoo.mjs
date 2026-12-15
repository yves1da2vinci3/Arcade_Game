/**
 * Construit public/models/jinsoo.glb à partir du rig Mixamo de Jin-Soo (dossier Jinsoo/, hors dépôt).
 *
 * Sources :
 *   - Jinsoo/Jinsoo_dle.fbx : le jinsoo.glb précédent riggé sur Mixamo (4 maillages, chacun avec son squelette
 *     partiel, ~52 k triangles) et son idle ivre ;
 *   - Jinsoo/Animations/*.fbx : animations Mixamo sans peau, même squelette ;
 *   - Jinsoo/textures/ : couleur, normales et métal / rugosité du modèle d'origine (le passage par Mixamo les
 *     a perdues). Extraites une fois du jinsoo.glb précédent si le dossier n'existe pas ; les UV du FBX
 *     tombent dessus sans retournement.
 *
 * Même chaîne que Lotus (build-lotus.mjs) : FBX → Document (models/fbx.mjs, maillages fusionnés sur un
 * squelette unique, pieds remis au sol), puis pipeline des persos riggés (models/rigged.mjs). Reciblés :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : idle ivre, marche titubante (toutes directions), esquive du buste
 *     en arrière tenue (garde), roulade (esquive) ;
 *   - danse de victoire (`dance`). Les K.O. sont communs à tous (build-knockouts.mjs).
 *
 * Usage : npm run build:jinsoo (`node scripts/build-jinsoo.mjs --trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'

const DIR = 'Jinsoo'
const OUT = 'public/models/jinsoo.glb'
const TEX = `${DIR}/textures`
const log = (...a) => console.log('[jinsoo]', ...a)

// ───────────── Textures d'origine (une fois) ─────────────

if (!fs.existsSync(`${TEX}/color.jpg`)) {
  await MeshoptDecoder.ready
  const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const prev = await io.read(OUT)
  fs.mkdirSync(TEX, { recursive: true })
  for (const t of prev.getRoot().listTextures()) fs.writeFileSync(`${TEX}/${t.getName().replace(/^jinsoo_/, '')}.jpg`, t.getImage())
  log(`textures extraites de ${OUT} vers ${TEX}/`)
}

// ───────────── FBX → Document ─────────────

const anim = (file) => `${DIR}/Animations/${file}.fbx`
const MODEL = `${DIR}/Jinsoo_dle.fbx`
const ANIMS = [
  'Martelo 2',
  'Hook',
  'Leg Sweep',
  'Cartwheel',
  'Drop Kick',
  'Flying Knee Punch Combo',
  'One Hand Club Combo',
  'Drunk Walk',
  'Dodging Back',
  'Stand To Roll',
  'Silly Dancing',
]
const doc = await fbxDocument({
  model: MODEL,
  animations: [{ file: MODEL, name: 'Drunk Idle' }, ...ANIMS.map((n) => ({ file: anim(n), name: n }))],
  textures: {
    color: fs.readFileSync(`${TEX}/color.jpg`),
    normal: fs.readFileSync(`${TEX}/normal.jpg`),
    metalRough: fs.readFileSync(`${TEX}/metalRough.jpg`),
  },
  material: 'jinsoo',
  log,
})

const trace = process.argv.includes('--trace')

await buildRigged({
  name: 'jinsoo',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête et cheveux. */
  headFrac: 0.79,
  /** Gant (main et poignet) ; chaussures sous le haut des chevilles. */
  gloveBelow: 1.05,
  bootTop: 0.16,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  texSize: { color: 1024 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build) ──
    // Coup de pied ivre (Martelo 2) : fouetté de la jambe gauche, pied à hauteur de tête vers 0,5 s
    { from: 'Martelo 2', as: 'jinsooKick', start: 0.15, end: 1.1, once: true, trace },
    // Coupe de vin (Hook) : crochet du droit, poing qui passe devant vers 0,67 s
    { from: 'Hook', as: 'jinsooHook', start: 0.4, end: 1.2, once: true, trace },
    // Roulade ivre (Leg Sweep) : accroupi, le pied droit fauche au ras du sol vers 1,0 s
    { from: 'Leg Sweep', as: 'jinsooSweep', start: 0.4, end: 1.6, once: true, inPlace: { from: 0.4, to: 1.6 }, trace },
    // Roue de l'ivrogne (Cartwheel) : mains au sol, pied droit puis gauche qui passent devant (1,57 et 1,83 s)
    { from: 'Cartwheel', as: 'jinsooCartwheel', start: 0.3, end: 2.5, once: true, inPlace: { from: 0.3, to: 2.5 }, trace },
    // Drop Kick : saut, les deux pieds devant vers 1,35 s, chute assise, relevé (piège, fin de « Sourire »)
    { from: 'Drop Kick', as: 'jinsooDrop', start: 0.4, end: 2.8, once: true, inPlace: { from: 0.4, to: 2.8 }, trace },
    // Genou volant (Flying Knee Punch Combo) : petit pas, envol, genou au sommet du saut vers 1,0 s, réception basse
    { from: 'Flying Knee Punch Combo', as: 'jinsooKnee', start: 0.5, end: 2.67, once: true, inPlace: { from: 0.5, to: 2.67 }, trace },
    // Gourde fracassée : le grand revers de la massue (One Hand Club Combo), poing droit devant vers 2,17 s
    { from: 'One Hand Club Combo', as: 'jinsooClub', start: 1.85, end: 2.75, once: true, inPlace: { from: 1.85, to: 2.75 }, trace },
    // Les Huit Immortels (spéciale) : la gourde en massue (quatre coups, vers 0,62 / 1,27 / 1,75 / 2,17 s de la
    // source), puis le Drop Kick qui fait tomber, en un seul clip (option `then`). Massue coupée à 2,8 s : le
    // bassin y a le cap du début du Drop Kick (~50°), qui tourne ensuite sur lui-même en l'air
    {
      from: 'One Hand Club Combo',
      as: 'jinsooImmortals',
      start: 0.3,
      end: 2.8,
      once: true,
      then: [{ from: 'Drop Kick', start: 0.45, end: 2.8 }],
      inPlace: { from: 0.3, to: 99 },
      trace,
    },
    // ── États ──
    // Idle ivre du modèle : il tangue, en boucle
    { from: 'Drunk Idle', as: 'idle' },
    // Marche titubante sur place (toutes directions : `look.mocap.walk`)
    { from: 'Drunk Walk', as: 'walk', start: 0, end: 3.0, once: true, inPlace: { from: 0, to: 3.0, linear: true } },
    // Garde : buste qui part en arrière (bassin de 0,96 à 0,80 m), tenu sur la dernière image
    { from: 'Dodging Back', as: 'guard', start: 0, end: 0.55, once: true },
    // Esquive : plongeon, roulade au sol (bassin à 0,2 m), relevé (`look.mocap.dash`)
    { from: 'Stand To Roll', as: 'dash', start: 0.45, end: 1.95, once: true, inPlace: { from: 0.45, to: 1.95 } },
    { from: 'Silly Dancing', as: 'dance' },
  ],
})
