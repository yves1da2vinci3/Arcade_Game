import type { RoomView } from '../../net/bus'
import { DEFAULT_BOXE_SETTINGS } from '../../game/boxe/arenas'
import { DEFAULT_CHASE_SETTINGS } from '../../game/chase/types'
import { DEFAULT_CARTES_SETTINGS } from '../../game/cartes/types'
import { DEFAULT_DODGE_SETTINGS } from '../../game/dodge/types'
import { DEFAULT_QUIZ_SETTINGS } from '../../game/quiz/types'

/** Salle fictive des pages /dev : partie en cours, sans serveur ni téléphone. `v` : ce qui change pour la page. */
export const salleFictive = (v: Partial<RoomView>): RoomView => ({
  code: '0000',
  joinUrl: 'http://localhost:5173/play?room=0000',
  stage: 'combat',
  mode: 'boxe',
  boxe: DEFAULT_BOXE_SETTINGS,
  quiz: DEFAULT_QUIZ_SETTINGS,
  dodge: DEFAULT_DODGE_SETTINGS,
  chase: DEFAULT_CHASE_SETTINGS,
  relais: { niveau: 5, map: 'crepuscule', jouee: 'crepuscule' },
  cartes: DEFAULT_CARTES_SETTINGS,
  slots: Array(6).fill(null),
  bots: { count: 0, level: 'normal' },
  roster: [],
  quick: false,
  game: 1,
  training: false,
  consoleOnline: true,
  arenaPick: false,
  result: null,
  quizResult: null,
  dodgeResult: null,
  chaseResult: null,
  relaisResult: null,
  cartesResult: null,
  quizGenerating: false,
  quizGenError: null,
  ...v,
})
