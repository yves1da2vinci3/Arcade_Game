/** Effets sonores synthétisés. Chaque recette joue à l'instant `t` sur la sortie `o`. */
import type { CharacterId } from '../game/characters'
import type { MoveKind } from '../game/kits'
import { audio, midi, noise, sfxOut, tone, type Out } from './engine'

type Recipe = (o: Out, t: number) => void

function bellAt(o: Out, t: number, base: number, decay: number, peak = 0.35) {
  const partials: [number, number][] = [
    [1, 1],
    [2.4, 0.55],
    [3.9, 0.35],
    [5.6, 0.22],
  ]
  for (const [ratio, amp] of partials) tone(o, t, { type: 'sine', freq: base * ratio, peak: peak * amp, attack: 0.002, decay: decay / Math.sqrt(ratio) })
}

function crowdRoar(o: Out, t: number, dur: number, peak = 0.35) {
  noise(o, t, { filter: 'bandpass', freq: 750, q: 0.6, peak, attack: dur * 0.25, decay: dur })
  noise(o, t, { filter: 'bandpass', freq: 1700, q: 0.9, peak: peak * 0.5, attack: dur * 0.3, decay: dur * 0.9 })
}

const SPECIAL: Record<CharacterId, Recipe> = {
  // Roda de Fogo : corde du berimbau et claquement du talon (CAPOEIRA_SPECIAL, défini plus bas : appelé au moment de jouer)
  zumbi: (o, t) => CAPOEIRA_SPECIAL(o, t),
  // Les Huit Immortels : une gorgée (glouglou grave), sept claquements en rafale, puis le coup de pied sauté et la chute
  jinsoo: (o, t) => {
    for (let i = 0; i < 3; i++) tone(o, t + i * 0.06, { type: 'sine', freq: 260 - i * 30, to: 140, glide: 0.05, peak: 0.16, decay: 0.06 })
    for (let i = 0; i < 7; i++) noise(o, t + 0.2 + i * 0.12, { filter: 'bandpass', freq: 1800 + (i % 2) * 500, q: 2.2, peak: 0.3, decay: 0.04 })
    noise(o, t + 1.05, { filter: 'bandpass', freq: 700, to: 2200, q: 1.4, peak: 0.25, attack: 0.04, decay: 0.15 })
    tone(o, t + 1.26, { freq: 90, to: 30, peak: 0.9, decay: 0.45 })
    noise(o, t + 1.26, { filter: 'lowpass', freq: 360, peak: 0.5, decay: 0.35 })
  },
  // Tourbillon du Dragon Blanc : souffle circulaire, six claquements secs en rafale, puis la chute sourde
  lotus: (o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 600, to: 2400, q: 1.2, peak: 0.3, attack: 0.08, decay: 0.3 })
    for (let i = 0; i < 6; i++) noise(o, t + 0.18 + i * 0.07, { filter: 'bandpass', freq: 2200 + i * 120, q: 2.5, peak: 0.32, decay: 0.035 })
    tone(o, t + 0.75, { freq: 85, to: 32, peak: 0.85, decay: 0.45 })
    noise(o, t + 0.75, { filter: 'lowpass', freq: 380, peak: 0.5, decay: 0.35 })
  },
  // Coup de Tonnerre : grondement + craquements électriques
  titan: (o, t) => {
    noise(o, t, { filter: 'lowpass', freq: 380, peak: 0.6, attack: 0.02, decay: 1.1 })
    for (const dt of [0.02, 0.07, 0.15, 0.24]) noise(o, t + dt, { filter: 'highpass', freq: 3500, peak: 0.28, decay: 0.05 })
  },
  // Pas de Comète : traînée ascendante scintillante
  nova: (o, t) => {
    tone(o, t, { type: 'triangle', freq: 500, to: 2800, glide: 0.25, peak: 0.22, decay: 0.32 })
    for (let i = 0; i < 4; i++) tone(o, t + 0.05 + i * 0.05, { type: 'sine', freq: midi(91 + i * 3), peak: 0.08, decay: 0.2 })
  },
  // Rafale Éclair : zaps en cascade
  flash: (o, t) => {
    for (let i = 0; i < 3; i++) tone(o, t + i * 0.045, { type: 'square', freq: 2100 - i * 300, to: 260, glide: 0.08, peak: 0.1, decay: 0.09 })
    noise(o, t, { filter: 'highpass', freq: 5000, peak: 0.2, decay: 0.12 })
  },
  // Fureur du Cobra : sifflement + claquement
  kobra: (o, t) => {
    noise(o, t, { filter: 'highpass', freq: 5200, peak: 0.24, attack: 0.03, decay: 0.32 })
    tone(o, t, { type: 'sine', freq: 950, to: 180, glide: 0.06, peak: 0.35, decay: 0.07 })
  },
  // Ichigeki : claquement sec du kimono, impact sourd au plexus, puis l'onde qui retombe
  ken: (o, t) => {
    noise(o, t, { filter: 'highpass', freq: 2600, peak: 0.42, decay: 0.035 })
    noise(o, t + 0.012, { filter: 'bandpass', freq: 1800, q: 3, peak: 0.22, decay: 0.05 })
    tone(o, t, { type: 'sine', freq: 120, to: 45, glide: 0.18, peak: 0.55, decay: 0.32 })
    noise(o, t + 0.03, { filter: 'lowpass', freq: 260, peak: 0.35, attack: 0.01, decay: 0.6 })
  },
  // Ciseaux de la Mante : deux lames qui se croisent (deux « shing » métalliques), puis une stridulation brève
  mantis: (o, t) => {
    for (const [dt, f] of [
      [0, 3100],
      [0.07, 3900],
    ]) {
      noise(o, t + dt, { filter: 'highpass', freq: 4500, peak: 0.32, decay: 0.06 })
      bellAt(o, t + dt, f, 0.35, 0.09)
    }
    for (let i = 0; i < 6; i++) tone(o, t + 0.16 + i * 0.028, { type: 'square', freq: 4200, to: 3600, glide: 0.02, peak: 0.05, decay: 0.022 })
  },
}

