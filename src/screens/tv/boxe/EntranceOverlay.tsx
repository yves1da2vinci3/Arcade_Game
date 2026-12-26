/**
 * Habillage des entrées façon jeu de combat d'arcade, par-dessus la scène 3D :
 * bandes cinéma, réplique sous-titrée tapée lettre à lettre pendant le gros plan, puis
 * arrêt sur image (flash, fond désaturé, nom géant qui claque) sur la pose signature.
 * Après la dernière entrée : écran « VS » à 2 combattants, « Mêlée générale » au-delà.
 *
 * Lit la simulation à chaque image (les instantanés du HUD, à 10 Hz, sont trop lents pour caler
 * les plans) et ne se redessine que quand l'affichage change.
 */
import { useEffect, useState } from 'react'
import { Bot } from 'lucide-react'
import type { BoxingSim } from '../../../game/boxe/sim'
import type { PlayerSnapshot } from '../../../net/bus'
import { CHARACTERS } from '../../../game/boxe/characters'
import { ENTRANCE_FREEZE } from '../../../three/boxe/boxer/showClips'
import { ENTRANCE_CLOSE_END, entranceShot } from '../../../three/boxe/spotlight'
import { ENTRANCE_WALK } from '../../../three/boxe/boxer/showClips'
import { sfx } from '../../../audio/sfx'
import { speak } from '../../../audio/voices'
import styles from './EntranceOverlay.module.css'

interface View {
  /** Boxeur présenté ; `n` (nombre de combattants) = écran VS ; -1 = pas d'entrée. */
  who: number
  shot: number
  frozen: boolean
  /** Lettres de la réplique déjà affichées. */
  typed: number
}

const NONE: View = { who: -1, shot: 0, frozen: false, typed: 0 }

function readView(sim: BoxingSim): View {
  if (sim.phase !== 'entrance') return NONE
  const who = sim.entranceWho
  if (who >= sim.fighters.length) return { who, shot: 0, frozen: false, typed: 0 }
  const p = sim.entranceT / sim.entranceTime
  const shot = entranceShot(p)
  // La réplique s'écrit sur les deux premiers tiers du gros plan, puis reste affichée
  const q = (p - ENTRANCE_WALK) / (ENTRANCE_CLOSE_END - ENTRANCE_WALK)
  const quote = CHARACTERS[sim.fighters[who].char].quote
  const typed = shot === 1 ? Math.round(Math.min(1, Math.max(0, (q - 0.1) / 0.6)) * quote.length) : 0
  return { who, shot, frozen: p >= ENTRANCE_FREEZE, typed }
}

const same = (a: View, b: View) => a.who === b.who && a.shot === b.shot && a.frozen === b.frozen && a.typed === b.typed

export function EntranceOverlay({ sim, players }: { sim: BoxingSim; players: PlayerSnapshot[] }) {
  const [view, setView] = useState<View>(() => readView(sim))

  useEffect(() => {
    let raf = 0
    let last = readView(sim)
    const tick = () => {
      const v = readView(sim)
      if (!same(v, last)) {
        // Sons de mise en scène : nouveau boxeur (clameur), changement de plan (souffle), arrêt sur image (impact)
        const n = sim.fighters.length
        if (v.who !== last.who && v.who >= 0 && v.who < n) sfx.swell()
        else if (v.who === last.who && v.shot !== last.shot) {
          sfx.whoosh()
          // Gros plan : la réplique écrite à l'écran est aussi dite
          if (v.shot === 1) speak(sim.fighters[v.who].char, 'entrance')
        }
        if ((v.frozen && !last.frozen) || (v.who === n && last.who !== n)) sfx.slam()
        last = v
        setView(v)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [sim])

  if (view.who < 0) return null
  const n = sim.fighters.length

  // Écran final : VS ou mêlée générale
  if (view.who >= n) {
    const list = players.slice(0, n)
    return (
      <div className={styles.root}>
        <Bars />
        {n === 2 ? (
          <div className={styles.versus}>
            <VsName p={list[0]} side="left" />
            <div className={styles.vs}>VS</div>
            <VsName p={list[1]} side="right" />
          </div>
        ) : (
          <div className={styles.melee}>
            <div className={styles.meleeTitle}>Mêlée générale</div>
            <div className={styles.meleeRow}>
              {list.map((p, i) => (
                <div key={i} className={styles.meleeName} style={{ ['--c' as string]: p.color, animationDelay: `${0.12 + i * 0.07}s` }}>
                  {CHARACTERS[p.char].name}
                  <span>{p.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  const p = players[view.who]
  if (!p) return null
  const c = CHARACTERS[p.char]
  const tag = (
    <>
      {p.bot ? <Bot size={22} /> : `J${p.slot + 1}`} · {p.name}
    </>
  )
  return (
    <div className={`${styles.root} ${view.frozen ? styles.frozen : ''}`} style={{ ['--c' as string]: p.color, ['--a' as string]: c.accent }}>
      <Bars />
      {view.shot === 0 && (
        <div key={`walk${view.who}`} className={styles.walkTag}>
          {tag}
        </div>
      )}
      {view.shot === 1 && (
        <div key={`quote${view.who}`} className={styles.subtitle}>
          <span className={styles.speaker}>{c.name}</span>
          <span className={styles.quote}>
            {c.quote.slice(0, view.typed)}
            <span className={styles.ghost}>{c.quote.slice(view.typed)}</span>
          </span>
        </div>
      )}
      {view.frozen && (
        <>
          <div key={`flash${view.who}`} className={styles.flash} />
          <div key={`name${view.who}`} className={styles.nameCard}>
            <div className={styles.name}>{c.name}</div>
            <div className={styles.style}>{c.className}</div>
            <div className={styles.player}>{tag}</div>
          </div>
        </>
      )}
    </div>
  )
}

function Bars() {
  return (
    <>
      <div className={`${styles.bar} ${styles.barTop}`} />
      <div className={`${styles.bar} ${styles.barBottom}`} />
    </>
  )
}

function VsName({ p, side }: { p: PlayerSnapshot | undefined; side: 'left' | 'right' }) {
  if (!p) return null
  const c = CHARACTERS[p.char]
  return (
    <div className={`${styles.vsName} ${styles[side]}`} style={{ ['--c' as string]: p.color, ['--a' as string]: c.accent }}>
      <div className={styles.vsChar}>{c.name}</div>
      <div className={styles.vsPlayer}>
        {p.name} · {c.className}
      </div>
    </div>
  )
}
