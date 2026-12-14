import { useEffect } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { launcherOf } from '../../../game/dodge/launchers'
import { DODGE } from '../../../game/dodge/config'
import type { BallId, DodgeResultEntry } from '../../../game/dodge/types'
import { LauncherPortrait3D, LauncherPortraitCanvas } from '../../../three/dodge/LauncherPortrait3D'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import styles from './TvDodgeScreens.module.css'

/** Ordre d'affichage des marches : 2e, 1er, 3e. */
const STEP_ORDER = [1, 0, 2]

function Step({ e, ball }: { e: DodgeResultEntry; ball: BallId }) {
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`] ?? ''}`} style={{ ['--c' as string]: e.color, ['--a' as string]: launcherOf(e.launcher).accent }}>
      <div className={styles.stepPortrait}>
        <LauncherPortrait3D id={e.launcher} className={styles.stepImg} iconSize={40} seed={e.slot} mood={e.rank === 1 ? 'win' : 'rest'} ball={ball} />
        {e.rank === 1 && <Crown className={styles.stepCrown} size={60} fill="currentColor" />}
      </div>
      <div className={styles.stepName}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.stepSub}>{launcherOf(e.launcher).name}</div>
      <div className={styles.stepBlock}>
        <b>{e.rank}</b>
        <span className={styles.winDots}>
          {Array.from({ length: DODGE.roundsToWin }, (_, k) => (
            <i key={k} className={k < e.wins ? styles.winOn : undefined} />
          ))}
        </span>
      </div>
    </div>
  )
}

/** Podium de Dodgeball Royale : classement, titres, stats. La partie ne repart pas toute seule. */
export function TvDodgePodium({ view }: { view: RoomView }) {
  const r = view.dodgeResult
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
      <LauncherPortraitCanvas />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Trophy size={36} />
            </div>
            <div>
              <div className={styles.kicker}>Dodgeball Royale • Fin de partie</div>
              <h1 className={styles.title}>{ranking[0] ? `${ranking[0].name} remporte la partie !` : 'Podium'}</h1>
            </div>
          </div>
          <SoundToggle inline />
        </header>

        <main className={styles.podMain}>
          <section className={styles.podium}>
            {top.map((e) => (
              <Step key={e.slot} e={e} ball={view.dodge.ball} />
            ))}
          </section>

          <aside className={styles.podSide}>
            {r && r.titles.length > 0 && (
              <div className={styles.titles}>
                {r.titles.map((t) => {
                  const e = byslot(t.slot)
                  return (
                    <div key={`${t.label}-${t.slot}`} className={styles.titleRow} style={{ ['--c' as string]: e?.color ?? '#3fc8ff' }}>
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
                  <th>Manches</th>
                  <th>Éliminés</th>
                  <th>Touchés</th>
                  <th>Attrapes</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((e) => (
                  <tr key={e.slot} style={{ ['--c' as string]: e.color }}>
                    <td className={styles.tdRank}>{e.rank}</td>
                    <td className={styles.tdName}>
                      <i />
                      {e.name}
                      <small> · {launcherOf(e.launcher).name}</small>
                    </td>
                    <td>{e.wins}</td>
                    <td>{e.outs}</td>
                    <td>
                      {e.hits}
                      <small> / {e.throws}</small>
                    </td>
                    <td>{e.catches}</td>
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
