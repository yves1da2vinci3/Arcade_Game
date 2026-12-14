/**
 * Génération QCM via Anthropic Messages API (clé env ANTHROPIC_API_KEY).
 * Pas de SDK — fetch brut.
 */
import type { QuizQuestion } from '../src/game/quiz/types.ts'

const MODEL = 'claude-haiku-4-5-20251001'

function valid(q: unknown): q is QuizQuestion {
  if (!q || typeof q !== 'object') return false
  const o = q as QuizQuestion
  return (
    typeof o.prompt === 'string' &&
    o.prompt.trim().length > 0 &&
    Array.isArray(o.choices) &&
    o.choices.length === 4 &&
    o.choices.every((c) => typeof c === 'string' && c.trim().length > 0) &&
    Number.isInteger(o.correct) &&
    o.correct >= 0 &&
    o.correct < 4
  )
}

function parseQuestions(text: string): QuizQuestion[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) throw new Error('Réponse IA invalide (pas de JSON).')
  const raw = JSON.parse(text.slice(start, end + 1)) as unknown
  if (!Array.isArray(raw)) throw new Error('Réponse IA invalide (pas un tableau).')
  const out: QuizQuestion[] = []
  for (let i = 0; i < raw.length; i++) {
    const q = raw[i]
    if (!valid(q)) continue
    out.push({
      id: typeof q.id === 'string' && q.id ? q.id : `gen-${i + 1}`,
      prompt: q.prompt.trim(),
      choices: q.choices.map((c) => String(c).trim()) as [string, string, string, string],
      correct: q.correct,
      difficulty: q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'normal',
    })
  }
  return out
}

/** Génère `count` QCM FR sur le thème. */
export async function generateQuiz(theme: string, count: number): Promise<QuizQuestion[]> {
  const key = process.env.ANTHROPIC_API_KEY?.trim()
  if (!key) throw new Error('Clé Anthropic manquante (ANTHROPIC_API_KEY).')

  const prompt = `Tu génères un quiz party en français.
Thème: « ${theme.replace(/"/g, "'")} »
Produis exactement ${count} questions QCM.
Réponds UNIQUEMENT avec un JSON array, sans markdown, de la forme:
[{"id":"q1","prompt":"...","choices":["A","B","C","D"],"correct":0,"difficulty":"normal"}]
Règles:
- prompt clair, une seule bonne réponse
- choices: exactement 4 strings distinctes
- correct: index 0..3 de la bonne réponse
- difficulté: easy|normal|hard, mélange
- culture générale accessible à des adultes en soirée, pas trop niche
- pas de questions piège ambiguës`

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Anthropic ${res.status}${body ? `: ${body.slice(0, 120)}` : ''}`)
  }

  const data = (await res.json()) as { content?: { type: string; text?: string }[] }
  const text = data.content?.find((c) => c.type === 'text')?.text ?? ''
  const questions = parseQuestions(text)
  if (questions.length < Math.min(count, 4)) throw new Error(`Trop peu de questions valides (${questions.length}).`)
  return questions.slice(0, count)
}
