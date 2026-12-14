import { useState, type CSSProperties } from 'react'
import { Volleyball } from 'lucide-react'
import { launcherOf } from '../game/dodge/launchers'
import type { LauncherId } from '../game/dodge/types'

/**
 * Portrait 2D d'un lanceur : fond dégradé à sa couleur, avec son illustration (public/dodge/launchers/{id}.jpg)
 * ou, si elle manque, son initiale.
 * `bare` : fond seul, sous le personnage 3D de LauncherPortrait3D.
 */
export function LauncherPortrait({
  id,
  className,
  style,
  iconSize = 64,
  bare = false,
}: {
  id: LauncherId
  className?: string
  style?: CSSProperties
  iconSize?: number
  bare?: boolean
}) {
  const l = launcherOf(id)
  const [missing, setMissing] = useState<string | null>(null)
  const broken = missing === l.portrait
  return (
    <div
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        // Sous un personnage 3D : halo plus sombre, pour que la silhouette ressorte
        background: bare
          ? `radial-gradient(ellipse 70% 60% at 50% 38%, color-mix(in srgb, ${l.accent} 85%, #fff) 0%, color-mix(in srgb, ${l.accent} 55%, #1a0d2c) 45%, #12081f 100%)`
          : `radial-gradient(circle at 50% 30%, color-mix(in srgb, ${l.accent} 70%, #fff) 0%, ${l.accent} 35%, color-mix(in srgb, ${l.accent} 35%, #12081f) 100%)`,
        ...style,
      }}
    >
      {bare ? null : broken ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'rgba(18, 8, 31, 0.85)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4%' }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: iconSize * 1.6, lineHeight: 1 }}>{l.name[0]}</span>
            <Volleyball size={iconSize * 0.6} />
          </div>
        </div>
      ) : (
        <img
          key={l.portrait}
          src={l.portrait}
          alt=""
          onError={() => setMissing(l.portrait)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
    </div>
  )
}
