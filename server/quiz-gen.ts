/**
 * Quiz à thème libre (clé env ANTHROPIC_API_KEY). Trois étapes, pour ne rien inventer :
 * chercher des faits sur le web, écrire les questions à partir de ces seuls faits, puis les faire vérifier.
 * On préfère une partie plus courte à une question fausse.
 */
import Anthropic from '@anthropic-ai/sdk'
import { proche, type Enonce } from '../src/game/quiz/dedupe.ts'
import type { QuizQuestion } from '../src/game/quiz/types.ts'

const MODEL = 'claude-haiku-5-5'
/** Attente maximale, recherche comprise. */
const DELAI = 150_000
/** En dessous, pas de partie. */
const MINIMUM = 4

type Params = Anthropic.MessageCreateParamsNonStreaming
/** L'appel à l'API, remplaçable dans check:quiz. */
export type Appel = (params: Params, signal: AbortSignal) => Promise<Anthropic.Message>

const appelApi: Appel = (params, signal) => new Anthropic().messages.create(params, { signal })

interface Fait {
  texte: string
  url: string
}

const texteDe = (m: Anthropic.Message) => m.content.map((b) => (b.type === 'text' ? b.text : '')).join('')

function termine(m: Anthropic.Message) {
  if (m.stop_reason === 'refusal') throw new Error('Thème refusé par l’IA. Essayez autrement.')
  if (m.stop_reason !== 'end_turn') throw new Error('Réponse de l’IA incomplète. Relancez.')
  return m
}

const cleUrl = (u: string) => u.trim().replace(/^https?:\/\/(www\.)?/, '').replace(/[/#]+$/, '')

/** Faits trouvés sur le web. Un fait dont l'adresse n'est pas dans les résultats est jeté. */
async function chercher(appel: Appel, signal: AbortSignal, theme: string, voulu: number, evite: Enonce[]): Promise<Fait[]> {
  const deja = evite.length
    ? `\nDéjà posé lors de parties précédentes : cherche d'AUTRES aspects du thème.\n${evite.slice(-80).map((e) => `- ${e.prompt} (${e.answer})`).join('\n')}`
    : ''
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Thème d'un quiz de soirée, choisi par les joueurs : « ${theme} »
Cherche sur le web des faits sûrs et variés sur ce thème, en français ou dans la langue des meilleures sources.
Rends ${Math.round(voulu * 1.6)} faits, un par ligne, au format exact : FAIT ||| adresse de la page où tu l'as lu
Chaque fait est une phrase complète et précise (noms, dates). Uniquement ce que la page dit : rien de mémoire. Pas de rumeur, rien sur la vie privée. Si le thème n'existe pas ou que les sources manquent, rends moins de lignes, ou aucune.${deja}`,
    },
  ]
  const contenu: Anthropic.ContentBlock[] = []
  let reponse: Anthropic.Message
  for (let tour = 0; ; tour++) {
    reponse = await appel(
      {
        model: MODEL,
        max_tokens: 16_000,
        output_config: { effort: 'low' },
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6, allowed_callers: ['direct'] }],
        messages,
      },
      signal,
    )
    contenu.push(...reponse.content)
    if (reponse.stop_reason !== 'pause_turn' || tour >= 3) break
    messages.push({ role: 'assistant', content: reponse.content })
  }
  termine(reponse)

  const sources = new Set<string>()
  for (const b of contenu) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) sources.add(cleUrl(r.url))
  return texteDe(reponse)
    .split('\n')
    .flatMap((ligne) => {
      const [texte, url] = ligne.split('|||').map((s) => s.trim())
      const adresse = url?.match(/https?:\/\/[^\s)\]>]+/)?.[0]
      return texte && adresse && sources.has(cleUrl(adresse)) ? [{ texte: texte.replace(/^[-*\d.\s]+(?=\D)/, ''), url: adresse }] : []
    })
}

/** Appel sans outil, réponse au format imposé. */
async function demander<T>(appel: Appel, signal: AbortSignal, prompt: string, liste: string, objet: Record<string, unknown>): Promise<T[]> {
  const m = termine(
    await appel(
      {
        model: MODEL,
        max_tokens: 16_000,
        output_config: {
          effort: 'medium',
          format: {
            type: 'json_schema',
            schema: {
              type: 'object',
              additionalProperties: false,
              required: [liste],
              properties: { [liste]: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(objet), properties: objet } } },
            },
          },
        },
        messages: [{ role: 'user', content: prompt }],
      },
      signal,
    ),
  )
  return (JSON.parse(texteDe(m)) as Record<string, T[]>)[liste]
}

interface Brouillon {
  fait: number
  question: string
  bonne: string
  fausse1: string
  fausse2: string
  fausse3: string
  difficulte: 'easy' | 'normal' | 'hard'
}

const chaine = { type: 'string' }
const entier = { type: 'integer' }

function melange<T>(list: T[]) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const empreinte = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36)

