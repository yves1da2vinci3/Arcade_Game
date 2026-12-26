import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { defaultCharacters, type CharacterId } from '../../game/boxe/characters'
import { connectConsole, send, useRoom } from '../../net/bus'
import type { AvatarId } from '../../game/quiz/types'
import { LAUNCHER_IDS, type LauncherId } from '../../game/dodge/types'
import { CHASE_CHAR_IDS, type ChaseCharId } from '../../game/chase/types'
import { repartir } from '../../game/relais/choix'
import type { RelaisPick } from '../../game/relais/types'
import { depart } from '../../game/cartes/equipes'
import type { CartesPick } from '../../game/cartes/types'
import { TvLobby } from './TvLobby'
import { TvBoot } from './TvBoot'
import styles from './TvLobby.module.css'

// Les écrans 3D embarquent Three.js : chargés à la demande
const TvSelect = lazy(() => import('./boxe/TvSelect').then((m) => ({ default: m.TvSelect })))
const TvFight = lazy(() => import('./boxe/TvFight').then((m) => ({ default: m.TvFight })))
const TvTutorial = lazy(() => import('./boxe/TvTutorial').then((m) => ({ default: m.TvTutorial })))
const TvPodium = lazy(() => import('./boxe/TvPodium').then((m) => ({ default: m.TvPodium })))
// Quiz Éclair : écrans 2D, sans Three.js
const TvQuizAvatars = lazy(() => import('./quiz/TvQuizAvatars').then((m) => ({ default: m.TvQuizAvatars })))
const TvQuiz = lazy(() => import('./quiz/TvQuiz').then((m) => ({ default: m.TvQuiz })))
const TvQuizPodium = lazy(() => import('./quiz/TvQuizPodium').then((m) => ({ default: m.TvQuizPodium })))
// Dodgeball Royale
const TvDodgeSelect = lazy(() => import('./dodge/TvDodgeSelect').then((m) => ({ default: m.TvDodgeSelect })))
const TvDodgeTutorial = lazy(() => import('./dodge/TvDodgeTutorial').then((m) => ({ default: m.TvDodgeTutorial })))
const TvDodge = lazy(() => import('./dodge/TvDodge').then((m) => ({ default: m.TvDodge })))
const TvDodgePodium = lazy(() => import('./dodge/TvDodgePodium').then((m) => ({ default: m.TvDodgePodium })))
// Chat & Souris
const TvChaseSelect = lazy(() => import('./chase/TvChaseSelect').then((m) => ({ default: m.TvChaseSelect })))
const TvChaseTutorial = lazy(() => import('./chase/TvChaseTutorial').then((m) => ({ default: m.TvChaseTutorial })))
const TvChase = lazy(() => import('./chase/TvChase').then((m) => ({ default: m.TvChase })))
const TvChasePodium = lazy(() => import('./chase/TvChasePodium').then((m) => ({ default: m.TvChasePodium })))
// Le Relais des Lanternes
const TvRelaisSelect = lazy(() => import('./relais/TvRelaisSelect').then((m) => ({ default: m.TvRelaisSelect })))
const TvRelais = lazy(() => import('./relais/TvRelais').then((m) => ({ default: m.TvRelais })))
const TvRelaisPodium = lazy(() => import('./relais/TvRelaisPodium').then((m) => ({ default: m.TvRelaisPodium })))
// Jeux de cartes : écrans 2D, sans Three.js
const TvCartesChoix = lazy(() => import('./cartes/TvCartesChoix').then((m) => ({ default: m.TvCartesChoix })))
const TvCartes = lazy(() => import('./cartes/TvCartes').then((m) => ({ default: m.TvCartes })))
const TvCartesPodium = lazy(() => import('./cartes/TvCartesPodium').then((m) => ({ default: m.TvCartesPodium })))

function Waiting({ text }: { text: string }) {
  return (
    <div className={styles.root} style={{ display: 'grid', placeItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 32, color: 'var(--text-dim)' }}>
        <Loader2 size={36} className="spin" /> {text}
      </div>
    </div>
  )
}

/**
 * La console (PC branché à la TV) : une seule page, qui affiche l'écran de l'étape donnée par le serveur de salle.
 * La simulation du combat tourne ici ; le serveur ne fait que relayer.
 */