/**
 * Spéciale capoeira (Meia-lua de compasso) : corde du berimbau (note qui plie) + claquement du talon.
 * En réserve pour un futur perso (ancienne spéciale de Ken) : la brancher dans SPECIAL sous son id.
 */
export const CAPOEIRA_SPECIAL: Recipe = (o, t) => {
  tone(o, t, { type: 'sawtooth', freq: midi(57), to: midi(59), glide: 0.12, peak: 0.16, decay: 0.45 })
  tone(o, t + 0.16, { type: 'sawtooth', freq: midi(62), to: midi(64), glide: 0.1, peak: 0.13, decay: 0.4 })
  noise(o, t, { filter: 'bandpass', freq: 3000, q: 2, peak: 0.3, decay: 0.06 })
}

export const RECIPES = {
  jab: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 2300, q: 0.8, peak: 0.5, decay: 0.05 })
    tone(o, t, { freq: 170, to: 55, peak: 0.9, decay: 0.14 })
    noise(o, t, { filter: 'lowpass', freq: 650, peak: 0.35, decay: 0.08 })
  }) as Recipe,
  heavy: ((o, t) => {
    tone(o, t, { freq: 130, to: 32, peak: 1, decay: 0.45 })
    noise(o, t, { filter: 'lowpass', freq: 1000, to: 200, peak: 0.7, decay: 0.3 })
    noise(o, t, { filter: 'bandpass', freq: 3200, peak: 0.4, decay: 0.07 })
  }) as Recipe,
  block: ((o, t) => {
    for (const [f, p] of [
      [520, 0.18],
      [790, 0.14],
      [1340, 0.1],
      [2110, 0.06],
    ])
      tone(o, t, { type: 'triangle', freq: f, peak: p, decay: 0.28 })
    noise(o, t, { filter: 'highpass', freq: 3000, peak: 0.3, decay: 0.03 })
  }) as Recipe,
  // Garde parfaite : tintement clair et net, deux partiels hauts sans souffle
  perfect: ((o, t) => {
    bellAt(o, t, 1480, 0.55, 0.26)
    tone(o, t + 0.03, { type: 'sine', freq: 2960, peak: 0.12, decay: 0.4 })
    noise(o, t, { filter: 'highpass', freq: 5200, peak: 0.34, decay: 0.025 })
  }) as Recipe,
  // Saisie : deux mains qui claquent sur le tissu
  grab: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 1100, q: 1.1, peak: 0.5, decay: 0.05 })
    noise(o, t + 0.045, { filter: 'bandpass', freq: 850, q: 1.1, peak: 0.45, decay: 0.07 })
    tone(o, t, { freq: 140, to: 70, peak: 0.4, decay: 0.12 })
  }) as Recipe,
  // Dégagement : choc sourd, puis souffle qui s'ouvre
  tech: ((o, t) => {
    tone(o, t, { freq: 240, to: 90, peak: 0.6, decay: 0.12 })
    tone(o, t, { type: 'triangle', freq: 880, to: 1320, glide: 0.08, peak: 0.16, decay: 0.2 })
    noise(o, t, { filter: 'bandpass', freq: 900, to: 2800, q: 1.2, peak: 0.35, attack: 0.02, decay: 0.16 })
  }) as Recipe,
  // Cordes : câble tendu qui grince, puis détente grave
  ropes: ((o, t) => {
    noise(o, t, { filter: 'lowpass', freq: 600, peak: 0.45, decay: 0.12 })
    tone(o, t, { type: 'sawtooth', freq: 62, to: 96, glide: 0.2, peak: 0.16, decay: 0.24 })
    tone(o, t + 0.22, { type: 'triangle', freq: 128, to: 74, glide: 0.3, peak: 0.5, decay: 0.5 })
    tone(o, t + 0.22, { type: 'triangle', freq: 193, to: 112, glide: 0.3, peak: 0.2, decay: 0.35 })
  }) as Recipe,
  // Lancement d'une spéciale : aspiration puis coup de basse
  super: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 500, to: 5200, q: 1.3, peak: 0.34, attack: 0.16, decay: 0.12 })
    tone(o, t, { type: 'sawtooth', freq: 110, to: 440, glide: 0.2, peak: 0.12, attack: 0.02, decay: 0.26 })
    tone(o, t + 0.2, { freq: 96, to: 34, peak: 0.95, decay: 0.5 })
    noise(o, t + 0.2, { filter: 'highpass', freq: 4800, peak: 0.16, decay: 0.4 })
  }) as Recipe,
  swing: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 600, to: 2600, q: 2, peak: 0.16, attack: 0.03, decay: 0.1 })) as Recipe,
  // Impacts par famille de coup, joués par-dessus le son de base
  // Coup de pied : claquement sourd du tibia
  hit_kick: ((o, t) => {
    tone(o, t, { freq: 95, to: 40, peak: 0.85, decay: 0.26 })
    noise(o, t, { filter: 'bandpass', freq: 900, q: 1.2, peak: 0.5, decay: 0.11 })
    noise(o, t, { filter: 'highpass', freq: 2600, peak: 0.3, decay: 0.05 })
  }) as Recipe,
  // Coude : « crack » sec et aigu
  hit_elbow: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 1800, q: 3, peak: 0.6, decay: 0.05 })
    tone(o, t, { type: 'square', freq: 220, to: 70, peak: 0.25, decay: 0.12 })
  }) as Recipe,
  // Genou : coup mat dans le corps
  hit_knee: ((o, t) => {
    tone(o, t, { freq: 80, to: 34, peak: 1, decay: 0.32 })
    noise(o, t, { filter: 'lowpass', freq: 700, peak: 0.55, decay: 0.16 })
  }) as Recipe,
  // Balayage : frottement au sol puis chute
  hit_sweep: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 2400, to: 500, q: 1.4, peak: 0.4, attack: 0.01, decay: 0.16 })
    tone(o, t + 0.12, { freq: 70, to: 30, peak: 0.9, decay: 0.4 })
    noise(o, t + 0.12, { filter: 'lowpass', freq: 400, peak: 0.5, decay: 0.3 })
  }) as Recipe,
  // Lame : entaille sifflante et tintement du métal
  hit_slash: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 5200, to: 2400, q: 2.5, peak: 0.45, decay: 0.08 })
    tone(o, t, { type: 'triangle', freq: 2650, peak: 0.12, decay: 0.22 })
    tone(o, t, { type: 'sine', freq: 3980, peak: 0.07, decay: 0.16 })
  }) as Recipe,
  swingHeavy: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 400, to: 2200, q: 1.6, peak: 0.3, attack: 0.06, decay: 0.2 })) as Recipe,
  dash: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 1500, to: 300, q: 1.4, peak: 0.3, attack: 0.02, decay: 0.22 })) as Recipe,
  // Esquives par perso : souffle grave et lourd (Titan) jusqu'au sifflement aigu (Nova)
  dash_titan: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 700, to: 160, q: 1.2, peak: 0.4, attack: 0.03, decay: 0.3 })
    tone(o, t + 0.05, { freq: 90, to: 48, peak: 0.28, decay: 0.2 })
  }) as Recipe,
  dash_nova: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 3400, to: 1200, q: 1.8, peak: 0.28, attack: 0.01, decay: 0.16 })) as Recipe,
  dash_flash: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 2300, to: 600, q: 1.6, peak: 0.3, attack: 0.01, decay: 0.18 })
    noise(o, t + 0.08, { filter: 'highpass', freq: 3000, peak: 0.12, decay: 0.06 })
  }) as Recipe,
  dash_kobra: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 1200, to: 340, q: 1.4, peak: 0.32, attack: 0.02, decay: 0.22 })) as Recipe,
  dash_ken: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 1700, to: 450, q: 1.5, peak: 0.3, attack: 0.015, decay: 0.2 })
    noise(o, t + 0.12, { filter: 'lowpass', freq: 500, peak: 0.25, decay: 0.08 })
  }) as Recipe,
  // Lotus : souffle circulaire, du grave vers l'aigu (tenkan)
  dash_lotus: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 800, to: 2600, q: 1.6, peak: 0.26, attack: 0.03, decay: 0.22 })) as Recipe,
  // Jin-Soo : chute ivre rattrapée, un souffle qui tombe puis un raclement de pied
  // Zumbi : esquiva au ras du sol, un glissement sourd puis la main qui frappe le sol
  dash_zumbi: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 1100, to: 260, q: 1.3, peak: 0.3, attack: 0.02, decay: 0.24 })
    noise(o, t + 0.1, { filter: 'lowpass', freq: 700, peak: 0.22, decay: 0.06 })
  }) as Recipe,
  dash_jinsoo: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 1800, to: 500, q: 1.4, peak: 0.24, attack: 0.02, decay: 0.2 })
    noise(o, t + 0.17, { filter: 'highpass', freq: 2500, peak: 0.12, decay: 0.08 })
  }) as Recipe,
  dash_mantis: ((o, t) => {
    noise(o, t, { filter: 'bandpass', freq: 2700, to: 900, q: 2.4, peak: 0.26, attack: 0.01, decay: 0.2 })
    tone(o, t, { type: 'triangle', freq: 1800, to: 2600, peak: 0.05, decay: 0.15 })
  }) as Recipe,
  stun: ((o, t) => {
    for (let i = 0; i < 4; i++) tone(o, t + i * 0.13, { type: 'sine', freq: 1500 - i * 120, to: 950 - i * 80, glide: 0.1, peak: 0.12, decay: 0.11 })
  }) as Recipe,
  ko: ((o, t) => {
    tone(o, t, { freq: 72, to: 26, peak: 1, decay: 1.3 })
    noise(o, t, { filter: 'lowpass', freq: 320, peak: 0.6, decay: 0.8 })
    for (let k = 0; k < 3; k++) bellAt(o, t + 0.25 + k * 0.3, 640, 1.2, 0.3)
    crowdRoar(o, t + 0.1, 2.2, 0.4)
  }) as Recipe,
  bell: ((o, t) => {
    for (let k = 0; k < 2; k++) bellAt(o, t + k * 0.32, 640, 1.5)
  }) as Recipe,
  fight: ((o, t) => {
    for (const n of [57, 64, 69, 72]) tone(o, t, { type: 'sawtooth', freq: midi(n), peak: 0.07, attack: 0.005, decay: 0.6 })
    tone(o, t, { freq: 150, to: 45, peak: 0.9, decay: 0.25 })
    noise(o, t, { filter: 'highpass', freq: 6000, peak: 0.22, decay: 0.9 })
    crowdRoar(o, t, 1.6, 0.3)
  }) as Recipe,
  bonusSpawn: ((o, t) => {
    ;[84, 88, 91, 96, 100].forEach((n, i) => tone(o, t + i * 0.055, { type: 'sine', freq: midi(n), peak: 0.13, decay: 0.3 }))
    noise(o, t, { filter: 'highpass', freq: 7000, peak: 0.1, attack: 0.1, decay: 0.4 })
  }) as Recipe,
  bonusPick: ((o, t) => {
    ;[72, 76, 79, 84].forEach((n, i) => tone(o, t + i * 0.065, { type: 'square', freq: midi(n), peak: 0.1, decay: 0.16 }))
  }) as Recipe,
  beep: ((o, t) => tone(o, t, { type: 'square', freq: 880, peak: 0.14, decay: 0.12 })) as Recipe,
  beepHigh: ((o, t) => tone(o, t, { type: 'square', freq: 1320, peak: 0.16, decay: 0.22 })) as Recipe,
  gong: ((o, t) => {
    for (const [r, p] of [
      [1, 0.4],
      [1.47, 0.22],
      [2.1, 0.16],
      [2.93, 0.1],
    ])
      tone(o, t, { freq: 110 * r, to: 108 * r, glide: 2.5, peak: p, attack: 0.01, decay: 2.8 })
    noise(o, t, { filter: 'lowpass', freq: 500, peak: 0.3, decay: 0.4 })
  }) as Recipe,
  click: ((o, t) => tone(o, t, { freq: 1300, to: 600, peak: 0.14, decay: 0.045 })) as Recipe,
  hover: ((o, t) => tone(o, t, { type: 'triangle', freq: 980, peak: 0.09, decay: 0.06 })) as Recipe,
  lock: ((o, t) => {
    tone(o, t, { type: 'square', freq: midi(76), peak: 0.12, decay: 0.12 })
    tone(o, t + 0.08, { type: 'square', freq: midi(83), peak: 0.12, decay: 0.25 })
    noise(o, t + 0.08, { filter: 'highpass', freq: 6500, peak: 0.08, decay: 0.3 })
  }) as Recipe,
  cheer: ((o, t) => crowdRoar(o, t, 1.2, 0.25)) as Recipe,
  // Cinématiques : changement de plan (souffle), nom qui claque (grosse basse + impact), clameur de la foule
  whoosh: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 350, to: 3200, q: 1.2, peak: 0.22, attack: 0.12, decay: 0.28 })) as Recipe,
  slam: ((o, t) => {
    tone(o, t, { type: 'sine', freq: 90, to: 38, glide: 0.5, peak: 0.6, attack: 0.004, decay: 0.9 })
    tone(o, t, { type: 'triangle', freq: 180, to: 70, glide: 0.25, peak: 0.25, attack: 0.002, decay: 0.35 })
    noise(o, t, { filter: 'lowpass', freq: 420, peak: 0.45, decay: 0.3 })
    noise(o, t, { filter: 'highpass', freq: 5200, peak: 0.12, decay: 0.5 })
  }) as Recipe,
  swell: ((o, t) => crowdRoar(o, t, 2.4, 0.32)) as Recipe,
  // Quiz Éclair : sons TV, sans foule de ring
  quizClick: ((o, t) => {
    tone(o, t, { type: 'sine', freq: 1180, to: 720, peak: 0.11, decay: 0.05 })
    tone(o, t, { type: 'triangle', freq: 640, peak: 0.06, decay: 0.07 })
  }) as Recipe,
  quizTick: ((o, t) => tone(o, t, { type: 'sine', freq: 740, peak: 0.1, decay: 0.1 })) as Recipe,
  quizTickUrgent: ((o, t) => {
    tone(o, t, { type: 'sine', freq: 980, peak: 0.12, decay: 0.12 })
    tone(o, t + 0.06, { type: 'sine', freq: 1240, peak: 0.1, decay: 0.14 })
  }) as Recipe,
  quizCorrect: ((o, t) => {
    ;[72, 76, 79, 84].forEach((n, i) => tone(o, t + i * 0.05, { type: 'sine', freq: midi(n), peak: 0.12, decay: 0.28 }))
    tone(o, t, { type: 'triangle', freq: midi(60), peak: 0.08, decay: 0.4 })
  }) as Recipe,
  quizWrong: ((o, t) => {
    tone(o, t, { type: 'triangle', freq: 220, to: 90, glide: 0.35, peak: 0.22, decay: 0.45 })
    noise(o, t, { filter: 'lowpass', freq: 480, peak: 0.18, decay: 0.35 })
  }) as Recipe,
  quizSpecial: ((o, t) => {
    ;[67, 71, 74, 79, 86].forEach((n, i) => tone(o, t + i * 0.07, { type: 'triangle', freq: midi(n), peak: 0.1, decay: 0.35 }))
    noise(o, t, { filter: 'highpass', freq: 5000, peak: 0.08, attack: 0.15, decay: 0.5 })
  }) as Recipe,
  quizWhoosh: ((o, t) => noise(o, t, { filter: 'bandpass', freq: 500, to: 2800, q: 1.1, peak: 0.14, attack: 0.05, decay: 0.18 })) as Recipe,
  ...Object.fromEntries(Object.entries(SPECIAL).map(([k, fn]) => [`special_${k}`, fn])),
  // Combo : une note par touche, de plus en plus haute (gamme pentatonique)
  ...Object.fromEntries(
    [0, 2, 4, 7, 9, 12, 14].map((semi, i) => [
      `combo_${i + 2}`,
      ((o, t) => {
        tone(o, t, { type: 'square', freq: midi(76 + semi), peak: 0.07, decay: 0.09 })
        tone(o, t, { type: 'triangle', freq: midi(88 + semi), peak: 0.06, decay: 0.14 })
      }) as Recipe,
    ]),
  ),
} as Record<string, Recipe>

