/**
 * Serveur de salle d'Arcade Party : places, hôte, étapes, reconnexion, relais des messages.
 * Il ne simule pas le combat (la console s'en charge) et ne connaît pas le transport :
 * le plugin Socket.io (server/plugin.ts) lui passe des `Peer`.
 */
import { BOT_NAMES, MAX_PLAYERS, PLAYER_PRESETS, RECONNECT_GRACE, type BotLevel } from '../src/game/config.ts'
import { BOXE_ARENA_PICKS, DEFAULT_BOXE_SETTINGS, type BoxeSettings } from '../src/game/boxe/arenas.ts'
import { BALL_IDS, DEFAULT_DODGE_SETTINGS, DODGE_ARENA_PICKS, type DodgeResult, type DodgeSettings } from '../src/game/dodge/types.ts'
import { CHASE_ARENA_PICKS, DEFAULT_CHASE_SETTINGS, type ChaseResult, type ChaseSettings } from '../src/game/chase/types.ts'
import { DEFAULT_RELAIS_SETTINGS, RELAIS_MAPS, RELAIS_NIVEAUX, relaisBots, type RelaisResult, type RelaisSettings } from '../src/game/relais/types.ts'
import { CARTES_CHOIX, DEFAULT_CARTES_SETTINGS, KEMS_JOUEURS, type CartesResult, type CartesSettings } from '../src/game/cartes/types.ts'
import {
  CUSTOM_THEME_MAX,
  DEFAULT_QUIZ_SETTINGS,
  QUIZ_BEDS,
  QUIZ_COUNTS,
  QUIZ_DURATIONS,
  THEME_IDS,
  type QuizQuestion,
  type QuizResult,
  type QuizSettings,
} from '../src/game/quiz/types.ts'
import {
  CONSOLE_BROADCAST,
  CONSOLE_TO_SLOT,
  type GameMode,
  PAD_TO_CONSOLE,
  type BusMsg,
  type HostCmd,
  type MatchResult,
  type RosterEntry,
  type RoomView,
  type SlotInfo,
  type Stage,
} from '../src/net/protocol.ts'
import { hasArenas } from '../src/game/games.ts'
import type { Db } from './db.ts'
import { generateQuiz } from './quiz-gen.ts'
import type { AskedQuestions } from './asked.ts'

export interface Peer {
  id: string
  send(msg: BusMsg): void
  /** Ferme la connexion (remplacée par une plus récente du même onglet). */
  drop?(): void
}

interface Slot {
  token: string
  name: string
  peer: Peer | null
  ready: boolean
  /** Ordre d'arrivée dans la salle (l'hôte est le plus ancien). */
  order: number
  lostAt: number | null
}

interface Room {
  code: string
  consoleToken: string
  console: Peer | null
  consoleLostAt: number | null
  /** Téléphones connectés à la salle, avec ou sans place. */
  pads: Map<string, { peer: Peer; token: string; tab?: string }>
  slots: (Slot | null)[]
  stage: Stage
  mode: GameMode
  boxe: BoxeSettings
  quiz: QuizSettings
  dodge: DodgeSettings
  chase: ChaseSettings
  relais: RelaisSettings
  cartes: CartesSettings
  quizResult: QuizResult | null
  dodgeResult: DodgeResult | null
  chaseResult: ChaseResult | null
  relaisResult: RelaisResult | null
  cartesResult: CartesResult | null
  /** Pack généré (thème custom) — hors RoomView. */
  quizQuestions: QuizQuestion[] | null
  quizGenerating: boolean
  quizGenError: string | null
  bots: { count: number; level: BotLevel }
  /** Le réglage des bots a été touché par l'hôte : on ne l'ajuste plus tout seul. */
  botsTouched: boolean
  roster: RosterEntry[]
  quick: boolean
  game: number
  /** Boxe Royale en mode Entraînement. */
  training: boolean
  /** Place de l'hôte qui a ouvert l'écran de choix de l'arène (null : fermé). Invalide si l'hôte change. */
  arenaPick: number | null
  result: MatchResult | null
  /** Compteur d'arrivées des téléphones. */
  seq: number
  /** Historique : numéro de la salle, de la partie en cours (0 : aucune), dernier signe de vie noté. */
  histo: { salle: number; partie: number; vue: number }
}

