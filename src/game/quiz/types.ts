/** Types du Quiz Éclair (cf. docs/cahier_de_charges_quiz.md). Sans dépendance : importés aussi par le serveur de salle. */

export type ThemeId = 'culture' | 'cinema' | 'sport' | 'musique' | 'sciences' | 'geo' | 'histoire' | 'nature' | 'tech' | 'mix' | 'custom'
export type AvatarId = 'fox' | 'owl' | 'cat' | 'bot' | 'chameleon' | 'raccoon' | 'panda' | 'wolf' | 'parrot'
/** Ambiance musicale du quiz (synthétisée). */
export type QuizBed = 'studio' | 'nuit' | 'pixel' | 'pulse'

export const THEME_IDS: ThemeId[] = ['culture', 'cinema', 'sport', 'musique', 'sciences', 'geo', 'histoire', 'nature', 'tech', 'mix', 'custom']
export const AVATAR_IDS: AvatarId[] = ['fox', 'owl', 'cat', 'bot', 'chameleon', 'raccoon', 'panda', 'wolf', 'parrot']
export const QUIZ_BEDS: QuizBed[] = ['studio', 'nuit', 'pixel', 'pulse']
export const QUIZ_BED_INFO: { id: QuizBed; name: string }[] = [
  { id: 'studio', name: 'Studio' },
  { id: 'nuit', name: 'Nuit' },
  { id: 'pixel', name: 'Pixel' },
  { id: 'pulse', name: 'Pulse' },
]

export const QUIZ_COUNTS = [8, 10, 12] as const
export const QUIZ_DURATIONS = [12, 15, 18] as const
/** Longueur max du thème libre (hôte). */
export const CUSTOM_THEME_MAX = 80

/** Réglages de partie, choisis par l'hôte au salon. */
export interface QuizSettings {
  theme: ThemeId
  /** Texte libre si theme === 'custom' (génération Anthropic au Lancer). */
  customTheme: string
  count: (typeof QUIZ_COUNTS)[number]
  /** Secondes par question. */
  duration: (typeof QUIZ_DURATIONS)[number]
  /** Une question spéciale par partie (double points ou vol). */
  specials: boolean
  /** Lit musical (Studio / Nuit / Pixel / Pulse). */
  bed: QuizBed
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = { theme: 'mix', customTheme: '', count: 10, duration: 15, specials: true, bed: 'studio' }

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface QuizQuestion {
  id: string
  prompt: string
  /** 4 libellés A–D. */
  choices: [string, string, string, string]
  /** Index de la bonne réponse (0–3). */
  correct: number
  difficulty?: Difficulty
}

export interface QuizPack {
  id: string
  theme: ThemeId
  locale: string
  questions: QuizQuestion[]
}

export type SpecialKind = 'double' | 'vol'

/** Phase de la manche, vue par les manettes. */
export type QuizPhase = 'intro' | 'question' | 'reveal' | 'transition'

export interface QuizAvatarPick {
  slot: number
  avatar: AvatarId
  locked: boolean
}

/** Diffusé par la console aux manettes. Le texte de la question n'y figure jamais. */
export interface QuizStateMsg {
  phase: QuizPhase
  /** Index de la question en cours (0…total-1). */
  q: number
  total: number
  timeLeft: number
  duration: number
  special: SpecialKind | null
  /** Places qui ont répondu à la question en cours. */
  answered: number[]
  /** En révélation seulement : bonne réponse et résultat de chaque place. */
  correct?: number
  outcomes?: { slot: number; choice: number | null; gained: number; score: number; rank: number }[]
}

export interface QuizResultEntry {
  slot: number
  name: string
  color: string
  avatar: AvatarId
  bot?: string
  rank: number
  score: number
  good: number
  total: number
  /** Temps moyen de réponse (s), sur les questions répondues. */
  avgTime: number
}

export interface QuizResult {
  ranking: QuizResultEntry[]
  titles: { label: string; slot: number }[]
}
