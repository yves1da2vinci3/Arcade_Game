import { useEffect, useState } from 'react'
import { ArrowLeftRight, CheckCircle2, FastForward, Lock, Shuffle } from 'lucide-react'
import { listen, send, type RoomView } from '../../../net/bus'
import { AVATARS, avatarOf } from '../../../game/quiz/catalog'
import type { AvatarId } from '../../../game/quiz/types'
import { EQUIPE_INFO } from '../../../game/cartes/textes'
import type { CartesPick } from '../../../game/cartes/types'
import { sfx } from '../../../audio/sfx'
import { BoutonRegles } from '../salon/ReglesPopup'
import { vibrate, type PadPlayer } from '../useController'
import quiz from '../quiz/MobileQuiz.module.css'
import styles from './MobileCartes.module.css'

/** Un geste local s'affiche tout de suite, le temps que la TV réponde (ms). */
const CONFIANCE = 700

/** Choix de la mascotte, et de l'équipe au Kem's. La TV décide : l'écran suit ce qu'elle renvoie. */
export function MobileCartesChoix({ view, player }: { view: RoomView; player: PadPlayer }) {
  const [picks, setPicks] = useState<CartesPick[]>([])
  const [kems, setKems] = useState(false)
  const [temps, setTemps] = useState<number | null>(null)
  const [local, setLocal] = useState<{ avatar: AvatarId; fin: number } | null>(null)

  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'cartes:select') return
        setPicks(m.picks)
        setKems(m.jeu === 'kems')
        setTemps(m.timeLeft)
        const a = m.picks.find((p) => p.slot === player.slot)?.avatar
        setLocal((l) => (l && l.avatar !== a && performance.now() < l.fin ? l : null))
      }),
    [player.slot],
  )

  const moi = picks.find((p) => p.slot === player.slot)
  const avatar = local?.avatar ?? moi?.avatar ?? 'fox'
  const pret = !!moi?.locked
  /** Mascotte déjà verrouillée par un autre joueur. */
  const prise = (id: AvatarId) => picks.some((p) => p.slot !== player.slot && !p.bot && p.locked && p.avatar === id)
  const a = avatarOf(avatar)
  const equipe = moi && kems ? EQUIPE_INFO[moi.equipe] : null
  const mate = equipe && picks.find((p) => p.slot !== player.slot && p.equipe === moi!.equipe)
  const unPret = picks.some((p) => p.locked && !p.bot)

  const prend = (id: AvatarId) => {
    if (pret || !moi || prise(id)) return
    setLocal({ avatar: id, fin: performance.now() + CONFIANCE })
    send({ t: 'cartes:pick', p: player.slot, avatar: id, locked: false })
    sfx.hover()
    vibrate(8)
  }

  return (
    <div className={quiz.root} style={{ ['--c' as string]: player.color, ['--a' as string]: a.accent }}>
      <header className={quiz.head}>
        <span className={quiz.chip}>
          J{player.slot + 1} • {player.name}
        </span>
        <BoutonRegles view={view} court />
        <span className={quiz.headRight}>{temps !== null ? `${String(temps).padStart(2, '0')} s` : ''}</span>
      </header>

      <div className={`${quiz.avatarPick} ${styles.serre}`}>
        <div className={quiz.avatarHero}>
          <img key={avatar} src={a.src} alt="" />
          <b>{a.name}</b>
        </div>
        <div className={quiz.avatarList}>
          {AVATARS.map((x) => (
            <button
              key={x.id}
              type="button"
              className={x.id === avatar ? quiz.avatarOn : undefined}
              disabled={(pret && x.id !== avatar) || prise(x.id)}
              onClick={() => prend(x.id)}
              aria-label={x.name}
              style={{ ['--a' as string]: x.accent, opacity: prise(x.id) ? 0.25 : undefined }}
            >
              <img src={x.src} alt="" />
            </button>
          ))}
        </div>
      </div>

      {equipe && (
        <div className={styles.equipe} style={{ ['--e' as string]: equipe.couleur }}>
          <b>{equipe.nom}</b>
          <span>avec {mate?.bot ? 'un bot' : (AVATARS.find((x) => x.id === mate?.avatar)?.name ?? '…')}</span>
          {!pret && (
            <button
              type="button"
              data-on={moi!.veut || undefined}
              onClick={() => {
                vibrate(15)
                send({ t: 'cartes:equipe', p: player.slot })
              }}
            >
              <ArrowLeftRight size={18} /> {moi!.veut ? 'Demandé' : 'Changer'}
            </button>
          )}
          {player.host && !unPret && (
            <button
              type="button"
              onClick={() => {
                vibrate([15, 30, 15])
                send({ t: 'cartes:equipe', p: player.slot, melange: true })
              }}
            >
              <Shuffle size={18} /> Mélanger
            </button>
          )}
        </div>
      )}

      <footer className={quiz.avatarFoot}>
        {pret ? (
          <div className={quiz.lockedNote}>
            <CheckCircle2 size={22} /> Prêt · regardez la TV
          </div>
        ) : (
          <button
            type="button"
            className={quiz.lockBtn}
            disabled={!moi || prise(avatar)}
            onClick={() => {
              send({ t: 'cartes:pick', p: player.slot, avatar, locked: true })
              sfx.lock()
              vibrate([20, 30, 60])
            }}
          >
            <Lock size={22} /> Prêt
          </button>
        )}
        {player.host && unPret && (
          <button
            type="button"
            className={quiz.skipBtn}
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