/** Une salle sans console depuis ce délai est fermée. */
const ROOM_TTL = 10 * 60
const NAME_MAX = 14

const token = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)

export class Hub {
  rooms = new Map<string, Room>()
  private peers = new Map<string, { room: Room; role: 'console' | 'pad' }>()

  constructor(
    private opts: {
      /** Adresse de base pour rejoindre (ex. http://192.168.1.20:5173). */
      baseUrl: () => string
      now?: () => number
      /** Serveurs STUN proposés pour la liaison directe. */
      ice?: string[]
      /** Historique des salles et des parties (server/db.ts). */
      db?: Db
      /** Questions déjà écrites par thème libre, à ne pas reposer. */
      asked?: AskedQuestions
    },
  ) {}

  private now() {
    return (this.opts.now ?? Date.now)() / 1000
  }

  /** Salles dont la console est connectée en ce moment. */
  online() {
    let n = 0
    for (const r of this.rooms.values()) if (r.console) n++
    return n
  }

  // ───────────────────────── Transport ─────────────────────────

  message(peer: Peer, msg: BusMsg) {
    if (!msg || typeof msg !== 'object') return
    if (msg.t === 'hello-console') return this.helloConsole(peer, msg.token, !!msg.resume)
    if (msg.t === 'hello-pad') return this.helloPad(peer, msg.room, msg.token, msg.tab)
    const link = this.peers.get(peer.id)
    if (!link) return
    const room = link.room
    if (link.role === 'console') this.fromConsole(room, peer, msg)
    else this.fromPad(room, peer, msg)
  }

  disconnect(peer: Peer) {
    const link = this.peers.get(peer.id)
    if (!link) return
    this.peers.delete(peer.id)
    const room = link.room
    if (link.role === 'console') {
      if (room.console?.id !== peer.id) return
      room.console = null
      room.consoleLostAt = this.now()
      this.opts.db?.vue(room.histo.salle, this.now())
    } else {
      room.pads.delete(peer.id)
      const s = this.slotOf(room, peer)
      if (s) {
        s.peer = null
        s.lostAt = this.now()
      }
    }
    this.broadcastRoom(room)
  }

  /** À appeler chaque seconde : libère les places perdues depuis plus de 30 s, ferme les salles abandonnées. */
  tick() {
    const now = this.now()
    for (const room of this.rooms.values()) {
      let changed = false
      room.slots.forEach((s, i) => {
        if (!s || s.lostAt === null) return
        changed = true // le compte à rebours affiché change
        if (now - s.lostAt < RECONNECT_GRACE) return
        room.slots[i] = null
        if (room.stage !== 'salon' && room.roster.some((r) => r.slot === i && !r.bot)) room.console?.send({ t: 'gone', p: i })
      })
      if (room.console && now - room.histo.vue >= 60) {
        room.histo.vue = now
        this.opts.db?.vue(room.histo.salle, now)
      }
      if (!room.console && room.consoleLostAt !== null && now - room.consoleLostAt > ROOM_TTL) {
        this.opts.db?.abandon(room.histo.partie, room.consoleLostAt)
        this.opts.db?.ferme(room.histo.salle, room.consoleLostAt)
        this.rooms.delete(room.code)
        for (const { peer } of room.pads.values()) this.peers.delete(peer.id)
        continue
      }
      if (changed) {
        this.autoBots(room)
        this.broadcastRoom(room)
      }
    }
  }

  // ───────────────────────── Console ─────────────────────────

