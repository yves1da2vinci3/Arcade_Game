import { useEffect } from 'react'
import { Bot, Crown } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { Tete } from '../../../components/cartes/Tete'
import { EQUIPE_INFO, JEU_INFO } from '../../../game/cartes/textes'
import type { CartesResultEntry } from '../../../game/cartes/types'
import { music } from '../../../audio/music'
import { TvMarche, TvPodiumCadre, TvPodiumClassement, TvPodiumTitres } from '../commun/TvPodiumCadre'
import { css } from './Commun'
import styles from './Podium.module.css'

const manches = (n: number) => `${n} manche${n > 1 ? 's' : ''}`

/** Podium des jeux de cartes. L'hôte peut aussi passer à un autre des trois jeux sans repasser par le salon. */
export function TvCartesPodium({ view }: { view: RoomView }) {
  const r = view.cartesResult
  useEffect(() => {
    music.play('victory')
  }, [])
  const nom = JEU_INFO[r?.jeu ?? view.cartes.jeu].nom
  const suite = view.cartes.jeu !== r?.jeu && r ? `Prochaine partie : ${JEU_INFO[view.cartes.jeu].nom}` : undefined
  const cadre = { view, className: styles.root, kicker: `${nom} • Fin de partie`, suite }

  if (r?.jeu === 'kems') {
    const gagne = r.ranking[0].equipe
    return (
      <TvPodiumCadre {...cadre} title={`Victoire de l’${EQUIPE_INFO[gagne].nom} !`}>
        <main className={styles.duos}>
          {([gagne, gagne === 'A' ? 'B' : 'A'] as const).map((e, k) => {
            const duo = r.ranking.filter((p) => p.equipe === e)
            return (
              <section key={e} data-win={k === 0 || undefined} style={css({ c: EQUIPE_INFO[e].couleur })}>
                <header>
                  {k === 0 && <Crown size={54} fill="currentColor" />}
                  <b>{EQUIPE_INFO[e].nom}</b>
                  <strong>{duo[0].points}</strong>
                </header>
                <div>
                  {duo.map((p) => (
                    <figure key={p.slot}>
                      <Tete avatar={p.avatar} effet={k === 0 ? 'or' : null} />
                      <figcaption>
                        <b>
                          {p.bot && <Bot size={26} />} {p.name}
                        </b>
                        <small>
                          {p.annonces} Kem’s · {p.donnees} contre{p.donnees > 1 ? 's' : ''}
                          <br />
                          {p.posees} échanges
                        </small>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )
          })}
        </main>
        <div className={styles.titres}>
          <TvPodiumTitres titles={r.titles} players={r.ranking} color="#ffc94d" />
        </div>
      </TvPodiumCadre>
    )
  }

  const points = r?.jeu === 'rush' && view.cartes.rushFin === 200
  const total = Math.min(5, Math.max(1, ...(r?.ranking.map((e) => e.gagnees) ?? [1])))
  return (
    <TvPodiumClassement
      {...cadre}
      result={r}
      wins="gagne la partie !"
      color="#ffc94d"
      step={(e: CartesResultEntry) => (
        <TvMarche key={e.slot} e={e} accent="#ffc94d" sub={points ? `${e.points} points` : manches(e.gagnees)} dots={{ total, on: Math.min(total, e.gagnees) }} portrait={<div className={styles.portrait}><Tete avatar={e.avatar} effet={e.rank === 1 ? 'lunettes' : null} /></div>} />
      )}
      mark={(e) => <span className={styles.vignette} style={css({ c: e.color })}><Tete avatar={e.avatar} /></span>}
      note={(e) => e.bot && <small> BOT</small>}
      columns={[
        points ? ['Points', (e) => e.points] : ['Manches', (e) => e.gagnees],
        ['Posées', (e) => e.posees],
        ['Piochées', (e) => e.piochees],
        ['Données', (e) => e.donnees],
      ]}
    />
  )
}
