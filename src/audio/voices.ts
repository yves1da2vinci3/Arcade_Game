/**
 * Répliques des boxeurs (mp3 générés par `npm run build:voices`).
 * Chargées une fois, jouées sur le bus des effets via le même AudioContext.
 */
import type { CharacterId } from '../game/characters'
import { audio, sfxOut } from './engine'

export type VoiceLine = 'entrance' | 'special' | 'win' | 'ko' | 'sweep' | `kiai${number}`

/** Nombre de cris d'effort (kiai1.mp3, kiai2.mp3…) par boxeur. Ceux qui n'en ont pas restent muets. */
export const KIAI: Partial<Record<CharacterId, number>> = { ken: 4 }
/**
 * Boxeurs qui ont une réplique quand leur balayage fait tomber. Ken n'a plus de balayage : son « Au sol ! »
 * (public/voices/ken/sweep.mp3) reste en réserve.
 */
const SWEEP_LINE: Partial<Record<CharacterId, true>> = { zumbi: true }

const cache = new Map<string, Promise<AudioBuffer | null>>()

function url(char: CharacterId, line: VoiceLine) {
  return `${import.meta.env.BASE_URL}voices/${char}/${line}.mp3`
}

function load(char: CharacterId, line: VoiceLine): Promise<AudioBuffer | null> {
  const key = `${char}/${line}`
  let p = cache.get(key)
  if (p) return p
  p = (async () => {
    const ctx = audio.ensure()
    if (!ctx) {
      // Pas d'AudioContext encore : ne pas figer un échec dans le cache
      cache.delete(key)
      return null
    }
    try {
      const res = await fetch(url(char, line))
      if (!res.ok) {
        // Fichier absent (souvent avant `build:voices`) : retenter au prochain appel
        cache.delete(key)
        return null
      }
      return await ctx.decodeAudioData(await res.arrayBuffer())
    } catch {
      cache.delete(key)
      return null
    }
  })()
  cache.set(key, p)
  return p
}

/** Fichiers de répliques d'un boxeur (écran de chargement de la TV : mis en cache HTTP, décodés plus tard). */
export function voiceUrls(char: CharacterId): string[] {
  const lines: VoiceLine[] = ['entrance', 'special', 'win', 'ko']
  if (SWEEP_LINE[char]) lines.push('sweep')
  for (let i = 1; i <= (KIAI[char] ?? 0); i++) lines.push(`kiai${i}`)
  return lines.map((l) => url(char, l))
}

/** Précharge les répliques d'un boxeur (entrée / spéciale / fin). */
export function preloadVoice(char: CharacterId) {
  for (const line of ['entrance', 'special', 'win', 'ko'] as VoiceLine[]) load(char, line)
  if (SWEEP_LINE[char]) load(char, 'sweep')
  for (let i = 1; i <= (KIAI[char] ?? 0); i++) load(char, `kiai${i}`)
}

/** Réplique du balayage qui fait tomber (si le boxeur en a une). */
export function speakSweep(char: CharacterId) {
  if (SWEEP_LINE[char]) speak(char, 'sweep')
}

/** Dernier kiai joué par boxeur (place sur le ring) : variante et instant, pour ne pas répéter ni empiler les cris. */
const lastKiai = new Map<number, { i: number; at: number }>()
/** Écart minimal entre deux cris d'un même boxeur (secondes). */
const KIAI_GAP = 0.6

/**
 * Cri d'effort (kiai) du boxeur `who` : une variante tirée au hasard, jamais deux fois la même d'affilée,
 * et pas plus d'un cri toutes les 0,6 s pour un même boxeur.
 */
export function speakKiai(char: CharacterId, who: number) {
  const n = KIAI[char] ?? 0
  if (!n) return
  const now = performance.now() / 1000
  const last = lastKiai.get(who)
  if (last && now - last.at < KIAI_GAP) return
  let i = 1 + Math.floor(Math.random() * n)
  if (n > 1 && last && i === last.i) i = (i % n) + 1
  lastKiai.set(who, { i, at: now })
  speak(char, `kiai${i}`, 0.85)
}

/** Joue une réplique sur le bus sfx. Silencieux si le fichier manque ou si le son est bloqué. */
export function speak(char: CharacterId, line: VoiceLine, peak = 0.95) {
  const o = sfxOut()
  if (!o) {
    // Débloque l'audio au prochain geste et précharge quand même
    load(char, line)
    return
  }
  void load(char, line).then((buf) => {
    if (!buf) return
    const out = sfxOut()
    if (!out) return
    const src = out.ctx.createBufferSource()
    const g = out.ctx.createGain()
    src.buffer = buf
    g.gain.value = peak
    src.connect(g).connect(out.dest)
    src.start()
  })
}
