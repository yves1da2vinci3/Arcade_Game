/** Table du 8 Américain (tapis vert) et de Card Rush (anneau néon) : même moteur, deux décors. Suit les événements de la partie. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Ban, Bot, Star, WifiOff } from 'lucide-react'
import { Carte, Enseignes, type Dos } from '../../../components/cartes/Carte'
import { Tete } from '../../../components/cartes/Tete'
import { nomCarte, TEINTES } from '../../../game/cartes/textes'
import { ENSEIGNES, type Carte as Donnee, type Enseigne as Sorte, type Teinte } from '../../../game/cartes/types'
import type { Defausse, DefausseEvent } from '../../../game/cartes/defausse'
import { sonsCartes as son } from '../../../audio/cartes'
import { sfx } from '../../../audio/sfx'
import { Bas, Chrono, css, Enseigne, Eventail, Gerbe, Haut, Tampon } from './Commun'
import type { Partie } from './partie'
import { Vols, type Point, type VolsRef } from './Vols'
import { useApres, useReactions, type Moment } from './reactions'
import styles from './Cartes.module.css'

type Cote = 'g' | 'd' | 'b'
/** Siège : centre de la plaque, côté, et centre de l'éventail. */
interface Place {
  x: number
  y: number
  cote: Cote
  main: Point
}

/** Repères : docs/ref/cartes-*.jpg. */
const huit = (cote: Cote, v: number): Place =>
  cote === 'b' ? { x: v, y: 936, cote, main: { x: v, y: 846, l: 112, r: 0 } } : { x: cote === 'g' ? 214 : 1706, y: v, cote, main: { x: cote === 'g' ? 436 : 1484, y: v, l: 112, r: cote === 'g' ? 90 : -90 } }
const rush = (cote: 'g' | 'd', y: number): Place => ({ x: cote === 'g' ? 280 : 1640, y, cote, main: { x: cote === 'g' ? 384 : 1536, y: y - 12, l: 86, r: 0 } })

/** Dans le sens des aiguilles d'une montre : le tour suit les flèches. */
const PLACES = {
  huit: {
    2: [huit('g', 560), huit('d', 560)],
    3: [huit('b', 960), huit('g', 480), huit('d', 480)],
    4: [huit('b', 960), huit('g', 520), huit('d', 380), huit('d', 710)],
    5: [huit('b', 960), huit('g', 690), huit('g', 370), huit('d', 370), huit('d', 690)],
    6: [huit('b', 1210), huit('b', 710), huit('g', 660), huit('g', 370), huit('d', 370), huit('d', 660)],
  },
  rush: {
    2: [rush('g', 560), rush('d', 560)],
    3: [rush('g', 560), rush('d', 366), rush('d', 822)],
    4: [rush('g', 366), rush('d', 366), rush('d', 822), rush('g', 822)],
    5: [rush('g', 822), rush('g', 366), rush('d', 331), rush('d', 585), rush('d', 839)],
    6: [rush('g', 839), rush('g', 585), rush('g', 331), rush('d', 331), rush('d', 585), rush('d', 839)],
  },
} as Record<'huit' | 'rush', Record<number, Place[]>>
const CENTRE = { huit: { tas: { x: 960, y: 572, l: 158 }, pioche: { x: 1246, y: 572, l: 158 } }, rush: { tas: { x: 760, y: 604, l: 184 }, pioche: { x: 1212, y: 604, l: 176 } } }

interface Posee {
  carte: Donnee
  r: number
  cle: number
}

