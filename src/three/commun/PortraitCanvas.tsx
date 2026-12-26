import { Canvas } from '@react-three/fiber'
import { View } from '@react-three/drei'

/**
 * Canvas plein écran, transparent, qui dessine tous les portraits 3D (<View>) : un seul contexte WebGL.
 * Sous l'interface par défaut (les cartes laissent leur zone portrait transparente) ; `front` : par-dessus, il ne
 * dessine que les persos et les coins arrondis des cartes restent nets.
 */
export function PortraitCanvas({ front = false }: { front?: boolean }) {
  return (
    <Canvas
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: front ? 30 : 0 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      eventSource={document.body}
    >
      <View.Port />
    </Canvas>
  )
}
