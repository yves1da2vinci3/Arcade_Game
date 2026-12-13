/**
 * Connexion au serveur de salle (Socket.io, même adresse que la page).
 * Les écrans n'utilisent que send / listen / useRoom : le transport peut changer sans les toucher.
 */
import { useSyncExternalStore } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { BusMsg, RoomView } from './protocol'

export type * from './protocol'

export type NetStatus = 'connecting' | 'online' | 'offline'

export interface RoomState {
  status: NetStatus
  role: 'console' | 'pad' | null
  view: RoomView | null
  /** Place du téléphone (null tant qu'il n'a pas choisi pseudo et couleur). */
  slot: number | null
  /** Dernière erreur du serveur (code de salle inconnu, couleur prise…). */
  error: { code: string; msg: string } | null
}

let socket: Socket | null = null
let hello: (() => BusMsg) | null = null
const listeners = new Set<(m: BusMsg) => void>()
const subs = new Set<() => void>()
let state: RoomState = { status: 'connecting', role: null, view: null, slot: null, error: null }

function setState(patch: Partial<RoomState>) {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

const CONSOLE_KEY = 'arcade-console-token'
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

/** La console a déjà été accueillie par le serveur depuis le chargement de la page. */
let consoleWelcomed = false

function open() {
  if (socket) return socket
  socket = io({ path: '/socket.io', transports: ['websocket', 'polling'], reconnectionDelay: 400, reconnectionDelayMax: 2500 })
  socket.on('connect', () => {
    setState({ status: 'online' })
    if (hello) socket!.emit('msg', hello())
  })
  socket.on('disconnect', () => setState({ status: 'offline' }))
  socket.io.on('reconnect_attempt', () => setState({ status: 'connecting' }))
  socket.on('msg', (m: BusMsg) => {
    if (m.t === 'room') setState({ view: m.v })
    else if (m.t === 'welcome') {
      if (state.role === 'console') {
        store.set(sessionStorage, CONSOLE_KEY, m.token)
        consoleWelcomed = true
      }
      else store.set(localStorage, padKey(m.code), m.token)
      setState({ slot: m.slot, error: null })
    } else if (m.t === 'error') setState({ error: { code: m.code, msg: m.msg } })
    listeners.forEach((fn) => fn(m))
  })
  return socket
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
  hello = () => ({ t: 'hello-pad', room, token: store.get(localStorage, padKey(room)) })
  const s = open()
  if (s.connected) s.emit('msg', hello())
}

export function send(msg: BusMsg) {
  if (socket?.connected) socket.emit('msg', msg)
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
