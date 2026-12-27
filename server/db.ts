/**
 * Historique des salles et des parties, gardé dans `arcade.db` (SQLite, dossier `DATA_DIR`, `data/` par défaut).
 * En ligne, ce dossier doit être un stockage permanent, sinon l'historique repart à zéro à chaque mise à jour (README).
 * Aucun pseudo, code de salle ni thème libre n'est enregistré. Les dates sont en secondes depuis 1970.
 */
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface Partie {
  jeu: string
  entrainement: boolean
  joueurs: number
  bots: number
}
export type Gagnant = 'joueur' | 'bot' | null

export const dataDir = () => path.resolve(process.env.DATA_DIR?.trim() || 'data')

const SCHEMA = `
  PRAGMA busy_timeout = 3000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS salles (
    id INTEGER PRIMARY KEY,
    creee INTEGER NOT NULL,
    fin INTEGER,
    activite INTEGER NOT NULL,
    telephones_max INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS parties (
    id INTEGER PRIMARY KEY,
    salle_id INTEGER NOT NULL REFERENCES salles(id),
    jeu TEXT NOT NULL,
    entrainement INTEGER NOT NULL DEFAULT 0,
    debut INTEGER NOT NULL,
    fin INTEGER,
    joueurs INTEGER NOT NULL,
    bots INTEGER NOT NULL,
    gagnant TEXT,
    issue TEXT
  );
  CREATE INDEX IF NOT EXISTS parties_salle ON parties(salle_id);
  CREATE TABLE IF NOT EXISTS meta (cle TEXT PRIMARY KEY, valeur INTEGER NOT NULL);
`

export class Db {
  private db: DatabaseSync | null = null

  constructor(dir = dataDir()) {
    try {
      fs.mkdirSync(dir, { recursive: true })
      const db = new DatabaseSync(path.join(dir, 'arcade.db'))
      db.exec(SCHEMA)
      this.db = db
    } catch (e) {
      console.warn(`  Historique des salles indisponible : ${(e as Error).message}`)
    }
  }

  /** Un disque plein, protégé ou une base abîmée n'empêche jamais de jouer. */
  private safe<T>(fallback: T, f: (db: DatabaseSync) => T): T {
    if (!this.db) return fallback
    try {
      return f(this.db)
    } catch (e) {
      console.warn(`  Historique non enregistré : ${(e as Error).message}`)
      return fallback
    }
  }

  private run(sql: string, ...args: (string | number | null)[]) {
    return this.safe(0, (db) => Number(db.prepare(sql).run(...args).lastInsertRowid))
  }

  private all<T>(sql: string, ...args: (string | number | null)[]): T[] {
    return this.safe<T[]>([], (db) => db.prepare(sql).all(...args) as T[])
  }

  // ───────────────────────── Écriture ─────────────────────────

  /** Au démarrage du serveur seulement : ce qu'un redémarrage a laissé ouvert se termine au dernier signe de vie. */
  reprise() {
    this.run(`UPDATE parties SET fin = (SELECT activite FROM salles WHERE salles.id = salle_id), issue = 'abandonnee' WHERE fin IS NULL`)
    this.run('UPDATE salles SET fin = activite WHERE fin IS NULL')
  }

  /** Nouvelle salle. 0 : pas enregistrée. */
  salle(at: number) {
    return this.run('INSERT INTO salles (creee, activite) VALUES (?, ?)', Math.round(at), Math.round(at))
  }

  telephones(salle: number, n: number) {
    this.run('UPDATE salles SET telephones_max = max(telephones_max, ?) WHERE id = ?', n, salle)
  }

  vue(salle: number, at: number) {
    this.run('UPDATE salles SET activite = max(activite, ?) WHERE id = ?', Math.round(at), salle)
  }

  debut(salle: number, p: Partie, at: number) {
    if (!salle) return 0
    this.vue(salle, at)
    return this.run(
      'INSERT INTO parties (salle_id, jeu, entrainement, debut, joueurs, bots) VALUES (?, ?, ?, ?, ?, ?)',
      salle, p.jeu, p.entrainement ? 1 : 0, Math.round(at), p.joueurs, p.bots,
    )
  }

  /** Une partie déjà terminée n'est plus touchée : un résultat reçu deux fois compte une fois. */
  fin(partie: number, gagnant: Gagnant, at: number) {
    this.run(`UPDATE parties SET fin = ?, gagnant = ?, issue = 'finie' WHERE id = ? AND fin IS NULL`, Math.round(at), gagnant, partie)
  }

  abandon(partie: number, at: number) {
    this.run(`UPDATE parties SET fin = ?, issue = 'abandonnee' WHERE id = ? AND fin IS NULL`, Math.round(at), partie)
  }

  ferme(salle: number, at: number) {
    this.vue(salle, at)
    this.run('UPDATE salles SET fin = ? WHERE id = ?', Math.round(at), salle)
  }

  /** Total des salles créées avant la base (`salles.json`). Remplace, n'ajoute pas ; lève une erreur en cas d'échec. */
  importe(total: number) {
    if (!this.db) throw new Error('base indisponible')
    this.db.prepare(`INSERT INTO meta (cle, valeur) VALUES ('total_avant', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur`).run(total)
  }

  // ───────────────────────── Lecture ─────────────────────────

  private avant() {
    return this.all<{ valeur: number }>(`SELECT valeur FROM meta WHERE cle = 'total_avant'`)[0]?.valeur ?? 0
  }

  total() {
    return this.avant() + (this.all<{ n: number }>('SELECT count(*) AS n FROM salles')[0]?.n ?? 0)
  }

  stats() {
    return {
      total: this.total(),
      avant: this.avant(),
      jours: this.all<{ jour: string; salles: number }>(
        `SELECT date(creee, 'unixepoch') AS jour, count(*) AS salles FROM salles GROUP BY jour ORDER BY jour DESC LIMIT 30`,
      ),
      jeux: this.all<{ jeu: string; parties: number; joueurs: number; bots: number; duree: number | null; abandons: number }>(
        `SELECT jeu, count(*) AS parties, sum(joueurs) AS joueurs, sum(bots) AS bots,
           avg(CASE WHEN issue = 'finie' THEN fin - debut END) AS duree, sum(issue = 'abandonnee') AS abandons
         FROM parties WHERE entrainement = 0 GROUP BY jeu ORDER BY parties DESC`,
      ),
      salles: this.all<{ id: number; creee: number; fin: number | null; telephones_max: number }>(
        'SELECT id, creee, fin, telephones_max FROM salles ORDER BY id DESC LIMIT 200',
      ),
      parties: this.all<Partie & { salle_id: number; debut: number; fin: number | null; gagnant: Gagnant; issue: string | null }>(
        'SELECT * FROM parties WHERE salle_id IN (SELECT id FROM salles ORDER BY id DESC LIMIT 200) ORDER BY id',
      ),
    }
  }

  close() {
    this.safe(undefined, (db) => db.close())
    this.db = null
  }
}
