import { ArrowDownToLine, ArrowUpFromLine, Footprints, Move, RefreshCcw, Swords, Zap } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { TvTutoExpress, type CarteTuto } from '../commun/TvTutoExpress'

const CARDS: CarteTuto[] = [
  { Icon: Footprints, color: '#FF2A4B', title: '1. Chat ou Souris', text: 'Manches de 20 s. Le Chat (rouge) doit toucher la Souris (cyan). Capture : +1 Chat. Temps écoulé : +1 Souris.' },
  { Icon: Move, color: '#6ccff0', title: '2. Courir', text: 'Pouce gauche pour courir, sprint après 0,8 s. Blocs, murs, barres basses et plateformes : courez dessus, le perso franchit et grimpe tout seul.' },
  { Icon: ArrowUpFromLine, color: '#ffd21f', title: '3. Sauter', text: 'Sautez d’une plateforme à l’autre. Sous la corde ou une barre de fer : accroche, balancement, envol.' },
  { Icon: ArrowDownToLine, color: '#6fd8a0', title: '4. Glisser', text: 'Glissade boost : vous ressortez en plein sprint. Petite recharge entre deux glissades.' },
  { Icon: Zap, color: '#ff8fb1', title: '5. Bouton d’action', text: 'Près d’un objet : son action (franchir, course murale…). Sinon, Chat : fente de 1,5 m (ratée : trébuche) ; Souris : esquive, du côté visé au joystick.' },
  { Icon: RefreshCcw, color: '#b79bff', title: '6. Inversion', text: 'Les rôles s’inversent à chaque manche. Premier à 3 points gagne le duel. À plus de 2 : tournoi. En attendant votre duel, pronostiquez et encouragez !' },
]

/** Tutoriel express de Chat & Souris : 6 cartes, départ dans 6 s. */
export function TvChaseTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  return <TvTutoExpress icon={<Swords size={36} />} kicker="Tutoriel express • Course-poursuite" title="Chat & Souris" start="Départ" seconds={6} cards={CARDS} roster={roster} onDone={onDone} />
}
