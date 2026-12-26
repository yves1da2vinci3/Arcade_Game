/** Morceaux communs aux deux manettes de cartes. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { listen } from '../../../net/bus'
import type { CartesEtat, CartesMain } from '../../../game/cartes/types'

/** État public de la table et main du joueur, envoyés par la TV. */
export function useCartes<E extends CartesEtat>(slot: number) {
  const [etat, setEtat] = useState<E | null>(null)
  const [main, setMain] = useState<CartesMain | null>(null)
  useEffect(
    () =>
      listen((m) => {
        if (m.t === 'cartes:etat') setEtat(m.s as E)
        else if (m.t === 'cartes:main' && m.m.slot === slot) setMain(m.m)
      }),
    [slot],
  )
  return { etat, main }
}

/** Largeur de carte qui remplit le mieux la zone pour `n` cartes, sans défilement. `zone` : à poser en `ref`, elle peut apparaître plus tard. */
export function useTaille(n: number, ecart: number, max: number) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [zone, setZone] = useState({ l: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return
    const lis = () => setZone({ l: el.clientWidth, h: el.clientHeight })
    lis()
    const o = new ResizeObserver(lis)
    o.observe(el)
    return () => o.disconnect()
  }, [el])
  let mieux = { l: 0, colonnes: 1 }
  for (let c = 1; c <= Math.max(1, n); c++) {
    const rangs = Math.ceil(n / c)
    const l = Math.min(max, (zone.l - ecart * (c - 1)) / c, ((zone.h - ecart * (rangs - 1)) / rangs) * (5 / 7))
    if (l > mieux.l) mieux = { l, colonnes: c }
  }
  return { l: Math.floor(mieux.l), colonnes: mieux.colonnes, zone: setEl }
}

/** Glisser vers le haut ou taper : le même ordre. */
export function useGeste(joue: (id: number) => void) {
  const depart = useRef<{ id: number; y: number; x: number; el: HTMLElement } | null>(null)
  return (id: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      depart.current = { id, x: e.clientX, y: e.clientY, el: e.currentTarget }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: () => undefined,
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = depart.current
      depart.current = null
      if (!d || d.id !== id) return
      const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
      if (dy < -30 || Math.hypot(dx, dy) < 14) joue(id)
    },
    onPointerCancel: () => {
      depart.current = null
    },
  })
}
