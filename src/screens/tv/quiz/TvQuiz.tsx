import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, Check, Clock3, Flame, Swords, X, Zap } from 'lucide-react'
import { listen, send, type RosterEntry } from '../../../net/bus'
import { ANSWER_STYLES, avatarOf, themeOf } from '../../../game/quiz/catalog'
import { loadQuestions } from '../../../game/quiz/packs'
import { remember, seen } from '../../../game/quiz/memory'
import { botPlan, buildResult, draw, pickSpecial, points, rank, VOL_BONUS, type QuizPlayer } from '../../../game/quiz/engine'
import type { AvatarId, QuizPhase, QuizQuestion, QuizResult, QuizSettings, QuizStateMsg, SpecialKind } from '../../../game/quiz/types'
import { QuizShape } from '../../../components/QuizShape'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import styles from './TvQuiz.module.css'

const INTRO = 3.2
const REVEAL = 4
const TRANSITION = 1.6
/** Bannière de la question spéciale, au début de la question. */
const SPECIAL_BANNER = 2.4

interface QuizRosterEntry extends RosterEntry {
  avatar: AvatarId
}

interface Answer {
  choice: number
  elapsed: number
}

interface Game {
  phase: QuizPhase | 'loading' | 'empty'
  /** Question en cours (en transition : la précédente, -1 avant la première). */
  q: number
  phaseAt: number
  questions: QuizQuestion[]
  special: { index: number; kind: SpecialKind } | null
  players: QuizPlayer[]
  answers: Map<number, Answer>
  bots: Map<number, { at: number; choice: number }>
  gone: Set<number>
  /** Points gagnés à la dernière révélation, par place. */
  gained: Map<number, number>
  volWinner: number | null
  over: boolean
}

const SPECIAL_INFO: Record<SpecialKind, { label: string; text: string }> = {
  double: { label: 'Double points', text: 'Cette question rapporte ×2 !' },
  vol: { label: 'Vol', text: `Seul à trouver ? +${VOL_BONUS} bonus !` },
}

interface Props {
  roster: QuizRosterEntry[]
  settings: QuizSettings
  /** Après « Rejouer » : pas d'intro du thème. */
  quick: boolean
  onOver: (r: QuizResult) => void
}

