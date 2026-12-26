import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, FastForward, Shuffle, Tv, Zap } from 'lucide-react'
import { listen, send } from '../../../net/bus'
import { CHASE } from '../../../game/chase/config'
import { chaseCharOf } from '../../../game/chase/chars'
import type { ChaseAct, ChaseCtx, ChaseSnapshot } from '../../../game/chase/types'
import { vibrate, type PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import { FloatingStick } from '../dodge/MobileDodgePad'
import base from '../commun/Manette.module.css'
import d from '../dodge/MobileDodge.module.css'
import { ChaseSpectator } from './ChaseSpectator'
import styles from './MobileChase.module.css'

/** Gros bouton près d'un objet : l'action liée à cet objet. */
const CTX: Record<ChaseCtx, { title: string; hint: string }> = {
  vault: { title: 'Franchir', hint: 'Passer par-dessus le bloc' },
  wallRun: { title: 'Course murale', hint: 'Courir le long du mur' },
  swing: { title: 'Barre', hint: 'S’accrocher, se balancer, s’envoler' },
  underBar: { title: 'Passer dessous', hint: 'Glissade sous la barre' },
  climb: { title: 'Grimper', hint: 'Se hisser sur la plateforme' },
}

const ROLE = {
  cat: { label: 'CHAT', color: '#FF2A4B' },
  mouse: { label: 'SOURIS', color: '#00E5FF' },
} as const

/**
 * Manette Chat & Souris (paysage, d'après la maquette) : rôle, perso et chrono en haut ; joystick flottant
 * « Course & esquive » à gauche ; à droite, Sauter (corde, barres, vide) et Glisser (vitesse), puis le gros bouton
 * contextuel : près d'un objet, l'action de l'objet ; sinon fente de capture pour le Chat, esquive / feinte pour
 * la Souris (avec sa recharge). Hors du duel en cours : écran spectateur (ChaseSpectator).
 */
export function MobileChasePad({ player }: { player: PadPlayer }) {
  const idx = player.slot
  const [snap, setSnap] = useState<ChaseSnapshot | null>(null)
  const [flash, setFlash] = useState(0)
  const stick = useRef({ x: 0, y: 0 })

  const me = snap?.players.find((p) => p.slot === idx)
  const role = me?.role ?? null
  const inDuel = !!snap?.pair?.includes(idx)
  const playing = snap?.phase === 'play' && !!role
  const busy = me?.state === 'caught' || me?.state === 'stumble'
  const locked = !playing || busy

  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'chase:state') setSnap(m.s)
        else if (m.t === 'event' && m.p === idx) {
          if (m.kind === 'tag') vibrate([40, 30, 120])
          else if (m.kind === 'tagged') {
            vibrate([200, 60, 260])
            setFlash((f) => f + 1)
          } else if (m.kind === 'escaped') vibrate([30, 30, 30, 30, 80])
          else if (m.kind === 'stumble') vibrate(90)
          else if (m.kind === 'bonus') vibrate([15, 25, 15, 25, 60])
        }
      }),
    [idx],
  )

  // Joystick : 20 envois par seconde
  useEffect(() => {
    const id = window.setInterval(() => send({ t: 'input', p: idx, jx: stick.current.x, jy: stick.current.y, guard: false }), 50)
    return () => window.clearInterval(id)
  }, [idx])

  const act = (a: ChaseAct) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (locked) return
    vibrate(a === 'action' ? 25 : 12)
    send({ t: 'chase:act', p: idx, a })
  }

  const char = chaseCharOf(me?.char ?? 'blaze')
  const r = role ? ROLE[role] : null
  const cdReady = (me?.cd ?? 0) <= 0.01
  const ctx = playing ? (me?.ctx ?? null) : null
  const slideCd = me?.slideCd ?? 0
  const time = snap ? (snap.phase === 'play' ? snap.time : snap.phase === 'intro' || snap.phase === 'versus' ? CHASE.roundTime : snap.time) : CHASE.roundTime
  const hot = snap?.phase === 'play' && time <= 5

  // Duel des autres : pronostic et encouragements
  if (snap && me && !inDuel && snap.phase !== 'over')
    return (
      <div className={`${d.root} ${styles.root}`} style={{ ['--c' as string]: player.color }}>
        <RotateHint />
        <ChaseSpectator snap={snap} player={player} />
      </div>
    )

  let overlay: { icon: ReactNode; title: string; text: string; skip?: boolean } | null = null
  if (!snap || !me) overlay = { icon: <Tv size={40} />, title: 'Regardez la TV', text: 'La partie se prépare…' }
  else if (snap.phase === 'over') overlay = { icon: <Tv size={40} />, title: 'Fin de la partie', text: 'Résultats sur la TV' }
  else if (snap.phase === 'versus') overlay = { icon: <Tv size={40} />, title: snap.duels > 1 ? `Duel ${snap.duel + 1} / ${snap.duels}` : 'Duel', text: 'Regardez la TV : vous entrez en piste !', skip: true }
  else if (snap.phase === 'intro' && r) overlay = { icon: <Tv size={40} />, title: `Vous êtes ${r.label}`, text: role === 'cat' ? 'Touchez la Souris avant 20 s !' : 'Tenez 20 s sans vous faire toucher !' }
  else if (snap.phase === 'roundEnd') overlay = { icon: <Shuffle size={40} />, title: 'Fin de la manche', text: 'Inversion des rôles…', skip: true }
  else if (snap.phase === 'matchEnd') overlay = { icon: <Tv size={40} />, title: 'Fin du duel', text: 'Regardez la TV !', skip: true }

  return (
    <div className={`${d.root} ${styles.root}`} style={{ ['--c' as string]: player.color, ['--r' as string]: r?.color ?? player.color }}>
      <RotateHint />
      {flash > 0 && <div key={flash} className={d.hitFlash} />}

      <section className={`${d.left} ${styles.left}`}>
        <header className={styles.head}>
          {r && <span className={styles.rolePill}>{r.label}</span>}
          <span className={styles.charName}>{char.name}</span>
          <span className={`${styles.timeChip} ${hot ? styles.timeHot : ''}`}>{time.toFixed(1)} s</span>
        </header>
        <FloatingStick
          disabled={locked}
          onMove={(x, y) => {
            stick.current = { x, y }
          }}
        />
        <footer className={styles.stickLabel}>Course &amp; esquive</footer>
      </section>

      <section className={styles.right}>
        <div className={styles.row}>
          <button type="button" className={`${styles.small} ${ctx === 'swing' ? styles.smallHot : ''}`} onPointerDown={act('jump')} onContextMenu={(e) => e.preventDefault()}>
            <ArrowUpFromLine size={30} />
            <b>Sauter</b>
            <small>Corde, barres, vide</small>
          </button>
          <button
            type="button"
            className={`${styles.small} ${styles.slideBtn}`}
            onPointerDown={act('slide')}
            onContextMenu={(e) => e.preventDefault()}
            style={{ ['--scd' as string]: slideCd }}
          >
            <span className={styles.slideFill} />
            <ArrowDownToLine size={30} />
            <b>Glisser</b>
            <small>{slideCd > 0.01 ? 'Recharge…' : 'Vitesse'}</small>
          </button>
        </div>
        <button
          type="button"
          className={`${styles.big} ${cdReady || ctx ? styles.bigReady : ''}`}
          onPointerDown={act('action')}
          onContextMenu={(e) => e.preventDefault()}
          style={{ ['--cd' as string]: ctx ? 0 : (me?.cd ?? 0) }}
        >
          <span className={styles.bigFill} />
          <span className={styles.bigTitle}>
            <Zap size={44} fill="currentColor" /> {ctx ? CTX[ctx].title : role === 'cat' ? 'Tag Lunge' : 'Esquive / Feinte'}
          </span>
          <span className={styles.bigHint}>
            {ctx ? CTX[ctx].hint : cdReady ? (role === 'cat' ? 'Fente de 1,5 m · ratée : vous trébuchez' : 'Pas chassé ou roulade, selon le joystick') : `Recharge ${Math.round((1 - (me?.cd ?? 0)) * 100)} %`}
          </span>
        </button>
      </section>

      {overlay && (
        <div className={d.overlay}>
          <div className={d.overlayIcon}>{overlay.icon}</div>
          <h1>{overlay.title}</h1>
          <p>{overlay.text}</p>
          {overlay.skip && player.host && (
            <button
              type="button"
              className={base.skipBtn}
              onClick={() => {
                vibrate(20)
                send({ t: 'skip', p: idx })
              }}
            >
              <FastForward size={18} /> Passer
            </button>
          )}
        </div>
      )}
    </div>
  )
}
