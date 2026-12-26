import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Bot, Check, Crown, Heart, MapPin, Smartphone, Sparkles, Timer, Users, WifiOff } from 'lucide-react'
import { CarteJeu, depuis } from '../../components/CarteJeu'
import { BallSwatch } from '../../components/BallSwatch'
import { ballOf } from '../../game/dodge/balls'
import { arenaChoiceOf } from '../../game/arenaCatalog'
import { TvArenaPick } from './TvArenaPick'
import { BOT_LEVELS, MAX_PLAYERS, PLAYER_PRESETS } from '../../game/config'
import type { NetStatus, RoomView } from '../../net/bus'
import { GAMES, gameOf, hasArenas } from '../../game/games'
import { MAP_INFO } from '../../game/relais/textes'
import { finDe, JEU_INFO, kemsBots, PAQUET_INFO } from '../../game/cartes/textes'
import { KEMS_JOUEURS } from '../../game/cartes/types'
import { relaisBots } from '../../game/relais/types'
import { themeOf } from '../../game/quiz/catalog'
import { ScaledStage } from '../../components/ScaledStage'
import { TvHeader } from './commun/TvHeader'
import { music } from '../../audio/music'
import { sfx } from '../../audio/sfx'
import styles from './TvLobby.module.css'

/** Arène en cours, pour la carte du jeu. */
const arenaLabel = (view: RoomView) => {
  const c = arenaChoiceOf(view)
  return !c || c.pick === 'random' ? 'Arène aléatoire' : c.name
}

/** Kem's : quatre joueurs, les bots complètent. */
const estKems = (view: RoomView) => view.mode === 'cartes' && view.cartes.jeu === 'kems'

/** Places occupées par les bots dans le salon : les premières couleurs libres. */
function lobbyBotSlots(view: RoomView) {
  const ready = Math.max(1, view.slots.filter((s) => s?.ready && s.connected).length)
  const voulu = view.mode === 'relais' ? relaisBots(ready) : estKems(view) ? kemsBots(ready) : view.bots.count
  return view.slots.flatMap((s, i) => (s ? [] : [i])).slice(0, voulu)
}

function useQr(url: string) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: 420, errorCorrectionLevel: 'M', color: { dark: '#170b28', light: '#ffffff' } })
      .then((d) => alive && setSrc(d))
      .catch(() => alive && setSrc(null))
    return () => {
      alive = false
    }
  }, [url])
  return src
}

