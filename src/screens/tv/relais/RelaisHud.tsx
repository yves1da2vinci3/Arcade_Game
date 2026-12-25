/** Affichage et sons d'une partie du Relais des Lanternes, communs à la TV et à la page d'essai /dev/relais. */
import { useEffect, useRef, type ReactNode } from 'react'
import { Anchor, Blocks, ChevronsUp, DoorClosed, Moon, Sparkles, Wind, type LucideIcon } from 'lucide-react'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import { chaseTrack } from '../../../audio/tracks'
import { ScaledStage } from '../../../components/ScaledStage'
import { R } from '../../../game/relais/config'
import type { RelaisSim, Runner } from '../../../game/relais/sim'
import { ROLE_NAME, TEAM_COLOR, TEAM_NAME, TRAP_INFO } from '../../../game/relais/textes'
import { TRAPS, type Role, type Team, type TrapId } from '../../../game/relais/types'
import styles from './RelaisHud.module.css'

export const TRAP_ICON: Record<TrapId, LucideIcon> = { vent: Wind, bloc: Blocks, panneau: DoorClosed }
export const ROLE_ICON: Record<Role, LucideIcon> = { sauteur: ChevronsUp, ancre: Anchor }
export const s1 = (v: number) => v.toFixed(1).replace('.', ',')

/** Chrono lu dans la simulation à chaque image. */
function Clock({ sim }: { sim: RelaisSim }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      if (ref.current) {
        ref.current.textContent = s1(sim.clock)
        ref.current.dataset.hot = sim.clock > R.cap - 10 ? '1' : ''
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [sim])
  return <div ref={ref} className={styles.clock} />
}

function TeamCard({ sim, team, who }: { sim: RelaisSim; team: Team; who: Props['who'] }) {
  const on = sim.teamTurn === team && sim.phase !== 'OVER'
  return (
    <div className={styles.team} data-on={on || undefined} data-side={team} style={{ ['--c' as string]: TEAM_COLOR[team] }}>
      <div className={styles.teamHead}>
        <b>{TEAM_NAME[team]}</b>
        <span>{s1(sim.total(team))} s</span>
      </div>
      {sim.players
        .filter((p) => p.team === team)
        .map((p) => {
          const Icon = p.rest ? Moon : ROLE_ICON[p.role]
          const w = who(p)
          return (
            <div key={p.idx} className={styles.mate} data-rest={p.rest || undefined}>
              <Icon size={26} />
              <b>{w.name}</b>
              <small>{p.rest ? 'Repos' : ROLE_NAME[p.role]}</small>
              {w.tag}
            </div>
          )
        })}
    </div>
  )
}

interface Props {
  sim: RelaisSim
  /** Nom et repère d'un joueur dans la carte de son équipe. */
  who: (p: Runner) => { name: string; tag: ReactNode }
  /** Touches de l'équipe qui attend, au clavier seulement : les trois pièges, puis le déclenchement. */
  trapKeys?: [string, string, string, string]
  /** Suite proposée sur l'écran de fin. */
  overNote?: string
  children?: ReactNode
}

