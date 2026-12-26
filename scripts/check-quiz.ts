/**
 * Contrôle des packs, de la mémoire du tirage et du thème libre (sans appel réel à l'API).
 * Lancer : npm run check:quiz
 */
import { readFileSync } from 'node:fs'
import { generateQuiz, type Appel } from '../server/quiz-gen'
import { normalise, proche } from '../src/game/quiz/dedupe'
import { draw } from '../src/game/quiz/engine'
import { THEME_IDS, type QuizQuestion } from '../src/game/quiz/types'

const PAR_THEME = 300
const erreurs: string[] = []
const verifie = (cond: unknown, msg: string) => void (cond || erreurs.push(msg))

// ── Packs ──
const packs = THEME_IDS.filter((t) => t !== 'mix' && t !== 'custom').map(
  (theme) => [theme, (JSON.parse(readFileSync(`public/quiz/packs/${theme}.json`, 'utf8')) as { questions: QuizQuestion[] }).questions] as const,
)
const toutes = packs.flatMap(([, q]) => q)
const ids = new Set<string>()
const places = [0, 0, 0, 0]
for (const [theme, questions] of packs) {
  verifie(questions.length >= PAR_THEME, `${theme} : ${questions.length} questions au lieu de ${PAR_THEME}`)
  for (const q of questions) {
    verifie(!ids.has(q.id), `${q.id} : identifiant en double`)
    ids.add(q.id)
    verifie(q.choices.length === 4 && new Set(q.choices.map(normalise)).size === 4 && q.choices.every((c) => c.trim()), `${q.id} : 4 propositions distinctes attendues`)
    verifie(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4, `${q.id} : bonne réponse hors liste`)
    verifie(q.prompt.length <= 130, `${q.id} : énoncé trop long (${q.prompt.length})`)
    verifie(q.choices.every((c) => c.length <= 40), `${q.id} : proposition trop longue`)
    const rep = normalise(q.choices[q.correct] ?? '')
    verifie(rep.length < 5 || !` ${normalise(q.prompt)} `.includes(` ${rep} `), `${q.id} : la réponse est dans l'énoncé`)
    places[q.correct]++
  }
}
verifie(Math.min(...places) > toutes.length * 0.2, `bonnes réponses mal réparties : ${places.join(' / ')}`)
const enonces = toutes.map((q) => ({ id: q.id, prompt: q.prompt, answer: q.choices[q.correct] }))
for (let i = 0; i < enonces.length; i++)
  for (let j = i + 1; j < enonces.length; j++) if (proche(enonces[i], enonces[j])) erreurs.push(`${enonces[i].id} ≈ ${enonces[j].id} : ${enonces[i].prompt} / ${enonces[j].prompt}`)

// ── Un même salon : aucune répétition tant que le thème n'est pas épuisé, Mix compris ──
let vues: string[] = []
const joue = (pool: QuizQuestion[], n: number) => {
  const tirees = draw(pool, n, Math.random, vues)
  vues = [...vues.filter((id) => !tirees.some((q) => q.id === id)), ...tirees.map((q) => q.id)]
  return tirees
}
for (const [theme, pool] of packs) {
  vues = []
  const posees = new Set<string>()
  const parties = Math.floor(pool.length / 10)
  for (let p = 0; p < parties; p++) {
    const tirees = joue(pool, 10)
    verifie(new Set(tirees.map((q) => normalise(q.choices[q.correct]))).size === tirees.length || p === parties - 1, `${theme} : deux fois la même bonne réponse dans une partie`)
    for (const q of tirees) posees.add(q.id)
  }
  verifie(posees.size === parties * 10, `${theme} : ${parties * 10 - posees.size} répétitions sur ${parties} parties`)
}
vues = []
const sport = new Set(joue(packs[2][1], 20).map((q) => q.id))
verifie(!joue(toutes, 20).some((q) => sport.has(q.id)), 'Mix : repose une question vue dans son thème')

// ── Thème libre, avec une API simulée ──
const message = (content: unknown[], stop_reason = 'end_turn') => ({ content, stop_reason }) as never
const texte = (t: string) => ({ type: 'text', text: t })
const villes = ['Abidjan', 'Bouaké', 'Korhogo', 'Daloa', 'Man', 'Gagnoa']
let etape = 0
const appel: Appel = async (params) => {
  etape++
  if (params.tools)
    return message([
      { type: 'web_search_tool_result', content: villes.map((_, i) => ({ url: `https://www.source.test/${i}/` })) },
      texte([...villes.map((v, i) => `${v} est la ville ${i} ||| https://source.test/${i}`), 'Fait inventé ||| https://ailleurs.test/x'].join('\n')),
    ])
  const prompt = String(params.messages[0].content)
  if (prompt.startsWith('Écris')) {
    verifie(!prompt.includes('inventé'), 'thème libre : un fait sans source dans les résultats est passé')
    const brouillon = villes.map((v, i) => ({ fait: i, question: `Ville numéro ${i} du test ?`, bonne: v, fausse1: 'A', fausse2: 'B', fausse3: 'C', difficulte: 'normal' }))
    return message([texte(JSON.stringify({ questions: brouillon }))])
  }
  // Le vérificateur refuse la question 0 (deux réponses justes)
  const avis = [...prompt.matchAll(/Question (\d+) : .*\n((?: {2}\d\) .*\n){4})/g)].map(([, n, choix]) => {
    const juste = choix.split('\n').findIndex((l) => villes.includes(l.slice(5)))
    return { numero: Number(n), justes: n === '0' ? [juste, (juste + 1) % 4] : [juste] }
  })
  return message([texte(JSON.stringify({ avis }))])
}
const libre = await generateQuiz('villes', 10, [], appel)
verifie(etape === 3 && libre.length === 5, `thème libre : 5 questions vérifiées attendues, ${libre.length}`)
verifie(libre.every((q) => villes.includes(q.choices[q.correct])), 'thème libre : bonne réponse déplacée')
const refus = async (a: Appel, evite = [] as { prompt: string; answer: string }[]) => generateQuiz('villes', 10, evite, a).then(() => '', (e: Error) => e.message)
verifie((await refus(async () => message([texte('rien')]))).startsWith('Pas assez'), 'thème libre : sans source, pas de partie')
verifie((await refus(appel, libre.map((q) => ({ prompt: q.prompt, answer: q.choices[q.correct] })))).startsWith('Pas assez'), 'thème libre : une question déjà posée revient')
verifie((await refus(async () => message([], 'refusal'))).startsWith('Thème refusé'), 'thème libre : refus non signalé')

if (erreurs.length) {
  console.error(erreurs.slice(0, 80).join('\n'))
  console.error(`${erreurs.length} erreur(s)`)
  process.exitCode = 1
} else console.log(`check:quiz ok : ${toutes.length} questions, thème libre vérifié`)
