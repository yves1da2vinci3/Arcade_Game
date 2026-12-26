import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, QrCode, WifiOff } from 'lucide-react'
import { linkAlive, listen, send, type RoomView } from '../../../net/bus'
import type { BusMsg, RosterEntry } from '../../../net/protocol'
import { botInput, botTrap } from '../../../game/relais/bots'
import { MAP_INFO } from '../../../game/relais/textes'
import { RelaisSim } from '../../../game/relais/sim'
import type { RelaisEvent, RelaisPick, RelaisResult } from '../../../game/relais/types'
import { RelaisArena } from '../../../three/relais/RelaisArena'
import { makeFx } from '../../../three/relais/scene'
import { SoundToggle } from '../../../components/SoundToggle'
import { ArenaCurtain } from '../ArenaCurtain'
import { RelaisHud, useRelaisSons } from './RelaisHud'
import styles from './RelaisHud.module.css'

/** Temps laissé à l'écran de victoire avant le podium (ms). */
const OVER_TIME = 5000

/** Commandes d'un téléphone. `tap` : appui pas encore vu par la simulation, même s'il est déjà relâché. */
interface Pad {
  x: number
  y: number
  jump: boolean
  act: boolean
  tapJump: boolean
  tapAct: boolean
}

interface Props {
  room: RoomView
  /** Dans l'ordre de `picks`. */
  roster: RosterEntry[]
  picks: RelaisPick[]
  onOver: (r: RelaisResult) => void
}

/** Partie du Relais des Lanternes sur la TV. La simulation tourne ici, le serveur relaie les téléphones. */
export function TvRelais({ room, roster, picks, onOver }: Props) {
  const sim = useMemo(() => {
    const s = new RelaisSim(
      roster.map((r, i) => ({ name: r.name, color: r.color, char: picks[i].char, team: picks[i].team, bot: !!r.bot, slot: r.slot })),
      {
        map: room.relais.jouee,
        niveau: room.relais.niveau,
        // « Rejouer » ne repasse pas par la salle d'essai ; une équipe de bots n'y va pas
        essai: room.quick ? [] : (['A', 'B'] as const).filter((t) => picks.some((p, i) => p.team === t && !roster[i].bot)),
      },
    )
    if (import.meta.env.DEV) (window as unknown as { __relais?: RelaisSim }).__relais = s
    return s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.game])
  const fx = useMemo(makeFx, [])
  const pads = useRef<Pad[]>(roster.map(() => ({ x: 0, y: 0, jump: false, act: false, tapJump: false, tapAct: false })))
  /** Joueurs partis pour de bon : un bot tient leur place jusqu'à la fin. */
  const gone = useRef(new Set<number>())
  const slots = useRef(room.slots)
  slots.current = room.slots
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver
  const ended = useRef(false)
  const [ready, setReady] = useState(false)
  const [, redraw] = useState(0)

  /** Quelqu'un tient cette manette. Sinon un bot joue à sa place : l'équipier ne reste jamais bloqué. */
  const manned = (i: number) => {
    const slot = roster[i].slot
    return !roster[i].bot && !gone.current.has(i) && (!!slots.current[slot]?.connected || linkAlive(slot))
  }
  const finish = () => {
    if (ended.current) return
    ended.current = true
    onOverRef.current(sim.result())
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      redraw((n) => n + 1)
      send({ t: 'relais:state', s: sim.snapshot() })
    }, 100)
    return () => window.clearInterval(id)
  }, [sim])

  // Téléphones
  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'skip') return sim.phase === 'OVER' ? finish() : sim.skip()
        if (m.t !== 'input' && m.t !== 'relais:btn' && m.t !== 'relais:trap' && m.t !== 'gone') return
        const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
        if (i < 0) return
        const pad = pads.current[i]
        if (m.t === 'gone') gone.current.add(i)
        else if (m.t === 'input') {
          pad.x = Math.max(-1, Math.min(1, Number(m.jx) || 0))
          pad.y = Math.max(-1, Math.min(1, Number(m.jy) || 0))
        } else if (m.t === 'relais:btn') {
          if (m.jump && !pad.jump) pad.tapJump = true
          if (m.act && !pad.act) pad.tapAct = true
          pad.jump = !!m.jump
          pad.act = !!m.act
        } else if (sim.players[i].team !== sim.teamTurn) m.id ? sim.pickTrap(m.id) : sim.fireTrap()
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sim],
  )

  // Commandes de chaque image
  const before = useMemo(
    () => () => {
      if (!sim.players.some((p) => p.team !== sim.teamTurn && manned(p.idx))) botTrap(sim, room.game)
      for (const p of sim.duo) {
        if (!manned(p.idx)) {
          sim.setInput(p.idx, botInput(sim, p))
          continue
        }
        const pad = pads.current[p.idx]
        const y = Math.abs(pad.y) > 0.55 ? pad.y : 0
        sim.setInput(p.idx, { x: Math.abs(pad.x) > 0.2 ? pad.x : 0, y, jump: pad.jump || pad.tapJump, act: pad.act || pad.tapAct })
        pad.tapJump = pad.tapAct = false
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sim],
  )

  useRelaisSons(sim)

  // Vibrations des téléphones, fin de partie
  useEffect(() => {
    let timer = 0
    const buzz = (i: number, kind: Extract<BusMsg, { t: 'event' }>['kind']) => {
      if (!roster[i].bot) send({ t: 'event', p: roster[i].slot, kind })
    }
    const off = sim.on((e: RelaisEvent) => {
      if (e.type === 'orb') buzz(e.who, 'bonus')
      else if (e.type === 'fall') buzz(e.who, 'stumble')
      else if (e.type === 'tug') buzz(e.who, 'caught')
      else if (e.type === 'grab') buzz(e.who, 'grabbed')
      else if (e.type === 'boost') for (const p of sim.duo) buzz(p.idx, 'charged')
      else if (e.type === 'climb') buzz(e.who, 'catch')
      else if (e.type === 'gong') for (const p of sim.duo) buzz(p.idx, 'tag')
      else if (e.type === 'trap' && e.step === 'warn') for (const p of sim.duo) buzz(p.idx, 'jammed')
      else if (e.type === 'phase' && e.phase === 'OVER') timer = window.setTimeout(finish, OVER_TIME)
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim])

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <RelaisArena sim={sim} fx={fx} before={before} onReady={() => setReady(true)} />
      </div>
      <ArenaCurtain mode="relais" arena={MAP_INFO[sim.map].name} image={MAP_INFO[sim.map].image} ready={ready} />
      <RelaisHud
        sim={sim}
        who={(p) => ({
          name: p.name,
          tag: p.bot ? <Bot size={20} /> : !manned(p.idx) ? <WifiOff size={20} className={styles.off} /> : <i style={{ ['--c' as string]: p.color }}>J{p.slot! + 1}</i>,
        })}
      >
        <div className={styles.room}>
          <QrCode size={26} /> <b>{room.code}</b>
          <SoundToggle inline />
        </div>
      </RelaisHud>
    </div>
  )
}
