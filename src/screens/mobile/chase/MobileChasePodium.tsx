import { Crown, Home, Medal, RotateCcw } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { vibrate, type PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import styles from '../Pad.module.css'

/** Fin de partie sur le téléphone : rang et stats ; l'hôte choisit Rejouer ou Retour au salon. */
export function MobileChasePodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.chaseResult
  const me = r?.ranking.find((e) => e.slot === player.slot)
  const isHost = !!view.slots[player.slot]?.host
  if (!r || !me) return <PadMessage title="Résultats…" color={player.color} />
  const titles = r.titles.filter((t) => t.slot === player.slot)
  const winner = r.ranking[0]

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.podium}>
        <section className={styles.rankBox}>
          <div className={`${styles.rankBig} ${me.rank === 1 ? styles.rankGold : ''}`}>
            {me.rank === 1 && <Crown size={34} fill="currentColor" />}
            {me.rank}
            <sup>{me.rank === 1 ? 'er' : 'e'}</sup>
          </div>
          <div className={styles.lead}>{me.rank === 1 ? 'Victoire !' : `${winner.name} gagne la partie`}</div>
          <div className={styles.charName}>{chaseCharOf(me.char).name}</div>
        </section>
        <section className={styles.podiumSide}>
          <div className={styles.stats}>
            <span>
              <b>{me.matchWins}</b>duels
            </span>
            <span>
              <b>{me.points}</b>points
            </span>
            <span>
              <b>{me.captures}</b>captures
            </span>
            <span>
              <b>{me.escapes}</b>évasions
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
              <button
                type="button"
                className={styles.cta}
                onClick={() => {
                  vibrate([30, 40, 80])
                  send({ t: 'host', cmd: 'rejouer' })
                }}
              >
                <RotateCcw size={22} /> Rejouer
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
            <p className={styles.note}>L’hôte choisit la suite : rejouer ou revenir au salon.</p>
          )}
        </section>
      </div>
    </div>
  )
}
