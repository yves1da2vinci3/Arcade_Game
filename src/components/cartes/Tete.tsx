/**
 * Mascotte d'un joueur et ses réactions : lunettes noires, larmes, flammes… Dessins du jeu, posés sur les yeux de chaque mascotte.
 * Prend la taille de son parent. Tout est en SVG et en CSS : l'effet s'arrête dès que `effet` redevient vide.
 */
import { memo, type CSSProperties, type ReactNode } from 'react'
import { avatarOf } from '../../game/quiz/catalog'
import type { AvatarId } from '../../game/quiz/types'
import type { Geste } from '../../game/cartes/types'
import styles from './Tete.module.css'

export const EFFETS = ['lunettes', 'boom', 'larmes', 'fantome', 'brasier', 'flammes', 'coeur', 'charge', 'klaxon', 'clown', 'laser', 'or', 'gris', 'fissure', 'grille', 'prison'] as const
export type Effet = (typeof EFFETS)[number]

/** Yeux de chaque mascotte, en centièmes de l'image : gauche puis droit. */
const YEUX: Record<AvatarId, [number, number, number, number]> = {
  fox: [37, 51.6, 61, 50],
  owl: [38, 45, 62.4, 44.4],
  cat: [33.6, 46, 58.4, 50.6],
  bot: [38.4, 47, 61.4, 47],
  chameleon: [38, 49, 61, 45.6],
  raccoon: [40, 48, 63.6, 47],
  panda: [37.4, 52.4, 64.4, 50.4],
  wolf: [36.6, 44.4, 56.6, 44.4],
  parrot: [36, 38, 58.4, 38],
}

const v = (o: Record<string, string | number>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [`--${k}`, String(x)])) as CSSProperties

/** Lunettes noires en gros pixels, reflets en escalier. */
const Lunettes = () => (
  <g shapeRendering="crispEdges">
    <path d="M-34-7H34V-3H30V1H26V5H22V8H8V5H5V-1H-5V5H-8V8H-22V5H-26V1H-30V-3H-34Z" fill="#0c0a12" />
    <path d="M-24-3H-20V1H-16V5H-20V1H-24ZM-16-3H-12V1H-8V5H-12V1H-16ZM10-3H14V1H18V5H14V1H10ZM18-3H22V1H26H22V1H18Z" fill="#fff" />
  </g>
)

const FLAMME = 'M0 0C-9-3-10-14-4-21-4-15-1-15 0-19 1-26-3-30-1-37 6-31 11-20 9-9 8-3 5 0 0 0Z'
/** Couronne de flammes : `bas` les garde sous la mascotte. */
function Flammes({ bas }: { bas?: boolean }) {
  const n = bas ? 9 : 16
  return Array.from({ length: n }, (_, i) => {
    const a = bas ? -72 + (144 * i) / (n - 1) + 180 : (360 * i) / n
    return (
      <g key={i} transform={`rotate(${bas ? 0 : a} 50 50) translate(${bas ? 50 + 47 * Math.sin((a * Math.PI) / 180) : 50} ${bas ? 52 - 47 * Math.cos((a * Math.PI) / 180) : 6})`}>
        <g className={styles.flamme} style={v({ d: `${-(i * 137) % 700}ms` })}>
          <path d={FLAMME} fill="#ff5a1f" transform="scale(0.95)" />
          <path d={FLAMME} fill="#ffc531" transform="scale(0.55)" />
        </g>
      </g>
    )
  })
}

const Goutte = ({ x, y, className, style }: { x: number; y: number; className: string; style?: CSSProperties }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-4.6C3-1 3.6.8 3.6 2.2A3.6 3.6 0 0 1-3.6 2.2C-3.6.8-3-1 0-4.6Z" className={className} style={style} fill="#6fd3ff" stroke="#e9fbff" strokeWidth="0.8" />
  </g>
)

