/**
 * Plugin Vite : le serveur de salle tourne dans le même process que `vite` (dev) ou `vite preview`.
 * Transport Socket.io, isolé ici : la logique de salle (room.ts) ne voit que des `Peer`.
 *
 * Adresse publique des QR / liens :
 * - en ligne : env `PUBLIC_URL` (ex. https://party.example.com)
 * - en salon : IP LAN auto (comme avant)
 */
import type { Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'
import type { Connect, Plugin } from 'vite'
import { Server } from 'socket.io'
import type { BusMsg } from '../src/net/protocol.ts'
import { Hub } from './room.ts'
import { Db } from './db.ts'
import { admin } from './admin.ts'
import { AskedQuestions } from './asked.ts'

/** IPv4 du PC sur le réseau local, pour que le QR code ne pointe pas vers localhost. */
function lanAddress(): string {
  // Interfaces virtuelles (Docker, VM, VPN, partage de connexion) : en dernier recours
  const virtual = /^(bridge|docker|veth|vmnet|vboxnet|utun|tun|tap|awdl|llw|vEthernet|br-)/i
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })),
  )
  const rank = ({ name, ip }: { name: string; ip: string }) =>
    (virtual.test(name) ? 10 : 0) + (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3)
  return all.sort((a, b) => rank(a) - rank(b))[0]?.ip ?? 'localhost'
}

/** URL publique sans slash final. Env `PUBLIC_URL` gagne (Coolify / prod). */
function publicBaseUrl(portFallback: number): string {
  const fromEnv = process.env.PUBLIC_URL?.trim().replace(/\/$/, '')
  if (fromEnv) return fromEnv
  return `http://${lanAddress()}:${portFallback}`
}

function attach(httpServer: HttpServer | null | undefined, middlewares: Connect.Server) {
  if (!httpServer) return
  const baseUrl = () => {
    const addr = httpServer.address() as AddressInfo | null
    return publicBaseUrl(addr?.port ?? (Number(process.env.PORT) || 5173))
  }
  // STUN_URL (facultatif, séparé par des virgules) : liaison directe entre réseaux différents. Vide : aucun service tiers.
  const ice = (process.env.STUN_URL ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const db = new Db()
  db.reprise()
  const hub = new Hub({ baseUrl, ice, db, asked: new AskedQuestions() })
  middlewares.use('/admin', admin(db, () => hub.online()))
  // Accueil : deux nombres, aucun code de salle ni pseudo
  middlewares.use('/api/stats', (_, res) => {
    res.setHeader('content-type', 'application/json')
    res.setHeader('cache-control', 'no-store')
    res.end(JSON.stringify({ total: db.total(), online: hub.online() }))
  })
  // Ping serré : un téléphone perdu est vu en 10 s au plus, au lieu de 45 s par défaut
  const io = new Server(httpServer, { path: '/socket.io', serveClient: false, cors: { origin: true }, pingInterval: 5000, pingTimeout: 5000 })
  io.on('connection', (socket) => {
    const peer = { id: socket.id, send: (m: BusMsg) => void socket.emit('msg', m), drop: () => void socket.disconnect(true) }
    socket.on('msg', (m: BusMsg) => hub.message(peer, m))
    // Le téléphone qui se réveille vérifie que la connexion répond encore
    socket.on('alive', (ok: unknown) => typeof ok === 'function' && ok())
    socket.on('disconnect', () => hub.disconnect(peer))
  })
  const timer = setInterval(() => hub.tick(), 1000)
  timer.unref()
  httpServer.once('close', () => {
    clearInterval(timer)
    void io.close()
    db.close()
  })
  httpServer.once('listening', () => console.log(`\n  Arcade Party : console sur ${baseUrl()}/tv\n`))
}

export function roomServer(): Plugin {
  // Clés du serveur (ANTHROPIC_API_KEY) lues dans `.env`, s'il existe. Une variable déjà définie (Coolify) garde la main.
  try {
    process.loadEnvFile()
  } catch {
    // Pas de .env : en ligne, les variables viennent de l'hébergeur
  }
  return {
    name: 'arcade-room-server',
    configureServer(server) {
      attach(server.httpServer as HttpServer | null, server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.httpServer as HttpServer | null, server.middlewares)
    },
  }
}
