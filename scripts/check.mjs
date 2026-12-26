/**
 * Lance un test de scripts/ (check-<nom>.ts) avec la résolution de modules de Vite.
 * Usage : npm run check:room | check:kits | check:motion | check:relais | check:cartes | check:quiz (`node scripts/check.mjs <nom>`)
 *
 * Le cache de Vite va dans un dossier temporaire, effacé à la sortie.
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'

const nom = process.argv[2]
if (!/^[a-z]+$/.test(nom ?? '') || !existsSync(`scripts/check-${nom}.ts`)) {
  console.error('Usage : node scripts/check.mjs room | kits | motion | relais | cartes | quiz')
  process.exit(1)
}

const cacheDir = mkdtempSync(path.join(tmpdir(), 'arcade-check-'))
process.on('exit', () => rmSync(cacheDir, { recursive: true, force: true }))

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', cacheDir })
try {
  await vite.ssrLoadModule(`/scripts/check-${nom}.ts`)
} finally {
  await vite.close()
}