  private helloConsole(peer: Peer, tok?: string, resume = false) {
    let room = tok ? [...this.rooms.values()].find((r) => r.consoleToken === tok) : undefined
    if (room) {
      if (room.console && room.console.id !== peer.id) this.peers.delete(room.console.id)
      // Console rechargée : la partie en cours est perdue, tout le monde revient au salon, les places restent.
      // Simple coupure réseau (même page, `resume`) : la partie continue là où elle en était.
      if (!resume) this.toSalon(room)
    } else {
      room = this.createRoom()
    }
    room.console = peer
    room.consoleLostAt = null
    this.peers.set(peer.id, { room, role: 'console' })
    peer.send({ t: 'welcome', token: room.consoleToken, code: room.code, slot: null, ice: this.opts.ice })
    this.broadcastRoom(room)
  }

  private createRoom(): Room {
    let code = ''
    do code = String(1000 + Math.floor(Math.random() * 9000))
    while (this.rooms.has(code))
    const room: Room = {
      code,
      consoleToken: token(),
      console: null,
      consoleLostAt: null,
      pads: new Map(),
      slots: Array(MAX_PLAYERS).fill(null),
      stage: 'salon',
      mode: 'boxe',
      boxe: { ...DEFAULT_BOXE_SETTINGS },
      quiz: { ...DEFAULT_QUIZ_SETTINGS },
      dodge: { ...DEFAULT_DODGE_SETTINGS },
      chase: { ...DEFAULT_CHASE_SETTINGS },
      relais: { ...DEFAULT_RELAIS_SETTINGS },
      cartes: { ...DEFAULT_CARTES_SETTINGS },
      quizResult: null,
      dodgeResult: null,
      chaseResult: null,
      relaisResult: null,
      cartesResult: null,
      quizQuestions: null,
      quizGenerating: false,
      quizGenError: null,
      bots: { count: 0, level: 'normal' },
      botsTouched: false,
      roster: [],
      quick: false,
      game: 0,
      training: false,
      arenaPick: null,
      result: null,
      seq: 0,
      histo: { salle: this.opts.db?.salle(this.now()) ?? 0, partie: 0, vue: this.now() },
    }
    this.rooms.set(code, room)
    return room
  }

  private fromConsole(room: Room, peer: Peer, msg: BusMsg) {
    if (CONSOLE_BROADCAST.has(msg.t)) {
      for (const { peer } of room.pads.values()) peer.send(msg)
    } else if (CONSOLE_TO_SLOT.has(msg.t)) {
      room.slots[(msg as { p: number }).p]?.peer?.send(msg)
    } else if (msg.t === 'result') {
      room.result = msg.r
      this.fin(room, [msg.r.winner])
      this.broadcastRoom(room)
    } else if (msg.t === 'quiz:result') {
      room.quizResult = msg.r
      this.fin(room, msg.r.ranking.filter((e) => e.rank === 1).map((e) => e.slot))
      this.broadcastRoom(room)
    } else if (msg.t === 'dodge:result') {
      room.dodgeResult = msg.r
      this.fin(room, [msg.r.winner])
      this.broadcastRoom(room)
    } else if (msg.t === 'chase:result') {
      room.chaseResult = msg.r
      this.fin(room, [msg.r.winner])
      this.broadcastRoom(room)
    } else if (msg.t === 'relais:result') {
      room.relaisResult = msg.r
      this.fin(room, msg.r.players.filter((e) => e.team === msg.r.winner).map((e) => e.slot))
      this.broadcastRoom(room)
    } else if (msg.t === 'cartes:result') {
      room.cartesResult = msg.r
      this.fin(room, msg.r.ranking.filter((e) => e.rank === 1).map((e) => e.slot))
      this.broadcastRoom(room)
    } else if (msg.t === 'advance') {
      if (room.stage !== msg.from) return
      if (room.stage === 'choix') room.stage = room.mode === 'quiz' ? 'quiz' : room.quick || room.training || room.mode === 'relais' || room.mode === 'cartes' ? 'combat' : 'tutoriel'
      else if (room.stage === 'quiz') room.stage = 'podium'
      else if (room.stage === 'tutoriel') room.stage = 'combat'
      else if (room.stage === 'combat') room.stage = 'podium'
      else return
      this.broadcastRoom(room)
    } else if (msg.t === 'quiz:need-pack') {
      if (room.quizQuestions?.length) peer.send({ t: 'quiz:pack', questions: room.quizQuestions })
    }
  }

