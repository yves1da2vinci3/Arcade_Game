import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Hub } from './screens/Hub'
import { TvTutorial } from './screens/tv/TvTutorial'
import { MobileTutorial } from './screens/mobile/MobileTutorial'
import { MobileController } from './screens/mobile/MobileController'

// Les écrans 3D embarquent Three.js : chargés à la demande pour garder la manette de jeu légère.
const TvSelect = lazy(() => import('./screens/tv/TvSelect').then((m) => ({ default: m.TvSelect })))
const TvFight = lazy(() => import('./screens/tv/TvFight').then((m) => ({ default: m.TvFight })))
const MobileSelect = lazy(() => import('./screens/mobile/MobileSelect').then((m) => ({ default: m.MobileSelect })))
// Outil de développement (galerie des poses), absent du build de production
const DevModel = import.meta.env.DEV ? lazy(() => import('./screens/dev/DevModel').then((m) => ({ default: m.DevModel }))) : null

const lazyEl = (el: ReactNode) => <Suspense fallback={null}>{el}</Suspense>

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Hub />} />
      <Route path="/tv" element={<Navigate to="/tv/select?n=4" replace />} />
      <Route path="/tv/select" element={lazyEl(<TvSelect />)} />
      <Route path="/tv/tutorial" element={<TvTutorial />} />
      <Route path="/tv/fight" element={lazyEl(<TvFight />)} />
      <Route path="/play" element={<Navigate to="/play/select?p=1" replace />} />
      <Route path="/play/select" element={lazyEl(<MobileSelect />)} />
      <Route path="/play/tutorial" element={<MobileTutorial />} />
      <Route path="/play/controller" element={<MobileController />} />
      {DevModel && <Route path="/dev/model" element={lazyEl(<DevModel />)} />}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
