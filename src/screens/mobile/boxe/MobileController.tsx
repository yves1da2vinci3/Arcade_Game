import { useCallback, useEffect, useRef, useState } from 'react'
import { FastForward, Footprints, Grab, Hand, LogOut, Maximize2, RotateCcw, Settings, Shield, Snail, Swords, Tv, X, Zap } from 'lucide-react'
import { KITS, TECH_COLORS, buttonMove, seqLabel, type ActionId } from '../../../game/boxe/kits'
import { CHARACTERS } from '../../../game/boxe/characters'
import { send } from '../../../net/bus'
import type { ForcedState } from '../../../net/bus'
import type { TrainCmd } from '../../../net/protocol'
import { TRAIN_DIFFS } from '../../../game/boxe/config'
import { CooldownBtn, GrabPad, GuardPad, Joystick, StrikePad } from './Controls'
import { LinkDot } from '../../LinkDot'
import { useController, vibrate, type PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import { enterFullscreen } from '../fullscreen'
import styles from './MobileController.module.css'

const FORCE_CYCLE: { s: ForcedState; label: string }[] = [
  { s: 'normal', label: 'Normal' },
  { s: 'stun', label: 'Étourdi' },
  { s: 'danger', label: 'Danger' },
  { s: 'ko', label: 'K.O.' },
]

/** Libellé d'un gros bouton : nom du coup, sur une ou deux lignes. */
const padLabel = (lines: [string, string?]) => (
  <>
    {lines[0]}
    {lines[1] && (
      <>
        <br />
        {lines[1]}
      </>
    )}
  </>
)

const CHEERS = ['👏', '🔥', '💪', '🥊', '🎉']
const BOOS = ['🍅', '👎', '😱', '🤡', '💤']

/** Bouton de débogage « Simuler état » : seulement en développement. */
const DEV = import.meta.env.DEV

export function MobileController({ player }: { player: PadPlayer }) {
  const idx = player.slot
  const { me, tv, phase, flash, force, danger, train, cue } = useController(player)
  /** Hôte en entraînement : panneau des réglages du patin. */
  const [panel, setPanel] = useState(false)
  const trainCmd = (cmd: TrainCmd) => {
    vibrate(15)
    send({ t: 'train', p: idx, cmd })
  }
  const input = useRef({ jx: 0, jy: 0, guard: false })
  const [guard, setGuard] = useState(false)
  const [forceIdx, setForceIdx] = useState(0)
  const [hitFx, setHitFx] = useState(0)
  const stunned = me.state === 'stun'
  const ko = me.state === 'ko'
  const locked = stunned || ko

  // État du joystick et de la garde : envoi régulier (20 Hz), et tout de suite quand la garde change ou que le
  // joystick change franchement de direction (la garde parfaite se joue à quelques centièmes)
  const sent = useRef({ jx: 0, jy: 0 })
  const sendInput = useCallback(() => {
    const i = input.current
    sent.current = { jx: i.jx, jy: i.jy }
    send({ t: 'input', p: idx, jx: i.jx, jy: i.jy, guard: i.guard })
  }, [idx])
  useEffect(() => {
    const id = window.setInterval(sendInput, 50)
    return () => window.clearInterval(id)
  }, [sendInput])

  useEffect(() => {
    if (flash) setHitFx(flash)
  }, [flash])

  // Secouer le téléphone = spéciale (si le capteur est disponible)
  useEffect(() => {
    let last = 0
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration
      if (!a || locked) return
      const g = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)
      const now = performance.now()
      if (g > 22 && now - last > 700) {
        last = now
        vibrate([20, 20, 50])
        send({ t: 'action', p: idx, a: 'SP' })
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

  // Coups du perso : noms des boutons, recharges, combos
  const kit = KITS[me.char]
  const character = CHARACTERS[me.char]
  const press = (a: ActionId) => send({ t: 'action', p: idx, a })
  const cooldownBtns: { a: ActionId; color: string; special?: boolean }[] = [
    { a: 'T1', color: TECH_COLORS[0] },
    { a: 'T2', color: TECH_COLORS[1] },
    { a: 'SP', color: character.accent, special: true },
  ]
  const down = me.state === 'down'

  const status = ko ? 'K.O.' : stunned ? 'Étourdi !' : down ? 'Au tapis !' : me.combo >= 2 ? `Combo ×${me.combo}` : danger ? 'Danger !' : guard ? 'Garde' : null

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
          <LinkDot slot={idx} always />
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
        {train && <span className={styles.trainChip}>ENTRAÎNEMENT</span>}
        {train && player.host && (
          <button type="button" className={styles.iconBtn} onClick={() => setPanel(true)} aria-label="Réglages de l’entraînement">
            <Settings size={18} />
          </button>
        )}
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
            if (Math.hypot(x - sent.current.jx, y - sent.current.jy) > 0.35) sendInput()
          }}
          onDash={(x, y) => send({ t: 'dash', p: idx, jx: x, jy: y })}
          dashCd={me.dash}
          dashColor={character.accent}
          dashHot={character.mods.dashCooldown < 1.5}
          snapDash={guard}
        />
        <div className={styles.right}>
          <div className={styles.pads}>
            <StrikePad side="L" disabled={locked} icon={<Hand size={30} />} label={padLabel(buttonMove(kit, 'L').label)} hint="GAUCHE" onPress={() => press('L')} />
            <StrikePad side="R" disabled={locked} icon={<Swords size={30} />} label={padLabel(buttonMove(kit, 'R').label)} hint="DROITE" onPress={() => press('R')} />
          </div>
          <div className={styles.moves}>
            {cooldownBtns.map((b, i) => {
              const m = buttonMove(kit, b.a)
              return <CooldownBtn key={b.a} lines={m.label} color={b.color} cd={me.cd[i]} seconds={m.cooldown} special={b.special} disabled={locked} onPress={() => press(b.a)} />
            })}
          </div>
          <div className={styles.lower}>
            <GuardPad
              disabled={locked}
              active={guard || me.guard}
              onChange={(v) => {
                setGuard(v)
                input.current.guard = v
                sendInput()
              }}
            >
              <Shield size={24} />
              <span className={styles.guardLabel}>GARDE</span>
              {/* Mains collantes (Lotus) : la garde levée au bon moment dévie le coup */}
              <span className={styles.guardHint}>{character.mods.parry ? 'Au bon moment = dévie' : 'Maintenir'}</span>
            </GuardPad>
            {/* Saisie : bat la garde, perd contre un coup ; appuyer quand on est saisi = se dégager */}
            <GrabPad disabled={locked} alert={me.state === 'held' || cue?.tone === 'grabbed'} onPress={() => send({ t: 'grab', p: idx })}>
              <Grab size={24} />
              <span className={styles.guardLabel}>SAISIE</span>
            </GrabPad>
          </div>
        </div>
      </main>

      <footer className={styles.footer}>
        <span className={`${styles.link} ${tv ? styles.linkOn : ''}`}>{tv ? '● Connecté à la TV' : '○ En attente de la TV…'}</span>
        <span className={styles.hint}>
          Combos :{' '}
          {kit.combos.map((c) => (
            <span key={c.name} className={styles.comboHint}>
              <b>{seqLabel(c.seq)}</b> {c.name}
            </span>
          ))}
        </span>
        {DEV && (
          <button type="button" className={styles.simBtn} onClick={cycleForce}>
            Simuler état : <strong>{FORCE_CYCLE[forceIdx].label}</strong>
          </button>
        )}
      </footer>

      {cue && (
        <div key={cue.id} className={`${styles.cue} ${styles[`cue_${cue.tone}`]}`}>
          {cue.text}
        </div>
      )}

      {panel && train && player.host && (
        <div className={styles.trainPanel}>
          <div className={styles.trainTitle}>Entraînement · le patin</div>
          <div className={styles.trainRow}>
            {TRAIN_DIFFS.map((d) => (
              <button key={d.id} type="button" className={`${styles.trainBtn} ${train.diff === d.id ? styles.trainOn : ''}`} onClick={() => trainCmd(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <div className={styles.trainRow}>
            <button type="button" className={styles.trainBtn} onClick={() => trainCmd('reset')}>
              <RotateCcw size={20} /> Reset patin
            </button>
            <button type="button" className={`${styles.trainBtn} ${train.slow ? styles.trainOn : ''}`} onClick={() => trainCmd('slow')}>
              <Snail size={20} /> Esquives lentes {train.slow ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className={styles.trainRow}>
            <button
              type="button"
              className={`${styles.trainBtn} ${styles.trainQuit}`}
              onClick={() => {
                vibrate([20, 30, 20])
                send({ t: 'host', cmd: 'salon' })
              }}
            >
              <LogOut size={20} /> Quitter (salon)
            </button>
            <button type="button" className={styles.trainBtn} onClick={() => setPanel(false)}>
              <X size={20} /> Fermer
            </button>
          </div>
        </div>
      )}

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
