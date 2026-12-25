/** Noms et couleurs du Relais des Lanternes, communs à la TV et aux téléphones. */
import type { Role, Team, TrapId } from './types'

export const TEAM_NAME: Record<Team, string> = { A: 'Équipe Braise', B: 'Équipe Azur' }
export const TEAM_COLOR = { A: '#ff8a3d', B: '#4fc3ff' } as const
export const ROLE_NAME: Record<Role, string> = { sauteur: 'Sauteur', ancre: 'Ancre' }
export const TRAP_INFO: Record<TrapId, { name: string; text: string }> = {
  vent: { name: 'Rafale', text: 'Repousse au-dessus du vide' },
  bloc: { name: 'Bloc fuyant', text: 'Un appui se retire' },
  panneau: { name: 'Volet', text: 'Le passage se ferme' },
}
