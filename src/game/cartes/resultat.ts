/** Résultat d'une partie de cartes : classement et titres du podium. */
import type { Defausse } from './defausse'
import type { Kems } from './kems'
import type { CartesJoueur, CartesResult, CartesResultEntry } from './types'

const rien = { gagnees: 0, points: 0, posees: 0, piochees: 0, donnees: 0, annonces: 0 }
const tete = (j: CartesJoueur) => ({ slot: j.slot, name: j.name, color: j.color, avatar: j.avatar, bot: j.bot, equipe: j.equipe })

/** Le meilleur de chaque colonne, s'il a fait au moins `min` ; un joueur ne reçoit pas deux titres tant qu'un autre en mérite un. */
function titres(l: CartesResultEntry[], noms: [string, (e: CartesResultEntry) => number, number][]) {
  const out: CartesResult['titles'] = []
  for (const [label, note, min] of noms) {
    const tri = l.filter((e) => note(e) >= min).sort((a, b) => note(b) - note(a))
    const e = tri.find((x) => note(x) === note(tri[0]) && !out.some((t) => t.slot === x.slot)) ?? tri[0]
    if (e) out.push({ label, slot: e.slot })
  }
  return out
}

export function resultatDefausse(m: Defausse, joueurs: CartesJoueur[]): CartesResult {
  const points = m.jeu === 'rush' && m.reglages.rushFin === 200
  const l: CartesResultEntry[] = m.joueurs.map((s, i) => ({ ...tete(joueurs[i]), rank: 0, gagnees: s.gagnees, points: s.points, posees: s.posees, piochees: s.piochees, donnees: s.donnees, annonces: s.annonces }))
  const ordre = (a: CartesResultEntry, b: CartesResultEntry) => (points ? b.points - a.points : b.gagnees - a.gagnees || b.points - a.points)
  l.sort(ordre)
  l.forEach((e, i) => (e.rank = i && !ordre(l[i - 1], e) ? l[i - 1].rank : i + 1))
  return {
    jeu: m.jeu,
    ranking: l,
    titles: titres(l, [
      ['Sans pitié', (e) => e.donnees, 2],
      ['Aimant à cartes', (e) => e.piochees, 4],
      ['Dernier mot', (e) => e.annonces, 2],
      ['Main légère', (e) => e.posees, 5],
    ]),
  }
}

/** Kem's : `points` de l'équipe, `posees` échanges, `annonces` Kem's réussis, `donnees` contres réussis, `piochees` annonces ratées. */
export function resultatKems(m: Kems, joueurs: CartesJoueur[]): CartesResult {
  const gagne = m.score.A >= m.score.B ? 'A' : 'B'
  const l: CartesResultEntry[] = joueurs.map((j, i) => {
    const s = m.stats[i]
    const equipe = m.equipes[i]
    return { ...tete(j), ...rien, equipe, rank: equipe === gagne ? 1 : 2, gagnees: m.score[equipe], points: m.score[equipe], posees: s.echanges, annonces: s.annonces, donnees: s.contres, piochees: s.rates }
  })
  l.sort((a, b) => a.rank - b.rank)
  return {
    jeu: 'kems',
    ranking: l,
    titles: titres(l, [
      ['Télépathe', (e) => e.annonces, 1],
      ['Œil de lynx', (e) => e.donnees, 1],
      ['Mains de velours', (e) => e.posees, 5],
      ['Trop pressé', (e) => e.piochees, 1],
    ]),
  }
}
