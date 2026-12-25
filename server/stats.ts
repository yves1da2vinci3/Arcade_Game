/**
 * Total des salles créées depuis le début, gardé dans `salles.json` (dossier `DATA_DIR`, `data/` par défaut).
 * En ligne, ce dossier doit être un stockage permanent, sinon le total repart à zéro à chaque mise à jour (README).
 */
import fs from 'node:fs'
import path from 'node:path'

export class RoomCount {
  total = 0
  private file: string

  constructor(dir = process.env.DATA_DIR?.trim() || 'data') {
    this.file = path.resolve(dir, 'salles.json')
    let raw: string
    try {
      raw = fs.readFileSync(this.file, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`  Total des salles illisible : ${(e as Error).message}`)
      return
    }
    try {
      const n = (JSON.parse(raw) as { total?: unknown }).total
      if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) throw new Error('total absent ou faux')
      this.total = n
    } catch (e) {
      // Fichier abîmé : mis de côté, jamais écrasé
      const aside = `${this.file}.abime-${Date.now()}`
      console.warn(`  Total des salles illisible (${(e as Error).message}), gardé dans ${aside}`)
      try {
        fs.renameSync(this.file, aside)
      } catch {
        // Le serveur démarre quand même
      }
    }
  }

  /** Une salle de plus. Un disque plein ou protégé n'empêche jamais de jouer. */
  add() {
    this.total += 1
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify({ total: this.total }))
      fs.renameSync(`${this.file}.tmp`, this.file)
    } catch (e) {
      console.warn(`  Total des salles non enregistré : ${(e as Error).message}`)
    }
  }
}
