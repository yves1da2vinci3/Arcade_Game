/** Cartes en vol au-dessus de la table : distribution, coup joué, pioche, échange. Une animation du navigateur par carte. */
import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Carte, type Dos } from '../../../components/cartes/Carte'
import type { Carte as Donnee, Paquet } from '../../../game/cartes/types'
import styles from './Cartes.module.css'

/** Point de la table (calque 1920 × 1080) : centre, largeur de la carte, angle. */
export interface Point {
  x: number
  y: number
  l: number
  r?: number
}
export interface Vol {
  de: Point
  a: Point
  /** Face montrée ; sans elle, la carte vole de dos. */
  carte?: Donnee | null
  /** Se retourne en route : `montre` arrive de face, `cache` arrive de dos. */
  tour?: 'montre' | 'cache'
  delai?: number
  duree?: number
  /** Hauteur de la courbe (px). */
  arc?: number
  /** Arrivée appuyée : la carte claque. */
  claque?: boolean
  fin?: () => void
}
export interface VolsRef {
  lance: (v: Vol) => void
  vide: () => void
}

const Un = memo(function Un({ v, paquet, dos, fini }: { v: Vol; paquet: Paquet; dos: Dos; fini: () => void }) {
  const boite = useRef<HTMLDivElement>(null)
  const piece = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const { de, a, duree = 480, delai = 0, arc = 90 } = v
    const o = { duration: duree, delay: delai, fill: 'both' as const }
    const place = (p: Point, dy = 0, s = 1) => `translate(${p.x}px, ${p.y + dy}px) rotate(${p.r ?? 0}deg) scale(${(p.l / 200) * s})`
    const mi: Point = { x: (de.x + a.x) / 2, y: (de.y + a.y) / 2 - arc, l: (de.l + a.l) / 2, r: ((de.r ?? 0) + (a.r ?? 0)) / 2 }
    const an = boite.current!.animate(
      v.claque
        ? [
            { transform: place(de), easing: 'ease-out' },
            { transform: place(mi, 0, 1.35), offset: 0.5, easing: 'ease-in' },
            { transform: place(a, 0, 1.12), offset: 0.86 },
            { transform: place(a) },
          ]
        : [
            { transform: place(de), easing: 'ease-out' },
            { transform: place(mi, 0, 1.08), offset: 0.5, easing: 'ease-in' },
            { transform: place(a) },
          ],
      o,
    )
    if (v.tour) piece.current!.animate([{ transform: `rotateY(${v.tour === 'montre' ? 180 : 0}deg)` }, { transform: `rotateY(${v.tour === 'montre' ? 0 : 180}deg)` }], { ...o, easing: 'ease-in-out' })
    an.onfinish = () => {
      v.fin?.()
      fini()
    }
    return () => an.cancel()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div ref={boite} className={styles.vol}>
      <div ref={piece} className={styles.volPiece}>
        {v.carte && (
          <div className={styles.volFace}>
            <Carte carte={v.carte} paquet={paquet} />
          </div>
        )}
        <div className={v.carte ? styles.volDos : styles.volFace}>
          <Carte dos={dos} />
        </div>
      </div>
    </div>
  )
})

export const Vols = forwardRef<VolsRef, { paquet: Paquet; dos: Dos }>(function Vols({ paquet, dos }, ref) {
  const [vols, setVols] = useState<{ id: number; v: Vol }[]>([])
  const suite = useRef(0)
  useImperativeHandle(ref, () => ({
    lance: (v) => setVols((l) => [...l, { id: ++suite.current, v }]),
    vide: () => setVols([]),
  }))
  return (
    <div className={styles.vols}>
      {vols.map(({ id, v }) => (
        <Un key={id} v={v} paquet={paquet} dos={dos} fini={() => setVols((l) => l.filter((x) => x.id !== id))} />
      ))}
    </div>
  )
})
