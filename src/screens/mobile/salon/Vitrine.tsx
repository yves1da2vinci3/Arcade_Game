import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Check, Shuffle } from 'lucide-react'
import { BallSwatch } from '../../../components/BallSwatch'
import { arenaChoices, arenaPickMsg, arenaPickOf } from '../../../game/arenaCatalog'
import { BALLS } from '../../../game/dodge/balls'
import { BALL_IDS } from '../../../game/dodge/types'
import { JEU_INFO, PAQUET_INFO } from '../../../game/cartes/textes'
import { CARTES_CHOIX, type JeuCartes } from '../../../game/cartes/types'
import { THEMES } from '../../../game/quiz/catalog'
import { CUSTOM_THEME_MAX } from '../../../game/quiz/types'
import { MAP_INFO } from '../../../game/relais/textes'
import { RELAIS_MAPS } from '../../../game/relais/types'
import { send, type RoomView } from '../../../net/bus'
import { Carrousel, Points } from './Carrousel'
import styles from './Salon.module.css'

/** Réglages qui se choisissent en image, un écran chacun. */
export type VitrineId = 'arene' | 'map' | 'balle' | 'theme' | 'jeu' | 'paquet'

interface Choix {
  id: string
  nom: string
  texte?: string
  accent: string
  image?: string | null
  visuel?: ReactNode
}

const LISTES: Record<VitrineId, { titre: string; choix: (v: RoomView) => Choix[]; pris: (v: RoomView) => string; prend: (v: RoomView, id: string) => void }> = {
  arene: {
    titre: 'Arène',
    choix: (v) => arenaChoices(v.mode).map((c) => ({ id: c.pick, nom: c.name, texte: c.tagline, accent: c.accent, image: c.image })),
    pris: arenaPickOf,
    prend: (v, id) => {
      const msg = arenaPickMsg(v.mode, id)
      if (msg) send(msg)
    },
  },
  map: {
    titre: 'Map',
    choix: () => [
      ...RELAIS_MAPS.map((m) => ({ id: m, nom: MAP_INFO[m].name, accent: '#ff8a3d', image: MAP_INFO[m].image })),
      { id: 'surprise', nom: 'Surprise', texte: 'Une map tirée au sort à chaque partie', accent: '#ff8a3d', image: null },
    ],
    pris: (v) => v.relais.map,
    prend: (_, id) => send({ t: 'relais:settings', s: { map: id as RoomView['relais']['map'] } }),
  },
  balle: {
    titre: 'Balle',
    choix: () => BALL_IDS.map((id) => ({ id, nom: BALLS[id].name, texte: `${BALLS[id].tagline} · ${BALLS[id].effect}`, accent: id === 'classic' ? '#ff9a2e' : BALLS[id].accent, visuel: <BallSwatch id={id} size={132} /> })),
    pris: (v) => v.dodge.ball,
    prend: (_, id) => send({ t: 'dodge:settings', s: { ball: id as RoomView['dodge']['ball'] } }),
  },
  jeu: {
    titre: 'Jeu',
    choix: () => (Object.keys(JEU_INFO) as JeuCartes[]).map((id) => ({ id, nom: JEU_INFO[id].nom, texte: `${JEU_INFO[id].joueurs} · ${JEU_INFO[id].texte}`, accent: JEU_INFO[id].accent, image: JEU_INFO[id].image })),
    pris: (v) => v.cartes.jeu,
    prend: (_, id) => send({ t: 'cartes:settings', s: { jeu: id as JeuCartes } }),
  },
  paquet: {
    titre: 'Paquet',
    choix: () => CARTES_CHOIX.paquet.map((id) => ({ id, nom: PAQUET_INFO[id].nom, texte: PAQUET_INFO[id].texte, accent: '#ffc94d', image: `/cartes/jeux/${id}.webp` })),
    pris: (v) => v.cartes.paquet,
    prend: (_, id) => send({ t: 'cartes:settings', s: { paquet: id as RoomView['cartes']['paquet'] } }),
  },
  theme: {
    titre: 'Thème',
    choix: () => THEMES.map((t) => ({ id: t.id, nom: t.name, accent: t.accent, image: t.src })),
    pris: (v) => v.quiz.theme,
    prend: (_, id) => send({ t: 'quiz:settings', s: { theme: id as RoomView['quiz']['theme'] } }),
  },
}

const debout = window.matchMedia('(orientation: portrait)')
const useDebout = () =>
  useSyncExternalStore(
    (f) => {
      debout.addEventListener('change', f)
      return () => debout.removeEventListener('change', f)
    },
    () => debout.matches,
  )

/** Écran d'un réglage en image : une grande carte, on glisse, le choix est pris dès que la carte s'arrête. */
export function Vitrine({ id, view, onFerme }: { id: VitrineId; view: RoomView; onFerme: () => void }) {
  const l = LISTES[id]
  const choix = useMemo(() => l.choix(view), [l, view.mode]) // eslint-disable-line react-hooks/exhaustive-deps
  const pris = Math.max(0, choix.findIndex((c) => c.id === l.pris(view)))
  const [vu, setVu] = useState(pris)
  const c = choix[vu] ?? choix[0]
  const portrait = useDebout()
  // Texte gardé ici pendant la frappe : l'écho de la salle, en retard, effacerait des lettres
  const [libre, setLibre] = useState(view.quiz.customTheme)
  return (
    <div className={styles.vitrine} style={{ ['--a' as string]: c.accent }} role="dialog" aria-label={l.titre}>
      <header className={styles.haut}>
        <h2>{l.titre}</h2>
        <button type="button" className={styles.ok} onClick={onFerme}>
          <Check size={20} strokeWidth={3} /> OK
        </button>
      </header>
      {id === 'theme' && c.id === 'custom' && (
        <input
          className={styles.libre}
          type="text"
          aria-label="Votre thème"
          maxLength={CUSTOM_THEME_MAX}
          placeholder="Ex. années 90, Marvel, cuisine…"
          value={libre}
          onChange={(e) => {
            const customTheme = e.target.value.slice(0, CUSTOM_THEME_MAX)
            setLibre(customTheme)
            send({ t: 'quiz:settings', s: { theme: 'custom', customTheme } })
          }}
        />
      )}
      <Carrousel
        nom={l.titre}
        items={choix}
        cle={(x) => x.id}
        index={pris}
        format={id === 'balle' ? 1 : portrait ? 1.05 : 1.5}
        ecart={0.86}
        onVu={setVu}
        onChoix={(i) => l.prend(view, choix[i].id)}
        rendre={(x, i) => {
          const loin = Math.min(Math.abs(i - vu), choix.length - Math.abs(i - vu))
          return (
            <div className={styles.tableau} style={{ ['--a' as string]: x.accent }}>
              {/* Images des seules cartes proches : les thèmes pèsent lourd */}
              {loin <= 2 && (x.visuel ?? (x.image ? <img src={x.image} alt="" draggable={false} /> : <Shuffle size={72} />))}
              <b data-vu={i === vu || undefined}>{x.nom}</b>
            </div>
          )
        }}
      />
      <footer className={styles.legende}>
        <p aria-live="polite">{c.texte ?? (c.id === 'custom' ? 'Écrivez votre thème : les questions sont créées pour vous' : ' ')}</p>
        <Points n={choix.length} i={vu} />
      </footer>
    </div>
  )
}
