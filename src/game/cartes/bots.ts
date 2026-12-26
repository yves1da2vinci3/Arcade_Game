/** Bots des jeux de cartes. Un `Pilote` par partie : il réfléchit le temps d'un humain, puis donne ses ordres au moteur. */
import type { BotLevel } from '../config'
import type { Defausse } from './defausse'
import { INACTIF, type Kems } from './kems'
import type { Rng } from './paquets'
import type { Carte, CartesActe, Teinte } from './types'

/**
 * `pense` : temps de réflexion (s). `malin` : part de coups réfléchis. `dit` : pense à « Dernière carte ». `voit` : signale l'oubli
 * d'un autre. Kem's : `echange` délai entre deux échanges, `lit` temps pour comprendre un signe, `contre` chance par seconde de
 * contrer un vrai carré une fois son signe fait.
 */
const NIVEAUX: Record<BotLevel, { pense: [number, number]; malin: number; dit: number; voit: number; echange: [number, number]; lit: [number, number]; contre: number }> = {
  facile: { pense: [1.4, 3], malin: 0.35, dit: 0.65, voit: 0.3, echange: [3, 5.5], lit: [3.5, 6], contre: 0.015 },
  normal: { pense: [1, 2.3], malin: 0.75, dit: 0.88, voit: 0.65, echange: [2, 4], lit: [2.2, 4], contre: 0.04 },
  fort: { pense: [0.7, 1.6], malin: 1, dit: 1, voit: 0.95, echange: [1.2, 2.6], lit: [1.2, 2.4], contre: 0.09 },
}

/** Bots tenus en ce moment : niveau de chaque joueur, ou null pour un humain. */
export type Tenus = (BotLevel | null)[]
/** Un joueur présent qui laisse filer tant de tours de suite est relevé par un bot, jusqu'à son prochain appui. */
export const ABSENCES_MAX = 2

export class PiloteDefausse {
  private coup = -1
  private quand = 0
  /** Décision prise une fois par occasion : dire « Dernière carte », signaler un oubli. */
  private dire = new Map<number, number>()
  private vus = new Map<string, number>()

  constructor(
    private m: Defausse,
    private rng: Rng = Math.random,
  ) {}

  private entre([a, b]: [number, number]) {
    return a + (b - a) * this.rng()
  }

  avance(tenus: Tenus) {
    const { m } = this
    if (m.phase !== 'jeu') return
    m.joueurs.forEach((j, i) => {
      const niveau = tenus[i]
      if (!niveau) return
      const n = NIVEAUX[niveau]
      if (j.derniere !== 'adire') this.dire.delete(i)
      else if (!this.dire.has(i)) this.dire.set(i, this.rng() < n.dit ? j.depuis + 0.3 + this.rng() * 1.4 : Infinity)
      else if (m.t >= this.dire.get(i)!) m.acte(i, { k: 'derniere' })
      for (const cible of m.oublis()) {
        if (cible === i) continue
        const cle = `${i}/${cible}/${m.joueurs[cible].depuis}`
        if (!this.vus.has(cle)) this.vus.set(cle, this.rng() < n.voit ? m.t + 0.4 + this.rng() * 2.4 : Infinity)
        else if (m.t >= this.vus.get(cle)!) m.acte(i, { k: 'oubli', cible })
      }
    })
    const niveau = tenus[m.tour]
    if (!niveau || m.gel > 0) return
    if (this.coup !== m.coup) {
      this.coup = m.coup
      this.quand = m.t + this.entre(NIVEAUX[niveau].pense)
    }
    if (m.t < this.quand) return
    const pioche = m.piochee
    m.acte(m.tour, choixDefausse(m, m.tour, this.rng() < NIVEAUX[niveau].malin, this.rng))
    // Carte piochée jouable : le temps de la regarder
    if (m.piochee !== pioche) this.quand = m.t + 1.1
  }
}

/** Coup d'un bot. `malin` : garde ses jokers, attaque quand le suivant est près de gagner, choisit sa couleur la plus fournie. */
export function choixDefausse(m: Defausse, i: number, malin: boolean, rng: Rng): CartesActe {
  const cartes = m.jouables(i)
  if (!cartes.length) return m.piochee !== null ? { k: 'garder', coup: m.coup } : { k: 'piocher', coup: m.coup }
  const main = m.joueurs[i].main
  const teintes = (m.jeu === 'rush' ? ['rouge', 'jaune', 'vert', 'bleu'] : ['pique', 'coeur', 'carreau', 'trefle']) as Teinte[]
  const compte = (c: Teinte | null) => main.filter((x) => x.c === c && !m.effet(x).libre).length
  const suivant = m.joueurs[(i + m.sens + m.n) % m.n].main.length
  const note = (c: Carte) => {
    const e = m.effet(c)
    return (e.libre ? -6 : compte(c.c)) + (e.ajoute || e.saute || e.inverse ? (suivant <= 3 ? 8 : -1) : 0) + (e.rejoue ? 2 : 0) + rng() * 0.5
  }
  const carte = malin ? cartes.reduce((a, b) => (note(b) > note(a) ? b : a)) : cartes[Math.floor(rng() * cartes.length)]
  const c = m.effet(carte).libre ? (malin ? teintes.reduce((a, b) => (compte(b) > compte(a) ? b : a)) : teintes[Math.floor(rng() * 4)]) : undefined
  return { k: 'jouer', id: carte.id, c }
}