  // ───────────────────────── Manettes ─────────────────────────

  private helloPad(peer: Peer, code: string, tok?: string, tab?: string) {
    const room = this.rooms.get(String(code ?? '').trim())
    if (!room) {
      peer.send({ t: 'error', code: 'no-room', msg: 'Aucune salle avec ce code. Vérifiez le code affiché sur la TV.' })
      return
    }
    // Même navigateur dans les 30 s : il reprend sa place. Jeton déjà utilisé par une connexion que le serveur croit
    // vivante : même onglet, c'est le téléphone qui revient d'une coupure, il remplace l'ancienne ; autre onglet,
    // c'est un nouveau joueur.
    const old = tok ? [...room.pads.values()].find((p) => p.token === tok && p.peer.id !== peer.id) : undefined
    const back = !!old && !!tab && old.tab === tab
    if (old && back) {
      room.pads.delete(old.peer.id)
      this.peers.delete(old.peer.id)
      old.peer.drop?.()
    }
    const t = tok && (!old || back) ? tok : token()
    room.pads.set(peer.id, { peer, token: t, tab })
    this.peers.set(peer.id, { room, role: 'pad' })
    const idx = room.slots.findIndex((s) => s?.token === t)
    if (idx >= 0) {
      const s = room.slots[idx]!
      s.peer = peer
      s.lostAt = null
    }
    peer.send({ t: 'welcome', token: t, code: room.code, slot: idx >= 0 ? idx : null, ice: this.opts.ice })
    this.broadcastRoom(room)
  }

