/**
 * Corrige les poids de la peau des boxeurs (cf. models/skin.mjs) et réécrit public/models/<perso>.glb. Formes,
 * textures et animations ne changent pas. À lancer avant clear-arms.mjs, qui lit le volume du tronc sur ces poids.
 *
 * Usage : node scripts/fix-skin.mjs pilot/titan [--out fichier.glb] ; avec --check, mesure seulement.
 */
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'
import { fixSkin, POSES, readSkin, stretch, writeSkin } from './models/skin.mjs'

/** Réglages par perso (cf. fixSkin). Peau nue ou tenue moulante : un dégradé plus long étire moins sur leurs vrais gestes. */
const SOFT = { flank: [-0.03, 0.07] }
const TUNE = { kobra: SOFT, lotus: SOFT, zumbi: SOFT }

const args = process.argv.slice(2)
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null
const check = args.includes('--check')
const whos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out')
if (!whos.length) throw new Error('perso manquant (ex. : node scripts/fix-skin.mjs titan)')

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const say = (skin) =>
  Object.entries(POSES).map(([n, p]) => ((r) => `${n} ${(100 * r.part).toFixed(2)} % ×${r.worst.toFixed(1)} (${r.where?.toArray().map((v) => v.toFixed(2)).join(' ')})`)(stretch(skin, p))).join(' | ')
for (const who of whos) {
  const file = who.endsWith('.glb') ? who : `public/models/${who}.glb`
  const doc = await io.read(file)
  const skin = readSkin(doc)
  console.log(`${who.padEnd(12)} avant ${say(skin)}`)
  if (check) continue
  const { changed, parts, pits } = fixSkin(skin, TUNE[who.split('/').pop().replace('.glb', '')])
  writeSkin(skin)
  await io.write(out ?? file, doc)
  console.log(`${' '.repeat(12)} après ${say(readSkin(doc))} | ${changed} sommets sur ${skin.pos.length}, ${parts} morceau(x), aisselles ${pits.map((p) => p.toArray().map((v) => v.toFixed(2)).join(' ')).join(' et ')}`)
}
