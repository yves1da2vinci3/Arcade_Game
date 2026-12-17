import { ArenaCurtain } from '../ArenaCurtain'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Crown, Megaphone, QrCode, WifiOff, Zap } from 'lucide-react'
import { listen, send, type RoomView } from '../../../net/bus'
import type { BusMsg } from '../../../net/protocol'
import { ChaseSim, type ChaseSpec } from '../../../game/chase/sim'
import { CHASE } from '../../../game/chase/config'
import { chaseCharOf } from '../../../game/chase/chars'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseAct, ChasePhase, ChasePlayerSnap, ChaseResult, ChaseSnapshot } from '../../../game/chase/types'
import { ChaseArena, type ChaseFx } from '../../../three/chase/ChaseArena'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { chaseTrack } from '../../../audio/tracks'
import { sfx } from '../../../audio/sfx'
import styles from './TvChase.module.css'

const ACTS: ChaseAct[] = ['jump', 'slide', 'action']

interface Banner {
  id: number
  title: string
  sub?: string
  tone: 'count' | 'go' | 'cat' | 'mouse' | 'win'
  color?: string
  phase: ChasePhase
  ms: number
}

const ROLE_LABEL = { cat: 'CHAT', mouse: 'SOURIS' } as const

/** Chrono géant, lu dans la simulation à chaque image (les centièmes défilent). */
function Clock({ sim }: { sim: ChaseSim }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const el = ref.current
      if (el) {
        const t = sim.phase === 'versus' || sim.phase === 'intro' ? CHASE.roundTime : sim.time
        el.textContent = t.toFixed(2)
        el.dataset.hot = sim.phase === 'play' && t <= 5 ? '1' : ''
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [sim])
  return <div ref={ref} className={styles.clock} />
}

/** Encadré d'un duelliste dans le bandeau haut : nom, rôle de la manche, points. */
function Side({ p, align, graceLeft, crowd }: { p: ChasePlayerSnap; align: 'left' | 'right'; graceLeft?: number; crowd: boolean }) {
  const role = p.role
  return (
    <div className={`${styles.side} ${align === 'right' ? styles.sideRight : ''} ${role ? styles[role] : ''}`} style={{ ['--c' as string]: p.color }}>
      <div className={styles.sideName}>
        {p.bot && <Bot size={22} />} {p.name}
        {p.offline && (
          <span className={styles.offline}>
            <WifiOff size={16} /> {graceLeft ?? ''}
          </span>
        )}
      </div>
      <div className={styles.sideRow}>
        {role && <span className={styles.rolePill}>{ROLE_LABEL[role]}</span>}
        <span className={styles.dots}>
          {Array.from({ length: CHASE.pointsToWin }, (_, k) => (
            <i key={k} className={k < p.points ? styles.dotOn : undefined} />
          ))}
        </span>
      </div>
      {/* Soutien des spectateurs du tournoi : plein, il donne un coup de pouce */}
      {crowd && (
        <div className={`${styles.support} ${p.boost ? styles.supportOn : ''}`}>
          {p.boost ? <Zap size={20} fill="currentColor" /> : <Megaphone size={20} />}
          <span>
            <i style={{ width: `${(p.boost ? 1 : p.support) * 100}%` }} />
          </span>
        </div>
      )}
    </div>
  )
}

/** Répartition des pronostics pendant l'annonce du duel. */
function Votes({ snap, a, b }: { snap: ChaseSnapshot; a: ChasePlayerSnap; b: ChasePlayerSnap }) {
  const all = Object.entries(snap.votes)
  const left = all.filter(([, w]) => w === a.slot)
  const right = all.filter(([, w]) => w === b.slot)
  const n = left.length + right.length
  const who = (l: [string, number][]) => l.map(([s]) => snap.players.find((p) => p.slot === +s)?.name).filter(Boolean).join(', ')
  return (
    <div className={styles.votes}>
      <small>{n ? 'Pronostics du public' : 'Spectateurs : pronostiquez sur votre téléphone'}</small>
      <div className={styles.voteBar}>
        <i style={{ flexGrow: n ? left.length : 1, background: a.color, opacity: n ? 1 : 0.3 }}>{left.length || ''}</i>
        <i style={{ flexGrow: n ? right.length : 1, background: b.color, opacity: n ? 1 : 0.3 }}>{right.length || ''}</i>
      </div>
      <div className={styles.voteNames}>
        <span>{who(left)}</span>
        <span>{who(right)}</span>
      </div>
    </div>
  )
}

