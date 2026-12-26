/**
 * Parties entières entre bots, au hasard des réglages : aucune carte perdue ni en double, aucune partie bloquée, règles des cartes
 * spéciales, annonces du Kem's. Lancer : npm run check:cartes (N=200 pour aller plus vite, JEU=huit|rush|kems pour un seul jeu)
 */
import { ABSENCES_MAX, PiloteDefausse, PiloteKems, type Tenus } from '../src/game/cartes/bots'
import { Defausse, GEL, OUBLI_APRES } from '../src/game/cartes/defausse'
import { Kems } from '../src/game/cartes/kems'
import { graine, paquet52, paquetRush, type Rng } from '../src/game/cartes/paquets'
import { CARTES_CHOIX, DEFAULT_CARTES_SETTINGS, type Carte, type CartesSettings, type Teinte } from '../src/game/cartes/types'
import type { BotLevel } from '../src/game/config'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ÉCHEC : ${msg}`)
}
const NIVEAUX: BotLevel[] = ['facile', 'normal', 'fort']
const un = <T,>(l: readonly T[], r: Rng) => l[Math.floor(r() * l.length)]
const auHasard = (r: Rng) => Object.fromEntries(Object.entries(CARTES_CHOIX).map(([k, v]) => [k, un(v as readonly unknown[], r)])) as unknown as CartesSettings
const complet = (cartes: Carte[], n: number, ou: string) => {
  assert(cartes.length === n && cartes.every(Boolean), `${ou} : ${cartes.length} cartes au lieu de ${n}`)
  assert(new Set(cartes.map((c) => c.id)).size === n, `${ou} : carte en double`)
}

assert(paquetRush().length === 108 && paquet52().length === 52, 'taille des paquets')
const N = Number(process.env.N) || 1200
const DT = 0.1
const JEU = process.env.JEU

// ───────────── Parties entières ─────────────
const duree = { rush: [] as number[], huit: [] as number[], kems: [] as number[] }
const vu = new Map<string, number>()
const note = (k: string) => vu.set(k, (vu.get(k) ?? 0) + 1)

for (let g = 0; g < N; g++) {
  const r = graine(g + 1)
  const reglages = auHasard(r)
  const jeu = g % 2 ? 'rush' : 'huit'
  if (JEU && JEU !== jeu) continue
  const n = 2 + Math.floor(r() * 5)
  const m = new Defausse(jeu, n, reglages, r)
  const pilote = new PiloteDefausse(m, r)
  // Un joueur sur huit ne touche à rien : seul le chrono le fait avancer
  const tenus: Tenus = Array.from({ length: n }, (_, i) => (i && r() < 0.12 ? null : un(NIVEAUX, r)))
  // Une partie sur vingt sans relève : la durée limite doit suffire
  const releve = g % 20 > 1
  const total = jeu === 'rush' ? 108 : n > 4 ? 104 : 52
  let manche = 0
  let debut = 0
  while (m.phase !== 'fini') {
    m.avance(DT)
    pilote.avance(tenus.map((x, i) => x ?? (releve && m.absences[i] >= ABSENCES_MAX ? 'normal' : null)))
    const suite = m.evenements.splice(0)
    for (const e of suite) {
      note(`${jeu} ${e.k}${e.k === 'pioche' ? ` ${e.raison}` : ''}${e.k === 'cumul' && e.n > 4 ? ' fort' : ''}`)
      if (e.k === 'distribue') debut = m.t
      if (e.k === 'manche') releve && duree[jeu].push(m.t - debut)
      if (e.k === 'pioche') assert(e.raison !== 'choix' || e.n <= 1, 'une seule carte piochée au choix')
    }
    if (suite.length) complet([...m.joueurs.flatMap((j) => j.main), ...m.pioche, ...m.defausse], total, `${jeu} graine ${g + 1}`)
    assert(m.t < 2 * 3600, `${jeu} graine ${g + 1} : partie sans fin`)
    manche = m.manche
  }
  const fin = jeu === 'rush' ? reglages.rushFin : reglages.huitFin
  assert(fin === 200 ? m.joueurs.some((j) => j.points >= 200) : manche === fin, 'fin de partie au bon moment')
}

for (let g = 0; g < N / 2 && (!JEU || JEU === 'kems'); g++) {
  const r = graine(g + 9001)
  const reglages = auHasard(r)
  const m = new Kems(['A', 'B', 'A', 'B'], reglages, r)
  const pilote = new PiloteKems(m, r)
  const tenus: Tenus = Array.from({ length: 4 }, () => un(NIVEAUX, r))
  let debut = 0
  while (m.phase !== 'fini') {
    m.avance(DT)
    pilote.avance(DT, tenus)
    const suite = m.evenements.splice(0)
    for (const e of suite) {
      note(`kems ${e.k}${e.k === 'annonce' ? ` ${e.quoi} ${e.vrai ? 'vrai' : 'faux'}` : ''}`)
      if (e.k === 'distribue') debut = m.t
      if (e.k === 'manche') duree.kems.push(m.t - debut)
    }
    if (suite.length) complet([...m.mains.flat(), ...m.centre, ...m.pioche], 52, `kems graine ${g + 1}`)
    assert(m.t < 4 * 3600, `kems graine ${g + 1} : partie sans fin`)
  }
  assert(Math.max(m.score.A, m.score.B) >= reglages.kemsScore, 'score cible atteint')
}

// ───────────── Règles, une par une ─────────────
let id = 1000
const carte = (v: string, c: Teinte | null): Carte => ({ id: id++, v, c })
/** Partie prête à jouer, avec les mains données. */
function table(jeu: 'rush' | 'huit', mains: Carte[][], dessus: Carte, s: Partial<CartesSettings> = {}) {
  const m = new Defausse(jeu, mains.length, { ...DEFAULT_CARTES_SETTINGS, ...s }, graine(3))
  while (m.phase !== 'jeu') m.avance(0.5)
  m.joueurs.forEach((j, i) => (j.main = mains[i]))
  m.defausse = [dessus]
  m.teinte = dessus.c!
  m.evenements = []
  return m
}
const attend = (m: Defausse) => {
  while (m.gel > 0) m.avance(0.05)
}
const reste = () => [carte('3', 'pique'), carte('4', 'pique'), carte('9', 'coeur')]
{
  const as = [carte('A', 'pique'), carte('A', 'coeur')]
  const m = table('huit', [[as[0], ...reste()], [as[1], ...reste()], reste()], carte('5', 'pique'))
  assert(m.acte(0, { k: 'jouer', id: as[0].id }), 'As posé')
  attend(m)
  assert(m.jouables(1).length === 1, 'sur un As, seul un As répond')
  assert(m.acte(1, { k: 'jouer', id: as[1].id }), 'As renvoyé')
  attend(m)
  assert(m.cumul === 4, 'cumul des As')
  m.avance(0.1)
  assert(m.joueurs[2].main.length === 7 && m.tour === 0 && !m.cumul, 'le troisième pioche 4 et passe son tour')
}
{
  const [p2, p4, q2] = [carte('+2', 'rouge'), carte('+4', null), carte('+2', 'bleu')]
  const m = table('rush', [[p2, ...reste()], [p4, ...reste()], [q2, ...reste()]], carte('5', 'rouge'))
  m.acte(0, { k: 'jouer', id: p2.id })
  attend(m)
  assert(!m.acte(1, { k: 'jouer', id: p4.id }), 'un +4 sans couleur choisie est refusé')
  assert(m.acte(1, { k: 'jouer', id: p4.id, c: 'vert' }), 'un +4 répond à un +2')
  attend(m)
  assert(!m.jouables(2).length, 'un +2 ne répond pas à un +4')
  m.avance(0.1)
  assert(m.joueurs[2].main.length === 10 && m.teinte === 'vert', 'six cartes, couleur choisie')
}
{
  const p = carte('+2', 'rouge')
  const q = carte('+2', 'rouge')
  const m = table('rush', [[p, ...reste()], [q, ...reste()]], carte('5', 'rouge'), { rushCumul: false })
  m.acte(0, { k: 'jouer', id: p.id })
  attend(m)
  m.avance(0.1)
  assert(m.joueurs[1].main.length === 6 && m.tour === 0, 'sans cumul, le suivant pioche tout de suite')
}
{
  // Dernière carte : dite, puis oubliée et signalée
  const mk = () => table('huit', [[carte('3', 'pique'), carte('9', 'coeur')], reste(), reste()], carte('5', 'pique'))
  let m = mk()
  m.acte(0, { k: 'jouer', id: m.joueurs[0].main[0].id })
  assert(m.main(0, 0).adire && !m.acte(1, { k: 'oubli', cible: 0 }), 'pas de dénonciation avant le délai')
  assert(m.acte(0, { k: 'derniere' }), 'dernière carte dite')
  m = mk()
  m.acte(0, { k: 'jouer', id: m.joueurs[0].main[0].id })
  for (let t = 0; t < GEL.carte + OUBLI_APRES + 0.2; t += 0.1) m.avance(0.1)
  assert(m.etat([0, 1, 2]).joueurs[0].derniere === 'oubli', 'oubli visible des autres')
  assert(!m.acte(0, { k: 'oubli', cible: 0 }), 'on ne se dénonce pas soi-même')
  assert(m.acte(2, { k: 'oubli', cible: 0 }) && m.joueurs[0].main.length === 3, 'oubli : deux cartes')
  assert(!m.acte(1, { k: 'oubli', cible: 0 }), 'un oubli ne se paie qu’une fois')
}
{
  const huit = [carte('7', 'pique'), carte('V', 'pique'), carte('10', 'pique')]
  const joue = (k: number, n: number, s: Partial<CartesSettings> = {}) => {
    const m = table('huit', [[huit[k], ...reste()], ...Array.from({ length: n - 1 }, reste)], carte('5', 'pique'), s)
    m.acte(0, { k: 'jouer', id: huit[k].id })
    return m
  }
  assert(joue(0, 4).tour === 2, 'le 7 saute un tour')
  assert(joue(1, 4).tour === 3, 'le Valet inverse')
  assert(joue(0, 4, { huitSept: 'inverse' }).tour === 3 && joue(1, 4, { huitSept: 'inverse' }).tour === 2, '7 et Valet échangés')
  assert(joue(1, 2).tour === 0 && joue(0, 2).tour === 0, 'à deux, inverser ou sauter fait rejouer')
  assert(joue(2, 4).tour === 0 && joue(2, 4, { huitDix: false }).tour === 1, 'le 10 rejoue selon le réglage')
}
{
  // Pioche vide : défausse remélangée, sauf la carte du dessus
  const m = table('huit', [[carte('9', 'coeur')], reste()], carte('5', 'pique'))
  m.pioche = []
  m.defausse = [carte('6', 'coeur'), carte('6', 'trefle'), carte('5', 'pique')]
  assert(m.acte(0, { k: 'piocher', coup: m.coup }) && m.joueurs[0].main.length === 2 && m.dessus.v === '5' && m.pioche.length === 1, 'remélange de la défausse')
  // Plus rien nulle part : la manche s'arrête
  const b = table('huit', [[carte('9', 'coeur')], [carte('9', 'coeur'), carte('9', 'carreau')]], carte('5', 'pique'))
  b.pioche = []
  for (let t = 0; t < 120 && b.phase === 'jeu'; t += 0.5) b.avance(0.5)
  assert(b.phase === 'manche' && b.gagnant === 0, 'table bloquée : la plus petite main gagne')
}

function duel(mains: string[]) {
  const m = new Kems(['A', 'B', 'A', 'B'], { ...DEFAULT_CARTES_SETTINGS, kemsDouble: 3 }, graine(5))
  while (m.phase !== 'echange') m.avance(0.5)
  m.mains = mains.map((v) => (v ? ENS.map((c) => carte(v, c)) : [carte('2', 'pique'), carte('3', 'pique'), carte('4', 'pique'), carte('5', 'pique')]))
  return m
}
const ENS = ['pique', 'coeur', 'carreau', 'trefle'] as const
{
  let m = duel(['', '', 'R', ''])
  assert(m.acte(0, { k: 'annonce', quoi: 'kems' }) && m.score.A === 1, 'Kem’s vrai')
  assert(!m.acte(1, { k: 'annonce', quoi: 'contre', cible: 2 }), 'annonces simultanées : la première verrouille')
  m = duel(['R', '', '', ''])
  m.acte(0, { k: 'annonce', quoi: 'kems' })
  assert(m.score.A === -1, 'son propre carré ne compte pas : c’est l’équipier qui annonce')
  m = duel(['R', '', 'D', ''])
  m.acte(2, { k: 'annonce', quoi: 'double' })
  assert(m.score.A === 3, 'Double Kem’s')
  m = duel(['R', '', '', ''])
  assert(!m.acte(1, { k: 'annonce', quoi: 'contre', cible: 3 }), 'on ne contre pas son équipier')
  m.acte(1, { k: 'annonce', quoi: 'contre', cible: 0 })
  assert(m.score.B === 1, 'Contre-Kem’s vrai')
  m = duel(['R', '', 'D', ''])
  m.acte(1, { k: 'annonce', quoi: 'contre', cible: 0 })
  while (m.gel > 0) m.avance(0.1)
  assert(m.score.B === 0 && m.phase === 'echange' && !m.acte(3, { k: 'annonce', quoi: 'contre', cible: 2 }), 'double carré immunisé : contre perdu, la manche continue')
  m = duel(['', '', '', ''])
  const [a, b] = [m.mains[0][0], m.centre[1]]
  assert(m.acte(0, { k: 'echanger', main: a.id, centre: b.id }) && m.mains[0][0] === b && m.centre[1] === a, 'échange')
  assert(!m.acte(1, { k: 'echanger', main: m.mains[1][0].id, centre: b.id }) && m.evenements.at(-1)!.k === 'tard', 'même carte : le premier l’a')
  assert(m.acte(0, { k: 'renouveler' }) && m.acte(1, { k: 'renouveler' }) && !m.gel, 'deux votes ne suffisent pas')
  m.acte(2, { k: 'renouveler' })
  assert(!m.centre.includes(a), 'trois votes renouvellent le centre')
  // Un joueur qui échange sans arrêt les mêmes cartes ne bloque pas le renouvellement
  for (let t = 0; t < 3; t += 0.05) m.avance(0.05)
  let neuf = false
  for (let t = 0; t < 20 && !neuf; t += 0.5) {
    m.acte(0, { k: 'echanger', main: m.mains[0][0].id, centre: m.centre[0].id })
    m.evenements.length = 0
    for (let k = 0; k < 10; k++) m.avance(0.05)
    neuf = m.evenements.some((e) => e.k === 'renouvelle')
  }
  assert(neuf, 'le centre se renouvelle malgré un joueur qui échange sans arrêt')
}

const med = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]
const p9 = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.9)]
for (const [k, l] of Object.entries(duree)) if (l.length) console.log(`${k} : ${l.length} manches, médiane ${med(l).toFixed(0)} s, neuf sur dix sous ${p9(l).toFixed(0)} s`)
console.log([...vu].sort().map(([k, n]) => `${k} ${n}`).join(' · '))
console.log('cartes ok')
