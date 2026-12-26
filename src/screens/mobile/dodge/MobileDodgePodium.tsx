import { launcherOf } from '../../../game/dodge/launchers'
import type { RoomView } from '../../../net/bus'
import type { PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { classement, MobilePodiumCadre } from '../commun/MobilePodiumCadre'

/** Fin de partie de Dodgeball Royale sur le téléphone. */
export function MobileDodgePodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = classement(view.dodgeResult, player)
  if (!r) return <PadMessage title="Résultats…" color={player.color} />
  const { me, cadre } = r
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      {...cadre}
      char={launcherOf(me.launcher).name}
      stats={[
        [me.wins, 'manches'],
        [me.outs, 'éliminés'],
        [`${me.hits}/${me.throws}`, 'touchés'],
        [me.catches, 'attrapes'],
      ]}
    />
  )
}