/** Carte du bas : perso, rôle, recharge de la fente ou de l'esquive. */
function BottomCard({ p }: { p: ChasePlayerSnap }) {
  const c = chaseCharOf(p.char)
  const role = p.role
  return (
    <div className={`${styles.bcard} ${role ? styles[role] : ''}`} style={{ ['--c' as string]: p.color, ['--a' as string]: c.accent }}>
      <span className={styles.bava}>{c.name.slice(0, 2).toUpperCase()}</span>
      <div className={styles.bbody}>
        <b>{c.name}</b>
        <small>{role === 'cat' ? 'Fente de capture' : role === 'mouse' ? 'Esquive / feinte' : c.style}</small>
        <div className={styles.cdTrack}>
          <i style={{ width: `${(1 - p.cd) * 100}%` }} />
        </div>
      </div>
    </div>
  )
}

interface Props {
  room: RoomView
  roster: ChaseSpec[]
  onOver: (r: ChaseResult) => void
}

/** Partie de Chat & Souris sur la TV : arène 3D + HUD. La simulation tourne ici, le serveur relaie. */
export function TvChase({ room, roster, onOver }: Props) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sim = useMemo(() => {
    // Graine : code de salle + numéro de partie (ordre des arènes en mode « Aléatoire »)
    let seed = room.game * 7919
    for (const ch of room.code) seed = (seed * 31 + ch.charCodeAt(0)) | 0
    const s = new ChaseSim(roster, { arena: room.chase?.arena ?? 'random', seed })
    if (import.meta.env.DEV) (window as unknown as { __chase?: ChaseSim }).__chase = s
    return s
  }, [room.game])
  const fx = useMemo<ChaseFx>(() => {
    const f: ChaseFx = { shake: 0 }
    if (import.meta.env.DEV) (window as unknown as { __chaseFx?: ChaseFx }).__chaseFx = f
    return f
  }, [])
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver
  const [snap, setSnap] = useState<ChaseSnapshot>(() => sim.snapshot())
  /** Arène prête (shaders compilés) : le rideau s'ouvre, la simulation avance. */
  const [ready, setReady] = useState(false)
  const [banner, setBanner] = useState<Banner | null>(null)
  const ids = useRef(1)

  // Instantané HUD + diffusion aux manettes (10 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = sim.snapshot()
      setSnap(s)
      send({ t: 'chase:state', s })
    }, 100)
    return () => window.clearInterval(id)
  }, [sim])

  // Manettes → simulation. Le joystick parle en écran, la caméra regarde en diagonale : haut = (−x, −z), droite = (+x, −z)
  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'skip') return sim.skip()
        if (m.t !== 'input' && m.t !== 'chase:act' && m.t !== 'chase:vote' && m.t !== 'chase:cheer' && m.t !== 'gone') return
        const i = sim.indexOf(m.p)
        if (i < 0) return
        if (m.t === 'input') sim.setInput(i, (m.jx - m.jy) * Math.SQRT1_2, (-m.jx - m.jy) * Math.SQRT1_2)
        else if (m.t === 'chase:act') {
          if (ACTS.includes(m.a)) sim.act(i, m.a)
        } else if (m.t === 'chase:vote') sim.vote(i, sim.indexOf(m.for))
        else if (m.t === 'chase:cheer') sim.cheer(i, sim.indexOf(m.for))
        else sim.drop(i)
      }),
    [sim],
  )

  // Manettes perdues (moins de 30 s) : le joueur s'arrête sur place
  useEffect(() => {
    sim.players.forEach((p, i) => {
      if (p.bot || p.gone) return
      sim.setOffline(i, !room.slots[p.slot]?.connected)
    })
  }, [sim, room.slots])

  // Thème de l'arène mis en cache pendant le chargement
  useEffect(() => music.preload(chaseTrack(sim.arenaId)), [sim])

  // Événements : bannières, vibrations des manettes, sons
  useEffect(() => {
    let bannerTimer = 0
    const showBanner = (b: Omit<Banner, 'id' | 'phase' | 'ms'>, ms: number) => {
      window.clearTimeout(bannerTimer)
      setBanner({ ...b, id: ids.current++, phase: sim.phase, ms })
      bannerTimer = window.setTimeout(() => setBanner(null), ms)
    }
    const ev = (i: number, kind: Extract<BusMsg, { t: 'event' }>['kind']) => {
      const p = sim.players[i]
      if (p && !p.bot) send({ t: 'event', p: p.slot, kind })
    }
    music.play(chaseTrack(sim.arenaId))
    const off = sim.on((e) => {
      switch (e.type) {
        case 'phase':
          if (e.phase === 'versus') {
            music.play('select')
            sfx.swell()
          } else if (e.phase === 'intro') {
            music.play(chaseTrack(sim.arenaId))
            if (e.round > 1) showBanner({ title: 'INVERSION DES RÔLES', sub: `Manche ${e.round}`, tone: 'go' }, 1100)
            else {
              const arena = chaseArenaOf(sim.arenaId)
              showBanner({ title: arena.name.toUpperCase(), sub: arena.tagline, tone: 'go', color: arena.accent }, 1300)
            }
          } else if (e.phase === 'play') {
            sfx.bell(1)
            sfx.fight()
            showBanner({ title: 'CHASE !', tone: 'go' }, 900)
          } else if (e.phase === 'matchEnd') {
            music.play('victory')
            const w = sim.players[sim.duelWinner]
            showBanner({ title: 'VICTOIRE !', sub: w ? `${w.name} remporte le duel` : undefined, tone: 'win', color: w?.color }, 3300)
          }
          break
        case 'count':
          sfx.beep(1)
          showBanner({ title: String(e.n), tone: 'count' }, 900)
          break
        case 'contact':
          // Les mains se referment : l'impact tombe avec l'image figée
          sfx.slam()
          sfx.ko()
          break
        case 'capture':
          ev(e.cat, 'tag')
          ev(e.mouse, 'tagged')
          showBanner({ title: `ATTRAPÉ EN ${e.time.toFixed(2)}s !`, sub: '+1 Chat', tone: 'cat', color: '#FF2A4B' }, 3200)
          break
        case 'escape':
          sfx.bell(3)
          sfx.cheer()
          ev(e.mouse, 'escaped')
          showBanner({ title: `ÉCHAPPÉ ! (${CHASE.roundTime.toFixed(2)}s)`, sub: '+1 Souris', tone: 'mouse', color: '#00E5FF' }, 3000)
          break
        case 'lunge':
          sfx.dash()
          break
        case 'miss':
          sfx.whoosh()
          break
        case 'stumble':
          sfx.stun()
          ev(e.who, 'stumble')
          break
        case 'nearMiss':
          sfx.swell()
          break
        case 'boost':
          sfx.cheer()
          ev(e.who, 'bonus')
          break
        case 'move':
          if (e.kind === 'land') break
          if (e.kind === 'dodge' || e.kind === 'slide') sfx.whoosh()
          else sfx.swing(e.kind === 'vault' || e.kind === 'wallRun')
          break
        case 'over':
          onOverRef.current(sim.result())
          break
      }
    })
    const heat = window.setInterval(() => music.setIntensity(sim.phase === 'play' && sim.time <= 5 ? 1 : 0.3), 200)
    return () => {
      off()
      window.clearTimeout(bannerTimer)
      window.clearInterval(heat)
      music.setIntensity(0)
    }
  }, [sim])

  const bySlot = (slot: number) => snap.players.find((p) => p.slot === slot)
  const A = snap.pair ? bySlot(snap.pair[0]) : undefined
  const B = snap.pair ? bySlot(snap.pair[1]) : undefined
  const tournament = snap.duels > 1
  /** Au moins un humain attend son duel : pronostics et jauges de soutien affichés. */
  const crowdOn = snap.players.some((p) => !p.bot && !snap.pair?.includes(p.slot))
  const standings = [...snap.players].sort((x, y) => y.matchWins - x.matchWins)

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <ChaseArena sim={sim} fx={fx} onReady={() => setReady(true)} />
      </div>
      <ArenaCurtain mode="chase" arena={chaseArenaOf(sim.arenaId).name} image={chaseArenaOf(sim.arenaId).image} ready={ready} />

      <ScaledStage className={styles.hud}>
        {A && B && (
          <div className={styles.topBar}>
            <Side p={A} align="left" crowd={crowdOn} graceLeft={room.slots[A.slot]?.graceLeft} />
            <div className={styles.center}>
              <span className={styles.roundTag}>
                {tournament ? `Duel ${snap.duel + 1} / ${snap.duels} · ` : ''}Manche {Math.max(1, snap.round)}
              </span>
              <Clock sim={sim} />
            </div>
            <Side p={B} align="right" crowd={crowdOn} graceLeft={room.slots[B.slot]?.graceLeft} />
          </div>
        )}

        {A && B && snap.phase !== 'versus' && (
          <div className={styles.bottomBar}>
            <BottomCard p={A} />
            <BottomCard p={B} />
          </div>
        )}

        {snap.phase === 'versus' && A && B && (
          <div className={styles.versus}>
            <div className={styles.vsKicker}>{tournament ? `Prochain duel · ${snap.duel + 1} / ${snap.duels}` : 'Duel'}</div>
            <div className={styles.vsRow}>
              <span style={{ ['--c' as string]: A.color }}>
                {A.name}
                <small>{chaseCharOf(A.char).name} · commence en Chat</small>
              </span>
              <b>VS</b>
              <span style={{ ['--c' as string]: B.color }}>
                {B.name}
                <small>{chaseCharOf(B.char).name} · commence en Souris</small>
              </span>
            </div>
            {crowdOn && <Votes snap={snap} a={A} b={B} />}
            <div className={styles.vsArena} style={{ ['--c' as string]: chaseArenaOf(snap.arena).accent }}>
              <img src={chaseArenaOf(snap.arena).image} alt="" />
              <span>
                Arène
                <b>{chaseArenaOf(snap.arena).name}</b>
              </span>
            </div>
            {tournament && (
              <div className={styles.standings}>
                {standings.map((p) => (
                  <i key={p.slot} style={{ ['--c' as string]: p.color }}>
                    {p.name} <b>{p.matchWins}</b>
                  </i>
                ))}
              </div>
            )}
          </div>
        )}

        {banner && banner.phase === sim.phase && (
          <div
            key={banner.id}
            className={`${styles.banner} ${styles[`banner_${banner.tone}`]}`}
            style={{ ['--c' as string]: banner.color ?? '#ffd21f', ['--ms' as string]: `${banner.ms}ms` }}
          >
            <div className={styles.bannerTitle}>{banner.title}</div>
            {banner.sub && (
              <div className={styles.bannerSub}>
                {banner.tone === 'win' && <Crown size={44} />} {banner.sub}
              </div>
            )}
          </div>
        )}

        {(snap.phase === 'roundEnd' || snap.phase === 'versus' || snap.phase === 'matchEnd') && <div className={styles.skipHint}>L’hôte peut passer depuis son téléphone</div>}

        <div className={styles.joinChip}>
          <QrCode size={34} />
          <span>
            Rejoindre
            <b>{room.code}</b>
          </span>
          <SoundToggle inline />
        </div>
      </ScaledStage>
    </div>
  )
}
