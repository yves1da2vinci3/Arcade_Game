/** Sons des jeux de cartes : bruits de cartes et réactions, synthétisés ; mots de l'annonceur, enregistrés (`npm run build:voices`). */
import { audio, midi, noise, sfxOut, tone, type Out } from './engine'

/** Mots de l'annonceur : public/voices/cartes/{mot}.mp3. */
export const MOTS_CARTES = ['derniere', 'oubli', 'kems', 'double', 'contre', 'rate', 'grille', 'renvoi', 'encaisse', 'manche'] as const
export type MotCartes = (typeof MOTS_CARTES)[number]
export const urlMot = (m: MotCartes) => `${import.meta.env.BASE_URL}voices/cartes/${m}.mp3`

const cache = new Map<MotCartes, Promise<AudioBuffer | null>>()
function charge(mot: MotCartes) {
  const ctx = audio.ensure()
  if (!ctx) return Promise.resolve(null)
  let p = cache.get(mot)
  if (!p) {
    p = fetch(urlMot(mot))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('absent'))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => {
        cache.delete(mot)
        return null
      })
    cache.set(mot, p)
  }
  return p
}
let parle = 0
/** Un mot à la fois : une annonce en cours n'est pas couverte par une autre. */
function dis(mot: MotCartes) {
  const o = sfxOut()
  if (!o) return
  void charge(mot).then((buf) => {
    if (!buf || o.ctx.currentTime < parle) return
    parle = o.ctx.currentTime + buf.duration * 0.8
    const src = o.ctx.createBufferSource()
    const g = o.ctx.createGain()
    src.buffer = buf
    g.gain.value = 1.15
    src.connect(g).connect(o.dest)
    src.start()
  })
}

const joue = (f: (o: Out, t: number) => void) => () => {
  const o = sfxOut()
  if (o) f(o, o.ctx.currentTime + 0.005)
}

/** Carton qui frotte puis tape. */
const carton = (o: Out, t: number, peak = 0.3) => {
  noise(o, t, { filter: 'bandpass', freq: 2600, to: 1100, q: 0.9, peak, decay: 0.045 })
  tone(o, t, { freq: 210, to: 90, peak: peak * 0.7, decay: 0.06 })
}
/** Cuivres : dents de scie désaccordées, filtrées par leur enveloppe. */
const cuivre = (o: Out, t: number, note: number, duree: number, peak = 0.1, vers?: number) => {
  for (const d of [-8, 0, 9]) tone(o, t, { type: 'sawtooth', freq: midi(note), to: vers === undefined ? undefined : midi(vers), glide: duree, detune: d, peak, attack: 0.03, decay: duree })
}

const kems = joue((o, t) => {
  ;[60, 64, 67, 72].forEach((n, i) => cuivre(o, t + i * 0.09, n, i === 3 ? 0.9 : 0.14, 0.09))
  tone(o, t + 0.27, { freq: 95, to: 32, peak: 0.9, decay: 0.6 })
  noise(o, t + 0.27, { filter: 'highpass', freq: 3800, peak: 0.28, decay: 0.8 })
  for (let i = 0; i < 9; i++) tone(o, t + 0.4 + i * 0.07, { type: 'triangle', freq: midi(84 + ((i * 5) % 12)), peak: 0.07, decay: 0.22 })
})
/** Trombone triste : quatre notes qui descendent, la dernière qui tremble. */
const trombone = joue((o, t) => {
  ;[62, 61, 60].forEach((n, i) => cuivre(o, t + i * 0.33, n - 5, 0.3, 0.09))
  for (let k = 0; k < 7; k++) cuivre(o, t + 0.99 + k * 0.13, 54 - k * 0.25, 0.15, 0.08, 53.4 - k * 0.25)
})
const buzzer = joue((o, t) => {
  for (const d of [0, 0.24]) {
    cuivre(o, t + d, 57, d ? 0.55 : 0.16, 0.13)
    cuivre(o, t + d, 61, d ? 0.55 : 0.16, 0.1)
  }
})

