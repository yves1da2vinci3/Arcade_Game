import { CHASE_CHARS } from '../../../game/chase/chars'
import { CHASE_CHAR_IDS } from '../../../game/chase/types'
import { ChasePortrait3D } from '../../../three/chase/ChasePortrait3D'
import type { RoomView } from '../../../net/bus'
import type { PadPlayer } from '../useController'
import { MobilePersoSelect } from '../commun/MobilePersoSelect'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Choix du coureur de Chat & Souris sur le téléphone. */
export function MobileChaseSelect({ view, player }: { view: RoomView; player: PadPlayer }) {
  return (
    <MobilePersoSelect
      view={view}
      player={player}
      ids={CHASE_CHAR_IDS}
      persos={CHASE_CHARS}
      pick={(char, locked) => ({ t: 'chase:pick', p: player.slot, char, locked })}
      read={(m) => (m.t === 'chase:select' ? { timeLeft: m.timeLeft, picks: m.picks.map((p) => ({ ...p, id: p.char })) } : null)}
      canvas={<PortraitCanvas front />}
      portrait={(id, p) => <ChasePortrait3D id={id} {...p} />}
    />
  )
}
