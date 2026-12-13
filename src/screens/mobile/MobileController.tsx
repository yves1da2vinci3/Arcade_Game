import { useEffect, useRef, useState } from 'react'
import { FastForward, Footprints, Hand, Maximize2, Shield, Swords, Tv, Zap } from 'lucide-react'
import { STRIKE_COLORS, type StrikeId } from '../../game/config'
import { CHARACTERS } from '../../game/characters'
import { send } from '../../net/bus'
import type { ForcedState } from '../../net/bus'
import { GuardPad, Joystick, PunchPad } from './Controls'
import { useController, vibrate, type PadPlayer } from './useController'
import { RotateHint } from './RotateHint'
import { enterFullscreen } from './fullscreen'
import styles from './MobileController.module.css'

const FORCE_CYCLE: { s: ForcedState; label: string }[] = [
  { s: 'normal', label: 'Normal' },
  { s: 'stun', label: 'Étourdi' },
  { s: 'danger', label: 'Danger' },
  { s: 'ko', label: 'K.O.' },
]

const MOVE_BTNS: { id: StrikeId; lines: [string, string]; color: string }[] = [
  { id: 'frontKick', lines: ['FRONT', 'KICK'], color: STRIKE_COLORS.frontKick },
  { id: 'highKick', lines: ['HIGH', 'KICK'], color: STRIKE_COLORS.highKick },
  { id: 'elbow', lines: ['COUDE', ''], color: STRIKE_COLORS.elbow },
  { id: 'superman', lines: ['SUPER', 'MAN'], color: STRIKE_COLORS.superman },
]

const CHEERS = ['👏', '🔥', '💪', '🥊', '🎉']
const BOOS = ['🍅', '👎', '😱', '🤡', '💤']

/** Bouton de débogage « Simuler état » : seulement en développement. */
const DEV = import.meta.env.DEV

