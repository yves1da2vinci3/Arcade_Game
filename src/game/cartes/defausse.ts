/**
 * Moteur commun de Card Rush et du 8 Américain : vider sa main sur la défausse. Sans affichage ; le temps avance par `avance(dt)`.
 * La TV joue les `evenements` ; `gel` retient la partie pendant leur mise en scène.
 */
import { melange, paquet52, paquetRush, points, type Rng } from './paquets'
import type { Carte, CartesActe, CartesMain, CartesSettings, DefausseEtat, Teinte } from './types'

export type DefausseEvent =
  | { k: 'distribue' }
  | { k: 'joue'; i: number; carte: Carte; teinte: Teinte }
  /** `n` cartes piochées. `cumul` : pénalité encaissée ; `oubli` : « Dernière carte » oubliée ; `temps` : fin du chrono. */
  | { k: 'pioche'; i: number; n: number; raison: 'choix' | 'temps' | 'cumul' | 'oubli' }
  | { k: 'sens' | 'melange' }
  /** Le joueur `i` passe son tour (carte adverse), ou rejoue. */
  | { k: 'saute' | 'rejoue' | 'derniere'; i: number }
  /** Le cumul monte ; `renvoi` : quelqu'un vient d'y répondre. */
  | { k: 'cumul'; i: number; n: number; renvoi: boolean }
  | { k: 'oubli'; i: number; par: number }
  | { k: 'manche'; i: number; points: number }
  | { k: 'fini' }

interface Joueur {
  main: Carte[]
  /** « Dernière carte » : à dire depuis `depuis`, ou dite. */
  derniere: 'dite' | 'adire' | null
  depuis: number
  gagnees: number
  points: number
  posees: number
  piochees: number
  donnees: number
  annonces: number
}

/** Temps laissé au joueur avant que les autres puissent signaler son oubli (s). */
export const OUBLI_APRES = 2
/** Une manche plus longue s'arrête, la plus petite main gagne : quelques cartes peuvent tourner sans fin si un joueur tient le reste (s). */
export const MANCHE_MAX = 420
/** Durées de mise en scène (s). */
export const GEL = { distribution: 3.4, carte: 0.85, effet: 1.7, pioche: 0.75, passe: 0.45, manche: 6 }

type Effet = { ajoute?: number; inverse?: boolean; saute?: boolean; rejoue?: boolean; libre?: boolean }

export class Defausse {
  joueurs: Joueur[]
  pioche: Carte[] = []
  defausse: Carte[] = []
  teinte: Teinte = 'pique'
  sens: 1 | -1 = 1
  tour = 0
  coup = 0
  cumul = 0
  /** Le cumul en cours vient d'un +4 : un +2 n'y répond pas. */
  private fort = false
  piochee: number | null = null
  phase: DefausseEtat['phase'] = 'distribution'
  manche = 0
  chrono = 0
  gel = 0
  t = 0
  gagnant: number | null = null
  evenements: DefausseEvent[] = []
  private debutManche = 0
  /** Tours perdus au chrono, de suite, par joueur : la TV confie sa main à un bot jusqu'à son retour. */
  absences: number[]
  /** Tours passés de suite sans pouvoir rien piocher : la partie est bloquée. */
  private vides = 0

  constructor(
    readonly jeu: 'rush' | 'huit',
    readonly n: number,
    readonly reglages: CartesSettings,
    private rng: Rng = Math.random,
  ) {
    this.joueurs = Array.from({ length: n }, () => ({ main: [], derniere: null, depuis: 0, gagnees: 0, points: 0, posees: 0, piochees: 0, donnees: 0, annonces: 0 }))
    this.absences = this.joueurs.map(() => 0)
    this.distribue()
  }

  // ───────────── Règles ─────────────

  private get cumulPermis() {
    return this.jeu === 'rush' ? this.reglages.rushCumul : this.reglages.huitCumul
  }
  private get oubliPuni() {
    return this.jeu === 'huit' || this.reglages.rushOubli
  }

  effet({ v }: Carte): Effet {
    if (this.jeu === 'rush')
      return v === '+2' ? { ajoute: 2 } : v === '+4' ? { ajoute: 4, libre: true } : v === 'joker' ? { libre: true } : v === 'inverse' ? { inverse: true } : v === 'passe' ? { saute: true } : {}
    const r = this.reglages
    if (v === '8') return { libre: true }
    if (v === 'A' || (v === '2' && r.huitDeux)) return { ajoute: 2 }
    if (v === '7' || v === 'V') return (v === '7') === (r.huitSept === 'inverse') ? { inverse: true } : { saute: true }
    return v === '10' && r.huitDix ? { rejoue: true } : {}
  }

  jouable(carte: Carte): boolean {
    const e = this.effet(carte)
    if (this.cumul) return !!e.ajoute && this.cumulPermis && (e.ajoute === 4 || !this.fort)
    if (this.piochee !== null && carte.id !== this.piochee) return false
    return !!e.libre || carte.c === this.teinte || carte.v === this.dessus.v
  }

