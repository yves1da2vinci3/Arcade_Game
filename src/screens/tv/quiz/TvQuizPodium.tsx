import { useEffect } from 'react'
import { Bot, Crown } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import type { QuizBed, QuizResultEntry } from '../../../game/quiz/types'
import { music } from '../../../audio/music'
import { TvPodiumClassement } from '../commun/TvPodiumCadre'
import styles from './TvQuiz.module.css'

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

/** Podium du quiz. */
export function TvQuizPodium({ view, bed }: { view: RoomView; bed: QuizBed }) {
  useEffect(() => {
    music.quiz(bed, 'podium')
  }, [bed])
  return (
    <TvPodiumClassement
      view={view}
      result={view.quizResult}
      className={styles.root}
      dots={styles.bgDots}
      kicker="Quiz Éclair • Fin de partie"
      wins="gagne le quiz !"
      color="#b18cff"
      step={(e) => <Step key={e.slot} e={e} />}
      mark={(e) => <img src={avatarOf(e.avatar).src} alt="" />}
      note={(e) => e.bot && <small> BOT</small>}
      columns={[
        ['Score', (e) => e.score.toLocaleString('fr-FR')],
        ['Bonnes', (e) => `${e.good} / ${e.total}`],
        ['Réussite', (e) => `${e.total ? Math.round((e.good / e.total) * 100) : 0} %`],
        ['Temps moy.', (e) => (e.avgTime ? `${e.avgTime.toFixed(1)} s` : '—')],
      ]}
    />
  )
}
