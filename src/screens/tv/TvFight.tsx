import { ArenaCurtain } from './ArenaCurtain'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Crown, Dumbbell, Footprints, Lightbulb, MapPin, Swords, Target, Timer, WifiOff, Zap } from 'lucide-react'
import { hitBubble, type HitBubble } from '../../game/hitWords'
import { BoxingSim, type FighterSpec } from '../../game/sim'
import { BONUS_INFO, RULES, TRAIN_DIFFS, screenToRing, type BonusType } from '../../game/config'
import { LinkDot } from '../LinkDot'
import { linkAlive, listen, send, type MatchResult, type PlayerSnapshot, type RoomView, type StateSnapshot } from '../../net/bus'
import { BOXE_ARENAS, pickBoxeArena } from '../../game/arenas'
import { Arena } from '../../three/Arena'
import { CHARACTERS } from '../../game/characters'
import { ScaledStage } from '../../components/ScaledStage'
import { SoundToggle } from '../../components/SoundToggle'
import { music } from '../../audio/music'
import { boxeTrack } from '../../audio/tracks'
import { setCrowd, sfx, stopCrowd } from '../../audio/sfx'
import { preloadVoice, speak, speakKiai, speakSweep } from '../../audio/voices'
import { EntranceOverlay } from './EntranceOverlay'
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

/** Compteur de combo sous la carte de l'attaquant : touches d'affilée et dégâts cumulés. */
function playCombo(el: HTMLDivElement | null | undefined, count: number, dmg: number) {
  if (!el) return
  el.innerHTML = '<b></b> coups <i></i>'
  el.querySelector('b')!.textContent = String(count)
  el.querySelector('i')!.textContent = `−${Math.round(dmg)}`
  el.classList.toggle(styles.comboBig, count >= 4)
  el.classList.remove(styles.comboPlay)
  void el.offsetWidth // relance l'animation CSS
  el.classList.add(styles.comboPlay)
}

interface CardProps {
  p: PlayerSnapshot
  graceLeft?: number
  fxRef: (el: HTMLDivElement | null) => void
  comboRef: (el: HTMLDivElement | null) => void
}

function PlayerCard({ p, graceLeft, fxRef, comboRef }: CardProps) {
  const prevHp = useRef(p.hp)
  const [hitKey, setHitKey] = useState(0)
  useEffect(() => {
    if (p.hp < prevHp.current - 0.5) setHitKey((k) => k + 1)
    prevHp.current = p.hp
  }, [p.hp])

  const stunned = p.state === 'stun'
  const ko = p.state === 'ko'
  const danger = !ko && p.hp <= RULES.dangerHp
  const cls = [styles.card, stunned && styles.stunned, ko && styles.ko, danger && styles.danger, p.offline && styles.offline].filter(Boolean).join(' ')
  return (
    <div className={cls} style={{ ['--c' as string]: p.color }}>
      <div className={hitKey ? styles.hitShake : undefined} key={hitKey}>
        <div className={styles.cardHead}>
          <span className={styles.avatar}>{p.dummy ? <Target size={20} /> : CHARACTERS[p.char].name[0]}</span>
          <span className={styles.cardName}>
            {p.bot && <Bot size={16} className={styles.botIcon} />}
            {p.name}
            {!p.dummy && <small className={styles.charName}> · {CHARACTERS[p.char].name}</small>}
            {stunned && <em> (Étourdi !)</em>}
            {!p.bot && !p.dummy && <LinkDot slot={p.slot} size={17} />}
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
      {p.offline && (
        <div className={styles.offlineTag}>
          <WifiOff size={16} /> {graceLeft === undefined ? 'Parti' : `Déconnecté · ${graceLeft} s`}
        </div>
      )}
      {/* Onomatopée du dernier coup (« BAM ! », « BLOQUÉ »…), écrite directement dans le DOM par playBubble */}
      <div ref={fxRef} className={styles.cardFx} />
      <div ref={comboRef} className={styles.cardCombo} />
    </div>
  )
}

