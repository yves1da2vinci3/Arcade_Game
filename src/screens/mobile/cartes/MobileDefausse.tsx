import { useEffect, useState } from 'react'
import { Hand, Megaphone, Siren, X } from 'lucide-react'
import { send, type RoomView } from '../../../net/bus'
import { Carte, Enseignes } from '../../../components/cartes/Carte'
import { TEINTES } from '../../../game/cartes/textes'
import { COULEURS, ENSEIGNES, type Carte as Donnee, type CartesActe, type DefausseEtat, type Enseigne, type Teinte } from '../../../game/cartes/types'
import { sfx } from '../../../audio/sfx'
import { sonsCartes } from '../../../audio/cartes'
import { vibrate, type PadPlayer } from '../useController'
import { useCartes, useGeste, useTaille } from './commun'
import styles from './MobileCartes.module.css'

const LIBRES = new Set(['8', 'joker', '+4'])

/** Manette de Card Rush et du 8 Américain : la main du joueur, et rien d'autre que ce qu'il peut faire maintenant. */
export function MobileDefausse({ view, player }: { view: RoomView; player: PadPlayer }) {
  const { etat, main } = useCartes<DefausseEtat>(player.slot)
  /** Carte qui attend une couleur (8, Joker, +4). */
  const [choix, setChoix] = useState<Donnee | null>(null)
  /** Carte jouée ou coup envoyé, le temps que la TV réponde. */
  const [parti, setParti] = useState<{ id: number; fin: number } | null>(null)

  const cartes = main?.cartes ?? []
  const { l, colonnes, zone } = useTaille(cartes.length, 8, 190)
  const rush = etat?.jeu === 'rush'
  const moi = etat?.joueurs.find((j) => j.slot === player.slot)
  const mien = etat?.phase === 'jeu' && etat.tour === player.slot
  const actif = mien && !etat.gel
  const jouables = new Set(main?.jouables ?? [])
  const piochee = main?.piochee ?? null
  const nom = (slot: number) => view.roster.find((r) => r.slot === slot)?.name ?? '…'
  const oublis = etat?.joueurs.filter((j) => j.derniere === 'oubli' && j.slot !== player.slot) ?? []

  const acte = (a: CartesActe) => send({ t: 'cartes:act', p: player.slot, a })

  // Vibrations : une courte à son tour, deux courtes sur une alerte
  const coup = etat?.coup ?? 0
  useEffect(() => {
    if (mien) vibrate(45)
  }, [mien, coup])
  const alerte = !!main?.adire || oublis.length > 0
  useEffect(() => {
    if (alerte) vibrate([35, 70, 35])
  }, [alerte])

  // Le coup n'est plus à jouer : la question de la couleur se ferme
  useEffect(() => {
    if (!mien || (choix && !cartes.some((c) => c.id === choix.id))) setChoix(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mien, coup, main])
  useEffect(() => setParti(null), [main])

  const joue = (id: number, teinte?: Teinte) => {
    const carte = cartes.find((c) => c.id === id)
    if (!carte || !actif) return
    if (!jouables.has(id)) {
      vibrate([12, 40, 12])
      return
    }
    if (LIBRES.has(carte.v) && !(carte.v === '8' && rush) && !teinte) {
      vibrate(12)
      setChoix(carte)
      return
    }
    acte({ k: 'jouer', id, c: teinte })
    setParti({ id, fin: performance.now() + 900 })
    setChoix(null)
    sonsCartes.claque()
    vibrate(25)
  }
  const geste = useGeste(joue)

  if (!etat || !main)
    return (
      <div className={styles.root} style={{ ['--c' as string]: player.color }}>
        <div className={styles.vide}>Distribution…</div>
      </div>
    )

  const teintes: readonly Teinte[] = rush ? COULEURS : ENSEIGNES
  const titre =
    etat.phase === 'manche'
      ? etat.gagnant === player.slot
        ? 'Manche gagnée !'
        : `${nom(etat.gagnant ?? -1)} gagne la manche`
      : etat.phase === 'distribution'
        ? 'Distribution…'
        : !mien
          ? `Au tour de ${nom(etat.tour)}`
          : etat.gel
            ? 'À vous !'
            : etat.cumul
              ? jouables.size
                ? `+${etat.cumul} pour vous : renvoyez !`
                : `Vous piochez ${etat.cumul} cartes`
              : piochee !== null
                ? 'Jouer cette carte ?'
                : jouables.size
                  ? 'À vous de jouer !'
                  : 'Rien à jouer : piochez'

  return (
    <div className={styles.root} data-actif={mien || undefined} style={{ ['--c' as string]: player.color, ['--k' as string]: TEINTES[etat.teinte].clair }}>
      <header className={styles.tete}>
        <div className={styles.dessus}>
          <Carte carte={etat.dessus} paquet={view.cartes.paquet} />
        </div>
        <div className={styles.titre}>
          <h1>{titre}</h1>
          <p>
            <i>{rush ? null : <Enseignes c={etat.teinte as Enseigne} />}</i> {TEINTES[etat.teinte].nom}
            {moi && moi.n > 0 && ` · ${moi.n} carte${moi.n > 1 ? 's' : ''}`}
          </p>
        </div>
        {etat.phase === 'jeu' && (
          <b className={styles.chrono} data-presse={(mien && etat.chrono <= 5) || undefined}>
            {etat.chrono}
          </b>
        )}
      </header>

      <main ref={zone} className={styles.zone}>
        <div className={styles.grille} style={{ gridTemplateColumns: `repeat(${colonnes}, ${l}px)` }}>
          {cartes.map((c) => (
            <button
              key={c.id}
              type="button"
              className={styles.carte}
              style={{ width: l }}
              data-non={(actif && !jouables.has(c.id)) || undefined}
              data-attend={!actif || undefined}
              data-neuve={piochee === c.id || undefined}
              data-partie={parti?.id === c.id || undefined}
              aria-label={`${c.v} ${c.c ?? ''}`}
              {...geste(c.id)}
            >
              <Carte carte={c} paquet={view.cartes.paquet} />
            </button>
          ))}
        </div>
        {etat.phase === 'manche' && !cartes.length && <div className={styles.vide}>Regardez la TV</div>}
        {choix && (
          <div className={styles.couleurs}>
            <h2>{rush ? 'Quelle couleur ?' : 'Quelle enseigne ?'}</h2>
            <div>
              {teintes.map((t) => (
                <button key={t} type="button" style={{ ['--t' as string]: TEINTES[t].fond }} onClick={() => joue(choix.id, t)}>
                  {!rush && <Enseignes c={t as Enseigne} />}
                  {TEINTES[t].nom}
                </button>
              ))}
            </div>
            <button type="button" className={styles.annuler} onClick={() => setChoix(null)}>
              <X size={18} /> Une autre carte
            </button>
          </div>
        )}
      </main>

      <footer className={styles.pied} style={etat.phase === 'manche' ? { visibility: 'hidden' } : undefined}>
        {main.adire ? (
          <button
            type="button"
            className={styles.derniere}
            onClick={() => {
              vibrate([30, 40, 80])
              acte({ k: 'derniere' })
            }}
          >
            <Megaphone size={28} /> Dernière carte !
          </button>
        ) : oublis.length ? (
          <button
            type="button"
            className={styles.oubli}
            onClick={() => {
              vibrate([30, 40, 80])
              acte({ k: 'oubli', cible: oublis[0].slot })
            }}
          >
            <Siren size={28} /> Oubli ! <small>{nom(oublis[0].slot)}</small>
          </button>
        ) : (
          <button
            type="button"
            className={styles.piocher}
            disabled={!actif || !!choix}
            onClick={() => {
              vibrate(20)
              sfx.hover()
              acte(piochee !== null ? { k: 'garder', coup: etat.coup } : { k: 'piocher', coup: etat.coup })
            }}
          >
            <Hand size={24} /> {piochee !== null ? 'Garder' : etat.cumul && mien ? `Piocher ${etat.cumul}` : 'Piocher'}
          </button>
        )}
      </footer>
    </div>
  )
}
