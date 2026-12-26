import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { calme } from '../../../components/CarteJeu'
import { vibrate } from '../useController'
import styles from './Carrousel.module.css'

/** Attente après le lâcher avant de valider : un second balayage enchaîné ne valide pas la carte du milieu (ms). */
const VALIDE = 180

/**
 * Carrousel en relief : la carte du milieu est de face, ses voisines tournées et en retrait. Le doigt déplace les cartes directement
 * (transform écrit à la main, aucun rendu React pendant le geste), un ressort les cale au lâcher. En boucle à partir de quatre cartes.
 *
 * `onVu` : la carte du milieu change, pendant le geste. `onChoix` : le geste est fini. `onToucher` : appui sur la carte du milieu.
 */
export function Carrousel<T>({
  items,
  cle,
  index,
  rendre,
  onVu,
  onChoix,
  onToucher,
  ecart = 0.8,
  format,
  nom,
}: {
  items: readonly T[]
  cle: (t: T) => string
  /** Carte choisie : un changement venu d'ailleurs y amène le carrousel. */
  index: number
  rendre: (t: T, i: number) => ReactNode
  onVu?: (i: number) => void
  onChoix: (i: number) => void
  onToucher?: () => void
  /** Distance entre deux cartes, en largeurs de carte. */
  ecart?: number
  /** Largeur / hauteur d'une carte. */
  format: number
  nom: string
}) {
  const zone = useRef<HTMLDivElement>(null)
  const cartes = useRef<(HTMLDivElement | null)[]>([])
  const n = items.length
  const boucle = n >= 4
  const cb = useRef({ onVu, onChoix, onToucher })
  cb.current = { onVu, onChoix, onToucher }
  const m = useRef({ pos: index, v: 0, but: index, vu: index, large: 200, raf: 0, t: 0, attente: 0, choisi: index, doigt: null as null | { id: number; x: number; de: number; bouge: boolean; dernier: number; quand: number } })

  const rang = (i: number) => (boucle ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)))

  const pose = () => {
    const s = m.current
    for (let i = 0; i < n; i++) {
      const el = cartes.current[i]
      if (!el) continue
      let d = i - s.pos
      if (boucle) d -= Math.round(d / n) * n
      const a = Math.abs(d)
      const cache = a > 1.75
      el.style.visibility = cache ? 'hidden' : ''
      if (cache) continue
      const c = Math.max(-1, Math.min(1, d))
      el.style.transform = `translate3d(${(d * s.large * ecart).toFixed(1)}px,0,${(-Math.min(a, 1.5) * 130).toFixed(1)}px) rotateY(${(-c * 34).toFixed(2)}deg)`
      el.style.opacity = (a < 1 ? 1 - a * 0.42 : Math.max(0, 0.58 - (a - 1) * 0.8)).toFixed(3)
      el.style.zIndex = a < 0.5 ? '2' : '1'
    }
    const vu = rang(Math.round(s.pos))
    if (vu !== s.vu) {
      s.vu = vu
      cb.current.onVu?.(vu)
      if (s.doigt || s.raf) vibrate(8)
    }
  }

  const pas = (t: number) => {
    const s = m.current
    const dt = Math.min(0.034, (t - s.t) / 1000)
    s.t = t
    // Ressort juste amorti, à peine élastique
    const k = 190
    s.v += (-(s.pos - s.but) * k - s.v * 25) * dt
    s.pos += s.v * dt
    if (Math.abs(s.pos - s.but) < 0.0015 && Math.abs(s.v) < 0.02) {
      s.pos = s.but = rang(s.but)
      s.v = 0
      s.raf = 0
      return pose()
    }
    s.raf = requestAnimationFrame(pas)
    pose()
  }
  const vers = (but: number) => {
    const s = m.current
    s.but = boucle ? but : rang(but)
    if (calme()) {
      s.pos = s.but = rang(s.but)
      return pose()
    }
    if (s.raf) return
    s.t = performance.now()
    s.raf = requestAnimationFrame(pas)
  }
  const valide = () => {
    const s = m.current
    window.clearTimeout(s.attente)
    s.attente = 0
    const i = rang(s.but)
    if (i === s.choisi) return
    s.choisi = i
    cb.current.onChoix(i)
  }
  const aller = (but: number) => {
    const s = m.current
    vers(but)
    window.clearTimeout(s.attente)
    s.attente = window.setTimeout(valide, VALIDE)
  }

  // Taille des cartes : la plus grande qui tient, la tête du sujet comprise
  useLayoutEffect(() => {
    const z = zone.current!
    const mesure = () => {
      const h = Math.min(z.clientHeight * (format < 1 ? 0.86 : 0.98), (z.clientWidth * (format < 1 ? 0.7 : 0.84)) / format)
      m.current.large = h * format
      z.style.setProperty('--l', `${m.current.large}px`)
      pose()
    }
    mesure()
    const o = new ResizeObserver(mesure)
    o.observe(z)
    return () => o.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, format, ecart])

  useEffect(() => {
    const s = m.current
    if (s.doigt || s.attente || index === s.choisi) return
    s.choisi = index
    let d = index - s.but
    if (boucle) d -= Math.round(d / n) * n
    vers(s.but + d)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  // Écran fermé juste après un balayage : le choix compte quand même
  useEffect(
    () => () => {
      cancelAnimationFrame(m.current.raf)
      m.current.raf = 0
      if (m.current.attente) valide()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const s = m.current
    if (s.doigt || (e.pointerType === 'mouse' && e.button !== 0)) return
    cancelAnimationFrame(s.raf)
    s.raf = 0
    window.clearTimeout(s.attente)
    s.attente = 0
    s.v = 0
    s.doigt = { id: e.pointerId, x: e.clientX, de: s.pos, bouge: false, dernier: e.clientX, quand: e.timeStamp }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = m.current
    const f = s.doigt
    if (!f || f.id !== e.pointerId) return
    if (!f.bouge) {
      if (Math.abs(e.clientX - f.x) < 7) return
      f.bouge = true
      f.x = e.clientX
      zone.current!.setPointerCapture(e.pointerId)
    }
    const pasX = s.large * ecart
    let pos = f.de - (e.clientX - f.x) / pasX
    // Au bout de la liste, la carte résiste
    if (!boucle) pos = pos < 0 ? pos * 0.3 : pos > n - 1 ? n - 1 + (pos - n + 1) * 0.3 : pos
    const dt = Math.max(1, e.timeStamp - f.quand) / 1000
    s.v = s.v * 0.6 + (-(e.clientX - f.dernier) / pasX / dt) * 0.4
    f.dernier = e.clientX
    f.quand = e.timeStamp
    s.pos = pos
    pose()
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = m.current
    const f = s.doigt
    if (!f || f.id !== e.pointerId) return
    s.doigt = null
    if (!f.bouge) {
      const el = e.type === 'pointerup' ? (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rang]') as HTMLElement | null) : null
      let d = el ? Number(el.dataset.rang) - Math.round(s.pos) : 0
      if (boucle) d -= Math.round(d / n) * n
      aller(Math.round(s.pos) + d)
      if (el && d === 0) cb.current.onToucher?.()
      return
    }
    // Doigt arrêté avant de lâcher : pas d'élan
    if (e.timeStamp - f.quand > 80) s.v = 0
    const but = Math.round(s.pos + Math.max(-0.7, Math.min(0.7, s.v * 0.14)))
    s.v = Math.max(-9, Math.min(9, s.v))
    aller(but)
  }
  const touche = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') aller(Math.round(m.current.but) + (e.key === 'ArrowRight' ? 1 : -1))
    else if (e.key === 'Enter' || e.key === ' ') onToucher?.()
    else return
    e.preventDefault()
  }

  return (
    <div ref={zone} className={styles.zone} role="group" aria-roledescription="carrousel" aria-label={nom} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={touche}>
      {items.map((t, i) => (
        <div
          key={cle(t)}
          ref={(el) => {
            cartes.current[i] = el
          }}
          data-rang={i}
          className={styles.carte}
          // Carte de jeu : un peu plus bas que le milieu, la place du sujet qui dépasse
          style={{ aspectRatio: format, marginTop: format < 1 ? '5%' : 0 }}
        >
          {rendre(t, i)}
        </div>
      ))}
    </div>
  )
}

/** Points sous un carrousel : combien de cartes, et laquelle est au milieu. */
export function Points({ n, i }: { n: number; i: number }) {
  return (
    <div className={styles.points} aria-hidden>
      {Array.from({ length: n }, (_, k) => (
        <i key={k} data-on={k === i || undefined} />
      ))}
    </div>
  )
}
