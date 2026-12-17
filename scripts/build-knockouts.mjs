/**
 * Partage les K.O. capturés de Lotus avec tous les modèles de boxeurs (public/models/*.glb).
 *
 * Les animations « Knocked Out », « Knocked Out (1) », « Standing Death Left 02 » et « Getting Up » ont été
 * téléchargées sur le rig Mixamo de Lotus et sont cuites dans lotus.glb (build-lotus.mjs) :
 *   koA, koB, koC : chutes K.O. (une tirée au hasard à chaque K.O.) ; fall : chute du balayage ;
 *   getUp : relevé (retour après un K.O. ou un balayage). Cf. `stateClip` dans BoxerModel.tsx.
 *
 * Tous les modèles ont le même squelette de jeu (16 os) : chaque image est transposée segment par segment sur
 * le perso (`transferClips`, models/transfer.mjs). Le glb est réécrit (compression meshopt), maillage intact ;
 * les animations du même nom sont remplacées.
 *
 * Usage : npm run build:knockouts (à relancer après chaque build de boxeur, ce que font les scripts npm) ;
 * un seul perso : node scripts/build-knockouts.mjs nova (les autres modèles ne sont pas réécrits)
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { createIO } from './models/common.mjs'
import { transferClips } from './models/transfer.mjs'

const SRC = 'public/models/lotus.glb'
const CLIPS = ['koA', 'koB', 'koC', 'fall', 'getUp']
const ALL = ['titan', 'nova', 'flash', 'kobra', 'ken', 'mantis', 'jinsoo', 'zumbi', 'pantin']
/** Persos à mettre à jour : ceux donnés en argument, tous par défaut. */
const ONLY = process.argv.slice(2)
const bad = ONLY.filter((w) => !ALL.includes(w))
if (bad.length) throw new Error(`perso inconnu : ${bad.join(', ')} (${ALL.join(', ')})`)
const TARGETS = ONLY.length ? ONLY : ALL
const log = (...a) => console.log('[knockouts]', ...a)

await MeshoptDecoder.ready
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const src = await io.read(SRC)

for (const who of TARGETS) {
  const file = `public/models/${who}.glb`
  if (!fs.existsSync(file)) {
    log(`${file} absent : ignoré`)
    continue
  }
  const doc = await io.read(file)
  let r
  try {
    r = transferClips(src, CLIPS, doc, { label: 'Lotus' })
  } catch (e) {
    throw new Error(`${file} : ${e.message} (lancer npm run build:lotus ?)`)
  }
  const before = fs.statSync(file).size
  await io.write(file, doc)
  log(`${who} : ${CLIPS.join(', ')} ; hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°, hanche ${r.hip.toFixed(0)}° ; ${(before / 1024).toFixed(0)} → ${(fs.statSync(file).size / 1024).toFixed(0)} Ko`)
}
