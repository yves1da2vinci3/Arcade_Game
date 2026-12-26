import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { FastForward, Flame, Footprints, Hand, HandMetal, Move, RadioTower, Skull, Trophy, Tv, Vibrate, Volleyball, Zap } from 'lucide-react'
import { listen, send } from '../../../net/bus'
import { DODGE } from '../../../game/dodge/config'
import { launcherOf } from '../../../game/dodge/launchers'
import type { DodgePlayerSnap, DodgeSnapshot } from '../../../game/dodge/types'
import { vibrate, type PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import base from '../commun/Manette.module.css'
import styles from './MobileDodge.module.css'

/** Joystick flottant : il se pose là où le pouce touche, dans tout le panneau gauche. */
export function FloatingStick({ disabled, onMove }: { disabled: boolean; onMove: (x: number, y: number) => void }) {
  const zone = useRef<HTMLDivElement>(null)
  const pid = useRef<number | null>(null)
  const [st, setSt] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null)
  const R = 62

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || pid.current !== null) return
    pid.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = zone.current!.getBoundingClientRect()
    setSt({ ox: e.clientX - r.left, oy: e.clientY - r.top, x: 0, y: 0 })
    vibrate(6)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pid.current || !st) return
    const r = zone.current!.getBoundingClientRect()
    let dx = (e.clientX - r.left - st.ox) / R
    let dy = (e.clientY - r.top - st.oy) / R
    const len = Math.hypot(dx, dy)
    if (len > 1) {
      dx /= len
      dy /= len
    }
    setSt({ ...st, x: dx, y: dy })
    const dead = Math.min(1, len) < 0.15
    onMove(dead ? 0 : dx, dead ? 0 : -dy)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pid.current) return
    pid.current = null
    setSt(null)
    onMove(0, 0)
  }
  useEffect(() => {
    if (disabled && pid.current !== null) {
      pid.current = null
      setSt(null)
      onMove(0, 0)
    }
  }, [disabled, onMove])

  return (
    <div ref={zone} className={styles.stickZone} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className={`${styles.stickBase} ${st ? styles.stickLive : ''}`} style={st ? { left: st.ox, top: st.oy } : undefined}>
        <div className={styles.stickKnob} style={{ transform: `translate(calc(-50% + ${(st?.x ?? 0) * R}px), calc(-50% + ${(st?.y ?? 0) * R}px))` }}>
          <Move size={26} />
        </div>
      </div>
    </div>
  )
}

/**
 * Panneau d'un joueur éliminé : lâcher une balle normale sur le terrain, ou brouiller un joueur en vie (joystick
 * inversé 1 s). Chaque action a sa recharge, comptée par la console.
 */
