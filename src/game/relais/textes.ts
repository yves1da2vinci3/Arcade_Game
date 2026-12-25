/** Noms et couleurs du Relais des Lanternes, communs à la TV et aux téléphones. */
import type { RelaisMap, Role, Team, TrapId } from './types'

export const TEAM_NAME: Record<Team, string> = { A: 'Équipe Braise', B: 'Équipe Azur' }
export const TEAM_COLOR = { A: '#ff8a3d', B: '#4fc3ff' } as const
export const ROLE_NAME: Record<Role, string> = { sauteur: 'Sauteur', ancre: 'Ancre' }
export const TRAP_INFO: Record<TrapId, { name: string; text: string }> = {
  vent: { name: 'Rafale', text: 'Repousse au-dessus du vide' },
  bloc: { name: 'Bloc fuyant', text: 'Un appui se retire' },
  panneau: { name: 'Volet', text: 'Le passage se ferme' },
}
/** Maps : nom et image (vraie capture du jeu). */
export const MAP_INFO: Record<RelaisMap, { name: string; image: string }> = {
  crepuscule: { name: 'Crépuscule', image: '/lobby/relais.jpg' },
  neige: { name: 'Toits enneigés', image: '/lobby/relais-neige.jpg' },
  bains: { name: 'Bains de pierre', image: '/lobby/relais-bains.jpg' },
  canyon: { name: 'Canyon de bambous', image: '/lobby/relais-canyon.jpg' },
}