  private fromPad(room: Room, peer: Peer, msg: BusMsg) {
    const slotIdx = room.slots.findIndex((s) => s?.peer?.id === peer.id)
    if (PAD_TO_CONSOLE.has(msg.t)) {
      if (slotIdx < 0 || !room.console) return
      if (!room.roster.some((r) => r.slot === slotIdx && !r.bot)) return
      room.console.send({ ...msg, p: slotIdx } as BusMsg)
      return
    }
    if (msg.t === 'rtc' || msg.t === 'ping') {
      if (slotIdx >= 0) room.console?.send({ ...msg, p: slotIdx })
      return
    }
    switch (msg.t) {
      case 'join':
        return this.join(room, peer, msg.name, msg.slot)
      case 'ready':
        if (slotIdx < 0) return
        room.slots[slotIdx]!.ready = !!msg.ready
        this.autoBots(room)
        return this.broadcastRoom(room)
      case 'bots':
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon') return
        room.botsTouched = true
        room.bots = {
          count: Math.max(0, Math.min(this.maxBots(room), Math.floor(Number(msg.count) || 0))),
          level: msg.level === 'facile' || msg.level === 'fort' ? msg.level : 'normal',
        }
        return this.broadcastRoom(room)
      case 'host':
        if (!this.isHost(room, slotIdx)) return
        return this.hostCmd(room, msg.cmd)
      case 'mode':
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon') return
        room.mode = (['quiz', 'dodge', 'chase', 'relais', 'cartes'] as const).find((m) => m === msg.mode) ?? 'boxe'
        room.arenaPick = null
        return this.broadcastRoom(room)
      case 'arena:screen':
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon') return
        room.arenaPick = msg.open === true && hasArenas(room.mode) ? slotIdx : null
        return this.broadcastRoom(room)
      case 'boxe:settings': {
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon' || !msg.s || typeof msg.s !== 'object') return
        if (BOXE_ARENA_PICKS.includes(msg.s.arena as never)) room.boxe.arena = msg.s.arena!
        return this.broadcastRoom(room)
      }
      case 'quiz:settings': {
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon' || !msg.s || typeof msg.s !== 'object') return
        const q = room.quiz
        const s = msg.s
        if (THEME_IDS.includes(s.theme as never)) q.theme = s.theme!
        // pas de trim ici : sinon espace en fin de frappe → impossible d'écrire le mot suivant
        if (typeof s.customTheme === 'string') q.customTheme = s.customTheme.slice(0, CUSTOM_THEME_MAX)
        if (QUIZ_COUNTS.includes(s.count as never)) q.count = s.count!
        if (QUIZ_DURATIONS.includes(s.duration as never)) q.duration = s.duration!
        if (typeof s.specials === 'boolean') q.specials = s.specials
        if (QUIZ_BEDS.includes(s.bed as never)) q.bed = s.bed!
        room.quizGenError = null
        return this.broadcastRoom(room)
      }
      case 'dodge:settings': {
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon' || !msg.s || typeof msg.s !== 'object') return
        if (BALL_IDS.includes(msg.s.ball as never)) room.dodge.ball = msg.s.ball!
        if (DODGE_ARENA_PICKS.includes(msg.s.arena as never)) room.dodge.arena = msg.s.arena!
        return this.broadcastRoom(room)
      }
      case 'chase:settings': {
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon' || !msg.s || typeof msg.s !== 'object') return
        if (CHASE_ARENA_PICKS.includes(msg.s.arena as never)) room.chase.arena = msg.s.arena!
        return this.broadcastRoom(room)
      }
      case 'relais:settings': {
        if (!this.isHost(room, slotIdx) || room.stage !== 'salon' || !msg.s || typeof msg.s !== 'object') return
        if (RELAIS_NIVEAUX.includes(msg.s.niveau as never)) room.relais.niveau = msg.s.niveau!
        if (msg.s.map === 'surprise' || RELAIS_MAPS.includes(msg.s.map as never)) room.relais.map = msg.s.map!
        return this.broadcastRoom(room)
      }
      case 'cartes:settings': {
        if (!this.isHost(room, slotIdx) || !msg.s || typeof msg.s !== 'object') return
        if (room.stage !== 'salon' && !(room.stage === 'podium' && room.mode === 'cartes')) return
        for (const k of Object.keys(CARTES_CHOIX) as (keyof CartesSettings)[]) {
          // Au podium, seul le jeu change
          if (room.stage === 'podium' && k !== 'jeu') continue
          if ((CARTES_CHOIX[k] as readonly unknown[]).includes(msg.s[k])) Object.assign(room.cartes, { [k]: msg.s[k] })
        }
        return this.broadcastRoom(room)
      }
      case 'skip':
        // Combat : passer les cinématiques. Quiz : passer l'attente des avatars.
        if (!this.isHost(room, slotIdx) || !room.console) return
        if (room.stage !== 'combat' && !(room.stage === 'choix' && room.mode !== 'boxe')) return
        room.console.send({ t: 'skip', p: slotIdx })
        return
      case 'train':
        if (!this.isHost(room, slotIdx) || !room.console || !room.training || room.stage !== 'combat') return
        if (!['reset', 'slow', 'statue', 'balancier', 'vive', 'garde'].includes(msg.cmd)) return
        room.console.send({ t: 'train', p: slotIdx, cmd: msg.cmd })
        return
    }
  }

  private join(room: Room, peer: Peer, rawName: string, slot: number) {
    const name = String(rawName ?? '').trim().slice(0, NAME_MAX)
    if (!name) {
      peer.send({ t: 'error', code: 'bad-name', msg: 'Choisissez un pseudo.' })
      return
    }
    const pad = room.pads.get(peer.id)
    if (!pad) return
    const current = room.slots.findIndex((s) => s?.peer?.id === peer.id)
    const free = Number.isInteger(slot) && slot >= 0 && slot < MAX_PLAYERS && (room.slots[slot] === null || current === slot)
    const reservedByBot = room.stage !== 'salon' && room.roster.some((r) => r.slot === slot)
    if (!free || reservedByBot) {
      peer.send({ t: 'error', code: 'slot-taken', msg: 'Cette couleur vient d’être prise. Choisissez-en une autre.' })
      this.broadcastRoom(room)
      return
    }
    // Changement de couleur : seulement au salon, ou si le joueur ne fait pas partie du combat en cours
    if (current >= 0 && current !== slot) {
      if (room.stage !== 'salon' && room.roster.some((r) => r.slot === current)) return
      const prev = room.slots[current]!
      room.slots[current] = null
      room.slots[slot] = { ...prev, name }
    } else if (current === slot) {
      room.slots[slot]!.name = name
    } else {
      room.slots[slot] = { token: pad.token, name, peer, ready: false, order: room.seq++, lostAt: null }
    }
    peer.send({ t: 'welcome', token: pad.token, code: room.code, slot, ice: this.opts.ice })
    this.opts.db?.telephones(room.histo.salle, room.slots.filter(Boolean).length)
    this.autoBots(room)
    this.broadcastRoom(room)
  }

