import { useEffect, useState } from 'react'
import { CheckCircle2, FastForward, Lock } from 'lucide-react'
import { listen, send, type RoomView } from '../../../net/bus'
import { AVATARS, avatarOf } from '../../../game/quiz/catalog'
import { AVATAR_IDS, type AvatarId } from '../../../game/quiz/types'
import { sfx } from '../../../audio/sfx'
import { BoutonRegles } from '../salon/ReglesPopup'
import { vibrate, type PadPlayer } from '../useController'
import styles from './MobileQuiz.module.css'

/** Choix de la mascotte sur le téléphone. La TV tient le chrono et verrouille à 0. */
export function MobileQuizAvatar({ view, player }: { view: RoomView; player: PadPlayer }) {
  const [avatar, setAvatar] = useState<AvatarId>('fox')
  const [locked, setLocked] = useState(false)
  const [tvTime, setTvTime] = useState<number | null>(null)
  const [someoneLocked, setSomeoneLocked] = useState(false)
  /** L'état de la TV a été repris (on n'envoie rien avant, pour ne pas écraser le choix proposé). */
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    if (!synced) return
    const msg = () => send({ t: 'quiz:pick', p: player.slot, avatar, locked })
    msg()
    const id = window.setInterval(msg, 1000)
    return () => window.clearInterval(id)
  }, [player.slot, avatar, locked, synced])

  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'quiz:avatars') return
        setTvTime(m.timeLeft)
        setSomeoneLocked(m.picks.some((p) => p.locked))
        const mine = m.picks.find((p) => p.slot === player.slot)
        if (!mine) return
        if (!synced) {
          setAvatar(mine.avatar)
          setLocked(mine.locked)
          setSynced(true)
        } else if (mine.locked && !locked) {
          setAvatar(mine.avatar)
          setLocked(true)
        }
      }),
    [player.slot, locked, synced],
  )

  const pick = (id: AvatarId) => {
    if (locked || id === avatar) return
    setAvatar(id)
    setSynced(true)
    sfx.hover()
    vibrate(8)
  }
  const lock = () => {
    setLocked(true)
    setSynced(true)
    sfx.lock()
    vibrate([20, 30, 60])
  }

  const a = avatarOf(avatar)

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color, ['--a' as string]: a.accent }}>
      <header className={styles.head}>
        <span className={styles.chip}>
          J{player.slot + 1} • {player.name}
        </span>
        <BoutonRegles view={view} court />
        <span className={styles.headRight}>{tvTime !== null ? `${String(tvTime).padStart(2, '0')} s` : ''}</span>
      </header>

      <div className={styles.avatarPick}>
        <div className={styles.avatarHero}>
          <img key={avatar} src={a.src} alt="" />
          <b>{a.name}</b>
        </div>
        <div className={styles.avatarList}>
          {AVATARS.map((x) => (
            <button
              key={x.id}
              type="button"
              className={x.id === avatar ? styles.avatarOn : undefined}
              disabled={locked && x.id !== avatar}
              onClick={() => pick(x.id)}
              aria-label={x.name}
              style={{ ['--a' as string]: x.accent }}
            >
              <img src={x.src} alt="" />
            </button>
          ))}
        </div>
      </div>

      <footer className={styles.avatarFoot}>
        {locked ? (
          <div className={styles.lockedNote}>
            <CheckCircle2 size={22} /> Verrouillé · regardez la TV
          </div>
        ) : (
          <button type="button" className={styles.lockBtn} onClick={lock} disabled={!AVATAR_IDS.includes(avatar)}>
            <Lock size={22} /> Verrouiller
          </button>
        )}
        {player.host && someoneLocked && (
          <button
            type="button"
            className={styles.skipBtn}
            onClick={() => {
              vibrate(20)
              send({ t: 'skip', p: player.slot })
            }}
          >
            <FastForward size={18} /> Passer l’attente
          </button>
        )}
      </footer>
    </div>
  )
}
