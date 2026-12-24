/**
 * ANCIEN SCRIPT : ne plus le lancer, il écraserait le style de build-jinsoo-cascadeur.mjs.
 *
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
 * Puis, sur le glb construit :
 *   - backfist capturé sur le mannequin Unreal (Jinsoo/Animations/Backfist (Unreal).fbx, repris de Lotus/) :
 *     os renommés en Mixamo (models/unreal.mjs), cuit sur le mannequin (glb temporaire), puis transposé sur
 *     Jin-Soo comme les K.O. (models/transfer.mjs) ;
 *   - gestes faits main sur l'idle ivre (models/keyed.mjs) : la gorgée (entrée, ouverture de la spéciale),
 *     la chute de l'ivrogne (coup de pied depuis le sol) et le coup encaissé titubant ;
 *   - enchaînements (`concatClips`) : Coupe de vin = crochet puis backfist ; Huit Immortels = gorgée, massue,
 *     Drop Kick. Les débuts de chaque partie sont dans le log, pour CLIP_AT.
 *
 * Usage : npm run build:jinsoo (`node scripts/build-jinsoo.mjs --trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { concatClips, keyedClip } from './models/keyed.mjs'
import { buildRigged } from './models/rigged.mjs'
import { removeAnimations, transferClips } from './models/transfer.mjs'
import { unrealToMixamo } from './models/unreal.mjs'

const DIR = 'Jinsoo'
const OUT = 'public/models/jinsoo.glb'
const TEX = `${DIR}/textures`
// Remplacé le 24 décembre 2026 par build-jinsoo-cascadeur.mjs : relancer ce script remettrait l'ancien Jin-Soo.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-jinsoo-cascadeur.mjs (npm run build:jinsoo). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const log = (...a) => console.log('[jinsoo]', ...a)
const textures = () => ({
  color: fs.readFileSync(`${TEX}/color.jpg`),
  normal: fs.readFileSync(`${TEX}/normal.jpg`),
  metalRough: fs.readFileSync(`${TEX}/metalRough.jpg`),
})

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
  textures: textures(),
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
    // Crochet (Hook) : crochet du droit, poing qui passe devant vers 0,67 s. Seul dans les suites, suivi du
    // backfist pour la Coupe de vin (jinsooCoupe, plus bas)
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

// ───────────── Backfist capturé (mannequin Unreal) ─────────────

const BACKFIST = `${DIR}/Animations/Backfist (Unreal).fbx`
const TMP = `${os.tmpdir()}/jinsoo-mannequin.glb`
// La pose de liaison de ce FBX n'est pas dans les axes de ses os animés : liaison reprise du repos (bindFromRest)
const mannequin = await fbxDocument({
  model: BACKFIST,
  animations: [{ file: BACKFIST, name: 'Backfist' }],
  textures: textures(),
  material: 'mannequin',
  rename: unrealToMixamo,
  bindFromRest: true,
  log: (...a) => log('[mannequin]', ...a),
})
await buildRigged({
  name: 'mannequin',
  src: mannequin,
  out: TMP,
  headFrac: 0.8,
  gloveBelow: 1.05,
  bootTop: 0.15,
  cutBelow: 1.1,
  texSize: { color: 64, normal: 64, metalRough: 64 },
  // Garde du gauche, revers du droit : poing à 0,51 m devant, à hauteur de tête, vers 0,87 s
  bakeClip: [{ from: 'Backfist', as: 'backfist', start: 0, end: 2.3, once: true, inPlace: { from: 0, to: 2.3 }, trace }],
})

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const out = await io.read(OUT)
{
  // Repos du mannequin = sa garde de profil (bindFromRest) : tronc aligné aussi (trunk)
  const r = transferClips(await io.read(TMP), ['backfist'], out, { label: 'mannequin', trunk: true })
  log(`backfist transposé : hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°, hanche ${r.hip.toFixed(0)}°, buste ${r.chest.toFixed(0)}°`)
  fs.rmSync(TMP)
}

// ───────────── Gestes faits main (keyed.mjs) ─────────────
// Repère du perso : x à sa gauche, y en haut, z devant ; décalages en degrés (x : vers l'avant, y : tourne à
// gauche, z : penche à droite). Pieds de l'idle gardés au sol par IK (`to: 'world'`).

const FEET = {
  footL: { to: 'world', at: [0.17, 0.14, 0.01], pole: [0.2, 0, 1] },
  footR: { to: 'world', at: [-0.1, 0.14, -0.16], pole: [-0.2, 0, 1] },
}
/** Main gauche posée sur la hanche, coude en dehors. */
const HIP_L = { to: 'torso', at: [0.2, -0.08, 0.06], pole: [1, 0, -0.6] }
const base = { clip: 'idle', t: 0 }