  private hostCmd(room: Room, cmd: HostCmd) {
    room.arenaPick = null
    if (cmd === 'salon') {
      this.toSalon(room)
      this.broadcastRoom(room)
      return
    }
    if (room.quizGenerating) return

    if (cmd === 'lancer') {
      if (room.stage !== 'salon' || !this.canLaunch(room)) return
      const humans = this.readyPlayers(room)
      if (room.mode === 'cartes') room.roster = this.cartesRoster(room, [])
      else room.roster = [...humans.map((i) => this.entryOf(room, i)), ...this.botEntries(room, humans)]
      room.quick = false
      room.training = false
    } else if (cmd === 'entrainement') {
      // Entraînement de boxe : l'hôte (même pas prêt) et un joueur prêt au plus, face au patin, sans bot
      if (room.stage !== 'salon' || room.mode !== 'boxe') return
      const host = this.hostSlot(room)
      if (host < 0 || !room.slots[host]?.peer) return
      const humans = [host, ...this.readyPlayers(room).filter((i) => i !== host)].slice(0, 2)
      room.roster = humans.map((i) => this.entryOf(room, i))
      room.quick = false
      room.training = true
    } else if (cmd === 'rejouer') {
      if (room.stage !== 'podium') return
      // Mêmes joueurs, sans ceux qui sont partis entre-temps
      if (room.mode === 'cartes') room.roster = this.cartesRoster(room, room.roster)
      else room.roster = room.roster.filter((r) => r.bot || room.slots[r.slot]).map((r) => (r.bot ? r : this.entryOf(room, r.slot)))
      if (room.mode === 'relais' && room.roster.some((r) => !r.bot)) {
        // Équipes de nouveau complètes si quelqu'un est parti
        const humans = room.roster.filter((r) => !r.bot)
        room.roster = [...humans, ...this.botEntries(room, humans.map((r) => r.slot))]
      }
      if (room.roster.length < this.minFighters(room) || !room.roster.some((r) => !r.bot)) {
        this.toSalon(room)
        this.broadcastRoom(room)
        return
      }
      room.quick = true
    } else return

    if (room.mode === 'relais') {
      // « Surprise » : une map tirée à chaque partie, jamais deux fois la même de suite
      const others = RELAIS_MAPS.filter((m) => m !== room.relais.jouee)
      room.relais.jouee = room.relais.map === 'surprise' ? others[Math.floor(Math.random() * others.length)] : room.relais.map
    }

    const start = () => {
      room.stage = 'choix'
      room.result = null
      room.quizResult = null
      room.dodgeResult = null
      room.chaseResult = null
      room.relaisResult = null
      room.cartesResult = null
      room.game += 1
      room.quizGenerating = false
      room.quizGenError = null
      this.debut(room)
      this.broadcastRoom(room)
    }

    // Thème libre : Anthropic avant choix des avatars
    if (room.mode === 'quiz' && room.quiz.theme === 'custom') {
      const theme = room.quiz.customTheme.trim()
      if (!theme) {
        room.quizGenError = 'Écrivez un thème libre avant de lancer.'
        if (cmd === 'lancer') room.roster = []
        this.broadcastRoom(room)
        return
      }
      room.quizGenerating = true
      room.quizGenError = null
      this.broadcastRoom(room)
      void generateQuiz(theme, room.quiz.count, this.opts.asked?.list(theme))
        .then((questions) => {
          this.opts.asked?.add(theme, questions)
          if (!this.rooms.has(room.code)) return
          room.quizQuestions = questions
          start()
        })
        .catch((err: unknown) => {
          if (!this.rooms.has(room.code)) return
          room.quizGenerating = false
          room.quizQuestions = null
          room.quizGenError = err instanceof Error ? err.message : 'Génération impossible.'
          if (cmd === 'lancer') {
            room.roster = []
            room.quick = false
          }
          this.broadcastRoom(room)
        })
      return
    }

    room.quizQuestions = null
    start()
  }

