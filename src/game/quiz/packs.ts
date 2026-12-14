/** Packs de questions locaux (public/quiz/packs/{theme}.json) : rien ne sort du Wi-Fi du salon. */
import { THEME_IDS, type QuizPack, type QuizQuestion, type ThemeId } from './types'

const cache = new Map<ThemeId, Promise<QuizPack | null>>()

function loadPack(theme: ThemeId): Promise<QuizPack | null> {
  let p = cache.get(theme)
  if (!p) {
    p = fetch(`/quiz/packs/${theme}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<QuizPack>) : null))
      .catch(() => null)
    cache.set(theme, p)
  }
  return p
}

function valid(q: QuizQuestion) {
  return !!q && typeof q.prompt === 'string' && Array.isArray(q.choices) && q.choices.length === 4 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4
}

/** Questions disponibles pour un thème (Mix : tous les packs réunis). Custom = pack serveur, pas ici. */
export async function loadQuestions(theme: ThemeId): Promise<QuizQuestion[]> {
  if (theme === 'custom') return []
  const ids = theme === 'mix' ? THEME_IDS.filter((t) => t !== 'mix' && t !== 'custom') : [theme]
  const packs = await Promise.all(ids.map(loadPack))
  return packs.flatMap((p) => p?.questions ?? []).filter(valid)
}
