import { lazy, Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Tv, WifiOff } from 'lucide-react'
import { clearError, connectPad, useRoom } from '../../net/bus'
import { MobileCode, MobileJoin } from './MobileJoin'
import { MobileLobby } from './MobileLobby'
import { MobilePodium } from './boxe/MobilePodium'
import { MobileTutorial } from './boxe/MobileTutorial'
import { MobileController } from './boxe/MobileController'
import type { PadPlayer } from './useController'
import { PadMessage } from './PadMessage'
import { useAutoFullscreen } from './fullscreen'
import styles from './Pad.module.css'

// Le choix du boxeur affiche des portraits 3D : Three.js chargé à la demande
const MobileSelect = lazy(() => import('./boxe/MobileSelect').then((m) => ({ default: m.MobileSelect })))
// Quiz Éclair
const MobileQuizAvatar = lazy(() => import('./quiz/MobileQuizAvatar').then((m) => ({ default: m.MobileQuizAvatar })))
const MobileQuizPad = lazy(() => import('./quiz/MobileQuizPad').then((m) => ({ default: m.MobileQuizPad })))
const MobileQuizPodium = lazy(() => import('./quiz/MobileQuizPodium').then((m) => ({ default: m.MobileQuizPodium })))
// Dodgeball Royale
const MobileDodgeSelect = lazy(() => import('./dodge/MobileDodgeSelect').then((m) => ({ default: m.MobileDodgeSelect })))
const MobileDodgeTutorial = lazy(() => import('./dodge/MobileDodgeTutorial').then((m) => ({ default: m.MobileDodgeTutorial })))
const MobileDodgePad = lazy(() => import('./dodge/MobileDodgePad').then((m) => ({ default: m.MobileDodgePad })))
const MobileDodgePodium = lazy(() => import('./dodge/MobileDodgePodium').then((m) => ({ default: m.MobileDodgePodium })))
// Chat & Souris
const MobileChaseSelect = lazy(() => import('./chase/MobileChaseSelect').then((m) => ({ default: m.MobileChaseSelect })))
const MobileChaseTutorial = lazy(() => import('./chase/MobileChaseTutorial').then((m) => ({ default: m.MobileChaseTutorial })))
const MobileChasePad = lazy(() => import('./chase/MobileChasePad').then((m) => ({ default: m.MobileChasePad })))
const MobileChasePodium = lazy(() => import('./chase/MobileChasePodium').then((m) => ({ default: m.MobileChasePodium })))
// Le Relais des Lanternes
const MobileRelaisSelect = lazy(() => import('./relais/MobileRelaisSelect').then((m) => ({ default: m.MobileRelaisSelect })))
const MobileRelaisPad = lazy(() => import('./relais/MobileRelaisPad').then((m) => ({ default: m.MobileRelaisPad })))
const MobileRelaisPodium = lazy(() => import('./relais/MobileRelaisPodium').then((m) => ({ default: m.MobileRelaisPodium })))
// Jeux de cartes
const MobileCartesChoix = lazy(() => import('./cartes/MobileCartesChoix').then((m) => ({ default: m.MobileCartesChoix })))
const MobileDefausse = lazy(() => import('./cartes/MobileDefausse').then((m) => ({ default: m.MobileDefausse })))
const MobileKems = lazy(() => import('./cartes/MobileKems').then((m) => ({ default: m.MobileKems })))
const MobileCartesPodium = lazy(() => import('./cartes/MobileCartesPodium').then((m) => ({ default: m.MobileCartesPodium })))

/** Garde l'écran allumé pendant la soirée : la veille est la première cause de déconnexion. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let alive = true
    const request = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (alive) lock = l
          else void l.release()
        })
        .catch(() => undefined)
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [on])
}

/**
 * La manette (téléphone) : une seule page, qui affiche l'écran du rôle pour l'étape donnée par le serveur.
 * Le ring n'est jamais affiché ici.
 */
