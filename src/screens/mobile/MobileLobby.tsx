import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, Crown, Pencil, Play, SlidersHorizontal } from 'lucide-react'
import { CarteJeu, depuis } from '../../components/CarteJeu'
import { arenaChoiceOf } from '../../game/arenaCatalog'
import { MAX_PLAYERS, type BotLevel } from '../../game/config'
import { GAMES, gameOf } from '../../game/games'
import { kemsBots } from '../../game/cartes/textes'
import { KEMS_JOUEURS } from '../../game/cartes/types'
import { relaisBots } from '../../game/relais/types'
import { send, type RoomView } from '../../net/bus'
import { Carrousel, Points } from './salon/Carrousel'
import { Feuille, type FeuilleId } from './salon/Feuille'
import { Lignes, resumeDe, type ReglageId } from './salon/Fiche'
import { BoutonRegles } from './salon/ReglesPopup'
import { Vitrine, type VitrineId } from './salon/Vitrine'
import { usePadPreload } from './usePadPreload'
import { vibrate, type PadPlayer } from './useController'
import styles from './salon/Salon.module.css'

const FEUILLES: ReglageId[] = ['bots', 'format', 'ambiance', 'longueur', 'regles', 'partie']

/**
 * Salon sur le téléphone. L'hôte choisit le jeu dans un carrousel de cartes en relief, ouvre sa fiche s'il veut régler, un réglage
 * à la fois, et lance à tout moment depuis la barre du bas. Les autres voient le jeu choisi et se disent prêts.
 */
