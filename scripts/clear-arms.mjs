/**
 * Sort les bras du corps dans toutes les animations d'un modèle déjà construit (cf. models/clear.mjs), et réécrit
 * public/models/<perso>.glb. Rejouer la passe ne change presque plus rien.
 *
 * Usage : node scripts/clear-arms.mjs lotus [--out fichier.glb] [--only clip,clip] ; avec --check, mesure seulement
 * (tous les persos sans argument) : `npm run check:arms`.
 */
import fs from 'node:fs'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { createIO } from './models/common.mjs'
import { armGauge, clearClip, clipDepth } from './models/clear.mjs'
import { readAnimation } from './models/transfer.mjs'

/** Persos corrigés : le contrôle échoue s'ils dépassent LIMIT. Les autres sont seulement listés. */
const CLEARED = ['lotus']
const LIMIT = 0.015 // m
/** Clips joués en boucle : leur fin doit rejoindre leur début. */
const LOOPS = new Set(['idle', 'guard', 'walkFwd', 'back', 'left', 'right', 'dance'])

/** Réglages par animation (cf. clearClip) : bras au repos nettement décollés, pour qu'on les voie de loin. */
const TUNE = {
  titan: {
    // Boucles sur place
    walk: { loop: true },
    turnL: { loop: true },
    turnR: { loop: true },
  },
  flash: {
    // Boucles sur place
    walk: { loop: true },
    turnL: { loop: true },
    turnR: { loop: true },
  },
  lotus: {
    entrance: { margin: 0.026, from: 0.4 },
    // Garde : la main arrière tient au sternum ; même écart dans tous les clips qui en partent ou y reviennent
    idle: { margin: 0.02 },
    walkFwd: { margin: 0.02 },
    back: { margin: 0.02 },
    left: { margin: 0.02 },
    right: { margin: 0.02 },
    // Blocage joué une fois puis tenu : ce n'est pas une boucle
    guard: { loop: false },
  },
  kobra: {
    // Même écart dans tous les clips qui partent de la garde ou y reviennent
    idle: { margin: 0.02 },
    walk: { margin: 0.02, loop: true },
    back: { margin: 0.02 },
    left: { margin: 0.02 },
    right: { margin: 0.02 },
    // Blocage joué une fois puis tenu : ce n'est pas une boucle
    guard: { loop: false },
  },
}

/** `pilot/lotus` (modèle d'essai) suit les réglages et la limite de `lotus`. */
const base = (who) => who.split('/').pop()

const args = process.argv.slice(2)
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null)
const check = args.includes('--check')
const out = opt('--out')
const only = opt('--only')?.split(',')
let whos = args.filter((a, i) => !a.startsWith('--') && !['--out', '--only'].includes(args[i - 1]))
if (check && !whos.length) whos = fs.readdirSync('public/models').filter((f) => /^(titan|nova|flash|kobra|ken|mantis|lotus|jinsoo|zumbi)\.glb$/.test(f)).map((f) => f.slice(0, -4))
if (!whos.length) throw new Error('perso manquant (ex. : node scripts/clear-arms.mjs lotus)')

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const cm = (m) => (m * 100).toFixed(1).padStart(5)
let bad = 0
for (const who of whos) {
  const file = `public/models/${who}.glb`
  const doc = await io.read(file)
  const gauge = armGauge(doc)
  const names = doc.getRoot().listAnimations().map((a) => a.getName()).filter((n) => !only || only.includes(n))
  if (check) {
    const rows = names.map((n) => [n, clipDepth(gauge, readAnimation(doc, n), LIMIT)]).filter(([, r]) => r.worst > LIMIT).sort((a, b) => b[1].worst - a[1].worst)
    const strict = CLEARED.includes(base(who))
    if (strict) bad += rows.length
    console.log(`${rows.length ? (strict ? '✗' : '~') : '✓'} ${who} : ${rows.map(([n, r]) => `${n} ${cm(r.worst).trim()} cm (${Math.round(r.over * 100)} % du clip)`).join(', ') || 'bras hors du corps partout'}`)
    continue
  }
  for (const n of names) {
    const tune = { loop: LOOPS.has(n), ...TUNE[base(who)]?.[n] }
    const { before, after: first } = clearClip(doc, gauge, n, tune)
    // Le lissage peut laisser un reste sur un geste rapide : passes suivantes, tant qu'elles servent
    let after = first
    for (let i = 0; i < 4 && after.worst > LIMIT * 0.8; i++) after = clearClip(doc, gauge, n, tune).after
    if (before.worst > 0) console.log(`${n.padEnd(14)} ${cm(before.worst)} → ${cm(after.worst)} cm   ${Math.round(before.over * 100)} → ${Math.round(after.over * 100)} % du clip`)
  }
  await io.write(out ?? file, doc)
  console.log(`écrit ${out ?? file}, ${Math.round(fs.statSync(out ?? file).size / 1024)} Ko`)
}
if (bad) process.exitCode = 1
