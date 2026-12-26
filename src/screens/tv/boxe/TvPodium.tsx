import { useEffect } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import { CHARACTERS } from '../../game/characters'
import { RULES } from '../../game/config'
import type { ResultEntry, RoomView } from '../../net/bus'
import { ScaledStage } from '../../components/ScaledStage'
import { SoundToggle } from '../../components/SoundToggle'
import { Portrait, PortraitCanvas } from '../../three/Portrait'
import { music } from '../../audio/music'
import styles from './TvPodium.module.css'

/** Ordre d'affichage des marches : 2e, 1er, 3e. */
const STEP_ORDER = [1, 0, 2]

function Step({ e }: { e: ResultEntry }) {
  const c = CHARACTERS[e.char]
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`]}`} style={{ ['--c' as string]: e.color, ['--a' as string]: c.accent }}>
      <div className={styles.portraitWrap}>
        <Portrait className={styles.portrait} charId={e.char} framing="full" seed={e.slot} mood={e.rank === 1 ? 'win' : 'defeat'} />
        {e.rank === 1 && <Crown className={styles.crown} size={64} fill="currentColor" />}
      </div>
      <div className={styles.who}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.char}>{c.name}</div>
      <div className={styles.block}>
        <span className={styles.rank}>{e.rank}</span>
        <span className={styles.wins}>
          {Array.from({ length: RULES.roundsToWin }, (_, k) => (
            <i key={k} className={k < e.wins ? styles.winOn : undefined} />
          ))}
        </span>
      </div>
    </div>
  )
}

/** Podium de fin de partie : classement, titres, statistiques. Le combat ne repart pas tout seul. */
export function TvPodium({ view }: { view: RoomView }) {
  const r = view.result
  useEffect(() => {
    music.play('victory')
  }, [])

  const host = view.slots.find((s) => s?.host)
  const ranking = r?.ranking ?? []
  const top = STEP_ORDER.map((k) => ranking[k]).filter(Boolean)
  const nameOf = (slot: number) => ranking.find((e) => e.slot === slot)

  return (
    <div className={styles.root}>
      <PortraitCanvas />
      <ScaledStage className={styles.stage}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Trophy size={38} />
            </div>
            <div>
              <div className={styles.kicker}>Boxe Royale • Fin de partie</div>
              <h1 className={styles.title}>{ranking[0] ? `${ranking[0].name} gagne la partie !` : 'Podium'}</h1>
            </div>
          </div>
          <SoundToggle inline />
        </header>

        <main className={styles.main}>
          <section className={styles.podium}>
            {top.map((e) => (
              <Step key={e.slot} e={e} />
            ))}
          </section>

          <aside className={styles.side}>
            {r && r.titles.length > 0 && (
              <div className={styles.titles}>
                {r.titles.map((t) => {
                  const e = nameOf(t.slot)
                  return (
                    <div key={t.label} className={styles.title_} style={{ ['--c' as string]: e?.color ?? '#b18cff' }}>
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
                  <th>Dégâts</th>
                  <th>K.O.</th>
                  <th>Bloqués</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((e) => (
                  <tr key={e.slot} style={{ ['--c' as string]: e.color }}>
                    <td className={styles.tdRank}>{e.rank}</td>
                    <td className={styles.tdName}>
                      <i />
                      {e.name}
                      {e.bot && <small> BOT</small>}
                    </td>
                    <td>{e.wins}</td>
                    <td>{e.dealt}</td>
                    <td>{e.kos}</td>
                    <td>{e.blocked}</td>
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
