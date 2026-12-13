import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Crown, Dumbbell, Footprints, Swords, Timer, Zap } from 'lucide-react'
import { hitBubble, type HitBubble } from '../../game/hitWords'
import { BonusIcon } from '../../components/BonusIcon'
import { BoxingSim } from '../../game/sim'
import { BONUS_INFO, ROOM_CODE, RULES, playerCount, screenToRing, type BonusType } from '../../game/config'
import { listen, send, type PlayerSnapshot, type StateSnapshot } from '../../net/bus'
import { Arena } from '../../three/Arena'
import { CHARACTERS, resolveCharacters, type CharacterId } from '../../game/characters'
import { ScaledStage } from '../../components/ScaledStage'
import { SoundToggle } from '../../components/SoundToggle'
import { music } from '../../audio/music'
import { setCrowd, sfx, stopCrowd } from '../../audio/sfx'
import styles from './TvFight.module.css'

interface Toast {
  id: number
  text: string
  bonus?: BonusType
}

interface Banner {
  id: number
  title: string
  sub?: string
  tone: 'intro' | 'ko' | 'time' | 'win'
  color?: string
}

interface Emote {
  id: number
  emoji: string
  color: string
  x: number
}

const fmt = (s: number) => {
  const v = Math.ceil(s)
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
}

const TITLES: [string, (p: { dealt: number; taken: number; kos: number; blocked: number }) => number][] = [
  ['Cogneur fou', (s) => s.dealt],
  ['Mur de briques', (s) => s.blocked],
  ['Intouchable', (s) => -s.taken],
  ['Faucheur', (s) => s.kos],
]

/** Affiche une onomatopée sur la carte d'un joueur (remplace la précédente, relance l'animation). */
function playBubble(el: HTMLDivElement | null | undefined, b: HitBubble) {
  if (!el) return
  el.textContent = b.text
  el.style.setProperty('--fx', b.color)
  el.style.setProperty('--tilt', `${(Math.random() - 0.5) * 14}deg`)
  el.className = styles.cardFx
  void el.offsetWidth // relance l'animation CSS
  el.className = `${styles.cardFx} ${styles[`fx_${b.kind}`]} ${styles.fxPlay}`
}

/** Bandeau de présentation pendant l'entrée d'un boxeur (bas de l'écran, le boxeur reste visible). */
function EntranceCard({ p, idx }: { p: PlayerSnapshot | undefined; idx: number }) {
  if (!p) return null
  const c = CHARACTERS[p.char]
  return (
    <div className={styles.entrance} style={{ ['--c' as string]: p.color, ['--a' as string]: c.accent }}>
      <div className={styles.entrancePlayer}>
        J{idx + 1} • {p.name}
      </div>
      <div className={styles.entranceName}>{c.name}</div>
      <div className={styles.entranceTag}>{c.tagline}</div>
      <div className={styles.entranceSpecial}>
        <Zap size={22} fill="currentColor" /> Spéciale : {c.special}
      </div>
    </div>
  )
}

