import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { linkAlive, listen, send, type RoomView } from '../../../net/bus'
import type { RosterEntry } from '../../../net/protocol'
import type { Dos } from '../../../components/cartes/Carte'
import { ScaledStage } from '../../../components/ScaledStage'
import { Defausse } from '../../../game/cartes/defausse'
import { Kems } from '../../../game/cartes/kems'
import { resultatDefausse, resultatKems } from '../../../game/cartes/resultat'
import type { CartesActe, CartesPick, CartesResult } from '../../../game/cartes/types'
import { music } from '../../../audio/music'
import { Partie } from './partie'
import type { Moment } from './reactions'
import { TableDefausse } from './TableDefausse'
import { TableKems } from './TableKems'
import styles from './Cartes.module.css'

interface Props {
  room: RoomView
  /** Dans l'ordre de `picks`. */
  roster: RosterEntry[]
  picks: CartesPick[]
  onOver: (r: CartesResult) => void
  /** Pages /dev : accès aux réactions. */
  declenche?: (f: (i: number, m: Moment) => void) => void
}

/** Partie de cartes sur la TV. Le moteur tourne ici ; chaque téléphone ne reçoit que la main de son joueur. */
export function TvCartes({ room, roster, picks, onOver, declenche }: Props) {
  const slots = useRef(room.slots)
  slots.current = room.slots
  const partis = useRef(new Set<number>())
  const present = useCallback((i: number) => {
    const s = roster[i].slot
    return !!roster[i].bot || (!partis.current.has(i) && (!!slots.current[s]?.connected || linkAlive(s)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const partie = useMemo(() => {
    const p = new Partie(
      { ...room.cartes },
      roster.map((r, i) => ({ slot: r.slot, name: r.bot ? r.name.replace(/^Bot /, '') : r.name, color: r.color, avatar: picks[i].avatar, equipe: picks[i].equipe, bot: r.bot })),
      present,
    )
    if (import.meta.env.DEV) (window as unknown as { __cartes?: Partie }).__cartes = p
    return p
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.game])
  const [, redessine] = useState(0)
  const onOverRef = useRef(onOver)
  onOverRef.current = onOver

  useEffect(() => {
    music.play('cartes')
    const lieux = partie.joueurs.map((j) => j.slot)
    const { sim } = partie
    const dernieres = new Map<number, string>()
    let forcer = 0
    const diffuse = () => {
      send({ t: 'cartes:etat', s: sim.etat(lieux) })
      const tout = ++forcer % 8 === 0
      partie.joueurs.forEach((j, i) => {
        if (j.bot) return
        const main = sim instanceof Kems ? sim.main(i, j.slot, !!partie.joueurs[sim.equipier(i)].bot) : sim.main(i, j.slot)
        // Envoyée quand elle change, et de temps en temps : un téléphone qui revient retrouve ses cartes
        const cle = JSON.stringify(main)
        if (!tout && dernieres.get(i) === cle) return
        dernieres.set(i, cle)
        send({ t: 'cartes:main', p: j.slot, m: main })
      })
      redessine((n) => n + 1)
    }
    let avant = performance.now()
    const pas = window.setInterval(() => {
      const t = performance.now()
      partie.avance(Math.min(0.25, (t - avant) / 1000))
      avant = t
    }, 50)
    const envoi = window.setInterval(diffuse, 125)
    const offPads = listen((m) => {
      if (m.t !== 'cartes:act' && m.t !== 'gone') return
      const i = roster.findIndex((r) => r.slot === m.p && !r.bot)
      if (i < 0) return
      if (m.t === 'gone') partis.current.add(i)
      else if (m.a && typeof m.a === 'object') {
        partie.acte(i, m.a as CartesActe)
        diffuse()
      }
    })
    return () => {
      window.clearInterval(pas)
      window.clearInterval(envoi)
      offPads()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partie])

  const fini = useCallback(() => {
    const { sim } = partie
    onOverRef.current(sim instanceof Defausse ? resultatDefausse(sim, partie.joueurs) : resultatKems(sim, partie.joueurs))
  }, [partie])

  const props = {
    partie,
    code: room.code,
    dos: (room.cartes.jeu === 'rush' ? 'rush' : room.cartes.paquet) as Dos,
    presents: roster.map((_, i) => present(i)),
    onFini: fini,
    declenche,
  }
  return (
    <div className={styles.root}>
      <ScaledStage>{partie.reglages.jeu === 'kems' ? <TableKems {...props} /> : <TableDefausse {...props} />}</ScaledStage>
    </div>
  )
}
