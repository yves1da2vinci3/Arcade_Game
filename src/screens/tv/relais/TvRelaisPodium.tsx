import { useEffect } from 'react'
import { Bot, Crown } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { chaseCharOf } from '../../../game/chase/chars'
import { TEAM_COLOR, TEAM_NAME } from '../../../game/relais/textes'
import type { Team } from '../../../game/relais/types'
import { ChasePortrait3D } from '../../../three/chase/ChasePortrait3D'
import { music } from '../../../audio/music'
import { TvPodiumCadre, TvPodiumTitres } from '../commun/TvPodiumCadre'
import ecran from '../commun/Ecran.module.css'
import podium from '../commun/TvPodium.module.css'
import { s1 } from './RelaisHud'
import styles from './RelaisScreens.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

/** Fin de partie : l'équipe gagnante en grand, puis l'autre ; le temps de chaque section et les titres à droite. */
export function TvRelaisPodium({ view }: { view: RoomView }) {
  const r = view.relaisResult
  useEffect(() => {
    music.play('victory')
  }, [])
  const teams: Team[] = r?.winner === 'B' ? ['B', 'A'] : ['A', 'B']

  return (
    <TvPodiumCadre
      view={view}
      className={`${ecran.root} ${styles.root}`}
      canvas={<PortraitCanvas front />}
      kicker="Relais des Lanternes • Fin de partie"
      title={!r ? 'Résultats' : r.winner ? `Victoire de l’${TEAM_NAME[r.winner]} !` : 'Égalité parfaite !'}
    >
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
            <TvPodiumTitres titles={r.titles} players={r.players} color="#ff8a3d" />
            <table className={podium.table}>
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
    </TvPodiumCadre>
  )
}