/** Bande de flèche le long d'une ellipse, de l'angle `a` à `b` (degrés, sens des aiguilles). */
function trait(a: number, b: number, rx: number, ry: number) {
  const p = (t: number, e: number) => {
    const u = (t * Math.PI) / 180
    return [(rx + e) * Math.cos(u), (ry + e) * Math.sin(u)]
  }
  const N = 14
  const bord = (s: 1 | -1) => Array.from({ length: N + 1 }, (_, i) => p(a + ((b - a) * i) / N, s * (3 + (8 * i) / N)))
  const tete = b + 5.5
  const pts = [...bord(1), p(b, 26), p(tete, 0), p(b, -26), ...bord(-1).reverse()]
  return { d: `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`, de: p(a, 0), a: p(b, 0) }
}
const FLECHES = { huit: { rx: 440, ry: 268, k: ['#ffcf5c', '#ffcf5c', '#5fe0f5', '#5fe0f5'] }, rush: { rx: 450, ry: 330, k: ['#c47bff', '#ffcf5c', '#4fe0c0', '#5fc8ff'] } }

function Fleches({ jeu, sens }: { jeu: 'huit' | 'rush'; sens: 1 | -1 }) {
  const { rx, ry, k } = FLECHES[jeu]
  const arcs = useMemo(() => [18, 108, 198, 288].map((a) => trait(a, a + 48, rx, ry)), [rx, ry])
  return (
    <svg className={styles.fleches} viewBox="-960 -590 1920 1080" data-sens={sens} aria-hidden>
      <g>
        {arcs.map((f, i) => (
          <g key={i} style={css({ k: k[i] })}>
            <linearGradient id={`fl${i}`} gradientUnits="userSpaceOnUse" x1={f.de[0]} y1={f.de[1]} x2={f.a[0]} y2={f.a[1]}>
              <stop offset="0" stopColor={k[i]} stopOpacity="0" />
              <stop offset="1" stopColor={k[i]} stopOpacity="1" />
            </linearGradient>
            <path d={f.d} fill={`url(#fl${i})`} fillOpacity="0.35" stroke={`url(#fl${i})`} strokeWidth="3.4" strokeLinejoin="round" />
          </g>
        ))}
      </g>
    </svg>
  )
}

/** 8 Américain : l'enseigne à suivre. `ouvre` : quelqu'un vient de poser un 8. */
const Selecteur = ({ teinte, ouvre }: { teinte: Teinte; ouvre: number }) => (
  <div key={ouvre} className={styles.selecteur} data-ouvre={ouvre > 0 || undefined}>
    {ENSEIGNES.map((c, i) => (
      <i key={c} style={css({ k: TEINTES[c].clair, d: `${i * 90}ms` })} data-on={c === teinte || undefined}>
        <Enseignes c={c} />
      </i>
    ))}
  </div>
)

/** Card Rush : la roue des couleurs. */
const ROUE: [Teinte, number][] = [
  ['rouge', 0],
  ['vert', 90],
  ['jaune', 180],
  ['bleu', 270],
]
function Roue({ teinte, ouvre }: { teinte: Teinte; ouvre: number }) {
  return (
    <div className={styles.roue} style={css({ k: TEINTES[teinte].clair })}>
      <svg key={ouvre} viewBox="-110 -110 220 220" data-ouvre={ouvre > 0 || undefined} aria-hidden>
        <circle r="104" fill="none" stroke="#ffffff30" strokeWidth="3" />
        {ROUE.map(([c, a]) => (
          <g key={c} transform={`rotate(${a})`}>
            <path d="M5-92A88 88 0 0 1 92-5H46A42 42 0 0 0 5-46Z" fill={TEINTES[c].fond} stroke={TEINTES[c].clair} strokeWidth="4" strokeLinejoin="round" data-on={c === teinte || undefined} />
          </g>
        ))}
      </svg>
      <b key={teinte}>{TEINTES[teinte].nom}</b>
    </div>
  )
}

