import { lazy, Suspense, type ComponentType } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Hub } from './screens/Hub'

// Chargés à la demande : le téléphone ne télécharge pas le code de la console (Three.js, ring 3D)
const TvConsole = lazy(() => import('./screens/tv/TvConsole').then((m) => ({ default: m.TvConsole })))
const PadApp = lazy(() => import('./screens/mobile/PadApp').then((m) => ({ default: m.PadApp })))

// Outils de développement (galerie des poses, parties entre bots…), absents du build de production
const DEV: [path: string, Page: ComponentType][] = import.meta.env.DEV
  ? [
      ['model', lazy(() => import('./screens/dev/DevModel').then((m) => ({ default: m.DevModel })))],
      ['dodge', lazy(() => import('./screens/dev/DevDodge').then((m) => ({ default: m.DevDodge })))],
      ['chase', lazy(() => import('./screens/dev/DevChase').then((m) => ({ default: m.DevChase })))],
      ['relais', lazy(() => import('./screens/dev/DevRelais').then((m) => ({ default: m.DevRelais })))],
      ['cartes', lazy(() => import('./screens/dev/DevCartes').then((m) => ({ default: m.DevCartes })))],
      ['table', lazy(() => import('./screens/dev/DevTable').then((m) => ({ default: m.DevTable })))],
      ['train', lazy(() => import('./screens/dev/DevTrain').then((m) => ({ default: m.DevTrain })))],
      ['arena', lazy(() => import('./screens/dev/DevArena').then((m) => ({ default: m.DevArena })))],
    ]
  : []

export function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Hub />} />
        {/* Console : le PC branché à la TV */}
        <Route path="/tv" element={<TvConsole />} />
        {/* Manette : chaque téléphone (/play?room=1234) */}
        <Route path="/play" element={<PadApp />} />
        {DEV.map(([path, Page]) => (
          <Route key={path} path={`/dev/${path}`} element={<Page />} />
        ))}
        {/* Anciennes routes du prototype (/tv/fight, /play/controller…) */}
        <Route path="/tv/*" element={<Navigate to="/tv" replace />} />
        <Route path="/play/*" element={<Navigate to="/play" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
