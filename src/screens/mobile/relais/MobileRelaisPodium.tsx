import { Crown, Home, Medal, RotateCcw } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { TEAM_NAME } from '../../../game/relais/textes'
import { vibrate, type PadPlayer } from '../useController'
import { PadMessage } from '../PadMessage'
import styles from '../Pad.module.css'

/** Fin de partie sur le téléphone : résultat de l'équipe et stats ; l'hôte choisit Rejouer ou Retour au salon. */
export function MobileRelaisPodium({ view, player }: { view: RoomView; player: PadPlayer }) {
  const r = view.relaisResult
  const me = r?.players.find((e) => e.slot === player.slot)
  if (!r || !me) return <PadMessage title="Résultats…" color={player.color} />
  const won = r.winner === me.team
  const place = won || !r.winner ? 1 : 2
  const titles = r.titles.filter((t) => t.slot === player.slot)
  const other = me.team === 'A' ? 'B' : 'A'
  const s = (v: number) => v.toFixed(1).replace('.', ',')

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.podium}>
        <section className={styles.rankBox}>
          <div className={`${styles.rankBig} ${won ? styles.rankGold : ''}`}>
            {won && <Crown size={34} fill="currentColor" />}
            {place}
            <sup>{place === 1 ? 'er' : 'e'}</sup>
          </div>
          <div className={styles.lead}>{won ? 'Victoire !' : r.winner ? `${TEAM_NAME[r.winner]} gagne` : 'Égalité !'}</div>
          <div className={styles.charName}>
            {TEAM_NAME[me.team]} · {chaseCharOf(me.char).name}
          </div>
        </section>
        <section className={styles.podiumSide}>
          <div className={styles.stats}>
            <span>
              <b>{s(r.total[me.team])}</b>s, vous
            </span>
            <span>
              <b>{s(r.total[other])}</b>s, en face
            </span>
            <span>
              <b>{me.orbs}</b>
              {me.orbs > 1 ? 'orbes' : 'orbe'}
            </span>
            <span>
              <b>{me.falls}</b>
              {me.falls > 1 ? 'chutes' : 'chute'}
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
          {view.slots[player.slot]?.host ? (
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
