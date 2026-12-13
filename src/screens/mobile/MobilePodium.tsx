import { Crown, Home, Medal, RotateCcw } from 'lucide-react'
import { CHARACTERS } from '../../game/characters'
import { send, type RoomView } from '../../net/bus'
import { vibrate, type PadPlayer } from './useController'
import { PadMessage } from './PadMessage'
import styles from './Pad.module.css'

/** Résultat sur le téléphone : son rang et ses stats ; l'hôte choisit Rejouer ou Retour au salon. */
export function MobilePodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.result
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
          <div className={styles.charName}>{CHARACTERS[me.char].name}</div>
        </section>

        <section className={styles.podiumSide}>
          <div className={styles.stats}>
            <span>
              <b>{me.wins}</b>manches
            </span>
            <span>
              <b>{me.dealt}</b>dégâts
            </span>
            <span>
              <b>{me.kos}</b>K.O.
            </span>
            <span>
              <b>{me.blocked}</b>bloqués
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
