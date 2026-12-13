import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { defaultCharacters, type CharacterId } from '../../game/characters'
import { connectConsole, send, useRoom } from '../../net/bus'
import { TvLobby } from './TvLobby'
import styles from './TvLobby.module.css'

// Les écrans 3D embarquent Three.js : chargés à la demande
const TvSelect = lazy(() => import('./TvSelect').then((m) => ({ default: m.TvSelect })))
const TvFight = lazy(() => import('./TvFight').then((m) => ({ default: m.TvFight })))
const TvTutorial = lazy(() => import('./TvTutorial').then((m) => ({ default: m.TvTutorial })))
const TvPodium = lazy(() => import('./TvPodium').then((m) => ({ default: m.TvPodium })))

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
  /** Boxeurs choisis, par partie (dans l'ordre du roster). */
  const [chars, setChars] = useState<{ game: number; chars: CharacterId[] } | null>(null)
  /** Dernier boxeur de chaque place, proposé par défaut après « Rejouer ». */
  const lastBySlot = useRef(new Map<number, CharacterId>())

  useEffect(() => connectConsole(), [])

  if (!view) return <Waiting text={status === 'offline' ? 'Serveur de salle injoignable… nouvelle tentative' : 'Ouverture de la salle…'} />

  const roster = view.roster
  const game = view.game

  let screen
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
          entrance={!view.quick}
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
