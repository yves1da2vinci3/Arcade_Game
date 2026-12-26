import type { CSSProperties, ReactNode } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { ScaledStage } from '../../../components/ScaledStage'
import { TvHeader } from './TvHeader'
import ecran from './Ecran.module.css'
import styles from './TvPodium.module.css'

type Css = Record<string, string>
interface Titre {
  label: string
  slot: number
}
interface Joueur {
  slot: number
  name: string
  color: string
  bot?: string | boolean
}
/** Joueur classé. `rank` commence à 1. */
interface Classe extends Joueur {
  rank: number
}

/** Cadre des podiums : fond, en-tête, contenu, et la suite, que l'hôte choisit sur son téléphone. */
export function TvPodiumCadre({ view, css = styles, className = ecran.root, dots, canvas, kicker, title, suite, children }: { view: RoomView; css?: Css; className?: string; dots?: string; canvas?: ReactNode; kicker: string; title: string; suite?: string; children: ReactNode }) {
  const host = view.slots.find((s) => s?.host)
  return (
    <div className={className}>
      {dots && <div className={dots} />}
      {canvas}
      <ScaledStage className={css.stage}>
        <TvHeader icon={<Trophy size={36} />} kicker={kicker} title={title} />
        {children}
        <footer className={css.footer}>
          {host ? (
            <>
              <Crown size={26} /> {host.name} choisit sur son téléphone : {suite ? <b>{suite}</b> : <b>Rejouer</b>} ou <b>Retour au salon</b>
            </>
          ) : (
            'En attente de l’hôte…'
          )}
        </footer>
      </ScaledStage>
    </div>
  )
}

/** Titres de la partie (« Increvable »…), chacun à la couleur du joueur qui l'a gagné. */
export function TvPodiumTitres({ titles, players, color, css = styles }: { titles: Titre[]; players: Joueur[]; color: string; css?: Css }) {
  if (!titles.length) return null
  return (
    <div className={css.titles}>
      {titles.map((t) => {
        const e = players.find((p) => p.slot === t.slot)
        return (
          <div key={`${t.label}-${t.slot}`} className={css.titleRow} style={{ ['--c' as string]: e?.color ?? color }}>
            <Medal size={22} />
            <span>{t.label}</span>
            <strong>{e?.name}</strong>
          </div>
        )
      })}
    </div>
  )
}

/** Marche du podium : portrait, nom, perso, rang et manches gagnées. */
export function TvMarche({ e, accent, sub, dots, portrait }: { e: Classe; accent: string; sub: string; dots: { total: number; on: number }; portrait: ReactNode }) {
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`] ?? ''}`} style={{ ['--c' as string]: e.color, ['--a' as string]: accent }}>
      <div className={styles.stepPortrait}>
        {portrait}
        {e.rank === 1 && <Crown className={styles.stepCrown} size={60} fill="currentColor" />}
      </div>
      <div className={styles.stepName}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.stepSub}>{sub}</div>
      <div className={styles.stepBlock}>
        <b>{e.rank}</b>
        <span className={styles.winDots}>
          {Array.from({ length: dots.total }, (_, k) => (
            <i key={k} className={k < dots.on ? styles.winOn : undefined} />
          ))}
        </span>
      </div>
    </div>
  )
}
/** Classe du portrait d'une marche. */
export const marchePortrait = styles.stepImg

/** Ordre d'affichage des marches : 2e, 1er, 3e. */
const STEP_ORDER = [1, 0, 2]

interface Props<E extends Classe> {
  view: RoomView
  result: { ranking: E[]; titles: Titre[] } | null
  css?: Css
  className?: string
  dots?: string
  canvas?: ReactNode
  kicker: string
  /** Pied de page, à la place de « Rejouer » (jeux de cartes : un autre jeu est choisi). */
  suite?: string
  /** Fin de la phrase du titre : « Awa remporte la partie ! ». */
  wins: string
  /** Couleur d'un titre sans joueur connu. */
  color: string
  step: (e: E) => ReactNode
  /** Devant le nom dans le tableau (par défaut, une pastille à la couleur du joueur). */
  mark?: (e: E) => ReactNode
  /** Après le nom dans le tableau. */
  note: (e: E) => ReactNode
  /** Colonnes de chiffres : intitulé et valeur. */
  columns: [string, (e: E) => ReactNode][]
}

/** Podium d'un jeu à classement : trois marches, titres et tableau. La partie ne repart pas toute seule. */
export function TvPodiumClassement<E extends Classe>({ result, css = styles, wins, color, step, mark, note, columns, ...cadre }: Props<E>) {
  const ranking = result?.ranking ?? []
  const top = STEP_ORDER.map((k) => ranking[k]).filter(Boolean)
  return (
    <TvPodiumCadre {...cadre} css={css} title={ranking[0] ? `${ranking[0].name} ${wins}` : 'Podium'}>
      <main className={css.podMain}>
        <section className={css.podium}>{top.map(step)}</section>
        <aside className={css.podSide}>
          <TvPodiumTitres titles={result?.titles ?? []} players={ranking} color={color} css={css} />
          <table className={css.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Joueur</th>
                {columns.map(([label]) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ranking.map((e) => (
                <tr key={e.slot} style={{ ['--c' as string]: e.color } as CSSProperties}>
                  <td className={css.tdRank}>{e.rank}</td>
                  <td className={css.tdName}>
                    {mark ? mark(e) : <i />}
                    {e.name}
                    {note(e)}
                  </td>
                  {columns.map(([label, value]) => (
                    <td key={label}>{value(e)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </aside>
      </main>
    </TvPodiumCadre>
  )
}
