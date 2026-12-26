import { chaseCharOf } from '../../../game/chase/chars'
import type { RoomView } from '../../../net/bus'
import type { PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { classement, MobilePodiumCadre } from '../commun/MobilePodiumCadre'

/** Fin de partie de Chat & Souris sur le téléphone. */
export function MobileChasePodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = classement(view.chaseResult, player)
  if (!r) return <PadMessage title="Résultats…" color={player.color} />
  const { me, cadre } = r
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      {...cadre}
      char={chaseCharOf(me.char).name}
      stats={[
        [me.matchWins, 'duels'],
        [me.points, 'points'],
        [me.captures, 'captures'],
        [me.escapes, 'évasions'],
      ]}
    />
  )
}