  /** Partie lancée : une précédente restée sans résultat est notée abandonnée. */
  private debut(room: Room) {
    const db = this.opts.db
    if (!db) return
    db.abandon(room.histo.partie, this.now())
    const bots = room.roster.filter((r) => r.bot).length
    const jeu = room.mode === 'cartes' ? room.cartes.jeu : room.mode
    room.histo.partie = db.debut(room.histo.salle, { jeu, entrainement: room.training, joueurs: room.roster.length - bots, bots }, this.now())
  }

  /** Résultat reçu de la TV. `gagnants` : les places classées premières. */
  private fin(room: Room, gagnants: number[]) {
    const first = room.roster.filter((r) => gagnants.includes(r.slot))
    this.opts.db?.fin(room.histo.partie, first.length ? (first.some((r) => !r.bot) ? 'joueur' : 'bot') : null, this.now())
  }

  private toSalon(room: Room) {
    this.opts.db?.abandon(room.histo.partie, this.now())
    room.histo.partie = 0
    room.stage = 'salon'
    room.roster = []
    room.result = null
    room.quizResult = null
    room.dodgeResult = null
    room.chaseResult = null
    room.relaisResult = null
    room.cartesResult = null
    room.quizQuestions = null
    room.quizGenerating = false
    room.quizGenError = null
    room.quick = false
    room.training = false
  }

  // ───────────────────────── Règles ─────────────────────────

  private slotOf(room: Room, peer: Peer) {
    return room.slots.find((s) => s?.peer?.id === peer.id) ?? null
  }

  /** Hôte : le premier téléphone arrivé parmi ceux qui sont connectés (sinon le premier tout court). */
  hostSlot(room: Room) {
    let best = -1
    let bestScore = Infinity
    room.slots.forEach((s, i) => {
      if (!s) return
      const score = s.order + (s.peer ? 0 : 1e9)
      if (score < bestScore) {
        bestScore = score
        best = i
      }
    })
    return best
  }

  private isHost(room: Room, slotIdx: number) {
    return slotIdx >= 0 && this.hostSlot(room) === slotIdx
  }

  private readyPlayers(room: Room) {
    return room.slots.flatMap((s, i) => (s && s.ready && s.peer ? [i] : []))
  }

  private maxBots(room: Room) {
    return MAX_PLAYERS - room.slots.filter(Boolean).length
  }

  /** Boxe : 2 combattants au moins. Quiz : un joueur seul peut jouer (cahier quiz § 4.3). Relais et Kem's : les bots complètent. */
  private minFighters(room: Room) {
    return room.mode === 'quiz' || room.mode === 'relais' || (room.mode === 'cartes' && room.cartes.jeu === 'kems') ? 1 : 2
  }

  /** Il faut au moins un joueur prêt, et assez de participants en comptant les bots. */
  canLaunch(room: Room) {
    const ready = this.readyPlayers(room).length
    return ready >= 1 && ready + Math.min(room.bots.count, this.maxBots(room)) >= this.minFighters(room)
  }

  /** Tant que l'hôte n'y a pas touché : 1 bot si un seul joueur est là (mode solo), aucun sinon. */
  private autoBots(room: Room) {
    if (room.stage !== 'salon') return
    room.bots.count = Math.min(room.bots.count, this.maxBots(room))
    if (room.botsTouched) return
    const players = room.slots.filter(Boolean).length
    room.bots.count = players === 1 ? 1 : 0
  }

  private entryOf(room: Room, i: number): RosterEntry {
    return { slot: i, name: room.slots[i]!.name, color: PLAYER_PRESETS[i].color }
  }

