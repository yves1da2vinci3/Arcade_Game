/** Affichage et sons d'une partie du Relais des Lanternes, communs à la TV et à la page d'essai /dev/relais. */
import { useEffect, useRef, type ReactNode } from 'react'
import { Anchor, Blocks, ChevronsUp, DoorClosed, Moon, Sparkles, Wind, type LucideIcon } from 'lucide-react'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import { chaseTrack } from '../../../audio/tracks'
import { ScaledStage } from '../../../components/ScaledStage'
import { R } from '../../../game/relais/config'
import { consigne } from '../../../game/relais/guide'
import type { RelaisSim, Runner } from '../../../game/relais/sim'
import { ROLE_NAME, TEAM_COLOR, TEAM_NAME, TRAP_INFO } from '../../../game/relais/textes'
import { TRAPS, type Consigne, type Role, type Team, type TrapId } from '../../../game/relais/types'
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

/** Bandeau d'une équipe : portraits, temps total ; sous celle qui attend, l'état de son piège. */
function TeamCard({ sim, team, who, trapKey }: { sim: RelaisSim; team: Team; who: Props['who']; trapKey?: string }) {
  const over = sim.phase === 'OVER'
  const on = sim.teamTurn === team && !over
  const { id, step } = sim.trap
  const TrapIcon = id ? TRAP_ICON[id] : null
  return (
    <div className={styles.team} data-on={on || undefined} data-side={team} style={{ ['--c' as string]: TEAM_COLOR[team] }}>
      <div className={styles.teamHead}>
        <b>{TEAM_NAME[team]}</b>
        {!over && <small>{on ? 'En jeu' : 'En attente'}</small>}
      </div>
      <div className={styles.teamBody}>
        {sim.players
          .filter((p) => p.team === team)
          .map((p) => {
            const Icon = p.rest ? Moon : ROLE_ICON[p.role]
            const w = who(p)
            return (
              <div key={p.idx} className={styles.mate} data-rest={p.rest || undefined}>
                <span className={styles.face}>
                  <img src={`/relais/portraits/${p.char}.webp`} alt="" />
                  <em title={p.rest ? 'Repos' : ROLE_NAME[p.role]}>
                    <Icon size={24} strokeWidth={2.6} />
                  </em>
                </span>
                <b>
                  {w.tag}
                  <span>{w.name}</span>
                </b>
              </div>
            )
          })}
        <div className={styles.total}>
          {s1(sim.total(team))}
          <small>s</small>
        </div>
      </div>
      {!on && sim.phase === 'ACTING' && id && TrapIcon && (
        <div className={styles.trapChip} data-step={step}>
          <TrapIcon size={30} />
          <b>{step === 'ready' ? 'Piège prêt' : step === 'used' ? 'Piège joué' : TRAP_INFO[id].name}</b>
          {trapKey && step === 'ready' && <kbd>{trapKey}</kbd>}
        </div>
      )}
    </div>
  )
}

/** Avancée du duo : si rien ne bouge ici, quelqu'un est bloqué. */
const avancee = (sim: RelaisSim) => Math.round(sim.duo[0].x * 1.2) * 1e4 + Math.round(sim.duo[1].x * 1.2) + Math.round(sim.crank * 20) * 1e9 + Math.round((sim.lock?.len ?? 0) * 3) * 1e11 + (sim.leverDown ? 1e13 : 0)

/**
 * Un seul conseil à la fois, pour le joueur que l'équipe attend : à la première rencontre d'un geste, ou après 3 s sans progrès.
 * En salle d'essai, toujours.
 */
