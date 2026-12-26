import { Footprints } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { CHASE_CHARS } from '../../../game/chase/chars'
import { CHASE_CHAR_IDS, type ChaseCharId } from '../../../game/chase/types'
import { ChasePortrait3D } from '../../../three/chase/ChasePortrait3D'
import { TvPersoSelect } from '../commun/TvPersoSelect'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

interface Props {
  roster: RosterEntry[]
  /** Persos de la partie précédente (« Rejouer »). */
  initial?: (ChaseCharId | undefined)[]
  onDone: (chars: ChaseCharId[]) => void
}

/** Choix du perso de Chat & Souris. */
export function TvChaseSelect({ roster, initial, onDone }: Props) {
  return (
    <TvPersoSelect
      icon={<Footprints size={36} />}
      kicker="Chat & Souris • Préparation"
      title="Choisissez votre Coureur"
      roster={roster}
      ids={CHASE_CHAR_IDS}
      persos={CHASE_CHARS}
      initial={initial}
      read={(m) => (m.t === 'chase:pick' ? { p: m.p, id: m.char, locked: m.locked } : null)}
      state={(picks, timeLeft, done) => ({ t: 'chase:select', picks: picks.map(({ slot, id, locked }) => ({ slot, char: id, locked })), timeLeft, done })}
      canvas={<PortraitCanvas front />}
      portrait={(id, p) => <ChasePortrait3D id={id} {...p} />}
      onDone={onDone}
    />
  )
}
