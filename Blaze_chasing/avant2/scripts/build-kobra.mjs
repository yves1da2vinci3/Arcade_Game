/**
 * Construit public/models/kobra.glb à partir du rig Mixamo de Kobra (dossier Kobra/, hors dépôt).
 *
 * Sources :
 *   - Kobra/Kobra_fiighnting_idle.fbx : la personnage riggée sur Mixamo (4 maillages, os `mixamorig*`) et sa garde
 *     au repos, sans texture ;
 *   - Kobra/ancien_kobra.glb : l'ancien public/models/kobra.glb (construit depuis Kobra_new/, design de Chloé). Le
 *     FBX en vient (exporté en OBJ, puis riggé sur Mixamo) : mêmes triangles, mêmes UV. On reprend ses trois
 *     textures PBR et sa danse de victoire (`dance`) ;
 *   - Kobra/Animations/ : genoux capturés sur Mixamo (Knee Jab, Knee Jabs To Uppercut ; Illegal Knee et Knee Kick
 *     Lead ne servent pas) et captures MotionSmith sur le squelette UE5 « Manny », sans maillage (coude, haymaker,
 *     coup de pied, esquive en pas de côté ; knee strike ne sert pas : il avance de près d'un mètre) ;
 *   - repris d'autres dossiers : Lead Jab et Jab Cross (Ken_character/, Mixamo), Illegal Elbow Punch (Lotus/),
 *     Step Backward et Left Strafe (Nova/), et sur le mannequin Unreal : push kick (Kick/) et blocage des deux bras
 *     (Ken_character/).
 *
 * Même chaîne que Ken (build-ken.mjs) : FBX → Document (models/fbx.mjs), pipeline des persos riggés
 * (models/rigged.mjs), puis les animations du mannequin Unreal (models/mannequin.mjs). Les captures MotionSmith y
 * passent aussi, avec un maillage de substitution (`proxyMesh`) puisque leurs FBX n'ont que le squelette.
 * Reciblés :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *     le low kick reste animé à la main (clip `lowKick`) : aucune capture ne frappe aussi bas ;
 *   - états (`look.mocap`, BoxerModel.tsx) : garde, recul et pas chassés, blocage, esquive.
 * Les K.O., coups encaissés et la saisie sont communs à tous (build-knockouts.mjs, build-fight-anims.mjs).
 *
 * Usage : node scripts/build-kobra.mjs --ancien (`--trace` : course des chevilles et poignets)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'
import { mannequinClips } from './models/mannequin.mjs'
import { transferClips } from './models/transfer.mjs'

// Remplacé le 24 décembre 2026 par build-kobra-cascadeur.mjs : relancer ce script remettrait une ancienne Kobra.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-kobra-cascadeur.mjs (npm run build:kobra). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

const DIR = 'Kobra'
const OUT = 'public/models/kobra.glb'
const log = (...a) => console.log('[kobra]', ...a)
const trace = process.argv.includes('--trace')

// ───────────── Textures et danse de l'ancien modèle ─────────────

const OLD = `${DIR}/ancien_kobra.glb`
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

const MODEL = `${DIR}/Kobra_fiighnting_idle.fbx`
const anim = (file) => `${DIR}/Animations/${file}.fbx`
const doc = await fbxDocument({
  model: MODEL,
  animations: [
    { file: MODEL, name: 'Fighting Idle' },
    { file: anim('Knee Jab'), name: 'Knee Jab' },
    { file: anim('Knee Jabs To Uppercut'), name: 'Knee Jabs To Uppercut' },
    { file: 'Ken_character/Animations/Lead Jab.fbx', name: 'Lead Jab' },
    { file: 'Ken_character/Animations/Jab Cross.fbx', name: 'Jab Cross' },
    { file: 'Lotus/animations/Illegal Elbow Punch.fbx', name: 'Illegal Elbow Punch' },
    { file: 'Nova/Animations/Step Backward.fbx', name: 'Step Backward' },
    { file: 'Nova/Animations/Left Strafe.fbx', name: 'Left Strafe' },
  ],
  textures,
  material: 'kobra',
  log,
})

await buildRigged({
  name: 'kobra',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête, tresse et cou. */
  headFrac: 0.79,
  /** Gant sous l'avant-bras ; bottes sous le haut des chevilles. */
  gloveBelow: 1.1,
  bootTop: 0.2,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  texSize: { color: 2048, normal: 1024, metalRough: 512 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build ; `warp` place l'impact du poing) ──
    // Jab : poing G au plus loin à 0,5 s, petit pas avant
    { from: 'Lead Jab', as: 'kobraJab', start: 0.25, end: 0.85, once: true, inPlace: { from: 0.25, to: 0.85 }, trace },
    // Direct : le direct de « Jab Cross » (poing D au plus loin à 0,63 s), sans le jab qui précède
    { from: 'Jab Cross', as: 'kobraCross', start: 0.45, end: 1.1, once: true, inPlace: { from: 0.45, to: 1.1 }, warp: [0.183, 0.4], trace },
    // Coude horizontal : coude D qui balaie à hauteur de tête vers 0,7 s
    { from: 'Illegal Elbow Punch', as: 'kobraElbow', start: 0.45, end: 1.15, once: true, trace },
    // Clinch du Cobra : mains derrière la nuque, deux genoux D (2,55 s et 3,4 s)
    { from: 'Knee Jab', as: 'kobraClinch', start: 2.15, end: 3.75, once: true, inPlace: { from: 2.15, to: 3.75 }, trace },
    // Fureur du Cobra : saisie, trois genoux D (1,6 s, 2,2 s, 2,7 s) puis uppercut du droit (3,6 s)
    { from: 'Knee Jabs To Uppercut', as: 'kobraSpecial', start: 1.0, end: 4.5, once: true, inPlace: { from: 1.0, to: 4.5 }, trace },
    // ── États ──
    { from: 'Fighting Idle', as: 'idle', start: 0, end: 5 },
    { from: 'Step Backward', as: 'back', start: 0, end: 0.8, once: true, inPlace: { from: 0, to: 0.8, linear: true } },
    { from: 'Left Strafe', as: 'left', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true } },
    { from: 'Left Strafe', as: 'right', start: 0, end: 0.667, once: true, inPlace: { from: 0, to: 0.667, linear: true }, mirror: true },
  ],
})

