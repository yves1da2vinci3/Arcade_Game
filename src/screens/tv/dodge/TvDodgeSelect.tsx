import { Volleyball } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { LAUNCHERS } from '../../../game/dodge/launchers'
import { LAUNCHER_IDS, type BallId, type LauncherId } from '../../../game/dodge/types'
import { LauncherPortrait3D } from '../../../three/dodge/LauncherPortrait3D'
import { TvPersoSelect } from '../commun/TvPersoSelect'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

interface Props {
  roster: RosterEntry[]
  /** Balle de la partie : chaque lanceur fait son geste avec elle. */
  ball: BallId
  /** Lanceurs de la partie précédente (« Rejouer »). */
  initial?: (LauncherId | undefined)[]
  onDone: (launchers: LauncherId[]) => void
}

/** Choix du lanceur de Dodgeball Royale. */
export function TvDodgeSelect({ roster, ball, initial, onDone }: Props) {
  return (
    <TvPersoSelect
      icon={<Volleyball size={36} />}
      kicker="Dodgeball Royale • Préparation"
      title="Choisissez votre Lanceur"
      roster={roster}
      ids={LAUNCHER_IDS}
      persos={LAUNCHERS}
      initial={initial}
      read={(m) => (m.t === 'dodge:pick' ? { p: m.p, id: m.launcher, locked: m.locked } : null)}
      state={(picks, timeLeft, done) => ({ t: 'dodge:select', picks: picks.map(({ slot, id, locked }) => ({ slot, launcher: id, locked })), timeLeft, done })}
      canvas={<PortraitCanvas front />}
      portrait={(id, p) => <LauncherPortrait3D id={id} {...p} iconSize={roster.length > 4 ? 44 : 60} ball={ball} />}
      bars={(id) => [
        { label: 'Puissance', value: LAUNCHERS[id].power, color: LAUNCHERS[id].accent },
        { label: 'Vitesse', value: LAUNCHERS[id].speed, color: 'var(--stamina)' },
      ]}
      onDone={onDone}
    />
  )
}
