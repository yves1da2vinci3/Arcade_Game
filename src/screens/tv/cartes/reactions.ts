/** Réactions des mascottes : quel dessin pour quel moment. Plusieurs variantes, jamais la même deux fois de suite. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Effet } from '../../../components/cartes/Tete'

export type Moment = 'renvoi' | 'encaisse' | 'derniere' | 'oubli' | 'reussi' | 'rate' | 'grille'
/** `zoom` : la mascotte grossit ; `trois` : en trois à-coups, façon série télé. */
export const MOMENTS: Record<Moment, { variantes: Effet[]; duree: number; zoom: 'oui' | 'trois' }> = {
  renvoi: { variantes: ['lunettes', 'boom'], duree: 2100, zoom: 'oui' },
  encaisse: { variantes: ['larmes', 'fantome', 'brasier'], duree: 2600, zoom: 'oui' },
  derniere: { variantes: ['flammes', 'coeur'], duree: 2600, zoom: 'trois' },
  oubli: { variantes: ['klaxon', 'clown'], duree: 2200, zoom: 'oui' },
  reussi: { variantes: ['laser', 'or'], duree: 2600, zoom: 'oui' },
  rate: { variantes: ['gris', 'fissure'], duree: 2600, zoom: 'oui' },
  grille: { variantes: ['grille', 'prison'], duree: 2600, zoom: 'oui' },
}

const avant: Partial<Record<Moment, Effet>> = {}
export function variante(m: Moment): Effet {
  const choix = MOMENTS[m].variantes.filter((v) => v !== avant[m])
  return (avant[m] = choix[Math.floor(Math.random() * choix.length)])
}

export interface Reaction {
  effet: Effet
  zoom?: 'oui' | 'trois'
}

/** Minuteurs annulés avec l'écran. */
export function useApres() {
  const ids = useRef(new Set<number>())
  useEffect(() => {
    const l = ids.current
    return () => l.forEach((id) => window.clearTimeout(id))
  }, [])
  return useCallback((ms: number, f: () => void) => {
    const id = window.setTimeout(() => {
      ids.current.delete(id)
      f()
    }, ms)
    ids.current.add(id)
  }, [])
}

/** Réaction en cours de chaque joueur ; la dernière remplace la précédente. */
export function useReactions() {
  const [reactions, set] = useState<Record<number, Reaction & { cle: number }>>({})
  const apres = useApres()
  const cle = useRef(0)
  const reagir = useCallback(
    (i: number, m: Moment, effet: Effet = variante(m)) => {
      const c = ++cle.current
      set((r) => ({ ...r, [i]: { effet, zoom: MOMENTS[m].zoom, cle: c } }))
      apres(MOMENTS[m].duree, () =>
        set((r) => {
          if (r[i]?.cle !== c) return r
          const { [i]: _, ...reste } = r
          return reste
        }),
      )
    },
    [apres],
  )
  return [reactions, reagir] as const
}