function play(name: keyof typeof RECIPES | string, delay = 0) {
  const o = sfxOut()
  const r = RECIPES[name]
  if (o && r) r(o, o.ctx.currentTime + 0.005 + delay)
}

export const sfx = {
  /**
   * Impact d'un coup porté : son de base (léger ou lourd), timbre de sa famille (pied, coude, genou, balayage),
   * et dans un combo une note qui monte à chaque touche.
   */
  hit: (kind: MoveKind, strong: boolean, combo = 1) => {
    play(strong ? 'heavy' : 'jab')
    if (kind !== 'punch') play(`hit_${kind}`)
    if (combo >= 2) play(`combo_${Math.min(combo, 8)}`)
  },
  /** Spéciale du perso qui touche. */
  special: (char: CharacterId) => {
    play('heavy')
    play(`special_${char}`)
  },
  block: () => play('block'),
  perfect: () => play('perfect'),
  grab: () => play('grab'),
  tech: () => play('tech'),
  ropes: () => play('ropes'),
  super: () => play('super'),
  swing: (strong: boolean) => play(strong ? 'swingHeavy' : 'swing'),
  /** Esquive : whoosh propre au perso (sans perso : whoosh générique). */
  dash: (char?: CharacterId) => play(char ? `dash_${char}` : 'dash'),
  stun: () => play('stun'),
  ko: () => play('ko'),
  bell: (n = 2) => {
    for (let k = 0; k < Math.ceil(n / 2); k++) play('bell', k * 0.64)
  },
  fight: () => play('fight'),
  bonusSpawn: () => play('bonusSpawn'),
  bonusPick: () => play('bonusPick'),
  beep: (level: 1 | 2 = 1) => play(level === 2 ? 'beepHigh' : 'beep'),
  gong: () => play('gong'),
  click: () => play('click'),
  hover: () => play('hover'),
  lock: () => play('lock'),
  cheer: () => play('cheer'),
  whoosh: () => play('whoosh'),
  slam: () => play('slam'),
  swell: () => play('swell'),
  /** Quiz : réponse verrouillée. */
  quizClick: () => play('quizClick'),
  /** Quiz : compte à rebours (2 = dernière seconde). */
  quizTick: (level: 1 | 2 = 1) => play(level === 2 ? 'quizTickUrgent' : 'quizTick'),
  quizCorrect: () => play('quizCorrect'),
  quizWrong: () => play('quizWrong'),
  quizSpecial: () => play('quizSpecial'),
  quizWhoosh: () => play('quizWhoosh'),
}

// ───────────────────────── Ambiance de foule (continue) ─────────────────────────

let crowd: { gain: GainNode; src: AudioBufferSourceNode } | null = null

/** Niveau de la foule (0 = calme, 1 = en délire). Démarre l'ambiance au premier appel. */
export function setCrowd(level: number) {
  const ctx = audio.ensure()
  if (!ctx || ctx.state !== 'running') return
  if (!crowd) {
    const src = ctx.createBufferSource()
    src.buffer = audio.noiseBuffer(ctx)
    src.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 650
    bp.Q.value = 0.45
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2400
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(bp).connect(lp).connect(gain).connect(audio.sfx)
    src.start()
    crowd = { gain, src }
  }
  crowd.gain.gain.setTargetAtTime(0.03 + Math.min(1, level) * 0.11, ctx.currentTime, 0.25)
}

export function stopCrowd() {
  if (!crowd || !audio.ctx) return
  crowd.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.3)
}
