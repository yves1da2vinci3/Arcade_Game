import type { RoomView } from '../../net/bus'
import { GAMES, hasArenas } from '../../game/games'
import { DEFAULT_BOXE_SETTINGS } from '../../game/arenas'
import { DEFAULT_QUIZ_SETTINGS } from '../../game/quiz/types'
import { DEFAULT_DODGE_SETTINGS } from '../../game/dodge/types'
import { DEFAULT_CHASE_SETTINGS } from '../../game/chase/types'
import { PLAYER_PRESETS } from '../../game/config'
import type { GameMode } from '../../net/protocol'
import { MobileLobby } from '../mobile/MobileLobby'
import { TvLobby } from '../tv/TvLobby'

/**
 * Outil de développement : salon et choix de l'arène sans salle ni téléphone (/dev/arena).
 * ?screen=tv|phone : choix de l'arène, sur la TV ou le téléphone de l'hôte ; ?screen=salon|invite|tvsalon : salon du
 * téléphone de l'hôte, d'un autre joueur, ou de la TV.
 * ?game=boxe|quiz|dodge|chase|relais : jeu ; ?pick=<id d'arène>|random : arène en cours.
 */
export function DevArena() {
  const q = new URLSearchParams(location.search)
  const g = q.get('game') as GameMode | null
  const mode: GameMode = GAMES.some((x) => x.id === g) ? g! : 'boxe'
  const pick = q.get('pick') ?? 'random'
  const screen = q.get('screen') ?? 'tv'
  const slot = (i: number, host = false) => ({ slot: i, name: PLAYER_PRESETS[i].name, color: PLAYER_PRESETS[i].color, ready: i < 2, connected: true, host })
  const view: RoomView = {
    code: '0000',
    joinUrl: 'http://localhost:5173/play?room=0000',
    stage: 'salon',
    mode,
    boxe: { ...DEFAULT_BOXE_SETTINGS, ...(mode === 'boxe' ? { arena: pick as never } : {}) },
    quiz: DEFAULT_QUIZ_SETTINGS,
    dodge: { ...DEFAULT_DODGE_SETTINGS, ...(mode === 'dodge' ? { arena: pick as never } : {}) },
    chase: { ...DEFAULT_CHASE_SETTINGS, ...(mode === 'chase' ? { arena: pick as never } : {}) },
    slots: [slot(0, true), slot(1), null, null, null, null],
    bots: { count: 0, level: 'normal' },
    roster: [],
    quick: false,
    game: 0,
    training: false,
    consoleOnline: true,
    arenaPick: hasArenas(mode) && (screen === 'tv' || screen === 'phone'),
    result: null,
    quizResult: null,
    dodgeResult: null,
    chaseResult: null,
    relais: { niveau: 5, map: 'crepuscule', jouee: 'crepuscule' },
    relaisResult: null,
    quizGenerating: false,
    quizGenError: null,
  }
  if (screen.startsWith('tv')) return <TvLobby view={view} status="online" />
  const moi = view.slots[screen === 'invite' ? 1 : 0]!
  return <MobileLobby view={view} player={{ slot: moi.slot, name: moi.name, color: moi.color, host: moi.host }} onEdit={() => undefined} />
}
