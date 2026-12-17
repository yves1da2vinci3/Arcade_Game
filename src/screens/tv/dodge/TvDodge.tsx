import { ArenaCurtain } from '../ArenaCurtain'
import { dodgeArenaOf } from '../../../game/dodge/arenas'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Crown, Footprints, Hand, Heart, QrCode, Volleyball, WifiOff, X, Zap } from 'lucide-react'
import { listen, send, type RoomView } from '../../../net/bus'
import { DodgeSim, type DodgeSpec } from '../../../game/dodge/sim'
import { DODGE, type Cover } from '../../../game/dodge/config'
import { stickToField } from '../../../game/dodge/view'
import type { BusMsg } from '../../../net/protocol'
import { launcherOf } from '../../../game/dodge/launchers'
import type { DodgePhase, DodgePlayerSnap, DodgeResult, DodgeSnapshot } from '../../../game/dodge/types'
import { DodgeArena, type DodgeFx } from '../../../three/dodge/DodgeArena'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { dodgeTrack } from '../../../audio/tracks'
import { setCrowd, sfx, stopCrowd } from '../../../audio/sfx'
import styles from './TvDodge.module.css'

interface Banner {
  id: number
  title: string
  sub?: string
  tone: 'intro' | 'go' | 'end' | 'win' | 'gold'
  color?: string
  /** Phase où il a été montré : il disparaît dès qu'elle change. */
  phase: DodgePhase
  /** Durée d'affichage : l'animation CSS l'efface d'elle-même à la fin. */
  ms: number
}

const fmt = (s: number) => {
  const v = Math.ceil(s)
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
}

const initials = (name: string) => name.slice(0, 2).toUpperCase()

/** Cartouche joueur du bandeau haut : initiales, pseudo, cœurs, pastille d'état (maquette TV). */
function PlayerCard({ p, gold, graceLeft }: { p: DodgePlayerSnap; gold: boolean; graceLeft?: number }) {
  const out = p.state === 'out'
  const prev = useRef(p.lives)
  const [hit, setHit] = useState(0)
  useEffect(() => {
    if (p.lives < prev.current) setHit((h) => h + 1)
    prev.current = p.lives
  }, [p.lives])

  let badge = null
  if (out) badge = <X size={22} strokeWidth={3} />
  else if (p.state === 'catch') badge = <Hand size={22} />
  else if (p.holding) badge = <Volleyball size={22} />
  else if (p.boots > 0) badge = <Zap size={22} fill="currentColor" />

  return (
    <div className={`${styles.card} ${out ? styles.cardOut : ''} ${p.offline ? styles.cardOffline : ''}`} style={{ ['--c' as string]: p.color, ['--a' as string]: launcherOf(p.launcher).accent }}>
      <div key={hit} className={hit ? styles.cardHit : undefined}>
        <span className={styles.ava}>{initials(p.name)}</span>
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardName}>
          {p.bot && <Bot size={16} />} {p.name}
          <span className={styles.wins}>
            {Array.from({ length: DODGE.roundsToWin }, (_, k) => (
              <i key={k} className={k < p.wins ? styles.winOn : undefined} />
            ))}
          </span>
        </div>
        {out ? (
          <div className={styles.outTag}>Éliminé</div>
        ) : p.offline ? (
          <div className={styles.outTag}>
            <WifiOff size={14} /> {graceLeft === undefined ? 'Parti' : `Déconnecté · ${graceLeft} s`}
          </div>
        ) : (
          <div className={styles.hearts}>
            {Array.from({ length: p.maxLives }, (_, k) => (
              <Heart key={k} size={18} className={k < p.lives ? styles.heartOn : styles.heartOff} fill={k < p.lives ? 'currentColor' : 'none'} />
            ))}
            {p.boots > 0 && (
              <span className={styles.bootsTag}>
                <Footprints size={14} /> {Math.ceil(p.boots)} s
              </span>
            )}
          </div>
        )}
      </div>
      {badge && <span className={`${styles.badge} ${out ? styles.badgeOut : gold ? styles.badgeGold : p.holding ? styles.badgeBall : ''}`}>{badge}</span>}
    </div>
  )
}

interface Props {
  room: RoomView
  roster: DodgeSpec[]
  onOver: (r: DodgeResult) => void
}

