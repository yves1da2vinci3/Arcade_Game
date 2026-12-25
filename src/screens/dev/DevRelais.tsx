/**
 * Page d'essai du Relais des Lanternes (/dev/relais) : premier niveau du jeu de plateforme en duo, sans salle ni téléphone.
 *
 * ?joueurs=0|1|2 : humains au clavier (1 par défaut) ; les bots tiennent les autres places.
 * ?niveau=5|7|9 : nombre de sections du niveau, toujours impair (5 par défaut).
 * ?section=1..9 : une seule section du catalogue, un passage par équipe.
 *
 * L'humain est dans l'équipe A. Touches repérées par leur place sur le clavier : ZQSD en AZERTY, WASD en QWERTY.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Anchor, Bot, ChevronsUp, Sparkles, Wind, Blocks, DoorClosed, type LucideIcon } from 'lucide-react'
import { music } from '../../audio/music'
import { sfx } from '../../audio/sfx'
import { chaseTrack } from '../../audio/tracks'
import { ScaledStage } from '../../components/ScaledStage'
import { CHASE_CHARS } from '../../game/chase/chars'
import { botInput, botTrap } from '../../game/relais/bots'
import { R } from '../../game/relais/config'
import { NIVEAUX, SECTIONS } from '../../game/relais/level'
import { RelaisSim } from '../../game/relais/sim'
import { TRAPS, type PadInput, type RelaisSpec, type Role, type Team, type TrapId } from '../../game/relais/types'
import { RelaisArena } from '../../three/relais/RelaisArena'
import { cap, monde } from '../../three/relais/chemin'
import { makeFx, TEAM_COLOR } from '../../three/relais/scene'
import styles from './DevRelais.module.css'

const SPECS: RelaisSpec[] = [
  { name: 'Blaze', color: '#ff8a3d', char: 'blaze', team: 'A', bot: false },
  { name: 'Koffi', color: '#ffb27a', char: 'mantis', team: 'A', bot: false },
  { name: 'Spark', color: '#4fc3ff', char: 'spark', team: 'B', bot: true },
  { name: 'Vortex', color: '#9bdcff', char: 'vortex', team: 'B', bot: true },
]
const KEYS = [
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', act: 'KeyE' },
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', act: 'Enter' },
]
const KEY_NAMES = ['Z Q S D · action E', 'Flèches · action Entrée']
const TRAP: Record<TrapId, { name: string; text: string; icon: LucideIcon }> = {
  vent: { name: 'Rafale', text: 'Repousse au-dessus du vide', icon: Wind },
  bloc: { name: 'Bloc fuyant', text: 'Un appui se retire', icon: Blocks },
  panneau: { name: 'Volet', text: 'Le passage se ferme', icon: DoorClosed },
}
const ROLE: Record<Role, { name: string; icon: LucideIcon }> = { sauteur: { name: 'Sauteur', icon: ChevronsUp }, ancre: { name: 'Ancre', icon: Anchor } }
const TEAM_NAME: Record<Team, string> = { A: 'Équipe Braise', B: 'Équipe Azur' }
const s1 = (v: number) => v.toFixed(1).replace('.', ',')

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

function TeamCard({ sim, team, humans }: { sim: RelaisSim; team: Team; humans: Map<number, number> }) {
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
          const Icon = ROLE[p.role].icon
          const h = humans.get(p.idx)
          return (
            <div key={p.idx} className={styles.mate}>
              <Icon size={26} />
              <b>{CHASE_CHARS[p.char].name}</b>
              <small>{ROLE[p.role].name}</small>
              {h === undefined ? <Bot size={20} /> : <i>J{h + 1}</i>}
            </div>
          )
        })}
    </div>
  )
}

export function DevRelais() {
  const q = useMemo(() => new URLSearchParams(location.search), [])
  const humansN = Math.max(0, Math.min(2, Number(q.get('joueurs') ?? 1)))
  const only = Number(q.get('section'))
  const [run, setRun] = useState(0)
  const sim = useMemo(() => {
    const s = new RelaisSim(SPECS, { order: SECTIONS[only - 1] ? [only - 1] : (NIVEAUX[Number(q.get('niveau'))] ?? NIVEAUX[5]) })
    ;(window as unknown as { __relais?: RelaisSim }).__relais = s
    return s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])
  const fx = useMemo(() => {
    const f = makeFx()
    Object.assign(window, { __relaisFx: f, __relaisMonde: monde, __relaisCap: cap })
    return f
  }, [])
  const [ready, setReady] = useState(false)
  const [, redraw] = useState(0)
  const keys = useRef(new Set<string>())
  /** À un joueur : le perso tenu, dans l'équipe A (Tab en change). */
  const mine = useRef(0)

  const humans = new Map<number, number>()
  if (humansN === 1) humans.set(mine.current, 0)
  if (humansN === 2) humans.set(0, 0).set(1, 1)

  useEffect(() => {
    const id = window.setInterval(() => redraw((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Enter'].includes(e.code)) e.preventDefault()
      if (e.repeat) return
      keys.current.add(e.code)
      if (e.code === 'Tab' && humansN === 1) mine.current = 1 - mine.current
      const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
      const mayTrap = humansN > 0 && sim.teamTurn === 'B'
      if (digit >= 0 && mayTrap) sim.pickTrap(TRAPS[digit])
      if (e.code === 'Space') {
        if (sim.phase === 'ACTING') {
          if (mayTrap) sim.fireTrap()
        } else if (sim.phase === 'OVER') setRun((n) => n + 1)
        else if (sim.phase !== 'SABOTAGE_WINDOW' || !mayTrap || sim.trap.id) sim.skip()
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const clear = () => keys.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [sim, humansN])

  // Commandes de chaque image : clavier pour les humains, bots pour les autres
  const before = useMemo(() => {
    const read = (k: (typeof KEYS)[number]): PadInput => {
      const on = (c: string) => keys.current.has(c)
      return { x: (on(k.right) ? 1 : 0) - (on(k.left) ? 1 : 0), y: (on(k.up) ? 1 : 0) - (on(k.down) ? 1 : 0), jump: on(k.up), act: on(k.act) }
    }
    return () => {
      if (sim.teamTurn === 'A' || humansN === 0) botTrap(sim, run)
      for (const p of sim.duo) {
        const h = p.team !== 'A' ? -1 : humansN === 2 ? p.idx : humansN === 1 && p.idx === mine.current ? 0 : -1
        sim.setInput(p.idx, h >= 0 ? read(KEYS[h]) : botInput(sim, p))
      }
    }
  }, [sim, humansN, run])

  useEffect(() => {
    music.play(chaseTrack('dojo'))
    return sim.on((e) => {
      if (e.type === 'phase') {
        if (e.phase === 'ACTING') sfx.fight()
        else if (e.phase === 'RESULT') sfx.cheer()
        else if (e.phase === 'OVER') music.play('victory')
        else if (e.phase === 'INTRO') music.play(chaseTrack('dojo'))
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

  const sec = SECTIONS[sim.section]
  const last = sim.results[sim.results.length - 1]
  const trapTeam: Team = sim.teamTurn === 'A' ? 'B' : 'A'
  const mayTrap = humansN > 0 && sim.teamTurn === 'B'
  const T = sim.trap.id ? TRAP[sim.trap.id] : null

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <RelaisArena key={run} sim={sim} fx={fx} before={before} onReady={() => setReady(true)} />
      </div>
      <div className={styles.curtain} data-open={ready || undefined}>
        Le Relais des Lanternes
      </div>
      <ScaledStage className={styles.hud}>
        <div className={styles.top}>
          <TeamCard sim={sim} team="A" humans={humans} />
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
          <TeamCard sim={sim} team="B" humans={humans} />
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
                const Icon = TRAP[id].icon
                return (
                  <div key={id} className={styles.trapCard} data-on={sim.trap.id === id || undefined}>
                    <Icon size={54} />
                    <b>{TRAP[id].name}</b>
                    <small>{TRAP[id].text}</small>
                    {mayTrap && <kbd>{i + 1}</kbd>}
                  </div>
                )
              })}
            </div>
            <i style={{ transform: `scaleX(${Math.max(0, 1 - sim.phaseT / R.sabotageTime)})` }} />
          </div>
        )}

        {sim.phase === 'ACTING' && T && (
          <div className={styles.trapChip} data-step={sim.trap.step} style={{ ['--c' as string]: TEAM_COLOR[trapTeam] }}>
            <T.icon size={34} />
            <b>{sim.trap.step === 'used' ? 'Piège joué' : T.name}</b>
            {mayTrap && sim.trap.step === 'ready' && <kbd>Espace</kbd>}
          </div>
        )}

        {(sim.phase === 'ACTING' || sim.phase === 'SABOTAGE_WINDOW') && sim.teamTurn === 'A' && humansN > 0 && (
          <div className={styles.help}>
            {[...humans].map(([idx, h]) => (
              <span key={idx}>
                <b>J{h + 1}</b> {sec.hint[sim.players[idx].role]} <small>{KEY_NAMES[h]}</small>
              </span>
            ))}
            {humansN === 1 && (
              <span>
                <kbd>Tab</kbd> changer de perso
              </span>
            )}
          </div>
        )}

        {sim.phase === 'RESULT' && last && (
          <div className={styles.result} style={{ ['--c' as string]: TEAM_COLOR[last.team] }}>
            <small>{TEAM_NAME[last.team]}</small>
            <b>{s1(last.time)} s</b>
            <span>
              {last.done ? `${s1(last.raw)} s` : 'Temps écoulé'} · {last.orbs} orbes (−{last.orbs * R.orbBonus} s) · {last.falls} {last.falls > 1 ? 'chutes' : 'chute'} (+{last.falls * R.fallPenalty} s)
            </span>
          </div>
        )}

        {sim.phase === 'OVER' && (
          <div className={styles.result} style={{ ['--c' as string]: sim.winner ? TEAM_COLOR[sim.winner] : '#fff' }}>
            <small>{sim.winner ? 'Victoire' : 'Égalité'}</small>
            <b>{sim.winner ? TEAM_NAME[sim.winner] : 'Même temps'}</b>
            <span>
              {s1(sim.total('A'))} s contre {s1(sim.total('B'))} s · Espace pour rejouer
            </span>
          </div>
        )}
      </ScaledStage>
    </div>
  )
}
