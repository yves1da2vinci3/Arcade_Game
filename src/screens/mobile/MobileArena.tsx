import { Check, ChevronLeft, Shuffle } from 'lucide-react'
import { GameIcon } from '../../components/GameIcon'
import { arenaChoiceOf, arenaChoices, arenaPickMsg, arenaPickOf } from '../../game/arenaCatalog'
import { gameOf } from '../../game/games'
import { send, type RoomView } from '../../net/bus'
import { vibrate } from './useController'
import styles from './MobileArena.module.css'

/** Ouvre ou ferme l'écran de choix de l'arène (la TV le suit). */
export const openArenaScreen = (open: boolean) => {
  vibrate(open ? 12 : 10)
  send({ t: 'arena:screen', open })
}

/** Ligne du salon : arène en cours et bouton pour ouvrir l'écran de choix. Hôte seulement. */
export function ArenaRow({ view }: { view: RoomView }) {
  const cur = arenaChoiceOf(view)
  if (!cur) return null
  return (
    <button type="button" className={styles.row} style={{ ['--a' as string]: cur.accent }} onClick={() => openArenaScreen(true)}>
      {cur.image ? <img src={cur.image} alt="" /> : <Shuffle size={22} />}
      <span>
        <small>Arène</small>
        <b>{cur.name}</b>
      </span>
      <em>Changer</em>
    </button>
  )
}

/** Écran plein du choix de l'arène (hôte) : grandes cartes, choix en direct, la TV montre la même arène. */
export function MobileArena({ view }: { view: RoomView }) {
  const game = gameOf(view.mode)
  const choices = arenaChoices(view.mode)
  const pick = arenaPickOf(view)
  const cur = arenaChoiceOf(view)

  const choose = (id: string) => {
    if (id === pick) return
    vibrate(12)
    const msg = arenaPickMsg(view.mode, id)
    if (msg) send(msg)
  }

  return (
    <div className={styles.root} style={{ ['--a' as string]: cur?.accent ?? '#c9a7ff' }}>
      <header className={styles.head}>
        <button type="button" className={styles.back} onClick={() => openArenaScreen(false)}>
          <ChevronLeft size={20} /> Retour
        </button>
        <div className={styles.title}>
          <GameIcon id={game.id} size={18} />
          <span>
            Arène <small>{game.name}</small>
          </span>
        </div>
        <button type="button" className={styles.ok} onClick={() => openArenaScreen(false)}>
          <Check size={20} /> Valider
        </button>
      </header>

      <div className={styles.grid}>
        {choices.map((c) => (
          <button key={c.pick} type="button" className={`${styles.card} ${c.pick === pick ? styles.on : ''}`} style={{ ['--a' as string]: c.accent }} onClick={() => choose(c.pick)}>
            {c.image ? <img src={c.image} alt="" /> : <Shuffle className={styles.shuffle} size={40} />}
            <span className={styles.name}>{c.name}</span>
            {c.pick === pick && (
              <i className={styles.tick}>
                <Check size={16} strokeWidth={3} />
              </i>
            )}
          </button>
        ))}
      </div>

      {cur && (
        <p className={styles.detail}>
          <b>{cur.name}</b> {cur.tagline}
        </p>
      )}
    </div>
  )
}
