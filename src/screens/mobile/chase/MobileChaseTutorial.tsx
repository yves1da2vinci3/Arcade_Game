import { ArrowDownToLine, ArrowUpFromLine, Footprints, Move, RefreshCcw, Zap } from 'lucide-react'
import type { PadPlayer } from '../useController'
import { MobileTutoExpress, type LigneTuto } from '../commun/MobileTutoExpress'

const ROWS: LigneTuto[] = [
  { Icon: Footprints, color: '#FF2A4B', title: 'Chat ou Souris', text: 'Chat : touchez la Souris · Souris : tenez 20 s' },
  { Icon: Move, color: '#6ccff0', title: 'Courir', text: 'Pouce gauche · sprint en ligne droite · obstacles et grimpe : tout seuls' },
  { Icon: ArrowUpFromLine, color: '#ffd21f', title: 'Sauter', text: 'D’une plateforme à l’autre · corde et barres : balancement' },
  { Icon: ArrowDownToLine, color: '#6fd8a0', title: 'Glisser', text: 'Glissade boost : on ressort en sprint' },
  { Icon: Zap, color: '#ff8fb1', title: 'Gros bouton', text: 'Près d’un objet : son action · sinon fente (Chat) ou esquive (Souris)' },
  { Icon: RefreshCcw, color: '#b79bff', title: 'Inversion', text: '3 points gagnent · hors duel : pronostic et encouragements' },
]

/** Prise en main de Chat & Souris, pendant le tutoriel de la TV. */
export function MobileChaseTutorial({ player }: { player: PadPlayer }) {
  return <MobileTutoExpress player={player} seconds={6} start="Départ" place="l’arène" rows={ROWS} />
}
