import { LAUNCHERS } from '../../../game/dodge/launchers'
import { LAUNCHER_IDS } from '../../../game/dodge/types'
import { LauncherPortrait3D } from '../../../three/dodge/LauncherPortrait3D'
import type { RoomView } from '../../../net/bus'
import type { PadPlayer } from '../useController'
import { MobilePersoSelect } from '../commun/MobilePersoSelect'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Choix du lanceur de Dodgeball Royale sur le téléphone. */
export function MobileDodgeSelect({ view, player }: { view: RoomView; player: PadPlayer }) {
  return (
    <MobilePersoSelect
      view={view}
      player={player}
      ids={LAUNCHER_IDS}
      persos={LAUNCHERS}
      pick={(launcher, locked) => ({ t: 'dodge:pick', p: player.slot, launcher, locked })}
      read={(m) => (m.t === 'dodge:select' ? { timeLeft: m.timeLeft, picks: m.picks.map((p) => ({ ...p, id: p.launcher })) } : null)}
      canvas={<PortraitCanvas front />}
      portrait={(id, p) => <LauncherPortrait3D id={id} {...p} iconSize={44} ball={view.dodge.ball} />}
      bars={(id) => [
        { label: 'Puissance', value: LAUNCHERS[id].power, color: LAUNCHERS[id].accent },
        { label: 'Vitesse', value: LAUNCHERS[id].speed },
      ]}
    />
  )
}
