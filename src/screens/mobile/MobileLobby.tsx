import { Bot, Check, Crown, Dumbbell, Minus, Pencil, Play, Plus, Shuffle } from 'lucide-react'
import { GameIcon } from '../../components/GameIcon'
import { BOT_LEVELS, MAX_PLAYERS, type BotLevel } from '../../game/config'
import { BOXE_ARENAS, BOXE_ARENA_PICKS, type BoxeSettings } from '../../game/arenas'
import { GAMES, gameOf } from '../../game/games'
import { BALLS } from '../../game/dodge/balls'
import { DODGE_ARENAS } from '../../game/dodge/arenas'
import { BALL_IDS, DODGE_ARENA_PICKS, type DodgeSettings } from '../../game/dodge/types'
import { BallSwatch } from '../../components/BallSwatch'
import { CHASE_ARENAS } from '../../game/chase/arenas'
import { CHASE_ARENA_PICKS, type ChaseSettings } from '../../game/chase/types'
import { THEMES } from '../../game/quiz/catalog'
import { CUSTOM_THEME_MAX, QUIZ_BED_INFO, QUIZ_COUNTS, QUIZ_DURATIONS, type QuizSettings } from '../../game/quiz/types'
import { send, type RoomView } from '../../net/bus'
import { vibrate, type PadPlayer } from './useController'
import styles from './Pad.module.css'

const LEVELS = Object.keys(BOT_LEVELS) as BotLevel[]

