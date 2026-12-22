/**
 * Liaison directe téléphone → console (WebRTC). Le serveur de salle ne sert qu'à échanger l'offre et la réponse ;
 * ensuite, sur le même Wi-Fi, les appuis ne passent plus par Internet. Rien n'en dépend : si elle ne s'ouvre pas ou
 * tombe, les mêmes ordres arrivent par le serveur (bus.ts, inbox.ts).
 */
import type { BusMsg } from './protocol'

export type Sdp = { type: 'offer' | 'answer'; sdp: string }

/** Attente maximale des adresses locales avant d'envoyer l'offre ou la réponse. */
const GATHER_MAX = 1500
/** Liaison jamais ouverte, ou muette, depuis ce délai : elle est refaite. */
const OPEN_MAX = 8000
const RETRY = [2000, 5000, 15000, 30000]

const supported = () => typeof RTCPeerConnection !== 'undefined'
const config = (ice: string[]): RTCConfiguration => ({ iceServers: ice.length ? [{ urls: ice }] : [] })

/** Description locale complète, adresses comprises : un seul message par sens suffit. */
async function gathered(pc: RTCPeerConnection, type: Sdp['type']): Promise<Sdp> {
  if (pc.iceGatheringState !== 'complete')
    await new Promise<void>((done) => {
      const timer = setTimeout(done, GATHER_MAX)
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState !== 'complete') return
        clearTimeout(timer)
        done()
      })
    })
  return { type, sdp: pc.localDescription?.sdp ?? '' }
}

const parse = (data: unknown): BusMsg | null => {
  try {
    const m = JSON.parse(String(data))
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null
  } catch {
    return null
  }
}

/** Côté téléphone : ouvre la liaison, la refait si elle tombe. */
export class PadLink {
  private pc: RTCPeerConnection | null = null
  /** Direction et garde : sans renvoi, un état perdu est déjà remplacé par le suivant. */
  private live: RTCDataChannel | null = null
  /** Appuis : fiable et dans l'ordre. */
  private sure: RTCDataChannel | null = null
  private id = ''
  private tries = 0
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private signal: (id: string, d: Sdp) => void,
    private onMsg: (m: BusMsg) => void,
  ) {}

  get open() {
    return this.live?.readyState === 'open' && this.sure?.readyState === 'open'
  }

  start(ice: string[]) {
    this.stop()
    this.tries = 0
    void this.connect(ice)
  }

  stop() {
    clearTimeout(this.timer)
    this.pc?.close()
    this.pc = this.live = this.sure = null
    this.id = ''
  }

  private async connect(ice: string[]) {
    if (!supported()) return
    const pc = new RTCPeerConnection(config(ice))
    const id = Math.random().toString(36).slice(2)
    this.pc = pc
    this.id = id
    const again = () => {
      if (this.pc !== pc) return
      this.stop()
      this.timer = setTimeout(() => void this.connect(ice), RETRY[Math.min(this.tries++, RETRY.length - 1)])
    }
    this.live = pc.createDataChannel('etat', { ordered: false, maxRetransmits: 0 })
    this.sure = pc.createDataChannel('appuis')
    this.live.onmessage = (e) => {
      const m = parse(e.data)
      if (m) this.onMsg(m)
    }
    this.sure.onopen = () => {
      clearTimeout(this.timer)
      this.tries = 0
    }
    this.sure.onclose = again
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') again()
    }
    this.timer = setTimeout(again, OPEN_MAX)
    try {
      await pc.setLocalDescription(await pc.createOffer())
      const offer = await gathered(pc, 'offer')
      if (this.pc === pc) this.signal(id, offer)
    } catch {
      again()
    }
  }

  /** Réponse de la console (celle d'une tentative abandonnée est ignorée). */
  answer(id: string, d: Sdp) {
    if (id === this.id && d.type === 'answer') this.pc?.setRemoteDescription(d).catch(() => undefined)
  }

  /** Vrai si l'ordre est parti par la liaison directe. */
  send(m: BusMsg) {
    if (!this.open) return false
    try {
      ;(m.t === 'input' || m.t === 'ping' ? this.live : this.sure)!.send(JSON.stringify(m))
      return true
    } catch {
      return false
    }
  }
}

/** Côté console : une liaison par place. */
export class ConsoleLinks {
  private pcs = new Map<number, RTCPeerConnection>()

  constructor(
    private signal: (slot: number, id: string, d: Sdp) => void,
    /** `slot` vient de la liaison elle-même, jamais du message reçu. */
    private onMsg: (slot: number, m: BusMsg, reply: (m: BusMsg) => void) => void,
  ) {}

  async offer(slot: number, id: string, d: Sdp, ice: string[]) {
    if (!supported() || d?.type !== 'offer' || typeof d.sdp !== 'string') return
    this.close(slot)
    const pc = new RTCPeerConnection(config(ice))
    this.pcs.set(slot, pc)
    pc.ondatachannel = ({ channel }) => {
      channel.onmessage = (e) => {
        const m = parse(e.data)
        if (m && this.pcs.get(slot) === pc) this.onMsg(slot, m, (r) => channel.readyState === 'open' && channel.send(JSON.stringify(r)))
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && this.pcs.get(slot) === pc) this.close(slot)
    }
    try {
      await pc.setRemoteDescription(d)
      await pc.setLocalDescription(await pc.createAnswer())
      const answer = await gathered(pc, 'answer')
      if (this.pcs.get(slot) === pc) this.signal(slot, id, answer)
    } catch {
      if (this.pcs.get(slot) === pc) this.close(slot)
    }
  }

  close(slot: number) {
    this.pcs.get(slot)?.close()
    this.pcs.delete(slot)
  }

  /** Ferme les liaisons des places libérées. */
  keep(taken: (slot: number) => boolean) {
    for (const slot of [...this.pcs.keys()]) if (!taken(slot)) this.close(slot)
  }
}
