import { useEffect } from 'react'
import type { RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { ChasePortrait3D } from '../../../three/chase/ChasePortrait3D'
import { music } from '../../../audio/music'
import { marchePortrait, TvMarche, TvPodiumClassement } from '../commun/TvPodiumCadre'
import ecran from '../commun/Ecran.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Podium de Chat & Souris : classement du tournoi, ou du duel. */
export function TvChasePodium({ view }: { view: RoomView }) {
  useEffect(() => {
    music.play('victory')
  }, [])
  return (
    <TvPodiumClassement
      view={view}
      result={view.chaseResult}
      dots={ecran.bgDots}
      canvas={<PortraitCanvas front />}
      kicker="Chat & Souris • Fin de partie"
      wins="remporte la partie !"
      color="#FF2A4B"
      step={(e) => {
        const c = chaseCharOf(e.char)
        return (
          <TvMarche
            key={e.slot}
            e={e}
            accent={c.accent}
            sub={c.name}
            dots={{ total: Math.max(1, e.matchWins), on: e.matchWins }}
            portrait={<ChasePortrait3D id={e.char} className={marchePortrait} seed={e.slot} mood={e.rank === 1 ? 'win' : 'rest'} />}
          />
        )
      }}
      note={(e) => <small> · {chaseCharOf(e.char).name}</small>}
      columns={[
        ['Duels', (e) => e.matchWins],
        ['Points', (e) => e.points],
        ['Captures', (e) => e.captures],
        ['Évasions', (e) => e.escapes],
        ['Capture éclair', (e) => (e.bestCapture === null ? '—' : `${e.bestCapture.toFixed(2)} s`)],
      ]}
    />
  )
}
