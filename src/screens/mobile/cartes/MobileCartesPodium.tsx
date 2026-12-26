import { send, type RoomView } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import { EQUIPE_INFO, JEU_INFO } from '../../../game/cartes/textes'
import type { JeuCartes } from '../../../game/cartes/types'
import { vibrate, type PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { classement, MobilePodiumCadre } from '../commun/MobilePodiumCadre'
import styles from './MobileCartes.module.css'

/** Fin d'une partie de cartes. L'hôte rejoue, change de jeu sans repasser par le salon, ou y retourne. */
export function MobileCartesPodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.cartesResult
  const c = classement(r, player)
  if (!r || !c) return <PadMessage title="Résultats…" color={player.color} />
  const { me, cadre } = c
  const kems = r.jeu === 'kems'
  const change = view.cartes.jeu !== r.jeu
  const s = (n: number) => (n > 1 ? 's' : '')
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      {...cadre}
      lead={kems ? (cadre.won ? 'Victoire !' : `L’équipe ${r.ranking[0].equipe} gagne`) : cadre.lead}
      picture={<img className={styles.photo} src={avatarOf(me.avatar).src} alt="" />}
      char={kems ? EQUIPE_INFO[me.equipe].nom : JEU_INFO[r.jeu].nom}
      stats={
        kems
          ? [
              [me.points, `point${s(me.points)}`],
              [me.annonces, 'Kem’s'],
              [me.donnees, `contre${s(me.donnees)}`],
              [me.posees, `échange${s(me.posees)}`],
            ]
          : [
              [r.jeu === 'rush' && view.cartes.rushFin === 200 ? me.points : me.gagnees, r.jeu === 'rush' && view.cartes.rushFin === 200 ? 'points' : `manche${s(me.gagnees)}`],
              [me.posees, `posée${s(me.posees)}`],
              [me.piochees, `piochée${s(me.piochees)}`],
              [me.donnees, `donnée${s(me.donnees)}`],
            ]
      }
      rejouer={change ? `Jouer à ${JEU_INFO[view.cartes.jeu].nom}` : undefined}
      autre={
        <div className={styles.jeux} role="radiogroup" aria-label="Changer de jeu">
          {(Object.keys(JEU_INFO) as JeuCartes[]).map((j) => (
            <button
              key={j}
              type="button"
              role="radio"
              aria-checked={view.cartes.jeu === j}
              onClick={() => {
                vibrate(12)
                send({ t: 'cartes:settings', s: { jeu: j } })
              }}
            >
              <img src={JEU_INFO[j].image} alt="" />
              {JEU_INFO[j].nom}
            </button>
          ))}
        </div>
      }
    />
  )
}
