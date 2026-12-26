/** Questions « presque pareilles » : même fait reformulé. Sert au tirage, au thème libre et à check:quiz. */

const MOTS_VIDES = new Set(
  'le la les un une des du de d l au aux en et ou a à est sont quel quelle quels quelles qui que quoi dans sur pour par avec ce cette ces son sa ses on il elle se s y ne pas plus comment combien lequel laquelle appelle nomme'.split(' '),
)

/** Minuscules, sans accents ni ponctuation. Les signes qui changent le sens (−10, ×, °) restent. */
export function normalise(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/-(?!\d)/g, ' ')
    .replace(/[^\p{L}\p{N}\p{S}%-]+/gu, ' ')
    .trim()
}

function mots(s: string) {
  return new Set(normalise(s).split(' ').filter((m) => m && !MOTS_VIDES.has(m)))
}

export interface Enonce {
  prompt: string
  answer: string
}

/** Mêmes mots à 85 % au moins, ou à moitié avec la même bonne réponse. */
export function proche(a: Enonce, b: Enonce) {
  const x = mots(a.prompt)
  const y = mots(b.prompt)
  let commun = 0
  for (const m of x) if (y.has(m)) commun++
  const part = commun / (x.size + y.size - commun || 1)
  return part >= 0.85 || (part >= 0.5 && normalise(a.answer) === normalise(b.answer))
}