/** À redessiner environ dix fois par seconde par l'écran qui l'affiche. */
export function RelaisHud({ sim, who, trapKeys, overNote, children }: Props) {
  const sec = sim.sec
  const last = sim.results[sim.results.length - 1]
  const trapTeam: Team = sim.teamTurn === 'A' ? 'B' : 'A'
  const TrapIcon = sim.trap.id ? TRAP_ICON[sim.trap.id] : null

  return (
    <ScaledStage className={styles.hud}>
      <div className={styles.top}>
        <TeamCard sim={sim} team="A" who={who} />
        <div className={styles.center}>
          <small>
            {sim.order.length > 1 ? `Section ${sim.turn + 1} sur ${sim.order.length}` : `Section ${sec.n}`} · {sec.name}
          </small>
          <Clock sim={sim} />
          <div className={styles.orbs}>
            {sim.orbs.map((o, i) => (
              <Sparkles key={i} size={24} data-got={!o || undefined} />
            ))}
          </div>
        </div>
        <TeamCard sim={sim} team="B" who={who} />
      </div>

      {sim.phase === 'INTRO' && (
        <div className={styles.title}>
          <small>Section {sim.order.length > 1 ? sim.turn + 1 : sec.n}</small>
          <b>{sec.name}</b>
        </div>
      )}

      {sim.phase === 'SABOTAGE_WINDOW' && (
        <div className={styles.sabotage} style={{ ['--c' as string]: TEAM_COLOR[trapTeam] }}>
          <h2>{TEAM_NAME[trapTeam]} choisit un piège</h2>
          <div>
            {TRAPS.map((id, i) => {
              const Icon = TRAP_ICON[id]
              return (
                <div key={id} className={styles.trapCard} data-on={sim.trap.id === id || undefined}>
                  <Icon size={54} />
                  <b>{TRAP_INFO[id].name}</b>
                  <small>{TRAP_INFO[id].text}</small>
                  {trapKeys && <kbd>{trapKeys[i]}</kbd>}
                </div>
              )
            })}
          </div>
          <i style={{ transform: `scaleX(${Math.max(0, 1 - sim.phaseT / R.sabotageTime)})` }} />
        </div>
      )}

      {sim.phase === 'ACTING' && sim.trap.id && TrapIcon && (
        <div className={styles.trapChip} data-step={sim.trap.step} style={{ ['--c' as string]: TEAM_COLOR[trapTeam] }}>
          <TrapIcon size={34} />
          <b>{sim.trap.step === 'used' ? 'Piège joué' : TRAP_INFO[sim.trap.id].name}</b>
          {trapKeys && sim.trap.step === 'ready' && <kbd>{trapKeys[3]}</kbd>}
        </div>
      )}

      {children}

      {sim.phase === 'RESULT' && last && (
        <div className={styles.result} style={{ ['--c' as string]: TEAM_COLOR[last.team] }}>
          <small>{TEAM_NAME[last.team]}</small>
          <b>{s1(last.time)} s</b>
          <span>
            {last.done ? `${s1(last.raw)} s` : 'Temps écoulé'} · {last.orbs} {last.orbs > 1 ? 'orbes' : 'orbe'} (−{last.orbs * R.orbBonus} s) · {last.falls} {last.falls > 1 ? 'chutes' : 'chute'} (+{last.falls * R.fallPenalty} s)
          </span>
        </div>
      )}

      {sim.phase === 'OVER' && (
        <div className={styles.result} style={{ ['--c' as string]: sim.winner ? TEAM_COLOR[sim.winner] : '#fff' }}>
          <small>{sim.winner ? 'Victoire' : 'Égalité'}</small>
          <b>{sim.winner ? TEAM_NAME[sim.winner] : 'Même temps'}</b>
          <span>
            {s1(sim.total('A'))} s contre {s1(sim.total('B'))} s{overNote}
          </span>
        </div>
      )}
    </ScaledStage>
  )
}

/** Musique et bruitages d'après les événements de la simulation. */
export function useRelaisSons(sim: RelaisSim) {
  useEffect(() => {
    music.play(chaseTrack('dojo'))
    return sim.on((e) => {
      if (e.type === 'phase') {
        if (e.phase === 'ACTING') sfx.fight()
        else if (e.phase === 'RESULT') sfx.cheer()
        else if (e.phase === 'OVER') music.play('victory')
      } else if (e.type === 'jump' || e.type === 'boost') sfx.swing(e.type === 'boost')
      else if (e.type === 'orb') sfx.bonusPick()
      else if (e.type === 'fall') sfx.stun()
      else if (e.type === 'gong') sfx.gong()
      else if (e.type === 'sync') sfx.dash()
      else if (e.type === 'catch' || e.type === 'tug') sfx.grab()
      else if (e.type === 'mech') sfx.lock()
      else if (e.type === 'trap') e.step === 'warn' ? sfx.beep(2) : e.step === 'on' && sfx.whoosh()
    })
  }, [sim])
}
