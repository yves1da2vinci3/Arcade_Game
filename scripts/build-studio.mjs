/**
 * Construit le modèle d'un perso livré par le Studio 3D (the-game/studio3d) : rig fait dans Blender, clips déjà
 * reciblés, fenêtrés, recalés et corrigés là-bas.
 *
 * Entrées (écrites par l'opération `deliver` du studio) :
 *   - <dir>/studio/<perso>.glb  : maillage texturé, squelette Mixamo (25 os, plus doigts et pouces), une animation par action ;
 *   - <dir>/studio/<perso>.json : liste des actions ({ as, loop }) et réglages de découpe du modèle
 *     (headFrac, gloveBelow, bootTop, cutBelow, comme dans les autres build-<perso>.mjs).
 *
 * Même chaîne que les persos riggés (models/rigged.mjs) ; chaque action est reprise telle quelle (`bakeClip`
 * sans fenêtre ni recalage : le studio les a déjà faits), jouée une fois sauf si `loop`.
 *
 * Usage : node scripts/build-studio.mjs <perso> [--dir Dossier] [--pilot]
 *   --pilot : écrit public/models/pilot/<perso>.glb (à comparer dans /dev/model?c=<perso>&model=/models/pilot/<perso>.glb&compare=1)
 *   sans --pilot : remplace public/models/<perso>.glb puis reconstruit les K.O. communs (npm run build:knockouts).
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { joinPrimitives } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'
import { buildRigged } from './models/rigged.mjs'

const args = process.argv.slice(2)
const perso = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--dir')
if (!perso || !/^[\w-]+$/.test(perso)) {
  console.error('usage : node scripts/build-studio.mjs <perso> [--dir Dossier] [--pilot]')
  process.exit(1)
}
const dir = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : perso.charAt(0).toUpperCase() + perso.slice(1)
const pilot = args.includes('--pilot')
const SRC = path.join(dir, 'studio', `${perso}.glb`)
const META = path.join(dir, 'studio', `${perso}.json`)
for (const f of [SRC, META]) if (!fs.existsSync(f)) throw new Error(`${f} absent : livrer d'abord depuis le Studio 3D`)
const meta = JSON.parse(fs.readFileSync(META, 'utf8'))
const OUT = pilot ? `public/models/pilot/${perso}.glb` : `public/models/${perso}.glb`
fs.mkdirSync(path.dirname(OUT), { recursive: true })

console.log(`[${perso}] ${SRC} → ${OUT} : ${meta.clips.map((c) => c.as + (c.loop ? ' (boucle)' : '')).join(', ')}`)

// Os nommés « mixamorig:Spine » par Blender ; la chaîne des persos riggés les attend sans préfixe
const doc = await (await createIO()).read(SRC)
for (const n of doc.getRoot().listNodes()) n.setName(n.getName().replace(/^mixamorig:/, ''))

// buildRigged ne lit qu'une primitive. Un modèle qui en a plusieurs (déjà passé par le jeu : corps, gants, bottes)
// perdrait mains et pieds : elles sont réunies, à condition de partager les mêmes textures.
const mesh = doc.getRoot().listMeshes()[0]
const prims = mesh.listPrimitives()
if (prims.length > 1) {
  const mat = prims[0].getMaterial()
  const maps = (m) => [m?.getBaseColorTexture(), m?.getNormalTexture(), m?.getMetallicRoughnessTexture()]
  for (const p of prims) {
    if (maps(p.getMaterial()).some((t, i) => t !== maps(mat)[i])) throw new Error(`${SRC} : les matériaux ${mat?.getName()} et ${p.getMaterial()?.getName()} n'ont pas les mêmes textures, à réunir dans le studio`)
    p.setMaterial(mat)
  }
  const joined = joinPrimitives(prims)
  for (const p of prims) mesh.removePrimitive(p)
  mesh.addPrimitive(joined)
  console.log(`[${perso}] ${prims.length} primitives réunies`)
}
const srcTris = mesh.listPrimitives()[0].getIndices().getCount() / 3
const totalTris = meta.totalTris ?? 76000 // un peu plus que les autres persos : les doigts bougent

await buildRigged({
  name: perso,
  src: doc,
  out: OUT,
  // Valeurs de Zumbi par défaut (build-zumbi.mjs) ; à régler par perso dans la livraison du studio
  headFrac: meta.headFrac ?? 0.77,
  gloveBelow: meta.gloveBelow ?? 1.02,
  bootTop: meta.bootTop ?? 0.14,
  cutBelow: meta.cutBelow ?? 1.06,
  texSize: { color: 1024 },
  keepSeams: true, // pas de tache sombre au bord des îlots de texture
  digits: true, // mains et orteils posés par le studio
  totalTris,
  bakeClip: meta.clips.map((c) => ({ from: c.as, as: c.as, once: !c.loop })),
})

// Garde-fou : aucun morceau du perso perdu en route
await MeshoptDecoder.ready
const built = await (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(OUT)
const tris = Object.fromEntries(built.getRoot().listMeshes()[0].listPrimitives().map((p) => [p.getMaterial().getName(), p.getIndices().getCount() / 3]))
const kept = Object.values(tris).reduce((a, b) => a + b, 0)
const missing = ['body', 'gloveL', 'gloveR', 'boots'].filter((g) => !tris[g])
if (missing.length) throw new Error(`${OUT} : morceaux absents : ${missing.join(', ')}`)
if (kept < 0.95 * Math.min(srcTris, totalTris)) throw new Error(`${OUT} : ${kept} triangles gardés sur ${srcTris}, des morceaux ont disparu (cutBelow ?)`)

if (!pilot) execFileSync('npm', ['run', 'build:knockouts'], { stdio: 'inherit' })
