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
 *     le pas chassé vers la droite est le miroir du gauche), coup encaissé (les K.O. sont communs à
 *     tous les persos : build-lotus.mjs puis build-knockouts.mjs) ;
 *   - danse de victoire (`dance`).
 * Puis le double coup de pied (Kick/Kick_-_double_kick.fbx, capturé sur le mannequin Unreal) : cuit sur le
 * mannequin et transposé sur Nova (models/mannequin.mjs), comme les coups de Ken.
 * Enfin le blocage (`guard`), posé à la main sur une image de la garde (models/keyed.mjs).
 *
 * Usage : npm run build:nova (`-- --trace` : course des chevilles et poignets de chaque coup, image par image)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { Quaternion, Vector3 } from 'three'
import { keyedClip } from './models/keyed.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { readAnimation } from './models/transfer.mjs'
import { buildRigged } from './models/rigged.mjs'

const DIR = 'Nova'
/** `OUT=public/models/pilot/nova.glb` : essai, sans toucher au modèle du jeu. */
const OUT = process.env.OUT ?? 'public/models/nova.glb'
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
const ANIMS = ['Lead Jab', 'Jab Cross', 'Side Kick', 'Roundhouse Kick', 'Kicking', 'Flying Kick', 'Hurricane Kick', 'Hit To Body', 'Left Strafe', 'Step Backward', 'Dancing Twerk']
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
/**
 * Cap de la racine du double coup de pied, [fraction du clip, degrés]. La capture est jouée de profil (−90° la met de
 * face) ; elle part de la garde, pivote sur le pied d'appui pour que le pied D arrive droit devant aux deux touches,
 * puis revient en garde.
 */
const DOUBLE_YAW = [[0, -125], [0.17, -43], [0.4, -50], [0.9, -145], [1, -150]]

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
    { from: 'Hit To Body', as: 'hit', start: 0, end: 1.1, once: true },
    { from: 'Dancing Twerk', as: 'dance', start: 0, end: 15.2 },
  ],
})

// ───────────── Double coup de pied (mannequin Unreal, Kick/, models/mannequin.mjs) ─────────────

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const out = await io.read(OUT)
await mannequinClips({
  target: out,
  name: 'nova',
  textures: { color: fs.readFileSync(`${TEX}/color.jpg`), normal: fs.readFileSync(`${TEX}/normal.jpg`), metalRough: fs.readFileSync(`${TEX}/metalRough.jpg`) },
  log,
  animations: [{ file: 'Kick/Kick_-_double_kick.fbx', name: 'Double Kick' }],
  // Dubal dangsong : le pied D part au corps (0,76 m) vers 1,0 s, puis remonte à la tête (1,86 m) vers 1,3 s, sans
  // reposer ; retour en garde vers 2,1 s
  bakeClip: [{ from: 'Double Kick', as: 'novaDouble', start: 0.75, end: 2.2, once: true, inPlace: { from: 0.75, to: 2.2 }, trace }],
  // Repos du mannequin de profil : sans cette option, genoux, tibias et pieds étaient vissés de 90°
  twist: true,
})
// La capture est jouée de profil (le mannequin regarde +x, à sa gauche) : la racine est tournée vers l'avant
{
  const c = readAnimation(out, 'novaDouble')
  const up = new Vector3(0, 1, 0)
  const rot = c.tracks.get('body.rotation')
  const pos = c.tracks.get('body.translation')
  const q = new Quaternion()
  const v = new Vector3()
  const prev = new Quaternion()
  c.times.forEach((t, f) => {
    const u = t / c.times.at(-1)
    const i = Math.max(0, DOUBLE_YAW.findLastIndex(([at]) => at <= u))
    const [a, b] = [DOUBLE_YAW[i], DOUBLE_YAW[Math.min(i + 1, DOUBLE_YAW.length - 1)]]
    const w = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0
    const turn = new Quaternion().setFromAxisAngle(up, ((a[1] + (b[1] - a[1]) * w * w * (3 - 2 * w)) * Math.PI) / 180)
    q.fromArray(rot, 4 * f).premultiply(turn)
    if (f > 0 && q.dot(prev) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
    prev.copy(q)
    q.toArray(rot, 4 * f)
    v.fromArray(pos, 3 * f).applyQuaternion(turn).toArray(pos, 3 * f)
  })
}

// ───────────── Blocage de taekwondo : double avant-bras ─────────────

// Posé sur une image de la garde, donc mêmes appuis : de profil, buste droit, genoux plus fléchis. L'avant-bras avant (G)
// se dresse devant le visage, poing à hauteur du front ; l'autre couvre les côtes. En boucle, il respire à peine. La
// capture Mixamo (« Right Block ») pliait Nova en deux, tête 40 cm plus bas, et la laissait figée ainsi.
const BLOCK = (dip) => ({
  body: [0, -0.06 - dip, 0],
  // Buste tourné vers l'adversaire, tête qui compense : de profil, le bras arrière traversait les côtes
  pose: { chest: [0, 26, 0], head: [6, -26, 0] },
  reach: {
    handL: { to: 'head', at: [0.145, 0.03 - dip, 0.38], pole: [0.15, -1, 0.1] },
    handR: { to: 'chest', at: [-0.17, 0.02 + dip, 0.18], pole: [-1, -0.8, 0] },
    footL: { to: 'world', at: [0.08, 0.2, 0.3], pole: [0.2, 0, 1] },
    footR: { to: 'world', at: [-0.02, 0.19, -0.25], pole: [-0.5, 0, 1] },
  },
})
keyedClip(out, {
  as: 'guard',
  base: { clip: 'idle', t: 0.83 },
  log,
  keys: [{ t: 0, ...BLOCK(0) }, { t: 0.8, ...BLOCK(0.012) }, { t: 1.6, ...BLOCK(0) }],
})

await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