export function TvConsole() {
  const { view, status } = useRoom()
  /** Écran de chargement terminé (TvBoot) : une fois par ouverture de la page. */
  const [booted, setBooted] = useState(false)
  /** Boxeurs choisis, par partie (dans l'ordre du roster). */
  const [chars, setChars] = useState<{ game: number; chars: CharacterId[] } | null>(null)
  /** Dernier boxeur de chaque place, proposé par défaut après « Rejouer ». */
  const lastBySlot = useRef(new Map<number, CharacterId>())
  /** Mascottes du quiz, par partie, et dernière mascotte de chaque place (pour « Rejouer »). */
  const [avatars, setAvatars] = useState<{ game: number; avatars: AvatarId[] } | null>(null)
  const lastAvatar = useRef(new Map<number, AvatarId>())
  /** Lanceurs du dodgeball, par partie, et dernier lanceur de chaque place. */
  const [launchers, setLaunchers] = useState<{ game: number; launchers: LauncherId[] } | null>(null)
  const lastLauncher = useRef(new Map<number, LauncherId>())
  /** Coureurs de Chat & Souris, par partie, et dernier coureur de chaque place. */
  const [runners, setRunners] = useState<{ game: number; chars: ChaseCharId[] } | null>(null)
  const lastRunner = useRef(new Map<number, ChaseCharId>())
  /** Persos et équipes du Relais, par partie, et dernier choix de chaque place. */
  const [duos, setDuos] = useState<{ game: number; picks: RelaisPick[] } | null>(null)
  const lastDuo = useRef(new Map<number, RelaisPick>())
  /** Mascottes et équipes des jeux de cartes, par partie, et dernier choix de chaque place. */
  const [mains, setMains] = useState<{ game: number; picks: CartesPick[] } | null>(null)
  const lastMain = useRef(new Map<number, CartesPick>())

  useEffect(() => connectConsole(), [])

  // Chargement de la soirée (modèles, images, voix), pendant que la salle s'ouvre
  if (!booted) return <TvBoot onDone={() => setBooted(true)} />
  if (!view) return <Waiting text={status === 'offline' ? 'Serveur de salle injoignable… nouvelle tentative' : 'Ouverture de la salle…'} />

  const roster = view.roster
  const game = view.game

  let screen
  if (view.mode === 'quiz' && view.stage !== 'salon') {
    if (view.stage === 'choix')
      screen = (
        <TvQuizAvatars
          key={game}
          roster={roster}
          bed={view.quiz.bed}
          initial={view.quick ? roster.map((r) => lastAvatar.current.get(r.slot)) : undefined}
          onDone={(a) => {
            roster.forEach((r, i) => lastAvatar.current.set(r.slot, a[i]))
            setAvatars({ game, avatars: a })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
    else if (view.stage === 'podium') screen = <TvQuizPodium view={view} bed={view.quiz.bed} />
    else {
      // Console rechargée en plein choix : mascottes par défaut
      const picked = avatars?.game === game ? avatars.avatars : roster.map((r) => lastAvatar.current.get(r.slot) ?? 'fox')
      screen = (
        <TvQuiz
          key={game}
          roster={roster.map((r, i) => ({ ...r, avatar: picked[i] }))}
          settings={view.quiz}
          quick={view.quick}
          onOver={(r) => {
            send({ t: 'quiz:result', r })
            send({ t: 'advance', from: 'quiz' })
          }}
        />
      )
    }
    return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
  }

  if (view.mode === 'dodge' && view.stage !== 'salon') {
    if (view.stage === 'choix')
      screen = (
        <TvDodgeSelect
          key={game}
          roster={roster}
          ball={view.dodge.ball}
          initial={view.quick ? roster.map((r) => lastLauncher.current.get(r.slot)) : undefined}
          onDone={(l) => {
            roster.forEach((r, i) => lastLauncher.current.set(r.slot, l[i]))
            setLaunchers({ game, launchers: l })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
    else if (view.stage === 'tutoriel') screen = <TvDodgeTutorial key={game} roster={roster} onDone={() => send({ t: 'advance', from: 'tutoriel' })} />
    else if (view.stage === 'podium') screen = <TvDodgePodium view={view} />
    else {
      // Console rechargée en plein choix : lanceurs par défaut
      const picked = launchers?.game === game ? launchers.launchers : roster.map((r, i) => lastLauncher.current.get(r.slot) ?? LAUNCHER_IDS[i % LAUNCHER_IDS.length])
      screen = (
        <TvDodge
          key={game}
          room={view}
          roster={roster.map((r, i) => ({ ...r, launcher: picked[i] }))}
          onOver={(r) => {
            send({ t: 'dodge:result', r })
            send({ t: 'advance', from: 'combat' })
          }}
        />
      )
    }
    return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
  }

  if (view.mode === 'chase' && view.stage !== 'salon') {
    if (view.stage === 'choix')
      screen = (
        <TvChaseSelect
          key={game}
          roster={roster}
          initial={view.quick ? roster.map((r) => lastRunner.current.get(r.slot)) : undefined}
          onDone={(c) => {
            roster.forEach((r, i) => lastRunner.current.set(r.slot, c[i]))
            setRunners({ game, chars: c })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
    else if (view.stage === 'tutoriel') screen = <TvChaseTutorial key={game} roster={roster} onDone={() => send({ t: 'advance', from: 'tutoriel' })} />
    else if (view.stage === 'podium') screen = <TvChasePodium view={view} />
    else {
      // Console rechargée en plein choix : coureurs par défaut
      const picked = runners?.game === game ? runners.chars : roster.map((r, i) => lastRunner.current.get(r.slot) ?? CHASE_CHAR_IDS[i % CHASE_CHAR_IDS.length])
      screen = (
        <TvChase
          key={game}
          room={view}
          roster={roster.map((r, i) => ({ ...r, char: picked[i] }))}
          onOver={(r) => {
            send({ t: 'chase:result', r })
            send({ t: 'advance', from: 'combat' })
          }}
        />
      )
    }
    return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
  }

  if (view.mode === 'relais' && view.stage !== 'salon') {
    const last = roster.map((r) => lastDuo.current.get(r.slot))
    if (view.stage === 'choix')
      screen = (
        <TvRelaisSelect
          key={game}
          roster={roster}
          initial={view.quick ? last : undefined}
          onDone={(picks) => {
            picks.forEach((p) => lastDuo.current.set(p.slot, p))
            setDuos({ game, picks })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
    else if (view.stage === 'podium') screen = <TvRelaisPodium view={view} />
    else
      screen = (
        <TvRelais
          key={game}
          room={view}
          roster={roster}
          // Console rechargée en plein choix : équipes par défaut
          picks={duos?.game === game ? duos.picks : repartir(roster, last)}
          onOver={(r) => {
            send({ t: 'relais:result', r })
            send({ t: 'advance', from: 'combat' })
          }}
        />
      )
    return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
  }

  if (view.mode === 'cartes' && view.stage !== 'salon') {
    const last = roster.map((r) => lastMain.current.get(r.slot))
    if (view.stage === 'choix')
      screen = (
        <TvCartesChoix
          key={game}
          roster={roster}
          reglages={view.cartes}
          initial={view.quick ? last : undefined}
          onDone={(picks) => {
            picks.forEach((p) => lastMain.current.set(p.slot, p))
            setMains({ game, picks })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
    else if (view.stage === 'podium') screen = <TvCartesPodium view={view} />
    else
      screen = (
        <TvCartes
          key={game}
          room={view}
          roster={roster}
          // Console rechargée en plein choix : mascottes et équipes par défaut
          picks={mains?.game === game ? mains.picks : depart(roster, last)}
          onOver={(r) => {
            send({ t: 'cartes:result', r })
            send({ t: 'advance', from: 'combat' })
          }}
        />
      )
    return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
  }

  switch (view.stage) {
    case 'salon':
      screen = <TvLobby view={view} status={status} />
      break
    case 'choix':
      screen = (
        <TvSelect
          key={game}
          roster={roster}
          initial={view.quick ? roster.map((r) => lastBySlot.current.get(r.slot) as CharacterId) : undefined}
          onDone={(c) => {
            roster.forEach((r, i) => lastBySlot.current.set(r.slot, c[i]))
            setChars({ game, chars: c })
            send({ t: 'advance', from: 'choix' })
          }}
        />
      )
      break
    case 'tutoriel':
      screen = <TvTutorial key={game} roster={roster} onDone={() => send({ t: 'advance', from: 'tutoriel' })} />
      break
    case 'combat': {
      // Console rechargée en plein choix : boxeurs par défaut plutôt qu'un écran vide
      const picked = chars?.game === game ? chars.chars : roster.map((r, i) => lastBySlot.current.get(r.slot) ?? defaultCharacters(roster.length)[i])
      screen = (
        <TvFight
          key={game}
          room={view}
          roster={roster.map((r, i) => ({ ...r, char: picked[i] }))}
          entrance={!view.quick && !view.training}
          training={view.training}
          onOver={(r) => {
            send({ t: 'result', r })
            send({ t: 'advance', from: 'combat' })
          }}
        />
      )
      break
    }
    case 'podium':
      screen = <TvPodium view={view} />
      break
  }

  return <Suspense fallback={<Waiting text="Chargement…" />}>{screen}</Suspense>
}
