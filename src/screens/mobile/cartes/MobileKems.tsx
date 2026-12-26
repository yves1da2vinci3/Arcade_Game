import { useEffect, useState } from 'react'
import { Crosshair, Crown, Eye, Hand, RefreshCw, X } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { Carte } from '../../../components/cartes/Carte'
import { EQUIPE_INFO, GESTE_TEXTE } from '../../../game/cartes/textes'
import type { CartesActe, KemsEtat } from '../../../game/cartes/types'
import { sonsCartes } from '../../../audio/cartes'
import { vibrate, type PadPlayer } from '../useController'
import { useCartes } from './commun'
import styles from './MobileCartes.module.css'

/** Manette du Kem's : le centre en petit, sa main en grand ; une carte de chaque et l'échange part. */
export function MobileKems({ view, player }: { view: RoomView; player: PadPlayer }) {
  const { etat, main } = useCartes<KemsEtat>(player.slot)
  const [mienne, setMienne] = useState<number | null>(null)
  const [leur, setLeur] = useState<number | null>(null)
  const [vise, setVise] = useState(false)
  const [vote, setVote] = useState(false)
  const [signe, setSigne] = useState(false)

  const ouvert = etat?.phase === 'echange'
  const centre = etat?.centre ?? []
  const cle = centre.map((c) => c.id).join()

  // Une carte prise par un autre n'est plus choisie
  useEffect(() => {
    if (leur !== null && !centre.some((c) => c.id === leur)) setLeur(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle])
  const sansVote = !etat?.votes
  useEffect(() => {
    if (sansVote) setVote(false)
  }, [sansVote])
  useEffect(() => {
    if (mienne !== null && !main?.cartes.some((c) => c.id === mienne)) setMienne(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [main])
  useEffect(() => {
    if (!ouvert) {
      setVise(false)
      setMienne(null)
      setLeur(null)
    }
  }, [ouvert])
  // Début de manche et annonce d'un joueur ; jamais pour un carré, le bruit le trahirait
  const phase = etat?.phase
  useEffect(() => {
    if (phase === 'echange') vibrate(45)
    else if (phase === 'annonce') vibrate([35, 70, 35])
  }, [phase])

  const acte = (a: CartesActe) => send({ t: 'cartes:act', p: player.slot, a })
  const echange = (m: number | null, c: number | null) => {
    if (m === null || c === null) {
      setMienne(m)
      setLeur(c)
      return
    }
    acte({ k: 'echanger', main: m, centre: c })
    sonsCartes.pose()
    setMienne(null)
    setLeur(null)
  }

  const moi = etat?.joueurs.find((j) => j.slot === player.slot)
  if (!etat || !main || !moi)
    return (
      <div className={styles.root} style={{ ['--c' as string]: player.color }}>
        <div className={styles.vide}>Distribution…</div>
      </div>
    )
  const nom = (slot?: number) => view.roster.find((r) => r.slot === slot)?.name ?? '…'
  const mate = etat.joueurs.find((j) => j.equipe === moi.equipe && j.slot !== player.slot)
  const eux = etat.joueurs.filter((j) => j.equipe !== moi.equipe)
  const autre = moi.equipe === 'A' ? 'B' : 'A'
  const bloque = etat.bloque.includes(moi.equipe)
  const botEquipier = !!main.guette
  const libre = ouvert && !etat.gel

  return (
    <div className={styles.root} data-kems style={{ ['--c' as string]: EQUIPE_INFO[moi.equipe].couleur }}>
      <header className={styles.kTete}>
        <b>avec {nom(mate?.slot)}</b>
        <span>
          <i style={{ color: EQUIPE_INFO[moi.equipe].couleur }}>{etat.score[moi.equipe]}</i> – <i style={{ color: EQUIPE_INFO[autre].couleur }}>{etat.score[autre]}</i>
          {etat.chrono !== null && <em>{etat.chrono} s</em>}
        </span>
      </header>
      <p className={styles.guette} data-carre={main.carre || undefined}>
        {!ouvert ? (
          etat.phase === 'distribution' ? (
            'Distribution…'
          ) : (
            'Regardez la TV'
          )
        ) : main.carre ? (
          <>
            <Crown size={18} fill="currentColor" /> Carré ! {botEquipier ? 'Touchez SIGNE' : 'Faites votre signe'}
          </>
        ) : botEquipier ? (
          <>
            <Eye size={18} /> {nom(mate?.slot)} {GESTE_TEXTE[main.guette!]} ? Annoncez !
          </>
        ) : (
          'Un carré, puis votre signe'
        )}
      </p>

      <div className={styles.centre}>
        {centre.map((c) => (
          <button key={c.id} type="button" className={styles.carte} disabled={!libre} data-choisie={leur === c.id || undefined} onClick={() => (vibrate(10), echange(mienne, leur === c.id ? null : c.id))} aria-label={`Centre : ${c.v} ${c.c}`}>
            <Carte carte={c} paquet={view.cartes.paquet} />
          </button>
        ))}
      </div>
      <div className={styles.maMain}>
        {main.cartes.map((c) => (
          <button key={c.id} type="button" className={styles.carte} disabled={!libre} data-choisie={mienne === c.id || undefined} data-carre={main.carre || undefined} onClick={() => (vibrate(10), echange(mienne === c.id ? null : c.id, leur))} aria-label={`Votre main : ${c.v} ${c.c}`}>
            <Carte carte={c} paquet={view.cartes.paquet} />
          </button>
        ))}
      </div>

      <footer className={styles.kPied}>
        {vise ? (
          <>
            <p>Qui a un carré ?</p>
            {eux.map((j) => (
              <button
                key={j.slot}
                type="button"
                data-ton="contre"
                onClick={() => {
                  vibrate([30, 40, 80])
                  acte({ k: 'annonce', quoi: 'contre', cible: etat.joueurs.indexOf(j) })
                  setVise(false)
                }}
              >
                {nom(j.slot)}
              </button>
            ))}
            <button type="button" data-ton="petit" className={styles.large} onClick={() => setVise(false)}>
              <X size={18} /> Annuler
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              data-ton="kems"
              className={styles.large}
              disabled={!ouvert}
              onClick={() => {
                vibrate([30, 40, 80])
                acte({ k: 'annonce', quoi: 'kems' })
              }}
            >
              Kem’s !
            </button>
            <button
              type="button"
              data-ton="double"
              disabled={!ouvert}
              onClick={() => {
                vibrate([30, 40, 80])
                acte({ k: 'annonce', quoi: 'double' })
              }}
            >
              Double !
            </button>
            <button type="button" data-ton="contre" disabled={!ouvert || bloque} onClick={() => (vibrate(12), setVise(true))}>
              <Crosshair size={20} /> Contre !
            </button>
            <button
              type="button"
              data-ton="petit"
              className={botEquipier ? undefined : styles.large}
              disabled={!libre || vote}
              onClick={() => {
                vibrate(12)
                setVote(true)
                acte({ k: 'renouveler' })
              }}
            >
              <RefreshCw size={18} /> {vote ? `Demandé ${etat.votes}/3` : 'Renouveler'}
            </button>
            {botEquipier && (
              <button
                type="button"
                data-ton="petit"
                data-allume={main.carre || undefined}
                disabled={!libre || !main.carre || signe}
                onClick={() => {
                  setSigne(true)
                  window.setTimeout(() => setSigne(false), 1600)
                  acte({ k: 'signe' })
                }}
              >
                <Hand size={18} /> Signe
              </button>
            )}
          </>
        )}
      </footer>
    </div>
  )
}