async function ecrire(appel: Appel, signal: AbortSignal, theme: string, faits: Fait[], evite: Enonce[]): Promise<QuizQuestion[]> {
  const liste = faits.map((f, i) => `${i}. ${f.texte}`).join('\n')
  const brouillons = await demander<Brouillon>(
    appel,
    signal,
    `Écris un quiz à choix multiples en français sur « ${theme} », une question au plus par fait de la liste.
La bonne réponse vient du fait, et de lui seul. Les trois fausses sont du même type, plausibles et vraiment fausses. La réponse ne figure pas dans la question. Question de 110 caractères au plus, propositions de 34 au plus. « fait » est le numéro du fait utilisé. Laisse de côté un fait qui ne donne pas une question claire.

${liste}`,
    'questions',
    { fait: entier, question: chaine, bonne: chaine, fausse1: chaine, fausse2: chaine, fausse3: chaine, difficulte: { type: 'string', enum: ['easy', 'normal', 'hard'] } },
  )

  const retenues: { q: QuizQuestion; fait: Fait }[] = []
  for (const b of brouillons) {
    const fait = faits[b.fait]
    const choix = [b.bonne, b.fausse1, b.fausse2, b.fausse3].map((c) => c.trim())
    const prompt = b.question.trim()
    if (!fait || !prompt || choix.some((c) => !c) || new Set(choix.map((c) => c.toLowerCase())).size < 4) continue
    const enonce = { prompt, answer: choix[0] }
    if (evite.some((e) => proche(e, enonce)) || retenues.some(({ q }) => proche({ prompt: q.prompt, answer: q.choices[q.correct] }, enonce))) continue
    const choices = melange(choix) as QuizQuestion['choices']
    retenues.push({ fait, q: { id: `libre-${empreinte(prompt)}`, prompt, choices, correct: choices.indexOf(choix[0]), difficulty: b.difficulte } })
  }
  if (!retenues.length) return []

  // Vérificateur à part : il ne connaît pas la réponse attendue
  const avis = await demander<{ numero: number; justes: number[] }>(
    appel,
    signal,
    `Tu vérifies un quiz avant qu'il soit joué. Pour chaque question, donne dans « justes » les numéros (0 à 3) de TOUTES les propositions qui sont exactes ET prouvées par la source citée sous la question. Liste vide si la source ne permet pas de trancher, si la question est ambiguë, ou si tu sais que la source se trompe. N'utilise pas ta mémoire pour combler un trou de la source. Sois sévère.

${retenues.map(({ q, fait }, i) => `Question ${i} : ${q.prompt}\n${q.choices.map((c, k) => `  ${k}) ${c}`).join('\n')}\n  Source : ${fait.texte}`).join('\n\n')}`,
    'avis',
    { numero: entier, justes: { type: 'array', items: entier } },
  )
  return retenues.filter(({ q }, i) => avis.some((a) => a.numero === i && a.justes.length === 1 && a.justes[0] === q.correct)).map(({ q }) => q)
}

function enFrancais(e: unknown): Error {
  if (e instanceof Anthropic.APIUserAbortError || (e instanceof Error && e.name === 'TimeoutError')) return new Error('La recherche a pris trop de temps. Relancez.')
  if (e instanceof Anthropic.AuthenticationError) return new Error('Clé Anthropic refusée.')
  if (e instanceof Anthropic.RateLimitError) return new Error('Trop de demandes à la fois. Réessayez dans une minute.')
  if (e instanceof Anthropic.BadRequestError && /web.?search/i.test(e.message)) return new Error('Recherche web non activée dans la console Anthropic.')
  if (e instanceof Anthropic.APIError) return new Error(`Anthropic ${e.status ?? 'injoignable'}. Réessayez.`)
  if (e instanceof SyntaxError) return new Error('Réponse de l’IA illisible. Relancez.')
  return e instanceof Error ? e : new Error('Génération impossible.')
}

/** Jusqu'à `count` questions vérifiées sur le thème, jamais proches de celles de `evite`. */
export async function generateQuiz(theme: string, count: number, evite: Enonce[] = [], appel?: Appel): Promise<QuizQuestion[]> {
  if (!appel && !process.env.ANTHROPIC_API_KEY?.trim()) throw new Error('Clé Anthropic manquante (ANTHROPIC_API_KEY).')
  const signal = AbortSignal.timeout(DELAI)
  const sujet = theme.replace(/[«»"]/g, '’')
  try {
    const voulu = Math.ceil(count * 1.5)
    const faits = await chercher(appel ?? appelApi, signal, sujet, voulu, evite)
    const questions = faits.length >= MINIMUM ? await ecrire(appel ?? appelApi, signal, sujet, faits, evite) : []
    if (questions.length < MINIMUM) throw new Error('Pas assez de sources sûres sur ce thème. Essayez un thème plus large.')
    return questions.slice(0, count)
  } catch (e) {
    throw enFrancais(e)
  }
}
