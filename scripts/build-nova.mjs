/**
 * Construit public/models/nova.glb à partir du rig Mixamo de Nova (dossier Nova/, hors dépôt).
 *
 * Sources :
 *   - Nova/Nova_Fighting_Idle.fbx : le personnage riggé sur Mixamo (65 os `mixamorig*`, ~500 k triangles,
 *     UV, poids) ; sa garde « Fighting Idle » (boxe) n'est pas reprise ;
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
 *   - états (`look.mocap`, BoxerModel.tsx) : garde au repos (Bouncing Fight Idle, remise en garde de combat olympique par `restance`), pas en arrière / chassés (sur place, en boucle ;
 *     le pas chassé vers la droite est le miroir du gauche), blocage, coup encaissé (les K.O. sont communs à
 *     tous les persos : build-lotus.mjs puis build-knockouts.mjs) ;
 *   - danse de victoire (`dance`).
 * Puis le double coup de pied (Kick/Kick_-_double_kick.fbx, capturé sur le mannequin Unreal) : cuit sur le
 * mannequin et transposé sur Nova (models/mannequin.mjs), comme les coups de Ken.
 *
 * Usage : npm run build:nova (`-- --trace` : course des chevilles et poignets de chaque coup, image par image)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { Quaternion, Vector3 } from 'three'
import { restance } from './models/keyed.mjs'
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
const ANIMS = ['Lead Jab', 'Jab Cross', 'Side Kick', 'Roundhouse Kick', 'Kicking', 'Flying Kick', 'Hurricane Kick', 'Right Block', 'Hit To Body', 'Left Strafe', 'Step Backward', 'Dancing Twerk', 'Bouncing Fight Idle']
const doc = await fbxDocument({
  model: MODEL,
  animations: [...ANIMS.map((n) => ({ file: anim(n), name: n }))],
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
    // Garde : rebond sur l'avant des pieds, mains et appuis de taekwondo posés ensuite (`restance`, plus bas)
    { from: 'Bouncing Fight Idle', as: 'idle' },
    // Pas en boucle : la pose de fin rejoint celle du départ, sans fondu de bouclage (`once`), qui ramènerait
    // la racine au départ avant que son déplacement ne soit retiré
    { from: 'Step Backward', as: 'back', start: 0, end: 0.8, once: true, inPlace: { from: 0, to: 0.8, linear: true } },
    { from: 'Left Strafe', as: 'left', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true } },
    { from: 'Left Strafe', as: 'right', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true }, mirror: true },
    { from: 'Right Block', as: 'guard', start: 0, end: 0.55, once: true },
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

// ───────────── Garde de taekwondo (combat olympique) ─────────────

// De profil, pied gauche devant. Main avant basse et détendue devant la hanche, poing arrière devant la poitrine : les
// captures Mixamo tiennent une garde de boxe, deux mains au menton. Les pas gardent les mêmes mains.
const HANDS = {
  handL: { at: [0.15, -0.12, 0.38], pole: [0.5, -1, -0.4] },
  handR: { at: [-0.1, 0.08, 0.2], pole: [-0.3, -1, -0.3] },
}
restance(out, {
  clip: 'idle',
  hands: HANDS,
  feet: { footL: [0.1, 0.34], footR: [-0.14, -0.34] },
  body: [0, -0.1, 0],
  pose: { body: [0, -10, 0] },
  upright: 0.6,
  bounce: { count: 4, amp: 0.035, heel: { footL: [2, 12], footR: [12, 24] } },
  speed: 1.3,
  log,
})
for (const clip of ['back', 'left', 'right']) restance(out, { clip, hands: HANDS, upright: 0.3, log })

await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
