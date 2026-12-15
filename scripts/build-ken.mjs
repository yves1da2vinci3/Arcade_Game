/**
 * Construit public/models/ken.glb à partir du rig Mixamo de Ken, nom complet Kai (dossier Ken_character/, hors dépôt).
 *
 * Sources :
 *   - Ken_character/Ken_Fighting Idle.fbx : le personnage riggé sur Mixamo (4 maillages, os `mixamorig*`) et sa
 *     garde basse, sans texture ;
 *   - Ken_character/ancien_ken.glb : l'ancien public/models/ken.glb (construit depuis New_Ken/). Le FBX en vient
 *     (exporté en OBJ, puis riggé sur Mixamo) : mêmes sommets, mêmes UV. On reprend ses trois textures PBR et
 *     son salut (`dance`) ;
 *   - Ken_character/Animations/*.fbx : coups capturés. Mixamo (même squelette) : Mma Kick. Mannequin Unreal :
 *     Block, Dodge, Axe kick, Hook. Jab Cross, Roundhouse Kick et Inverted Double Kick n'y servent plus ;
 *   - Kick/ : Flying Bicycle Kick (Mixamo), back kick et push kick (mannequin Unreal) ;
 *   - repris d'autres dossiers (Mixamo) : Body Jab Cross et Cross Punch (Lotus/), Step Backward, Left Strafe
 *     et Flying Kick (Nova/).
 *
 * Même chaîne que Zumbi (build-zumbi.mjs) : FBX → Document (models/fbx.mjs), puis pipeline des persos riggés
 * (models/rigged.mjs), couleur en 1024². Reciblés :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : garde basse au repos, pas arrière et chassés (ceux de Nova).
 * Puis, sur le glb construit, comme le backfist de Jin-Soo (build-jinsoo.mjs) :
 *   - les six animations du mannequin Unreal (models/mannequin.mjs) : os renommés en Mixamo, cuites sur le
 *     mannequin (glb temporaire), puis transposées sur Ken (models/transfer.mjs) : crochet, coup de pied
 *     marteau, coup de pied arrière, pied poussé, blocage des deux bras (garde) et esquive en plongeon (dash) ;
 *   - la spéciale (concatClips, models/keyed.mjs) : appel du Flying Kick, deux cycles du coup de pied en vélo
 *     relevés de BICYCLE_LIFT, puis réception ;
 *   - le salut de l'ancien modèle (main au front, « Osu ») : entrée et victoire.
 * Les K.O., coups encaissés et la saisie sont communs à tous (build-knockouts.mjs, build-fight-anims.mjs).
 *
 * Usage : npm run build:ken (`node scripts/build-ken.mjs --trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { concatClips } from './models/keyed.mjs'
import { buildRigged } from './models/rigged.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { readAnimation, removeAnimations, transferClips } from './models/transfer.mjs'

const DIR = 'Ken_character'
const OUT = 'public/models/ken.glb'
const log = (...a) => console.log('[ken]', ...a)
const trace = process.argv.includes('--trace')
/** Relevé du pédalage de la spéciale (m). */
const BICYCLE_LIFT = 0.43

// ───────────── Textures de l'ancien modèle ─────────────
// Le FBX vient de l'ancien ken.glb du jeu (exporté en OBJ, puis riggé sur Mixamo) : mêmes sommets, mêmes UV.
// Ses textures sont donc celles de ce glb, gardé en Ken_character/ancien_ken.glb (avec son salut, plus bas).

const OLD = `${DIR}/ancien_ken.glb`
await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const old = await io.read(OLD)
const mat = old.getRoot().listMaterials()[0]
const image = (t) => {
  if (!t) throw new Error(`${OLD} : texture manquante`)
  return Buffer.from(t.getImage())
}
const textures = {
  color: image(mat.getBaseColorTexture()),
  normal: image(mat.getNormalTexture()),
  metalRough: image(mat.getMetallicRoughnessTexture()),
  mime: mat.getBaseColorTexture().getMimeType(),
}

// ───────────── FBX → Document ─────────────

const MODEL = `${DIR}/Ken_Fighting Idle.fbx`
const anim = (file) => `${DIR}/Animations/${file}.fbx`
const doc = await fbxDocument({
  model: MODEL,
  animations: [
    { file: MODEL, name: 'Fighting Idle' },
    { file: anim('Mma Kick'), name: 'Mma Kick' },
    { file: 'Kick/Flying Bicycle Kick.fbx', name: 'Flying Bicycle Kick' },
    { file: 'Nova/Animations/Flying Kick.fbx', name: 'Flying Kick' },
    { file: 'Lotus/animations/Body Jab Cross.fbx', name: 'Body Jab Cross' },
    { file: 'Lotus/animations/Cross Punch.fbx', name: 'Cross Punch' },
    { file: 'Nova/Animations/Step Backward.fbx', name: 'Step Backward' },
    { file: 'Nova/Animations/Left Strafe.fbx', name: 'Left Strafe' },
  ],
  textures,
  material: 'ken',
  log,
})

