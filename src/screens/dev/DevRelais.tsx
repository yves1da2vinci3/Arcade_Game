/**
 * Page d'essai du Relais des Lanternes (/dev/relais) : au clavier, sans salle ni téléphone.
 *
 * ?joueurs=0|1|2 : humains au clavier (1 par défaut) ; les bots tiennent les autres places.
 * ?niveau=5|7|9 : nombre de sections du niveau, toujours impair (5 par défaut).
 * ?section=1..9 : une seule section du catalogue, un passage par équipe.
 * ?essai=1 : commence par la salle d'essai.
 * ?persos=zumbi,blaze : persos de l'équipe A.
 *
 * L'humain est dans l'équipe A. Touches repérées par leur place sur le clavier : ZQSD en AZERTY, WASD en QWERTY.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot } from 'lucide-react'
import { CHASE_CHARS } from '../../game/chase/chars'
import type { ChaseCharId } from '../../game/chase/types'
import { botInput, botTrap } from '../../game/relais/bots'
import { consigne } from '../../game/relais/guide'
import { NIVEAUX, SECTIONS } from '../../game/relais/level'
import { RELAIS_MAPS } from '../../game/relais/types'
import { RelaisSim } from '../../game/relais/sim'
import { TRAPS, type PadInput, type RelaisSpec } from '../../game/relais/types'
import { RelaisArena } from '../../three/relais/RelaisArena'
import { cap, monde } from '../../three/relais/chemin'
import { makeFx } from '../../three/relais/scene'
import { RelaisHud, useRelaisSons } from '../tv/relais/RelaisHud'
import styles from '../tv/relais/RelaisHud.module.css'

/** `?map=` ; à défaut, la map à laquelle la section demandée appartient. */
const carte = (q: string | null, section: number) => RELAIS_MAPS.find((m) => m === q) ?? RELAIS_MAPS.find((m) => section >= 0 && NIVEAUX[m][5].includes(section)) ?? 'crepuscule'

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
export function DevRelais() {
  const q = useMemo(() => new URLSearchParams(location.search), [])
  const humansN = Math.max(0, Math.min(2, Number(q.get('joueurs') ?? 1)))
  const only = Number(q.get('section'))
  const [run, setRun] = useState(0)
  const specs = useMemo(() => {
    const chars = (q.get('persos') ?? '').split(',') as ChaseCharId[]
    return SPECS.map((s, i) => (CHASE_CHARS[chars[i]] ? { ...s, char: chars[i] } : s))
  }, [q])
  const sim = useMemo(() => {
    const s = new RelaisSim(specs, { map: carte(q.get('map'), only - 1), niveau: Number(q.get('niveau')) || 5, order: SECTIONS[only - 1] ? [only - 1] : undefined, essai: q.get('essai') ? ['A', 'B'] : [] })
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

  useRelaisSons(sim)

  const mayTrap = humansN > 0 && sim.teamTurn === 'B'

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <RelaisArena key={run} sim={sim} fx={fx} before={before} onReady={() => setReady(true)} />
      </div>
      <div className={styles.curtain} data-open={ready || undefined}>
        Le Relais des Lanternes
      </div>
      <RelaisHud
        sim={sim}
        who={(p) => {
          const h = humans.get(p.idx)
          return { name: CHASE_CHARS[p.char].name, tag: h === undefined ? <Bot size={20} /> : <i>J{h + 1}</i> }
        }}
        trapKeys={mayTrap ? ['1', '2', '3', 'Espace'] : undefined}
        overNote=" · Espace pour rejouer"
        noHint={humansN > 0}
      >
        {(sim.joue || sim.phase === 'SABOTAGE_WINDOW') && sim.teamTurn === 'A' && humansN > 0 && (
          <div className={styles.help}>
            {[...humans].map(([idx, h]) => (
              <span key={idx}>
                <b>J{h + 1}</b> {sim.players[idx].refus ?? consigne(sim, sim.players[idx])?.texte ?? sim.sec.hint[sim.players[idx].role]} <small>{KEY_NAMES[h]}</small>
              </span>
            ))}
            {humansN === 1 && (
              <span>
                <kbd>Tab</kbd> changer de perso
              </span>
            )}
          </div>
        )}
      </RelaisHud>
    </div>
  )
}
