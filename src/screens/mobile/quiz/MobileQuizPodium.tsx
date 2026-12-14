import { Crown, Home, Medal, RotateCcw } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import { vibrate, type PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import styles from '../Pad.module.css'
import q from './MobileQuiz.module.css'

/** Fin du quiz sur le téléphone : rang et stats ; l'hôte choisit Rejouer ou Retour au salon. */
export function MobileQuizPodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.quizResult
  const me = r?.ranking.find((e) => e.slot === player.slot)
  const isHost = !!view.slots[player.slot]?.host
  if (!r || !me) return <PadMessage title="Résultats…" color={player.color} />

  const titles = r.titles.filter((t) => t.slot === player.slot)
  const winner = r.ranking[0]
  const pct = me.total ? Math.round((me.good / me.total) * 100) : 0

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.podium}>
        <section className={styles.rankBox}>
          <img className={q.podAvatar} src={avatarOf(me.avatar).src} alt="" />
          <div className={`${styles.rankBig} ${me.rank === 1 ? styles.rankGold : ''}`}>
            {me.rank === 1 && <Crown size={34} fill="currentColor" />}
            {me.rank}
            <sup>{me.rank === 1 ? 'er' : 'e'}</sup>
          </div>
          <div className={styles.lead}>{me.rank === 1 ? 'Victoire !' : `${winner.name} gagne le quiz`}</div>
        </section>

        <section className={styles.podiumSide}>
          <div className={styles.stats}>
            <span>
              <b>{me.score.toLocaleString('fr-FR')}</b>points
            </span>
            <span>
              <b>
                {me.good}/{me.total}
              </b>
              bonnes
            </span>
            <span>
              <b>{pct} %</b>réussite
            </span>
            <span>
              <b>{me.avgTime ? me.avgTime.toFixed(1) : '—'}</b>s / réponse
            </span>
          </div>
          {titles.length > 0 && (
            <div className={styles.myTitles}>
              {titles.map((t) => (
                <span key={t.label}>
                  <Medal size={16} /> {t.label}
                </span>
              ))}
            </div>
          )}
          {isHost ? (
            <div className={styles.hostBtns}>
              {view.quizGenError && <p className={styles.genError}>{view.quizGenError}</p>}
              <button
                type="button"
                className={styles.cta}
                disabled={view.quizGenerating}
                onClick={() => {
                  vibrate([30, 40, 80])
                  send({ t: 'host', cmd: 'rejouer' })
                }}
              >
                <RotateCcw size={22} /> {view.quizGenerating ? 'Génération…' : 'Rejouer'}
              </button>
              <button
                type="button"
                className={styles.ghostBig}
                onClick={() => {
                  vibrate(20)
                  send({ t: 'host', cmd: 'salon' })
                }}
              >
                <Home size={20} /> Retour au salon
              </button>
            </div>
          ) : (
            <p className={styles.note}>Regardez la TV · l’hôte choisit la suite.</p>
          )}
        </section>
      </div>
    </div>
  )
}