export function MobileLobby({ view, player, onEdit }: { view: RoomView; player: PadPlayer; onEdit: () => void }) {
  const me = view.slots[player.slot]!
  const hote = me.host
  /** Jeu au milieu du carrousel : en avance sur la salle tant que le doigt bouge. */
  const [vu, setVu] = useState(() => GAMES.findIndex((g) => g.id === view.mode))
  const salle = GAMES.findIndex((g) => g.id === view.mode)
  useEffect(() => setVu(salle), [salle])
  const jeu = hote ? GAMES[vu] : gameOf(view.mode)
  const v = useMemo(() => (jeu.id === view.mode ? view : { ...view, mode: jeu.id }), [view, jeu.id])

  const [fiche, setFiche] = useState(false)
  const [reglage, setReglage] = useState<ReglageId | null>(null)
  const scene = useRef<HTMLDivElement>(null)
  const place = useRef<DOMRect | null>(null)

  const joueurs = view.slots.filter((s) => s !== null)
  const prets = joueurs.filter((s) => s.ready && s.connected).length
  const chef = joueurs.find((s) => s.host)
  const maxBots = MAX_PLAYERS - joueurs.length
  /** Relais : deux équipes complètes, les bots s'ajoutent tout seuls. */
  const relais = jeu.id === 'relais'
  /** Kem's : quatre joueurs, bots compris ; les premiers arrivés jouent. */
  const kems = jeu.id === 'cartes' && view.cartes.jeu === 'kems'
  const bots = relais ? relaisBots(Math.max(1, prets)) : kems ? kemsBots(Math.max(1, prets)) : Math.min(view.bots.count, maxBots)
  const total = kems ? Math.min(KEMS_JOUEURS, prets + bots) : prets + bots
  const libreVide = jeu.id === 'quiz' && view.quiz.theme === 'custom' && !view.quiz.customTheme.trim()
  const assez = prets >= 1 && total >= (jeu.id === 'quiz' || relais || kems ? 1 : 2)
  const peut = assez && !view.quizGenerating && !libreVide

  // Persos du jeu en cours chargés en fond (choix du perso sans modèle en blocs)
  const charge = usePadPreload(view.mode, !hote || fiche)

  const choisir = useCallback((i: number) => send({ t: 'mode', mode: GAMES[i].id }), [])
  /** Le carrousel vient de bouger : la salle doit suivre avant tout autre ordre. */
  const caler = () => {
    if (jeu.id !== view.mode) send({ t: 'mode', mode: jeu.id })
  }

  const carteAuCentre = () => scene.current?.querySelector('[data-carte]') ?? null
  const basculer = (ouvre: boolean) => {
    vibrate(12)
    place.current = carteAuCentre()?.getBoundingClientRect() ?? null
    if (ouvre) caler()
    setFiche(ouvre)
  }
  useLayoutEffect(() => {
    depuis(carteAuCentre(), place.current)
    place.current = null
  }, [fiche])

  const ouvrir = (id: ReglageId) => {
    vibrate(12)
    // L'écran de l'arène est connu de la salle : la TV montre l'arène en grand
    if (id === 'arene') send({ t: 'arena:screen', open: true })
    else setReglage(id)
  }
  const fermer = useCallback(() => {
    vibrate(10)
    setReglage(null)
  }, [])
  const setBots = (count: number, level: BotLevel) => {
    vibrate(10)
    send({ t: 'bots', count: Math.max(0, Math.min(maxBots, count)), level })
  }

  const arene = arenaChoiceOf(v)?.image
  const resume = resumeDe(v, bots)
  const note = view.quizGenerating
    ? 'Recherche et vérification…'
    : hote && jeu.id === 'quiz' && view.quizGenError
      ? view.quizGenError
      : charge !== null
        ? `Chargement des persos… ${Math.round(charge * 100)} %`
        : !hote
          ? chef
            ? `${chef.name} choisit le jeu et lance la partie`
            : 'En attente de l’hôte'
          : prets === 0
            ? 'Touchez Prêt pour pouvoir lancer'
            : !assez
              ? 'Seul ? Ajoutez un bot, ou attendez un ami'
              : libreVide
                ? 'Écrivez votre thème pour lancer'
                : ' '

  return (
    <div className={styles.root} style={{ ['--a' as string]: jeu.accent, ['--c' as string]: player.color }}>
      {/* Une teinte par jeu, en fondu : seule l'opacité bouge */}
      <div className={styles.fonds} aria-hidden>
        {GAMES.map((g) => (
          <i key={g.id} style={{ ['--a' as string]: g.accent }} data-on={g.id === jeu.id || undefined} />
        ))}
      </div>

      <div className={styles.page} data-fiche={(hote && fiche) || undefined}>
        <header className={styles.tete}>
          {hote && fiche ? (
            <button type="button" className={styles.retour} onClick={() => basculer(false)}>
              <ChevronLeft size={22} /> Jeux
            </button>
          ) : (
            <button type="button" className={styles.moi} onClick={onEdit} aria-label={`${me.name}, modifier`}>
              <i>{me.name[0]?.toUpperCase()}</i>
              {me.name}
              <Pencil size={14} />
            </button>
          )}
          <span className={styles.salle}>
            Salle <b>{view.code}</b>
          </span>
        </header>

        <div ref={scene} className={styles.scene}>
          {hote && !fiche ? (
            <Carrousel
              nom="Choix du jeu"
              items={GAMES}
              cle={(g) => g.id}
              index={salle}
              format={3 / 4}
              onVu={setVu}
              onChoix={choisir}
              onToucher={() => basculer(true)}
              rendre={(g, i) => (
                <div data-carte={i === vu || undefined}>
                  <CarteJeu game={g} actif={i === vu && !view.arenaPick} fond={i === vu ? arene : null} />
                </div>
              )}
            />
          ) : (
            <div className={styles.seule}>
              <div data-carte key={hote ? 'fiche' : jeu.id} className={hote ? undefined : styles.arrive}>
                <CarteJeu game={jeu} actif={!reglage && !view.arenaPick} fond={arene} nu={hote} />
              </div>
            </div>
          )}
        </div>

        <section className={styles.infos}>
          {hote && fiche ? (
            <>
              <div className={styles.titre}>
                <h1>{jeu.name}</h1>
                <p>
                  {jeu.players.replace(' J', ' joueurs')} · {jeu.tagline}
                </p>
                <BoutonRegles view={v} />
              </div>
              <Lignes
                view={v}
                bots={bots}
                onOuvre={ouvrir}
                onEntrainement={() => {
                  vibrate([20, 30, 40])
                  send({ t: 'host', cmd: 'entrainement' })
                }}
                note={relais ? `${total >= 6 ? '3 contre 3' : '2 contre 2'}${bots > 0 ? ` · ${bots} bot${bots > 1 ? 's' : ''} pour compléter` : ''}` : kems ? (prets > KEMS_JOUEURS ? 'Les quatre premiers arrivés jouent, les autres regardent' : bots > 0 ? `${bots} bot${bots > 1 ? 's' : ''} pour compléter les équipes` : 'Deux contre deux') : undefined}
              />
            </>
          ) : (
            <>
              <div className={`${styles.titre} ${styles.large}`} aria-live="polite">
                <h1>{jeu.name}</h1>
                <p>
                  {jeu.players.replace(' J', ' joueurs')} · {jeu.tagline}
                </p>
              </div>
              {hote && <Points n={GAMES.length} i={vu} />}
              <p className={styles.resume}>
                {resume.map((r) => (
                  <span key={r}>{r}</span>
                ))}
              </p>
              <div className={styles.boutons}>
                <BoutonRegles view={v} />
                {hote && (
                  <button type="button" className={styles.regler} onClick={() => basculer(true)}>
                    <SlidersHorizontal size={18} /> Régler
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <footer className={styles.barre}>
          <div className={styles.presents}>
            {joueurs.map((s) => (
              <span key={s.slot} data-pret={(s.ready && s.connected) || undefined} style={{ ['--c' as string]: s.color }} title={s.name} aria-label={`${s.name}${s.ready ? ', prêt' : ''}`}>
                {s.name[0]?.toUpperCase()}
                {s.host && <Crown size={13} fill="currentColor" />}
                {s.ready && s.connected && (
                  <i>
                    <Check size={10} strokeWidth={4} />
                  </i>
                )}
              </span>
            ))}
            <p role="status">{note}</p>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.pret}
              aria-pressed={me.ready}
              onClick={() => {
                vibrate(me.ready ? 10 : [20, 30, 40])
                send({ t: 'ready', ready: !me.ready })
              }}
            >
              {me.ready && <Check size={24} strokeWidth={3} />}
              {me.ready ? 'Prêt !' : hote ? 'Prêt ?' : 'Je suis prêt'}
            </button>
            {hote && (
              <button
                type="button"
                className={styles.lancer}
                disabled={!peut}
                onClick={() => {
                  vibrate([30, 40, 80])
                  caler()
                  send({ t: 'host', cmd: 'lancer' })
                }}
              >
                <Play size={22} fill="currentColor" /> {view.quizGenerating ? 'Création…' : 'Lancer'}
                {!view.quizGenerating && total > 0 && <small>{total}</small>}
              </button>
            )}
          </div>
          {charge !== null && <i className={styles.charge} style={{ transform: `scaleX(${charge})` }} />}
        </footer>
      </div>

      {hote && view.arenaPick && <Vitrine key="arene" id="arene" view={view} onFerme={() => send({ t: 'arena:screen', open: false })} />}
      {hote && reglage && !FEUILLES.includes(reglage) && <Vitrine key={reglage} id={reglage as VitrineId} view={view} onFerme={fermer} />}
      {hote && reglage && FEUILLES.includes(reglage) && <Feuille id={reglage as FeuilleId} view={view} bots={bots} maxBots={maxBots} onBots={setBots} onFerme={fermer} />}
    </div>
  )
}
