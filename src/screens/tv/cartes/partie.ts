/** Partie de cartes en cours sur la TV : le moteur, ses bots, et ceux qui écoutent ses événements. */
import type { BotLevel } from '../../../game/config'
import { ABSENCES_MAX, PiloteDefausse, PiloteKems, type Tenus } from '../../../game/cartes/bots'
import { Defausse, type DefausseEvent } from '../../../game/cartes/defausse'
import { Kems, type KemsEvent } from '../../../game/cartes/kems'
import type { CartesActe, CartesJoueur, CartesSettings } from '../../../game/cartes/types'

/** Joueur déconnecté : son tour attend ce temps, puis un bot joue à sa place jusqu'à son retour (s). */
export const ATTENTE_RETOUR = 15

export type Evenement = DefausseEvent | KemsEvent

export class Partie {
  readonly sim: Defausse | Kems
  private pilote: PiloteDefausse | PiloteKems
  private ecoute = new Set<(e: Evenement) => void>()
  /** Depuis quand chaque joueur est coupé (s de jeu), ou null. */
  private coupe: (number | null)[]
  t = 0

  constructor(
    readonly reglages: CartesSettings,
    readonly joueurs: CartesJoueur[],
    /** Quelqu'un tient ce téléphone en ce moment. */
    private present: (i: number) => boolean,
  ) {
    if (reglages.jeu === 'kems') {
      const k = new Kems(
        joueurs.map((j) => j.equipe),
        reglages,
      )
      this.sim = k
      this.pilote = new PiloteKems(k)
    } else {
      const d = new Defausse(reglages.jeu, joueurs.length, reglages)
      this.sim = d
      this.pilote = new PiloteDefausse(d)
    }
    this.coupe = joueurs.map(() => null)
  }

  /** Niveau du bot qui joue la main `i` : un vrai bot, ou le remplaçant d'un joueur coupé ou inactif. */
  tenu(i: number): BotLevel | null {
    const j = this.joueurs[i]
    if (j.bot) return j.bot
    const c = this.coupe[i]
    if (c !== null && this.t - c > ATTENTE_RETOUR) return 'normal'
    return this.sim instanceof Defausse && this.sim.absences[i] >= ABSENCES_MAX ? 'normal' : null
  }

  avance(dt: number) {
    this.t += dt
    this.joueurs.forEach((j, i) => {
      if (j.bot || this.present(i)) this.coupe[i] = null
      else this.coupe[i] ??= this.t
    })
    const tenus: Tenus = this.joueurs.map((_, i) => this.tenu(i))
    this.sim.avance(dt)
    if (this.pilote instanceof PiloteKems) this.pilote.avance(dt, tenus)
    else this.pilote.avance(tenus)
    this.vide()
  }

  /** Ordre d'un téléphone. Un appui rend sa main au joueur qu'un bot relevait. */
  acte(i: number, a: CartesActe) {
    if (this.sim instanceof Defausse) this.sim.absences[i] = 0
    const ok = this.sim.acte(i, a)
    this.vide()
    return ok
  }

  ecouter(f: (e: Evenement) => void) {
    this.ecoute.add(f)
    return () => void this.ecoute.delete(f)
  }
  private vide() {
    for (const e of this.sim.evenements.splice(0)) this.ecoute.forEach((f) => f(e))
  }
}
