/** Questions déjà posées sur cette TV, la plus ancienne en tête : un salon ne les revoit qu'une fois le thème épuisé. */

const CLE = 'arcade.quiz.vues'
/** Au-delà de tous les packs réunis : les thèmes libres ne font pas grossir la mémoire sans fin. */
const MAX = 6000

export function seen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** À appeler quand la question s'affiche : une partie quittée ne brûle pas les questions jamais vues. */
export function remember(id: string) {
  try {
    localStorage.setItem(CLE, JSON.stringify([...seen().filter((x) => x !== id), id].slice(-MAX)))
  } catch {
    // Stockage refusé (navigation privée) : on joue sans mémoire
  }
}