/** Manche de quiz sur la TV : la console tire les questions, tient le chrono, compte les points et pilote les bots. */
export function TvQuiz({ roster, settings, quick, onOver }: Props) {
  const theme = themeOf(settings.theme)
  const duration = settings.duration
  const g = useRef<Game>({
    phase: 'loading',
    q: -1,
    phaseAt: performance.now(),
    questions: [],
    special: null,
    players: roster.map((r, i) => ({ slot: r.slot, name: r.name, color: r.color, avatar: r.avatar, bot: r.bot, order: i, score: 0, good: 0, timeSum: 0, answers: 0 })),
    answers: new Map(),
    bots: new Map(),
    gone: new Set(),
    gained: new Map(),
    volWinner: null,
    over: false,
  })
  const [, setFrame] = useState(0)
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver

  const elapsed = () => (performance.now() - g.current.phaseAt) / 1000

  const stateMsg = (): QuizStateMsg => {
    const s = g.current
    const special = s.special && s.special.index === s.q ? s.special.kind : null
    const msg: QuizStateMsg = {
      phase: s.phase === 'loading' || s.phase === 'empty' ? 'intro' : s.phase,
      q: s.q,
      total: s.questions.length || settings.count,
      timeLeft: s.phase === 'question' ? Math.max(0, Math.ceil(duration - elapsed())) : 0,
      duration,
      special,
      answered: [...s.answers.keys()],
    }
    if (s.phase === 'reveal') {
      const ranked = rank(s.players)
      msg.correct = s.questions[s.q].correct
      msg.outcomes = s.players.map((p) => ({
        slot: p.slot,
        choice: s.answers.get(p.slot)?.choice ?? null,
        gained: s.gained.get(p.slot) ?? 0,
        score: p.score,
        rank: ranked.findIndex((x) => x.slot === p.slot) + 1,
      }))
    }
    return msg
  }
  const broadcast = () => send({ t: 'quiz:state', s: stateMsg() })

  const setPhase = (phase: Game['phase'], q = g.current.q) => {
    g.current.phase = phase
    g.current.q = q
    g.current.phaseAt = performance.now()
    broadcast()
    setFrame((f) => f + 1)
  }

  const startQuestion = (q: number) => {
    const s = g.current
    s.answers = new Map()
    s.gained = new Map()
    s.volWinner = null
    s.bots = new Map(s.players.filter((p) => p.bot).map((p) => [p.slot, botPlan(p.bot!, duration, s.questions[q].correct)]))
    remember(s.questions[q].id)
    setPhase('question', q)
    music.quiz(settings.bed, 'question')
    if (s.special?.index === q) sfx.quizSpecial()
    else sfx.quizWhoosh()
  }

  const reveal = () => {
    const s = g.current
    const question = s.questions[s.q]
    const special = s.special?.index === s.q ? s.special.kind : null
    const right: number[] = []
    for (const p of s.players) {
      const a = s.answers.get(p.slot)
      if (!a) continue
      p.answers += 1
      p.timeSum += a.elapsed
      if (a.choice !== question.correct) continue
      const pts = points(a.elapsed, duration, special)
      p.score += pts
      p.good += 1
      s.gained.set(p.slot, pts)
      right.push(p.slot)
    }
    if (special === 'vol' && right.length === 1) {
      const p = s.players.find((x) => x.slot === right[0])!
      p.score += VOL_BONUS
      s.gained.set(p.slot, (s.gained.get(p.slot) ?? 0) + VOL_BONUS)
      s.volWinner = p.slot
    }
    music.quiz(settings.bed, 'reveal')
    if (right.length) sfx.quizCorrect()
    else sfx.quizWrong()
    setPhase('reveal')
  }

  const finish = () => {
    const s = g.current
    if (s.over) return
    s.over = true
    onOverRef.current(buildResult(s.players, s.questions.length))
  }

  // Pioche des questions (packs locaux, ou pack Anthropic pour thème libre)
  useEffect(() => {
    music.quiz(settings.bed, 'salon')
    let alive = true
    const begin = (pool: QuizQuestion[]) => {
      if (!alive) return
      const s = g.current
      s.questions = draw(pool, settings.count, Math.random, seen())
      s.special = pickSpecial(s.questions.length, settings.specials)
      if (!s.questions.length) setPhase('empty')
      else if (quick) setPhase('transition', -1)
      else {
        sfx.quizSpecial()
        setPhase('intro')
      }
    }

    if (settings.theme === 'custom') {
      const stop = listen((m) => {
        if (m.t !== 'quiz:pack' || !alive) return
        stop()
        begin(m.questions)
      })
      send({ t: 'quiz:need-pack' })
      const timer = window.setTimeout(() => {
        if (!alive || g.current.questions.length) return
        setPhase('empty')
      }, 45_000)
      return () => {
        alive = false
        stop()
        window.clearTimeout(timer)
      }
    }

    loadQuestions(settings.theme).then(begin)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Réponses des manettes, joueurs partis
  useEffect(
    () =>
      listen((m) => {
        const s = g.current
        if (m.t === 'gone') s.gone.add(m.p)
        if (m.t !== 'quiz:answer' || s.phase !== 'question' || m.q !== s.q) return
        if (!roster.some((r) => r.slot === m.p && !r.bot) || s.answers.has(m.p)) return
        const choice = Math.floor(Number(m.choice))
        if (!(choice >= 0 && choice < 4)) return
        s.answers.set(m.p, { choice, elapsed: Math.min(duration, elapsed()) })
        sfx.quizClick()
        broadcast()
        setFrame((f) => f + 1)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  // Horloge de la manche
  useEffect(() => {
    let lastSec = -1
    const id = window.setInterval(() => {
      const s = g.current
      const t = elapsed()
      switch (s.phase) {
        case 'intro':
          if (t >= INTRO) startQuestion(0)
          break
        case 'question': {
          for (const [slot, plan] of s.bots) {
            if (!s.answers.has(slot) && t >= plan.at) s.answers.set(slot, { choice: plan.choice, elapsed: plan.at })
          }
          const left = Math.ceil(duration - t)
          if (left !== lastSec) {
            lastSec = left
            if (left > 0 && left <= 5) {
              music.quiz(settings.bed, 'rush')
              sfx.quizTick(left === 1 ? 2 : 1)
            }
          }
          const all = s.players.every((p) => s.gone.has(p.slot) || s.answers.has(p.slot))
          if (t >= duration || all) reveal()
          break
        }
        case 'reveal':
          if (t >= REVEAL) {
            if (s.q + 1 < s.questions.length) {
              music.quiz(settings.bed, 'salon')
              setPhase('transition')
            } else finish()
          }
          break
        case 'transition':
          if (t >= TRANSITION) startQuestion(s.q + 1)
          break
        case 'empty':
          if (t >= 5) finish()
          break
      }
      setFrame((f) => f + 1)
    }, 100)
    const bc = window.setInterval(broadcast, 300)
    return () => {
      window.clearInterval(id)
      window.clearInterval(bc)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const s = g.current
  const t = elapsed()
  const total = s.questions.length || settings.count

  if (s.phase === 'loading' || s.phase === 'empty' || s.phase === 'intro') {
    return (
      <div className={styles.root}>
        <div className={styles.introBg} style={{ backgroundImage: `url(${theme.src})` }} />
        <ScaledStage>
          <div className={styles.intro}>
            <div className={styles.kicker}>Quiz Éclair • Thème</div>
            <h1 className={styles.introTitle}>
              {settings.theme === 'custom' && settings.customTheme.trim() ? settings.customTheme.trim() : theme.name}
            </h1>
            {s.phase === 'empty' ? (
              <p className={styles.introSub}>
                {settings.theme === 'custom'
                  ? 'Pack généré introuvable. Relancez depuis le salon.'
                  : 'Aucune question disponible pour ce thème. Ajoutez un pack dans public/quiz/packs/.'}
              </p>
            ) : (
              <>
                <p className={styles.introSub}>
                  {total} questions · {duration} s par question
                  {settings.theme === 'custom' && s.questions.length > 0 && s.questions.length < settings.count && ' · seules les questions vérifiées sont posées'}
                </p>
                <div className={styles.introReady}>
                  {s.phase === 'intro' ? (t < INTRO - 1 ? 'Prêts ?' : 'C’est parti !') : settings.theme === 'custom' ? 'Préparation…' : 'Chargement…'}
                </div>
              </>
            )}
          </div>
        </ScaledStage>
      </div>
    )
  }

  const ranked = rank(s.players)
  const revealing = s.phase === 'reveal'
  const between = s.phase === 'transition'
  const question = between ? null : s.questions[s.q]
  const special = s.special && s.special.index === s.q && !between ? s.special.kind : null
  const timeLeft = s.phase === 'question' ? Math.max(0, Math.ceil(duration - t)) : 0
  const progress = s.phase === 'question' ? Math.max(0, 1 - t / duration) : revealing ? 0 : 1
  const answeredCount = s.answers.size

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <ScaledStage>
        <header className={styles.qHeader}>
          <div className={styles.brand}>
            <div className={styles.themeIcon} style={{ backgroundImage: `url(${theme.src})` }} />
            <div>
              <div className={styles.kicker}>{theme.name}</div>
              <div className={styles.qNum}>
                Question {Math.min(total, (between ? s.q + 1 : s.q) + 1)} / {total}
              </div>
            </div>
            {special && (
              <span className={styles.specialChip}>
                {special === 'double' ? <Flame size={20} /> : <Swords size={20} />} {SPECIAL_INFO[special].label}
              </span>
            )}
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.qTimer} ${timeLeft > 0 && timeLeft <= 5 ? styles.qTimerHot : ''}`}>
              <Clock3 size={30} />
              <b>{String(timeLeft).padStart(2, '0')}</b>
            </div>
          </div>
        </header>

        <div className={styles.progress}>
          <i style={{ width: `${progress * 100}%`, transition: s.phase === 'question' ? 'width 0.1s linear' : 'width 0.4s' }} />
        </div>

        {between ? (
          <div className={styles.between}>
            <span>Question suivante</span>
            <b>
              {s.q + 2} <em>/ {total}</em>
            </b>
          </div>
        ) : (
          question && (
            <main className={styles.qMain}>
              <section key={s.q} className={styles.promptCard}>
                <h2 className={styles.prompt}>{question.prompt}</h2>
                <div className={styles.promptFoot}>
                  {revealing ? (
                    <span className={styles.promptOk}>
                      <Check size={26} /> {question.choices[question.correct]}
                    </span>
                  ) : (
                    <span>
                      <Zap size={22} /> {answeredCount} / {s.players.length} ont répondu
                    </span>
                  )}
                </div>
              </section>

              <section className={styles.answers}>
                {question.choices.map((c, i) => {
                  const st = ANSWER_STYLES[i]
                  const ok = revealing && i === question.correct
                  const off = revealing && i !== question.correct
                  const who = revealing ? s.players.filter((p) => s.answers.get(p.slot)?.choice === i) : []
                  return (
                    <div
                      key={i}
                      className={`${styles.answer} ${ok ? styles.answerOk : ''} ${off ? styles.answerOff : ''}`}
                      style={{ ['--fill' as string]: st.fill, ['--border' as string]: st.border, ['--solid' as string]: st.solid, ['--ink' as string]: st.ink, animationDelay: `${i * 60}ms` }}
                    >
                      <span className={styles.answerShape}>
                        <QuizShape index={i} size={30} color={st.ink} />
                      </span>
                      <span className={styles.answerText}>{c}</span>
                      {who.length > 0 && (
                        <span className={styles.answerWho}>
                          {who.map((p) => (
                            <img key={p.slot} src={avatarOf(p.avatar).src} alt="" style={{ ['--c' as string]: p.color }} />
                          ))}
                        </span>
                      )}
                      {ok && <Check className={styles.answerCheck} size={40} strokeWidth={3} />}
                    </div>
                  )
                })}
              </section>

              {special && s.phase === 'question' && t < SPECIAL_BANNER && (
                <div className={styles.specialBanner}>
                  {special === 'double' ? <Flame size={64} /> : <Swords size={64} />}
                  <b>{SPECIAL_INFO[special].label}</b>
                  <span>{SPECIAL_INFO[special].text}</span>
                </div>
              )}
            </main>
          )
        )}

        <footer className={styles.strip} style={{ ['--n' as string]: s.players.length }}>
          {ranked.map((p) => {
            const a = s.answers.get(p.slot)
            const gained = s.gained.get(p.slot) ?? 0
            let status: ReactNode = 'Réfléchit…'
            let cls = ''
            if (revealing) {
              if (gained > 0) {
                status = (
                  <>
                    +{gained}
                    {s.volWinner === p.slot && ' · Vol !'}
                  </>
                )
                cls = styles.stOk
              } else {
                status = a ? (
                  <>
                    <X size={14} /> Raté
                  </>
                ) : (
                  'Trop tard'
                )
                cls = styles.stKo
              }
            } else if (between) status = ''
            else if (a) {
              status = 'A répondu'
              cls = styles.stDone
            } else if (s.gone.has(p.slot)) status = 'Parti'
            return (
              <article key={p.slot} className={`${styles.player} ${a && !revealing ? styles.playerDone : ''}`} style={{ ['--c' as string]: p.color }}>
                <img className={styles.playerAvatar} src={avatarOf(p.avatar).src} alt="" />
                <div className={styles.playerBody}>
                  <div className={styles.playerName}>
                    {p.bot && <Bot size={16} />} {p.name}
                  </div>
                  <div className={`${styles.playerState} ${cls}`}>{status}</div>
                </div>
                <b className={styles.playerScore}>{p.score.toLocaleString('fr-FR')}</b>
              </article>
            )
          })}
        </footer>
      </ScaledStage>
    </div>
  )
}
