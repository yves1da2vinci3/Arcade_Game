/** Dessin des dos de cartes, photographiés en public/cartes/dos/{id}.webp depuis /dev/cartes?sujet=dos&qui={id} (500 × 700). */
import type { Dos } from '../../components/cartes/Carte'

const STYLES: Record<Dos, { fond: [string, string]; trait: string; bord: string; mots: [string, string] }> = {
  classique: { fond: ['#3a3277', '#1d1846'], trait: '#e8b04a', bord: '#f6f0e2', mots: ['ARCADE', 'PARTY'] },
  arcade: { fond: ['#a3202f', '#4c0916'], trait: '#ffcf6b', bord: '#f6f0e2', mots: ['ARCADE', 'PARTY'] },
  neon: { fond: ['#1d0f3a', '#0b0518'], trait: '#5fe0f5', bord: '#150a2c', mots: ['ARCADE', 'PARTY'] },
  rush: { fond: ['#2b1a55', '#0f0822'], trait: '#ffffff', bord: '#ffffff', mots: ['CARD', 'RUSH'] },
}
const QUATRE = ['#e5303f', '#f2b705', '#1fa550', '#1f74e0']

export function DosCarte({ id }: { id: Dos }) {
  const { fond, trait, bord, mots } = STYLES[id]
  const neon = id === 'neon'
  const second = neon ? '#ff5fc4' : trait
  const coin = (
    <g fill="none" stroke={trait} strokeWidth="4" strokeLinejoin="round">
      <path d="M44 150V84Q84 84 84 44H190" />
      <path d="M58 58L66 40 74 58 92 66 74 74 66 92 58 74 40 66Z" fill={trait} stroke="none" transform="translate(-1 -1) scale(.92)" />
      <path d="M60 230V104Q104 104 104 60H250" strokeWidth="2" opacity=".7" />
    </g>
  )
  return (
    <svg viewBox="0 0 500 700" style={{ position: 'fixed', inset: 0, width: 500, height: 700 }}>
      <defs>
        <radialGradient id="f">
          <stop offset="0" stopColor={fond[0]} />
          <stop offset="1" stopColor={fond[1]} />
        </radialGradient>
        <filter id="lueur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="c">
          <rect x="22" y="22" width="456" height="656" rx="24" />
        </clipPath>
      </defs>
      <rect width="500" height="700" rx="37" fill={bord} />
      {neon && <rect x="4" y="4" width="492" height="692" rx="34" fill="none" stroke="#5fe0f5" strokeWidth="5" />}
      <rect x="22" y="22" width="456" height="656" rx="24" fill="url(#f)" />
      <g clipPath="url(#c)">
        {id === 'rush'
          ? QUATRE.map((c, i) => <path key={c} d={`M0 ${370 + i * 66}L500 ${70 + i * 66}V${122 + i * 66}L0 ${422 + i * 66}Z`} fill={c} opacity=".92" />)
          : Array.from({ length: 28 }, (_, i) => {
              const a = (i / 28) * Math.PI * 2
              return <path key={i} d={`M${250 + Math.cos(a) * 150} ${350 + Math.sin(a) * 175}L${250 + Math.cos(a) * 235} ${350 + Math.sin(a) * 300}`} stroke={i % 2 ? second : trait} strokeWidth="3" strokeDasharray={i % 2 ? '26 12 8 400' : undefined} opacity=".4" />
            })}
      </g>
      <g filter={neon ? 'url(#lueur)' : undefined}>
        {id !== 'rush' && ['', 'matrix(-1 0 0 1 500 0)', 'matrix(1 0 0 -1 0 700)', 'matrix(-1 0 0 -1 500 700)'].map((t) => <g key={t} transform={t}>{coin}</g>)}
        {id === 'rush' ? (
          <path d="M52 250H448L420 450H80Z" fill="#120a26" stroke="#fff" strokeWidth="7" strokeLinejoin="round" transform="rotate(-8 250 350)" />
        ) : (
          <>
            <path d="M250 150L396 350 250 550 104 350Z" fill={fond[1]} stroke={second} strokeWidth="5" strokeLinejoin="round" />
            <path d="M58 272H442L466 350 442 428H58L34 350Z" fill={fond[1]} stroke={trait} strokeWidth="6" strokeLinejoin="round" />
            <path d="M74 286H426L446 350 426 414H74L54 350Z" fill="none" stroke={second} strokeWidth="2" />
            {[218, 482].map((y) => (
              <path key={y} d="M0-32C6-14 14-6 24 0 14 6 6 14 0 32-6 14-14 6-24 0-14-6-6-14 0-32Z" transform={`translate(250 ${y})`} fill={trait} />
            ))}
          </>
        )}
        <g textAnchor="middle" fill={id === 'rush' ? '#fff' : neon ? '#e9fbff' : trait} style={{ font: `${id === 'rush' ? 'italic ' : ''}700 ${id === 'rush' ? 112 : 78}px Fredoka`, letterSpacing: 1 }} transform={id === 'rush' ? 'rotate(-8 250 350)' : undefined}>
          <text x="250" y={id === 'rush' ? 342 : 344}>
            {mots[0]}
          </text>
          <text x="250" y={id === 'rush' ? 436 : 408}>
            {mots[1]}
          </text>
        </g>
      </g>
    </svg>
  )
}