// Gorgée : la gourde monte à la bouche, tête renversée, il boit en tanguant, puis s'essuie la bouche du revers
keyedClip(out, {
  as: 'jinsooSwig',
  base,
  log,
  keys: [
    { t: 0 },
    { t: 0.35, pose: { chest: [-5, 10, 0] }, reach: { handR: { to: 'head', at: [-0.06, 0.1, 0.16], pole: [-1, -0.2, 0.2] }, handL: HIP_L } },
    {
      t: 0.6,
      body: [0.02, 0, -0.03],
      pose: { torso: [-6, 0, 4], chest: [-12, 10, 0], head: [-35, 0, 0] },
      reach: { handR: { to: 'head', at: [-0.03, 0.2, 0.09], pole: [-1, 0.2, 0.2] }, handL: HIP_L, ...FEET },
    },
    {
      t: 1.0,
      body: [-0.02, 0, -0.04],
      pose: { torso: [-8, 0, -4], chest: [-12, 10, 0], head: [-40, 0, 6] },
      reach: { handR: { to: 'head', at: [-0.02, 0.21, 0.08], pole: [-1, 0.2, 0.2] }, handL: HIP_L, ...FEET },
    },
    { t: 1.2, pose: { chest: [0, -5, 0], head: [5, -10, 0] }, reach: { handR: { to: 'head', at: [-0.12, 0.05, 0.15], pole: [-1, -0.5, 0] }, ...FEET } },
    { t: 1.38, pose: { chest: [0, 5, 0], head: [5, 10, 0] }, reach: { handR: { to: 'head', at: [0.1, 0.05, 0.14], pole: [-0.5, -1, 0] }, ...FEET } },
    { t: 1.65 },
  ],
})

// Coup encaissé : la tête part en arrière, bras qui battent, un pas en arrière, il se rattrape
keyedClip(out, {
  as: 'hit',
  base,
  log,
  keys: [
    { t: 0 },
    {
      t: 0.12,
      body: [0, -0.02, -0.1],
      pose: { torso: [-14, 8, 6], chest: [-12, 0, 0], head: [-28, 12, 0] },
      reach: { handL: { to: 'chest', at: [0.45, 0.15, 0.05], pole: [0, -1, -0.5] }, handR: { to: 'chest', at: [-0.42, 0.25, -0.05], pole: [0, -1, -0.5] } },
    },
    {
      t: 0.38,
      body: [-0.04, -0.06, -0.2],
      pose: { torso: [-10, -6, -10], chest: [-6, 0, -6], head: [-10, -8, 8] },
      reach: {
        handL: { to: 'chest', at: [0.5, -0.05, 0.1], pole: [0, -1, -0.5] },
        handR: { to: 'chest', at: [-0.35, 0.3, 0.15], pole: [0, -1, -0.5] },
        footL: { to: 'world', at: [0.22, 0.14, -0.3], pole: [0.2, 0, 1] },
      },
    },
    { t: 0.65, body: [0.03, -0.04, -0.1], pose: { torso: [6, 4, 6], head: [8, 4, -6] } },
    { t: 1.0 },
  ],
})

// Chute de l'ivrogne (fin de « La Gourde qui roule ») : il bascule en arrière, main gauche au sol, le pied droit
// part du sol vers l'adversaire (impact à 0,5 s), puis il se relève d'un coup de reins
const KICK = (y, z) => ({
  handL: { to: 'world', at: [0.4, 0.05, -0.6], pole: [1, 0.3, 0] },
  handR: { to: 'chest', at: [-0.35, 0.2, 0.15] },
  footL: { to: 'world', at: [0.22, 0.1, 0.25], pole: [0.3, 0, 1] },
  footR: { to: 'world', at: [-0.12, y, z], pole: [0, 1, 0] },
})
keyedClip(out, {
  as: 'jinsooFall',
  base,
  log,
  keys: [
    { t: 0 },
    { t: 0.22, body: [0, -0.25, -0.12], pose: { torso: [-22, 0, 0], head: [10, 0, 0] }, reach: { handL: { to: 'world', at: [0.4, 0.35, -0.5], pole: [1, 0, 0] }, ...FEET } },
    { t: 0.5, body: [0, -0.55, -0.3], pose: { torso: [-48, 10, -8], head: [30, 0, 0] }, reach: KICK(1.5, 0.75) },
    { t: 0.65, body: [0, -0.55, -0.3], pose: { torso: [-45, 10, -8], head: [28, 0, 0] }, reach: KICK(1.3, 0.7) },
    {
      t: 0.88,
      body: [0, -0.45, -0.2],
      pose: { torso: [-25, 0, 0], head: [15, 0, 0] },
      reach: {
        handL: { to: 'world', at: [0.42, 0.1, -0.55], pole: [1, 0.3, 0] },
        footL: { to: 'world', at: [0.2, 0.12, 0.15], pole: [0.3, 0, 1] },
        footR: { to: 'world', at: [-0.12, 0.12, 0.1], pole: [-0.3, 0, 1] },
      },
    },
    { t: 1.08, body: [0, -0.15, -0.02], pose: { torso: [18, 0, 0] }, reach: FEET },
    { t: 1.35 },
  ],
})

// ───────────── Enchaînements ─────────────

// Coupe de vin : crochet (impact à 0,27 s) puis backfist (impact à 0,87 s de la capture, 0,37 s de l'extrait)
concatClips(out, 'jinsooCoupe', [{ clip: 'jinsooHook' }, { clip: 'backfist', start: 0.5, end: 1.25 }], log)
// Huit Immortels : la gorgée avant la massue et le Drop Kick (impacts de jinsooImmortals décalés d'autant)
concatClips(out, 'jinsooImmortals', [{ clip: 'jinsooSwig' }, { clip: 'jinsooImmortals' }], log)
removeAnimations(out, ['backfist'])
await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
