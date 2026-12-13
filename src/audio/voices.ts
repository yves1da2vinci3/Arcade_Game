/**
 * Répliques des boxeurs (mp3 générés par `npm run build:voices`).
 * Chargées une fois, jouées sur le bus des effets via le même AudioContext.
 */
import type { CharacterId } from '../game/characters'
import { audio, sfxOut } from './engine'

export type VoiceLine = 'entrance' | 'special' | 'win' | 'ko' | 'rasteira'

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
    if (!ctx) return null
    try {
      const res = await fetch(url(char, line))
      if (!res.ok) return null
      return await ctx.decodeAudioData(await res.arrayBuffer())
    } catch {
      return null
    }
  })()
  cache.set(key, p)
  return p
}

/** Précharge les répliques d'un boxeur (entrée / spéciale / fin). */
export function preloadVoice(char: CharacterId) {
  for (const line of ['entrance', 'special', 'win', 'ko'] as VoiceLine[]) load(char, line)
  if (char === 'ken') load(char, 'rasteira')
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