/** Choix de l'arène (boxe, dodgeball, Chat & Souris) : vignettes, et « Aléatoire ». */
function ArenaPicks<T extends string>({ picks, arenas, value, random, onPick }: { picks: (T | 'random')[]; arenas: Record<T, { name: string; tagline: string; image: string; accent: string }>; value: T | 'random'; random: string; onPick: (id: T | 'random') => void }) {
  return (
    <div>
      <div className={styles.optLabel}>Arène</div>
      <div className={styles.balls}>
        {picks.map((id) => {
          const a = id === 'random' ? null : arenas[id as T]
          return (
            <button key={id} type="button" className={value === id ? styles.ballOn : undefined} style={{ ['--a' as string]: a?.accent ?? '#c9a7ff' }} onClick={() => onPick(id)}>
              {a ? <img className={styles.arenaThumb} src={a.image} alt="" /> : <Shuffle className={styles.arenaThumb} size={26} />}
              <span>
                <b>{a?.name ?? 'Aléatoire'}</b>
                <em>{a ? a.tagline : random}</em>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Hôte : choix du jeu, puis réglages de la boxe (arène), du quiz (thème, questions, durée, ambiance), du dodgeball (balle, arène) ou de Chat & Souris (arène). */
function GamePicker({ view }: { view: RoomView }) {
  const quiz = view.quiz
  const set = (s: Partial<QuizSettings>) => {
    vibrate(10)
    send({ t: 'quiz:settings', s })
  }
  const setBoxe = (s: Partial<BoxeSettings>) => {
    vibrate(10)
    send({ t: 'boxe:settings', s })
  }
  const setDodge = (s: Partial<DodgeSettings>) => {
    vibrate(10)
    send({ t: 'dodge:settings', s })
  }
  const setChase = (s: Partial<ChaseSettings>) => {
    vibrate(10)
    send({ t: 'chase:settings', s })
  }
  return (
    <>
      <div className={styles.gamePick}>
        {GAMES.map((g) => {
          return (
            <button
              key={g.id}
              type="button"
              className={view.mode === g.id ? styles.gameOn : undefined}
              style={{ ['--a' as string]: g.accent }}
              onClick={() => {
                vibrate(12)
                send({ t: 'mode', mode: g.id })
              }}
            >
              <GameIcon id={g.id} size={18} /> {g.short ?? g.name.split(' ')[0]}
            </button>
          )
        })}
      </div>
      {view.mode === 'quiz' && (
        <div className={styles.quizPanel}>
          <div>
            <div className={styles.optLabel}>Thème</div>
            <div className={styles.themes}>
              {THEMES.map((t) => (
                <button key={t.id} type="button" className={quiz.theme === t.id ? styles.themeOn : undefined} style={{ backgroundImage: `url(${t.src})` }} onClick={() => set({ theme: t.id })}>
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
            {quiz.theme === 'custom' && (
              <input
                className={styles.customTheme}
                type="text"
                maxLength={CUSTOM_THEME_MAX}
                placeholder="Ex. années 90, Marvel, cuisine…"
                value={quiz.customTheme}
                onChange={(e) => set({ customTheme: e.target.value.slice(0, CUSTOM_THEME_MAX) })}
              />
            )}
            {view.quizGenError && <p className={styles.genError}>{view.quizGenError}</p>}
            {view.quizGenerating && <p className={styles.genWait}>Génération des questions…</p>}
          </div>
          <div className={styles.optPair}>
            <div>
              <div className={styles.optLabel}>Questions</div>
              <div className={styles.levels}>
                {QUIZ_COUNTS.map((n) => (
                  <button key={n} type="button" className={quiz.count === n ? styles.levelOn : undefined} onClick={() => set({ count: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className={styles.optLabel}>Temps</div>
              <div className={styles.levels}>
                {QUIZ_DURATIONS.map((n) => (
                  <button key={n} type="button" className={quiz.duration === n ? styles.levelOn : undefined} onClick={() => set({ duration: n })}>
                    {n}s
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <div className={styles.optLabel}>Ambiance</div>
            <div className={styles.levels}>
              {QUIZ_BED_INFO.map((b) => (
                <button key={b.id} type="button" className={quiz.bed === b.id ? styles.levelOn : undefined} onClick={() => set({ bed: b.id })}>
                  {b.name}
                </button>
              ))}
            </div>
          </div>
          <label className={styles.toggle}>
            <input type="checkbox" checked={quiz.specials} onChange={(e) => set({ specials: e.target.checked })} />
            <span>Question spéciale</span>
          </label>
        </div>
      )}
      {view.mode === 'boxe' && (
        <div className={styles.quizPanel}>
          <ArenaPicks picks={BOXE_ARENA_PICKS} arenas={BOXE_ARENAS} value={view.boxe?.arena ?? 'random'} random="Une arène différente à chaque partie" onPick={(arena) => setBoxe({ arena })} />
        </div>
      )}
      {view.mode === 'dodge' && (
        <div className={styles.quizPanel}>
          <div>
            <div className={styles.optLabel}>Balle de la partie</div>
            <div className={styles.balls}>
              {BALL_IDS.map((id) => {
                const b = BALLS[id]
                return (
                  <button
                    key={id}
                    type="button"
                    className={view.dodge.ball === id ? styles.ballOn : undefined}
                    style={{ ['--a' as string]: b.accent }}
                    onClick={() => setDodge({ ball: id })}
                  >
                    <BallSwatch id={id} size={34} />
                    <span>
                      <b>{b.name}</b>
                      <em>{b.effect}</em>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <ArenaPicks picks={DODGE_ARENA_PICKS} arenas={DODGE_ARENAS} value={view.dodge.arena ?? 'random'} random="Une arène tirée au sort à chaque partie" onPick={(arena) => setDodge({ arena })} />
        </div>
      )}
      {view.mode === 'chase' && (
        <div className={styles.quizPanel}>
          <ArenaPicks picks={CHASE_ARENA_PICKS} arenas={CHASE_ARENAS} value={view.chase?.arena ?? 'random'} random="Une arène différente à chaque duel" onPick={(arena) => setChase({ arena })} />
        </div>
      )}
    </>
  )
}

/** Salon sur le téléphone : Prêt ; pour l'hôte, les bots et le bouton Lancer. */
export function MobileLobby({ view, player, onEdit }: { view: RoomView; player: PadPlayer; onEdit: () => void }) {
  const me = view.slots[player.slot]!
  const players = view.slots.filter((s) => s !== null)
  const ready = players.filter((s) => s.ready && s.connected).length
  const maxBots = MAX_PLAYERS - players.length
  const bots = Math.min(view.bots.count, maxBots)
  const canLaunch = ready >= 1 && ready + bots >= (view.mode === 'quiz' ? 1 : 2)
  const host = players.find((s) => s.host)

  const setBots = (count: number, level = view.bots.level) => {
    vibrate(10)
    send({ t: 'bots', count: Math.max(0, Math.min(maxBots, count)), level })
  }

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.lobby}>
        <header className={styles.lobbyHead}>
          <span className={styles.meChip}>
            <i />
            {me.name}
            {me.host && <Crown size={16} />}
          </span>
          <button type="button" className={styles.ghost} onClick={onEdit}>
            <Pencil size={16} /> Modifier
          </button>
          <span className={styles.roomChip}>Salle {view.code}</span>
        </header>

        <section className={styles.lobbyMain}>
          <button
            type="button"
            className={`${styles.readyBtn} ${me.ready ? styles.readyOn : ''}`}
            onClick={() => {
              vibrate(me.ready ? 10 : [20, 30, 40])
              send({ t: 'ready', ready: !me.ready })
            }}
          >
            {me.ready ? (
              <>
                <Check size={44} />
                PRÊT !<small>Touchez pour annuler</small>
              </>
            ) : (
              <>
                PRÊT ?<small>Touchez quand vous êtes prêt</small>
              </>
            )}
          </button>

          <div className={styles.lobbySide}>
            <div className={styles.roster}>
              {players.map((s) => (
                <span key={s.slot} className={`${styles.mini} ${s.ready ? styles.miniOn : ''}`} style={{ ['--c' as string]: s.color }}>
                  <i />
                  {s.name}
                  {s.host && <Crown size={12} />}
                </span>
              ))}
            </div>

            {me.host ? (
              <div className={styles.hostBox}>
                <GamePicker view={view} />
                <div className={styles.botRow}>
                  <Bot size={20} />
                  <span>Bots</span>
                  <button type="button" className={styles.step} onClick={() => setBots(bots - 1)} disabled={bots <= 0} aria-label="Retirer un bot">
                    <Minus size={18} />
                  </button>
                  <b>{bots}</b>
                  <button type="button" className={styles.step} onClick={() => setBots(bots + 1)} disabled={bots >= maxBots} aria-label="Ajouter un bot">
                    <Plus size={18} />
                  </button>
                </div>
                {bots > 0 && (
                  <div className={styles.levels}>
                    {LEVELS.map((l) => (
                      <button key={l} type="button" className={view.bots.level === l ? styles.levelOn : undefined} onClick={() => setBots(bots, l)}>
                        {BOT_LEVELS[l].label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className={styles.cta}
                  disabled={!canLaunch || view.quizGenerating || (view.mode === 'quiz' && view.quiz.theme === 'custom' && !view.quiz.customTheme.trim())}
                  onClick={() => {
                    vibrate([30, 40, 80])
                    send({ t: 'host', cmd: 'lancer' })
                  }}
                >
                  <Play size={22} fill="currentColor" /> {view.quizGenerating ? 'Génération…' : `Lancer (${ready + bots})`}
                </button>
                {view.mode === 'boxe' && (
                  // Entraînement : l'hôte (et un joueur prêt) contre le patin, sans manches
                  <button
                    type="button"
                    className={styles.trainCta}
                    onClick={() => {
                      vibrate([20, 30, 40])
                      send({ t: 'host', cmd: 'entrainement' })
                    }}
                  >
                    <Dumbbell size={20} /> Entraînement
                  </button>
                )}
                {!canLaunch && !view.quizGenerating && (
                  <p className={styles.note}>{ready === 0 ? 'Appuyez sur Prêt pour pouvoir lancer.' : 'Seul ? Ajoutez un bot, ou attendez un ami.'}</p>
                )}
              </div>
            ) : (
              <p className={styles.note}>
                <Crown size={14} /> {gameOf(view.mode).name} · {host ? `${host.name} lance la partie.` : 'En attente de l’hôte.'} Regardez la TV !
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
