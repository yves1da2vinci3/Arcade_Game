import { memo, type ReactNode } from 'react'
import { TEINTES } from '../../game/cartes/textes'
import type { Carte as Donnee, Enseigne, Paquet, Teinte } from '../../game/cartes/types'
import styles from './Carte.module.css'

/** Tracés des enseignes, dans un carré de −50 à 50. */
const TRACES: Record<Enseigne, string> = {
  pique: 'M0-47C11-27 42-9 42 14 42 28 32 35 22 35 14 35 7 31 4 25 5 35 8 42 16 47H-16C-8 42-5 35-4 25-7 31-14 35-22 35-32 35-42 28-42 14-42-9-11-27 0-47Z',
  coeur: 'M0 44C-9 27-43 9-43-17-43-34-31-43-19-43-9-43-2-36 0-27 2-36 9-43 19-43 31-43 43-34 43-17 43 9 9 27 0 44Z',
  carreau: 'M0-47C8-29 20-13 35 0 20 13 8 29 0 47-8 29-20 13-35 0-20-13-8-29 0-47Z',
  trefle: 'M0-46C13-46 22-36 22-25 22-17 18-11 12-6 16-9 21-10 25-10 37-10 46-1 46 11 46 23 37 32 25 32 15 32 7 27 4 19 5 32 8 41 16 46H-16C-8 41-5 32-4 19-7 27-15 32-25 32-37 32-46 23-46 11-46-1-37-10-25-10-21-10-16-9-12-6-18-11-22-17-22-25-22-36-13-46 0-46Z',
}
const ROUGES: Teinte[] = ['coeur', 'carreau']

/** Une enseigne, centrée en (x, y). `s` : taille. */
export function Pip({ c, x = 0, y = 0, s = 1, envers, neon }: { c: Enseigne; x?: number; y?: number; s?: number; envers?: boolean; neon?: boolean }) {
  const t = `translate(${x} ${y}) scale(${envers ? -s : s})`
  if (neon) {
    const k = TEINTES[c].clair
    return (
      <g transform={t} fill="none" stroke={k} strokeLinejoin="round">
        <path d={TRACES[c]} strokeWidth={13 / Math.sqrt(s * 1.6)} opacity={0.22} />
        <path d={TRACES[c]} strokeWidth={5 / Math.sqrt(s * 1.6)} fill={k} fillOpacity={0.12} />
      </g>
    )
  }
  return <path d={TRACES[c]} transform={t} fill={ROUGES.includes(c) ? '#d5283b' : '#17161f'} />
}

/** Icône seule, à la couleur du texte (boutons, badges). */
export function Enseignes({ c, className }: { c: Enseigne; className?: string }) {
  return (
    <svg className={className} viewBox="-50 -50 100 100" fill="currentColor" aria-hidden>
      <path d={TRACES[c]} />
    </svg>
  )
}

const [G, M, D] = [80, 125, 170]
/** Places des enseignes sur les cartes de 2 à 10 (moitié haute, puis milieu ; le bas est en miroir). */
const HAUT: Record<string, [number, number][]> = {
  '2': [[M, 72]],
  '3': [[M, 72]],
  '4': [[G, 72], [D, 72]],
  '5': [[G, 72], [D, 72]],
  '6': [[G, 72], [D, 72]],
  '7': [[G, 72], [D, 72]],
  '8': [[G, 72], [D, 72], [M, 123]],
  '9': [[G, 72], [D, 72], [G, 141], [D, 141]],
  '10': [[G, 72], [D, 72], [G, 141], [D, 141], [M, 106]],
}
const MILIEU: Record<string, [number, number][]> = {
  '3': [[M, 175]],
  '5': [[M, 175]],
  '6': [[G, 175], [D, 175]],
  '7': [[G, 175], [D, 175], [M, 123]],
  '8': [[G, 175], [D, 175]],
  '9': [[M, 175]],
}

function Coins({ children }: { children: ReactNode }) {
  return (
    <>
      <g>{children}</g>
      <g transform="rotate(180 125 175)">{children}</g>
    </>
  )
}

