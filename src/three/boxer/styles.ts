/**
 * Styles de combat : garde, appuis, rebond et marche propres à chaque perso.
 * Utilisés partout où le boxeur est en garde : ring, portraits du choix des persos, galerie.
 *
 * Garde « orthodoxe » : pied et bras gauches devant. Le bassin se met de profil (`blade`),
 * le buste se redresse en partie et la tête reste face à l'adversaire.
 */
import type { CharacterId } from '../../game/characters'
import type { StrikeId } from '../../game/config'
import type { Side } from '../../game/sim'
import type { ArmPose, LegPose } from './moves'

/** Action d'attente des portraits (écran de choix) : coup léger, uppercut ou coup du clip. */
export interface IdleAction {
  act: 'jab' | 'uppercut' | StrikeId
  side: Side
}

export interface FightStyle {
  /** Bras avant (gauche) et arrière (droit) en garde. */
  lead: ArmPose
  rear: ArmPose
  /** Bouton Garde maintenu : les deux bras. */
  block: ArmPose
  /** Appuis : jambe avant (gauche) et arrière (droite). Les pieds restent ancrés au sol. */
  legLead: LegPose
  legRear: LegPose
  /** Profil du bassin (radians, positif = épaule gauche vers l'avant). */
  blade: number
  /** Inclinaison du buste vers l'avant, voûte de la poitrine, menton rentré. */
  lean: number
  chest: number
  headX: number
  /** Abaissement du bassin (genoux fléchis). */
  crouch: number
  /** Rebond : fréquence (rad/s), amplitude verticale, balancement latéral du bassin. */
  bounce: { freq: number; amp: number; sway: number }
  /** Marche : cadence et amplitude du pas. */
  walk: { freq: number; stride: number }
  /** Enchaînements typiques du style, joués au hasard par les portraits du choix des persos. */
  idle: IdleAction[][]
}

export const STYLES: Record<CharacterId, FightStyle> = {
  // Boxe anglaise, poids lourd : accroupi, coudes serrés au corps, menton rentré, épaules roulées.
  titan: {
    lead: { sx: -1.02, inw: 0.38, ex: -2.2, wx: 0.15 },
    rear: { sx: -0.78, inw: 0.5, ex: -2.5, wx: 0.2 },
    block: { sx: -1.22, inw: 0.62, ex: -2.55, wx: 0.1 },
    legLead: { hx: -0.24, hz: 0.07, knee: 0.42, plant: 1 },
    legRear: { hx: 0.2, hz: 0.07, knee: 0.42, ank: 0.15, plant: 1 },
    blade: 0.38,
    lean: 0.2,
    chest: 0.14,
    headX: 0.24,
    crouch: -0.07,
    bounce: { freq: 4.2, amp: 0.022, sway: 0.035 },
    walk: { freq: 9, stride: 0.5 },
    idle: [
      [{ act: 'jab', side: 'L' }, { act: 'jab', side: 'R' }],
      [{ act: 'jab', side: 'L' }, { act: 'uppercut', side: 'R' }],
      [{ act: 'jab', side: 'L' }],
    ],
  },
  // Taekwondo : de profil, mains basses, poids sur la jambe arrière, rebonds hauts et élastiques.
  nova: {
    lead: { sx: -0.55, inw: 0.18, ex: -1.45, wx: -0.1 },
    rear: { sx: -0.62, inw: 0.48, ex: -2.15, wx: 0.1 },
    block: { sx: -1.25, inw: 0.6, ex: -2.4 },
    legLead: { hx: -0.3, hz: 0.02, knee: 0.2, ank: 0.25, plant: 1 },
    legRear: { hx: 0.24, hz: 0.05, knee: 0.4, ank: 0.2, plant: 1 },
    blade: 1.05,
    lean: -0.02,
    chest: -0.03,
    headX: 0.05,
    crouch: -0.03,
    bounce: { freq: 6.6, amp: 0.06, sway: 0 },
    walk: { freq: 12, stride: 0.6 },
    idle: [
      [{ act: 'frontKick', side: 'R' }],
      [{ act: 'jab', side: 'L' }, { act: 'highKick', side: 'R' }],
    ],
  },
  // Kickboxing : garde haute, gants aux tempes, profil léger, sautillement rapide sur l'avant du pied.
  flash: {
    lead: { sx: -1.38, inw: 0.34, ex: -2.2, wx: 0.1 },
    rear: { sx: -1.2, inw: 0.46, ex: -2.42, wx: 0.15 },
    block: { sx: -1.3, inw: 0.64, ex: -2.6 },
    legLead: { hx: -0.2, hz: 0.04, knee: 0.26, ank: 0.2, plant: 1 },
    legRear: { hx: 0.2, hz: 0.05, knee: 0.3, ank: 0.3, plant: 1 },
    blade: 0.5,
    lean: 0.1,
    chest: 0.04,
    headX: 0.12,
    crouch: -0.03,
    bounce: { freq: 8.6, amp: 0.04, sway: 0.01 },
    walk: { freq: 13, stride: 0.55 },
    idle: [
      [{ act: 'jab', side: 'L' }, { act: 'jab', side: 'L' }, { act: 'jab', side: 'R' }],
      [{ act: 'jab', side: 'L' }, { act: 'jab', side: 'R' }, { act: 'frontKick', side: 'R' }],
    ],
  },
  // Muay-thaï : presque de face, droite et haute, garde longue, jambe avant légère (talon levé),
  // balancement rythmé d'un côté à l'autre plutôt que des rebonds.
  kobra: {
    lead: { sx: -1.12, inw: 0.3, ex: -1.5, wx: -0.25 },
    rear: { sx: -0.98, inw: 0.44, ex: -1.85, wx: -0.1 },
    block: { sx: -1.38, inw: 0.64, ex: -2.5 },
    legLead: { hx: -0.14, hz: 0.03, knee: 0.24, ank: 0.55, plant: 1 },
    legRear: { hx: 0.12, hz: 0.06, knee: 0.2, plant: 1 },
    blade: 0.16,
    lean: 0,
    chest: -0.05,
    headX: 0.08,
    crouch: -0.01,
    bounce: { freq: 2.3, amp: 0.014, sway: 0.06 },
    walk: { freq: 9.5, stride: 0.45 },
    idle: [
      [{ act: 'elbow', side: 'R' }],
      [{ act: 'frontKick', side: 'L' }],
      [{ act: 'jab', side: 'L' }, { act: 'elbow', side: 'R' }],
    ],
  },
}
