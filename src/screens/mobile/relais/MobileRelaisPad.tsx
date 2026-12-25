import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Anchor, Blocks, ChevronsUp, DoorClosed, FastForward, Hand, Moon, Tv, Wind } from 'lucide-react'
import { listen, send } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { ROLE_NAME, TEAM_COLOR, TEAM_NAME, TRAP_INFO } from '../../../game/relais/textes'
import { TRAPS, type RelaisAct, type RelaisJump, type RelaisSnapshot } from '../../../game/relais/types'
import { vibrate, type PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import { FloatingStick } from '../dodge/MobileDodgePad'
import d from '../dodge/MobileDodge.module.css'
import c from '../chase/MobileChase.module.css'
import styles from './MobileRelais.module.css'

const ACT: Record<RelaisAct, [title: string, hint: string]> = {
  manivelle: ['Manivelle', 'Restez appuyé'],
  levier: ['Levier', 'Appuyez une fois'],
  echelle: ['Courte échelle', 'Restez appuyé'],
  gong: ['Le gong !', 'Appuyez une fois'],
  planter: ['Se planter', 'Restez appuyé'],
  retenir: ['Retenir !', 'Vite, appuyez'],
  tenir: ['Tenir', 'Joystick : haut tire, bas déroule'],
}
const JUMP: Record<RelaisJump, [title: string, hint: string]> = {
  deux: ['Saut à deux', 'Appuyez ensemble'],
  monter: ['Monter', 'Dans les mains de l’Ancre'],
  lacher: ['Lâcher', 'Au bout de l’élan'],
  tirer: ['Tirer la corde', 'Restez appuyé'],
}
const TRAP_ICON = { vent: Wind, bloc: Blocks, panneau: DoorClosed }

/**
 * Manette du Relais des Lanternes (paysage). En piste : joystick, Sauter et Action, qui disent ce qu'ils font à cet
 * endroit. Pendant le tour des autres : choisir le piège, puis le déclencher. Équipe à trois : repos une section sur trois.
 */
export function MobileRelaisPad({ player }: { player: PadPlayer }) {
  const idx = player.slot
  const [snap, setSnap] = useState<RelaisSnapshot | null>(null)
  const [held, setHeld] = useState({ jump: false, act: false })
  const [flash, setFlash] = useState(0)
  const stick = useRef({ x: 0, y: 0 })
  const heldRef = useRef(held)

  const me = snap?.players.find((p) => p.slot === idx)
  const turn = !!me && snap!.teamTurn === me.team
  const playing = turn && !me!.rest && snap!.phase === 'ACTING'

  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'relais:state') setSnap(m.s)
        else if (m.t === 'event' && m.p === idx) {
          if (m.kind === 'bonus') vibrate(25)
          else if (m.kind === 'tag') vibrate([40, 30, 160])
          else if (m.kind === 'caught') vibrate([120, 40, 120])
          else if (m.kind === 'jammed') vibrate([60, 40, 60])
          else if (m.kind === 'stumble') {
            vibrate(200)
            setFlash((f) => f + 1)
          }
        }
      }),
    [idx],
  )

  const hold = (next: Partial<typeof held>) => {
    const h = { ...heldRef.current, ...next }
    if (h.jump === heldRef.current.jump && h.act === heldRef.current.act) return
    heldRef.current = h
    setHeld(h)
    send({ t: 'relais:btn', p: idx, ...h })
  }

  // Joystick : 20 envois par seconde ; boutons tenus rappelés deux fois par seconde
  useEffect(() => {
    if (!playing) return
    const a = window.setInterval(() => send({ t: 'input', p: idx, jx: stick.current.x, jy: stick.current.y, guard: false }), 50)
    const b = window.setInterval(() => send({ t: 'relais:btn', p: idx, ...heldRef.current }), 500)
    const free = () => hold({ jump: false, act: false })
    window.addEventListener('blur', free)
    document.addEventListener('visibilitychange', free)
    return () => {
      window.clearInterval(a)
      window.clearInterval(b)
      window.removeEventListener('blur', free)
      document.removeEventListener('visibilitychange', free)
      free()
      stick.current = { x: 0, y: 0 }
      send({ t: 'input', p: idx, jx: 0, jy: 0, guard: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, playing])

  const button = (k: 'jump' | 'act') => ({
    type: 'button' as const,
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      if (!playing) return
      e.currentTarget.setPointerCapture(e.pointerId)
      vibrate(12)
      hold({ [k]: true })
    },
    onPointerUp: () => hold({ [k]: false }),
    onPointerCancel: () => hold({ [k]: false }),
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
    'data-down': held[k] || undefined,
  })
  const tap = (go: () => void) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    vibrate(25)
    go()
  }

  const color = me ? TEAM_COLOR[me.team] : player.color
  const vars = { ['--c' as string]: player.color, ['--r' as string]: color, ['--k' as string]: color }
  const RoleIcon = me?.role === 'ancre' ? Anchor : ChevronsUp

  // Tour des autres : le piège
  if (snap && me && !turn && (snap.phase === 'SABOTAGE_WINDOW' || snap.phase === 'ACTING')) {
    const { id, step } = snap.trap
    const Icon = id ? TRAP_ICON[id] : Tv
    return (
      <div className={`${d.root} ${c.root}`} style={vars}>
        <RotateHint />
        <section className={styles.wait}>
          <h1>{snap.phase === 'SABOTAGE_WINDOW' ? 'Choisissez un piège' : `${TEAM_NAME[snap.teamTurn]} joue`}</h1>
          {snap.phase === 'SABOTAGE_WINDOW' ? (
            <div className={styles.traps}>
              {TRAPS.map((t) => {
                const I = TRAP_ICON[t]
                return (
                  <button key={t} type="button" className={styles.btn} data-down={id === t || undefined} onPointerDown={tap(() => send({ t: 'relais:trap', p: idx, id: t }))}>
                    <I size={44} />
                    <b>{TRAP_INFO[t].name}</b>
                    <small>{TRAP_INFO[t].text}</small>
                  </button>
                )
              })}
            </div>
          ) : (
            <button
              type="button"
              className={`${styles.btn} ${styles.fire}`}
              data-hot={step === 'ready' || undefined}
              data-idle={step === 'used' || undefined}
              data-down={step === 'warn' || step === 'on' || undefined}
              onPointerDown={tap(() => send({ t: 'relais:trap', p: idx }))}
            >
              <Icon size={64} />
              <b>{step === 'used' ? 'Piège joué' : id ? TRAP_INFO[id].name : ''}</b>
              <small>{step === 'ready' ? 'Appuyez au bon moment, une seule fois' : step === 'used' ? 'Regardez la TV' : 'Déclenché !'}</small>
            </button>
          )}
        </section>
      </div>
    )
  }

  let overlay: { icon: ReactNode; title: string; text: string; skip?: boolean } | null = null
  const tv = <Tv size={40} />
  if (!snap || !me) overlay = { icon: tv, title: 'Regardez la TV', text: 'La partie se prépare…' }
  else if (snap.phase === 'OVER') overlay = { icon: tv, title: 'Fin de la partie', text: 'Résultats sur la TV', skip: true }
  else if (snap.phase === 'RESULT') overlay = { icon: tv, title: 'Fin du passage', text: 'Temps sur la TV', skip: true }
  else if (me.rest) overlay = { icon: <Moon size={40} />, title: 'Repos', text: 'Vos deux équipiers jouent cette section. Vous reprenez à la suivante.' }
  else if (snap.phase !== 'ACTING')
    overlay = {
      icon: <RoleIcon size={44} />,
      title: turn ? `Vous êtes ${ROLE_NAME[me.role]}` : `${TEAM_NAME[snap.teamTurn]} commence`,
      text: turn ? snap.hint[me.role] : 'Préparez votre piège',
      skip: snap.phase === 'INTRO',
    }

  const act = me?.act ? ACT[me.act] : null
  const jump = me?.jump ? JUMP[me.jump] : null

  return (
    <div className={`${d.root} ${c.root}`} style={vars}>
      <RotateHint />
      {flash > 0 && <div key={flash} className={d.hitFlash} />}
      <section className={`${d.left} ${c.left}`}>
        <header className={c.head}>
          {me && <span className={c.rolePill}>{ROLE_NAME[me.role]}</span>}
          <span className={c.charName}>{me ? chaseCharOf(me.char).name : ''}</span>
          <span className={c.timeChip}>{(snap?.clock ?? 0).toFixed(1).replace('.', ',')} s</span>
        </header>
        <FloatingStick
          disabled={!playing}
          onMove={(x, y) => {
            stick.current = { x, y }
          }}
        />
        <footer className={styles.hint}>{me && snap ? snap.hint[me.role] : ''}</footer>
      </section>
      <section className={styles.right}>
        <button {...button('act')} className={styles.btn} style={{ ['--k' as string]: '#6fd8a0' }} data-hot={act ? true : undefined} data-idle={act ? undefined : true}>
          <b>
            <Hand size={34} /> {act?.[0] ?? 'Action'}
          </b>
          {act && <small>{act[1]}</small>}
        </button>
        <button {...button('jump')} className={styles.btn} style={{ ['--k' as string]: '#ffd21f' }} data-hot={jump ? true : undefined}>
          <b>
            <ChevronsUp size={40} /> {jump?.[0] ?? 'Sauter'}
          </b>
          <small>{jump?.[1] ?? 'Appui long : plus haut'}</small>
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
              className={d.skipBtn}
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