await buildRigged({
  name: 'ken',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête, cheveux et col. */
  headFrac: 0.8,
  /** Mains sous l'avant-bras ; bottes sous le haut des chaussures. */
  gloveBelow: 1.06,
  bootTop: 0.2,
  /** Les mains frôlent les cuisses : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  texSize: { color: 1024 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build ; `warp` place l'impact du poing) ──
    // Seiken : le jab au corps de « Body Jab Cross » (poing G au plus loin à 0,43 s), sans le direct qui suit
    { from: 'Body Jab Cross', as: 'kenJab', start: 0.12, end: 0.56, once: true, warp: [0.313, 0.4], trace },
    // Gyaku-zuki : « Cross Punch » (Lotus/, inutilisé par elle), poing D au plus loin à 1,13 s
    { from: 'Cross Punch', as: 'kenCross', start: 0.7, end: 1.6, once: true, warp: [0.433, 0.42], trace },
    // Ushiro-mawashi-geri : pied D tourné à hauteur de tête (1,62 m) vers 0,77 s, dos tourné puis retour en garde
    { from: 'Mma Kick', as: 'kenMma', start: 0.2, end: 1.5, once: true, inPlace: { from: 0.2, to: 1.5 }, trace },
    // Ichigeki (spéciale), en trois morceaux enchaînés plus bas : l'appel du Flying Kick (Nova/), deux tours du
    // pédalage en l'air (Flying Bicycle Kick, Kick/ : un tour = pied G devant à 0 s, pied D à 0,37 s), puis la
    // réception du Flying Kick
    { from: 'Flying Bicycle Kick', as: 'kenBicycle', start: 0, end: 0.67, once: true, inPlace: { from: 0, to: 0.67 }, trace },
    { from: 'Flying Kick', as: 'kenTakeoff', start: 0, end: 0.4, once: true, inPlace: { from: 0, to: 0.4 }, trace },
    { from: 'Flying Kick', as: 'kenLand', start: 0.55, end: 1.2, once: true, inPlace: { from: 0.55, to: 1.2 }, trace },
    // ── États ──
    { from: 'Fighting Idle', as: 'idle', start: 0, end: 3.3 },
    { from: 'Step Backward', as: 'back', start: 0, end: 0.8, once: true, inPlace: { from: 0, to: 0.8, linear: true } },
    { from: 'Left Strafe', as: 'left', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true } },
    { from: 'Left Strafe', as: 'right', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true }, mirror: true },
  ],
})

// ───────────── Animations du mannequin Unreal (models/mannequin.mjs) ─────────────

const out = await io.read(OUT)
await mannequinClips({
  target: out,
  name: 'ken',
  textures,
  log,
  animations: [
    ...['Block_-_both_arms_high', 'Dodge_-_duck_right', 'Punch_-_hook_right_2', 'Kick_-_axe_kick'].map((n) => ({ file: anim(n), name: n })),
    ...['Kick_-_back_kick', 'Kick_-_push_kick_right'].map((n) => ({ file: `Kick/${n}.fbx`, name: n })),
  ],
  bakeClip: [
    // Kagi-zuki : crochet du droit plongeant, poing au plus loin à 0,27 s ; la capture finit en fente basse, coupée
    // à 0,3 s puis ramenée en garde (enchaînement plus bas)
    { from: 'Punch_-_hook_right_2', as: 'kenHook', start: 0, end: 0.3, once: true, trace },
    // Kakato-otoshi : la jambe D monte à 1,9 m (1,73 s) puis tombe comme une hache, talon à 1,2 m vers 1,87 s
    { from: 'Kick_-_axe_kick', as: 'kenAxe', start: 1.1, end: 2.5, once: true, inPlace: { from: 1.1, to: 2.5 }, trace },
    // Ushiro-geri : il pivote, talon D vers l'adversaire à 1,4 m vers 0,87 s, puis retombe en garde
    { from: 'Kick_-_back_kick', as: 'kenBack', start: 0.3, end: 1.7, once: true, inPlace: { from: 0.3, to: 1.7 }, trace },
    // Mae-geri : genou D armé, pied poussé à hauteur du ventre (0,9 m) vers 0,93 s
    { from: 'Kick_-_push_kick_right', as: 'kenPush', start: 0.2, end: 1.6, once: true, inPlace: { from: 0.2, to: 1.6 }, trace },
    // Garde : avant-bras croisés devant le visage, tenus sur la dernière image
    { from: 'Block_-_both_arms_high', as: 'guard', start: 0.3, end: 0.85, once: true, trace },
    // Esquive : plongeon sur place (bassin de 0,97 à 0,77 m), puis relevé
    { from: 'Dodge_-_duck_right', as: 'dash', start: 0.35, end: 1.15, once: true, inPlace: { from: 0.35, to: 1.15 }, trace },
  ],
})

// ───────────── Salut de l'ancien modèle ─────────────
// Le salut (`human_000052` de New_Ken/, main au front) n'existe plus que cuit dans l'ancien ken.glb : même
// squelette de jeu, il est transposé tel quel.

{
  const s = transferClips(old, ['dance'], out, { label: 'ancien Ken' })
  log(`salut transposé : hanche ×${s.scale.toFixed(2)}`)
}
// Kagi-zuki : le crochet puis la garde au repos (fondu de 0,15 s)
concatClips(out, 'kenHook', [{ clip: 'kenHook' }, { clip: 'idle', start: 0, end: 0.35 }], log)
// Ichigeki : le pédalage garde le bassin à hauteur debout (0,97 m) ; il est relevé à celle du sommet de l'appel
// (1,40 m), pour rester en l'air. Impacts (CLIP_AT) : fin de l'appel, puis pied D, G, D du pédalage
const bicycle = readAnimation(out, 'kenBicycle').tracks.get('body.translation')
for (let i = 1; i < bicycle.length; i += 3) bicycle[i] += BICYCLE_LIFT
concatClips(out, 'kenSpecial', [{ clip: 'kenTakeoff' }, { clip: 'kenBicycle' }, { clip: 'kenBicycle' }, { clip: 'kenLand' }], log)
removeAnimations(out, ['kenBicycle', 'kenTakeoff', 'kenLand'])
await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
