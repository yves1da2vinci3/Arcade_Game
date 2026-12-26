import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowLeftRight, CheckCircle2, ChevronLeft, ChevronRight, FastForward, Lock } from 'lucide-react'
import { listen, send, type RoomView } from '../../../net/bus'
import { CHASE_CHARS } from '../../../game/chase/chars'
import { CHASE_CHAR_IDS, type ChaseCharId } from '../../../game/chase/types'
import { TEAM_COLOR, TEAM_NAME } from '../../../game/relais/textes'
import type { RelaisPick } from '../../../game/relais/types'
import { ChasePortrait3D } from '../../../three/chase/ChasePortrait3D'
import { sfx } from '../../../audio/sfx'
import { BoutonRegles } from '../salon/ReglesPopup'
import { vibrate, type PadPlayer } from '../useController'
import d from '../commun/Manette.module.css'
import styles from './MobileRelais.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Un geste local s'affiche tout de suite, le temps que la TV réponde (ms). */
const TRUST = 700

/** Choix du perso et de l'équipe. La TV décide : l'écran suit ce qu'elle renvoie. */
export function MobileRelaisSelect({ view, player }: { view: RoomView; player: PadPlayer }) {
  const [picks, setPicks] = useState<RelaisPick[]>([])
  const [time, setTime] = useState<number | null>(null)
  const [mineNow, setMineNow] = useState<{ char: ChaseCharId; until: number } | null>(null)
  const swipe = useRef<number | null>(null)

  useEffect(
    () =>
      listen((m) => {
        if (m.t !== 'relais:select') return
        setPicks(m.picks)
        setTime(m.timeLeft)
        const char = m.picks.find((p) => p.slot === player.slot)?.char
        setMineNow((n) => (n && n.char !== char && performance.now() < n.until ? n : null))
      }),
    [player.slot],
  )

  const me = picks.find((p) => p.slot === player.slot)
  const locked = !!me?.locked
  const char = mineNow?.char ?? me?.char ?? 'blaze'
  const c = CHASE_CHARS[char]
  /** Un équipier a déjà verrouillé ce perso (un bot, lui, le laisse). */
  const taken = !!me && picks.some((p) => p !== me && p.team === me.team && !p.bot && p.locked && p.char === char)

  const change = (step: number) => {
    if (locked || !me) return
    const next = CHASE_CHAR_IDS[(CHASE_CHAR_IDS.indexOf(char) + step + CHASE_CHAR_IDS.length) % CHASE_CHAR_IDS.length]
    setMineNow({ char: next, until: performance.now() + TRUST })
    send({ t: 'relais:pick', p: player.slot, char: next, locked: false })
    sfx.hover()
    vibrate(8)
  }
  const lock = () => {
    send({ t: 'relais:pick', p: player.slot, char, locked: true })
    sfx.lock()
    vibrate([20, 30, 60])
  }
  const down = (e: PointerEvent) => {
    swipe.current = e.clientX
  }
  const up = (e: PointerEvent) => {
    if (swipe.current === null) return
    const dx = e.clientX - swipe.current
    swipe.current = null
    if (Math.abs(dx) > 40) change(dx < 0 ? 1 : -1)
  }

  return (
    <div className={d.selRoot} style={{ ['--c' as string]: player.color, ['--a' as string]: c.accent, ['--t' as string]: me ? TEAM_COLOR[me.team] : player.color }}>
      <PortraitCanvas front />
      <header className={d.selHead}>
        <span className={d.who}>
          J{player.slot + 1} • {player.name}
        </span>
        {me && (
          <span className={styles.teamName} style={{ color: TEAM_COLOR[me.team] }}>
            {TEAM_NAME[me.team]}
          </span>
        )}
        <BoutonRegles view={view} court />
        <span className={d.selTime}>{time !== null ? `${String(time).padStart(2, '0')} s` : ''}</span>
      </header>
      <main className={d.selMain} onPointerDown={down} onPointerUp={up}>
        <button type="button" className={d.arrow} onClick={() => change(-1)} disabled={locked} aria-label="Précédent">
          <ChevronLeft size={30} />
        </button>
        <ChasePortrait3D id={char} className={d.selPortrait} celebrate={locked ? 1 : 0} />
        <div className={d.selInfo}>
          <h1>{c.name}</h1>
          <p>{taken ? 'Déjà pris dans votre équipe' : 'Tous les persos courent et sautent pareil : seul le rôle compte.'}</p>
          <div className={d.selDots}>
            {CHASE_CHAR_IDS.map((id) => (
              <i key={id} className={id === char ? d.selDotOn : undefined} style={{ ['--a' as string]: CHASE_CHARS[id].accent }} />
            ))}
          </div>
        </div>
        <button type="button" className={d.arrow} onClick={() => change(1)} disabled={locked} aria-label="Suivant">
          <ChevronRight size={30} />
        </button>
      </main>
      <footer className={d.selFoot}>
        {locked ? (
          <span className={d.lockedNote}>
            <CheckCircle2 size={20} /> Verrouillé · regardez la TV
          </span>
        ) : (
          <>
            <button
              type="button"
              className={styles.team}
              data-on={me?.wish || undefined}
              disabled={!me}
              onClick={() => {
                vibrate(15)
                send({ t: 'relais:team', p: player.slot })
              }}
            >
              <ArrowLeftRight size={18} /> {me?.wish ? 'Demande envoyée' : 'Changer d’équipe'}
            </button>
            <button type="button" className={d.lockBtn} onClick={lock} disabled={!me || taken} style={taken ? { opacity: 0.45 } : undefined}>
              <Lock size={20} /> Verrouiller {c.name}
            </button>
          </>
        )}
        {player.host && picks.some((p) => p.locked && !p.bot) && (
          <button
            type="button"
            className={d.skipBtn}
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
