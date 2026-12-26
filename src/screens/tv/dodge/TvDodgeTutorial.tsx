import { Flame, Hand, HandMetal, Move, Skull, Timer, Trophy, Volleyball } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { TvTutoExpress, type CarteTuto } from '../commun/TvTutoExpress'

const CARDS: CarteTuto[] = [
  { Icon: Trophy, color: '#f7c548', title: '1. La balle d’or', text: 'Elle seule enlève une vie. Au départ, elle est au centre : qui la tient devient la cible.' },
  { Icon: Volleyball, color: '#ff9a2e', title: '2. Les autres balles', text: 'Elles sonnent un instant et font lâcher la balle : parfait pour faire tomber l’or.' },
  { Icon: Move, color: '#6ccff0', title: '3. Bouger et esquiver', text: 'Glissez le pouce gauche pour courir. Dashez dans un adversaire pour le faucher.' },
  { Icon: Flame, color: '#f4a6a6', title: '4. Lancer ou frapper du pied', text: 'Lancer : appui court, tir rapide ; maintenu, Super-Tir. Pied : plus lent, plus fort ; maintenu, retourné.' },
  { Icon: Hand, color: '#6fd8a0', title: '5. Attraper au vol', text: 'Mains vides, au bon moment : le lanceur est sonné. Si c’est l’or, il perd une vie !' },
  { Icon: HandMetal, color: '#ff8fb1', title: '6. Arracher', text: 'Maintenez Attraper collé à un porteur, puis tapez LUTTE ! Le plus rapide garde la balle.' },
  { Icon: Timer, color: '#ffc53d', title: '7. Chasse à l’or', text: 'À 40 s de la fin, les balles normales disparaissent. Il ne reste que la balle d’or.' },
  { Icon: Skull, color: '#c9a7ff', title: '8. Éliminé ? Jouez encore', text: 'Lâchez une balle sur le terrain, ou brouillez le joystick d’un joueur.' },
]

/** Tutoriel express de Dodgeball Royale : 8 cartes, « Coup d'envoi » dans 9 s. */
export function TvDodgeTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  return <TvTutoExpress icon={<Volleyball size={36} />} kicker="Tutoriel express • Balle au prisonnier" title="Dodgeball Royale" start="Coup d’envoi" seconds={9} cards={CARDS} roster={roster} onDone={onDone} />
}
