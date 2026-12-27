/**
 * Reprend dans la base le total des salles de l'ancien compteur (`DATA_DIR/salles.json`).
 * Lancer : npm run db:import. Peut être relancée : le total est remplacé, jamais ajouté. `salles.json` reste tel quel.
 */
import fs from 'node:fs'
import path from 'node:path'
import { Db, dataDir } from '../server/db.ts'

try {
  process.loadEnvFile()
} catch {
  // Pas de .env : les variables viennent de l'environnement
}

const file = path.join(dataDir(), 'salles.json')
try {
  const n = (JSON.parse(fs.readFileSync(file, 'utf8')) as { total?: unknown }).total
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) throw new Error('total absent ou faux')
  const db = new Db()
  db.importe(n)
  console.log(`${n} salles reprises de ${file}. Total dans la base : ${db.total()}.`)
  db.close()
} catch (e) {
  console.error(`Rien n'a été importé (${file}) : ${(e as Error).message}`)
  process.exit(1)
}
