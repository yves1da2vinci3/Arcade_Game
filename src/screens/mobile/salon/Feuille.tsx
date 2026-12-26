import { useEffect, useState, type ReactNode } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import { BOT_LEVELS, type BotLevel } from '../../../game/config'
import { QUIZ_BED_INFO, QUIZ_COUNTS, QUIZ_DURATIONS, type QuizSettings } from '../../../game/quiz/types'
import { CARTES_CHOIX, type CartesSettings } from '../../../game/cartes/types'
import { RELAIS_NIVEAUX } from '../../../game/relais/types'
import { send, type RoomView } from '../../../net/bus'
import { vibrate } from '../useController'
import { REGLES } from './reglesCartes'
import styles from './Salon.module.css'

/** Réglages courts : une feuille qui monte du bas, quelques grosses touches. */
export type FeuilleId = 'bots' | 'format' | 'ambiance' | 'longueur' | 'regles' | 'partie'

const TITRES: Record<FeuilleId, string> = { bots: 'Bots', format: 'Questions', ambiance: 'Ambiance', longueur: 'Longueur', regles: 'Options', partie: 'Partie' }
const NIVEAUX = Object.keys(BOT_LEVELS) as BotLevel[]
const LONGUEURS: Record<number, string> = { 5: 'Courte', 7: 'Moyenne', 9: 'Longue' }

function Touches<T extends string | number>({ nom, choix, pris, texte, onPrend, sous }: { nom?: string; choix: readonly T[]; pris: T; texte: (t: T) => string; onPrend: (t: T) => void; sous?: (t: T) => string }) {
  return (
    <div role="radiogroup" aria-label={nom}>
      {nom && <div className={styles.nom}>{nom}</div>}
      <div className={styles.touches}>
        {choix.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === pris}
            onClick={() => {
              vibrate(10)
              onPrend(c)
            }}
          >
            {texte(c)}
            {sous && <small>{sous(c)}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Feuille({ id, view, bots, maxBots, onBots, onFerme }: { id: FeuilleId; view: RoomView; bots: number; maxBots: number; onBots: (n: number, l: BotLevel) => void; onFerme: () => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onFerme()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onFerme])
  // Compte affiché sans attendre la salle : des appuis rapides comptent tous
  const [voulu, setVoulu] = useState({ n: bots, l: view.bots.level })
  const n = Math.min(voulu.n, maxBots)
  const regle = (nb: number, l = voulu.l) => {
    setVoulu({ n: nb, l })
    onBots(nb, l)
  }
  const quiz = (s: Partial<QuizSettings>) => send({ t: 'quiz:settings', s })
  const cartes = (s: Partial<CartesSettings>) => send({ t: 'cartes:settings', s })
  const c = view.cartes
  const parManches = (n: number) => (n === 200 ? '200 pts' : String(n))

  let corps: ReactNode
  if (id === 'bots')
    corps = (
      <>
        <div className={styles.compte}>
          <button type="button" onClick={() => regle(n - 1)} disabled={n <= 0} aria-label="Retirer un bot">
            <Minus size={30} strokeWidth={3} />
          </button>
          <b aria-live="polite">{n}</b>
          <button type="button" onClick={() => regle(n + 1)} disabled={n >= maxBots} aria-label="Ajouter un bot">
            <Plus size={30} strokeWidth={3} />
          </button>
        </div>
        <div className={styles.repli} data-off={n === 0 || undefined}>
          <Touches nom="Niveau" choix={NIVEAUX} pris={voulu.l} texte={(l) => BOT_LEVELS[l].label} onPrend={(l) => regle(n, l)} />
        </div>
      </>
    )
  else if (id === 'format')
    corps = (
      <>
        <Touches nom="Nombre de questions" choix={QUIZ_COUNTS} pris={view.quiz.count} texte={String} onPrend={(count) => quiz({ count })} />
        <Touches nom="Temps pour répondre" choix={QUIZ_DURATIONS} pris={view.quiz.duration} texte={(n) => `${n} s`} onPrend={(duration) => quiz({ duration })} />
        <label className={styles.bascule}>
          <span>Question spéciale</span>
          <input type="checkbox" role="switch" checked={view.quiz.specials} onChange={(e) => quiz({ specials: e.target.checked })} />
        </label>
      </>
    )
  else if (id === 'ambiance')
    corps = (
      <>
        <Touches choix={QUIZ_BED_INFO.map((b) => b.id)} pris={view.quiz.bed} texte={(b) => QUIZ_BED_INFO.find((x) => x.id === b)!.name} onPrend={(bed) => quiz({ bed })} />
        <p className={styles.note}>La TV joue la musique choisie.</p>
      </>
    )
  else if (id === 'regles')
    corps = REGLES[c.jeu].map((r) => (
      <label key={r.nom} className={styles.bascule}>
        <span>{r.nom}</span>
        <input
          type="checkbox"
          role="switch"
          checked={r.on(c)}
          onChange={(e) => {
            vibrate(10)
            cartes(r.mettre(e.target.checked))
          }}
        />
      </label>
    ))
  else if (id === 'partie')
    corps =
      c.jeu === 'kems' ? (
        <>
          <Touches nom="Points pour gagner" choix={CARTES_CHOIX.kemsScore} pris={c.kemsScore} texte={String} onPrend={(kemsScore) => cartes({ kemsScore })} />
          <Touches nom="Durée d’une manche" choix={CARTES_CHOIX.kemsRythme} pris={c.kemsRythme} texte={(n) => (n ? `${n} s` : 'Libre')} onPrend={(kemsRythme) => cartes({ kemsRythme })} />
        </>
      ) : (
        <>
          {c.jeu === 'rush' ? (
            <Touches nom="Manches à gagner" choix={[1, 3, 5, 200] as const} pris={c.rushFin} texte={parManches} onPrend={(rushFin) => cartes({ rushFin })} />
          ) : (
            <Touches nom="Manches à gagner" choix={[1, 3, 5] as const} pris={c.huitFin} texte={parManches} onPrend={(huitFin) => cartes({ huitFin })} />
          )}
          <Touches nom="Temps par tour" choix={[15, 20, 30] as const} pris={c.tour} texte={(n) => `${n} s`} onPrend={(tour) => cartes({ tour })} />
        </>
      )
  else
    corps = (
      <>
        <Touches choix={RELAIS_NIVEAUX} pris={view.relais.niveau} texte={String} sous={(n) => LONGUEURS[n]} onPrend={(niveau) => send({ t: 'relais:settings', s: { niveau } })} />
        <p className={styles.note}>Nombre de sections à franchir par équipe.</p>
      </>
    )

  return (
    <div className={styles.voile} onClick={(e) => e.target === e.currentTarget && onFerme()}>
      <section className={styles.feuille} role="dialog" aria-label={TITRES[id]}>
        <header className={styles.haut}>
          <h2>{TITRES[id]}</h2>
          <button type="button" className={styles.ok} onClick={onFerme}>
            <Check size={20} strokeWidth={3} /> OK
          </button>
        </header>
        {corps}
      </section>
    </div>
  )
}