// ───────────── Animations du mannequin Unreal (models/mannequin.mjs) ─────────────

const out = await io.read(OUT)
await mannequinClips({
  target: out,
  name: 'kobra',
  textures,
  log,
  animations: [
    { file: 'Ken_character/Animations/Block_-_both_arms_high.fbx', name: 'Block_-_both_arms_high' },
    { file: 'Kick/Kick_-_push_kick_right.fbx', name: 'Kick_-_push_kick_right' },
  ],
  bakeClip: [
    // Teep : pied poussé de la jambe avant (la capture pousse du pied D : rejouée en miroir), au plus loin vers 0,9 s
    { from: 'Kick_-_push_kick_right', as: 'kobraTeep', start: 0.25, end: 1.25, once: true, inPlace: { from: 0.25, to: 1.25 }, mirror: true, trace },
    // Garde : avant-bras croisés devant le visage, tenus sur la dernière image
    { from: 'Block_-_both_arms_high', as: 'guard', start: 0.3, end: 0.85, once: true, trace },
  ],
})

// Captures MotionSmith : squelette UE5 seul, maillage de substitution
const ms = (take) => ({ file: anim(`MotionSmith_${take}`), name: take })
await mannequinClips({
  target: out,
  name: 'kobra-motionsmith',
  textures,
  log,
  proxyMesh: true,
  animations: [ms('elbow_strike_take9'), ms('haymaker_take11'), ms('kick_take1'), ms('sidestep_dodge_left_take3')],
  bakeClip: [
    // Coude descendant : le coude D monte au-dessus de la tête (0,6 s) puis tombe en avant (0,75 s)
    { from: 'elbow_strike_take9', as: 'kobraElbowDown', start: 0.35, end: 1.15, once: true, inPlace: { from: 0.35, to: 1.15 }, trace },
    // Coude retourné : gros swing du droit, poing au plus loin à 0,8 s
    { from: 'haymaker_take11', as: 'kobraSpin', start: 0.5, end: 1.3, once: true, inPlace: { from: 0.5, to: 1.3 }, trace },
    // Middle kick : jambe arrière (la capture frappe du pied G : rejouée en miroir), cheville au plus haut vers 1,1 s
    { from: 'kick_take1', as: 'kobraMiddle', start: 0.7, end: 1.7, once: true, inPlace: { from: 0.7, to: 1.7 }, mirror: true, trace },
    // Esquive : pas de côté, buste qui s'efface, joué sur place (la simulation déplace la boxeuse)
    { from: 'sidestep_dodge_left_take3', as: 'dash', start: 0.4, end: 1.5, once: true, inPlace: { from: 0.4, to: 1.5 } },
  ],
})

// ───────────── Danse de l'ancien modèle ─────────────
{
  const s = transferClips(old, ['dance'], out, { label: 'ancienne Kobra' })
  log(`danse transposée : hanche ×${s.scale.toFixed(2)}`)
}
await io.write(OUT, out)
log(`écrit ${OUT} : ${out.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
