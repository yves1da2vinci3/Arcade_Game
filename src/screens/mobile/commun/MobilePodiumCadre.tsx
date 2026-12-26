import type { ReactNode } from 'react'
import { Crown, Home, Medal, RotateCcw } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { vibrate, type PadPlayer } from '../useController'
import styles from '../Pad.module.css'

interface Props {
  view: RoomView
  player: PadPlayer
  /** Rang affiché en grand ; doré et couronné si `won`. */
  place: number
  won: boolean
  lead: string
  /** Au-dessus du rang (mascotte du quiz). */
  picture?: ReactNode
  /** Perso joué. */
  char?: string
  stats: [value: ReactNode, label: string][]
  titles: { label: string; slot: number }[]
  /** Pour les joueurs qui ne sont pas l'hôte. */
  note?: string
  /** Hôte : choix en plus au-dessus de « Rejouer » (changer de jeu de cartes), et le texte du bouton. */
  autre?: ReactNode
  rejouer?: string
  /** Hôte : « Rejouer » en attente, et la dernière erreur. */
  busy?: string
  error?: string | null
}

/** Fin de partie sur le téléphone, pour tous les jeux : rang et stats ; l'hôte choisit Rejouer ou Retour au salon. */
export function MobilePodiumCadre({ view, player, place, won, lead, picture, char, stats, titles, note = 'L’hôte choisit la suite : rejouer ou revenir au salon.', autre, rejouer = 'Rejouer', busy, error }: Props) {
  const mine = titles.filter((t) => t.slot === player.slot)
  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.podium} data-dense={!!autre || undefined}>
        <section className={styles.rankBox}>
          {picture}
          <div className={`${styles.rankBig} ${won ? styles.rankGold : ''}`}>
            {won && <Crown size={34} fill="currentColor" />}
            {place}
            <sup>{place === 1 ? 'er' : 'e'}</sup>
          </div>
          <div className={styles.lead}>{lead}</div>
          {char && <div className={styles.charName}>{char}</div>}
        </section>

        <section className={styles.podiumSide}>
          <div className={styles.stats}>
            {stats.map(([value, label]) => (
              <span key={label}>
                <b>{value}</b>
                {label}
              </span>
            ))}
          </div>
          {mine.length > 0 && (
            <div className={styles.myTitles}>
              {mine.map((t) => (
                <span key={t.label}>
                  <Medal size={16} /> {t.label}
                </span>
              ))}
            </div>
          )}
          {view.slots[player.slot]?.host ? (
            <div className={styles.hostBtns}>
              {error && <p className={styles.genError}>{error}</p>}
              {autre}
              <button
                type="button"
                className={styles.cta}
                disabled={!!busy}
                onClick={() => {
                  vibrate([30, 40, 80])
                  send({ t: 'host', cmd: 'rejouer' })
                }}
              >
                <RotateCcw size={22} /> {busy ?? rejouer}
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
            <p className={styles.note}>{note}</p>
          )}
        </section>
      </div>
    </div>
  )
}

/** Rang, vainqueur et titres d'un jeu à classement ; null tant que le résultat n'est pas arrivé. */
export function classement<E extends { slot: number; name: string; rank: number }>(r: { ranking: E[]; titles: { label: string; slot: number }[] } | null, player: PadPlayer, what = 'la partie') {
  const me = r?.ranking.find((e) => e.slot === player.slot)
  if (!r || !me) return null
  const won = me.rank === 1
  return { me, cadre: { place: me.rank, won, lead: won ? 'Victoire !' : `${r.ranking[0].name} gagne ${what}`, titles: r.titles } }
}
