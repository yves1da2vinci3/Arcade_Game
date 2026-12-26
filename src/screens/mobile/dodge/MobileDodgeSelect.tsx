import { LAUNCHERS } from '../../../game/dodge/launchers'
import { LAUNCHER_IDS, type BallId } from '../../../game/dodge/types'
import { LauncherPortrait3D } from '../../../three/dodge/LauncherPortrait3D'
import type { PadPlayer } from '../useController'
import { MobilePersoSelect } from '../commun/MobilePersoSelect'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Choix du lanceur de Dodgeball Royale sur le téléphone. */
export function MobileDodgeSelect({ player, ball }: { player: PadPlayer; ball: BallId }) {
  return (
    <MobilePersoSelect
      player={player}
      ids={LAUNCHER_IDS}
      persos={LAUNCHERS}
      pick={(launcher, locked) => ({ t: 'dodge:pick', p: player.slot, launcher, locked })}
      read={(m) => (m.t === 'dodge:select' ? { timeLeft: m.timeLeft, picks: m.picks.map((p) => ({ ...p, id: p.launcher })) } : null)}
      canvas={<PortraitCanvas front />}
      portrait={(id, p) => <LauncherPortrait3D id={id} {...p} iconSize={44} ball={ball} />}
      bars={(id) => [
        { label: 'Puissance', value: LAUNCHERS[id].power, color: LAUNCHERS[id].accent },
        { label: 'Vitesse', value: LAUNCHERS[id].speed },
      ]}
    />
  )
}