  get dessus() {
    return this.defausse[this.defausse.length - 1]
  }
  jouables(i: number) {
    return this.phase === 'jeu' && i === this.tour && this.gel <= 0 ? this.joueurs[i].main.filter((c) => this.jouable(c)) : []
  }
  /** Joueurs dont l'oubli peut être signalé maintenant. */
  oublis() {
    return this.joueurs.flatMap((j, i) => (this.phase === 'jeu' && j.derniere === 'adire' && this.t - j.depuis >= OUBLI_APRES ? [i] : []))
  }
  private apres(i: number, pas = 1) {
    return (((i + this.sens * pas) % this.n) + this.n) % this.n
  }

  // ───────────── Déroulé ─────────────

  private distribue() {
    this.manche++
    const cartes = melange(this.jeu === 'rush' ? paquetRush() : paquet52(this.n > 4 ? 2 : 1), this.rng)
    const main = this.jeu === 'huit' && this.n <= 3 ? 8 : 7
    for (const j of this.joueurs) Object.assign(j, { main: cartes.splice(0, main), derniere: null })
    // Première carte sans effet
    const k = cartes.findIndex((c) => !Object.keys(this.effet(c)).length)
    this.defausse = cartes.splice(k, 1)
    this.pioche = cartes
    this.teinte = this.dessus.c!
    Object.assign(this, { sens: 1, cumul: 0, fort: false, piochee: null, gagnant: null, vides: 0, phase: 'distribution', gel: GEL.distribution })
    this.tour = (this.manche - 1) % this.n
    this.evenements.push({ k: 'distribue' })
  }

  avance(dt: number) {
    this.t += dt
    if (this.phase === 'fini') return
    if (this.gel > 0) {
      this.gel -= dt
      if (this.gel > 0) return
      if (this.phase === 'distribution') {
        this.phase = 'jeu'
        this.debutManche = this.t
        this.debut()
      } else if (this.phase === 'manche') {
        if (this.termine()) {
          this.phase = 'fini'
          this.evenements.push({ k: 'fini' })
        } else this.distribue()
      }
      return
    }
    if (this.t - this.debutManche > MANCHE_MAX) return this.gagne(this.plusPetite())
    // Rien à répondre à un cumul : la pioche se fait toute seule
    if (this.cumul && !this.jouables(this.tour).length) return this.pioches(this.tour, 'cumul')
    this.chrono -= dt
    if (this.chrono > 0) return
    this.absences[this.tour]++
    if (this.piochee !== null) this.suivant()
    else this.pioches(this.tour, this.cumul ? 'cumul' : 'temps')
  }

  private termine() {
    const fin = this.jeu === 'rush' ? this.reglages.rushFin : this.reglages.huitFin
    return fin === 200 ? this.joueurs.some((j) => j.points >= 200) : this.manche >= fin
  }

  private debut() {
    this.coup++
    this.piochee = null
    this.chrono = this.reglages.tour
    const j = this.joueurs[this.tour]
    // Son tour revient sans que personne n'ait signalé l'oubli : tant mieux pour lui
    if (j.derniere === 'adire') j.derniere = 'dite'
  }
  private suivant(pas = 1) {
    this.tour = this.apres(this.tour, pas)
    this.debut()
  }

  private tire(i: number, n: number) {
    const j = this.joueurs[i]
    let pris = 0
    for (; pris < n; pris++) {
      if (!this.pioche.length) {
        if (this.defausse.length < 2) break
        // Pioche vide : la défausse est remélangée, sauf la carte du dessus
        this.pioche = melange(this.defausse.splice(0, this.defausse.length - 1), this.rng)
        this.evenements.push({ k: 'melange' })
      }
      j.main.push(this.pioche.pop()!)
    }
    j.piochees += pris
    if (j.main.length !== 1) j.derniere = null
    return pris
  }

  private pioches(i: number, raison: 'choix' | 'temps' | 'cumul') {
    const n = this.cumul || 1
    const pris = this.tire(i, n)
    this.evenements.push({ k: 'pioche', i, n: pris, raison })
    this.gel = raison === 'cumul' ? GEL.effet + pris * 0.12 : pris ? GEL.pioche : GEL.passe
    this.vides = pris ? 0 : this.vides + 1
    // Plus une carte à piocher et personne ne peut jouer : la plus petite main gagne
    if (this.vides >= this.n) return this.gagne(this.plusPetite())
    this.cumul = 0
    this.fort = false
    const carte = this.joueurs[i].main.at(-1)
    if (raison === 'choix' && pris && carte) {
      this.piochee = carte.id
      if (this.jouable(carte)) return
    }
    this.suivant()
  }

  private plusPetite() {
    const mains = this.joueurs.map((j) => j.main.length)
    return mains.indexOf(Math.min(...mains))
  }

