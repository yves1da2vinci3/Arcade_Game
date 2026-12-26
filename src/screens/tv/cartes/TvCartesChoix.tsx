import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Bot, Lock, Spade } from 'lucide-react'
import { listen, send, type RosterEntry } from '../../../net/bus'
import { avatarOf } from '../../../game/quiz/catalog'
import { AVATAR_IDS } from '../../../game/quiz/types'
import { changer, choisir, depart, melanger, verrouiller } from '../../../game/cartes/equipes'
import { EQUIPE_INFO, JEU_INFO, rappel } from '../../../game/cartes/textes'
import type { CartesPick, CartesSettings, Equipe } from '../../../game/cartes/types'
import { Tete } from '../../../components/cartes/Tete'
import { ScaledStage } from '../../../components/ScaledStage'
import { TvHeader } from '../commun/TvHeader'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import { sonsCartes } from '../../../audio/cartes'
import ecran from '../commun/Ecran.module.css'
import { css } from './Commun'
import podium from './Podium.module.css'
import styles from './Choix.module.css'

const TEMPS = 25

interface Props {
  roster: RosterEntry[]
  reglages: CartesSettings
  /** Mascottes et équipes de la partie précédente (« Rejouer »). */
  initial?: (CartesPick | undefined)[]
  /** Un choix par joueur, dans l'ordre de `roster`. */
  onDone: (picks: CartesPick[]) => void
}

/** Choix de la mascotte (et de l'équipe au Kem's) : 25 s, verrouillage automatique à 0. Les règles utiles sont en bas. */
export function TvCartesChoix({ roster, reglages, initial, onDone }: Props) {
  const kems = reglages.jeu === 'kems'
  const [picks, setPicks] = useState(() => depart(roster, initial))
  const [reste, setReste] = useState(TEMPS)
  const [fini, setFini] = useState(false)
  const ref = useRef(picks)
  const resteRef = useRef(reste)
  resteRef.current = reste
  const finiRef = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const botA = useRef(roster.map(() => 1.5 + Math.random() * 3))

  const dis = () => send({ t: 'cartes:select', jeu: reglages.jeu, picks: ref.current, timeLeft: resteRef.current, done: finiRef.current })
  const pose = (l: CartesPick[]) => {
    const avant = ref.current
    if (l === avant) return
    if (l.some((p, i) => p.locked && !avant[i].locked)) sfx.lock()
    else sfx.hover()
    ref.current = l
    setPicks(l)
    dis()
  }

  useEffect(() => {
    music.play('cartes')
    const debut = performance.now()
    const tic = window.setInterval(() => setReste((t) => Math.max(0, t - 1)), 1000)
    const envoi = window.setInterval(dis, 200)
    const bots = window.setInterval(() => {
      const t = (performance.now() - debut) / 1000
      ref.current.forEach((p, i) => {
        // Au Kem's, un bot attend les humains : il cède sa place à qui veut changer d'équipe
        const attend = kems && ref.current.some((q) => !q.bot && !q.locked)
        if (!finiRef.current && p.bot && !p.locked && !attend && t > botA.current[i]) pose(choisir(ref.current, i, p.avatar, true))
      })
    }, 300)
    return () => [tic, envoi, bots].forEach((id) => window.clearInterval(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () =>
      listen((m) => {
        if (finiRef.current) return
        if (m.t === 'skip') {
          if (ref.current.some((p) => p.locked && !p.bot)) pose(verrouiller(ref.current))
          return
        }
        if (m.t !== 'cartes:pick' && m.t !== 'cartes:equipe') return
        const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
        if (i < 0) return
        if (m.t === 'cartes:pick') {
          if (AVATAR_IDS.includes(m.avatar)) pose(choisir(ref.current, i, m.avatar, !!m.locked))
        } else if (kems && m.melange) {
          if (ref.current.some((p) => p.locked && !p.bot)) return
          sonsCartes.melange()
          pose(melanger(ref.current))
        } else if (kems) pose(changer(ref.current, i))
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster],
  )

  useEffect(() => {
    if (finiRef.current) return
    if (reste === 0) pose(verrouiller(ref.current))
    else if (reste <= 5) sfx.beep(reste === 1 ? 2 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reste])

  const tous = picks.every((p) => p.locked)
  useEffect(() => {
    if (!tous || finiRef.current) return
    finiRef.current = true
    sfx.bell(2)
    setFini(true)
    dis()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tous])
  useEffect(() => {
    if (!fini) return
    const id = window.setTimeout(() => onDoneRef.current(ref.current), 1500)
    return () => window.clearTimeout(id)
  }, [fini])

  const fiche = (p: CartesPick) => {
    const r = roster.find((x) => x.slot === p.slot)!
    return (
      <article key={p.slot} className={styles.joueur} data-pret={p.locked || undefined} style={css({ c: r.color })}>
        <div className={styles.tete}>
          <Tete key={p.avatar} avatar={p.avatar} effet={p.locked ? 'lunettes' : null} />
        </div>
        <b>
          {r.bot && <Bot size={28} />} {r.bot ? r.name.replace(/^Bot /, '') : r.name}
        </b>
        <small>{avatarOf(p.avatar).name}</small>
        <em>
          {p.locked ? (
            <>
              <Lock size={20} /> Prêt
            </>
          ) : p.veut ? (
            <>
              <ArrowLeftRight size={22} /> Veut changer
            </>
          ) : (
            'Choisit…'
          )}
        </em>
      </article>
    )
  }

  return (
    <div className={podium.root}>
      <ScaledStage>
        <TvHeader icon={<Spade size={38} fill="currentColor" />} kicker={`${JEU_INFO[reglages.jeu].nom} • Préparation`} title={kems ? 'Vos équipes' : 'Choisissez votre mascotte'}>
          <div className={`${ecran.timer} ${reste <= 5 ? ecran.timerHot : ''}`}>
            <span>
              {picks.filter((p) => p.locked).length} / {picks.length} prêts
            </span>
            <b key={reste}>{String(reste).padStart(2, '0')}</b>
            <em>s</em>
          </div>
        </TvHeader>
        <main className={kems ? styles.duos : styles.table} style={css({ n: picks.length })}>
          {kems
            ? (['A', 'B'] as Equipe[]).map((e) => (
                <section key={e} style={css({ e: EQUIPE_INFO[e].couleur })}>
                  <h2>{EQUIPE_INFO[e].nom}</h2>
                  <div>{picks.filter((p) => p.equipe === e).map(fiche)}</div>
                </section>
              ))
            : picks.map(fiche)}
        </main>
        <ol className={styles.regles}>
          {rappel(reglages).map((r, i) => (
            <li key={r}>
              <b>{i + 1}</b> {r}
            </li>
          ))}
        </ol>
      </ScaledStage>
    </div>
  )
}