export class PiloteKems {
  /** Valeur délaissée par chaque bot : deux joueurs qui gardent chacun deux rois attendraient sans fin. */
  private delaisse: { v: string; jusqu: number }[] = []
  /** Meilleure série de chaque bot, et depuis quand elle n'avance plus. */
  private serie: { n: number; depuis: number }[] = []
  private manche = -1
  private echange: number[] = []
  private leurre: number[] = []
  private signe: number[] = []
  /** Moment où un bot annoncera, après avoir vu le signe de son équipier. */
  private annonce: number[] = []

  constructor(
    private m: Kems,
    private rng: Rng = Math.random,
  ) {}

  private entre([a, b]: [number, number]) {
    return a + (b - a) * this.rng()
  }

  avance(dt: number, tenus: Tenus) {
    const { m } = this
    if (m.phase !== 'echange' || m.gel > 0) return
    if (this.manche !== m.manche) {
      this.manche = m.manche
      this.echange = tenus.map((n) => m.t + this.entre(NIVEAUX[n ?? 'normal'].echange))
      this.leurre = tenus.map(() => m.t + 2 + this.rng() * 5)
      this.signe = tenus.map(() => Infinity)
      this.annonce = tenus.map(() => Infinity)
      this.delaisse = tenus.map(() => ({ v: '', jusqu: 0 }))
      this.serie = tenus.map(() => ({ n: 0, depuis: m.t }))
    }
    for (let i = 0; i < tenus.length && m.phase === 'echange' && m.gel <= 0; i++) {
      const mate = m.equipier(i)
      // La mascotte ne fait des gestes que s'il y a un bot dans l'équipe : deux humains se font signe dans la pièce
      if ((tenus[i] || tenus[mate]) && m.t >= this.leurre[i]) {
        m.geste(i, false)
        this.leurre[i] = m.t + 4 + this.rng() * 6
      }
      const niveau = tenus[i]
      if (niveau) this.bot(i, mate, NIVEAUX[niveau], tenus, dt)
    }
  }

  private bot(i: number, mate: number, n: (typeof NIVEAUX)[BotLevel], tenus: Tenus, dt: number) {
    const { m } = this
    if (m.carre(i)) {
      if (this.signe[i] === Infinity) this.signe[i] = m.t + 0.8 + this.rng() * 1.6
      if (m.t >= this.signe[i]) {
        m.geste(i, true)
        this.signe[i] = m.t + 3.5 + this.rng() * 2.5
        this.leurre[i] = m.t + 1.8 + this.rng() * 2
      }
    } else {
      this.signe[i] = Infinity
      if (m.t >= this.echange[i]) this.cherche(i, n)
    }
    // Signe de l'équipier : compris après un moment, le temps pour les autres de contrer
    if (m.signeA[mate] === null) this.annonce[i] = Infinity
    else if (this.annonce[i] === Infinity) this.annonce[i] = m.signeA[mate]! + this.entre(n.lit)
    else if (m.t >= this.annonce[i]) {
      m.acte(i, { k: 'annonce', quoi: m.carre(i) ? 'double' : 'kems' })
      return
    }
    // Contre : un signe vu, ou une intuition face à deux humains qui se font signe dans la pièce
    if (m.bloque.has(m.equipes[i])) return
    m.equipes.forEach((e, k) => {
      if (e === m.equipes[i] || m.phase !== 'echange' || !m.carre(k)) return
      const vu = m.signeA[k] !== null || !(tenus[k] || tenus[m.equipier(k)])
      if (vu && this.rng() < n.contre * dt) m.acte(i, { k: 'annonce', quoi: 'contre', cible: k })
    })
  }

  /** Garde la valeur la plus fournie de sa main ; sans carte utile au centre, demande à renouveler. */
  private cherche(i: number, n: (typeof NIVEAUX)[BotLevel]) {
    const { m } = this
    const main = m.mains[i]
    const nb = (v: string, l: Carte[]) => l.filter((c) => c.v === v).length
    const las = this.delaisse[i]
    const poids = (v: string) => (v === las.v && m.t < las.jusqu ? -10 : nb(v, main) * 2 + nb(v, m.centre))
    const but = [...main].sort((a, b) => poids(b.v) - poids(a.v))[0].v
    const s = this.serie[i]
    if (nb(but, main) !== s.n) Object.assign(s, { n: nb(but, main), depuis: m.t })
    else if (m.t - s.depuis > 14 + this.rng() * 8) {
      Object.assign(las, { v: but, jusqu: m.t + 20 })
      s.depuis = m.t
    }
    const prend = m.centre.find((c) => c.v === but)
    const laisse = main.filter((c) => c.v !== but).sort((a, b) => nb(a.v, main) - nb(b.v, main))[0]
    this.echange[i] = m.t + this.entre(n.echange)
    if (prend && laisse) m.acte(i, { k: 'echanger', main: laisse.id, centre: prend.id })
    else if (m.calme > INACTIF * 0.35 && this.rng() < 0.6) m.acte(i, { k: 'renouveler' })
  }
}
