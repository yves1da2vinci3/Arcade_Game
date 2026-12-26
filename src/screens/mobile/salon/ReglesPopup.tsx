import { useEffect, useRef } from 'react'
import { BookOpen } from 'lucide-react'
import type { RoomView } from '../../../net/bus'
import { vibrate } from '../useController'
import { reglesDe } from './regles'
import styles from './ReglesPopup.module.css'

/**
 * Bouton « Règles du jeu » et son popup : le but, puis quatre ou cinq règles. Suit le jeu choisi, même si l'hôte en change pendant
 * la lecture. `court` : libellé d'un mot, pour un en-tête étroit. `<dialog>` : focus gardé dedans, touche Retour et Échap gérées par le navigateur.
 */
export function BoutonRegles({ view, court = false }: { view: RoomView; court?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const r = reglesDe(view)
  useEffect(() => {
    // Autre jeu : on relit depuis le haut
    ref.current?.querySelector('[data-corps]')?.scrollTo(0, 0)
  }, [r.nom])
  const fermer = () => {
    vibrate(10)
    ref.current?.close()
  }
  return (
    <>
      <button
        type="button"
        className={styles.bouton}
        data-court={court || undefined}
        aria-label="Règles du jeu"
        onClick={() => {
          vibrate(12)
          ref.current?.showModal()
        }}
      >
        <BookOpen size={18} /> {court ? 'Règles' : 'Règles du jeu'}
      </button>
      <dialog ref={ref} className={styles.popup} style={{ ['--a' as string]: r.accent }} aria-label={`Règles : ${r.nom}`} onClick={(e) => e.target === e.currentTarget && fermer()}>
        <div key={r.nom} className={styles.carte}>
          <header className={styles.tete}>
            <img src={r.sujet} alt="" draggable={false} />
            <h2>{r.nom}</h2>
          </header>
          <div className={styles.corps} data-corps>
            <p className={styles.but}>{r.but}</p>
            <ul>
              {r.points.map(({ Icon, titre, texte }) => (
                <li key={titre}>
                  <i>
                    <Icon size={22} />
                  </i>
                  <div>
                    <b>{titre}</b>
                    <span>{texte}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className={styles.compris} onClick={fermer} autoFocus>
            Compris
          </button>
        </div>
      </dialog>
    </>
  )
}