/** Pastille du layout de la manche : nom et mini-carte du stade (contour, ligne médiane, abris). */
function LayoutChip({ name, covers }: { name: string; covers: Cover[] }) {
  const W = DODGE.halfW
  const D = DODGE.halfD
  return (
    <div className={styles.layoutChip}>
      <svg viewBox={`${-W - 0.6} ${-D - 0.6} ${W * 2 + 1.2} ${D * 2 + 1.2}`} className={styles.layoutMap} aria-hidden>
        <rect x={-W} y={-D} width={W * 2} height={D * 2} rx={0.6} className={styles.layoutField} />
        <line x1={0} y1={-D} x2={0} y2={D} className={styles.layoutLine} />
        {covers.map((c, i) => (
          <rect key={i} x={c.x - c.hw} y={c.z - c.hd} width={c.hw * 2} height={c.hd * 2} rx={0.12} className={c.x < 0 ? styles.layoutCoverL : styles.layoutCoverR} />
        ))}
      </svg>
      <span>
        Terrain
        <b>{name}</b>
      </span>
    </div>
  )
}

/** Manche de Dodgeball Royale sur la TV : terrain 3D + HUD. La simulation tourne ici, le serveur relaie. */
export function TvDodge({ room, roster, onOver }: Props) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sim = useMemo(() => {
    const s = new DodgeSim(roster, { roomCode: room.code, ball: room.dodge.ball, arena: room.dodge.arena, matchId: room.game })
    if (import.meta.env.DEV) (window as unknown as { __dodge?: DodgeSim }).__dodge = s
    return s
  }, [room.game])
  const fx = useMemo<DodgeFx>(() => ({ shake: 0, hype: 0.3 }), [])
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver
  const [snap, setSnap] = useState<DodgeSnapshot>(() => sim.snapshot())
  /** Arène prête (shaders compilés) : le rideau s'ouvre, la simulation avance. */
  const [ready, setReady] = useState(false)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const ids = useRef(1)

  // Instantané HUD + diffusion aux manettes (10 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = sim.snapshot()
      setSnap(s)
      send({ t: 'dodge:state', s })
    }, 100)
    return () => window.clearInterval(id)
  }, [sim])

  // Manettes → simulation (le joystick parle en écran : tourné selon la vue du terrain)
  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'skip') return sim.skipRoundEnd()
        if (m.t !== 'input' && m.t !== 'dash' && m.t !== 'dodge:catch' && m.t !== 'dodge:throw' && m.t !== 'dodge:kick' && m.t !== 'dodge:ghost' && m.t !== 'gone') return
        const i = sim.indexOf(m.p)
        if (i < 0) return
        if (m.t === 'input') sim.setInput(i, ...stickToField(m.jx, m.jy))
        else if (m.t === 'dash') sim.dash(i, ...stickToField(m.jx, m.jy))
        else if (m.t === 'dodge:catch') {
          // Sans `act` : un appui (anciennes manettes)
          if (m.act === 'release') sim.catchRelease(i)
          else sim.catch(i)
        }
        else if (m.t === 'dodge:throw') {
          if (m.act === 'press') sim.throwPress(i)
          else sim.throwRelease(i)
        } else if (m.t === 'dodge:kick') {
          if (m.act === 'press') sim.kickPress(i)
          else sim.kickRelease(i)
        } else if (m.t === 'dodge:ghost') sim.ghost(i, m.act, m.target === undefined ? -1 : sim.indexOf(m.target))
        else if (m.t === 'gone') sim.drop(i)
      }),
    [sim],
  )

  // Manettes perdues (moins de 30 s) : le joueur reste sur place
  useEffect(() => {
    sim.players.forEach((p, i) => {
      if (p.bot || p.gone) return
      sim.setOffline(i, !room.slots[p.slot]?.connected)
    })
  }, [sim, room.slots])

  // Thème de l'arène mis en cache pendant le chargement
  useEffect(() => music.preload(dodgeTrack(sim.arenaId)), [sim])

  // Événements : bannières, toasts, vibrations des manettes, sons
  useEffect(() => {
    let bannerTimer = 0
    let toastTimer = 0
    const showBanner = (b: Omit<Banner, 'id' | 'phase' | 'ms'>, ms: number) => {
      window.clearTimeout(bannerTimer)
      setBanner({ ...b, id: ids.current++, phase: sim.phase, ms })
      bannerTimer = window.setTimeout(() => setBanner(null), ms)
    }
    const showToast = (text: string, ms = 2600) => {
      window.clearTimeout(toastTimer)
      setToast({ id: ids.current++, text })
      toastTimer = window.setTimeout(() => setToast(null), ms)
    }
    const ev = (i: number, kind: Extract<BusMsg, { t: 'event' }>['kind']) => {
      const p = sim.players[i]
      if (p && !p.bot) send({ t: 'event', p: p.slot, kind })
    }
    music.play(dodgeTrack(sim.arenaId))
    const off = sim.on((e) => {
      switch (e.type) {
        case 'phase':
          if (e.phase === 'intro') {
            music.play(dodgeTrack(sim.arenaId))
            showBanner({ title: `Manche ${e.round}`, sub: 'Prêts ?', tone: 'intro' }, 1900)
          } else if (e.phase === 'play') {
            sfx.bell(1)
            sfx.fight()
            showBanner({ title: 'BALLE AU PRISONNIER !', tone: 'go' }, 1000)
          } else if (e.phase === 'roundEnd') {
            sfx.bell(3)
            const w = sim.players[e.winner ?? -1]
            showBanner(
              {
                title: e.reason === 'time' ? 'TEMPS !' : e.reason === 'draw' ? 'ÉGALITÉ !' : 'DERNIER DEBOUT !',
                sub: w ? `${w.name} remporte la manche ${e.round}` : 'Manche nulle',
                tone: 'end',
                color: w?.color,
              },
              2900,
            )
          } else if (e.phase === 'matchEnd') {
            music.play('victory')
            const w = sim.players[e.winner ?? -1]
            showBanner({ title: 'VICTOIRE !', sub: w?.name, tone: 'win', color: w?.color }, 4200)
          }
          break
        case 'throw':
          if (e.super) sfx.swell()
          else sfx.whoosh()
          break
        case 'hit':
          sfx.slam()
          ev(e.attacker, 'hit-dealt')
          ev(e.target, e.super ? 'hit-strong' : 'hit-taken')
          if (e.gold) {
            const a = sim.players[e.attacker]
            const t = sim.players[e.target]
            if (a && t) showToast(`${a.name} touche ${t.name} avec la balle d’or : une vie en moins !`, 2000)
          }
          break
        case 'catch': {
          sfx.lock()
          sfx.cheer()
          ev(e.who, 'catch')
          ev(e.thrower, 'caught')
          const c = sim.players[e.who]
          const t = sim.players[e.thrower]
          if (c && t) showToast(e.gold ? `${c.name} attrape la balle d’or : ${t.name} perd une vie !` : `${c.name} intercepte la balle de ${t.name} !`)
          break
        }
        case 'out': {
          sfx.ko()
          ev(e.target, 'ko')
          const p = sim.players[e.target]
          if (p) showToast(`${p.name} est éliminé${p.gone ? ' (parti)' : ''} !`)
          break
        }
        case 'dash':
          sfx.dash()
          break
        case 'pickup': {
          if (!e.gold) {
            sfx.click()
            break
          }
          sfx.bonusPick()
          const p = sim.players[e.who]
          if (p) showToast(`${p.name} tient la balle d’or !`, 1600)
          break
        }
        case 'hunt':
          sfx.swell()
          sfx.bell(2)
          fx.hype = 1
          showBanner({ title: 'CHASSE À L’OR !', sub: 'Une seule balle, une vie par touche', tone: 'gold', color: '#f7c548' }, 2000)
          sim.players.forEach((_, i) => ev(i, 'hunt'))
          break
        case 'ghostDrop': {
          sfx.whoosh()
          const p = sim.players[e.who]
          if (p) showToast(`${p.name} (éliminé) lâche une balle !`, 1600)
          break
        }
        case 'jam': {
          sfx.stun()
          ev(e.target, 'jammed')
          const a = sim.players[e.who]
          const b = sim.players[e.target]
          if (a && b) showToast(`${a.name} (éliminé) brouille ${b.name} !`, 1600)
          break
        }
        case 'charged':
          ev(e.who, 'charged')
          break
        case 'bonusSpawn':
          sfx.bonusSpawn()
          showToast('Bottes Éclair sur le terrain : vitesse ×1,35 pendant 3 s !')
          break
        case 'bonusPick': {
          sfx.bonusPick()
          ev(e.who, 'bonus')
          const p = sim.players[e.who]
          if (p) showToast(`${p.name} enfile les Bottes Éclair !`)
          break
        }
        case 'ballSpawn':
          sfx.bonusSpawn()
          showToast('BALLE ! Une nouvelle balle au centre')
          break
        case 'zone':
          sfx.bell(2)
          showBanner({ title: 'LA ZONE SE RESSERRE !', sub: 'Restez au centre du terrain', tone: 'go' }, 1600)
          break
        case 'zoneHurt':
          sfx.stun()
          ev(e.target, 'hit-taken')
          break
        case 'coverDrop':
          sfx.whoosh()
          showToast('Les abris rentrent dans le sol !')
          break
        case 'tackle': {
          sfx.slam()
          ev(e.who, 'tackle')
          ev(e.target, 'tackled')
          const a = sim.players[e.who]
          const b = sim.players[e.target]
          if (a && b) showToast(`${a.name} fauche ${b.name} !`, 1800)
          break
        }
        case 'struggle':
          sfx.lock()
          ev(e.thief, 'struggle')
          ev(e.carrier, 'struggle')
          break
        case 'struggleEnd': {
          const w = sim.players[e.winner]
          if (!w) break
          sfx.cheer()
          showToast(e.winner === e.thief ? `${w.name} arrache la balle !` : `${w.name} garde la balle !`, 1800)
          break
        }
        case 'over':
          onOverRef.current(sim.result())
          break
      }
    })
    if (sim.phase === 'intro') showBanner({ title: `Manche ${sim.round}`, sub: 'Prêts ?', tone: 'intro' }, 1900)
    const crowd = window.setInterval(() => {
      setCrowd(fx.hype)
      music.setIntensity(sim.phase === 'play' && sim.time <= 10 ? 1 : fx.hype * 0.5)
    }, 200)
    return () => {
      off()
      window.clearTimeout(bannerTimer)
      window.clearTimeout(toastTimer)
      window.clearInterval(crowd)
      stopCrowd()
      music.setIntensity(0)
    }
  }, [sim, fx])

  const half = Math.ceil(snap.players.length / 2)
  const left = snap.players.slice(0, half)
  const right = snap.players.slice(half)
  const urgent = snap.phase === 'play' && snap.time <= 10
  // Layout de la manche : annoncé pendant l'intro et juste après le coup d'envoi
  const showLayout = snap.phase === 'intro' || (snap.phase === 'play' && DODGE.roundTime - snap.time < 0.8)

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <DodgeArena sim={sim} fx={fx} ball={room.dodge.ball} onReady={() => setReady(true)} />
      </div>
      <ArenaCurtain mode="dodge" arena={dodgeArenaOf(sim.arenaId).name} image={dodgeArenaOf(sim.arenaId).image} ready={ready} />

      <ScaledStage className={styles.hud}>
        <div className={styles.topBar}>
          <div className={styles.side}>
            {left.map((p) => (
              <PlayerCard key={p.slot} p={p} gold={snap.gold === p.slot} graceLeft={room.slots[p.slot]?.graceLeft} />
            ))}
          </div>
          <div className={`${styles.clock} ${urgent ? styles.clockHot : ''}`}>
            <span>
              Manche {snap.round} / {DODGE.maxRounds}
            </span>
            <b>{fmt(snap.time)}</b>
          </div>
          <div className={styles.side}>
            {right.map((p) => (
              <PlayerCard key={p.slot} p={p} gold={snap.gold === p.slot} graceLeft={room.slots[p.slot]?.graceLeft} />
            ))}
          </div>
        </div>

        {banner && banner.phase === sim.phase && (
          <div
            key={`b${banner.id}`}
            className={`${styles.banner} ${styles[`banner_${banner.tone}`]}`}
            style={{ ['--c' as string]: banner.color ?? '#3fc8ff', ['--ms' as string]: `${banner.ms}ms` }}
          >
            <div className={styles.bannerTitle}>{banner.title}</div>
            {banner.sub && (
              <div className={styles.bannerSub}>
                {banner.tone === 'win' && <Crown size={44} />} {banner.sub}
              </div>
            )}
          </div>
        )}

        {toast && (
          <div key={`t${toast.id}`} className={styles.toast}>
            <Zap size={24} fill="currentColor" /> {toast.text}
          </div>
        )}

        {showLayout && <LayoutChip key={`l${snap.round}`} name={snap.layout} covers={sim.covers} />}

        {snap.phase === 'roundEnd' && <div className={styles.skipHint}>L’hôte peut passer depuis son téléphone</div>}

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
