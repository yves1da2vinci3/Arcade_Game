/**
 * Moteur du Kem's : deux équipes de deux, échanges en temps réel avec les quatre cartes du centre, annonces.
 * Sans affichage ; le temps avance par `avance(dt)` et la TV joue les `evenements`.
 */
import { melange, paquet52, type Rng } from './paquets'
import { GESTES, KEMS_JOUEURS, type AnnonceKems, type Carte, type CartesActe, type CartesMain, type CartesSettings, type Equipe, type Geste, type KemsEtat } from './types'

export type KemsEvent =
  | { k: 'distribue' }
  /** `pose` part de la main de `i` vers la place `ou` du centre, `prise` fait le chemin inverse. */
  | { k: 'echange'; i: number; ou: number; pose: Carte; prise: Carte }
  /** Un autre a pris la carte avant. */
  | { k: 'tard'; i: number }
  | { k: 'renouvelle'; vote: boolean }
  | { k: 'vote'; i: number }
  | { k: 'geste'; i: number; geste: Geste }
  /** `mains` : joueurs dont les cartes sont montrées pour vérifier. */
  | { k: 'annonce'; i: number; quoi: AnnonceKems; cible: number | null; vrai: boolean; equipe: Equipe; points: number; mains: number[] }
  | { k: 'manche'; equipe: Equipe | null }
  | { k: 'fini' }

/** Sans échange pendant ce temps, le centre est renouvelé (s). */
export const INACTIF = 6
export const GEL_KEMS = { distribution: 3, renouvelle: 0.9, annonce: 5.2, contreRate: 3, manche: 3.4 }

const autre = (e: Equipe): Equipe => (e === 'A' ? 'B' : 'A')
const carre = (m: Carte[]) => m.length === 4 && m.every((c) => c.v === m[0].v)

export class Kems {
  mains: Carte[][] = []
  centre: Carte[] = []
  pioche: Carte[] = []
  score: Record<Equipe, number> = { A: 0, B: 0 }
  phase: KemsEtat['phase'] = 'distribution'
  manche = 0
  chrono = 0
  gel = 0
  t = 0
  calme = 0
  votes = new Set<number>()
  /** Cartes déjà vues dans ce centre : les y remettre ne le rend pas vivant, sinon un joueur qui échange sans arrêt le bloquerait. */
  private vues = new Set<number>()
  bloque = new Set<Equipe>()
  evenements: KemsEvent[] = []
  stats = Array.from({ length: KEMS_JOUEURS }, () => ({ echanges: 0, annonces: 0, contres: 0, rates: 0 }))
  /** Signe convenu de chaque joueur : ce que son équipier doit guetter. */
  signes: Geste[] = []
  /** Dernière fois qu'un joueur a fait son vrai signe (s). */
  signeA: (number | null)[] = []
  private suite: 'echange' | 'manche' = 'manche'

  constructor(
    readonly equipes: Equipe[],
    readonly reglages: CartesSettings,
    private rng: Rng = Math.random,
  ) {
    this.distribue()
  }

  equipier(i: number) {
    return this.equipes.findIndex((e, k) => k !== i && e === this.equipes[i])
  }
  carre(i: number) {
    return carre(this.mains[i])
  }
  private double(e: Equipe) {
    return this.equipes.every((x, i) => x !== e || this.carre(i))
  }

  private distribue() {
    this.manche++
    const cartes = melange(paquet52(), this.rng)
    this.mains = this.equipes.map(() => cartes.splice(0, 4))
    this.centre = cartes.splice(0, 4)
    this.pioche = cartes
    this.votes.clear()
    this.vues.clear()
    this.bloque.clear()
    this.signes = this.equipes.map(() => GESTES[Math.floor(this.rng() * GESTES.length)])
    this.signeA = this.equipes.map(() => null)
    this.phase = 'distribution'
    this.gel = GEL_KEMS.distribution
    this.calme = 0
    this.chrono = this.reglages.kemsRythme
    this.evenements.push({ k: 'distribue' })
  }

  avance(dt: number) {
    this.t += dt
    if (this.phase === 'fini') return
    if (this.gel > 0) {
      this.gel -= dt
      if (this.gel > 0) return
      if (this.phase === 'distribution' || (this.phase === 'annonce' && this.suite === 'echange')) this.phase = 'echange'
      else if (this.phase === 'annonce') this.fin(this.gagnante)
      else if (this.phase === 'manche') {
        if (Math.max(this.score.A, this.score.B) >= this.reglages.kemsScore) {
          this.phase = 'fini'
          this.evenements.push({ k: 'fini' })
        } else this.distribue()
      }
      return
    }
    if (this.reglages.kemsRythme) {
      this.chrono -= dt
      if (this.chrono <= 0) return this.fin(null)
    }
    this.calme += dt
    if (this.calme >= INACTIF) this.renouvelle(false)
  }