  private gagne(i: number) {
    const j = this.joueurs[i]
    const pts = this.joueurs.reduce((s, x) => s + (x === j ? 0 : x.main.reduce((a, c) => a + points(c, this.jeu), 0)), 0)
    j.gagnees++
    j.points += pts
    this.gagnant = i
    this.phase = 'manche'
    this.gel = GEL.manche
    this.evenements.push({ k: 'manche', i, points: pts })
  }

  // ───────────── Ordres ─────────────

  /** Joue l'ordre du joueur `i` ; faux s'il n'est pas permis maintenant. */
  acte(i: number, a: CartesActe): boolean {
    const j = this.joueurs[i]
    if (!j || this.phase !== 'jeu') return false
    if (a.k === 'derniere') {
      if (j.derniere !== 'adire') return false
      j.derniere = 'dite'
      j.annonces++
      this.evenements.push({ k: 'derniere', i })
      return true
    }
    if (a.k === 'oubli') {
      if (a.cible === i || !this.oublis().includes(a.cible)) return false
      this.joueurs[a.cible].derniere = null
      const n = this.tire(a.cible, 2)
      j.donnees += n
      this.evenements.push({ k: 'oubli', i: a.cible, par: i }, { k: 'pioche', i: a.cible, n, raison: 'oubli' })
      this.gel = Math.max(this.gel, GEL.effet)
      return true
    }
    if (i !== this.tour || this.gel > 0) return false
    if (a.k === 'piocher') {
      if (a.coup !== this.coup || this.piochee !== null) return false
      this.pioches(i, this.cumul ? 'cumul' : 'choix')
      return true
    }
    if (a.k === 'garder') {
      if (a.coup !== this.coup || this.piochee === null) return false
      this.suivant()
      return true
    }
    return a.k === 'jouer' && this.pose(i, a.id, a.c)
  }

  private teintes(): readonly Teinte[] {
    return this.jeu === 'rush' ? ['rouge', 'jaune', 'vert', 'bleu'] : ['pique', 'coeur', 'carreau', 'trefle']
  }

  private pose(i: number, id: number, choix?: Teinte) {
    const j = this.joueurs[i]
    const carte = j.main.find((c) => c.id === id)
    if (!carte || !this.jouable(carte)) return false
    const e = this.effet(carte)
    if (e.libre && !this.teintes().includes(choix as Teinte)) return false
    j.main.splice(j.main.indexOf(carte), 1)
    j.posees++
    this.defausse.push(carte)
    this.teinte = e.libre ? choix! : carte.c!
    this.vides = 0
    this.gel = Object.keys(e).length ? GEL.effet : GEL.carte
    this.evenements.push({ k: 'joue', i, carte, teinte: this.teinte })

    if (!j.main.length) {
      this.gagne(i)
      return true
    }
    if (j.main.length === 1) {
      j.derniere = this.oubliPuni ? 'adire' : 'dite'
      j.depuis = this.t + this.gel
      if (!this.oubliPuni) this.evenements.push({ k: 'derniere', i })
    }

    if (e.ajoute) {
      const renvoi = this.cumul > 0
      this.cumul += e.ajoute
      this.fort = e.ajoute === 4
      j.donnees += e.ajoute
      this.evenements.push({ k: 'cumul', i, n: this.cumul, renvoi })
      this.suivant()
    } else if (e.inverse) {
      this.sens = this.sens === 1 ? -1 : 1
      this.evenements.push({ k: 'sens' })
      if (this.n === 2) this.rejoue(i)
      else this.suivant()
    } else if (e.saute) {
      this.evenements.push({ k: 'saute', i: this.apres(i) })
      this.suivant(2)
    } else if (e.rejoue) this.rejoue(i)
    else this.suivant()
    return true
  }
  private rejoue(i: number) {
    this.evenements.push({ k: 'rejoue', i })
    this.suivant(0)
  }

  // ───────────── Vues ─────────────

  etat(slots: number[]): DefausseEtat {
    const oublis = this.oublis()
    const fin = this.jeu === 'rush' ? this.reglages.rushFin : this.reglages.huitFin
    return {
      jeu: this.jeu,
      phase: this.phase,
      manche: this.manche,
      manches: fin === 200 ? null : fin,
      tour: slots[this.tour],
      coup: this.coup,
      chrono: Math.max(0, Math.ceil(this.chrono)),
      gel: this.gel > 0,
      sens: this.sens,
      dessus: this.dessus,
      teinte: this.teinte,
      cumul: this.cumul,
      pioche: this.pioche.length,
      gagnant: this.gagnant === null ? null : slots[this.gagnant],
      joueurs: this.joueurs.map((j, i) => ({ slot: slots[i], n: j.main.length, derniere: j.derniere === 'dite' ? 'dite' : oublis.includes(i) ? 'oubli' : null, gagnees: j.gagnees, points: j.points })),
    }
  }

  main(i: number, slot: number): CartesMain {
    const j = this.joueurs[i]
    return { slot, cartes: j.main, jouables: this.jouables(i).map((c) => c.id), piochee: this.tour === i ? this.piochee : null, adire: j.derniere === 'adire' }
  }
}