function PlayerCard({ p, idx, fxRef }: { p: PlayerSnapshot; idx: number; fxRef: (el: HTMLDivElement | null) => void }) {
  const prevHp = useRef(p.hp)
  const [hitKey, setHitKey] = useState(0)
  useEffect(() => {
    if (p.hp < prevHp.current - 0.5) setHitKey((k) => k + 1)
    prevHp.current = p.hp
  }, [p.hp])

  const stunned = p.state === 'stun'
  const ko = p.state === 'ko'
  const danger = !ko && p.hp <= RULES.dangerHp
  const cls = [styles.card, stunned && styles.stunned, ko && styles.ko, danger && styles.danger].filter(Boolean).join(' ')
  return (
    <div className={cls} style={{ ['--c' as string]: p.color }}>
      <div className={hitKey ? styles.hitShake : undefined} key={hitKey}>
        <div className={styles.cardHead}>
          <span className={styles.avatar}>{CHARACTERS[p.char].name[0]}</span>
          <span className={styles.cardName}>
            J{idx + 1} • {p.name}
            <small className={styles.charName}> · {CHARACTERS[p.char].name}</small>
            {stunned && <em> (Étourdi !)</em>}
          </span>
          <span className={styles.badges}>
            {p.power > 0 && (
              <span className={styles.buff} title="Gant d'Or">
                <Dumbbell size={14} /> x2
              </span>
            )}
            {p.speed > 0 && (
              <span className={`${styles.buff} ${styles.buffSpeed}`} title="Bottes Éclair">
                <Footprints size={14} />
              </span>
            )}
          </span>
          <span className={styles.pct}>{ko ? 'K.O.' : `${Math.round(p.hp)}%`}</span>
        </div>
        <div className={styles.hpTrack}>
          <div className={styles.hpTrail} style={{ width: `${p.hp}%` }} />
          <div className={styles.hpFill} style={{ width: `${p.hp}%` }} />
        </div>
        <div className={styles.stTrack}>
          <div className={styles.stFill} style={{ width: `${p.stamina}%` }} />
        </div>
      </div>
      {/* Onomatopée du dernier coup (« BAM ! », « BLOQUÉ »…), écrite directement dans le DOM par playBubble */}
      <div ref={fxRef} className={styles.cardFx} />
    </div>
  )
}