  private gagnante: Equipe | null = null
  private fin(equipe: Equipe | null) {
    this.phase = 'manche'
    this.gel = GEL_KEMS.manche
    this.evenements.push({ k: 'manche', equipe })
  }

  private renouvelle(vote: boolean) {
    this.vues.clear()
    // Les anciennes repassent sous la pioche : un carré reste toujours possible
    this.pioche = [...melange(this.centre, this.rng), ...this.pioche]
    this.centre = Array.from({ length: 4 }, () => this.pioche.pop()!)
    this.votes.clear()
    this.calme = 0
    this.gel = GEL_KEMS.renouvelle
    this.evenements.push({ k: 'renouvelle', vote })
  }

  /** Fait un geste de la mascotte : le vrai signe, ou un leurre. */
  geste(i: number, vrai: boolean) {
    if (this.phase !== 'echange') return
    const leurres = GESTES.filter((g) => g !== this.signes[i])
    if (vrai) this.signeA[i] = this.t
    this.evenements.push({ k: 'geste', i, geste: vrai ? this.signes[i] : leurres[Math.floor(this.rng() * leurres.length)] })
  }

  acte(i: number, a: CartesActe): boolean {
    if (!this.mains[i] || this.phase !== 'echange') return false
    if (a.k === 'annonce') return this.annonce(i, a.quoi, a.cible)
    if (this.gel > 0) return false
    if (a.k === 'signe') {
      this.geste(i, true)
      return true
    }
    if (a.k === 'renouveler') {
      if (this.votes.has(i)) return false
      this.votes.add(i)
      this.evenements.push({ k: 'vote', i })
      if (this.votes.size > this.equipes.length / 2) this.renouvelle(true)
      return true
    }
    if (a.k !== 'echanger') return false
    const m = this.mains[i].findIndex((c) => c.id === a.main)
    const ou = this.centre.findIndex((c) => c.id === a.centre)
    if (m < 0) return false
    if (ou < 0) {
      this.evenements.push({ k: 'tard', i })
      return false
    }
    const [pose, prise] = [this.mains[i][m], this.centre[ou]]
    this.mains[i][m] = prise
    this.centre[ou] = pose
    this.stats[i].echanges++
    this.vues.add(prise.id)
    if (!this.vues.has(pose.id)) {
      this.vues.add(pose.id)
      this.calme = 0
      this.votes.clear()
    }
    // Le carré est cassé : l'ancien signe ne vaut plus rien
    if (!this.carre(i)) this.signeA[i] = null
    this.evenements.push({ k: 'echange', i, ou, pose, prise })
    return true
  }

  /** La première annonce arrivée verrouille la table (`phase`), les suivantes sont ignorées. */
  private annonce(i: number, quoi: AnnonceKems, cible?: number): boolean {
    const mienne = this.equipes[i]
    const eux = autre(mienne)
    const s = this.stats[i]
    let vrai: boolean
    let mains: number[]
    if (quoi === 'contre') {
      if (cible === undefined || this.equipes[cible] !== eux || this.bloque.has(mienne)) return false
      vrai = this.carre(cible) && !this.double(eux)
      mains = vrai ? [cible] : []
      if (!vrai) this.bloque.add(mienne)
    } else {
      const mate = this.equipier(i)
      vrai = quoi === 'double' ? this.double(mienne) : this.carre(mate)
      mains = quoi === 'double' ? [i, mate] : [mate]
    }
    const pts = vrai ? (quoi === 'double' ? this.reglages.kemsDouble : 1) : quoi === 'contre' ? 0 : -1
    this.score[mienne] += pts
    if (!vrai) s.rates++
    else if (quoi === 'contre') s.contres++
    else s.annonces++
    this.gagnante = vrai ? mienne : eux
    this.suite = quoi === 'contre' && !vrai ? 'echange' : 'manche'
    this.phase = 'annonce'
    this.calme = 0
    this.gel = this.suite === 'echange' ? GEL_KEMS.contreRate : GEL_KEMS.annonce
    this.evenements.push({ k: 'annonce', i, quoi, cible: quoi === 'contre' ? cible! : null, vrai, equipe: mienne, points: pts, mains })
    return true
  }

  etat(slots: number[]): KemsEtat {
    return {
      jeu: 'kems',
      phase: this.phase,
      manche: this.manche,
      centre: this.centre,
      score: this.score,
      cible: this.reglages.kemsScore,
      chrono: this.reglages.kemsRythme ? Math.max(0, Math.ceil(this.chrono)) : null,
      gel: this.gel > 0,
      votes: this.votes.size,
      bloque: [...this.bloque],
      joueurs: this.equipes.map((equipe, i) => ({ slot: slots[i], equipe })),
    }
  }

  /** `botEquipier` : l'équipier est un bot, son signe est à guetter sur la TV. */
  main(i: number, slot: number, botEquipier: boolean): CartesMain {
    return { slot, cartes: this.mains[i], carre: this.carre(i), guette: botEquipier ? this.signes[this.equipier(i)] : undefined }
  }
}