/** Devant la mascotte. `y` : yeux ; `m` : milieu, `k` : écart rapporté à 26, `r` : inclinaison. */
function devant(effet: Effet, y: [number, number, number, number]): ReactNode {
  const [gx, gy, dx, dy] = y
  const [mx, my] = [(gx + dx) / 2, (gy + dy) / 2]
  const k = Math.hypot(dx - gx, dy - gy) / 24
  const pose = `translate(${mx} ${my}) rotate(${(Math.atan2(dy - gy, dx - gx) * 180) / Math.PI}) scale(${k})`
  const yeux = [
    [gx, gy],
    [dx, dy],
  ]
  switch (effet) {
    case 'lunettes':
    case 'boom':
      return (
        <g transform={pose}>
          <g className={styles.tombe}>
            <Lunettes />
          </g>
        </g>
      )
    case 'larmes':
      return yeux.map(([x, yy], o) => (
        <g key={o}>
          <path d={`M${x - 3} ${yy + 3}C${x - 5} ${yy + 18} ${x - 5} ${yy + 34} ${x - 4} ${yy + 50}H${x + 4}C${x + 5} ${yy + 34} ${x + 5} ${yy + 18} ${x + 3} ${yy + 3}Z`} className={styles.filet} fill="#6fd3ff" />
          {Array.from({ length: 9 }, (_, i) => (
            <Goutte key={i} x={x} y={yy} className={styles.jet} style={v({ x: `${(o ? 1 : -1) * (16 + ((i * 23) % 34))}px`, h: `${-18 - ((i * 17) % 22)}px`, d: `${-i * 105}ms` })} />
          ))}
        </g>
      ))
    case 'brasier':
      return (
        <>
          <Flammes bas />
          {/* Goutte de sueur : « tout va bien » */}
          <Goutte x={dx + 15} y={dy - 14} className={styles.sueur} />
        </>
      )
    case 'coeur':
      return <path d="M-20 50H22L27 42 33 60 40 24 48 76 54 44 59 54 64 50H120" className={styles.pouls} pathLength={100} fill="none" stroke="#ff4d6a" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round" />
    case 'charge':
      return (
        <g transform="translate(50 4)">
          <circle r="24" fill="#0c0716cc" />
          <g className={styles.roue}>
            {Array.from({ length: 9 }, (_, i) => (
              <circle key={i} cx={16 * Math.sin((i * 2 * Math.PI) / 9)} cy={-16 * Math.cos((i * 2 * Math.PI) / 9)} r={3.4} fill="#fff" opacity={0.15 + (i / 9) * 0.85} />
            ))}
          </g>
        </g>
      )
    case 'klaxon':
      return (
        <g className={styles.klaxon}>
          <g transform="translate(-14 62) rotate(-18)">
            <path d="M0-5L26-19C30-14 30 14 26 19L0 5Z" fill="#ffc531" stroke="#8a4b00" strokeWidth="1.6" strokeLinejoin="round" />
            <ellipse cx="27" cy="0" rx="5" ry="19" fill="#ff9a2e" stroke="#8a4b00" strokeWidth="1.6" />
            <path d="M0-5C-13-15-25-9-25 0S-13 15 0 5Z" fill="#e5303f" stroke="#7a1020" strokeWidth="1.6" />
          </g>
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${24 + i * 9} ${28 - i * 7}A${26 + i * 13} ${26 + i * 13} 0 0 1 ${28 + i * 11} ${66 + i * 6}`} className={styles.onde} style={v({ d: `${i * 90}ms` })} fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
          ))}
        </g>
      )
    case 'clown':
      return (
        <>
          {[-1, 1].map((c) =>
            [
              [44, 34, 13, '#ff4f7b'],
              [50, 48, 12, '#ffc531'],
              [42, 20, 11, '#3fc8ff'],
            ].map(([x, yy, r, f], i) => <circle key={`${c}${i}`} cx={50 + c * (x as number)} cy={yy as number} r={r as number} fill={f as string} className={styles.gonfle} style={v({ d: `${i * 60}ms` })} />),
          )}
          <circle cx={mx} cy={my + 15} r="8.5" fill="#f0263c" className={styles.gonfle} style={v({ d: '180ms' })} />
          <circle cx={mx - 3} cy={my + 12} r="2.4" fill="#ffd3d8" className={styles.gonfle} style={v({ d: '220ms' })} />
        </>
      )
    case 'laser':
      return yeux.map(([x, yy], o) => (
        <g key={o} transform={`translate(${x} ${yy}) rotate(${o ? -9 : 9})`}>
          <g className={styles.rayon}>
            <path d="M0-3.5L240-13V13L0 3.5Z" fill="#ff2b3d" opacity="0.55" />
            <path d="M0-1.8L240-6V6L0 1.8Z" fill="#ffd9a0" />
          </g>
          <circle r="7" fill="#ff5a3d" className={styles.lueur} />
          <circle r="3.6" fill="#fff" />
        </g>
      ))
    case 'or':
      return (
        <>
          <path d="M22 12L17-17 34-3 50-24 66-3 83-17 78 12Z" className={styles.tombe} fill="#ffc531" stroke="#a86400" strokeWidth="2" strokeLinejoin="round" />
          {Array.from({ length: 14 }, (_, i) => (
            <g key={i} transform={`translate(${-12 + ((i * 53) % 124)} -30)`}>
              <circle r="5" className={styles.piece} style={v({ d: `${-(i * 211) % 1400}ms` })} fill="#ffd65a" stroke="#b87400" strokeWidth="1.5" />
            </g>
          ))}
        </>
      )
    case 'gris':
      return (
        <>
          <g className={styles.nuage}>
            <path d="M14 4A15 15 0 0 1 20-24 21 21 0 0 1 58-31 17 17 0 0 1 84-16 11 11 0 0 1 86 4Z" fill="#8b93a8" stroke="#5a6178" strokeWidth="2" />
          </g>
          {Array.from({ length: 13 }, (_, i) => (
            <path key={i} d={`M${14 + ((i * 29) % 74)} 6l-3 12`} className={styles.pluie} style={v({ d: `${-(i * 97) % 620}ms` })} stroke="#9fc9ff" strokeWidth="2" strokeLinecap="round" />
          ))}
        </>
      )
    case 'fissure':
      return <path d="M52 0L46 16 56 27 44 42 57 56 47 71 55 84 50 100M46 16L30 24 22 20M44 42L26 50 16 62M57 56L76 62 86 54M56 27L72 24" className={styles.fissure} pathLength={100} fill="none" stroke="#15121d" strokeWidth="2.6" strokeLinejoin="round" />
    case 'grille':
      return (
        <>
          <Goutte x={gx - 16} y={gy - 12} className={styles.sueur} />
          <Goutte x={dx + 16} y={dy - 14} className={styles.sueur} style={v({ d: '300ms' })} />
        </>
      )
    case 'prison':
      return (
        <g className={styles.barreaux}>
          {[8, 24, 41, 58, 75, 92].map((x) => (
            <rect key={x} x={x - 2.6} y={-8} width="5.2" height="116" rx="2.6" fill="#6f7690" stroke="#2c3040" strokeWidth="1.2" />
          ))}
          <rect x="-4" y="-9" width="108" height="7" rx="3" fill="#565c74" />
          <rect x="-4" y="102" width="108" height="7" rx="3" fill="#565c74" />
        </g>
      )
    default:
      return null
  }
}

function derriere(effet: Effet): ReactNode {
  if (effet === 'boom')
    return (
      <g className={styles.boom}>
        <path d="M50-42L62-8 92-32 84 6 128 0 98 28 140 50 98 66 124 100 86 92 84 134 58 104 44 142 34 102 0 128 10 92-30 96 2 66-40 48 2 30-26 0 14 6 8-34 38-8Z" fill="#ff7a1f" />
        <path d="M50-20L59 4 82-14 76 14 108 10 86 32 116 50 86 62 104 88 76 80 74 112 56 90 45 116 38 88 12 106 20 80-10 82 14 62-16 48 14 34-6 10 24 14 18-14 41 4Z" fill="#ffd23d" />
      </g>
    )
  if (effet === 'flammes') return <Flammes />
  if (effet === 'grille') return <path d="M50-150L120 118H-20Z" className={styles.projecteur} fill="url(#projo)" />
  if (effet === 'or' || effet === 'laser')
    return (
      <g className={styles.soleil}>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M50 50L41-46H59Z" transform={`rotate(${i * 30} 50 50)`} fill="url(#soleil)" />
        ))}
      </g>
    )
  return null
}

/** `geste` : signe au Kem's, rejoué à chaque nouvelle valeur de `fois`. */
export const Tete = memo(function Tete({ avatar, effet, geste, fois = 0, className = '' }: { avatar: AvatarId; effet?: Effet | null; geste?: Geste | null; fois?: number; className?: string }) {
  const { src, accent } = avatarOf(avatar)
  const y = YEUX[avatar]
  return (
    <div className={`${styles.tete} ${className}`} data-effet={effet || undefined}>
      {effet && (
        <svg className={styles.calque} viewBox="0 0 100 100" aria-hidden>
          <defs>
            <linearGradient id="projo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6cf" stopOpacity="0.1" />
              <stop offset="1" stopColor="#fff6cf" stopOpacity="0.75" />
            </linearGradient>
            <radialGradient id="soleil" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="92">
              <stop offset="0.5" stopColor="#ffd65a" stopOpacity="0.75" />
              <stop offset="1" stopColor="#ffd65a" stopOpacity="0" />
            </radialGradient>
          </defs>
          {derriere(effet)}
        </svg>
      )}
      <div key={geste ? `${geste}${fois}` : 'calme'} className={styles.corps} data-geste={geste || undefined}>
        <img src={src} alt="" draggable={false} />
        {geste === 'clin' && (
          <svg className={styles.calque} viewBox="0 0 100 100" aria-hidden>
            <g className={styles.paupiere} style={{ transformOrigin: `${y[2]}px ${y[3] - 9}px` }}>
              <ellipse cx={y[2]} cy={y[3]} rx="10.5" ry="10" fill={accent} />
              <path d={`M${y[2] - 9} ${y[3] + 3}Q${y[2]} ${y[3] + 9} ${y[2] + 9} ${y[3] + 3}`} fill="none" stroke="#1b1130" strokeWidth="2.6" strokeLinecap="round" />
            </g>
          </svg>
        )}
      </div>
      {effet === 'fantome' && (
        <div className={styles.fantome}>
          <i />
          <img src={src} alt="" />
        </div>
      )}
      {effet && (
        <svg className={styles.calque} viewBox="0 0 100 100" aria-hidden>
          {devant(effet, y)}
        </svg>
      )}
    </div>
  )
})
