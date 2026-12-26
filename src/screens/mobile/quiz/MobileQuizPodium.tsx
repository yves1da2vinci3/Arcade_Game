import type { RoomView } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import type { PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import { classement, MobilePodiumCadre } from '../commun/MobilePodiumCadre'
import styles from './MobileQuiz.module.css'

/** Fin du quiz sur le téléphone. */
export function MobileQuizPodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = classement(view.quizResult, player, 'le quiz')
  if (!r) return <PadMessage title="Résultats…" color={player.color} />
  const { me, cadre } = r
  return (
    <MobilePodiumCadre
      view={view}
      player={player}
      {...cadre}
      picture={<img className={styles.podAvatar} src={avatarOf(me.avatar).src} alt="" />}
      stats={[
        [me.score.toLocaleString('fr-FR'), 'points'],
        [`${me.good}/${me.total}`, 'bonnes'],
        [`${me.total ? Math.round((me.good / me.total) * 100) : 0} %`, 'réussite'],
        [me.avgTime ? me.avgTime.toFixed(1) : '—', 's / réponse'],
      ]}
      note="Regardez la TV · l’hôte choisit la suite."
      busy={view.quizGenerating ? 'Génération…' : undefined}
      error={view.quizGenError}
    />
  )
}
