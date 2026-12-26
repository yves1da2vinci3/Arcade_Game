/**
 * Connexion au serveur de salle (Socket.io, même adresse que la page) et liaison directe téléphone → console.
 * Les écrans n'utilisent que send / listen / useRoom / useLink : le transport peut changer sans les toucher.
 */
import { useSyncExternalStore } from 'react'
import { io, type Socket } from 'socket.io-client'
import { ConsoleLinks, PadLink } from './direct'
import { Inbox } from './inbox'
import { PAD_TO_CONSOLE, type BusMsg, type RoomView } from './protocol'

export type * from './protocol'

export type NetStatus = 'connecting' | 'online' | 'offline'

interface RoomState {
  status: NetStatus
  role: 'console' | 'pad' | null
  view: RoomView | null
  /** Place du téléphone (null tant qu'il n'a pas choisi pseudo et couleur). */
  slot: number | null
  /** Dernière erreur du serveur (code de salle inconnu, couleur prise…). */
  error: { code: string; msg: string } | null
  /** Appuis abandonnés pendant une coupure (compteur). */
  dropped: number
}

/** Qualité de la liaison d'une manette : aller-retour jusqu'à la console (ms), et chemin emprunté. */
export interface Link {
  ms: number
  direct: boolean
}

let socket: Socket | null = null
let hello: (() => BusMsg) | null = null
const listeners = new Set<(m: BusMsg) => void>()
const subs = new Set<() => void>()
let state: RoomState = { status: 'connecting', role: null, view: null, slot: null, error: null, dropped: 0 }

