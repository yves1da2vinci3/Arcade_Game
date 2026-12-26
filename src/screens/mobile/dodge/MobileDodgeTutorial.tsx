import { Flame, Hand, HandMetal, Move, Skull, Timer, Trophy, Volleyball } from 'lucide-react'
import type { PadPlayer } from '../useController'
import { MobileTutoExpress, type LigneTuto } from '../commun/MobileTutoExpress'

const ROWS: LigneTuto[] = [
  { Icon: Trophy, color: '#f7c548', title: 'Balle d’or', text: 'La seule qui enlève une vie' },
  { Icon: Volleyball, color: '#ff9a2e', title: 'Autres balles', text: 'Elles sonnent et font lâcher la balle' },
  { Icon: Move, color: '#6ccff0', title: 'Bouger + Dash', text: 'Pouce gauche · dash dans un adversaire : fauché' },
  { Icon: Flame, color: '#f4a6a6', title: 'Lancer ou frapper du pied', text: 'Lancer : court = rapide · maintenir = Super-Tir · Pied : plus fort · maintenir = retourné' },
  { Icon: Hand, color: '#6fd8a0', title: 'Attraper au vol', text: 'Mains vides : le lanceur est sonné' },
  { Icon: HandMetal, color: '#ff8fb1', title: 'Arracher', text: 'Maintenir Attraper près d’un porteur, puis taper' },
  { Icon: Timer, color: '#ffc53d', title: 'Chasse à l’or', text: 'À 40 s de la fin : plus que la balle d’or' },
  { Icon: Skull, color: '#c9a7ff', title: 'Éliminé ?', text: 'Lâchez une balle ou brouillez un joueur' },
]

/** Prise en main de Dodgeball Royale, pendant le tutoriel de la TV. */
export function MobileDodgeTutorial({ player }: { player: PadPlayer }) {
  return <MobileTutoExpress player={player} seconds={9} start="Coup d’envoi" place="le terrain" rows={ROWS} />
}
