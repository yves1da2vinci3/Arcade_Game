/**
 * Construit public/models/ken.glb à partir du rig Mixamo de Ken, nom complet Kai (dossier Ken_character/, hors dépôt).
 *
 * Sources :
 *   - Ken_character/Ken_Fighting Idle.fbx : le personnage riggé sur Mixamo (4 maillages, os `mixamorig*`) et sa
 *     garde basse, sans texture ;
 *   - Ken_character/ancien_ken.glb : l'ancien public/models/ken.glb (construit depuis New_Ken/). Le FBX en vient
 *     (exporté en OBJ, puis riggé sur Mixamo) : mêmes sommets, mêmes UV. On reprend ses trois textures PBR et
 *     son salut (`dance`) ;
 *   - Ken_character/Animations/*.fbx : coups capturés. Mixamo (même squelette) : Jab Cross, Mma Kick,
 *     Roundhouse Kick, Inverted Double Kick To Kip Up. Mannequin Unreal : Block, Dodge, Axe kick, Hook ;
 *   - repris d'autres dossiers (Mixamo) : Body Jab Cross (Lotus/), Step Backward et Left Strafe (Nova/).
 *
 * Même chaîne que Zumbi (build-zumbi.mjs) : FBX → Document (models/fbx.mjs), puis pipeline des persos riggés
 * (models/rigged.mjs), couleur en 1024². Reciblés :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : garde basse au repos, pas arrière et chassés (ceux de Nova).
 * Puis, sur le glb construit, comme le backfist de Jin-Soo (build-jinsoo.mjs) :
 *   - les quatre animations du mannequin Unreal : os renommés en Mixamo (models/unreal.mjs), cuites sur le
 *     mannequin (glb temporaire), puis transposées sur Ken (models/transfer.mjs) : crochet, coup de pied
 *     marteau, blocage des deux bras (garde) et esquive en plongeon (dash) ;
 *   - le salut de l'ancien modèle (main au front, « Osu ») : entrée et victoire.
 * Les K.O., coups encaissés et la saisie sont communs à tous (build-knockouts.mjs, build-fight-anims.mjs).
 *
 * Usage : npm run build:ken (`node scripts/build-ken.mjs --trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { concatClips } from './models/keyed.mjs'
import { buildRigged } from './models/rigged.mjs'
import { transferClips } from './models/transfer.mjs'
import { unrealToMixamo } from './models/unreal.mjs'

const DIR = 'Ken_character'
const OUT = 'public/models/ken.glb'
const log = (...a) => console.log('[ken]', ...a)
const trace = process.argv.includes('--trace')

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
    ...['Jab Cross', 'Mma Kick', 'Roundhouse Kick', 'Inverted Double Kick To Kip Up'].map((n) => ({ file: anim(n), name: n })),
    { file: 'Lotus/animations/Body Jab Cross.fbx', name: 'Body Jab Cross' },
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
    // Gyaku-zuki : le direct de « Jab Cross » (poing D au plus loin à 0,67 s), sans le jab qui précède
    { from: 'Jab Cross', as: 'kenCross', start: 0.48, end: 1.0, once: true, warp: [0.153, 0.42], trace },
    // Ushiro-mawashi-geri : pied D tourné à hauteur de tête (1,62 m) vers 0,77 s, dos tourné puis retour en garde
    { from: 'Mma Kick', as: 'kenMma', start: 0.2, end: 1.5, once: true, inPlace: { from: 0.2, to: 1.5 }, trace },
    // Chudan mawashi-geri : pied G circulaire à hauteur du ventre (1,3 m) vers 1,0 s
    { from: 'Roundhouse Kick', as: 'kenRound', start: 0.5, end: 1.75, once: true, inPlace: { from: 0.5, to: 1.75 }, trace },
    // Ichigeki (spéciale) : élan, appui renversé, les deux pieds partent devant vers 1,0 s, chute sur le dos,
    // kip-up et retour en garde. Tout le déplacement retiré (4,4 m) : l'élan vient de la simulation
    { from: 'Inverted Double Kick To Kip Up', as: 'kenSpecial', start: 0.3, end: 3.2, once: true, inPlace: { from: 0.3, to: 3.2 }, trace },
    // ── États ──
    { from: 'Fighting Idle', as: 'idle', start: 0, end: 3.3 },
    { from: 'Step Backward', as: 'back', start: 0, end: 0.8, once: true, inPlace: { from: 0, to: 0.8, linear: true } },
    { from: 'Left Strafe', as: 'left', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true } },
    { from: 'Left Strafe', as: 'right', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true }, mirror: true },
  ],
})

// ───────────── Animations du mannequin Unreal ─────────────

const UNREAL = { 'Punch_-_hook_right_2': 'kenHook', 'Kick_-_axe_kick': 'kenAxe', 'Block_-_both_arms_high': 'guard', 'Dodge_-_duck_right': 'dash' }
const TMP = `${os.tmpdir()}/ken-mannequin.glb`
const small = { color: 64, normal: 64, metalRough: 64 }
const mannequin = await fbxDocument({
  model: anim('Block_-_both_arms_high'),
  animations: Object.keys(UNREAL).map((n) => ({ file: anim(n), name: n })),
  textures,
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
  texSize: small,
  bakeClip: [
    // Kagi-zuki : crochet du droit plongeant, poing au plus loin à 0,27 s ; la capture finit en fente basse, coupée
    // à 0,3 s puis ramenée en garde (enchaînement plus bas)
    { from: 'Punch_-_hook_right_2', as: 'kenHook', start: 0, end: 0.3, once: true, trace },
    // Kakato-otoshi : la jambe D monte à 1,9 m (1,73 s) puis tombe comme une hache, talon à 1,2 m vers 1,87 s
    { from: 'Kick_-_axe_kick', as: 'kenAxe', start: 1.1, end: 2.5, once: true, inPlace: { from: 1.1, to: 2.5 }, trace },
    // Garde : avant-bras croisés devant le visage, tenus sur la dernière image
    { from: 'Block_-_both_arms_high', as: 'guard', start: 0.3, end: 0.85, once: true, trace },
    // Esquive : plongeon sur place (bassin de 0,97 à 0,77 m), puis relevé
    { from: 'Dodge_-_duck_right', as: 'dash', start: 0.35, end: 1.15, once: true, inPlace: { from: 0.35, to: 1.15 }, trace },
  ],
})

// ───────────── Salut de l'ancien modèle ─────────────
// Le salut (`human_000052` de New_Ken/, main au front) n'existe plus que cuit dans l'ancien ken.glb : même
// squelette de jeu, il est transposé tel quel.

const out = await io.read(OUT)
{
  // Repos du mannequin = sa garde de profil (bindFromRest) : tronc aligné aussi (trunk)
  const r = transferClips(await io.read(TMP), Object.values(UNREAL), out, { label: 'mannequin', trunk: true })
  log(`mannequin transposé : hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°, hanche ${r.hip.toFixed(0)}°, buste ${r.chest.toFixed(0)}°`)
  const s = transferClips(old, ['dance'], out, { label: 'ancien Ken' })
  log(`salut transposé : hanche ×${s.scale.toFixed(2)}`)
  fs.rmSync(TMP)
}
// Kagi-zuki : le crochet puis la garde au repos (fondu de 0,15 s)
concatClips(out, 'kenHook', [{ clip: 'kenHook' }, { clip: 'idle', start: 0, end: 0.35 }], log)
await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