export function TvFight() {
  const location = useLocation()
  const n = playerCount(location.search)
  const chars = resolveCharacters(location.search, n).join(',')
  // ?entree=0 : pas de cinématique d'entrée (développement)
  const entrance = new URLSearchParams(location.search).get('entree') !== '0'
  const sim = useMemo(() => new BoxingSim(n, chars.split(',') as CharacterId[], { entrance }), [n, chars, entrance])
  const [snap, setSnap] = useState<StateSnapshot>(() => sim.snapshot())
  const [toast, setToast] = useState<Toast | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  /** Boxeur présenté par la cinématique d'entrée (-1 : aucune). */
  const [presented, setPresented] = useState(() => (sim.phase === 'entrance' ? sim.entranceWho : -1))
  const [emotes, setEmotes] = useState<Emote[]>([])
  const ids = useRef(1)
  const cardFx = useRef<(HTMLDivElement | null)[]>([])

  // Instantané HUD + diffusion aux manettes (10 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = sim.snapshot()
      setSnap(s)
      send({ t: 'state', s })
    }, 100)
    return () => window.clearInterval(id)
  }, [sim])

  // Entrées des manettes
  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'input') {
          const [mx, mz] = screenToRing(m.jx, m.jy)
          sim.setInput(m.p, mx, mz, m.guard)
        } else if (m.t === 'action') sim.action(m.p, m.a, m.side)
        else if (m.t === 'dash') {
          const [mx, mz] = screenToRing(m.jx, m.jy)
          sim.dash(m.p, mx, mz)
        } else if (m.t === 'force') sim.force(m.p, m.state)
        else if (m.t === 'emote') {
          const f = sim.fighters[m.p]
          if (!f) return
          const id = ids.current++
          setEmotes((l) => [...l.slice(-20), { id, emoji: m.emoji, color: f.color, x: 8 + Math.random() * 84 }])
          window.setTimeout(() => setEmotes((l) => l.filter((e) => e.id !== id)), 3200)
        }
      }),
    [sim],
  )

  // Événements de jeu → toasts, bannières, retours haptiques des manettes
  useEffect(() => {
    let toastTimer = 0
    let bannerTimer = 0
    const showToast = (t: Omit<Toast, 'id'>, ms = 3500) => {
      window.clearTimeout(toastTimer)
      setToast({ ...t, id: ids.current++ })
      toastTimer = window.setTimeout(() => setToast(null), ms)
    }
    const showBanner = (b: Omit<Banner, 'id'>, ms: number) => {
      window.clearTimeout(bannerTimer)
      setBanner({ ...b, id: ids.current++ })
      bannerTimer = window.setTimeout(() => setBanner(null), ms)
    }
    const off = sim.on((e) => {
      const bubble = hitBubble(e, sim)
      if (bubble) playBubble(cardFx.current[bubble.card], bubble)
      if (e.type === 'bonusSpawn') {
        const b = BONUS_INFO[e.bonus]
        showToast({ text: `Bonus apparu au centre : ${b.label} (${b.effect}) !`, bonus: e.bonus })
      } else if (e.type === 'bonusPick') {
        const f = sim.fighters[e.who]
        showToast({ text: `${f.name} attrape ${BONUS_INFO[e.bonus].label} !`, bonus: e.bonus }, 2500)
        send({ t: 'event', p: e.who, kind: 'bonus', bonus: e.bonus })
      } else if (e.type === 'hit') {
        send({ t: 'event', p: e.attacker, kind: 'hit-dealt' })
        send({ t: 'event', p: e.target, kind: e.strong && !e.blocked ? 'hit-strong' : 'hit-taken' })
      } else if (e.type === 'ko') {
        send({ t: 'event', p: e.target, kind: 'ko' })
      } else if (e.type === 'entrance') {
        setPresented(e.who)
      } else if (e.type === 'phase') {
        if (e.phase !== 'entrance') setPresented(-1)
        if (e.phase === 'intro') showBanner({ title: `Manche ${e.round}`, sub: 'Prêts ?', tone: 'intro' }, 1700)
        else if (e.phase === 'fight') showBanner({ title: 'FIGHT !', tone: 'intro' }, 900)
        else if (e.phase === 'roundEnd') {
          const w = sim.fighters[e.winner]
          showBanner(
            {
              title: e.reason === 'ko' ? 'K.O. !' : 'TEMPS !',
              sub: w ? `${w.name} remporte la manche ${e.round}` : 'Égalité',
              tone: e.reason === 'ko' ? 'ko' : 'time',
              color: w?.color,
            },
            4300,
          )
        } else if (e.phase === 'matchEnd') {
          const w = sim.fighters[e.winner]
          showBanner({ title: 'VICTOIRE !', sub: w?.name, tone: 'win', color: w?.color }, 7800)
        }
      }
    })
    // L'intro de la manche 1 a été émise avant l'abonnement
    if (sim.phase === 'intro') showBanner({ title: `Manche ${sim.round}`, sub: 'Prêts ?', tone: 'intro' }, 1700)
    return () => {
      off()
      window.clearTimeout(toastTimer)
      window.clearTimeout(bannerTimer)
    }
  }, [sim])

  // Son : effets sur les événements du combat, musique selon la phase, foule selon l'action
  useEffect(() => {
    let hype = 0.3
    music.play('fight')
    const off = sim.on((e) => {
      switch (e.type) {
        case 'swing':
          sfx.swing(e.strong)
          break
        case 'dash':
          sfx.dash()
          break
        case 'hit':
          if (e.blocked) sfx.block()
          else if (e.move) sfx.strike(e.move)
          else if (e.strong) sfx.uppercut(e.char)
          else sfx.jab()
          hype = Math.min(1, hype + (e.strong ? 0.4 : e.move ? 0.25 : 0.08))
          break
        case 'entrance':
          sfx.cheer()
          hype = 0.8
          break
        case 'stun':
          sfx.stun()
          break
        case 'ko':
          sfx.ko()
          hype = 1
          break
        case 'bonusSpawn':
          sfx.bonusSpawn()
          break
        case 'bonusPick':
          sfx.bonusPick()
          break
        case 'phase':
          if (e.phase === 'intro') music.play('fight')
          if (e.phase === 'fight') {
            sfx.bell(1)
            sfx.fight()
          }
          if (e.phase === 'roundEnd') {
            sfx.bell(3)
            hype = 1
          }
          if (e.phase === 'matchEnd') music.play('victory')
          break
      }
    })
    const id = window.setInterval(() => {
      hype = Math.max(0.25, hype - 0.04)
      setCrowd(hype)
      music.setIntensity(sim.phase === 'fight' && sim.time <= 10 ? 1 : hype * 0.5)
    }, 200)
    return () => {
      off()
      window.clearInterval(id)
      stopCrowd()
      music.setIntensity(0)
    }
  }, [sim])

  const urgent = snap.phase === 'fight' && snap.time <= 10
  const titles =
    banner?.tone === 'win'
      ? TITLES.map(([label, score]) => {
          const best = [...sim.fighters].sort((a, b) => score(b.stats) - score(a.stats))[0]
          return { label, name: best.name, color: best.color }
        })
      : []

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <Arena sim={sim} />
      </div>

      <ScaledStage className={styles.hud}>
        <div className={styles.cards}>
          {snap.players.map((p, i) => (
            <PlayerCard key={i} p={p} idx={i} fxRef={(el) => void (cardFx.current[i] = el)} />
          ))}
        </div>

        <div className={styles.timerRow}>
          <div className={`${styles.timer} ${urgent ? styles.urgent : ''}`}>
            <span className={styles.timerLabel}>Mêlée générale</span>
            <span className={styles.timerValue}>{fmt(snap.time)}</span>
            <span className={styles.timerRound}>
              Manche {snap.round}/{RULES.maxRounds}
            </span>
          </div>
          <SoundToggle inline />
        </div>

        {presented >= 0 && <EntranceCard key={presented} p={snap.players[presented]} idx={presented} />}

        {banner && (
          <div key={banner.id} className={`${styles.banner} ${styles[`banner_${banner.tone}`]}`} style={{ ['--c' as string]: banner.color ?? '#b18cff' }}>
            <div className={styles.bannerTitle}>{banner.title}</div>
            {banner.sub && <div className={styles.bannerSub}>{banner.tone === 'win' && <Crown size={44} />} {banner.sub}</div>}
            {titles.length > 0 && (
              <div className={styles.titles}>
                {titles.map((t) => (
                  <div key={t.label} className={styles.titleChip} style={{ ['--c' as string]: t.color }}>
                    <span>{t.label}</span>
                    <strong>{t.name}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {toast && (
          <div key={toast.id} className={styles.toast} style={{ ['--c' as string]: toast.bonus ? BONUS_INFO[toast.bonus].color : '#f7c548' }}>
            {toast.bonus ? (
              <span className={styles.toastIcon}>
                <BonusIcon type={toast.bonus} size={84} color={BONUS_INFO[toast.bonus].color} />
              </span>
            ) : (
              <Zap size={26} fill="currentColor" />
            )}
            {toast.text}
          </div>
        )}

        {emotes.map((e) => (
          <div key={e.id} className={styles.emote} style={{ left: `${e.x}%`, ['--c' as string]: e.color }}>
            {e.emoji}
          </div>
        ))}

        <div className={styles.bottomBar}>
          <div className={styles.room}>
            <Swords size={20} />
            Salle <strong>{ROOM_CODE}</strong>
            <span className={styles.roomHint}>Rejoindre : ouvrez /play sur votre téléphone</span>
          </div>
          <div className={styles.wins}>
            <Timer size={18} />
            <span className={styles.winsLabel}>Manches gagnées</span>
            {snap.players.map((p, i) => (
              <span key={i} className={styles.winPill} style={{ ['--c' as string]: p.color }}>
                {p.name}
                <span className={styles.dots}>
                  {Array.from({ length: RULES.roundsToWin }, (_, k) => (
                    <i key={k} className={k < p.wins ? styles.dotOn : undefined} />
                  ))}
                </span>
              </span>
            ))}
          </div>
        </div>
      </ScaledStage>
    </div>
  )
}
