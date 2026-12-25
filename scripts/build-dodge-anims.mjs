/**
 * Animations capturées de Dodgeball Royale : public/models/dodge/anims/{blaze,spark,vortex,tank}.glb.
 *
 * La course vient de Chat & Souris (à construire avant : npm run build:chase), les célébrations de Zumbi, Mantis, Jin-Soo
 * et Lotus. Les chocs, chutes, relevés, esquives, le ramassage, le fauchage et la lutte sont montés sur la bibliothèque de
 * captures (scripts/dodge/gestes.mjs). S'y ajoutent les
 * trois animations d'abri de Mixamo, à la racine du projet (hors dépôt) : Cover Idle, Cover To Stand, Crouch Cover Turn,
 * l'attrape de gardien (Goalkeeper Catch, même endroit) et les lancers et tirs au pied du dossier Throw_animation/
 * (hors dépôt). Tous sont cuits sur Blaze
 * (Blaze_chasing/Blaze_Idle.fbx) comme dans build-chase.mjs.
 *
 * Lancers : un style par lanceur (`throw_blaze`, `throw_vortex`, `throw_spark`, `throw_tank`), le Super-Tir (`super`),
 * la frappe du pied en course (`kick`) et le retourné acrobatique (`scissor`). Chaque extrait est découpé autour du
 * départ de la balle ; les instants clés (élan armé, départ, fin) sont dans `THROW_CLIPS` (launcherClips.ts).
 *
 * Chaque clip est transposé sur le squelette du lanceur (`transferClips`). Les fichiers de sortie ne gardent que les os
 * et les animations ; le jeu les joue sous la pose codée du lanceur (src/three/dodge/launcherClips.ts).
 *
 * Usage : npm run build:dodge-anims
 */
import { MeshoptDecoder } from 'meshoptimizer'
import { prune } from '@gltf-transform/functions'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './models/common.mjs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'
import { removeAnimations, transferClips } from './models/transfer.mjs'
import { Banc, ecrire } from './chase/montage.mjs'
import { gestes, selection } from './dodge/gestes.mjs'

const OUT_DIR = process.env.DODGE_OUT ?? 'public/models/dodge/anims'
const LIB = 'Blaze_chasing/cascadeur/bibliotheque.glb'
const TMP = `${os.tmpdir()}/dodge-cover.glb`
const MODEL = 'Blaze_chasing/Blaze_Idle.fbx'
const LAUNCHERS = ['blaze', 'spark', 'vortex', 'tank']
const log = (...a) => console.log('[dodge-anims]', ...a)

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

// ───────────── Abri : cuisson des FBX sur Blaze (maillage temporaire, jeté) ─────────────
const textures = {}
for (const t of (await io.read('public/models/dodge/blaze.glb')).getRoot().listTextures()) textures[t.getName().replace(/^blaze_/, '')] = Buffer.from(t.getImage())
const COVER = ['Cover Idle', 'Cover To Stand', 'Crouch Cover Turn']
/** Attrape et interception : mains prêtes devant la poitrine, balle captée en hauteur, ramenée contre la poitrine. */
const CATCH = 'Goalkeeper Catch'
/**
 * Lancers (Throw_animation/) : extrait [start, end] de la source (s) et déplacement retiré (le joueur avance par la
 * simulation). Le départ de la balle tombe à `start` + l'instant donné par THROW_CLIPS.release.
 */
const THROWS = {
  throw_blaze: { file: 'Baseball Pitching', start: 0.6, end: 3.2 },
  throw_vortex: { file: 'Frisbee Throw', start: 0, end: 2.5 },
  throw_spark: { file: 'Quarterback Pass', start: 4.3, end: 6.6, move: true },
  throw_tank: { file: 'Goalie Throw', start: 0.3, end: 2.7, move: true },
  super: { file: 'Goalkeeper Overhand Throw', start: 0.8, end: 2.4, move: true, linear: true },
  kick: { file: 'Strike Foward Jog', start: 0, end: 1.29, move: true, linear: true },
  scissor: { file: 'Scissor Kick', start: 0, end: 2.75, move: true },
}
/** Les mêmes captures entières, préparation comprise : matière des boucles de l'écran de sélection (`sel`). */
const ENTIERES = ['Baseball Pitching', 'Frisbee Throw', 'Quarterback Pass', 'Goalie Throw']
const SOURCES = [...[...COVER, CATCH].map((name) => ({ file: `${name}.fbx`, name })), ...[...new Set(Object.values(THROWS).map((t) => t.file))].map((name) => ({ file: `Throw_animation/${name}.fbx`, name }))]
const doc = await fbxDocument({ model: MODEL, animations: SOURCES, textures, material: 'blaze', log })
const lengths = Object.fromEntries(doc.getRoot().listAnimations().map((a) => [a.getName(), Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0]))]))
log('durées sources', lengths)
const once = (from, as) => ({ from, as, start: 0, end: lengths[from], once: true, inPlace: { from: 0, to: lengths[from] } })
await buildRigged({
  name: 'blaze',
  src: doc,
  out: TMP,
  headFrac: 0.8,
  gloveBelow: 1.05,
  bootTop: 0.15,
  cutBelow: 1.1,
  texSize: { color: 64, normal: 64, metalRough: 64 },
  bakeClip: [
    { from: 'Cover Idle', as: 'coverIdle' },
    once('Cover To Stand', 'coverUp'),
    once('Crouch Cover Turn', 'coverTurn'),
    // Le gardien fait un pas en biais (0,75 m) : retiré, la simulation place le joueur
    once(CATCH, 'catch'),
    ...Object.entries(THROWS).map(([as, t]) => ({ from: t.file, as, start: t.start, end: t.end, once: true, ...(t.move && { inPlace: { from: t.start, to: t.end, linear: !!t.linear } }) })),
    ...ENTIERES.map((f) => ({ from: f, as: `entier ${f}`, start: 0, end: lengths[f], once: true })),
  ],
})