export const sonsCartes = {
  /** Mélange à l'américaine : deux moitiés qui s'intercalent, puis le pont. */
  melange: joue((o, t) => {
    for (let i = 0; i < 26; i++) noise(o, t + i * 0.021 + (i % 2) * 0.006, { filter: 'bandpass', freq: 2100 + ((i * 97) % 900), q: 1.6, peak: 0.13, decay: 0.022 })
    noise(o, t + 0.62, { filter: 'bandpass', freq: 900, to: 3200, q: 1, peak: 0.16, attack: 0.12, decay: 0.12 })
    carton(o, t + 0.86, 0.3)
  }),
  glisse: joue((o, t) => noise(o, t, { filter: 'bandpass', freq: 1500, to: 3600, q: 1.1, peak: 0.11, attack: 0.015, decay: 0.07 })),
  pose: joue((o, t) => noise(o, t, { filter: 'bandpass', freq: 900, to: 2600, q: 0.8, peak: 0.14, attack: 0.05, decay: 0.16 })),
  claque: joue((o, t) => carton(o, t, 0.34)),
  claqueFort: joue((o, t) => {
    carton(o, t, 0.55)
    tone(o, t, { freq: 130, to: 45, peak: 0.6, decay: 0.22 })
  }),
  attaque: joue((o, t) => {
    tone(o, t, { type: 'sawtooth', freq: 180, to: 900, glide: 0.18, peak: 0.09, decay: 0.2 })
    noise(o, t + 0.05, { filter: 'highpass', freq: 3000, peak: 0.2, decay: 0.4 })
    for (let i = 0; i < 6; i++) tone(o, t + 0.08 + i * 0.045, { type: 'triangle', freq: 1500 + ((i * 431) % 1400), peak: 0.05, decay: 0.09 })
  }),
  /** Roue des couleurs : des clics qui ralentissent. */
  roue: joue((o, t) => {
    for (let i = 0, d = 0; i < 11; i++, d += 0.026 + i * 0.006) tone(o, t + d, { type: 'square', freq: 900 + i * 45, peak: 0.05, decay: 0.025 })
  }),
  couleur: joue((o, t) => [72, 76, 79].forEach((n, i) => tone(o, t + i * 0.05, { type: 'triangle', freq: midi(n), peak: 0.13, decay: 0.32 }))),
  sens: joue((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 500, to: 2600, q: 2, peak: 0.24, attack: 0.12, decay: 0.12 })
    noise(o, t + 0.22, { filter: 'bandpass', freq: 2600, to: 500, q: 2, peak: 0.2, attack: 0.04, decay: 0.2 })
  }),
  passe: joue((o, t) => {
    tone(o, t, { type: 'square', freq: 320, peak: 0.08, decay: 0.09 })
    tone(o, t + 0.12, { type: 'square', freq: 210, peak: 0.08, decay: 0.16 })
  }),
  renvoi: () => {
    // Charleston, silence, puis la basse : les lunettes viennent de tomber
    joue((o, t) => {
      noise(o, t, { filter: 'highpass', freq: 6500, peak: 0.13, decay: 0.05 })
      noise(o, t + 0.16, { filter: 'highpass', freq: 6500, peak: 0.13, decay: 0.05 })
      tone(o, t + 0.5, { freq: 110, to: 44, peak: 0.95, decay: 0.55 })
      ;[45, 48, 45, 43].forEach((n, i) => cuivre(o, t + 0.5 + i * 0.15, n, 0.13, 0.1))
    })()
    dis('renvoi')
  },
  encaisse: () => {
    trombone()
    dis('encaisse')
  },
  /** Trois coups de timbale : un par à-coup du zoom. */
  derniere: () => {
    joue((o, t) => {
      for (let i = 0; i < 3; i++) {
        tone(o, t + i * 0.28, { freq: 118 - i * 12, to: 46, peak: 0.85, decay: 0.42 })
        cuivre(o, t + i * 0.28, 50 + i, i === 2 ? 0.75 : 0.2, 0.09)
      }
    })()
    dis('derniere')
  },
  oubli: () => {
    buzzer()
    dis('oubli')
  },
  annonce: (quoi: 'kems' | 'double' | 'contre') => {
    joue((o, t) => {
      noise(o, t, { filter: 'bandpass', freq: 400, to: 3000, q: 1, peak: 0.25, attack: 0.25, decay: 0.1 })
      tone(o, t + 0.28, { freq: 100, to: 38, peak: 0.9, decay: 0.5 })
    })()
    dis(quoi)
  },
  kems,
  rate: () => {
    trombone()
    dis('rate')
  },
  grille: () => {
    joue((o, t) => {
      tone(o, t, { freq: 160, to: 40, peak: 1, decay: 0.35 })
      noise(o, t, { filter: 'lowpass', freq: 900, peak: 0.6, decay: 0.12 })
      for (let i = 0; i < 4; i++) cuivre(o, t + 0.22 + i * 0.26, i % 2 ? 69 : 74, 0.24, 0.05)
    })()
    dis('grille')
  },
  manche: () => {
    joue((o, t) => [60, 64, 67, 72, 76].forEach((n, i) => cuivre(o, t + i * 0.08, n, i === 4 ? 0.7 : 0.12, 0.06)))()
    dis('manche')
  },
}
