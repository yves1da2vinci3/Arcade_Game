import { createContext, useContext } from 'react'
import type { BoxingSim } from './sim'

export const SimContext = createContext<BoxingSim | null>(null)

export function useSim(): BoxingSim {
  const sim = useContext(SimContext)
  if (!sim) throw new Error('useSim doit être utilisé sous <SimContext.Provider>')
  return sim
}
