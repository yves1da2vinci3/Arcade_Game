import { useEffect } from 'react'
import { Bot, Crown, Medal, Trophy } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { TEAM_COLOR, TEAM_NAME } from '../../../game/relais/textes'
import type { Team } from '../../../game/relais/types'
import { ChasePortrait3D, ChasePortraitCanvas } from '../../../three/chase/ChasePortrait3D'
import { ScaledStage } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import base from '../dodge/TvDodgeScreens.module.css'
import { s1 } from './RelaisHud'
import styles from './RelaisScreens.module.css'

/** Fin de partie : l'équipe gagnante en grand, puis l'autre ; le temps de chaque section et les titres à droite. */
export function TvRelaisPodium({ view }: { view: RoomView }) {
  const r = view.relaisResult
  useEffect(() => {
    music.play('victory')
  }, [])
  const host = view.slots.find((s) => s?.host)
  const teams: Team[] = r?.winner === 'B' ? ['B', 'A'] : ['A', 'B']

  return (
    <div className={`${base.root} ${styles.root}`}>
      <ChasePortraitCanvas />
      <ScaledStage>
        <header className={base.header}>
          <div className={base.brand}>
            <div className={base.logo}>
              <Trophy size={36} />
            </div>
            <div>
              <div className={base.kicker}>Relais des Lanternes • Fin de partie</div>
              <h1 className={base.title}>{!r ? 'Résultats' : r.winner ? `Victoire de l’${TEAM_NAME[r.winner]} !` : 'Égalité parfaite !'}</h1>
            </div>
          </div>
          <SoundToggle inline />
        </header>

        {r && (
          <main className={styles.podium}>
            <section className={styles.sides}>
              {teams.map((t, n) => {
                const list = r.players.filter((p) => p.team === t)
                return (
                  <article key={t} className={styles.side} data-win={r.winner === t || undefined} style={{ ['--t' as string]: TEAM_COLOR[t] }}>
                    <div className={styles.score}>
                      {r.winner === t && <Crown size={56} fill="currentColor" />}
                      <b>{TEAM_NAME[t]}</b>
                      <strong>{s1(r.total[t])} s</strong>
                    </div>
                    <div className={styles.mates} style={{ ['--n' as string]: list.length }}>
                      {list.map((p) => (
                        <div key={p.slot} className={styles.mate} style={{ ['--c' as string]: p.color }}>
                          <ChasePortrait3D id={p.char} className={styles.portrait} seed={p.slot} mood={n === 0 && r.winner ? 'win' : 'rest'} />
                          <b>
                            {p.bot && <Bot size={22} />} {p.name}
                          </b>
                          <small>
                            {chaseCharOf(p.char).name}
                            <br />
                            {p.orbs} {p.orbs > 1 ? 'orbes' : 'orbe'} · {p.falls} {p.falls > 1 ? 'chutes' : 'chute'}
                          </small>
                        </div>
                      ))}
                    </div>
                  </article>
                )
              })}
            </section>
            <aside className={styles.panel}>
              {r.titles.length > 0 && (
                <div className={base.titles}>
                  {r.titles.map((t) => {
                    const e = r.players.find((p) => p.slot === t.slot)
                    return (
                      <div key={t.label} className={base.titleRow} style={{ ['--c' as string]: e?.color ?? '#ff8a3d' }}>
                        <Medal size={22} />
                        <span>{t.label}</span>
                        <strong>{e?.name}</strong>
                      </div>
                    )
                  })}
                </div>
              )}
              <table className={base.table}>
                <thead>
                  <tr>
                    <th>Section</th>
                    <th>Braise</th>
                    <th>Azur</th>
                  </tr>
                </thead>
                <tbody>
                  {r.sections.map((s) => (
                    <tr key={s.name} style={{ ['--c' as string]: s.A === s.B ? '#fff' : TEAM_COLOR[s.A < s.B ? 'A' : 'B'] }}>
                      <td>{s.name}</td>
                      {(['A', 'B'] as Team[]).map((t) => (
                        <td key={t} className={s[t] < s[t === 'A' ? 'B' : 'A'] ? styles.best : undefined} style={{ ['--t' as string]: TEAM_COLOR[t] }}>
                          {s1(s[t])} s
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </aside>
          </main>
        )}

        <footer className={base.footer}>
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