function Face52({ v, c, paquet }: { v: string; c: Enseigne; paquet: Paquet }) {
  const neon = paquet === 'neon'
  const encre = neon ? TEINTES[c].clair : ROUGES.includes(c) ? '#d5283b' : '#17161f'
  const figure = 'VDR'.includes(v)
  return (
    <>
      <rect width="250" height="350" rx="18" fill={neon ? '#130a26' : '#fdfcf8'} />
      {neon ? (
        <>
          <rect x="7" y="7" width="236" height="336" rx="13" fill="none" stroke={encre} strokeWidth="7" opacity="0.2" />
          <rect x="7" y="7" width="236" height="336" rx="13" fill="none" stroke={encre} strokeWidth="2.4" />
        </>
      ) : (
        <rect x="1" y="1" width="248" height="348" rx="17" fill="none" stroke="#00000022" strokeWidth="2" />
      )}
      <Coins>
        <text x="28" y="50" textAnchor="middle" fontSize={v === '10' ? 38 : 45} letterSpacing={v === '10' ? -4 : 0} fill={encre} className={styles.chiffre}>
          {v}
        </text>
        <Pip c={c} x={28} y={74} s={0.31} neon={neon} />
      </Coins>
      {v === 'A' ? (
        <>
          <Pip c={c} x={125} y={175} s={c === 'pique' ? 1.35 : 1.15} neon={neon} />
          {c === 'pique' && !neon && <Pip c={c} x={125} y={179} s={0.42} />}
          {c === 'pique' && !neon && <path d={TRACES.pique} transform="translate(125 175) scale(1.08)" fill="none" stroke="#fdfcf8" strokeWidth="3" />}
        </>
      ) : figure ? (
        neon ? (
          <FigureNeon v={v} c={c} />
        ) : (
          <>
            <image href={`/cartes/figures/${paquet}/${v}-${c}.webp`} x="49" y="54" width="152" height="242" preserveAspectRatio="xMidYMid slice" />
            <rect x="49" y="54" width="152" height="242" rx="3" fill="none" stroke={paquet === 'arcade' ? '#c79a3a' : '#5b57a6'} strokeWidth="2.5" />
          </>
        )
      ) : (
        <>
          {[...HAUT[v], ...(MILIEU[v] ?? [])].map(([x, y]) => (
            <Pip key={`${x}/${y}`} c={c} x={x} y={y} s={0.46} neon={neon} />
          ))}
          {HAUT[v].map(([x, y]) => (
            <Pip key={`${x}/${y}`} c={c} x={x} y={350 - y} s={0.46} envers neon={neon} />
          ))}
        </>
      )}
    </>
  )
}

/** Valet : plume ; Dame : diadème ; Roi : couronne. */
const COIFFE: Record<string, string> = {
  V: 'M-42 22C-30-4-6-22 40-34 34-6 14 14-14 20M-42 22L-14 20-26 34Z',
  D: 'M-46 24C-30 6 30 6 46 24M-38 12L-30-16-14 4 0-32 14 4 30-16 38 12',
  R: 'M-46 28H46M-44 18L-50-22-24 0 0-36 24 0 50-22 44 18Z',
}
function FigureNeon({ v, c }: { v: string; c: Enseigne }) {
  const k = TEINTES[c].clair
  const moitie = (
    <g>
      <g transform="translate(125 92)" fill="none" stroke={k} strokeLinejoin="round" strokeLinecap="round">
        <path d={COIFFE[v]} strokeWidth="13" opacity="0.2" />
        <path d={COIFFE[v]} strokeWidth="4.5" />
      </g>
      <Pip c={c} x={125} y={144} s={0.4} neon />
    </g>
  )
  return (
    <>
      <rect x="54" y="48" width="142" height="254" rx="10" fill={k} fillOpacity="0.07" stroke={k} strokeOpacity="0.45" strokeWidth="2" />
      <Coins>{moitie}</Coins>
      <path d="M60 212L190 138" stroke={k} strokeWidth="3" opacity="0.7" />
    </>
  )
}

// ───────────── Card Rush ─────────────

const MiniCarte = ({ x, y, r = 0, f }: { x: number; y: number; r?: number; f: string }) => <rect x={-21} y={-30} width="42" height="60" rx="7" transform={`translate(${x} ${y}) rotate(${r})`} fill={f} stroke="#fff" strokeWidth="5" />