// ───────────── Clips repris : fichier → { nom d'origine : nom dans le dodgeball } ─────────────
const SHARED = {
  'public/models/chase/blaze.glb': { idle: 'idle', jog: 'jog', run: 'run', sprint: 'sprint' },
  [TMP]: { coverIdle: 'coverIdle', coverUp: 'coverUp', coverTurn: 'coverTurn', catch: 'catch', ...Object.fromEntries(Object.keys(THROWS).map((k) => [k, k])) },
}
/** Célébration propre à chaque lanceur (celle de Vortex vient de l'ancien Mantis, gardée à part). */
const DANCE = { blaze: 'public/models/zumbi.glb', vortex: 'Blaze_chasing/cascadeur/vortex_victoire.glb', spark: 'public/models/jinsoo.glb', tank: 'public/models/lotus.glb' }

async function source(file, map) {
  const src = await io.read(file)
  const anims = src.getRoot().listAnimations()
  removeAnimations(src, anims.map((a) => a.getName()).filter((n) => !map[n]))
  for (const a of src.getRoot().listAnimations()) a.setName(map[a.getName()])
  // Doigts et orteils des persos du Studio 3D : les lanceurs n'en ont pas
  const enTrop = src.getRoot().listNodes().filter((n) => /^(dig|toe)/.test(n.getName()))
  for (const a of src.getRoot().listAnimations()) for (const c of a.listChannels()) if (enTrop.includes(c.getTargetNode())) c.dispose()
  for (const n of enTrop) n.dispose()
  return { src, names: Object.values(map), label: file.replace(/.*\//, '') }
}

const shared = []
for (const [file, map] of Object.entries(SHARED)) shared.push(await source(file, map))

// ───────────── Gestes montés sur les captures ─────────────
{
  if (!fs.existsSync(LIB)) await import('./chase/bibliotheque.mjs')
  const lib = await io.read(LIB)
  const banc = new Banc(lib)
  const montes = gestes(banc)
  for (const [nom, piste] of Object.entries(montes)) ecrire(banc, lib, nom, piste)
  // Boucle de l'écran de sélection : chaque lanceur ne reçoit que la sienne, avec ses vrais pas
  for (const [who, piste] of Object.entries(selection(banc, new Banc(await io.read(TMP))))) {
    ecrire(banc, lib, `sel_${who}`, piste, { surPlace: false })
    log(`sel ${who} : ${piste.dur.toFixed(2)} s`)
  }
  shared.push({ src: lib, names: Object.keys(montes), label: 'captures', sel: true })
}
fs.mkdirSync(OUT_DIR, { recursive: true })
for (const who of LAUNCHERS) {
  const out = await io.read(`public/models/dodge/${who}.glb`)
  const root = out.getRoot()
  removeAnimations(out, root.listAnimations().map((a) => a.getName()))
  for (const s of [...shared, await source(DANCE[who], { dance: 'dance' })]) {
    const names = s.sel ? [...s.names, `sel_${who}`] : s.names
    const r = transferClips(s.src, names, out, { label: s.label })
    if (s.sel) root.listAnimations().find((a) => a.getName() === `sel_${who}`).setName('sel')
    log(`${who} ← ${s.label} : ${s.names.join(', ')} (hanche ×${r.scale.toFixed(2)}, épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°)`)
  }
  for (const n of root.listNodes()) n.setMesh(null)
  for (const m of root.listMeshes()) m.dispose()
  for (const m of root.listMaterials()) m.dispose()
  for (const t of root.listTextures()) t.dispose()
  await out.transform(prune({ keepLeaves: true }))
  const path = `${OUT_DIR}/${who}.glb`
  await io.write(path, out)
  log(`${path} : ${root.listAnimations().length} clips ; ${(fs.statSync(path).size / 1024).toFixed(0)} Ko`)
}
fs.rmSync(TMP)