/**
 * Image d'un bonus pour le message du combat. Pas de <BonusIcon> ici : ouvrir un second contexte 3D en plein
 * combat fige l'image. Images tirées du modèle 3D (public/boxe/bonus).
 */
const bonusImage = (b: BonusType) => `${import.meta.env.BASE_URL}boxe/bonus/${b}.webp`

/** Bandeau d'ouverture de l'entraînement (tutoriel express). */
const TRAIN_BANNER: Omit<Banner, 'id'> = { title: 'ENTRAÎNEMENT', sub: 'Entraîne tes combos sur le patin — esquive avec une pichenette', tone: 'intro' }

interface Props {
  room: RoomView
  roster: FighterSpec[]
  /** Cinématique d'entrée des boxeurs (pas après « Rejouer »). */
  entrance: boolean
  /** Fin de la célébration de victoire : classement à afficher sur le podium. */
  onOver: (r: MatchResult) => void
  /** Mode Entraînement : patin, sans manches ni chrono (cahier boxe_entrainement). */
  training?: boolean
}

export function TvFight({ room, roster, entrance, onOver, training = false }: Props) {
  // Une simulation par partie : le roster est figé au lancement
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sim = useMemo(() => {
    const s = new BoxingSim(roster, { entrance: entrance && !training, roomCode: room.code, training })
    // En développement : simulation accessible depuis la console (scripts de vérification)
    if (import.meta.env.DEV) (window as unknown as { __sim?: BoxingSim }).__sim = s
    return s
  }, [room.game])
  const arena = useMemo(() => pickBoxeArena(room.boxe?.arena, room.code, room.game), [room.game]) // eslint-disable-line react-hooks/exhaustive-deps
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver
  // Précharge les répliques des boxeurs de cette partie, et le thème de l'arène
  useEffect(() => {
    for (const f of sim.fighters) preloadVoice(f.char)
    music.preload(boxeTrack(arena))
    for (const b of Object.keys(BONUS_INFO) as BonusType[]) new Image().src = bonusImage(b)
  }, [sim, arena])
  const [snap, setSnap] = useState<StateSnapshot>(() => sim.snapshot())
  /** Arène prête (shaders compilés) : le rideau s'ouvre, la simulation avance. */
  const [ready, setReady] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [banner, setBanner] = useState<Banner | null>(null)
  const [emotes, setEmotes] = useState<Emote[]>([])
  /** Entraînement : astuce affichée dans la barre du bas (le joueur encaisse sans esquiver). */
  const [tip, setTip] = useState<{ id: number; text: string } | null>(null)
  const ids = useRef(1)
  const cardFx = useRef<(HTMLDivElement | null)[]>([])
  const cardCombo = useRef<(HTMLDivElement | null)[]>([])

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
        if (m.t === 'skip') return sim.skipEntrance()
        if (m.t === 'train') {
          if (m.cmd === 'reset') sim.trainReset()
          else if (m.cmd === 'slow') sim.setSlowDash(!sim.slowDash)
          else sim.trainDifficulty(m.cmd)
          return
        }
        if (m.t !== 'input' && m.t !== 'action' && m.t !== 'dash' && m.t !== 'grab' && m.t !== 'force' && m.t !== 'emote' && m.t !== 'gone') return
        // Le réseau parle en places de salle (0 à 5), la simulation en index de combattant
        const i = sim.indexOf(m.p)
        if (i < 0) return
        if (m.t === 'input') {
          const [mx, mz] = screenToRing(m.jx, m.jy)
          sim.setInput(i, mx, mz, m.guard)
        } else if (m.t === 'action') sim.action(i, m.a)
        else if (m.t === 'grab') sim.grab(i)
        else if (m.t === 'dash') {
          const [mx, mz] = screenToRing(m.jx, m.jy)
          sim.dash(i, mx, mz)
        } else if (m.t === 'force') {
          if (import.meta.env.DEV) sim.force(i, m.state)
        } else if (m.t === 'gone') sim.drop(i)
        else if (m.t === 'emote') {
          const f = sim.fighters[i]
          if (!f) return
          const id = ids.current++
          setEmotes((l) => [...l.slice(-20), { id, emoji: m.emoji, color: f.color, x: 8 + Math.random() * 84 }])
          window.setTimeout(() => setEmotes((l) => l.filter((e) => e.id !== id)), 3200)
        }
      }),
    [sim],
  )

  // Manettes perdues (moins de 30 s) : le boxeur reste sur place
  useEffect(() => {
    sim.fighters.forEach((f, i) => {
      if (f.bot || f.gone) return
      sim.setOffline(i, !room.slots[f.slot]?.connected && !linkAlive(f.slot))
    })
  }, [sim, room.slots])

  // Événements de jeu → toasts, bannières, retours haptiques des manettes
  useEffect(() => {
    let toastTimer = 0
    let bannerTimer = 0
    let tipTimer = 0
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
      if (e.type === 'combo') playCombo(cardCombo.current[e.who], e.count, e.dmg)
      if (e.type === 'bonusSpawn') {
        const b = BONUS_INFO[e.bonus]
        showToast({ text: `Bonus apparu au centre : ${b.label} (${b.effect}) !`, bonus: e.bonus })
      } else if (e.type === 'bonusPick') {
        const f = sim.fighters[e.who]
        showToast({ text: `${f.name} attrape ${BONUS_INFO[e.bonus].label} !`, bonus: e.bonus }, 2500)
        send({ t: 'event', p: f.slot, kind: 'bonus', bonus: e.bonus })
      } else if (e.type === 'hit') {
        send({ t: 'event', p: sim.fighters[e.attacker].slot, kind: 'hit-dealt' })
        send({ t: 'event', p: sim.fighters[e.target].slot, kind: e.strong && !e.blocked ? 'hit-strong' : 'hit-taken' })
      } else if (e.type === 'grab') {
        // La victime a un court instant pour se dégager : vibration et puce sur sa manette
        send({ t: 'event', p: sim.fighters[e.target].slot, kind: 'grabbed' })
      } else if (e.type === 'ko') {
        send({ t: 'event', p: sim.fighters[e.target].slot, kind: 'ko' })
      } else if (e.type === 'riposte') {
        const f = sim.fighters[e.who]
        if (!f || f.dummy) return
        // Fenêtre ouverte : astuce sur la manette ; riposte qui porte : annonce sur la TV (entraînement)
        if (!e.landed) send({ t: 'event', p: f.slot, kind: 'riposte' })
        else if (sim.training) showToast({ text: `Riposte de ${CHARACTERS[f.char].name} : +${Math.round((e.bonus ?? f.mods.counterBonus) * 100)} % !` }, 1800)
      } else if (e.type === 'dodged') {
        const f = sim.fighters[e.who]
        if (!f || f.dummy) return
        send({ t: 'event', p: f.slot, kind: 'dodged' })
        // Hors entraînement, l'esquive passive de l'ivresse (Jin-Soo) reste discrète : puce sur la manette seulement
        if (sim.training) showToast({ text: e.perfect ? `Esquive parfaite, ${f.name} : riposte !` : `Esquive réussie, ${f.name} !` }, 1600)
      } else if (e.type === 'tip') {
        const f = sim.fighters[e.who]
        send({ t: 'event', p: f.slot, kind: 'dodge-tip' })
        window.clearTimeout(tipTimer)
        setTip({ id: ids.current++, text: `${f.name} : une pichenette du joystick = esquive ! Évite le jab du patin.` })
        tipTimer = window.setTimeout(() => setTip(null), 4500)
      } else if (e.type === 'over') {
        onOverRef.current(sim.result())
      } else if (e.type === 'phase') {
        if (e.phase === 'intro') showBanner(sim.training ? TRAIN_BANNER : { title: `Manche ${e.round}`, sub: 'Prêts ?', tone: 'intro' }, 1700)
        else if (e.phase === 'fight') showBanner({ title: sim.training ? 'GO !' : 'FIGHT !', tone: 'intro' }, 900)
        else if (e.phase === 'roundEnd') {
          const w = sim.fighters[e.winner]
          showBanner(
            {
              title: e.reason === 'ko' ? 'K.O. !' : e.reason === 'draw' ? 'ÉGALITÉ !' : 'TEMPS !',
              sub: w ? `${w.name} remporte la manche ${e.round}` : 'Manche nulle : personne ne marque',
              tone: e.reason === 'ko' ? 'ko' : 'time',
              color: w?.color,
            },
            2800,
          )
        } else if (e.phase === 'matchEnd') {
          const w = sim.fighters[e.winner]
          showBanner({ title: 'VICTOIRE !', sub: w?.name, tone: 'win', color: w?.color }, 4000)
        }
      }
    })
    // L'intro de la manche 1 a été émise avant l'abonnement
    if (sim.phase === 'intro') showBanner(sim.training ? TRAIN_BANNER : { title: `Manche ${sim.round}`, sub: 'Prêts ?', tone: 'intro' }, 1700)
    return () => {
      off()
      window.clearTimeout(toastTimer)
      window.clearTimeout(bannerTimer)
      window.clearTimeout(tipTimer)
    }
  }, [sim])

  // Son : effets sur les événements du combat, musique selon la phase, foule selon l'action
  useEffect(() => {
    let hype = 0.3
    /** Spéciale lancée dont le son signature n'a pas encore joué (une fois, à la première touche). */
    let superSound = false
    music.play(boxeTrack(arena))
    const off = sim.on((e) => {
      switch (e.type) {
        case 'swing':
          sfx.swing(e.strong)
          break
        case 'dash':
          sfx.dash(sim.fighters[e.who]?.char)
          break
        case 'hit':
          if (e.perfect) sfx.perfect()
          else if (e.blocked) sfx.block()
          else if (e.special && superSound) {
            superSound = false
            sfx.special(e.char)
          } else sfx.hit(e.kind, e.strong, e.combo)
          // Voix : réplique du balayage qui fait tomber ; kiai sur les techniques (elles ont une onomatopée)
          // et les coups lourds ou finaux d'un combo, touchés ou bloqués. La spéciale a déjà sa réplique.
          if (!e.special) {
            if (e.kind === 'sweep' && !e.blocked) speakSweep(e.char)
            else if (e.word || e.strong) speakKiai(e.char, e.attacker)
          }
          hype = Math.min(1, hype + (e.strong ? 0.4 : e.combo >= 2 ? 0.18 : 0.08))
          break
        case 'super':
          // Réplique jouée une fois, au lancement, pendant l'arrêt sur image
          superSound = true
          sfx.super()
          speak(sim.fighters[e.who].char, 'special')
          hype = 1
          break
        case 'grab':
          sfx.grab()
          break
        case 'tech':
          sfx.tech()
          hype = Math.min(1, hype + 0.2)
          break
        case 'ropes':
          sfx.ropes()
          hype = Math.min(1, hype + 0.3)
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
          if (!sim.fighters[e.target].dummy) speak(sim.fighters[e.target].char, 'ko')
          hype = 1
          break
        case 'bonusSpawn':
          sfx.bonusSpawn()
          break
        case 'bonusPick':
          sfx.bonusPick()
          break
        case 'phase':
          if (e.phase === 'intro') music.play(boxeTrack(arena))
          if (e.phase === 'fight') {
            sfx.bell(1)
            sfx.fight()
          }
          if (e.phase === 'roundEnd') {
            sfx.bell(3)
            hype = 1
          }
          if (e.phase === 'matchEnd') {
            music.play('victory')
            const w = sim.fighters[e.winner]
            if (w) speak(w.char, 'win')
          }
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
  }, [sim, arena])

  const urgent = !training && snap.phase === 'fight' && snap.time <= 10
  const train = snap.train
  /** Deux boxeurs : écran de duel (grandes barres face à face, chrono au centre). */
  const duel = snap.players.length === 2

  return (
    <div className={styles.root}>
      <div className={styles.canvas}>
        <Arena sim={sim} arena={arena} onReady={() => setReady(true)} />
      </div>
      <ArenaCurtain mode="boxe" arena={BOXE_ARENAS[arena].name} image={BOXE_ARENAS[arena].image} ready={ready} />

      <ScaledStage className={`${styles.hud} ${snap.phase === 'entrance' ? styles.cinema : ''} ${duel ? styles.duel : ''}`}>
        <div className={styles.cards}>
          {snap.players.map((p, i) => (
            <PlayerCard key={i} p={p} graceLeft={room.slots[p.slot]?.graceLeft} fxRef={(el) => void (cardFx.current[i] = el)} comboRef={(el) => void (cardCombo.current[i] = el)} />
          ))}
        </div>

        <div className={styles.timerRow}>
          {train ? (
            <div className={styles.timer}>
              <span className={styles.timerLabel}>Entraînement</span>
              <span className={styles.trainDiff}>
                <Target size={26} /> {TRAIN_DIFFS.find((d) => d.id === train.diff)?.label}
              </span>
              {train.slow && <span className={styles.timerRound}>Esquives lentes</span>}
            </div>
          ) : (
            <div className={`${styles.timer} ${urgent ? styles.urgent : ''}`}>
              <span className={styles.timerLabel}>{duel ? 'Duel' : 'Mêlée générale'}</span>
              <span className={styles.timerValue}>{fmt(snap.time)}</span>
              <span className={styles.timerRound}>
                Manche {snap.round}/{RULES.maxRounds}
              </span>
            </div>
          )}
          <SoundToggle inline />
        </div>

        <EntranceOverlay sim={sim} players={snap.players} />

        {snap.phase === 'intro' && snap.round === 1 && (
          <div className={styles.arenaTag} style={{ ['--c' as string]: BOXE_ARENAS[arena].accent }}>
            <MapPin size={34} />
            <span>
              <b>{BOXE_ARENAS[arena].name}</b>
              <em>{BOXE_ARENAS[arena].tagline}</em>
            </span>
          </div>
        )}

        {banner && (
          <div key={banner.id} className={`${styles.banner} ${styles[`banner_${banner.tone}`]}`} style={{ ['--c' as string]: banner.color ?? '#b18cff' }}>
            <div className={styles.bannerTitle}>{banner.title}</div>
            {banner.sub && <div className={styles.bannerSub}>{banner.tone === 'win' && <Crown size={44} />} {banner.sub}</div>}
          </div>
        )}

        {toast && (
          <div key={toast.id} className={styles.toast} style={{ ['--c' as string]: toast.bonus ? BONUS_INFO[toast.bonus].color : '#f7c548' }}>
            {toast.bonus ? (
              <img className={styles.toastIcon} src={bonusImage(toast.bonus)} alt="" />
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
            Salle <strong>{room.code}</strong>
            <span className={styles.roomHint}>{room.joinUrl.replace(/^https?:\/\//, '')}</span>
          </div>
          {train ? (
            <div className={styles.trainBar}>
              {tip ? (
                <span key={tip.id} className={styles.trainTip}>
                  <Lightbulb size={20} /> {tip.text}
                </span>
              ) : (
                <span className={styles.trainCombo}>
                  Combo :{' '}
                  {train.combo.length ? (
                    train.combo.map((n, i) => (
                      <b key={i}>
                        {i > 0 && <i>→</i>}
                        {n}
                      </b>
                    ))
                  ) : (
                    <em>frappez le patin</em>
                  )}
                </span>
              )}
              {train.frames && (
                <span className={styles.trainStat}>
                  {train.frames.name} : départ <strong>{train.frames.startup}</strong> · retour <strong>{train.frames.recovery}</strong> · {train.frames.blocked ? 'bloqué' : 'porté'}{' '}
                  <strong>{train.frames.adv > 0 ? `+${train.frames.adv}` : train.frames.adv}</strong>
                </span>
              )}
              <span className={styles.trainStat}>
                Coups <strong>{train.hits}</strong>
              </span>
              <span className={styles.trainStat}>
                Esquives <strong>{train.dodges}</strong>
              </span>
            </div>
          ) : (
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
          )}
        </div>
      </ScaledStage>
    </div>
  )
}
