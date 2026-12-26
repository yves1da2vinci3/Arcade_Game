import { CHARACTERS } from '../../../game/boxe/characters'
import type { RoomView } from '../../../net/bus'
import type { PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { classement, MobilePodiumCadre } from '../commun/MobilePodiumCadre'

/** Fin de partie de Boxe Royale sur le téléphone. */
export function MobilePodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = classement(view.result, player)
  if (!r) return <PadMessage title="Résultats…" color={player.color} />
  const { me, cadre } = r
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      {...cadre}
      char={CHARACTERS[me.char].name}
      stats={[
        [me.wins, 'manches'],
        [me.dealt, 'dégâts'],
        [me.kos, 'K.O.'],
        [me.blocked, 'bloqués'],
      ]}
    />
  )
}
