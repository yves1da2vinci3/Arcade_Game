import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Tv, X } from 'lucide-react'
import { listen, send } from '../../../net/bus'
import { ANSWER_STYLES } from '../../../game/quiz/catalog'
import type { QuizStateMsg } from '../../../game/quiz/types'
import { QuizShape } from '../../../components/QuizShape'
import { vibrate, type PadPlayer } from '../useController'
import styles from './MobileQuiz.module.css'

/** Manette du quiz : 4 gros boutons A–D, sans le texte de la question (il est sur la TV). Un tap verrouille. */
export function MobileQuizPad({ player }: { player: PadPlayer }) {
  const [st, setSt] = useState<QuizStateMsg | null>(null)
  /** Réponse envoyée pour la question `q` (choix inconnu après une reconnexion : -1). */
  const [mine, setMine] = useState<{ q: number; choice: number } | null>(null)
  const buzzedFor = useRef(-1)

  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'quiz:state') return
        setSt(m.s)
        // Reconnexion : la TV sait déjà que l'on a répondu
        if (m.s.phase === 'question' && m.s.answered.includes(player.slot)) setMine((x) => (x?.q === m.s.q ? x : { q: m.s.q, choice: -1 }))
      }),
    [player.slot],
  )

  const outcome = st?.phase === 'reveal' ? st.outcomes?.find((o) => o.slot === player.slot) : undefined

  // Vibration de révélation : courte si bon, longue si mauvais
  useEffect(() => {
    if (!st || st.phase !== 'reveal' || !outcome || buzzedFor.current === st.q) return
    buzzedFor.current = st.q
    vibrate(outcome.gained > 0 ? [40, 60, 40] : 400)
  }, [st, outcome])

  const header = (
    <header className={styles.head}>
      <span className={styles.chip}>
        J{player.slot + 1} • {player.name}
      </span>
      {st && st.q >= 0 && (
        <span className={styles.headRight}>
          Q{Math.min(st.total, st.q + 1)}/{st.total}
          {st.phase === 'question' && (
            <>
              {' · '}
              <Clock3 size={14} /> {String(st.timeLeft).padStart(2, '0')} s
            </>
          )}
        </span>
      )}
    </header>
  )

  if (!st || st.phase === 'intro' || st.phase === 'transition') {
    return (
      <div className={styles.root} style={{ ['--c' as string]: player.color }}>
        {header}
        <div className={styles.watch}>
          <div className={styles.watchIcon}>
            <Tv size={44} />
          </div>
          <h1>Regardez la TV</h1>
          <p>{st?.phase === 'transition' ? 'Question suivante…' : 'La partie commence !'}</p>
        </div>
      </div>
    )
  }

  if (st.phase === 'reveal') {
    const ok = !!outcome && outcome.gained > 0
    const late = !outcome || outcome.choice === null
    return (
      <div className={`${styles.root} ${ok ? styles.revealOk : late ? styles.revealLate : styles.revealKo}`} style={{ ['--c' as string]: player.color }}>
        {header}
        <div className={styles.reveal}>
          <div className={styles.revealIcon}>{ok ? <Check size={64} strokeWidth={3} /> : late ? <Clock3 size={60} /> : <X size={64} strokeWidth={3} />}</div>
          <h1>{ok ? 'Bonne réponse !' : late ? 'Trop tard…' : 'Raté !'}</h1>
          {ok && <div className={styles.gain}>+{outcome!.gained}</div>}
          {outcome && (
            <p>
              {outcome.score.toLocaleString('fr-FR')} pts · {outcome.rank}
              <sup>{outcome.rank === 1 ? 'er' : 'e'}</sup>
            </p>
          )}
        </div>
      </div>
    )
  }

  // Question
  const chosen = mine?.q === st.q ? mine.choice : null
  const answer = (i: number) => {
    if (chosen !== null) return
    setMine({ q: st.q, choice: i })
    vibrate(35)
    send({ t: 'quiz:answer', p: player.slot, q: st.q, choice: i })
  }

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      {header}
      {st.special && <div className={styles.special}>{st.special === 'double' ? 'Double points !' : 'Vol : seul juste = bonus !'}</div>}
      <div className={`${styles.pad} ${chosen !== null ? styles.padLocked : ''}`}>
        {ANSWER_STYLES.map((a, i) => (
          <button
            key={i}
            type="button"
            className={`${styles.key} ${chosen === i ? styles.keyOn : ''}`}
            style={{ ['--solid' as string]: a.solid, ['--ink' as string]: a.ink }}
            onPointerDown={() => answer(i)}
            aria-label={`Réponse ${a.letter}`}
          >
            <QuizShape index={i} size={64} color={a.ink} />
            <b>{a.letter}</b>
          </button>
        ))}
      </div>
      {chosen !== null && <div className={styles.lockBar}>Réponse verrouillée · regardez la TV</div>}
    </div>
  )
}