export function TableDefausse({ partie, code, dos, presents, onFini, declenche }: { partie: Partie; code: string; dos: Dos; presents: boolean[]; onFini: () => void; declenche?: (f: (i: number, m: Moment, effet?: never) => void) => void }) {
  const m = partie.sim as Defausse
  const jeu = m.jeu
  const { joueurs, reglages } = partie
  const n = joueurs.length
  const places = PLACES[jeu][n]
  const { tas: TAS, pioche: PIOCHE } = CENTRE[jeu]

  const vols = useRef<VolsRef>(null)
  const apres = useApres()
  const [reactions, reagir] = useReactions()
  /** Cartes en route vers chaque main : pas encore comptées à l'écran. */
  const attente = useRef(joueurs.map(() => 0))
  const [, redessine] = useState(0)
  const [tas, setTas] = useState<Posee[]>([])
  const [teinte, setTeinte] = useState<Teinte>(m.teinte)
  const [ouvre, setOuvre] = useState(0)
  const [phrase, setPhrase] = useState<ReactNode>('On mélange…')
  const [melange, setMelange] = useState(0)
  const [gerbe, setGerbe] = useState<{ k: string; cle: number } | null>(null)
  const [cumul, setCumul] = useState<{ n: number; nom: string } | null>(null)
  const [mot, setMot] = useState<{ mot: string; ton: 'rouge' | 'or' | 'gris' } | null>(null)
  const [passe, setPasse] = useState<Record<number, string>>({})
  const [fin, setFin] = useState<{ i: number; points: number } | null>(null)
  const cle = useRef(0)
  const onFiniRef = useRef(onFini)
  onFiniRef.current = onFini
  const tic = useRef(-1)

  useEffect(() => {
    declenche?.((i, q) => reagir(i, q))
  }, [declenche, reagir])

  useEffect(() => {
    const nom = (i: number) => <b style={{ color: joueurs[i].color }}>{joueurs[i].name}</b>
    const etiquette = (i: number, texte: string) => {
      setPasse((p) => ({ ...p, [i]: texte }))
      apres(1500, () => setPasse(({ [i]: _, ...p }) => p))
    }
    /** Cartes de la pioche vers une main, une par une. */
    const donne = (i: number, nb: number, debut = 0, pas = 120) => {
      attente.current[i] += nb
      for (let k = 0; k < nb; k++) {
        const main = places[i].main
        vols.current?.lance({
          de: PIOCHE,
          a: { ...main, r: (main.r ?? 0) + (Math.random() - 0.5) * 24 },
          delai: debut + k * pas,
          duree: 430,
          fin: () => {
            attente.current[i] = Math.max(0, attente.current[i] - 1)
            redessine((x) => x + 1)
          },
        })
        apres(debut + k * pas, son.glisse)
      }
    }

    return partie.ecouter((ev) => {
      const e = ev as DefausseEvent
      switch (e.k) {
        case 'distribue': {
          vols.current?.vide()
          attente.current = joueurs.map(() => 0)
          setTas([])
          setFin(null)
          setCumul(null)
          setMelange((x) => x + 1)
          setPhrase('On mélange, on distribue…')
          son.melange()
          const total = m.joueurs[0].main.length * n
          const pas = Math.min(60, 1500 / total)
          for (let k = 0; k < total; k++) donne((m.tour + k) % n, 1, 950 + k * pas)
          const carte = m.dessus
          apres(2650, () => {
            vols.current?.lance({
              de: PIOCHE,
              a: TAS,
              carte,
              tour: 'montre',
              duree: 520,
              claque: true,
              fin: () => {
                son.claque()
                setTas([{ carte, r: 0, cle: ++cle.current }])
                setTeinte(carte.c!)
                setPhrase(<>{nom(m.tour)} commence sur {article(carte)}</>)
              },
            })
          })
          break
        }
        case 'joue': {
          const effet = m.effet(e.carte)
          const r = Math.round((Math.random() - 0.5) * 26)
          son.pose()
          setPhrase(
            <>
              {nom(e.i)} joue {article(e.carte)}
              {effet.libre ? (
                <>
                  {' '}
                  et choisit <b style={{ color: TEINTES[e.teinte].clair }}>{TEINTES[e.teinte].nom}</b>
                </>
              ) : (
                ' !'
              )}
            </>,
          )
          vols.current?.lance({
            de: places[e.i].main,
            a: { ...TAS, r },
            carte: e.carte,
            tour: 'montre',
            duree: 460,
            claque: true,
            fin: () => {
              setTas((t) => [...t.slice(-4), { carte: e.carte, r, cle: ++cle.current }])
              if (Object.keys(effet).length) son.claqueFort()
              else son.claque()
              if (effet.ajoute) {
                son.attaque()
                setGerbe({ k: e.carte.c ? TEINTES[e.carte.c].clair : '#ffcf5c', cle: cle.current })
              }
              if (effet.libre) {
                son.roue()
                setOuvre((x) => x + 1)
                apres(620, () => {
                  setTeinte(e.teinte)
                  son.couleur()
                })
              } else setTeinte(e.teinte)
            },
          })
          break
        }
        case 'cumul':
          apres(520, () => {
            setCumul({ n: e.n, nom: jeu === 'huit' ? 'As' : '' })
            if (e.renvoi) {
              reagir(e.i, 'renvoi')
              son.renvoi()
              setPhrase(
                <>
                  {nom(e.i)} renvoie ! <b style={{ color: '#ffcf5c' }}>+{e.n}</b> pour {nom(m.tour)}
                </>,
              )
            }
          })
          break
        case 'pioche':
          donne(e.i, e.n, e.raison === 'oubli' ? 500 : 0)
          if (e.raison === 'cumul') {
            setPhrase(
              <>
                {nom(e.i)} pioche <b style={{ color: '#ff8a7a' }}>{e.n} cartes</b>
              </>,
            )
            if (e.n >= 4) {
              reagir(e.i, 'encaisse')
              son.encaisse()
            }
            apres(e.n * 120 + 300, () => setCumul(null))
          } else if (e.raison !== 'oubli') setPhrase(e.n ? <>{nom(e.i)} pioche{e.raison === 'temps' ? ' : temps écoulé' : ''}</> : <>Plus rien à piocher : {nom(e.i)} passe</>)
          break
        case 'sens':
          apres(480, son.sens)
          break
        case 'saute':
          apres(480, () => {
            etiquette(e.i, 'Passe son tour')
            son.passe()
          })
          break
        case 'rejoue':
          apres(480, () => etiquette(e.i, 'Rejoue !'))
          break
        case 'derniere':
          reagir(e.i, 'derniere')
          son.derniere()
          setPhrase(<>{nom(e.i)} : dernière carte !</>)
          break
        case 'oubli':
          reagir(e.i, 'oubli')
          setMot({ mot: 'Oubli !', ton: 'rouge' })
          son.oubli()
          setPhrase(
            <>
              {nom(e.par)} a vu l’oubli de {nom(e.i)} : 2 cartes
            </>,
          )
          apres(1600, () => setMot(null))
          break
        case 'melange':
          setMelange((x) => x + 1)
          son.melange()
          break
        case 'manche':
          apres(1000, () => {
            setFin({ i: e.i, points: e.points })
            son.manche()
          })
          break
        case 'fini':
          onFiniRef.current()
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie])

  const enJeu = m.phase === 'jeu'
  const s = Math.max(0, Math.ceil(m.chrono))
  const presse = enJeu && s <= 5
  useEffect(() => {
    if (!presse || m.gel > 0 || tic.current === s) return
    tic.current = s
    sfx.quizTick(s <= 2 ? 2 : 1)
  }, [presse, s, m])

  const tour = joueurs[m.tour]
  const points = jeu === 'rush' && reglages.rushFin === 200
  const manches = jeu === 'rush' ? reglages.rushFin : reglages.huitFin

  return (
    <div className={`${styles.scene} ${styles[jeu]}`} style={css({ teinte: TEINTES[teinte].clair })}>
      {jeu === 'huit' ? (
        <>
          <img className={styles.decor} src="/cartes/tables/huit.webp" alt="" />
          <div className={styles.neonHuit} />
        </>
      ) : (
        <Anneau />
      )}
      <Haut code={code} joueurs={n} presse={presse}>
        <span>
          Tour : <b style={{ color: tour.color }}>{tour.name}</b>
        </span>
        <Chrono s={enJeu ? s : reglages.tour} />
      </Haut>
      <Enseigne jeu={jeu} />
      <Fleches jeu={jeu} sens={m.sens} />
      {jeu === 'huit' ? <Selecteur teinte={teinte} ouvre={ouvre} /> : <Roue teinte={teinte} ouvre={ouvre} />}

      {/* Pioche */}
      <div className={styles.pioche} style={{ left: PIOCHE.x, top: PIOCHE.y, width: PIOCHE.l }} data-vide={m.pioche.length === 0 || undefined}>
        {m.pioche.length > 0 && (
          <div key={melange} className={styles.paquet} data-melange={melange > 0 || undefined}>
            {[4, 3, 2, 1, 0].map((i) => (
              <span key={i} style={css({ i })}>
                <Carte dos={dos} />
              </span>
            ))}
          </div>
        )}
        <small>Pioche · {m.pioche.length}</small>
      </div>

      {/* Défausse */}
      <div className={styles.tas} style={{ left: TAS.x, top: TAS.y, width: TAS.l }}>
        {tas.map((p) => (
          <span key={p.cle} style={{ transform: `rotate(${p.r}deg)` }}>
            <Carte carte={p.carte} paquet={reglages.paquet} />
          </span>
        ))}
      </div>
      {gerbe && <Gerbe key={gerbe.cle} x={TAS.x} y={TAS.y} k={gerbe.k} />}
      {cumul && (
        <div className={styles.cumul} data-fort={cumul.n >= 4 || undefined}>
          <b key={cumul.n} style={{ fontSize: Math.min(150, 74 + cumul.n * 7) }}>
            +{cumul.n}
          </b>
          <span>cartes !</span>
        </div>
      )}

      {/* Joueurs */}
      {joueurs.map((j, i) => {
        const p = places[i]
        const actif = enJeu && m.tour === i
        const cartes = Math.max(0, m.joueurs[i].main.length - attente.current[i])
        const dite = m.joueurs[i].derniere === 'dite' && cartes === 1
        const r = reactions[i]
        const releve = !j.bot && partie.tenu(i)
        const badge = passe[i] ?? (dite ? 'Dernière carte !' : actif ? (m.piochee !== null ? 'Jouer ou garder ?' : 'À toi !') : null)
        return (
          <article key={j.slot} className={styles.siege} data-cote={p.cote} data-actif={actif || undefined} data-alerte={dite || undefined} data-zoom={r?.zoom} style={{ left: p.x, top: p.y, ...css({ c: j.color }) }}>
            <div className={styles.mainDos} style={{ left: p.main.x - p.x, top: p.main.y - p.y, width: p.main.l, transform: `translate(-50%, -50%) rotate(${p.main.r}deg)` }}>
              <Eventail n={cartes} dos={dos} ouvert={jeu === 'rush' ? 44 : 62} />
            </div>
            <div className={styles.fiche}>
              <div className={styles.portrait}>
                <Tete key={r?.cle ?? 'calme'} avatar={j.avatar} effet={r?.effet ?? (actif && presse && m.gel <= 0 ? 'charge' : null)} />
              </div>
              <div className={styles.nom}>
                <b>
                  {j.bot ? <Bot size={24} /> : !presents[i] ? <WifiOff size={24} /> : releve ? <Bot size={24} /> : null}
                  <span>{j.name}</span>
                </b>
                {badge && <em data-passe={passe[i] ? true : undefined}>{passe[i] === 'Passe son tour' && <Ban size={20} />} {badge}</em>}
                <small>
                  {cartes} carte{cartes > 1 ? 's' : ''}
                  {points ? <u>{m.joueurs[i].points} pts</u> : <u>{Array.from({ length: m.joueurs[i].gagnees }, (_, k) => <Star key={k} size={18} fill="currentColor" />)}</u>}
                </small>
              </div>
            </div>
          </article>
        )
      })}

      <Vols ref={vols} paquet={reglages.paquet} dos={dos} />
      <Bas
        gauche={points ? `Manche ${m.manche} · premier à 200 points` : `Manche ${m.manche} / ${manches}`}
        droite={jeu === 'huit' ? `8 change l’enseigne · As${reglages.huitDeux ? ' et 2' : ''} : +2` : reglages.rushCumul ? '+2 et +4 se renvoient' : '+2 et +4 : le suivant pioche'}
      >
        {phrase}
      </Bas>
      {mot && <Tampon mot={mot.mot} ton={mot.ton} />}
      {fin && (
        <div className={styles.finManche} style={css({ c: joueurs[fin.i].color })}>
          <div className={styles.finTete}>
            <Tete avatar={joueurs[fin.i].avatar} effet="or" />
          </div>
          <h2>{joueurs[fin.i].name}</h2>
          <p>gagne la manche {m.manche}</p>
          <ol>
            {m.joueurs
              .map((x, i) => ({ x, i }))
              .sort((a, b) => (points ? b.x.points - a.x.points : b.x.gagnees - a.x.gagnees || b.x.points - a.x.points))
              .map(({ x, i }) => (
                <li key={i} style={css({ c: joueurs[i].color })}>
                  <Tete avatar={joueurs[i].avatar} />
                  <b>{joueurs[i].name}</b>
                  <span>{points ? `${x.points} pts${i === fin.i ? ` (+${fin.points})` : ''}` : `${x.gagnees} manche${x.gagnees > 1 ? 's' : ''}`}</span>
                </li>
              ))}
          </ol>
        </div>
      )}
    </div>
  )
}

/** « un As de Pique », « une Dame de Cœur ». */
const article = (c: Donnee) => (
  <>
    {c.v === 'D' || c.v === 'inverse' ? 'une' : 'un'} <b style={{ color: c.c ? TEINTES[c.c as Sorte].clair : '#ffcf5c' }}>{nomCarte(c)}</b>
  </>
)

/** Card Rush : l'anneau néon, tracé ici. Ses couleurs suivent la couleur en jeu (`--teinte`). */
function Anneau() {
  return (
    <svg className={styles.anneau} viewBox="0 0 1920 1080" aria-hidden>
      <defs>
        <linearGradient id="anneau" x1="0" x2="1">
          <stop offset="0" stopColor="#5fe0ff" />
          <stop offset="0.36" className={styles.stopTeinte} />
          <stop offset="0.64" className={styles.stopTeinte} />
          <stop offset="1" stopColor="#ff7bc8" />
        </linearGradient>
      </defs>
      <ellipse cx="960" cy="640" rx="764" ry="548" fill="none" stroke="#8f7be0" strokeOpacity="0.1" strokeWidth="112" />
      <ellipse cx="960" cy="640" rx="820" ry="604" fill="none" stroke="#a48cff" strokeOpacity="0.28" strokeWidth="2.5" />
      <ellipse cx="960" cy="640" rx="708" ry="492" fill="none" stroke="#a48cff" strokeOpacity="0.28" strokeWidth="2.5" />
      <ellipse cx="960" cy="640" rx="764" ry="548" fill="none" stroke="url(#anneau)" strokeWidth="46" opacity="0.16" className={styles.halo} />
      <ellipse cx="960" cy="640" rx="764" ry="548" fill="none" stroke="url(#anneau)" strokeWidth="24" opacity="0.3" />
      <ellipse cx="960" cy="640" rx="764" ry="548" fill="none" stroke="url(#anneau)" strokeWidth="11" />
      <ellipse cx="960" cy="640" rx="764" ry="548" fill="none" stroke="#fff" strokeOpacity="0.65" strokeWidth="3.4" />
    </svg>
  )
}
