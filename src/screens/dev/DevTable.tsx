/**
 * Outil de développement : une table de cartes entre bots, sans serveur (/dev/table?jeu=huit|rush|kems&n=4&paquet=neon&fin=1).
 * Boutons du bas : chaque réaction sur un joueur. `?reac=encaisse&qui=1` la déclenche au chargement. `?tetes=larmes` : l'effet sur les
 * neuf mascottes. La partie en cours est dans `window.__cartes`.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { EFFETS, Tete, type Effet } from '../../components/cartes/Tete'
import { PLAYER_PRESETS } from '../../game/config'
import { depart } from '../../game/cartes/equipes'
import { DEFAULT_CARTES_SETTINGS, GESTES, type CartesResult, type Geste, type JeuCartes, type Paquet } from '../../game/cartes/types'
import { AVATAR_IDS } from '../../game/quiz/types'
import { TvCartes } from '../tv/cartes/TvCartes'
import { TvCartesPodium } from '../tv/cartes/TvCartesPodium'
import { MOMENTS, type Moment } from '../tv/cartes/reactions'
import { salleFictive } from './salle'

const NOMS = ['Awa', 'Bakary', 'Chloé', 'Driss', 'Emma', 'Farid']

/** `?tetes=0` ou `1` : la moitié des effets, une colonne chacun, une ligne par mascotte. */
function Planche({ moitie }: { moitie: number }) {
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(8, 92px)', gap: '74px 138px', placeContent: 'center', background: '#1c1440', overflow: 'hidden' }}>
      {AVATAR_IDS.flatMap((a) => EFFETS.slice(moitie * 8, moitie * 8 + 8).map((e) => <Tete key={a + e} avatar={a} effet={e} />))}
    </div>
  )
}

function Tetes({ quoi }: { quoi: string }) {
  if (quoi === '0' || quoi === '1') return <Planche moitie={Number(quoi)} />
  const geste = (GESTES as readonly string[]).includes(quoi)
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(3, 150px)', gap: '110px 170px', placeContent: 'center', background: '#1c1440' }}>
      {AVATAR_IDS.map((a) => (
        <Tete key={a} avatar={a} effet={geste ? null : (quoi as Effet)} geste={geste ? (quoi as Geste) : null} />
      ))}
    </div>
  )
}

/** `&podium=1` : la fin de partie tout de suite, avec des chiffres inventés. */
const podiumFictif = (jeu: JeuCartes, n: number): CartesResult => ({
  jeu,
  ranking: Array.from({ length: n }, (_, slot) => {
    const equipe = slot < 2 ? 'A' : 'B'
    return { slot, name: NOMS[slot], color: PLAYER_PRESETS[slot].color, avatar: AVATAR_IDS[slot], bot: slot > 1 ? 'normal' : undefined, rank: jeu === 'kems' ? (slot < 2 ? 1 : 2) : slot + 1, equipe, gagnees: Math.max(0, 3 - slot), points: jeu === 'kems' ? (slot < 2 ? 3 : 1) : 120 - slot * 30, posees: 24 - slot * 3, piochees: 6 + slot * 4, donnees: 8 - slot, annonces: slot < 2 ? 2 : 0 }
  }),
  titles: [
    { label: 'Sans pitié', slot: 0 },
    { label: 'Aimant à cartes', slot: 1 },
  ],
})

export function DevTable() {
  const q = new URLSearchParams(location.search)
  const jeu = (q.get('jeu') ?? 'huit') as JeuCartes
  const n = jeu === 'kems' ? 4 : Number(q.get('n') ?? 4)
  const [fin, setFin] = useState<CartesResult | null>(() => (q.has('podium') ? podiumFictif(jeu, n) : null))
  const room = useMemo(() => {
    const roster = Array.from({ length: n }, (_, slot) => ({ slot, name: NOMS[slot], color: PLAYER_PRESETS[slot].color, bot: 'normal' as const }))
    return salleFictive({ mode: 'cartes', roster, cartes: { ...DEFAULT_CARTES_SETTINGS, jeu, paquet: (q.get('paquet') ?? 'classique') as Paquet, ...(q.get('fin') === '1' ? { rushFin: 1, huitFin: 1 } : {}) } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const picks = useMemo(() => depart(room.roster), [room])
  const reagir = useRef<((i: number, m: Moment) => void) | null>(null)
  const declenche = useCallback((f: (i: number, m: Moment) => void) => {
    reagir.current = f
    const u = new URLSearchParams(location.search)
    const r = u.get('reac') as Moment | null
    if (r) window.setInterval(() => f(Number(u.get('qui') ?? 0), r), MOMENTS[r].duree + 400)
  }, [])
  if (q.has('tetes')) return <Tetes quoi={q.get('tetes') || EFFETS[0]} />
  if (fin) return <TvCartesPodium view={{ ...room, stage: 'podium', cartesResult: fin }} />
  return (
    <>
      <TvCartes room={room} roster={room.roster} picks={picks} onOver={setFin} declenche={declenche} />
      {!q.has('nu') && (
        <div style={{ position: 'fixed', left: 8, bottom: 4, zIndex: 99, display: 'flex', gap: 4 }}>
          {(Object.keys(MOMENTS) as Moment[]).map((m) => (
            <button key={m} type="button" onClick={() => reagir.current?.(Math.floor(Math.random() * n), m)}>
              {m}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