  /**
   * Joueurs d'une partie de cartes. `avant` : ceux de la partie précédente ; un spectateur prêt entre dès qu'il y a de la place.
   * Kem's : toujours 4, les premiers arrivés, complétés par des bots ; les autres jeux gardent le réglage des bots, avec 2 joueurs au moins.
   */
  private cartesRoster(room: Room, avant: RosterEntry[]): RosterEntry[] {
    const kems = room.cartes.jeu === 'kems'
    const humans = room.slots
      .flatMap((s, i) => (s && ((s.ready && s.peer) || avant.some((r) => r.slot === i && !r.bot)) ? [i] : []))
      .sort((a, b) => room.slots[a]!.order - room.slots[b]!.order)
      .slice(0, kems ? KEMS_JOUEURS : MAX_PLAYERS)
      .sort((a, b) => a - b)
    if (!humans.length) return []
    const count = kems ? KEMS_JOUEURS - humans.length : Math.max(room.bots.count, 2 - humans.length)
    const gardes = avant.filter((r) => r.bot && !room.slots[r.slot]).slice(0, count)
    const pris = [...humans, ...gardes.map((r) => r.slot)]
    return [...humans.map((i) => this.entryOf(room, i)), ...gardes, ...this.botEntries(room, pris, count - gardes.length)]
  }

  /** Les bots prennent les couleurs libres. `cartes` : nombre de bots voulu par un jeu de cartes. */
  private botEntries(room: Room, humans: number[], cartes = 0): RosterEntry[] {
    const free = room.slots.flatMap((s, i) => (s || humans.includes(i) ? [] : [i]))
    let count = room.bots.count
    if (room.mode === 'relais') {
      // Équipes toujours complètes : au besoin, un bot joue à la couleur d'un joueur pas encore prêt
      count = relaisBots(humans.length)
      free.push(...room.slots.flatMap((s, i) => (s && !humans.includes(i) ? [i] : [])))
    } else if (room.mode === 'cartes') {
      count = cartes
      if (room.cartes.jeu === 'kems') free.push(...room.slots.flatMap((s, i) => (s && !humans.includes(i) ? [i] : [])))
    }
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5)
    return free.slice(0, count).map((slot, k) => ({ slot, name: `Bot ${names[k % names.length]}`, color: PLAYER_PRESETS[slot].color, bot: room.bots.level }))
  }

  view(room: Room): RoomView {
    const host = this.hostSlot(room)
    const now = this.now()
    const slots: (SlotInfo | null)[] = room.slots.map((s, i) =>
      s
        ? {
            slot: i,
            name: s.name,
            color: PLAYER_PRESETS[i].color,
            ready: s.ready,
            connected: !!s.peer,
            host: i === host,
            graceLeft: s.lostAt === null ? undefined : Math.max(0, Math.ceil(RECONNECT_GRACE - (now - s.lostAt))),
          }
        : null,
    )
    return {
      code: room.code,
      joinUrl: `${this.opts.baseUrl()}/play?room=${room.code}`,
      stage: room.stage,
      mode: room.mode,
      boxe: room.boxe,
      quiz: room.quiz,
      dodge: room.dodge,
      chase: room.chase,
      relais: room.relais,
      cartes: room.cartes,
      slots,
      bots: room.bots,
      roster: room.roster,
      quick: room.quick,
      game: room.game,
      training: room.training,
      arenaPick: room.stage === 'salon' && room.arenaPick !== null && room.arenaPick === host,
      consoleOnline: !!room.console,
      result: room.result,
      quizResult: room.quizResult,
      dodgeResult: room.dodgeResult,
      chaseResult: room.chaseResult,
      relaisResult: room.relaisResult,
      cartesResult: room.cartesResult,
      quizGenerating: room.quizGenerating,
      quizGenError: room.quizGenError,
    }
  }

  private broadcastRoom(room: Room) {
    const msg: BusMsg = { t: 'room', v: this.view(room) }
    room.console?.send(msg)
    for (const { peer } of room.pads.values()) peer.send(msg)
  }
}