export function PadApp() {
  const [params, setParams] = useSearchParams()
  const room = (params.get('room') ?? '').trim()
  const { view, slot, status, error } = useRoom()
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (room) connectPad(room)
  }, [room, attempt])
  useWakeLock(!!view)
  useAutoFullscreen()

  if (!room || error?.code === 'no-room')
    return (
      <MobileCode
        initial={room}
        error={room ? error?.msg : undefined}
        onSubmit={(code) => {
          clearError()
          setParams({ room: code }, { replace: true })
          setAttempt((a) => a + 1)
        }}
      />
    )

  if (!view) return <PadMessage title="Connexion à la salle…" text={`Salle ${room}`} />

  const mine = slot !== null ? view.slots[slot] : null
  if (slot === null || !mine || editing) return <MobileJoin view={view} slot={mine ? slot : null} error={error?.msg} onDone={() => setEditing(false)} />

  const player: PadPlayer = { slot, name: mine.name, color: mine.color, host: mine.host }
  const inMatch = view.roster.some((r) => r.slot === slot && !r.bot)

  let screen
  if (view.stage === 'salon') screen = <MobileLobby view={view} player={player} onEdit={() => setEditing(true)} />
  else if (!inMatch)
    screen = view.training ? (
      <PadMessage title="Entraînement en cours" text="Regardez la TV ! Vous pourrez jouer à la prochaine partie." icon={<Tv size={40} />} color={player.color} />
    ) : (
      <PadMessage title="Partie en cours" text="Vous jouerez la prochaine ! Restez sur cette page." icon={<Tv size={40} />} color={player.color} />
    )
  else if (view.mode === 'quiz') {
    if (view.stage === 'choix') screen = <MobileQuizAvatar key={view.game} view={view} player={player} />
    else if (view.stage === 'podium') screen = <MobileQuizPodium view={view} player={player} />
    else screen = <MobileQuizPad key={view.game} player={player} />
  } else if (view.mode === 'dodge') {
    if (view.stage === 'choix') screen = <MobileDodgeSelect key={view.game} view={view} player={player} />
    else if (view.stage === 'tutoriel') screen = <MobileDodgeTutorial player={player} />
    else if (view.stage === 'podium') screen = <MobileDodgePodium view={view} player={player} />
    else screen = <MobileDodgePad key={view.game} player={player} />
  } else if (view.mode === 'chase') {
    if (view.stage === 'choix') screen = <MobileChaseSelect key={view.game} view={view} player={player} />
    else if (view.stage === 'tutoriel') screen = <MobileChaseTutorial player={player} />
    else if (view.stage === 'podium') screen = <MobileChasePodium view={view} player={player} />
    else screen = <MobileChasePad key={view.game} player={player} />
  } else if (view.mode === 'relais') {
    if (view.stage === 'choix') screen = <MobileRelaisSelect key={view.game} view={view} player={player} />
    else if (view.stage === 'podium') screen = <MobileRelaisPodium view={view} player={player} />
    else screen = <MobileRelaisPad key={view.game} player={player} />
  } else if (view.mode === 'cartes') {
    if (view.stage === 'choix') screen = <MobileCartesChoix key={view.game} view={view} player={player} />
    else if (view.stage === 'podium') screen = <MobileCartesPodium view={view} player={player} />
    else if (view.cartes.jeu === 'kems') screen = <MobileKems key={view.game} view={view} player={player} />
    else screen = <MobileDefausse key={view.game} view={view} player={player} />
  } else if (view.stage === 'choix') screen = <MobileSelect key={view.game} view={view} player={player} />
  else if (view.stage === 'tutoriel') screen = <MobileTutorial player={player} />
  else if (view.stage === 'combat') screen = <MobileController key={view.game} player={player} />
  else screen = <MobilePodium view={view} player={player} />

  return (
    <>
      <Suspense fallback={<PadMessage title="Chargement…" color={player.color} />}>{screen}</Suspense>
      {(status !== 'online' || !view.consoleOnline) && (
        <div className={styles.netBanner}>
          <WifiOff size={16} /> {status !== 'online' ? 'Connexion perdue, reconnexion…' : 'La TV est déconnectée…'}
        </div>
      )}
    </>
  )
}