function setState(patch: Partial<RoomState>) {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

const CONSOLE_KEY = 'arcade-console-token'
const TAB_KEY = 'arcade-tab'
const padKey = (room: string) => `arcade-pad-token:${room}`

const store = {
  get: (s: Storage, k: string) => {
    try {
      return s.getItem(k) ?? undefined
    } catch {
      return undefined
    }
  },
  set: (s: Storage, k: string, v: string) => {
    try {
      s.setItem(k, v)
    } catch {
      /* stockage indisponible : pas de reprise de place après rechargement */
    }
  },
}
const randomId = () => Math.random().toString(36).slice(2, 12)

/** Identité de l'onglet : le même onglet reprend sa place, un deuxième onglet est un autre joueur. */
let tab: string | undefined
function tabId() {
  tab ??= store.get(sessionStorage, TAB_KEY)
  if (!tab) store.set(sessionStorage, TAB_KEY, (tab = randomId()))
  return tab
}

/** La console a déjà été accueillie par le serveur depuis le chargement de la page. */
let consoleWelcomed = false
/** Serveurs STUN donnés par le serveur de salle (vide par défaut : même réseau seulement). */
let ice: string[] = []

const emit = (m: BusMsg) => {
  if (!socket?.connected) return false
  // Direction et mesures : jamais mises en file, une valeur en retard ne sert à rien
  if (m.t === 'input' || m.t === 'ping' || m.t === 'pong') socket.volatile.emit('msg', m)
  else socket.emit('msg', m)
  return true
}
const deliver = (m: BusMsg) => listeners.forEach((fn) => fn(m))

// ───────────────────────── Qualité de la liaison ─────────────────────────

const PING_EVERY = 1000
/** Mesure plus vieille que cela : la liaison est considérée comme coupée. */
const LINK_STALE = 3500
let links: Record<number, (Link & { seen: number }) | undefined> = {}
const linkSubs = new Set<() => void>()
function setLink(slot: number, l: (Link & { seen: number }) | undefined) {
  links = { ...links, [slot]: l }
  linkSubs.forEach((f) => f())
}
function expireLinks() {
  const now = performance.now()
  for (const k of Object.keys(links)) if (links[+k] && now - links[+k]!.seen > LINK_STALE) setLink(+k, undefined)
}

// ───────────────────────── Console ─────────────────────────

const inbox = new Inbox()
const consoleLinks = new ConsoleLinks(
  (p, id, d) => emit({ t: 'rtc', p, id, d }),
  (slot, m, reply) => {
    if (m.t === 'ping') onPing({ ...m, p: slot }, reply)
    else if (PAD_TO_CONSOLE.has(m.t)) fromPad({ ...m, p: slot } as BusMsg & { p: number })
  },
)
function onPing(m: Extract<BusMsg, { t: 'ping' }>, reply: (m: BusMsg) => void) {
  reply({ t: 'pong', p: m.p, at: m.at })
  if (m.ms !== undefined) setLink(m.p, { ms: m.ms, direct: !!m.direct, seen: performance.now() })
}
function fromPad(m: BusMsg & { p: number }) {
  if (inbox.accept(m.p, m, performance.now())) deliver(m)
}

/** La manette de cette place donne encore signe de vie par la liaison directe, même si le serveur l'a perdue. */
export const linkAlive = (slot: number) => !!links[slot]?.direct && performance.now() - links[slot]!.seen < LINK_STALE

// ───────────────────────── Manette ─────────────────────────

const padLink = new PadLink(
  (id, d) => emit({ t: 'rtc', p: 0, id, d }),
  (m) => m.t === 'pong' && onPong(m.at, true),
)
const sid = randomId()
let seq = 0
/** Dernier aller-retour de chaque chemin. */
const trips = { direct: { ms: 0, seen: -1e9 }, relay: { ms: 0, seen: -1e9 } }
function onPong(at: number, direct: boolean) {
  const now = performance.now()
  Object.assign(direct ? trips.direct : trips.relay, { ms: now - at, seen: now })
  if (state.slot === null) return
  const best = bestTrip(now)
  if (best) setLink(state.slot, { ...best, seen: now })
}
function bestTrip(now: number): Link | null {
  const ok = (t: { seen: number }) => now - t.seen < LINK_STALE
  const { direct, relay } = trips
  if (ok(direct) && (!ok(relay) || direct.ms <= relay.ms)) return { ms: direct.ms, direct: true }
  return ok(relay) ? { ms: relay.ms, direct: false } : null
}
let muteSince = 0
function pingLoop() {
  expireLinks()
  const now = performance.now()
  if (state.role !== 'pad' || state.slot === null) {
    muteSince = now
    return
  }
  const m: BusMsg = { t: 'ping', p: 0, at: now, ...bestTrip(now) }
  padLink.send(m)
  emit(m)
  // Console rechargée ou réseau changé : la liaison directe se croit ouverte mais ne répond plus
  if (!padLink.open || now - trips.direct.seen < LINK_STALE) muteSince = now
  else if (now - muteSince > LINK_STALE) {
    muteSince = now
    padLink.start(ice)
  }
}

/** Ordres faits pendant une coupure : un coup garde son sens 250 ms, un choix (perso, réponse, relâché) 3 s. */
const HOLD = { press: 250, choice: 3000 }
let held: { m: BusMsg; until: number }[] = []
let heldTimer: ReturnType<typeof setInterval> | undefined
function hold(m: BusMsg) {
  const press = m.t === 'action' || m.t === 'dash' || m.t === 'grab' || m.t === 'chase:act' || m.t === 'relais:btn' || m.t === 'relais:trap' || (m.t === 'cartes:act' && (m.a.k === 'echanger' || m.a.k === 'annonce'))
  held.push({ m, until: performance.now() + (press ? HOLD.press : HOLD.choice) })
  heldTimer ??= setInterval(() => {
    const now = performance.now()
    const late = held.filter((h) => h.until <= now)
    held = held.filter((h) => h.until > now)
    if (late.length) setState({ dropped: state.dropped + late.length })
    if (held.length) return
    clearInterval(heldTimer)
    heldTimer = undefined
  }, 50)
}
function flushHeld() {
  const now = performance.now()
  for (const h of held) if (h.until > now) emit(h.m)
  held = []
}

// ───────────────────────── Connexion ─────────────────────────

function open() {
  if (socket) return socket
  socket = io({ path: '/socket.io', transports: ['websocket', 'polling'], reconnectionDelay: 150, reconnectionDelayMax: 2000 })
  socket.on('connect', () => {
    setState({ status: 'online' })
    if (hello) socket!.emit('msg', hello())
    flushHeld()
  })
  socket.on('disconnect', () => setState({ status: 'offline' }))
  socket.io.on('reconnect_attempt', () => setState({ status: 'connecting' }))
  socket.on('msg', (m: BusMsg) => {
    if (m.t === 'rtc') {
      if (state.role === 'console') void consoleLinks.offer(m.p, m.id, m.d, ice)
      else padLink.answer(m.id, m.d)
      return
    }
    if (m.t === 'ping') return onPing(m, emit)
    if (m.t === 'pong') return onPong(m.at, false)
    if (state.role === 'console' && PAD_TO_CONSOLE.has(m.t)) return fromPad(m as BusMsg & { p: number })
    if (m.t === 'room') {
      setState({ view: m.v })
      if (state.role === 'console') consoleLinks.keep((i) => !!m.v.slots[i])
    } else if (m.t === 'welcome') {
      ice = m.ice ?? []
      if (state.role === 'console') {
        store.set(sessionStorage, CONSOLE_KEY, m.token)
        consoleWelcomed = true
      } else {
        store.set(localStorage, padKey(m.code), m.token)
        store.set(sessionStorage, padKey(m.code), m.token)
        if (m.slot === null) padLink.stop()
        else if (m.slot !== state.slot || !padLink.open) padLink.start(ice)
      }
      setState({ slot: m.slot, error: null })
    } else if (m.t === 'error') setState({ error: { code: m.code, msg: m.msg } })
    deliver(m)
  })
  setInterval(pingLoop, PING_EVERY)
  // Réveil du téléphone, retour du réseau : on n'attend ni le prochain essai ni le délai de ping
  const wake = () => {
    if (document.visibilityState !== 'visible' || !socket) return
    if (!socket.connected) return reconnect()
    socket.timeout(1500).emit('alive', (err: Error | null) => err && reconnect())
  }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', wake)
  window.addEventListener('online', wake)
  return socket
}

/** Nouvelle connexion tout de suite, sans attendre le délai entre deux essais. */
function reconnect() {
  socket!.disconnect()
  socket!.connect()
}

/** La TV ouvre (ou reprend, après un rechargement) sa salle. */
export function connectConsole() {
  if (state.role === 'console') return
  setState({ role: 'console' })
  // Après un premier accueil, une nouvelle connexion de la même page est une reprise après coupure
  hello = () => ({ t: 'hello-console', token: store.get(sessionStorage, CONSOLE_KEY), resume: consoleWelcomed })
  const s = open()
  if (s.connected) s.emit('msg', hello())
}

/** Le téléphone rejoint une salle ; le même navigateur reprend sa place dans les 30 s. */
export function connectPad(room: string) {
  setState({ role: 'pad', error: null, view: null, slot: null })
  // Le jeton de l'onglet d'abord : un deuxième onglet a pu remplacer celui du navigateur
  hello = () => ({ t: 'hello-pad', room, tab: tabId(), token: store.get(sessionStorage, padKey(room)) ?? store.get(localStorage, padKey(room)) })
  const s = open()
  if (s.connected) s.emit('msg', hello())
}

/** Envoie un ordre. Ceux du jeu partent par les deux chemins, numérotés : la console garde le premier arrivé. */
export function send(msg: BusMsg) {
  const game = state.role === 'pad' && PAD_TO_CONSOLE.has(msg.t)
  const m = game ? { ...msg, k: [sid, seq++, performance.now()] as [string, number, number] } : msg
  const direct = game && padLink.send(m)
  if (!emit(m) && !direct && game && m.t !== 'input') hold(m)
}

export function listen(fn: (msg: BusMsg) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function clearError() {
  setState({ error: null })
}

export function useRoom(): RoomState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )
}

/** Qualité de la liaison de la manette `slot` (undefined : aucune mesure récente). */
export function useLink(slot: number): Link | undefined {
  return useSyncExternalStore(
    (f) => {
      linkSubs.add(f)
      return () => linkSubs.delete(f)
    },
    () => links[slot],
  )
}