function GhostPanel({ me, snap }: { me: DodgePlayerSnap; snap: DodgeSnapshot }) {
  const { drop, jam } = me.ghost ?? { drop: 0, jam: 0 }
  const alive = snap.players.filter((p) => p.slot !== me.slot && p.state !== 'out' && !p.offline)
  const left = (k: number) => `${Math.ceil(k * DODGE.ghost.cooldown)} s`
  const act = (go: () => void) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    vibrate(25)
    go()
  }
  const dropOff = drop > 0 || snap.hunt
  return (
    <div className={styles.ghost}>
      <header className={styles.ghostHead}>
        <Skull size={26} />
        <h1>Éliminé !</h1>
        <p>Vous pouvez encore peser sur la manche</p>
      </header>
      <button
        type="button"
        className={styles.ghostDrop}
        style={{ ['--cd' as string]: drop }}
        disabled={dropOff}
        onPointerDown={act(() => send({ t: 'dodge:ghost', p: me.slot, act: 'drop' }))}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Volleyball size={46} />
        <b>Lâcher une balle</b>
        <small>{snap.hunt ? 'Impossible pendant la chasse à l’or' : drop > 0 ? `Recharge ${left(drop)}` : 'Elle roule du bord vers le centre'}</small>
      </button>
      <section className={styles.ghostJam}>
        <h2>
          <RadioTower size={18} /> Brouiller · {jam > 0 ? `recharge ${left(jam)}` : 'joystick inversé 1 s'}
        </h2>
        <div className={styles.ghostTargets}>
          {alive.map((p) => (
            <button
              key={p.slot}
              type="button"
              className={p.jam ? styles.ghostJammed : undefined}
              style={{ ['--c' as string]: p.color, ['--cd' as string]: jam }}
              disabled={jam > 0 || p.jam}
              onPointerDown={act(() => send({ t: 'dodge:ghost', p: me.slot, act: 'jam', target: p.slot }))}
              onContextMenu={(e) => e.preventDefault()}
            >
              <b>{p.name}</b>
              <small>{p.jam ? 'Brouillé !' : snap.gold === p.slot ? 'Tient la balle d’or' : `${p.lives} vie${p.lives > 1 ? 's' : ''}`}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

/**
 * Manette Dodgeball (paysage) : joystick flottant à gauche ; Esquive en haut à droite (dans un adversaire :
 * fauchage) ; en bas à droite, Attraper (mains vides, maintenu près d'un porteur : arracher) ou Lancer avec
 * charge du Super-Tir (balle en main). Pendant une lutte, ce bouton devient « LUTTE ! » à marteler. Balle d'or en
 * main : écran doré. Éliminé : `GhostPanel`.
 */
export function MobileDodgePad({ player }: { player: PadPlayer }) {
  const idx = player.slot
  const [snap, setSnap] = useState<DodgeSnapshot | null>(null)
  const [flash, setFlash] = useState(0)
  const stick = useRef({ x: 0, y: 0 })
  /** Charge locale (affichage immédiat, la console fait foi pour le tir). */
  const [pressAt, setPressAt] = useState<number | null>(null)
  /** Appui sur Pied en cours (maintenu ≥ `DODGE.kick.bigHold` : retourné). */
  const [kickAt, setKickAt] = useState<number | null>(null)
  const kickBuzz = useRef(false)
  const [, setFrame] = useState(0)
  const fullBuzz = useRef(false)

  const me: DodgePlayerSnap | undefined = snap?.players.find((p) => p.slot === idx)
  const launcher = launcherOf(me?.launcher ?? 'blaze')
  const out = me?.state === 'out'
  const playing = snap?.phase === 'play'
  const struggling = me?.state === 'struggle'
  const downed = me?.state === 'down'
  const locked = !playing || out || me?.state === 'stun' || downed || struggling

  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'dodge:state') setSnap(m.s)
        else if (m.t === 'event' && m.p === idx) {
          if (m.kind === 'hit-dealt') vibrate(20)
          else if (m.kind === 'hit-taken') {
            vibrate(60)
            setFlash((f) => f + 1)
          } else if (m.kind === 'hit-strong') {
            vibrate([90, 40, 140])
            setFlash((f) => f + 1)
          } else if (m.kind === 'ko') vibrate([300, 80, 400])
          else if (m.kind === 'catch') vibrate([30, 30, 60])
          else if (m.kind === 'caught') {
            vibrate(220)
            setFlash((f) => f + 1)
          } else if (m.kind === 'bonus') vibrate([30, 30, 30])
          else if (m.kind === 'tackle') vibrate(40)
          else if (m.kind === 'tackled') {
            vibrate([120, 40, 80])
            setFlash((f) => f + 1)
          } else if (m.kind === 'struggle') vibrate([50, 30, 50])
          else if (m.kind === 'hunt') vibrate([80, 50, 80, 50, 160])
          else if (m.kind === 'jammed') vibrate([30, 20, 30, 20, 30, 20, 120])
        }
      }),
    [idx],
  )

  // Joystick : 20 envois par seconde
  useEffect(() => {
    const id = window.setInterval(() => send({ t: 'input', p: idx, jx: stick.current.x, jy: stick.current.y, guard: false }), 50)
    return () => window.clearInterval(id)
  }, [idx])

  // Charge (Lancer ou Pied) : animation locale et vibreur à 100 %
  useEffect(() => {
    if (pressAt === null && kickAt === null) return
    let raf = 0
    const loop = () => {
      const now = performance.now()
      if (pressAt !== null && (now - pressAt) / 1000 >= DODGE.chargeTime && !fullBuzz.current) {
        fullBuzz.current = true
        vibrate([40, 30, 40])
      }
      if (kickAt !== null && (now - kickAt) / 1000 >= DODGE.kick.bigHold && !kickBuzz.current) {
        kickBuzz.current = true
        vibrate([60, 30, 60])
      }
      setFrame((f) => f + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [pressAt, kickAt])

  // Balle perdue (touché, manche finie) : la charge s'arrête
  useEffect(() => {
    if (!me?.holding || locked) {
      setPressAt(null)
      setKickAt(null)
    }
  }, [me?.holding, locked])

  const charge = pressAt === null ? -1 : Math.min(1, (performance.now() - pressAt) / 1000 / DODGE.chargeTime)
  const full = charge >= 1

  const kick = kickAt === null ? -1 : Math.min(1, (performance.now() - kickAt) / 1000 / DODGE.kick.bigHold)
  const scissor = kick >= 1

  const onAction = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (locked || !me) return
    if (me.holding) {
      if (kickAt !== null) return
      e.currentTarget.setPointerCapture(e.pointerId)
      fullBuzz.current = false
      setPressAt(performance.now())
      vibrate(12)
      send({ t: 'dodge:throw', p: idx, act: 'press' })
    } else {
      // Attraper : appui (posture), maintenu près d'un porteur (arracher), relâché au lever du doigt
      e.currentTarget.setPointerCapture(e.pointerId)
      vibrate(25)
      send({ t: 'dodge:catch', p: idx, act: 'press' })
    }
  }
  const onCatchUp = () => send({ t: 'dodge:catch', p: idx, act: 'release' })
  /** Lutte : chaque appui compte (la console ajoute l'effort). */
  const onStruggle = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (!struggling) return
    vibrate(14)
    send({ t: 'dodge:catch', p: idx, act: 'press' })
  }
  const onRelease = () => {
    if (pressAt === null) return
    setPressAt(null)
    vibrate(full ? [20, 20, 60] : 15)
    send({ t: 'dodge:throw', p: idx, act: 'release' })
  }
  /** Pied : appui court, frappe en course ; maintenu jusqu'au bout de la jauge, retourné acrobatique. */
  const onKick = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (locked || !me?.holding || pressAt !== null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    kickBuzz.current = false
    setKickAt(performance.now())
    vibrate(12)
    send({ t: 'dodge:kick', p: idx, act: 'press' })
  }
  const onKickUp = () => {
    if (kickAt === null) return
    setKickAt(null)
    vibrate(scissor ? [30, 20, 90] : 18)
    send({ t: 'dodge:kick', p: idx, act: 'release' })
  }
  const onDash = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (locked || !me || me.dashCd > 0.01) return
    vibrate(18)
    send({ t: 'dash', p: idx, jx: stick.current.x, jy: stick.current.y })
  }

  const dashReady = !!me && me.dashCd <= 0.01
  const holding = !!me?.holding
  const gold = holding && snap?.gold === idx
  const pct = Math.round((charge < 0 ? 0 : charge) * 100)

  let overlay = null
  if (!snap || !me) overlay = { icon: <Tv size={40} />, title: 'Regardez la TV', text: 'La manche se prépare…' }
  else if (snap.phase === 'intro') overlay = { icon: <Tv size={40} />, title: `Manche ${snap.round}`, text: 'Prêts ? Regardez la TV !' }
  else if (snap.phase === 'roundEnd') overlay = { icon: <Tv size={40} />, title: 'Fin de la manche', text: 'La suivante arrive…', skip: true }
  else if (snap.phase === 'matchEnd') overlay = { icon: <Tv size={40} />, title: 'Fin de la partie', text: 'Regardez la TV !' }

  return (
    <div className={`${styles.root} ${holding ? styles.rootBall : ''} ${gold ? styles.rootGold : ''}`} style={{ ['--c' as string]: player.color, ['--a' as string]: launcher.accent }}>
      <RotateHint />
      {flash > 0 && <div key={flash} className={styles.hitFlash} />}

      <section className={styles.left}>
        <header className={styles.leftHead}>
          <span className={base.who}>
            J{idx + 1} • {player.name}
          </span>
          <span className={`${styles.hands} ${holding ? styles.handsBall : ''}`}>
            {gold ? (
              <>
                <Trophy size={14} /> Balle d’or !
              </>
            ) : holding ? (
              <>
                <Vibrate size={14} /> Balle en main
              </>
            ) : (
              'Mains vides'
            )}
          </span>
        </header>
        <FloatingStick
          disabled={locked}
          onMove={(x, y) => {
            stick.current = { x, y }
          }}
        />
        <footer className={`${styles.leftFoot} ${full ? styles.leftFootHot : ''}`}>{me?.jam ? 'Brouillé : joystick inversé !' : full ? 'Vibreur : Super-Tir chargé !' : gold ? 'Vous êtes la cible !' : snap?.hunt ? 'Chasse à l’or : une seule balle !' : 'Joystick flottant 360°'}</footer>
      </section>

      <section className={styles.right}>
        <button
          type="button"
          className={`${styles.dash} ${dashReady ? styles.dashReady : ''}`}
          onPointerDown={onDash}
          onContextMenu={(e) => e.preventDefault()}
          style={{ ['--cd' as string]: me?.dashCd ?? 0 }}
        >
          <span className={styles.dashFill} />
          <Zap size={30} />
          <span className={styles.dashText}>
            <b>Esquive (Dash)</b>
            <small>
              {dashReady ? 'Prêt' : 'Recharge'} • Cooldown {launcher.mods.dashCooldown.toFixed(1)}s
            </small>
          </span>
          <span className={styles.dashPct}>{dashReady ? 'PRÊT' : `${Math.round((1 - (me?.dashCd ?? 0)) * 100)}%`}</span>
        </button>

        {struggling ? (
          <button type="button" className={`${styles.action} ${styles.struggleBtn}`} onPointerDown={onStruggle} onContextMenu={(e) => e.preventDefault()}>
            <span className={styles.actionTitle}>
              <HandMetal size={48} /> LUTTE !
            </span>
            <span className={styles.struggleTrack}>
              <i style={{ width: `${Math.round((me?.struggle ?? 0.5) * 100)}%` }} />
            </span>
            <span className={styles.actionHint}>Tapez le plus vite possible !</span>
          </button>
        ) : holding ? (
          <div className={styles.ballBtns}>
            <button
              type="button"
              className={`${styles.action} ${styles.throw} ${full ? styles.throwFull : ''}`}
              onPointerDown={onAction}
              onPointerUp={onRelease}
              onPointerCancel={onRelease}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className={styles.actionTitle}>
                <Flame size={44} fill="currentColor" /> Lancer
              </span>
              <span className={styles.chargeTrack}>
                <i style={{ width: `${pct}%` }} />
              </span>
              <span className={styles.actionHint}>
                {charge < 0 ? 'Appui court : tir rapide • Maintenir : Super-Tir' : full ? 'Super-Tir chargé ! Relâchez !' : `Appui maintenu • Super-Tir ${pct} %`}
              </span>
            </button>
            <button
              type="button"
              className={`${styles.action} ${styles.kick} ${scissor ? styles.kickFull : ''}`}
              onPointerDown={onKick}
              onPointerUp={onKickUp}
              onPointerCancel={onKickUp}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className={styles.kickTitle}>
                <Footprints size={34} /> {scissor ? 'Retourné !' : 'Pied'}
              </span>
              <span className={styles.chargeTrack}>
                <i style={{ width: `${Math.round(Math.max(0, kick) * 100)}%` }} />
              </span>
              <span className={styles.actionHint}>{scissor ? 'Relâchez !' : kick < 0 ? 'Plus lent, plus fort' : 'Maintenir : retourné'}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={`${styles.action} ${styles.catch} ${me?.state === 'catch' ? styles.catchOn : ''}`}
            onPointerDown={onAction}
            onPointerUp={onCatchUp}
            onPointerCancel={onCatchUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Hand size={52} />
            <span className={styles.actionBig}>
              Attraper /<br />
              Intercepter
            </span>
            <span className={styles.actionHint}>Posture {launcher.mods.catchWindow.toFixed(1)}s • Maintenir près d’un porteur : arracher la balle</span>
          </button>
        )}
      </section>

      {downed && !overlay && (
        <div className={styles.downTag}>
          <b>À terre !</b> Vous vous relevez…
        </div>
      )}
      {me && snap && out && !overlay && me.ghost && <GhostPanel me={me} snap={snap} />}
      {me?.jam && !out && !overlay && <div className={styles.jamFx} />}
      {out && !overlay && !me?.ghost && (
        <div className={styles.overlay}>
          <div className={styles.overlayIcon}>
            <Skull size={44} />
          </div>
          <h1>Éliminé !</h1>
          <p>Commandes verrouillées · regardez la fin de la manche sur la TV</p>
        </div>
      )}
      {overlay && (
        <div className={styles.overlay}>
          <div className={styles.overlayIcon}>{overlay.icon}</div>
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
