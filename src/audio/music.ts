/**
 * Musique.
 * - Morceaux enregistrés (src/audio/tracks.ts, public/music/) : un thème par arène de Boxe, Dodgeball et
 *   Chat & Souris, la sélection et la victoire. Lus en flux (élément audio branché sur le bus musique), en boucle.
 *   Dans les 10 dernières secondes d'une manche (`setIntensity(1)`), le morceau accélère de 6 % sans changer de hauteur.
 * - Pistes synthétisées en temps réel (séquenceur au 1/16e, planification anticipée) : « select », « fight »,
 *   « victory », en repli si un fichier manque ou ne se lit pas.
 * - Quiz : quatre lits synthétisés (studio / nuit / pixel / pulse) dont le mood suit l'étape.
 */
import { audio, midi, noise, tone, type Out } from './engine'
import type { QuizBed } from '../game/quiz/types'
import { ONE_SHOT, trackUrl, type ArenaTrack, type FileTrack } from './tracks'

type TrackName = 'select' | 'fight' | 'victory' | 'cartes'
type QuizMood = 'salon' | 'question' | 'rush' | 'reveal' | 'podium'

type PlayName = TrackName | `quiz_${QuizBed}`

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
  name: PlayName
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

function bass(o: Out, t: number, note: number, dur: number, cutoff: number, peak = 0.32, type: OscillatorType = 'sawtooth') {
  const ctx = o.ctx
  const osc = ctx.createOscillator()
  osc.type = type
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

// ───────────────────────── Pistes boxe ─────────────────────────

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
  /** Jeux de cartes : trio de salon, contrebasse qui marche, balais, piano posé. */
  cartes: {
    bpm: 112,
    loop: true,
    // ii–V–I, puis le tour qui ramène au début
    chords: [
      [62, 65, 69, 72, 76],
      [55, 59, 65, 69, 76],
      [60, 64, 67, 71, 74],
      [57, 61, 67, 70, 77],
    ],
    step(v, bar, s, t) {
      const chord = this.chords[bar % this.chords.length]
      const sixteenth = 60 / this.bpm / 4
      // Croches ternaires
      const swing = s % 4 === 2 ? sixteenth * 0.62 : 0
      const next = this.chords[(bar + 1) % this.chords.length][0]
      if (s % 4 === 0) {
        const marche = [chord[0], chord[1], chord[2], next + (bar % 2 ? 1 : -1)][s / 4]
        const n = marche - 24 + (marche > 66 ? -12 : 0)
        tone(v.out, t, { type: 'triangle', freq: midi(n), peak: 0.5, attack: 0.008, decay: sixteenth * 3.6 })
        tone(v.out, t, { type: 'sine', freq: midi(n + 12), peak: 0.1, decay: 0.09 })
      }
      if (s % 4 === 0 || s === 6 || s === 14) hat(v.out, t + swing, false, s === 4 || s === 12 ? 0.085 : 0.045)
      if (s === 4 || s === 12) noise(v.out, t, { filter: 'bandpass', freq: 3200, q: 0.6, peak: 0.07, attack: 0.03, decay: 0.16 })
      // Accords à contretemps, jamais les mêmes deux mesures de suite
      const appuis = [[0, 6], [6, 14], [2, 10], [6, 12]][bar % 4]
      if (appuis.includes(s)) for (const n of chord.slice(1)) tone(v.send, t + swing, { type: 'triangle', freq: midi(n), peak: 0.045, attack: 0.006, decay: s === 0 ? 0.9 : 0.34 })
      // Une réponse aiguë toutes les quatre mesures
      if (bar % 8 === 3 && s % 2 === 0 && s < 12) pluck(v.send, t + swing, [81, 79, 76, 77, 74, 72][s / 2], 0.045, 'triangle')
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

// ───────────────────────── Lits quiz ─────────────────────────

interface QuizBedDef {
  bpm: number
  chords: number[][]
  bassType: OscillatorType
  pluckType: OscillatorType
  padPeak: number
  kickPeak: number
  snarePeak: number
  hatPeak: number
  bassPeak: number
  pluckPeak: number
  cutoff: number
}

const QUIZ_DEFS: Record<QuizBed, QuizBedDef> = {
  /** Jeu télé lumineux, majeur. */
  studio: {
    bpm: 108,
    chords: [
      [60, 64, 67],
      [65, 69, 72],
      [67, 71, 74],
      [65, 69, 72],
    ],
    bassType: 'sawtooth',
    pluckType: 'triangle',
    padPeak: 0.045,
    kickPeak: 0.75,
    snarePeak: 0.22,
    hatPeak: 0.055,
    bassPeak: 0.3,
    pluckPeak: 0.05,
    cutoff: 520,
  },
  /** Lo-fi posé. */
  nuit: {
    bpm: 92,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [55, 58, 62],
      [52, 55, 60],
    ],
    bassType: 'triangle',
    pluckType: 'sine',
    padPeak: 0.055,
    kickPeak: 0.55,
    snarePeak: 0.12,
    hatPeak: 0.03,
    bassPeak: 0.26,
    pluckPeak: 0.035,
    cutoff: 280,
  },
  /** Carrés 8-bit. */
  pixel: {
    bpm: 120,
    chords: [
      [62, 66, 69],
      [57, 61, 64],
      [59, 62, 66],
      [55, 59, 62],
    ],
    bassType: 'square',
    pluckType: 'square',
    padPeak: 0.02,
    kickPeak: 0.7,
    snarePeak: 0.2,
    hatPeak: 0.07,
    bassPeak: 0.22,
    pluckPeak: 0.06,
    cutoff: 900,
  },
  /** Électronique tendue. */
  pulse: {
    bpm: 118,
    chords: [
      [56, 59, 63],
      [58, 61, 65],
      [51, 54, 58],
      [53, 56, 60],
    ],
    bassType: 'sawtooth',
    pluckType: 'sawtooth',
    padPeak: 0.038,
    kickPeak: 0.85,
    snarePeak: 0.28,
    hatPeak: 0.08,
    bassPeak: 0.34,
    pluckPeak: 0.04,
    cutoff: 640,
  },
}

const MOOD_TEMPO: Record<QuizMood, number> = {
  salon: 0.92,
  question: 1,
  rush: 1.1,
  reveal: 0.88,
  podium: 1.05,
}

function quizStep(bed: QuizBed, v: Voice, bar: number, s: number, t: number) {
  const def = QUIZ_DEFS[bed]
  const mood = music.quizMood
  const chord = def.chords[bar % def.chords.length]
  const root = chord[0] - 24
  const sixteenth = 60 / (def.bpm * music.quizTempo) / 4
  const drums = mood === 'salon' ? 0.25 : mood === 'reveal' ? 0.15 : mood === 'rush' ? 1.25 : mood === 'podium' ? 0.7 : 1
  const bassOn = mood !== 'reveal'
  const arpOn = mood === 'question' || mood === 'rush' || mood === 'podium'
  const padPeak = def.padPeak * (mood === 'reveal' ? 0.35 : mood === 'salon' ? 1.15 : 1)

  if (drums > 0.2) {
    if (s % 4 === 0) kick(v.out, t, def.kickPeak * Math.min(1, drums))
    if ((s === 4 || s === 12) && drums > 0.5) snare(v.out, t, def.snarePeak * drums)
    if (mood === 'rush' && (s === 6 || s === 14)) snare(v.out, t, def.snarePeak * 0.55)
    if (s % 2 === 0 || mood === 'rush') hat(v.out, t, s % 4 === 2, def.hatPeak * (mood === 'rush' ? 1.4 : drums))
  } else if (s === 0) {
    kick(v.out, t, def.kickPeak * 0.45)
  }

  if (bassOn && (s === 0 || s === 6 || s === 10 || (mood === 'rush' && s % 2 === 0))) {
    bass(v.out, t, root + (s % 4 === 2 ? 12 : 0), sixteenth * (mood === 'rush' ? 1.4 : 2.6), def.cutoff, def.bassPeak, def.bassType)
  }

  if (arpOn && s % 2 === 0) pluck(v.send, t, chord[ARP[s]] + 12, def.pluckPeak * (mood === 'rush' ? 1.2 : 1), def.pluckType)
  else if (mood === 'salon' && (s === 0 || s === 8)) pluck(v.send, t, chord[0] + 12, def.pluckPeak * 0.7, def.pluckType)

  if (s === 0) pad(v.out, t, chord, sixteenth * 16, padPeak)

  if (mood === 'podium' && bar === 0 && s < 8) {
    const run = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 19]
    if (s < run.length) pluck(v.out, t, run[s] + 12, 0.07, def.pluckType)
  }
}

function makeQuizTrack(bed: QuizBed): Track {
  const def = QUIZ_DEFS[bed]
  return {
    bpm: def.bpm,
    loop: true,
    chords: def.chords,
    step(v, bar, s, t) {
      quizStep(bed, v, bar, s, t)
    },
  }
}

const QUIZ_TRACKS = {
  quiz_studio: makeQuizTrack('studio'),
  quiz_nuit: makeQuizTrack('nuit'),
  quiz_pixel: makeQuizTrack('pixel'),
  quiz_pulse: makeQuizTrack('pulse'),
} as const satisfies Record<`quiz_${QuizBed}`, Track>

function resolveTrack(name: PlayName): Track {
  if (name.startsWith('quiz_')) return QUIZ_TRACKS[name as `quiz_${QuizBed}`]
  return TRACKS[name as TrackName]
}

// ───────────────────────── Lecteur ─────────────────────────

/** Accélération du morceau enregistré quand le temps presse (`intensity` à 1). */
const URGENT_RATE = 1.06
/** Fondu d'entrée et de sortie d'un morceau enregistré (s). */
const FILE_FADE = 0.6

/** Morceau enregistré en cours. */
interface FileVoice {
  name: FileTrack
  el: HTMLAudioElement
  gain: GainNode
  dying: boolean
}

/** Piste synthétisée jouée si le morceau enregistré manque. */
const fallback = (t: FileTrack): TrackName => (t === 'select' || t === 'victory' ? t : 'fight')
const isFile = (n: string): n is FileTrack => n === 'select' || n === 'victory' || n.includes('/')
/** Morceaux introuvables : on ne les redemande plus pendant la session. */
const missing = new Set<FileTrack>()

class MusicPlayer {
  intensity = 0
  quizMood: QuizMood = 'salon'
  quizTempo = 1
  private voices: Voice[] = []
  private files: FileVoice[] = []
  private desired: PlayName | FileTrack | null = null
  private timer: number | null = null

  constructor() {
    audio.subscribe(() => {
      if (audio.running && this.desired && !this.playing(this.desired)) this.begin(this.desired)
    })
  }

  /** Morceau de la sélection, de la victoire ou d'une arène ; piste synthétisée en repli. */
  play(name: TrackName | ArenaTrack) {
    this.desired = name
    this.quizTempo = 1
    if (this.playing(name)) return
    this.begin(name)
  }

  /** Met le morceau dans le cache HTTP (chargement de l'arène), pour qu'il démarre sans attendre. */
  preload(name: FileTrack) {
    if (!missing.has(name)) fetch(trackUrl(name)).catch(() => undefined)
  }

  private playing(name: PlayName | FileTrack) {
    return this.voices.some((v) => v.name === name && !v.dying) || this.files.some((f) => f.name === name && !f.dying)
  }

  private begin(name: PlayName | FileTrack) {
    if (isFile(name)) {
      if (missing.has(name)) this.start(fallback(name))
      else this.startFile(name)
    } else this.start(name)
  }

  /** Lit quiz + mood d'étape. Change de lit seulement si besoin ; le mood s'applique tout de suite. */
  quiz(bed: QuizBed, mood: QuizMood) {
    this.quizMood = mood
    this.quizTempo = MOOD_TEMPO[mood]
    const name: PlayName = `quiz_${bed}`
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
    const rate = this.intensity >= 0.99 ? URGENT_RATE : 1
    for (const f of this.files) if (!f.dying && f.el.playbackRate !== rate) f.el.playbackRate = rate
  }

  private fadeAll() {
    const ctx = audio.ctx
    if (!ctx) return
    for (const v of this.voices) {
      if (v.dying) continue
      v.dying = true
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.35)
    }
    for (const f of this.files) this.fadeFile(f)
  }

  private fadeFile(f: FileVoice) {
    const ctx = audio.ctx
    if (!ctx || f.dying) return
    f.dying = true
    f.gain.gain.setTargetAtTime(0, ctx.currentTime, FILE_FADE / 3)
    window.setTimeout(() => {
      f.el.pause()
      f.el.removeAttribute('src')
      f.el.load()
      f.gain.disconnect()
      this.files = this.files.filter((x) => x !== f)
    }, FILE_FADE * 1000 + 400)
  }

  private startFile(name: FileTrack) {
    const ctx = audio.ensure()
    if (!ctx || ctx.state !== 'running') return
    this.fadeAll()
    const el = new Audio()
    el.preload = 'auto'
    el.loop = !ONE_SHOT.has(name)
    el.preservesPitch = true
    el.src = trackUrl(name)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.connect(audio.music)
    ctx.createMediaElementSource(el).connect(gain)
    const f: FileVoice = { name, el, gain, dying: false }
    this.files.push(f)
    // Fichier absent ou illisible : piste synthétisée à la place, si ce morceau est toujours voulu
    // (lecture refusée par le navigateur : le fichier n'est pas en cause, il sera redemandé)
    const fail = (gone = true) => {
      if (f.dying) return
      if (gone) missing.add(name)
      this.fadeFile(f)
      if (this.desired === name) this.start(fallback(name))
    }
    el.addEventListener('error', () => fail(), { once: true })
    el.addEventListener(
      'playing',
      () => {
        if (!f.dying) gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FILE_FADE)
      },
      { once: true },
    )
    el.addEventListener('ended', () => this.fadeFile(f), { once: true })
    this.setIntensity(this.intensity)
    el.play().catch((e: unknown) => fail((e as Error)?.name !== 'NotAllowedError'))
  }

  private start(name: PlayName) {
    const ctx = audio.ensure()
    if (!ctx || ctx.state !== 'running') return
    this.fadeAll()
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6)
    gain.connect(audio.music)
    const track = resolveTrack(name)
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
      const bpm = v.name.startsWith('quiz_') ? v.track.bpm * this.quizTempo : v.track.bpm
      const sixteenth = 60 / bpm / 4
      if (v.next < ctx.currentTime - 0.2) v.next = ctx.currentTime + 0.02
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
