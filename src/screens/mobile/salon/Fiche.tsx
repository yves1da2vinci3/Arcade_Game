import type { ReactNode } from 'react'
import { Bot, ChevronRight, Dumbbell, Hourglass, ListChecks, Music, Shuffle, Timer } from 'lucide-react'
import { BallSwatch } from '../../../components/BallSwatch'
import { arenaChoiceOf } from '../../../game/arenaCatalog'
import { BOT_LEVELS } from '../../../game/config'
import { ballOf } from '../../../game/dodge/balls'
import { finDe, JEU_INFO, PAQUET_INFO } from '../../../game/cartes/textes'
import { hasArenas } from '../../../game/games'
import { themeOf } from '../../../game/quiz/catalog'
import { QUIZ_BED_INFO } from '../../../game/quiz/types'
import { MAP_INFO } from '../../../game/relais/textes'
import type { RoomView } from '../../../net/bus'
import { REGLES } from './reglesCartes'
import type { FeuilleId } from './Feuille'
import type { VitrineId } from './Vitrine'
import styles from './Salon.module.css'

export type ReglageId = VitrineId | FeuilleId

interface Ligne {
  id: ReglageId
  nom: string
  valeur: string
  /** Forme courte, pour le résumé d'une ligne sous la carte. */
  court?: string
  image?: string
  icone?: ReactNode
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** Réglages du jeu en cours, dans l'ordre où on les choisit : une ligne de la fiche chacun. */
function lignesDe(view: RoomView, bots: number): Ligne[] {
  const l: Ligne[] = []
  if (hasArenas(view.mode)) {
    const c = arenaChoiceOf(view)
    l.push({ id: 'arene', nom: 'Arène', valeur: c?.name ?? 'Aléatoire', court: !c?.image ? 'Arène aléatoire' : c.name, image: c?.image ?? undefined, icone: <Shuffle size={26} /> })
  }
  if (view.mode === 'dodge') l.push({ id: 'balle', nom: 'Balle', valeur: ballOf(view.dodge.ball).name, court: `Balle ${ballOf(view.dodge.ball).name.toLowerCase()}`, icone: <BallSwatch id={view.dodge.ball} size={40} /> })
  if (view.mode === 'quiz') {
    const q = view.quiz
    const t = themeOf(q.theme)
    const nom = q.theme === 'custom' && q.customTheme.trim() ? q.customTheme.trim() : t.name
    l.push({ id: 'theme', nom: 'Thème', valeur: nom, image: t.src })
    l.push({ id: 'format', nom: 'Questions', valeur: `${q.count} · ${q.duration}\u00a0s${q.specials ? ' · spéciale' : ''}`, court: `${q.count} questions`, icone: <ListChecks size={26} /> })
    l.push({ id: 'ambiance', nom: 'Ambiance', valeur: QUIZ_BED_INFO.find((b) => b.id === q.bed)?.name ?? '', icone: <Music size={26} /> })
  }
  if (view.mode === 'cartes') {
    const c = view.cartes
    const kems = c.jeu === 'kems'
    const oui = REGLES[c.jeu].filter((r) => r.on(c)).length
    l.push({ id: 'jeu', nom: 'Jeu', valeur: JEU_INFO[c.jeu].nom, image: JEU_INFO[c.jeu].image })
    l.push({ id: 'regles', nom: 'Règles', valeur: oui ? `${pluriel(oui, 'option')} sur ${REGLES[c.jeu].length}` : 'Sans option', icone: <ListChecks size={26} /> })
    l.push({ id: 'partie', nom: 'Partie', valeur: `${finDe(c)} · ${kems ? (c.kemsRythme ? `${c.kemsRythme}\u00a0s` : 'rythme libre') : `${c.tour}\u00a0s`}`, court: finDe(c), icone: <Timer size={26} /> })
    if (c.jeu !== 'rush') l.push({ id: 'paquet', nom: 'Paquet', valeur: PAQUET_INFO[c.paquet].nom, image: `/cartes/jeux/${c.paquet}.webp` })
    // Kem's : les bots complètent les équipes tout seuls
    if (kems) return l
  }
  if (view.mode === 'relais') {
    const m = view.relais.map
    l.push({ id: 'map', nom: 'Map', valeur: m === 'surprise' ? 'Surprise' : MAP_INFO[m].name, court: m === 'surprise' ? 'Map surprise' : undefined, image: m === 'surprise' ? undefined : MAP_INFO[m].image, icone: <Shuffle size={26} /> })
    l.push({ id: 'longueur', nom: 'Longueur', valeur: `${view.relais.niveau} sections`, icone: <Hourglass size={26} /> })
  } else l.push({ id: 'bots', nom: 'Bots', valeur: bots ? `${pluriel(bots, 'bot')} · ${BOT_LEVELS[view.bots.level].label}` : 'Aucun', court: bots ? pluriel(bots, 'bot') : 'Sans bot', icone: <Bot size={26} /> })
  return l
}

/** « Plage · Balle éclair · 2 bots » */
export const resumeDe = (view: RoomView, bots: number) =>
  lignesDe(view, bots)
    .filter((l) => l.id !== 'ambiance' && l.id !== 'regles' && l.id !== 'paquet')
    .map((l) => l.court ?? l.valeur)

/** Lignes de la fiche : une par réglage, avec le choix en cours. Boxe : l'entraînement en plus. */
export function Lignes({ view, bots, onOuvre, onEntrainement, note }: { view: RoomView; bots: number; onOuvre: (id: ReglageId) => void; onEntrainement: () => void; note?: string }) {
  return (
    <div className={styles.lignes}>
      {lignesDe(view, bots).map((l) => (
        <button key={l.id} type="button" className={styles.ligne} onClick={() => onOuvre(l.id)}>
          <span className={styles.vignette}>{l.image ? <img src={l.image} alt="" /> : l.icone}</span>
          <span className={styles.valeur}>
            <small>{l.nom}</small>
            <b>{l.valeur}</b>
          </span>
          <ChevronRight size={22} />
        </button>
      ))}
      {view.mode === 'boxe' && (
        <button type="button" className={styles.ligne} onClick={onEntrainement}>
          <span className={styles.vignette}>
            <Dumbbell size={26} />
          </span>
          <span className={styles.valeur}>
            <small>Contre le pantin, sans manches</small>
            <b>Entraînement</b>
          </span>
          <ChevronRight size={22} />
        </button>
      )}
      {note && <p className={styles.note}>{note}</p>}
    </div>
  )
}
