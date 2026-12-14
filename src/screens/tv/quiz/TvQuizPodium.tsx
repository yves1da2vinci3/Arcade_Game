import { useEffect } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import type { QuizBed, QuizResultEntry } from '../../../game/quiz/types'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import styles from './TvQuiz.module.css'

/** Ordre d'affichage des marches : 2e, 1er, 3e. */
const STEP_ORDER = [1, 0, 2]

function Step({ e }: { e: QuizResultEntry }) {
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`] ?? ''}`} style={{ ['--c' as string]: e.color }}>
      <div className={styles.stepAvatar}>
        <img src={avatarOf(e.avatar).src} alt="" />
        {e.rank === 1 && <Crown className={styles.stepCrown} size={60} fill="currentColor" />}
      </div>
      <div className={styles.stepName}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.stepScore}>{e.score.toLocaleString('fr-FR')}</div>
      <div className={styles.stepBlock}>{e.rank}</div>
    </div>
  )
}

const pct = (e: QuizResultEntry) => (e.total ? Math.round((e.good / e.total) * 100) : 0)

/** Podium du quiz : classement, titres, stats. La partie ne repart pas toute seule. */
export function TvQuizPodium({ view, bed }: { view: RoomView; bed: QuizBed }) {
  const r = view.quizResult
  useEffect(() => {
    music.quiz(bed, 'podium')
  }, [bed])

  const host = view.slots.find((s) => s?.host)
  const ranking = r?.ranking ?? []
  const top = STEP_ORDER.map((k) => ranking[k]).filter(Boolean)
  const byslot = (slot: number) => ranking.find((e) => e.slot === slot)

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Trophy size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Quiz Éclair • Fin de partie</div>
              <h1 className={styles.title}>{ranking[0] ? `${ranking[0].name} gagne le quiz !` : 'Podium'}</h1>
            </div>
          </div>
          <SoundToggle inline />
        </header>

        <main className={styles.podMain}>
          <section className={styles.podium}>
            {top.map((e) => (
              <Step key={e.slot} e={e} />
            ))}
          </section>

          <aside className={styles.podSide}>
            {r && r.titles.length > 0 && (
              <div className={styles.titles}>
                {r.titles.map((t) => {
                  const e = byslot(t.slot)
                  return (
                    <div key={`${t.label}-${t.slot}`} className={styles.titleRow} style={{ ['--c' as string]: e?.color ?? '#b18cff' }}>
                      <Medal size={22} />
                      <span>{t.label}</span>
                      <strong>{e?.name}</strong>
                    </div>
                  )
                })}
              </div>
            )}
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Joueur</th>
                  <th>Score</th>
                  <th>Bonnes</th>
                  <th>Réussite</th>
                  <th>Temps moy.</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((e) => (
                  <tr key={e.slot} style={{ ['--c' as string]: e.color }}>
                    <td className={styles.tdRank}>{e.rank}</td>
                    <td className={styles.tdName}>
                      <img src={avatarOf(e.avatar).src} alt="" />
                      {e.name}
                      {e.bot && <small> BOT</small>}
                    </td>
                    <td>{e.score.toLocaleString('fr-FR')}</td>
                    <td>
                      {e.good} / {e.total}
                    </td>
                    <td>{pct(e)} %</td>
                    <td>{e.avgTime ? `${e.avgTime.toFixed(1)} s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </aside>
        </main>

        <footer className={styles.footer}>
          {host ? (
            <>
              <Crown size={26} /> {host.name} choisit sur son téléphone : <b>Rejouer</b> ou <b>Retour au salon</b>
            </>
          ) : (
            'En attente de l’hôte…'
          )}
        </footer>
      </ScaledStage>
    </div>
  )
}
