/** Table du Kem's : quatre cartes au centre, une équipe de chaque côté, les signes des mascottes et les annonces. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, CheckCircle2, Crosshair, Crown, RefreshCw, Shield, WifiOff } from 'lucide-react'
import { Carte, type Dos } from '../../../components/cartes/Carte'
import { Tete } from '../../../components/cartes/Tete'
import { EQUIPE_INFO } from '../../../game/cartes/textes'
import type { AnnonceKems, Carte as Donnee, Equipe, Geste } from '../../../game/cartes/types'
import type { Kems, KemsEvent } from '../../../game/cartes/kems'
import { sonsCartes as son } from '../../../audio/cartes'
import { sfx } from '../../../audio/sfx'
import { Bas, Chrono, css, Enseigne, Gerbe, Haut, Tampon } from './Commun'
import type { Partie } from './partie'
import { Vols, type Point, type VolsRef } from './Vols'
import { useApres, useReactions, variante, type Moment } from './reactions'
import type { Effet } from '../../../components/cartes/Tete'
import styles from './Cartes.module.css'

const SLOT = (i: number): Point => ({ x: 960 + (i - 1.5) * 178, y: 628, l: 150 })
const PAQUET: Point = { x: 960, y: 480, l: 120 }
/** Mascotte du joueur : `rang` 0 en haut, 1 en bas. */
const JOUEUR = (e: Equipe, rang: number): Point => ({ x: e === 'A' ? 142 : 1778, y: 460 + rang * 176, l: 74 })
const MOTS: Record<AnnonceKems, string> = { kems: 'Kem’s !', double: 'Double Kem’s !', contre: 'Contre-Kem’s !' }

type Annonce = Extract<KemsEvent, { k: 'annonce' }> & { mainsVues: Donnee[][]; verdict: boolean; effets: Record<number, Effet> }

