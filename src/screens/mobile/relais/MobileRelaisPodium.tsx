import type { RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { TEAM_NAME } from '../../../game/relais/textes'
import type { PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { MobilePodiumCadre } from '../commun/MobilePodiumCadre'

const s = (v: number) => v.toFixed(1).replace('.', ',')

/** Fin du Relais des Lanternes sur le téléphone : résultat de l'équipe et stats du joueur. */
export function MobileRelaisPodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.relaisResult
  const me = r?.players.find((e) => e.slot === player.slot)
  if (!r || !me) return <PadMessage title="Résultats…" color={player.color} />
  const won = r.winner === me.team
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      place={won || !r.winner ? 1 : 2}
      won={won}
      lead={won ? 'Victoire !' : r.winner ? `${TEAM_NAME[r.winner]} gagne` : 'Égalité !'}
      char={`${TEAM_NAME[me.team]} · ${chaseCharOf(me.char).name}`}
      stats={[
        [s(r.total[me.team]), 's, vous'],
        [s(r.total[me.team === 'A' ? 'B' : 'A']), 's, en face'],
        [me.orbs, me.orbs > 1 ? 'orbes' : 'orbe'],
        [me.falls, me.falls > 1 ? 'chutes' : 'chute'],
      ]}
      titles={r.titles}
    />
  )
}
