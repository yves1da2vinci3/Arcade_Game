import { Brain, Footprints, LampCeiling, Swords, Volleyball } from 'lucide-react'
import type { GameMode } from '../net/protocol'

/** Icône d'un jeu d'Arcade Party (cartes du salon). */
export function GameIcon({ id, size = 24 }: { id: GameMode; size?: number }) {
  const Icon = id === 'quiz' ? Brain : id === 'dodge' ? Volleyball : id === 'chase' ? Footprints : id === 'relais' ? LampCeiling : Swords
  return <Icon size={size} />
}
