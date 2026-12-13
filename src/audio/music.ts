/**
 * Musique synthwave générée en temps réel (séquenceur au 1/16e, planification anticipée).
 * Pistes : « select » (posée), « fight » (intense, monte en tension), « victory » (jingle).
 */
import { audio, midi, noise, tone, type Out } from './engine'

export type TrackName = 'select' | 'fight' | 'victory'

interface Track {
  bpm: number
  /** Accords (une mesure chacun) : notes MIDI, la basse est la première note -12. */
  chords: number[][]
  loop: boolean
  /** Joue le pas `s` (0–15) de la mesure `bar` à l'instant `t`. */
  step: (v: Voice, bar: number, s: number, t: number) => void
  /** Nombre total de pas pour une piste sans boucle. */
  length?: number
}

interface Voice {
  name: TrackName
  track: Track
  out: Out
  send: Out
  gain: GainNode
  step: number
  next: number
  dying: boolean
}

// ───────────────────────── Instruments ─────────────────────────

function kick(o: Out, t: number, peak = 0.9) {
  tone(o, t, { freq: 150, to: 42, glide: 0.12, peak, decay: 0.28 })
  noise(o, t, { filter: 'lowpass', freq: 1800, peak: peak * 0.12, decay: 0.02 })
}

function snare(o: Out, t: number, peak = 0.35) {
  noise(o, t, { filter: 'highpass', freq: 1400, peak, decay: 0.16 })
  tone(o, t, { type: 'triangle', freq: 200, to: 160, peak: peak * 0.6, decay: 0.08 })
}

function hat(o: Out, t: number, open: boolean, peak = 0.08) {
  noise(o, t, { filter: 'highpass', freq: 7500, peak, decay: open ? 0.14 : 0.035 })
}

function bass(o: Out, t: number, note: number, dur: number, cutoff: number, peak = 0.32) {
  const ctx = o.ctx
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.value = midi(note)
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = 7
  f.frequency.setValueAtTime(cutoff * 2.4, t)
  f.frequency.exponentialRampToValueAtTime(cutoff, t + dur * 0.8)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(f).connect(g).connect(o.dest)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

function pad(o: Out, t: number, notes: number[], dur: number, peak = 0.035) {
  const ctx = o.ctx
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 1300
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.3)
  g.gain.linearRampToValueAtTime(peak * 0.7, t + dur * 0.8)
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2)
  f.connect(g).connect(o.dest)
  for (const n of notes)
    for (const det of [-9, 9]) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = midi(n)
      osc.detune.value = det
      osc.connect(f)
      osc.start(t)
      osc.stop(t + dur + 0.3)
    }
}

function pluck(o: Out, t: number, note: number, peak = 0.06, type: OscillatorType = 'square') {
  tone(o, t, { type, freq: midi(note), peak, attack: 0.003, decay: 0.16 })
}

// ───────────────────────── Pistes ─────────────────────────

const ARP = [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 2, 1, 0, 2]

