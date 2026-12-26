/** Règles du Quiz Éclair, sans React : pioche, barème, bots, classement (cahier quiz § 4.5 et § 5). */
import type { BotLevel } from '../config'
import { normalise } from './dedupe'
import type { AvatarId, QuizQuestion, QuizResult, SpecialKind } from './types'

type Rng = () => number

const BASE_POINTS = 1000
const MIN_POINTS = 500
export const VOL_BONUS = 250

function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Tire `count` questions : d'abord les jamais vues, puis les plus anciennes (`seen` : ids, la plus ancienne en tête).
 * Deux questions d'une partie n'ont pas la même bonne réponse. L'ordre des propositions est mélangé.
 */
export function draw(pool: QuizQuestion[], count: number, rng: Rng = Math.random, seen: string[] = []): QuizQuestion[] {
  const ids = new Set<string>()
  const unique = pool.filter((q) => (ids.has(q.id) ? false : (ids.add(q.id), true)))
  const age = new Map(seen.map((id, i) => [id, i]))
  const sorted = shuffle(unique, rng).sort((a, b) => (age.get(a.id) ?? -1) - (age.get(b.id) ?? -1))
  const answers = new Set<string>()
  const picked: QuizQuestion[] = []
  const skipped: QuizQuestion[] = []
  for (const q of sorted) {
    if (picked.length >= count) break
    const answer = normalise(q.choices[q.correct])
    if (answers.has(answer)) skipped.push(q)
    else {
      answers.add(answer)
      picked.push(q)
    }
  }
  return shuffle([...picked, ...skipped.slice(0, count - picked.length)], rng).map((q) => {
    const order = shuffle([0, 1, 2, 3], rng)
    return { ...q, choices: order.map((k) => q.choices[k]) as QuizQuestion['choices'], correct: order.indexOf(q.correct) }
  })
}

/** La question spéciale de la partie (jamais la première), ou rien. */
export function pickSpecial(count: number, enabled: boolean, rng: Rng = Math.random): { index: number; kind: SpecialKind } | null {
  if (!enabled || count < 2) return null
  return { index: 1 + Math.floor(rng() * (count - 1)), kind: rng() < 0.5 ? 'double' : 'vol' }
}

/** Points d'une bonne réponse : 1000 à t = 0, 500 à la fin du timer ; ×2 en double. */
export function points(elapsed: number, duration: number, special: SpecialKind | null) {
  const k = Math.min(1, Math.max(0, elapsed / duration))
  const base = Math.round(BASE_POINTS - (BASE_POINTS - MIN_POINTS) * k)
  return special === 'double' ? base * 2 : base
}

const BOT_PLAN: Record<BotLevel, { accuracy: number; delay: [number, number] }> = {
  facile: { accuracy: 0.4, delay: [0.55, 0.92] },
  normal: { accuracy: 0.65, delay: [0.3, 0.65] },
  fort: { accuracy: 0.85, delay: [0.12, 0.4] },
}

/** Réponse d'un bot : à quel moment (s) et quelle proposition. */
export function botPlan(level: BotLevel, duration: number, correct: number, rng: Rng = Math.random) {
  const p = BOT_PLAN[level]
  const at = duration * (p.delay[0] + (p.delay[1] - p.delay[0]) * rng())
  const right = rng() < p.accuracy
  const wrong = [0, 1, 2, 3].filter((i) => i !== correct)
  return { at, choice: right ? correct : wrong[Math.floor(rng() * 3)] }
}

export interface QuizPlayer {
  slot: number
  name: string
  color: string
  avatar: AvatarId
  bot?: BotLevel
  /** Ordre d'arrivée dans la salle (dernier départage). */
  order: number
  score: number
  good: number
  /** Temps cumulé des réponses données (s). */
  timeSum: number
  answers: number
}

/** Classement : points, puis bonnes réponses, puis temps cumulé, puis ordre d'arrivée. */
export function rank(players: QuizPlayer[]): QuizPlayer[] {
  return [...players].sort((a, b) => b.score - a.score || b.good - a.good || a.timeSum - b.timeSum || a.order - b.order)
}

const TITLES = ['Cerveau de la soirée', 'Presque !', 'Sur le podium', 'Bien tenté', 'Peut mieux faire', 'À revoir']

export function buildResult(players: QuizPlayer[], total: number): QuizResult {
  const ranking = rank(players).map((p, i) => ({
    slot: p.slot,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    bot: p.bot,
    rank: i + 1,
    score: p.score,
    good: p.good,
    total,
    avgTime: p.answers ? p.timeSum / p.answers : 0,
  }))
  const titles = ranking.map((e, i) => ({ slot: e.slot, label: i === ranking.length - 1 && i > 0 ? 'À revoir' : TITLES[i] }))
  const fastest = ranking.filter((e) => e.good > 0).sort((a, b) => a.avgTime - b.avgTime)[0]
  if (fastest && ranking.length > 1) titles.push({ slot: fastest.slot, label: 'Doigts de l’éclair' })
  return { ranking, titles }
}
