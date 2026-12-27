/**
 * Page `/admin` : l'historique des salles, rendu par le serveur. Protégée par le mot de passe `ADMIN_KEY`
 * (fenêtre du navigateur, nom d'utilisateur libre). Sans `ADMIN_KEY`, la page n'existe pas.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Db } from './db.ts'

const NOMS: Record<string, string> = {
  boxe: 'Boxe Royale',
  quiz: 'Quiz Éclair',
  dodge: 'Dodgeball',
  chase: 'Chat & Souris',
  relais: 'Relais des Lanternes',
  rush: 'Card Rush',
  huit: '8 Américain',
  kems: 'Kem’s',
}

const hash = (s: string) => createHash('sha256').update(s).digest()

function allowed(header: string | undefined, key: string) {
  const [type, value] = (header ?? '').split(' ')
  if (type !== 'Basic' || !value) return false
  const decoded = Buffer.from(value, 'base64').toString()
  return timingSafeEqual(hash(decoded.slice(decoded.indexOf(':') + 1)), hash(key))
}

const esc = (v: unknown) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

const duree = (s: number | null) => {
  if (s === null) return '—'
  const n = Math.round(s)
  if (n < 60) return `${n} s`
  return n < 3600 ? `${Math.floor(n / 60)} min ${n % 60} s` : `${Math.floor(n / 3600)} h ${Math.floor((n % 3600) / 60)} min`
}

/** Date en UTC, remise à l'heure du navigateur par le script de la page. */
const date = (at: number) => {
  const iso = new Date(at * 1000).toISOString()
  return `<time datetime="${iso}">${iso.slice(0, 16).replace('T', ' ')} UTC</time>`
}

const table = (titres: string[], lignes: unknown[][], vide: string) =>
  lignes.length
    ? `<div class="t"><table><tr>${titres.map((t) => `<th>${t}</th>`).join('')}</tr>${lignes.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`
    : `<p>${vide}</p>`

export function adminPage(db: Db, online: number) {
  const s = db.stats()
  const parties = (id: number) => s.parties.filter((p) => p.salle_id === id)
  const partie = (p: (typeof s.parties)[number]) => [
    date(p.debut),
    esc(NOMS[p.jeu] ?? p.jeu) + (p.entrainement ? ' (entraînement)' : ''),
    p.joueurs,
    p.bots,
    p.fin === null ? '—' : duree(p.fin - p.debut),
    p.issue === null ? 'en cours' : p.issue === 'finie' ? 'finie' : 'abandonnée',
    p.gagnant ?? '—',
  ]

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Arcade Party · admin</title>
<style>
  body{font:15px system-ui,sans-serif;background:#12101c;color:#eee;margin:0 auto;padding:20px;max-width:900px}
  h1{font-size:22px}h2{font-size:17px;margin-top:28px}
  .n{display:flex;gap:12px;flex-wrap:wrap}.n div{background:#1e1b2e;border-radius:10px;padding:10px 16px}.n b{display:block;font-size:24px}
  .t{overflow-x:auto}table{border-collapse:collapse;width:100%;white-space:nowrap}
  th,td{text-align:left;padding:6px 10px;border-bottom:1px solid #2c2844}th{color:#a9a3c9;font-weight:600}
  details{border-bottom:1px solid #2c2844;padding:8px 0}summary{cursor:pointer}
</style></head><body>
<h1>Arcade Party</h1>
<div class="n">
  <div><b>${s.total}</b>salles créées</div>
  <div><b>${online}</b>en ligne</div>
  <div><b>${s.jeux.reduce((n, j) => n + j.parties, 0)}</b>parties</div>
</div>
${s.avant ? `<p>${s.avant} salles datent d’avant l’historique : comptées dans le total, sans détail.</p>` : ''}
<h2>Par jeu</h2>
${table(
  ['Jeu', 'Parties', 'Joueurs', 'Bots', 'Durée moyenne', 'Abandons'],
  s.jeux.map((j) => [esc(NOMS[j.jeu] ?? j.jeu), j.parties, j.joueurs, j.bots, duree(j.duree), j.abandons]),
  'Aucune partie pour le moment.',
)}
<h2>Salles par jour (UTC, 30 derniers jours joués)</h2>
${table(['Jour', 'Salles'], s.jours.map((j) => [esc(j.jour), j.salles]), 'Aucune salle pour le moment.')}
<h2>Dernières salles</h2>
${s.salles
  .map((r) => {
    const p = parties(r.id)
    const temps = r.fin === null ? 'ouverte' : duree(r.fin - r.creee)
    return `<details><summary>#${r.id} · ${date(r.creee)} · ${temps} · ${r.telephones_max} téléphone(s) · ${p.length} partie(s)</summary>${table(['Début', 'Jeu', 'Joueurs', 'Bots', 'Durée', 'Issue', 'Gagnant'], p.map(partie), 'Aucune partie.')}</details>`
  })
  .join('')}
<script>for (const t of document.querySelectorAll('time')) t.textContent = new Date(t.dateTime).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })</script>
</body></html>`
}

export function admin(db: Db, online: () => number) {
  return (req: IncomingMessage, res: ServerResponse) => {
    const key = process.env.ADMIN_KEY?.trim()
    res.setHeader('cache-control', 'no-store')
    res.setHeader('content-type', 'text/html; charset=utf-8')
    if (!key) {
      res.statusCode = 404
      return void res.end('Page introuvable.')
    }
    if (!allowed(req.headers.authorization, key)) {
      res.statusCode = 401
      res.setHeader('www-authenticate', 'Basic realm="Arcade admin", charset="UTF-8"')
      return void res.end('Mot de passe demandé.')
    }
    res.end(adminPage(db, online()))
  }
}