export function TableKems({ partie, code, dos, presents, onFini, declenche }: { partie: Partie; code: string; dos: Dos; presents: boolean[]; onFini: () => void; declenche?: (f: (i: number, m: Moment) => void) => void }) {
  const m = partie.sim as Kems
  const { joueurs, reglages } = partie
  const vols = useRef<VolsRef>(null)
  const apres = useApres()
  const [reactions, reagir] = useReactions()
  const [centre, setCentre] = useState<(Donnee | null)[]>([null, null, null, null])
  const [gestes, setGestes] = useState<Record<number, { geste: Geste; fois: number }>>({})
  const [annonce, setAnnonce] = useState<Annonce | null>(null)
  const [score, setScore] = useState({ ...m.score })
  const [mot, setMot] = useState<{ mot: string; ton: 'rouge' | 'or' | 'gris' } | null>(null)
  const [phrase, setPhrase] = useState<ReactNode>('On mélange…')
  const [melange, setMelange] = useState(0)
  const [eclat, setEclat] = useState(0)
  const fois = useRef(0)
  const onFiniRef = useRef(onFini)
  onFiniRef.current = onFini
  const tic = useRef(-1)
  /** Place de chaque joueur dans son équipe. */
  const rang = (i: number) => m.equipes.slice(0, i).filter((e) => e === m.equipes[i]).length
  const place = (i: number) => JOUEUR(m.equipes[i], rang(i))

  useEffect(() => {
    declenche?.((i, q) => reagir(i, q))
  }, [declenche, reagir])

  useEffect(() => {
    const nom = (i: number) => <b style={{ color: EQUIPE_INFO[m.equipes[i]].couleur }}>{joueurs[i].name}</b>
    const eq = (e: Equipe) => <b style={{ color: EQUIPE_INFO[e].couleur }}>{EQUIPE_INFO[e].nom.toLowerCase().replace(/.$/, (l) => l.toUpperCase())}</b>
    const sert = (debut: number) =>
      m.centre.forEach((carte, k) =>
        apres(debut + k * 130, () => {
          son.glisse()
          vols.current?.lance({
            de: PAQUET,
            a: SLOT(k),
            carte,
            tour: 'montre',
            duree: 420,
            claque: true,
            fin: () => {
              son.claque()
              setCentre((c) => c.map((x, q) => (q === k ? m.centre[k] : x)))
            },
          })
        }),
      )
    return partie.ecouter((ev) => {
      const e = ev as KemsEvent
      switch (e.k) {
        case 'distribue':
          vols.current?.vide()
          setCentre([null, null, null, null])
          setAnnonce(null)
          setMot(null)
          setGestes({})
          setMelange((x) => x + 1)
          setPhrase('On mélange, on distribue…')
          son.melange()
          for (let k = 0; k < 16; k++)
            apres(900 + k * 65, () => {
              son.glisse()
              vols.current?.lance({ de: PAQUET, a: place(k % 4), duree: 380 })
            })
          sert(2000)
          apres(3000, () => setPhrase('Échangez en silence, et guettez les signes…'))
          break
        case 'echange': {
          son.pose()
          setCentre((c) => c.map((x, q) => (q === e.ou ? null : x)))
          vols.current?.lance({ de: SLOT(e.ou), a: place(e.i), carte: e.prise, tour: 'cache', duree: 480, arc: 130 })
          vols.current?.lance({
            de: place(e.i),
            a: SLOT(e.ou),
            carte: e.pose,
            tour: 'montre',
            duree: 480,
            arc: 30,
            fin: () => {
              son.claque()
              // Une autre main est peut-être déjà passée : c'est le moteur qui sait
              setCentre((c) => c.map((x, q) => (q === e.ou ? m.centre[e.ou] : x)))
            },
          })
          break
        }
        case 'renouvelle':
          setCentre([null, null, null, null])
          for (let k = 0; k < 4; k++) vols.current?.lance({ de: SLOT(k), a: { x: 960 + (k - 1.5) * 60, y: 1180, l: 120, r: 40 }, duree: 380, delai: k * 40 })
          son.melange()
          sert(320)
          setPhrase(e.vote ? 'Nouvelles cartes : demandé par la table' : 'Nouvelles cartes au centre')
          break
        case 'geste':
          setGestes((g) => ({ ...g, [e.i]: { geste: e.geste, fois: ++fois.current } }))
          break
        case 'annonce': {
          const mainsVues = e.mains.map((i) => [...m.mains[i]])
          const mate = m.equipier(e.i)
          const eux = m.equipes.flatMap((x, i) => (x !== e.equipe ? [i] : []))
          const effets: Record<number, Effet> = {}
          if (e.quoi === 'contre' && e.vrai) {
            effets[e.cible!] = variante('grille')
            effets[e.i] = 'lunettes'
          } else if (e.vrai) {
            effets[e.i] = effets[mate] = variante('reussi')
          } else {
            effets[e.i] = variante('rate')
            if (e.quoi !== 'contre') effets[mate] = effets[e.i]
          }
          setAnnonce({ ...e, mainsVues, verdict: false, effets })
          son.annonce(e.quoi)
          const cartes = mainsVues.flat().length
          for (let k = 0; k < cartes; k++) apres(1000 + k * 250, son.claque)
          // Le verdict tombe après la dernière carte retournée
          apres(cartes ? 1000 + cartes * 250 + 350 : 1100, () => {
            setAnnonce((a) => a && { ...a, verdict: true })
            setScore({ ...m.score })
            if (e.vrai && e.quoi !== 'contre') setEclat((x) => x + 1)
            if (e.vrai) (e.quoi === 'contre' ? son.grille : son.kems)()
            else son.rate()
            setMot(e.vrai ? (e.quoi === 'contre' ? { mot: 'Grillé !', ton: 'rouge' } : null) : { mot: 'Raté…', ton: 'gris' })
            setPhrase(
              e.quoi === 'contre' ? (
                e.vrai ? (
                  <>
                    {nom(e.i)} avait vu clair : +1 pour l’{eq(e.equipe)}
                  </>
                ) : (
                  <>Mauvaise pioche ! L’{eq(e.equipe)} ne peut plus contrer cette manche</>
                )
              ) : e.vrai ? (
                <>
                  +{e.points} pour l’{eq(e.equipe)}
                </>
              ) : (
                <>
                  Pas de carré : −1 pour l’{eq(e.equipe)}, {joueurs[eux[0]].name} et {joueurs[eux[1]].name} se régalent
                </>
              ),
            )
          })
          if (e.quoi === 'contre' && !e.vrai)
            apres(2900, () => {
              setAnnonce(null)
              setMot(null)
              setPhrase('L’échange reprend…')
            })
          break
        }
        case 'manche':
          setScore({ ...m.score })
          setMot(null)
          if (e.equipe === null) {
            setPhrase('Temps écoulé : personne ne marque')
            setMot({ mot: 'Temps écoulé', ton: 'gris' })
          }
          setAnnonce(null)
          son.manche()
          break
        case 'fini':
          onFiniRef.current()
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie])

  const s = Math.max(0, Math.ceil(m.chrono))
  const libre = !reglages.kemsRythme
  const presse = !libre && m.phase === 'echange' && s <= 10
  useEffect(() => {
    if (!presse || tic.current === s) return
    tic.current = s
    sfx.quizTick(s <= 3 ? 2 : 1)
  }, [presse, s])

  const dit = annonce?.quoi
  return (
    <div className={`${styles.scene} ${styles.kems}`}>
      <img className={styles.decor} src="/cartes/tables/kems.webp" alt="" />
      <div className={styles.neonKems} />
      <Haut code={code} joueurs={joueurs.length} presse={presse}>
        <span>Manche {m.manche}</span>
        {!libre && <Chrono s={s} />}
      </Haut>
      <Enseigne jeu="kems" />

      <div className={styles.annonces} data-dit={dit}>
        <span data-on={dit === 'kems' || undefined} style={css({ k: '#5fe0f5' })}>
          <CheckCircle2 size={34} /> Kem’s !
        </span>
        <span data-on={dit === 'double' || undefined} style={css({ k: '#ffcf5c' })}>
          <Crown size={42} fill="currentColor" /> Double Kem’s !
        </span>
        <span data-on={dit === 'contre' || undefined} style={css({ k: '#ff6b86' })}>
          <Crosshair size={34} /> Contre-Kem’s !
        </span>
      </div>
      <div className={styles.phase}>{m.phase === 'echange' ? 'Échange en cours • Faites vos signes !' : m.phase === 'annonce' ? 'On vérifie !' : m.phase === 'manche' ? 'Fin de la manche' : 'Distribution'}</div>

      {/* Centre */}
      <div className={styles.plateau}>
        <div className={styles.plateauCadre} />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.case} style={{ left: SLOT(i).x - 560, top: 200 }}>
            {centre[i] && <Carte carte={centre[i]} paquet={reglages.paquet} />}
          </div>
        ))}
      </div>
      {(m.phase === 'distribution' || m.gel > 0) && m.phase !== 'annonce' && m.phase !== 'manche' && (
        <div className={styles.pioche} style={{ left: PAQUET.x, top: PAQUET.y, width: PAQUET.l }}>
          <div key={melange} className={styles.paquet} data-melange>
            {[4, 3, 2, 1, 0].map((i) => (
              <span key={i} style={css({ i })}>
                <Carte dos={dos} />
              </span>
            ))}
          </div>
        </div>
      )}
      {m.votes.size > 0 && (
        <div className={styles.votes}>
          <RefreshCw size={26} /> Nouvelles cartes ? <b>{m.votes.size} / 3</b>
        </div>
      )}

      {/* Équipes */}
      {(['A', 'B'] as Equipe[]).map((e) => (
        <section key={e} className={styles.equipe} data-equipe={e} style={css({ c: EQUIPE_INFO[e].couleur })}>
          <header>
            <Shield size={40} fill="currentColor" /> {EQUIPE_INFO[e].nom}
          </header>
          <div className={styles.score}>
            <b key={score[e]}>{score[e]}</b>
            <span>
              {Math.abs(score[e]) > 1 ? 'points' : 'point'}
              <small>{reglages.kemsScore} pour gagner</small>
            </span>
          </div>
          {joueurs.map((j, i) => {
            if (m.equipes[i] !== e) return null
            const r = reactions[i]
            const g = gestes[i]
            return (
              <div key={j.slot} className={styles.equipier} data-zoom={r?.zoom}>
                <div className={styles.portrait}>
                  <Tete avatar={j.avatar} effet={r?.effet} geste={g?.geste} fois={g?.fois} />
                </div>
                <div className={styles.nom}>
                  <b>
                    {j.bot || partie.tenu(i) ? <Bot size={22} /> : !presents[i] ? <WifiOff size={22} /> : null}
                    <span>{j.name}</span>
                  </b>
                  <small>{m.bloque.has(e) ? 'Ne peut plus contrer' : '4 cartes'}</small>
                </div>
              </div>
            )
          })}
        </section>
      ))}

      <Vols ref={vols} paquet={reglages.paquet} dos={dos} />

      {annonce && (
        <div className={styles.annonce} data-verdict={annonce.verdict ? (annonce.vrai ? 'vrai' : 'faux') : undefined} style={css({ c: EQUIPE_INFO[annonce.equipe].couleur })}>
          <h2 key={annonce.quoi}>{MOTS[annonce.quoi]}</h2>
          <div className={styles.accuses}>
            {(annonce.quoi === 'contre' ? [annonce.i, annonce.cible!] : [annonce.i, m.equipier(annonce.i)]).map((i, k) => (
              <figure key={i} style={css({ c: EQUIPE_INFO[m.equipes[i]].couleur })} data-second={k > 0 || undefined}>
                <Tete avatar={joueurs[i].avatar} effet={annonce.verdict ? annonce.effets[i] : null} />
                <figcaption>{joueurs[i].name}</figcaption>
              </figure>
            ))}
          </div>
          <div className={styles.revele}>
            {annonce.mainsVues.map((main, k) => (
              <div key={k}>
                {main.map((c, q) => (
                  <span key={c.id} style={css({ d: `${1000 + (k * 4 + q) * 250}ms` })}>
                    <i>
                      <Carte carte={c} paquet={reglages.paquet} />
                    </i>
                    <i>
                      <Carte dos={dos} />
                    </i>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {eclat > 0 && annonce?.verdict && annonce.vrai && annonce.quoi !== 'contre' && <Gerbe key={eclat} x={960} y={540} k="#ffcf5c" n={46} />}
      {mot && <Tampon mot={mot.mot} ton={mot.ton} />}
      <Bas gauche={libre ? 'Rythme libre' : `Manche de ${reglages.kemsRythme} s`} droite={`Premier à ${reglages.kemsScore} points`}>
        {phrase}
      </Bas>
    </div>
  )
}