export function MobileController({ player }: { player: PadPlayer }) {
  const idx = player.slot
  const { me, tv, phase, flash, force, danger } = useController(player)
  const input = useRef({ jx: 0, jy: 0, guard: false })
  const [guard, setGuard] = useState(false)
  const [forceIdx, setForceIdx] = useState(0)
  const [hitFx, setHitFx] = useState(0)
  const moveSide = useRef<'L' | 'R'>('R')
  const stunned = me.state === 'stun'
  const ko = me.state === 'ko'
  const locked = stunned || ko

  // Envoi périodique de l'état du joystick et de la garde (20 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const i = input.current
      send({ t: 'input', p: idx, jx: i.jx, jy: i.jy, guard: i.guard })
    }, 50)
    return () => window.clearInterval(id)
  }, [idx])

  useEffect(() => {
    if (flash) setHitFx(flash)
  }, [flash])

  // Secouer le téléphone = uppercut (si le capteur est disponible)
  useEffect(() => {
    let last = 0
    let side: 'L' | 'R' = 'R'
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration
      if (!a || locked) return
      const g = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)
      const now = performance.now()
      if (g > 22 && now - last > 700) {
        last = now
        side = side === 'L' ? 'R' : 'L'
        vibrate([20, 20, 50])
        send({ t: 'action', p: idx, a: 'charge', side })
        window.setTimeout(() => send({ t: 'action', p: idx, a: 'uppercut', side }), 520)
      }
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [idx, locked])

  const goFullscreen = async () => {
    try {
      await enterFullscreen()
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      await o.lock?.('landscape')
    } catch {
      /* non supporté : sans conséquence */
    }
    const DM = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
    DM.requestPermission?.().catch(() => undefined)
  }

  const cycleForce = () => {
    const next = (forceIdx + 1) % FORCE_CYCLE.length
    setForceIdx(next)
    force(FORCE_CYCLE[next].s)
  }

  const emote = (list: string[]) => {
    vibrate(15)
    send({ t: 'emote', p: idx, emoji: list[Math.floor(Math.random() * list.length)] })
  }

  const status = ko ? 'K.O.' : stunned ? 'Étourdi !' : danger ? 'Danger !' : guard ? 'Garde' : null

  return (
    <div
      className={`${styles.root} ${danger ? styles.dangerMode : ''} ${stunned ? styles.stunMode : ''}`}
      style={{ ['--c' as string]: me.color }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <RotateHint />
      {hitFx > 0 && <div key={hitFx} className={styles.hitFlash} />}

      <header className={styles.header}>
        <div className={styles.who}>
          <span className={styles.avatar}>{me.name[0]}</span>
          {me.name} · {CHARACTERS[me.char].name}
        </div>
        <div className={styles.bars}>
          <div className={styles.lifeRow}>
            <span className={styles.lifeLabel}>VIE</span>
            <div className={styles.lifeTrack}>
              <div className={styles.lifeFill} style={{ width: `${me.hp}%` }} />
            </div>
            <span className={styles.lifePct}>{Math.round(me.hp)}%</span>
          </div>
          <div className={styles.stRow}>
            <span className={styles.lifeLabel}>END.</span>
            <div className={styles.stTrack}>
              <div className={styles.stFill} style={{ width: `${me.stamina}%` }} />
            </div>
            {me.power > 0 && (
              <span className={styles.buff}>
                <Zap size={12} /> x2
              </span>
            )}
            {me.speed > 0 && (
              <span className={`${styles.buff} ${styles.buffSpeed}`}>
                <Footprints size={12} />
              </span>
            )}
          </div>
        </div>
        {status && <span className={`${styles.status} ${guard && !locked && !danger ? styles.statusGuard : ''}`}>{status}</span>}
        <button type="button" className={styles.iconBtn} onClick={goFullscreen} aria-label="Plein écran">
          <Maximize2 size={18} />
        </button>
      </header>

      <main className={styles.main}>
        <Joystick
          disabled={locked}
          onMove={(x, y) => {
            input.current.jx = x
            input.current.jy = y
          }}
          onDash={(x, y) => send({ t: 'dash', p: idx, jx: x, jy: y })}
        />
        <div className={styles.right}>
          <div className={styles.pads}>
            <PunchPad
              side="L"
              disabled={locked}
              icon={<Hand size={34} />}
              label={
                <>
                  COUP
                  <br />
                  GAUCHE
                </>
              }
              onAction={(a) => send({ t: 'action', p: idx, a, side: 'L' })}
            />
            <PunchPad
              side="R"
              disabled={locked}
              icon={<Swords size={34} />}
              label={
                <>
                  COUP
                  <br />
                  DROIT
                </>
              }
              onAction={(a) => send({ t: 'action', p: idx, a, side: 'R' })}
            />
          </div>
          <div className={styles.moves}>
            {MOVE_BTNS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`${styles.moveBtn} ${locked ? styles.disabled : ''}`}
                style={{ ['--mc' as string]: m.color }}
                disabled={locked}
                onPointerDown={(e) => {
                  e.preventDefault()
                  if (locked) return
                  vibrate(16)
                  const side = moveSide.current
                  moveSide.current = side === 'L' ? 'R' : 'L'
                  send({ t: 'action', p: idx, a: m.id, side })
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                {m.lines[0]}
                {m.lines[1] && (
                  <>
                    <br />
                    {m.lines[1]}
                  </>
                )}
              </button>
            ))}
          </div>
          <GuardPad
            disabled={locked}
            active={guard || me.guard}
            onChange={(v) => {
              setGuard(v)
              input.current.guard = v
            }}
          >
            <Shield size={24} />
            <span className={styles.guardLabel}>GARDE</span>
            <span className={styles.guardHint}>Maintenir</span>
          </GuardPad>
        </div>
      </main>

      <footer className={styles.footer}>
        <span className={`${styles.link} ${tv ? styles.linkOn : ''}`}>{tv ? '● Connecté à la TV' : '○ En attente de la TV…'}</span>
        <span className={styles.hint}>Front kick, high kick, coude, superman sous les coups</span>
        {DEV && (
          <button type="button" className={styles.simBtn} onClick={cycleForce}>
            Simuler état : <strong>{FORCE_CYCLE[forceIdx].label}</strong>
          </button>
        )}
      </footer>

      {phase === 'entrance' && (
        <div className={styles.waitOverlay}>
          <Tv size={46} />
          <div className={styles.waitTitle}>Regardez la TV !</div>
          <div className={styles.waitSub}>
            Entrée des boxeurs sur le ring. Vous êtes <b>{CHARACTERS[me.char].name}</b>, la manette s’active au gong.
          </div>
          {player.host && (
            <button
              className={styles.skipBtn}
              onClick={() => {
                vibrate(15)
                send({ t: 'skip', p: player.slot })
              }}
            >
              <FastForward size={22} /> Passer
            </button>
          )}
        </div>
      )}

      {stunned && (
        <div className={styles.stunOverlay}>
          <div className={styles.stunStars}>💫 ⭐ 💫</div>
          <div className={styles.stunText}>ÉTOURDI !</div>
          <div className={styles.stunSub}>Commandes bloquées 1,5 s — reprenez votre souffle</div>
        </div>
      )}

      {ko && (
        <div className={styles.koOverlay}>
          <div className={styles.koTitle}>K.O. !</div>
          <div className={styles.koSub}>Vous êtes au tapis. Mettez l’ambiance depuis le bord du ring :</div>
          <div className={styles.koBtns}>
            <button type="button" className={`${styles.koBtn} ${styles.cheer}`} onClick={() => emote(CHEERS)}>
              👏 Encourager
            </button>
            <button type="button" className={`${styles.koBtn} ${styles.boo}`} onClick={() => emote(BOOS)}>
              👎 Huer
            </button>
          </div>
          <div className={styles.koEmojis}>
            {[...CHEERS, ...BOOS].map((e) => (
              <button key={e} type="button" onClick={() => send({ t: 'emote', p: idx, emoji: e })}>
                {e}
              </button>
            ))}
          </div>
          {DEV && (
            <button type="button" className={styles.simBtn} onClick={cycleForce}>
              Simuler état : <strong>{FORCE_CYCLE[forceIdx].label}</strong>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
