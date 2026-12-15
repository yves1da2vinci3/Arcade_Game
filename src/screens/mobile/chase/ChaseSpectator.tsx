import { useState, type PointerEvent } from 'react'
import { Check, Eye, FastForward, Megaphone, Zap } from 'lucide-react'
import { chaseCharOf } from '../../../game/chase/chars'
import type { ChasePlayerSnap, ChaseSnapshot } from '../../../game/chase/types'
import { send } from '../../../net/bus'
import { vibrate, type PadPlayer } from '../useController'
import styles from './ChaseSpectator.module.css'

const ROLE_LABEL = { cat: 'Chat', mouse: 'Souris' } as const

/**
 * Écran d'un joueur qui attend son duel : pronostic pendant l'annonce, puis encouragements à marteler pendant la
 * manche. Jauge pleine : la TV donne un coup de pouce au duelliste (vitesse, 2 s).
 */
export function ChaseSpectator({ snap, player }: { snap: ChaseSnapshot; player: PadPlayer }) {
  const idx = player.slot
  const [taps, setTaps] = useState<Record<number, number>>({})
  const duo = (snap.pair ?? []).map((s) => snap.players.find((p) => p.slot === s)).filter((p): p is ChasePlayerSnap => !!p)
  const mine = snap.votes[idx]
  const voting = snap.phase === 'versus'
  const live = snap.phase === 'play'
  const next = snap.next?.includes(idx)
  const good = snap.players.find((p) => p.slot === idx)?.goodVotes ?? 0

  const press = (p: ChasePlayerSnap) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (voting) {
      vibrate(25)
      send({ t: 'chase:vote', p: idx, for: p.slot })
    } else if (live) {
      vibrate(10)
      setTaps((t) => ({ ...t, [p.slot]: (t[p.slot] ?? 0) + 1 }))
      send({ t: 'chase:cheer', p: idx, for: p.slot })
    }
  }

  const title = voting ? 'Qui va gagner ?' : live ? 'Encouragez !' : snap.phase === 'matchEnd' ? 'Fin du duel' : 'Spectateur'
  const hint = voting
    ? 'Votre pronostic, modifiable jusqu’au décompte'
    : live
      ? 'Martelez : jauge pleine, votre favori accélère'
      : snap.phase === 'intro'
        ? 'Préparez-vous à encourager…'
        : 'Regardez la TV'

  return (
    <div className={styles.root}>
      <header className={styles.head}>
        <span className={styles.badge}>
          <Eye size={18} /> Duel {snap.duel + 1} / {snap.duels}
        </span>
        <div className={styles.title}>
          <h1>{title}</h1>
          <p>{hint}</p>
        </div>
        <span className={styles.badge}>{good} prono{good > 1 ? 's' : ''} juste{good > 1 ? 's' : ''}</span>
      </header>
      <div className={styles.duo}>
        {duo.map((p) => (
          <button
            key={p.slot}
            type="button"
            className={`${styles.card} ${mine === p.slot ? styles.mine : ''} ${p.boost ? styles.boost : ''}`}
            style={{ ['--c' as string]: p.color, ['--s' as string]: p.boost ? 1 : p.support }}
            disabled={!voting && !live}
            onPointerDown={press(p)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {live && <span className={styles.fill} />}
            <span key={taps[p.slot] ?? 0} className={live && taps[p.slot] ? styles.pop : undefined}>
              {p.boost ? <Zap size={44} fill="currentColor" /> : voting && mine === p.slot ? <Check size={44} strokeWidth={4} /> : <Megaphone size={44} />}
            </span>
            <b>{p.name}</b>
            <small>
              {chaseCharOf(p.char).name}
              {p.role ? ` · ${ROLE_LABEL[p.role]}` : ''} · {p.points} pt{p.points > 1 ? 's' : ''}
            </small>
            <em>{p.boost ? 'Coup de pouce !' : voting ? (mine === p.slot ? 'Votre choix' : 'Je parie ici') : mine === p.slot ? 'Votre favori' : live ? 'Allez !' : ''}</em>
          </button>
        ))}
      </div>
      <footer className={styles.foot}>
        {next ? <b>Vous jouez le prochain duel !</b> : <span>Votre tour arrive, restez prêt</span>}
        {player.host && (voting || snap.phase === 'roundEnd' || snap.phase === 'matchEnd') && (
          <button
            type="button"
            className={styles.skip}
            onClick={() => {
              vibrate(20)
              send({ t: 'skip', p: idx })
            }}
          >
            <FastForward size={18} /> Passer
          </button>
        )}
      </footer>
    </div>
  )
}
