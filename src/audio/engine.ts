/**
 * Moteur audio WebAudio : un seul AudioContext, bus musique / effets, compresseur final.
 * Tout le son est synthétisé (aucun fichier). Les navigateurs bloquent l'audio
 * jusqu'au premier geste de l'utilisateur : `unlock()` est appelé au premier clic / touche.
 */

const MUTE_KEY = 'boxe-royale-muted'

type Listener = () => void

class AudioEngine {
  ctx: AudioContext | null = null
  master!: GainNode
  music!: GainNode
  sfx!: GainNode
  private noise: AudioBuffer | null = null
  private listeners = new Set<Listener>()
  muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1'

  constructor() {
    if (typeof window === 'undefined') return
    const unlock = () => this.unlock()
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock)
    window.addEventListener('touchend', unlock, { passive: true })
  }

  /** Crée le contexte si besoin. Il peut rester suspendu tant qu'aucun geste n'a eu lieu. */
  ensure(): AudioContext | null {
    if (this.ctx) return this.ctx
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    const ctx = new Ctor({ latencyHint: 'interactive' })
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.knee.value = 10
    comp.ratio.value = 4
    comp.attack.value = 0.003
    comp.release.value = 0.2
    comp.connect(ctx.destination)
    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.9
    this.master.connect(comp)
    this.music = ctx.createGain()
    this.music.gain.value = 0.32
    this.music.connect(this.master)
    this.sfx = ctx.createGain()
    this.sfx.gain.value = 0.85
    this.sfx.connect(this.master)
    ctx.onstatechange = () => this.listeners.forEach((l) => l())
    this.ctx = ctx
    this.listeners.forEach((l) => l())
    return ctx
  }

  get running() {
    return this.ctx?.state === 'running'
  }

  unlock() {
    const ctx = this.ensure()
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => undefined)
  }

  setMuted(m: boolean) {
    this.muted = m
    localStorage.setItem(MUTE_KEY, m ? '1' : '0')
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05)
    this.listeners.forEach((l) => l())
  }

  subscribe(l: Listener) {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }

  /** Bruit blanc de 2 s, partagé par tous les effets. */
  noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
    if (this.noise && this.noise.sampleRate === ctx.sampleRate && ctx === this.ctx) return this.noise
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    if (ctx === this.ctx) this.noise = buf
    return buf
  }
}

export const audio = new AudioEngine()

// ───────────────────────── Briques de synthèse ─────────────────────────

export interface Out {
  ctx: BaseAudioContext
  dest: AudioNode
}

/** Destination des effets : le bus sfx si le son est actif, sinon rien. */
export function sfxOut(): Out | null {
  const ctx = audio.ensure()
  if (!ctx || ctx.state !== 'running') return null
  return { ctx, dest: audio.sfx }
}

/** Enveloppe percussive : attaque rapide, décroissance exponentielle. */
export function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.cancelScheduledValues(t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
}

export function tone(
  o: Out,
  t: number,
  opts: { type?: OscillatorType; freq: number; to?: number; glide?: number; peak?: number; attack?: number; decay: number; detune?: number },
  dest: AudioNode = o.dest,
) {
  const osc = o.ctx.createOscillator()
  const g = o.ctx.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(opts.freq, t)
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.glide ?? opts.decay))
  if (opts.detune) osc.detune.value = opts.detune
  env(g, t, opts.peak ?? 0.5, opts.attack ?? 0.002, opts.decay)
  osc.connect(g).connect(dest)
  osc.start(t)
  osc.stop(t + (opts.attack ?? 0.002) + opts.decay + 0.05)
  return osc
}

export function noise(
  o: Out,
  t: number,
  opts: { filter?: BiquadFilterType; freq?: number; to?: number; q?: number; peak?: number; attack?: number; decay: number },
  dest: AudioNode = o.dest,
) {
  const src = o.ctx.createBufferSource()
  src.buffer = audio.noiseBuffer(o.ctx)
  src.loop = true
  const f = o.ctx.createBiquadFilter()
  f.type = opts.filter ?? 'bandpass'
  f.frequency.setValueAtTime(opts.freq ?? 1000, t)
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.attack ?? 0.002) + opts.decay)
  f.Q.value = opts.q ?? 1
  const g = o.ctx.createGain()
  env(g, t, opts.peak ?? 0.5, opts.attack ?? 0.002, opts.decay)
  src.connect(f).connect(g).connect(dest)
  src.start(t, Math.random() * 1.5)
  src.stop(t + (opts.attack ?? 0.002) + opts.decay + 0.05)
}

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