function Conseil({ sim, who }: { sim: RelaisSim; who: Props['who'] }) {
  const st = useRef({ vus: new Map<string, number>(), avance: 0, t: 0, montre: null as null | { idx: number; c: Consigne; fin: number } })
  const s = st.current
  const now = sim.time
  if (!sim.joue) {
    s.montre = null
    s.t = now
    return null
  }
  const a = avancee(sim)
  if (a !== s.avance) {
    s.avance = a
    s.t = now
  }
  const bloque = now - s.t > 3
  const nouveau = (c: Consigne) => !!c.bouton && now - (s.vus.get(c.texte) ?? now) < 3.5
  const l = sim.duo.filter((p) => !p.bot).flatMap((p) => {
    const c = consigne(sim, p)
    return c && !c.attend ? [{ idx: p.idx, c }] : []
  })
  const next = l.find((q) => nouveau(q.c)) ?? (bloque || sim.phase === 'ESSAI' ? l.find((q) => q.c.bouton) ?? l[0] : undefined)
  if (next && next.c.bouton && !s.vus.has(next.c.texte)) s.vus.set(next.c.texte, now)
  // Une phrase affichée reste le temps d'être lue, sauf si elle n'a plus cours
  const tenu = s.montre && now < s.montre.fin && l.some((q) => q.idx === s.montre!.idx && q.c.texte === s.montre!.c.texte)
  if (!tenu) s.montre = next ? { ...next, fin: s.montre?.c.texte === next.c.texte ? s.montre.fin : now + 1.5 } : null
  if (!s.montre) return null
  const { idx, c } = s.montre
  const p = sim.players[idx]
  return (
    <div className={styles.hint} key={`${idx}${c.texte}`} style={{ ['--c' as string]: p.color }}>
      <em>{who(p).name}</em>
      {c.texte}
      {c.bouton && <kbd>{c.bouton === 'act' ? (c.tenir ? 'Tenir Action' : 'Action') : 'Sauter'}</kbd>}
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
  /** Pas de conseil en bas : l'écran affiche déjà les siens. */
  noHint?: boolean
  children?: ReactNode
}

/** À redessiner environ dix fois par seconde par l'écran qui l'affiche. */
export function RelaisHud({ sim, who, trapKeys, overNote, noHint, children }: Props) {
  const sec = sim.sec
  const last = sim.results[sim.results.length - 1]
  const echangeT = useRef(0)
  if (!sim.echange) echangeT.current = sim.time
  const trapTeam: Team = sim.teamTurn === 'A' ? 'B' : 'A'
  const essai = sim.phase === 'ESSAI'
  /** Orbes, temps et piège : expliqués une fois, quand ils arrivent. */
  const debut = sim.turn === 0 && sim.order.length > 1

  return (
    <ScaledStage className={styles.hud}>
      <div className={styles.top}>
        <TeamCard sim={sim} team="A" who={who} trapKey={trapKeys?.[3]} />
        <div className={styles.center}>
          <small>{essai ? 'Sans chrono' : sim.order.length > 1 ? `Section ${sim.turn + 1} / ${sim.order.length}` : `Section ${sec.n}`}</small>
          {essai ? <b className={styles.essai}>Salle d’essai</b> : <Clock sim={sim} />}
          <div className={styles.orbs}>
            {sim.orbs.map((o, i) => (
              <Sparkles key={i} size={24} data-got={!o || undefined} />
            ))}
          </div>
        </div>
        <TeamCard sim={sim} team="B" who={who} trapKey={trapKeys?.[3]} />
      </div>

      {sim.phase === 'INTRO' && (
        <div className={styles.title}>
          <small>Section {sim.order.length > 1 ? sim.turn + 1 : sec.n}</small>
          <b>{sec.name}</b>
          {debut && <span>Le temps le plus bas gagne. Une orbe retire {R.orbBonus} s, une chute ajoute {R.fallPenalty} s.</span>}
        </div>
      )}

      {sim.phase === 'SABOTAGE_WINDOW' && (
        <div className={styles.sabotage} style={{ ['--c' as string]: TEAM_COLOR[trapTeam] }}>
          <h2>{TEAM_NAME[trapTeam]} choisit un piège</h2>
          {debut && <p>Un seul par passage : à déclencher au bon moment, sur le téléphone.</p>}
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

      {!noHint && <Conseil sim={sim} who={who} />}

      {children}

      {essai && (sim.bravo || (sim.echange && sim.time - echangeT.current < 2.4)) && (
        <div className={styles.title}>
          <b className={styles.court}>{sim.bravo ? 'Bravo !' : 'On échange les rôles'}</b>
        </div>
      )}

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
      else if (e.type === 'stroke') sfx.swing(false)
      else if (e.type === 'refus') sfx.click()
      else if (e.type === 'essai') e.etape === 'bravo' ? sfx.cheer() : sfx.bonusPick()
      else if (e.type === 'orb') sfx.bonusPick()
      else if (e.type === 'fall') sfx.stun()
      else if (e.type === 'splash') sfx.whoosh()
      else if (e.type === 'glacon') sfx.lock()
      else if (e.type === 'gong') sfx.gong()
      else if (e.type === 'sync') sfx.dash()
      else if (e.type === 'catch' || e.type === 'tug' || e.type === 'grab') sfx.grab()
      else if (e.type === 'mech') sfx.lock()
      else if (e.type === 'trap') e.step === 'warn' ? sfx.beep(2) : e.step === 'on' && sfx.whoosh()
    })
  }, [sim])
}
