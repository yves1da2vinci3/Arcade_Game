import { useEffect } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import type { ChaseResultEntry } from '../../../game/chase/types'
import { ChasePortrait3D, ChasePortraitCanvas } from '../../../three/chase/ChasePortrait3D'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import styles from '../dodge/TvDodgeScreens.module.css'

/** Ordre d'affichage des marches : 2e, 1er, 3e. */
const STEP_ORDER = [1, 0, 2]

const fmtTime = (t: number | null) => (t === null ? '—' : `${t.toFixed(2)} s`)

function Step({ e }: { e: ChaseResultEntry }) {
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`] ?? ''}`} style={{ ['--c' as string]: e.color, ['--a' as string]: chaseCharOf(e.char).accent }}>
      <div className={styles.stepPortrait}>
        <ChasePortrait3D id={e.char} className={styles.stepImg} seed={e.slot} mood={e.rank === 1 ? 'win' : 'rest'} />
        {e.rank === 1 && <Crown className={styles.stepCrown} size={60} fill="currentColor" />}
      </div>
      <div className={styles.stepName}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.stepSub}>{chaseCharOf(e.char).name}</div>
      <div className={styles.stepBlock}>
        <b>{e.rank}</b>
        <span className={styles.winDots}>
          {Array.from({ length: Math.max(1, e.matchWins) }, (_, k) => (
            <i key={k} className={k < e.matchWins ? styles.winOn : undefined} />
          ))}
        </span>
      </div>
    </div>
  )
}

/** Podium de Chat & Souris : classement du tournoi (ou du duel), titres, stats. La partie ne repart pas toute seule. */
export function TvChasePodium({ view }: { view: RoomView }) {
  const r = view.chaseResult
  useEffect(() => {
    music.play('victory')
  }, [])

  const host = view.slots.find((s) => s?.host)
  const ranking = r?.ranking ?? []
  const top = STEP_ORDER.map((k) => ranking[k]).filter(Boolean)
  const byslot = (slot: number) => ranking.find((e) => e.slot === slot)

  return (
    <div className={styles.root}>
      <div className={styles.bgDots} />
      <ChasePortraitCanvas />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Trophy size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Chat &amp; Souris • Fin de partie</div>
              <h1 className={styles.title}>{ranking[0] ? `${ranking[0].name} remporte la partie !` : 'Podium'}</h1>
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
                    <div key={`${t.label}-${t.slot}`} className={styles.titleRow} style={{ ['--c' as string]: e?.color ?? '#FF2A4B' }}>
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
                  <th>Duels</th>
                  <th>Points</th>
                  <th>Captures</th>
                  <th>Évasions</th>
                  <th>Capture éclair</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((e) => (
                  <tr key={e.slot} style={{ ['--c' as string]: e.color }}>
                    <td className={styles.tdRank}>{e.rank}</td>
                    <td className={styles.tdName}>
                      <i />
                      {e.name}
                      <small> · {chaseCharOf(e.char).name}</small>
                    </td>
                    <td>{e.matchWins}</td>
                    <td>{e.points}</td>
                    <td>{e.captures}</td>
                    <td>{e.escapes}</td>
                    <td>{fmtTime(e.bestCapture)}</td>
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
