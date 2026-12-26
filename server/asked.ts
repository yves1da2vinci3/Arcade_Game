/**
 * Questions déjà écrites pour chaque thème libre, gardées dans `questions.json` (dossier `DATA_DIR`, comme stats.ts).
 * Elles sont données au modèle à éviter.
 */
import fs from 'node:fs'
import path from 'node:path'
import { normalise, type Enonce } from '../src/game/quiz/dedupe.ts'
import type { QuizQuestion } from '../src/game/quiz/types.ts'

const PAR_THEME = 200
const THEMES = 50

export class AskedQuestions {
  private themes: [string, Enonce[]][] = []
  private file: string

  constructor(dir = process.env.DATA_DIR?.trim() || 'data') {
    this.file = path.resolve(dir, 'questions.json')
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as unknown
      if (Array.isArray(raw)) this.themes = raw.filter((t): t is [string, Enonce[]] => Array.isArray(t) && typeof t[0] === 'string' && Array.isArray(t[1]))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`  Mémoire des questions illisible : ${(e as Error).message}`)
    }
  }

  list(theme: string): Enonce[] {
    const key = normalise(theme)
    return this.themes.find(([k]) => k === key)?.[1] ?? []
  }

  /** Un disque plein ou protégé n'empêche jamais de jouer. */
  add(theme: string, questions: QuizQuestion[]) {
    const key = normalise(theme)
    const all = [...this.list(theme), ...questions.map((q) => ({ prompt: q.prompt, answer: q.choices[q.correct] }))].slice(-PAR_THEME)
    this.themes = [...this.themes.filter(([k]) => k !== key), [key, all] as [string, Enonce[]]].slice(-THEMES)
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.themes))
      fs.renameSync(`${this.file}.tmp`, this.file)
    } catch (e) {
      console.warn(`  Mémoire des questions non enregistrée : ${(e as Error).message}`)
    }
  }
}
