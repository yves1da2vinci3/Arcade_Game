import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Hub } from './screens/Hub'

// Chargés à la demande : le téléphone ne télécharge pas le code de la console (Three.js, ring 3D)
const TvConsole = lazy(() => import('./screens/tv/TvConsole').then((m) => ({ default: m.TvConsole })))
const PadApp = lazy(() => import('./screens/mobile/PadApp').then((m) => ({ default: m.PadApp })))

// Outil de développement (galerie des poses), absent du build de production
const DevModel = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevModel').then((m) => ({ default: m.DevModel }))) : null
const DevDodge = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevDodge').then((m) => ({ default: m.DevDodge }))) : null
const DevChase = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevChase').then((m) => ({ default: m.DevChase }))) : null
const DevTrain = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevTrain').then((m) => ({ default: m.DevTrain }))) : null
const DevArena = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevArena').then((m) => ({ default: m.DevArena }))) : null
const DevCartes = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevCartes').then((m) => ({ default: m.DevCartes }))) : null
const DevRelais = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevRelais').then((m) => ({ default: m.DevRelais }))) : null

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Hub />} />
      {/* Console : le PC branché à la TV */}
      <Route
        path="/tv"
        element={
          <Suspense fallback={null}>
            <TvConsole />
          </Suspense>
        }
      />
      {/* Manette : chaque téléphone (/play?room=1234) */}
      <Route
        path="/play"
        element={
          <Suspense fallback={null}>
            <PadApp />
          </Suspense>
        }
      />
      {DevModel && (
        <Route
          path="/dev/model"
          element={
            <Suspense fallback={null}>
              <DevModel />
            </Suspense>
          }
        />
      )}
      {DevDodge && (
        <Route
          path="/dev/dodge"
          element={
            <Suspense fallback={null}>
              <DevDodge />
            </Suspense>
          }
        />
      )}
      {DevChase && (
        <Route
          path="/dev/chase"
          element={
            <Suspense fallback={null}>
              <DevChase />
            </Suspense>
          }
        />
      )}
      {DevRelais && (
        <Route
          path="/dev/relais"
          element={
            <Suspense fallback={null}>
              <DevRelais />
            </Suspense>
          }
        />
      )}
      {DevCartes && (
        <Route
          path="/dev/cartes"
          element={
            <Suspense fallback={null}>
              <DevCartes />
            </Suspense>
          }
        />
      )}
      {DevTrain && (
        <Route
          path="/dev/train"
          element={
            <Suspense fallback={null}>
              <DevTrain />
            </Suspense>
          }
        />
      )}
      {DevArena && (
        <Route
          path="/dev/arena"
          element={
            <Suspense fallback={null}>
              <DevArena />
            </Suspense>
          }
        />
      )}
      {/* Anciennes routes du prototype (/tv/fight, /play/controller…) */}
      <Route path="/tv/*" element={<Navigate to="/tv" replace />} />
      <Route path="/play/*" element={<Navigate to="/play" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
