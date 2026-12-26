import { useEffect } from 'react'
import type { RoomView } from '../../../net/bus'
import { launcherOf } from '../../../game/dodge/launchers'
import { DODGE } from '../../../game/dodge/config'
import { LauncherPortrait3D } from '../../../three/dodge/LauncherPortrait3D'
import { music } from '../../../audio/music'
import { marchePortrait, TvMarche, TvPodiumClassement } from '../commun/TvPodiumCadre'
import ecran from '../commun/Ecran.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Podium de Dodgeball Royale. */
export function TvDodgePodium({ view }: { view: RoomView }) {
  useEffect(() => {
    music.play('victory')
  }, [])
  return (
    <TvPodiumClassement
      view={view}
      result={view.dodgeResult}
      dots={ecran.bgDots}
      canvas={<PortraitCanvas front />}
      kicker="Dodgeball Royale • Fin de partie"
      wins="remporte la partie !"
      color="#3fc8ff"
      step={(e) => {
        const l = launcherOf(e.launcher)
        return (
          <TvMarche
            key={e.slot}
            e={e}
            accent={l.accent}
            sub={l.name}
            dots={{ total: DODGE.roundsToWin, on: e.wins }}
            portrait={<LauncherPortrait3D id={e.launcher} className={marchePortrait} iconSize={40} seed={e.slot} mood={e.rank === 1 ? 'win' : 'rest'} ball={view.dodge.ball} />}
          />
        )
      }}
      note={(e) => <small> · {launcherOf(e.launcher).name}</small>}
      columns={[
        ['Manches', (e) => e.wins],
        ['Éliminés', (e) => e.outs],
        [
          'Touchés',
          (e) => (
            <>
              {e.hits}
              <small> / {e.throws}</small>
            </>
          ),
        ],
        ['Attrapes', (e) => e.catches],
      ]}
    />
  )
}