/** Salon de la console : code et QR code pour rejoindre, places des joueurs, état de l'hôte. */
export function TvLobby({ view, status }: { view: RoomView; status: NetStatus }) {
  const qr = useQr(view.joinUrl)
  const bots = lobbyBotSlots(view)
  const players = view.slots.filter((s) => s !== null)
  const ready = players.filter((s) => s.ready && s.connected)
  const host = players.find((s) => s.host)
  const quiz = view.mode === 'quiz'
  const relais = view.mode === 'relais'
  const cartes = view.mode === 'cartes'
  const kems = estKems(view)
  /** Les bots s'ajoutent tout seuls. */
  const complete = relais || kems
  const botCount = complete && ready.length ? (relais ? relaisBots(ready.length) : kemsBots(ready.length)) : bots.length
  const fighters = kems ? Math.min(KEMS_JOUEURS, ready.length + botCount) : ready.length + botCount
  const canLaunch = ready.length >= 1 && fighters >= (quiz || complete ? 1 : 2)
  const game = gameOf(view.mode)
  const theme = themeOf(view.quiz.theme)
  /** Image du réglage principal, quand elle n'est pas déjà le décor de la carte. */
  const apercu = quiz ? theme.src : relais && view.relais.map !== 'surprise' ? MAP_INFO[view.relais.map].image : cartes ? JEU_INFO[view.cartes.jeu].image : null

  // L'hôte change de jeu : chaque carte glisse de son ancienne place à la nouvelle
  const jeux = useRef<HTMLElement>(null)
  const places = useRef<DOMRect[]>([])
  useLayoutEffect(() => {
    const cartes = [...(jeux.current?.children ?? [])].map((a) => a.children[0])
    const avant = places.current
    places.current = cartes.map((c) => c.getBoundingClientRect())
    // La scène de la TV est mise à l'échelle : les écarts mesurés à l'écran se ramènent à ses unités
    cartes.forEach((c, i) => depuis(c, avant[i] ?? null, places.current[i].width / (c as HTMLElement).offsetWidth))
  }, [view.mode])

  useEffect(() => {
    if (quiz) music.quiz(view.quiz.bed, 'salon')
    else music.play('select')
  }, [quiz, view.quiz.bed])

  // Petit son quand un joueur arrive ou se dit prêt
  const [counts, setCounts] = useState({ p: players.length, r: ready.length })
  useEffect(() => {
    if (players.length > counts.p) sfx.lock()
    else if (ready.length > counts.r) sfx.hover()
    if (players.length !== counts.p || ready.length !== counts.r) setCounts({ p: players.length, r: ready.length })
  }, [players.length, ready.length, counts])

  let hint: string
  if (!host) hint = 'Scannez le QR code avec votre téléphone pour rejoindre la partie.'
  else if (canLaunch) hint = `${host.name} peut lancer la partie depuis son téléphone !`
  else if (ready.length === 0) hint = 'Choisissez un pseudo et une couleur, puis appuyez sur Prêt.'
  else hint = 'Un joueur seul ? L’hôte ajoute un bot depuis son téléphone, ou un ami rejoint la partie.'

  return (
    <div className={styles.root}>
      <div className={styles.bgGrid} />
      <ScaledStage>
        <TvHeader
          icon={<img src="/logo.jpg" alt="" width={38} height={38} />}
          kicker="Arcade Party • Salon"
          title={game.name}
          before={
            status !== 'online' && (
              <span className={styles.net}>
                <WifiOff size={20} /> Reconnexion au serveur…
              </span>
            )
          }
        />

        <main className={styles.main} style={view.arenaPick ? { visibility: 'hidden' } : undefined}>
          <section className={styles.join}>
            <div className={styles.qrWrap}>{qr ? <img src={qr} alt="QR code pour rejoindre" className={styles.qr} /> : <div className={styles.qr} />}</div>
            <div className={styles.codeLabel}>Code de la salle</div>
            <div className={styles.code}>
              {view.code.split('').map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className={styles.url}>{view.joinUrl.replace(/^https?:\/\//, '')}</div>
            <ol className={styles.steps}>
              <li>
                <Smartphone size={22} /> Même Wi-Fi que ce PC, puis scannez le QR code
              </li>
              <li>
                <Users size={22} /> Pseudo, couleur, puis <b>Prêt</b>
              </li>
              <li>
                <Crown size={22} /> Le premier arrivé est l’hôte : il lance la partie
              </li>
            </ol>
          </section>

          <div className={styles.side}>
          <section ref={jeux} className={styles.games}>
            {GAMES.map((g) => {
              const on = g.id === view.mode
              return (
                <article key={g.id} className={`${styles.game} ${on ? styles.gameOn : ''}`} style={{ ['--a' as string]: g.accent }}>
                  <div className={styles.gameCard}>
                    <CarteJeu game={g} actif={on && !view.arenaPick} fond={on ? arenaChoiceOf(view)?.image : null} />
                  </div>
                  {on && (
                    <div className={styles.gameInfo}>
                      {apercu ? <img key={apercu} src={apercu} alt="" /> : <p>{g.tagline}</p>}
                      <div className={styles.gameSettings}>
                        {quiz && (
                          <>
                            <span>
                              <Sparkles size={18} />
                              {view.quiz.theme === 'custom' && view.quiz.customTheme.trim() ? view.quiz.customTheme.trim() : theme.name}
                            </span>
                            <span>{view.quiz.count} questions</span>
                            <span>
                              <Timer size={18} /> {view.quiz.duration} s
                            </span>
                          </>
                        )}
                        {hasArenas(g.id) && (
                          <span>
                            <MapPin size={18} /> {arenaLabel(view)}
                          </span>
                        )}
                        {g.id === 'dodge' && (
                          <>
                            <span>
                              <BallSwatch id={view.dodge.ball} size={20} /> {ballOf(view.dodge.ball).name}
                            </span>
                            <span>
                              <Heart size={18} /> 2 vies
                            </span>
                          </>
                        )}
                        {relais && (
                          <>
                            <span>
                              <MapPin size={18} /> {view.relais.map === 'surprise' ? 'Map surprise' : MAP_INFO[view.relais.map].name}
                            </span>
                            <span>{view.relais.niveau} sections</span>
                            <span>
                              <Users size={18} /> {fighters === 6 ? '3 contre 3' : '2 contre 2'}
                            </span>
                          </>
                        )}
                        {cartes && (
                          <>
                            <span>{JEU_INFO[view.cartes.jeu].nom}</span>
                            <span>
                              <Timer size={18} /> {finDe(view.cartes)}
                            </span>
                            {view.cartes.jeu !== 'rush' && <span>Paquet {PAQUET_INFO[view.cartes.paquet].nom.toLowerCase()}</span>}
                          </>
                        )}
                      </div>
                      <p>{g.controls}</p>
                    </div>
                  )}
                </article>
              )
            })}
          </section>
          <section className={styles.slots}>
            {Array.from({ length: MAX_PLAYERS }, (_, i) => {
              const s = view.slots[i]
              const color = PLAYER_PRESETS[i].color
              const isBot = !s && bots.includes(i)
              const state = s ? (!s.connected ? 'lost' : s.ready ? 'ready' : 'wait') : isBot ? 'bot' : 'free'
              return (
                <article key={i} className={`${styles.slot} ${styles[`slot_${state}`]}`} style={{ ['--c' as string]: color }}>
                  <div className={styles.slotRing}>{s ? s.name[0]?.toUpperCase() : isBot ? <Bot size={40} /> : i + 1}</div>
                  <div className={styles.slotBody}>
                    <div className={styles.slotName}>
                      {s ? s.name : isBot ? (complete ? 'Bot' : `Bot · ${BOT_LEVELS[view.bots.level].label}`) : 'Place libre'}
                      {s?.host && (
                        <span className={styles.hostChip}>
                          <Crown size={16} /> Hôte
                        </span>
                      )}
                    </div>
                    <div className={styles.slotState}>
                      {state === 'ready' && (
                        <>
                          <Check size={20} /> Prêt
                        </>
                      )}
                      {state === 'wait' && 'Se prépare…'}
                      {state === 'lost' && (
                        <>
                          <WifiOff size={18} /> Déconnecté · place gardée {s?.graceLeft ?? 0} s
                        </>
                      )}
                      {state === 'bot' && (complete ? 'Complète les équipes' : 'Ajouté par l’hôte')}
                      {state === 'free' && 'En attente d’un téléphone'}
                    </div>
                  </div>
                </article>
              )
            })}
          </section>
          </div>
        </main>

        <footer className={`${styles.footer} ${canLaunch ? styles.footerGo : ''}`} style={view.arenaPick ? { visibility: 'hidden' } : undefined}>
          <span className={styles.count}>
            <b>{fighters}</b> {quiz || relais || cartes ? 'joueur' : 'combattant'}{fighters > 1 ? 's' : ''} prêt{fighters > 1 ? 's' : ''}
            {botCount > 0 && (
              <em>
                {' '}
                (dont {botCount} bot{botCount > 1 ? 's' : ''})
              </em>
            )}
          </span>
          <span className={styles.hint}>{hint}</span>
        </footer>
        {view.arenaPick && <TvArenaPick view={view} hostName={host?.name} />}
      </ScaledStage>
    </div>
  )
}