function Symbole({ v }: { v: string }) {
  const trait = { fill: 'none', stroke: '#fff', strokeWidth: 15, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  if (v === '+2')
    return (
      <>
        <MiniCarte x={-15} y={12} r={-12} f="#00000030" />
        <MiniCarte x={17} y={-10} r={8} f="#ffffff40" />
      </>
    )
  if (v === '+4') return (['bleu', 'vert', 'jaune', 'rouge'] as const).map((c, i) => <MiniCarte key={c} x={-39 + i * 26} y={Math.abs(i - 1.5) * 8 - 6} r={-21 + i * 14} f={TEINTES[c].fond} />)
  if (v === 'inverse') return <path d="M-38-6C-34-34 6-46 28-22M30-46V-20H4M38 6C34 34-6 46-28 22M-30 46V20H-4" {...trait} />
  if (v === 'passe') return <path d="M-42 0A42 42 0 1 0 42 0 42 42 0 1 0-42 0M-29 29L29-29" {...trait} />
  return null
}

function FaceRush({ v, c }: { v: string; c: Teinte | null }) {
  const { fond, clair } = c ? TEINTES[c] : { fond: '#1b1130', clair: '#3b2a63' }
  const signe = v === 'inverse' || v === 'passe'
  return (
    <>
      <rect width="250" height="350" rx="20" fill="#fff" />
      <rect x="11" y="11" width="228" height="328" rx="13" fill={fond} />
      {/* Bandes de vitesse : le motif de Card Rush */}
      <g style={{ clipPath: 'inset(11px round 13px)' }}>
        {c ? (
          <>
            <path d="M-10 262L260 92V20L-10 190Z" fill={clair} opacity="0.55" />
            <path d="M-10 290L260 120V108L-10 278ZM-10 312L260 142V136L-10 306Z" fill={clair} opacity="0.55" />
          </>
        ) : (
          (['rouge', 'jaune', 'vert', 'bleu'] as const).map((t, i) => <path key={t} d={`M-10 ${210 + i * 32}L260 ${40 + i * 32}V${72 + i * 32}L-10 ${242 + i * 32}Z`} fill={TEINTES[t].fond} />)
        )}
      </g>
      <Coins>
        {signe ? (
          <g transform="translate(40 44) scale(0.36)">
            <Symbole v={v} />
          </g>
        ) : v === 'joker' ? (
          <path d="M40 24L45 38 60 39 48 48 53 63 40 54 27 63 32 48 20 39 35 38Z" fill="#fff" />
        ) : (
          <text x="40" y="60" textAnchor="middle" fontSize="42" fill="#fff" className={styles.rush}>
            {v}
          </text>
        )}
      </Coins>
      <g transform="translate(125 175)">
        {v === 'joker' ? (
          <path d="M0-78L22-28 76-23 35 13 48 66 0 38-48 66-35 13-76-23-22-28Z" fill="#fff" stroke="#1b1130" strokeWidth="9" strokeLinejoin="round" />
        ) : signe || v.startsWith('+') ? (
          <g transform="scale(1.45)">
            <Symbole v={v} />
          </g>
        ) : (
          <>
            <text x="7" y="68" textAnchor="middle" fontSize="184" fill="#00000055" className={styles.rush}>
              {v}
            </text>
            <text x="-2" y="61" textAnchor="middle" fontSize="184" fill="#fff" className={styles.rush}>
              {v}
            </text>
            {/* 6 et 9 se ressemblent à l'envers */}
            {(v === '6' || v === '9') && <rect x="-42" y="76" width="80" height="9" rx="4" fill="#fff" />}
          </>
        )}
      </g>
    </>
  )
}

const RUSH = new Set<string | null>(['rouge', 'jaune', 'vert', 'bleu', null])
export type Dos = Paquet | 'rush'

/** Une carte, face ou dos. Prend la largeur de son parent (format 5:7). */
export const Carte = memo(function Carte({ carte, paquet = 'classique', dos, className = '' }: { carte?: Donnee | null; paquet?: Paquet; dos?: Dos; className?: string }) {
  if (!carte || dos) return <img className={`${styles.carte} ${className}`} src={`/cartes/dos/${dos ?? paquet}.webp`} alt="" draggable={false} />
  return (
    <svg className={`${styles.carte} ${className}`} viewBox="0 0 250 350" aria-hidden>
      {RUSH.has(carte.c) ? <FaceRush v={carte.v} c={carte.c} /> : <Face52 v={carte.v} c={carte.c as Enseigne} paquet={paquet} />}
    </svg>
  )
})
