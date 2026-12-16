import { useEffect, useRef } from 'react'
import { Shuffle } from 'lucide-react'
import { arenaChoiceOf, arenaChoices, arenaPickOf } from '../../game/arenaCatalog'
import { gameOf } from '../../game/games'
import type { RoomView } from '../../net/bus'
import { sfx } from '../../audio/sfx'
import styles from './TvArenaPick.module.css'

/** Écran de choix de l'arène sur la TV : l'hôte choisit sur son téléphone, la TV montre l'arène en grand, en direct. */
export function TvArenaPick({ view, hostName }: { view: RoomView; hostName?: string }) {
  const game = gameOf(view.mode)
  const choices = arenaChoices(view.mode)
  const pick = arenaPickOf(view)
  const cur = arenaChoiceOf(view)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) first.current = false
    else sfx.hover()
  }, [pick])

  if (!cur) return null
  const mosaic = choices.filter((c) => c.image)

  return (
    <section className={styles.root} style={{ ['--a' as string]: cur.accent }}>
      <div className={styles.kicker}>
        {game.name} · Choix de l’arène
        <span>{hostName ? `${hostName} choisit sur son téléphone…` : 'L’hôte choisit sur son téléphone…'}</span>
      </div>

      <div className={styles.hero} key={pick}>
        {cur.image ? (
          <img src={cur.image} alt="" />
        ) : (
          <div className={styles.mosaic} style={{ gridTemplateColumns: `repeat(${mosaic.length}, 1fr)` }}>
            {mosaic.map((c) => (
              <img key={c.pick} src={c.image!} alt="" />
            ))}
            <Shuffle className={styles.shuffle} size={190} strokeWidth={2.2} />
          </div>
        )}
        <div className={styles.caption}>
          <b>{cur.name}</b>
          <em>{cur.tagline}</em>
        </div>
      </div>

      <div className={styles.strip}>
        {choices.map((c) => (
          <div key={c.pick} className={`${styles.thumb} ${c.pick === pick ? styles.on : ''}`} style={{ ['--a' as string]: c.accent }}>
            {c.image ? <img src={c.image} alt="" /> : <Shuffle className={styles.thumbShuffle} size={54} />}
            <span>{c.name}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