const TRACKS: Record<TrackName, Track> = {
  fight: {
    bpm: 128,
    loop: true,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [55, 60, 64],
      [55, 59, 62],
    ],
    step(v, bar, s, t) {
      const I = music.intensity
      const chord = this.chords[bar % this.chords.length]
      const root = chord[0] - 24
      const sixteenth = 60 / this.bpm / 4
      if (s % 4 === 0) kick(v.out, t)
      if (s === 4 || s === 12) snare(v.out, t)
      if (I > 0.6 && bar % 4 === 3 && s >= 13) snare(v.out, t, 0.22)
      if (s % 2 === 0 || I > 0.6) hat(v.out, t, s % 4 === 2, s % 4 === 2 ? 0.09 : 0.05)
      if (s % 2 === 0) bass(v.out, t, root + (s % 4 === 2 ? 12 : 0), sixteenth * 1.8, 380 + I * 1400)
      pluck(v.send, t, chord[ARP[s]] + 12, 0.035 + I * 0.02, 'triangle')
      if (s === 0) pad(v.out, t, chord, sixteenth * 16)
    },
  },
  select: {
    bpm: 104,
    loop: true,
    chords: [
      [62, 65, 69],
      [58, 62, 65],
      [57, 60, 65],
      [55, 60, 64],
    ],
    step(v, bar, s, t) {
      const chord = this.chords[bar % this.chords.length]
      const root = chord[0] - 24
      const sixteenth = 60 / this.bpm / 4
      if (s === 0 || s === 10) kick(v.out, t, 0.7)
      if (s === 4 || s === 12) snare(v.out, t, 0.16)
      if (s % 2 === 0) hat(v.out, t, s % 8 === 6, 0.04)
      if (s === 0 || s === 6 || s === 10) bass(v.out, t, root, sixteenth * 3, 420, 0.28)
      if (s % 2 === 0) pluck(v.send, t, chord[ARP[s]] + 12, 0.045, 'triangle')
      if (s === 0) pad(v.out, t, chord, sixteenth * 16, 0.04)
    },
  },
  victory: {
    bpm: 140,
    loop: false,
    length: 32,
    chords: [[60, 64, 67]],
    step(v, _bar, s, t) {
      const global = v.step
      const run = [60, 64, 67, 72, 76, 79, 84]
      if (global < run.length) pluck(v.out, t, run[global] + 12, 0.08)
      if (global === 0 || global === 8) kick(v.out, t)
      if (global === 8) {
        snare(v.out, t, 0.3)
        pad(v.out, t, [60, 64, 67, 72], 1.6, 0.06)
        for (const n of [72, 76, 79]) pluck(v.out, t, n, 0.06, 'sawtooth')
      }
      void s
    },
  },
}

// ───────────────────────── Lecteur ─────────────────────────

class MusicPlayer {
  intensity = 0
  private voices: Voice[] = []
  private desired: TrackName | null = null
  private timer: number | null = null

  constructor() {
    audio.subscribe(() => {
      if (audio.running && this.desired && !this.voices.some((v) => v.name === this.desired && !v.dying)) this.start(this.desired)
    })
  }

  play(name: TrackName) {
    this.desired = name
    if (this.voices.some((v) => v.name === name && !v.dying)) return
    this.start(name)
  }

  stop() {
    this.desired = null
    this.fadeAll()
  }

  setIntensity(v: number) {
    this.intensity = Math.max(0, Math.min(1, v))
  }

  private fadeAll() {
    const ctx = audio.ctx
    if (!ctx) return
    for (const v of this.voices) {
      if (v.dying) continue
      v.dying = true
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.35)
    }
  }

  private start(name: TrackName) {
    const ctx = audio.ensure()
    if (!ctx || ctx.state !== 'running') return
    this.fadeAll()
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6)
    gain.connect(audio.music)
    // écho rythmique pour l'arpège
    const track = TRACKS[name]
    const delay = ctx.createDelay(1)
    delay.delayTime.value = (60 / track.bpm) * 0.75
    const fb = ctx.createGain()
    fb.gain.value = 0.32
    const wet = ctx.createGain()
    wet.gain.value = 0.5
    delay.connect(fb).connect(delay)
    delay.connect(wet).connect(gain)
    const sendIn = ctx.createGain()
    sendIn.connect(gain)
    sendIn.connect(delay)
    this.voices.push({ name, track, out: { ctx, dest: gain }, send: { ctx, dest: sendIn }, gain, step: 0, next: ctx.currentTime + 0.08, dying: false })
    if (this.timer === null) this.timer = window.setInterval(() => this.tick(), 25)
  }

  private tick() {
    const ctx = audio.ctx
    if (!ctx || ctx.state !== 'running') return
    const horizon = ctx.currentTime + 0.12
    for (const v of this.voices) {
      const sixteenth = 60 / v.track.bpm / 4
      if (v.next < ctx.currentTime - 0.2) v.next = ctx.currentTime + 0.02 // rattrapage après une pause
      while (v.next < horizon) {
        if (!v.track.loop && v.step >= (v.track.length ?? 16)) {
          v.dying = true
          break
        }
        v.track.step(v, Math.floor(v.step / 16), v.step % 16, v.next)
        v.step += 1
        v.next += sixteenth
      }
    }
    // Retire les pistes éteintes
    this.voices = this.voices.filter((v) => {
      const dead = v.dying && (v.gain.gain.value < 0.002 || (!v.track.loop && v.next < ctx.currentTime - 2))
      if (dead) v.gain.disconnect()
      return !dead
    })
    if (this.voices.length === 0 && this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
  }
}

export const music = new MusicPlayer()
export { TRACKS }
