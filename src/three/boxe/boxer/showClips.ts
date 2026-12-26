/**
 * Clips « spectacle » propres à chaque perso : danse de victoire (en boucle) et entrée sur le ring.
 *
 * Même format que les coups spéciaux (`moves.ts`), sans miroir : membre « A » = droit, « B » = gauche.
 * Les danses sont de vraies séquences sur 8 temps (4 à 6 s) : pieds ancrés au sol (`plant`, tenus par IK
 * pendant que le bassin bouge), bassin (`bx`, `roll`) et poitrine (`cx`, `cy`, `cz`) actifs.
 *
 * Repères utiles pour les bras : sx ≈ -π/2 = bras tendu devant ; avec ex ≈ -1.7 l'avant-bras remonte
 * à la verticale ; `inw` négatif écarte le bras sur le côté (double biceps : sx -1.57, inw -1.3),
 * `inw` positif le ramène devant le corps (bras croisés). `hy` positif tourne la tête vers sa gauche.
 */
import { CHARACTERS, type CharacterId } from '../../game/characters'
import { ARM_GUARD, evalClip, flattenClip, pose, type ArmPose, type Key, type LegPose, type MovePose } from './moves'

type P = Parameters<typeof pose>[0]

/** Pied ancré au sol : position donnée par la pose (hanche, genou), tenue par IK. */
const F = (hx = 0, knee = 0.25, hz = 0.06, ank = 0): LegPose => ({ hx, hz, knee, ank, plant: 1 })
/** Jambe libre (levée), en cinématique directe. */
const UP = (hx: number, knee: number, hz = 0.04, ank = 0.2): LegPose => ({ hx, hz, knee, ank, plant: 0 })

/** Clés en secondes sur une boucle de `period` secondes. */
const timed = (period: number, keys: [number, P][]): Key[] => keys.map(([s, p]) => ({ at: s / period, pose: pose(p) }))
/** Ferme une boucle : la dernière clé reprend la première (`extra` : canaux à garder, ex. un tour complet). */
const loop = (keys: Key[], extra: Partial<MovePose> = {}): Key[] => [...keys, { at: 1, pose: { ...keys[0].pose, ...extra } }]

const STAND: P = { y: 0, legA: F(0, 0.12, 0.05), legB: F(0, 0.12, 0.05) }
const GUARD: P = { y: -0.02, legA: F(0.16, 0.25), legB: F(-0.18, 0.25), armA: ARM_GUARD, armB: ARM_GUARD }

// ───────────────────────── Danses de victoire ─────────────────────────

const BICEPS: ArmPose = { sx: -1.57, inw: -1.3, ex: -1.85, wx: 0.3 }
const HIP_HAND: ArmPose = { sx: 0.25, inw: -0.75, ex: -1.9 }

/**
 * Titan : running man sur 8 temps (genou levé, le pied retombe devant pendant que l'autre glisse
 * en arrière), puis poses de culturiste (double biceps, « most muscular ») et doigt vers le ciel.
 */
function titanDance(): { period: number; keys: Key[] } {
  const period = 5.0
  const beat = 0.3
  const keys: [number, P][] = []
  // 8 temps : 4 pas (genou levé, pied posé)
  for (let i = 0; i < 4; i++) {
    const t = i * beat * 2
    const rightUp = i % 2 === 0
    const up = UP(-1.2, 1.7, 0.04, 0.35)
    const center = F(0.04, 0.32, 0.05)
    // Genou levé, poings remontés
    keys.push([t, { y: -0.03, cx: 0.05, hx: 0.05, legA: rightUp ? up : center, legB: rightUp ? center : up, armA: { sx: -1.45, inw: 0.28, ex: -1.3 }, armB: { sx: -1.35, inw: 0.28, ex: -1.35 } }])
    // Le pied retombe devant, l'autre glisse en arrière ; poings qui « pompent » vers le bas, buste voûté
    const front = F(-0.36, 0.38, 0.05)
    const back = F(0.46, 0.42, 0.05, 0.35)
    keys.push([t + beat, { y: -0.11, cx: 0.2, tx: 0.16, hx: 0.18, legA: rightUp ? front : back, legB: rightUp ? back : front, armA: { sx: -0.2, inw: 0.22, ex: -1.6 }, armB: { sx: -0.25, inw: 0.22, ex: -1.6 } }])
  }
  const wide = F(0, 0.3, 0.2)
  const t0 = 8 * beat
  keys.push(
    [t0 + 0.35, { y: -0.06, tx: -0.12, cx: -0.12, hx: -0.15, legA: wide, legB: wide, armA: BICEPS, armB: BICEPS }],
    [t0 + 0.75, { y: -0.08, tx: -0.14, cx: -0.16, hx: -0.18, hy: 0.25, legA: wide, legB: wide, armA: { ...BICEPS, ex: -2.05 }, armB: { ...BICEPS, ex: -2.05 } }],
    [t0 + 1.0, { y: -0.08, tx: -0.14, cx: -0.16, hx: -0.18, hy: -0.2, legA: wide, legB: wide, armA: { ...BICEPS, ex: -2.05 }, armB: { ...BICEPS, ex: -2.05 } }],
    [t0 + 1.35, { y: -0.15, tx: 0.3, cx: 0.32, hx: 0.12, legA: F(0, 0.5, 0.22), legB: F(0, 0.5, 0.22), armA: { sx: -0.55, inw: 0.68, ex: -1.4 }, armB: { sx: -0.55, inw: 0.68, ex: -1.4 } }],
    [t0 + 1.55, { y: -0.16, tx: 0.32, cx: 0.36, hx: 0.12, legA: F(0, 0.52, 0.22), legB: F(0, 0.52, 0.22), armA: { sx: -0.5, inw: 0.72, ex: -1.45 }, armB: { sx: -0.5, inw: 0.72, ex: -1.45 } }],
    [t0 + 1.95, { y: 0.02, tx: -0.08, cx: -0.08, hx: -0.32, roll: -0.05, legA: F(0, 0.1, 0.08), legB: F(0, 0.1, 0.08), armA: { sx: -2.95, inw: -0.25, ex: -0.3 }, armB: HIP_HAND }],
  )
  return { period, keys: loop(timed(period, keys)) }
}

/**
 * Nova : floss (bras tendus qui balaient d'un côté à l'autre, l'un devant l'autre derrière, hanches
 * à l'opposé), puis coup de pied retourné complet et salut taekwondo.
 */
function novaDance(): { period: number; keys: Key[] } {
  const period = 5.4
  const swing = 0.28
  const keys: [number, P][] = []
  const behind: ArmPose = { sx: 0.42, inw: -0.32, ex: -0.08 }
  const across: ArmPose = { sx: -0.32, inw: 0.9, ex: -0.08 }
  for (let i = 0; i < 8; i++) {
    const toRight = i % 2 === 0
    // Bras vers sa droite : bras droit derrière, bras gauche croisé devant ; hanches vers la gauche
    const s = toRight ? 1 : -1
    keys.push([
      i * swing,
      {
        y: -0.06,
        bx: 0.1 * s,
        roll: 0.08 * s,
        cz: -0.08 * s,
        hy: 0.15 * s,
        legA: F(0, 0.32, 0.1),
        legB: F(0, 0.32, 0.1),
        armA: toRight ? behind : across,
        armB: toRight ? across : behind,
      },
    ])
  }
  const t0 = 8 * swing
  const TURN = Math.PI * 2
  keys.push(
    // Armé : accroupie, de profil
    [t0 + 0.25, { y: -0.09, yaw: 0.3, legA: F(0.2, 0.45), legB: F(-0.15, 0.45), armA: ARM_GUARD, armB: ARM_GUARD }],
    // Pivot sur la jambe gauche, genou droit armé
    [t0 + 0.55, { y: 0.03, yaw: TURN * 0.42, ty: -0.2, legA: UP(-0.6, 1.7, 0.8), legB: UP(0, 0.2, 0.04, 0.3), armA: { sx: -0.6, inw: -0.4, ex: -1.4 }, armB: ARM_GUARD }],
    // Jambe claquée tendue à hauteur de tête, buste couché à l'opposé
    [t0 + 0.8, { y: 0.06, yaw: TURN * 0.72, roll: -0.42, ty: -0.35, tz: -0.1, hy: -0.4, legA: UP(-0.45, 0.06, 1.55, 0.4), legB: UP(0.04, 0.1, 0.04, 0.3), armA: { sx: 0.45, inw: -0.6, ex: -0.4 }, armB: ARM_GUARD }],
    [t0 + 1.05, { y: 0.02, yaw: TURN * 0.94, roll: -0.15, legA: UP(-0.3, 1.2, 0.6), legB: UP(0, 0.2, 0.04, 0.3), armA: ARM_GUARD, armB: ARM_GUARD }],
    // Réception en garde
    [t0 + 1.3, { y: -0.08, yaw: TURN, legA: F(0.18, 0.45), legB: F(-0.18, 0.45), armA: ARM_GUARD, armB: ARM_GUARD }],
    // Junbi (prête) : pieds écartés, poings devant la ceinture, puis salut du bras levé
    [t0 + 1.75, { y: 0, yaw: TURN, legA: F(0, 0.1, 0.12), legB: F(0, 0.1, 0.12), armA: { sx: -0.4, inw: 0.5, ex: -1.25 }, armB: { sx: -0.4, inw: 0.5, ex: -1.25 } }],
    [t0 + 2.2, { y: 0, yaw: TURN, hy: 0.3, tz: 0.08, legA: F(0, 0.1, 0.12), legB: F(0, 0.1, 0.12), armA: { sx: -2.6, inw: -0.4, ex: -1.6 }, armB: { sx: -0.4, inw: 0.5, ex: -1.25 } }],
    [t0 + 2.75, { y: -0.03, yaw: TURN, hy: 0.25, tz: 0.06, legA: F(0, 0.2, 0.1), legB: F(0, 0.2, 0.1), armA: { sx: -2.5, inw: -0.6, ex: -1.3 }, armB: { sx: -0.4, inw: 0.5, ex: -1.25 } }],
  )
  // Le tour complet reste acquis : la boucle reprend à 2π (≡ 0)
  return { period, keys: loop(timed(period, keys), { yaw: TURN }) }
}

/**
 * Flash : Ali shuffle (pieds qui alternent très vite, mains basses, buste en arrière, l'air moqueur),
 * provocation de la tête, second shuffle, puis dab.
 */
function flashDance(): { period: number; keys: Key[] } {
  const period = 5.2
  const step = 0.17
  const keys: [number, P][] = []
  const lowA: ArmPose = { sx: -0.5, inw: 0.25, ex: -1.6 }
  const lowB: ArmPose = { sx: -0.42, inw: 0.25, ex: -1.75 }
  const shuffle = (t0: number) => {
    for (let i = 0; i < 8; i++) {
      const a = i % 2 === 0
      keys.push([
        t0 + i * step,
        {
          y: a ? 0.01 : 0.03,
          tx: -0.08,
          hy: a ? 0.12 : -0.12,
          legA: a ? F(-0.32, 0.22) : F(0.3, 0.24, 0.06, 0.3),
          legB: a ? F(0.3, 0.24, 0.06, 0.3) : F(-0.32, 0.22),
          armA: lowA,
          armB: lowB,
        },
      ])
    }
  }
  shuffle(0)
  const loose: ArmPose = { sx: 0.1, inw: -0.38, ex: -0.35 }
  keys.push(
    [1.55, { y: -0.03, tx: -0.12, hx: -0.1, hy: 0.32, legA: F(-0.1, 0.25, 0.1), legB: F(0.1, 0.25, 0.1), armA: loose, armB: loose }],
    [1.85, { y: -0.03, tx: -0.12, hx: -0.1, hy: -0.32, legA: F(-0.1, 0.25, 0.1), legB: F(0.1, 0.25, 0.1), armA: loose, armB: loose }],
    [2.15, { y: -0.03, tx: -0.1, hx: -0.12, hy: 0.15, legA: F(-0.1, 0.25, 0.1), legB: F(0.1, 0.25, 0.1), armA: loose, armB: loose }],
  )
  shuffle(2.35)
  // Dab : visage dans le coude gauche, bras droit tendu en diagonale vers le haut
  const dab: P = {
    y: -0.05,
    tx: 0.16,
    cz: -0.12,
    hx: 0.5,
    hy: 0.38,
    legA: F(-0.05, 0.32, 0.14),
    legB: F(0.05, 0.32, 0.14),
    armB: { sx: -1.9, inw: 0.95, ex: -1.6 },
    armA: { sx: -0.5, inw: -2.2, ex: -0.05 },
  }
  keys.push([4.0, dab], [4.7, { ...dab, y: -0.07 }])
  return { period, keys: loop(timed(period, keys)) }
}

/**
 * Kobra : pas du cheval (galop sur place, un pied qui tape deux fois puis l'autre, genoux fléchis,
 * poignets croisés comme tenant des rênes), puis lasso au-dessus de la tête.
 */
function kobraDance(): { period: number; keys: Key[] } {
  const beat = 0.45
  const period = beat * 12
  const keys: [number, P][] = []
  const rein = (dip: number): { armA: ArmPose; armB: ArmPose } => ({
    armA: { sx: -1.1 + dip, inw: 0.82, ex: -1.1, wx: 0.2 },
    armB: { sx: -1.0 + dip, inw: 0.86, ex: -1.18, wx: 0.2 },
  })
  const lasso: ArmPose[] = [
    { sx: -2.9, inw: -0.35, ex: -0.6, wz: 0.4 },
    { sx: -2.6, inw: 0.05, ex: -0.9, wz: 0 },
    { sx: -2.9, inw: 0.3, ex: -0.6, wz: -0.4 },
    { sx: -3.1, inw: -0.05, ex: -0.4, wz: 0 },
  ]
  for (let b = 0; b < 12; b++) {
    // Deux temps par pied : le droit (A) tape sur les temps 1-2, le gauche sur 3-4, etc.
    const rightTaps = Math.floor(b / 2) % 2 === 0
    const s = rightTaps ? 1 : -1 // appui sur l'autre jambe : bassin de ce côté (bx positif = vers sa gauche)
    const support = F(0.04, 0.48, 0.22)
    for (const half of [0, 1]) {
      const t = b * beat + half * beat * 0.5
      const tap = half === 1
      const free = tap ? F(-0.12, 0.42, 0.22) : UP(-0.38, 1.05, 0.22, 0.3)
      const arms = b < 8 ? rein(tap ? 0.14 : 0) : { armA: lasso[(b * 2 + half) % 4], armB: rein(tap ? 0.12 : 0).armB }
      keys.push([
        t,
        {
          y: tap ? -0.12 : -0.06,
          bx: 0.05 * s,
          roll: 0.04 * s,
          tx: 0.06,
          cx: tap ? 0.1 : 0,
          hx: tap ? 0.12 : -0.04,
          legA: rightTaps ? free : support,
          legB: rightTaps ? support : free,
          ...arms,
        },
      ])
    }
  }
  return { period, keys: loop(timed(period, keys)) }
}

// ───────────────────────── Capoeira : ginga et roue ─────────────────────────

/** Bras replié devant le visage, et bras ouvert en arrière : le balancier de la ginga. */
const SHIELD: ArmPose = { sx: -1.3, inw: 0.78, ex: -1.4 }
const TRAIL: ArmPose = { sx: 0.3, inw: -0.5, ex: -0.55 }
const MID: ArmPose = { sx: -0.9, inw: 0.2, ex: -1.3 }
/** Bras de protection baissé devant la poitrine (ginga du gros plan d'entrée : le visage reste visible). */
const SHIELD_LOW: ArmPose = { sx: -0.7, inw: 0.6, ex: -1.5 }
const calm = (p: P): P => ({ ...p, armA: p.armA === SHIELD ? SHIELD_LOW : p.armA, armB: p.armB === SHIELD ? SHIELD_LOW : p.armB })

/**
 * Les trois appuis de la ginga : jambe droite en arrière, pieds parallèles, jambe gauche en arrière.
 * Le bras du côté de la jambe arrière passe devant le visage. `bx` : décalage latéral (roue de la danse).
 */
const GINGA = {
  rightBack: (bx = 0): P => ({
    y: -0.2,
    bx: bx + 0.1,
    yaw: -0.4,
    tx: 0.3,
    ty: 0.5,
    hy: -0.1,
    legA: F(0.55, 0.35, 0.1, 0.5),
    legB: F(-0.25, 0.7, 0.22),
    armA: SHIELD,
    armB: TRAIL,
  }),
  parallel: (bx = 0): P => ({ y: -0.24, bx, tx: 0.22, legA: F(0, 0.6, 0.32), legB: F(0, 0.6, 0.32), armA: MID, armB: MID }),
  leftBack: (bx = 0): P => ({
    y: -0.2,
    bx: bx - 0.1,
    yaw: 0.4,
    tx: 0.3,
    ty: -0.5,
    hy: 0.1,
    legA: F(-0.25, 0.7, 0.22),
    legB: F(0.55, 0.35, 0.1, 0.5),
    armA: TRAIL,
    armB: SHIELD,
  }),
}

/** Ginga en boucle : la garde du capoeiriste, qui ne tient jamais en place. */
const GINGA_PERIOD = 1.7
const GINGA_LOOP: Key[] = loop(
  timed(GINGA_PERIOD, [
    [0, GINGA.rightBack()],
    [GINGA_PERIOD * 0.25, GINGA.parallel()],
    [GINGA_PERIOD * 0.5, GINGA.leftBack()],
    [GINGA_PERIOD * 0.75, GINGA.parallel()],
  ]),
)

/**
 * Aú (roue) : le corps tourne autour de l'axe avant, mains au sol, jambes écartées en l'air.
 * Le squelette pivote au niveau du sol : `y` et `bx` compensent pour que le centre du corps
 * reste à hauteur de hanches et avance de `travel` mètres. `from` → `to` : angle de roulis (radians).
 */
function au(t0: number, dur: number, from: number, to: number, bx0: number, travel: number): [number, P][] {
  const H = 0.95
  const steps = 8
  const keys: [number, P][] = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const roll = from + (to - from) * u
    // Avancement dans le tour (0 debout, 0.5 en appui sur les mains)
    const turn = Math.abs(roll - from)
    const up = Math.sin(turn / 2) ** 2
    const air = UP(0, 0.1, 0.25 + 0.45 * up, 0.5)
    keys.push([
      t0 + dur * u,
      {
        roll,
        y: 1.15 * (1 - Math.cos(turn)),
        bx: bx0 + travel * u + H * Math.sin(roll),
        tx: 0.05,
        hx: -0.2 * up,
        legA: air,
        legB: air,
        armA: { sx: -3.0 + 1.4 * (1 - up), inw: -0.25, ex: -0.1 },
        armB: { sx: -3.0 + 1.4 * (1 - up), inw: -0.25, ex: -0.1 },
      },
    ])
  }
  return keys
}

/**
 * Capoeira : ginga sur 4 temps, roue d'un côté, ginga, roue de l'autre, et salut bras ouverts.
 * En réserve pour un futur perso (c'était la danse de Ken avant son passage au karaté).
 */
export function capoeiraDance(): { period: number; keys: Key[] } {
  const period = 6.2
  const side = 0.7
  const TAU = Math.PI * 2
  const keys: [number, P][] = [
    [0, GINGA.rightBack()],
    [0.4, GINGA.parallel()],
    [0.8, GINGA.leftBack()],
    [1.2, GINGA.parallel()],
    // Roue vers sa gauche
    ...au(1.5, 0.95, 0, -TAU, 0, side),
    [2.75, { ...GINGA.parallel(side), roll: -TAU }],
    [3.15, { ...GINGA.rightBack(side), roll: -TAU }],
    [3.55, { ...GINGA.parallel(side), roll: -TAU }],
    // Roue retour
    ...au(3.85, 0.95, -TAU, 0, side, -side),
    [5.05, GINGA.parallel()],
    // Salut : debout, bras grands ouverts, tête haute
    [5.45, { y: 0, tx: -0.1, cx: -0.12, hx: -0.2, legA: F(0, 0.12, 0.2), legB: F(0, 0.12, 0.2), armA: { sx: -1.9, inw: -1.0, ex: -0.3 }, armB: { sx: -1.9, inw: -1.0, ex: -0.3 } }],
    [5.9, { y: -0.02, tx: -0.12, cx: -0.14, hx: -0.22, legA: F(0, 0.14, 0.2), legB: F(0, 0.14, 0.2), armA: { sx: -2.0, inw: -1.05, ex: -0.25 }, armB: { sx: -2.0, inw: -1.05, ex: -0.25 } }],
  ]
  return { period, keys: loop(timed(period, keys)) }
}

// Karaté (Ken) : bras et appuis de base
/** Fudo-dachi : debout, pieds écartés, poings fermés devant la ceinture. */
const READY: P = { y: -0.02, legA: F(0, 0.12, 0.12), legB: F(0, 0.12, 0.12), armA: { sx: -0.35, inw: 0.35, ex: -1.0 }, armB: { sx: -0.35, inw: 0.35, ex: -1.0 } }
/** Hikite : poing tiré à la hanche. */
const HIKITE: ArmPose = { sx: 0.35, inw: 0.05, ex: -1.9 }
/** Gedan-barai : avant-bras qui balaie vers le bas, devant la cuisse avant. */
const GEDAN: ArmPose = { sx: -0.55, inw: 0.15, ex: -0.1 }
/** Poing tendu au plexus (gyaku-zuki tenu). */
const ZUKI: ArmPose = { sx: -1.5, inw: 0.18, ex: -0.05 }
/** Bras croisés devant le visage (salut « Osu »). */
const CROSS: ArmPose = { sx: -1.9, inw: 0.95, ex: -1.0 }
/** Fin du salut « Osu » : bras rabattus vers le bas et l'extérieur, poings à hauteur de ceinture. */
const OSU_DOWN: ArmPose = { sx: -0.25, inw: -0.15, ex: -0.9 }
/** Zenkutsu-dachi (fente avant), jambe gauche devant (`left`) ou droite devant. */
const zenkutsu = (left: boolean): P => {
  const front = F(-0.6, 0.85, 0.08)
  const back = F(0.55, 0.12, 0.08)
  return { y: -0.16, legA: left ? back : front, legB: left ? front : back }
}

/**
 * Ken (karaté) : kata court des deux côtés (fente avant, gedan-barai, gyaku-zuki), mae-geri sauté avec
 * kiai, puis salut « Osu » : bras croisés devant le visage, rabattus, et inclinaison.
 */
function kenDance(): { period: number; keys: Key[] } {
  const period = 5.8
  const keys: [number, P][] = [
    [0, READY],
    // Kata, côté gauche : fente gauche + gedan-barai, puis gyaku-zuki droit tenu
    [0.35, { ...zenkutsu(true), yaw: -0.3, armA: HIKITE, armB: GEDAN }],
    [0.65, { ...zenkutsu(true), yaw: 0.35, ty: 0.3, tx: 0.12, armA: ZUKI, armB: HIKITE }],
    [0.95, { ...zenkutsu(true), yaw: 0.35, ty: 0.3, tx: 0.12, armA: ZUKI, armB: HIKITE }],
    [1.25, READY],
    // Même chose côté droit
    [1.6, { ...zenkutsu(false), yaw: 0.3, armA: GEDAN, armB: HIKITE }],
    [1.9, { ...zenkutsu(false), yaw: -0.35, ty: -0.3, tx: 0.12, armA: HIKITE, armB: ZUKI }],
    [2.2, { ...zenkutsu(false), yaw: -0.35, ty: -0.3, tx: 0.12, armA: HIKITE, armB: ZUKI }],
    // Mae-geri sauté : flexion, saut genou gauche armé, jambe droite qui claque devant
    [2.5, { y: -0.16, tx: 0.15, legA: F(0, 0.6, 0.1), legB: F(0, 0.6, 0.1), armA: ARM_GUARD, armB: ARM_GUARD }],
    [2.72, { y: 0.24, tx: -0.08, legA: UP(-1.65, 0.08, 0.04, 0.4), legB: UP(-0.6, 1.7), armA: ARM_GUARD, armB: ARM_GUARD }],
    [2.98, { y: -0.12, tx: 0.08, legA: F(-0.15, 0.55, 0.1), legB: F(0.1, 0.55, 0.1), armA: ARM_GUARD, armB: ARM_GUARD }],
    // Salut « Osu »
    [3.3, READY],
    [3.65, { ...STAND, armA: CROSS, armB: CROSS }],
    [4.0, { ...STAND, cx: -0.08, hx: -0.08, armA: OSU_DOWN, armB: OSU_DOWN }],
    [4.5, { ...STAND, tx: 0.45, cx: 0.12, hx: 0.25, armA: OSU_DOWN, armB: OSU_DOWN }],
    [5.0, { ...STAND, armA: OSU_DOWN, armB: OSU_DOWN }],
    [5.4, READY],
  ]
  return { period, keys: loop(timed(period, keys)) }
}

/** Wing Chun (Lotus) : main avant tendue sur la ligne centrale (man sao), main arrière devant le sternum (wu sao). */
const MAN_SAO: ArmPose = { sx: -1.45, inw: 0.35, ex: -0.5, wx: -0.3 }
const WU_SAO: ArmPose = { sx: -1.15, inw: 0.55, ex: -1.55, wx: -0.4 }
/** Poing vertical tendu sur la ligne centrale. */
const CHAIN: ArmPose = { sx: -1.55, inw: 0.34, ex: -0.05 }
/** Salut poing-paume (bao quan li) : poing droit dans la paume gauche, devant la poitrine. */
const SALUTE_FIST: ArmPose = { sx: -1.15, inw: 0.85, ex: -1.7 }
const SALUTE_PALM: ArmPose = { sx: -1.15, inw: 0.95, ex: -1.6, wx: -0.5 }
/** Mains de nuage (tai-chi) : main haute qui passe devant le visage, main basse qui balaie devant le ventre. */
const CLOUD_HI: ArmPose = { sx: -1.6, sy: 0.4, inw: 0.8, ex: -0.9, wx: -0.3 }
const CLOUD_LO: ArmPose = { sx: -0.6, inw: 0.6, ex: -0.8, wx: -0.2 }
/** Garde Wing Chun : genoux fléchis et rentrés, main avant gauche (membre B) tendue. */
const LOTUS_READY: P = { y: -0.06, legA: F(-0.12, 0.5, 0.06), legB: F(0.12, 0.5, 0.06), armA: WU_SAO, armB: MAN_SAO }

/**
 * Lotus (Wing Chun & Aïkido) : mains de nuage du tai-chi d'un côté puis de l'autre, rafale de poings en chaîne,
 * posture de la grue sur une jambe, puis salut poing-paume et inclinaison.
 */
function lotusDance(): { period: number; keys: Key[] } {
  const period = 6
  const cloud = (side: 1 | -1): P => ({
    y: -0.1,
    bx: side * 0.06,
    yaw: side * 0.3,
    ty: side * 0.15,
    hy: side * -0.2,
    legA: F(0, 0.55, 0.12),
    legB: F(0, 0.55, 0.12),
    armA: side > 0 ? CLOUD_HI : CLOUD_LO,
    armB: side > 0 ? CLOUD_LO : CLOUD_HI,
  })
  const punch = (a: boolean): P => ({ ...LOTUS_READY, tx: 0.12, bz: 0.04, armA: a ? CHAIN : WU_SAO, armB: a ? WU_SAO : CHAIN })
  const keys: [number, P][] = [
    [0, LOTUS_READY],
    [0.6, cloud(1)],
    [1.2, cloud(-1)],
    [1.8, cloud(1)],
    [2.4, cloud(-1)],
    [2.75, LOTUS_READY],
    [2.9, punch(true)],
    [3.05, punch(false)],
    [3.2, punch(true)],
    [3.35, punch(false)],
    [3.5, punch(true)],
    // La grue : sur la jambe gauche, genou droit levé, une main haute, l'autre basse en crochet
    [3.9, { y: 0.02, tx: 0.04, legA: UP(-1.1, 1.6, 0.06, 0.4), legB: F(0.02, 0.2), armA: { sx: -2.6, inw: -0.2, ex: -0.4, wx: 0.6 }, armB: { sx: -0.4, inw: -0.3, ex: -0.3, wx: -0.6 } }],
    [4.4, { y: 0.02, tx: 0.04, legA: UP(-1.15, 1.65, 0.06, 0.4), legB: F(0.02, 0.22), armA: { sx: -2.65, inw: -0.2, ex: -0.4, wx: 0.6 }, armB: { sx: -0.4, inw: -0.3, ex: -0.3, wx: -0.6 } }],
    // Salut poing-paume et inclinaison
    [4.85, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }],
    [5.2, { ...STAND, tx: 0.3, cx: 0.1, hx: 0.2, armA: SALUTE_FIST, armB: SALUTE_PALM }],
    [5.6, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }],
  ]
  return { period, keys: loop(timed(period, keys)) }
}

/** Zui Quan (Jin-Soo) : main en coupe portée à la bouche (il boit à une gourde imaginaire). */
const DRINK: ArmPose = { sx: -1.5, inw: 0.65, ex: -2.4, wx: 0.8 }
/** Gourde levée au-dessus de la tête, au public. */
const TOAST: ArmPose = { sx: -2.75, inw: 0.2, ex: -0.5, wx: 0.6 }
/** Main libre, ballante, un peu écartée (l'équilibre d'un ivrogne). */
const LOOSE: ArmPose = { sx: 0.15, inw: -0.5, ex: -0.5 }
/** Garde ivre : main avant en coupe devant la bouche (membre B), main arrière basse et ouverte. */
const DRUNK_READY: P = { y: -0.06, tx: -0.05, legA: F(0.14, 0.6, 0.1), legB: F(-0.2, 0.25, 0.06), armA: { sx: -0.3, inw: -0.1, ex: -0.9, wx: -0.2 }, armB: { sx: -1.3, inw: 0.55, ex: -2.2, wx: 0.6 } }
/** Titubation : penché en arrière sur un pied (`side` = 1 vers sa gauche), l'autre pied qui cherche le sol. */
const stagger = (side: 1 | -1, back = 0.12): P => ({
  y: -0.04,
  bx: side * 0.12,
  tx: -back,
  tz: side * 0.16,
  roll: side * 0.08,
  hy: side * -0.15,
  legA: side > 0 ? UP(-0.25, 0.5, 0.12, 0.2) : F(0.05, 0.35, 0.08),
  legB: side > 0 ? F(0.05, 0.35, 0.08) : UP(-0.25, 0.5, 0.12, 0.2),
  armA: side > 0 ? LOOSE : DRINK,
  armB: side > 0 ? DRINK : LOOSE,
})

/**
 * Jin-Soo (Zui Quan) : il lève sa gourde au public, boit, titube d'un pied sur l'autre, hoquette (sursaut des
 * épaules), manque de tomber en arrière et se rattrape, puis salue en ivrogne, une main en coupe sur le cœur.
 */
function jinsooDance(): { period: number; keys: Key[] } {
  const period = 6.4
  const keys: [number, P][] = [
    [0, DRUNK_READY],
    [0.5, { ...STAND, tx: -0.1, hx: -0.15, armA: LOOSE, armB: TOAST }],
    [1.0, { ...STAND, tx: -0.22, hx: -0.35, armA: LOOSE, armB: DRINK }],
    [1.4, { ...STAND, tx: -0.18, hx: -0.3, armA: LOOSE, armB: DRINK }],
    [1.9, stagger(1)],
    [2.4, stagger(-1)],
    [2.9, stagger(1, 0.18)],
    // Hoquet : les épaules sautent, la tête part en arrière
    [3.1, { ...STAND, y: 0.04, cx: -0.12, hx: -0.25, armA: LOOSE, armB: DRINK }],
    [3.3, { ...STAND, y: -0.02, cx: 0.04, hx: 0.05, armA: LOOSE, armB: DRINK }],
    // Il manque de tomber en arrière, bras qui moulinent, et se rattrape d'un coup de reins
    [3.8, { y: -0.12, tx: -0.42, hx: 0.2, legA: F(-0.3, 0.6, 0.1), legB: F(-0.1, 0.8, 0.1), armA: { sx: -2.4, inw: -0.4, ex: -0.4 }, armB: { sx: -1.8, inw: -0.6, ex: -0.3 } }],
    [4.3, { ...DRUNK_READY, tx: 0.08 }],
    [4.8, stagger(-1, 0.08)],
    // Salut d'ivrogne : main en coupe sur le cœur, inclinaison qui va un peu trop loin
    [5.3, { ...STAND, armA: LOOSE, armB: { sx: -0.9, inw: 0.95, ex: -2.1, wx: 0.5 } }],
    [5.75, { ...STAND, tx: 0.5, cx: 0.12, hx: 0.25, tz: 0.08, armA: LOOSE, armB: { sx: -0.9, inw: 0.95, ex: -2.1, wx: 0.5 } }],
    [6.1, { ...DRUNK_READY }],
  ]
  return { period, keys: loop(timed(period, keys)) }
}

/**
 * Danse portée par le modèle glTF (`look.danceClip` : flare de Mantis, twerk de Nova, jouée par GltfBoxer).
 * Le rig garde alors cette pose : debout, à plat, ni pivot ni décalage du bassin, pour ne pas déplacer
 * la danse du modèle. Elle sert aussi de repli au modèle procédural pendant le chargement.
 */
function modelDanceBase(): { period: number; keys: Key[] } {
  const period = 2.4
  const base: P = { y: 0, legA: F(0, 0.18, 0.1), legB: F(0, 0.18, 0.1), armA: HIP_HAND, armB: HIP_HAND }
  return {
    period,
    keys: loop(
      timed(period, [
        [0, base],
        [0.6, { ...base, hy: 0.3 }],
        [1.2, base],
        [1.8, { ...base, hy: -0.3 }],
      ]),
    ),
  }
}

const DANCES: Record<CharacterId, { period: number; keys: Key[] }> = {
  titan: titanDance(),
  nova: novaDance(),
  flash: flashDance(),
  kobra: kobraDance(),
  ken: kenDance(),
  mantis: modelDanceBase(),
  lotus: lotusDance(),
  jinsoo: jinsooDance(),
  zumbi: capoeiraDance(),
}

/** Pose du rig pendant une danse portée par le modèle glTF. */
const MODEL_DANCE = modelDanceBase()

// ───────────────────────── Entrées ─────────────────────────

/**
 * Part de l'entrée consacrée à la marche depuis le coin du ring (plan 1, animée par la marche du style,
 * Boxer.tsx). Le clip ci-dessous couvre le reste : geste du plan rapproché (réplique), puis signature
 * tenue autour de ENTRANCE_FREEZE (arrêt sur image), retour en garde.
 */
export const ENTRANCE_WALK = 0.28
/** Instant (sur toute l'entrée, 0..1) de l'arrêt sur image sur la pose signature. */
export const ENTRANCE_FREEZE = 0.74

const JAB: ArmPose = { sx: -1.62, inw: 0.14, ex: -0.06 }
const HOOK: ArmPose = { sx: -1.5, sy: 1.25, inw: 0.55, ex: -1.65 }
const UPPER: ArmPose = { sx: -2.4, inw: 0.3, ex: -1.0 }
const APART: ArmPose = { sx: -1.3, inw: -0.55, ex: -1.4 }
// Gants de Titan joints devant la poitrine (pas devant le visage : avant-bras croisés dans le buste sinon)
const POUND: ArmPose = { sx: -0.95, inw: 0.4, ex: -1.45 }
const PRAY: ArmPose = { sx: -0.85, inw: 0.95, ex: -1.95 }

const k = (at: number, p: P): Key => ({ at, pose: pose(p) })

/**
 * Gardes d'entrée de Nova et Flash : la garde commune (ARM_GUARD) croise leurs avant-bras dans la poitrine et cache le
 * visage pendant la réplique. Coudes un peu écartés, gants ou poings à hauteur du menton.
 */
const NOVA_ARM: ArmPose = { sx: -0.72, inw: 0.24, ex: -1.6 }
const FLASH_ARM: ArmPose = { sx: -0.82, inw: 0.3, ex: -1.85 }
const NOVA_GUARD: P = { ...GUARD, armA: NOVA_ARM, armB: NOVA_ARM }
const FLASH_GUARD: P = { ...GUARD, armA: FLASH_ARM, armB: FLASH_ARM }
/** Nova, fin d'entrée : de profil, pied gauche devant, proche de sa garde capturée qui se fond par-dessus. */
const NOVA_STANCE: P = { y: -0.05, yaw: -0.7, hy: 0.7, legA: F(0.16, 0.3, 0.16), legB: F(-0.18, 0.3, 0.16), armA: { sx: -0.85, inw: 0.2, ex: -2.0 }, armB: { sx: -0.95, inw: -0.25, ex: -1.2 } }
/** Nova au garde-à-vous : bras le long du corps, un peu devant et écartés (sans quoi les mains passent derrière les hanches). */
const NOVA_SIDE: ArmPose = { sx: -0.12, inw: -0.32, ex: -0.25 }
/** Titan, rugissement : bras en double biceps sur les côtés, pas tirés en arrière (le buste s'étirait). */
const ROAR: ArmPose = { sx: -0.8, inw: -0.78, ex: -1.75 }

/** Koffi : avant-bras ouverts sur les côtés, mains vers l'extérieur, puis croisés devant la poitrine (pattes de mante). */
const KNIFE_OPEN: ArmPose = { sx: -1.2, inw: -0.6, ex: -0.9, wx: 0.4 }
const KNIFE_CROSS: ArmPose = { sx: -1.45, inw: 0.85, ex: -1.1, wx: 0.6 }

/**
 * Entrée capoeira : ginga (bras bas pendant le gros plan, pour laisser voir le visage), croissant haut,
 * puis esquive basse tenue, une main vers le sol. Repli de l'entrée capturée de Zumbi (ancienne entrée de Ken).
 */
export const CAPOEIRA_ENTRANCE: Key[] = [
  k(0, GUARD),
  k(0.1, GINGA.rightBack()),
  k(0.2, GINGA.parallel()),
  k(0.3, calm(GINGA.leftBack())),
  k(0.4, calm(GINGA.parallel())),
  k(0.5, calm(GINGA.rightBack())),
  k(0.56, calm(GINGA.parallel())),
  k(0.63, { y: 0.02, tx: -0.25, legA: UP(-2.05, 0.04, 0.1, 0), legB: F(0, 0.15, -0.05, 0.3), armA: TRAIL, armB: SHIELD }),
  // Esquiva : très bas sur la jambe pliée, l'autre tendue sur le côté, main au sol, bras devant le visage
  k(0.74, { y: -0.42, bx: -0.12, tx: 0.3, tz: -0.25, hx: -0.1, hy: 0.15, legA: F(0, 0.3, 0.75), legB: F(-0.1, 1.5, 0.2, 0.4), armA: SHIELD, armB: { sx: -0.35, inw: -0.45, ex: -0.1 } }),
  k(0.9, { y: -0.44, bx: -0.12, tx: 0.32, tz: -0.26, hx: -0.1, hy: 0.15, legA: F(0, 0.3, 0.75), legB: F(-0.1, 1.5, 0.2, 0.4), armA: SHIELD, armB: { sx: -0.35, inw: -0.45, ex: -0.1 } }),
  k(1, GUARD),
]

const ENTRANCES: Record<CharacterId, Key[]> = {
  // Titan : frappe ses gants trois fois (le dernier plus fort), puis rugit, bras en double biceps, tête levée.
  titan: [
    k(0, GUARD),
    k(0.08, { ...STAND, armA: APART, armB: APART }),
    k(0.15, { ...STAND, y: -0.04, cx: 0.14, armA: POUND, armB: POUND }),
    k(0.22, { ...STAND, armA: APART, armB: APART }),
    k(0.29, { ...STAND, y: -0.04, cx: 0.14, armA: POUND, armB: POUND }),
    k(0.37, { ...STAND, armA: { ...APART, inw: -0.75 }, armB: { ...APART, inw: -0.75 } }),
    k(0.44, { ...STAND, y: -0.08, cx: 0.22, tx: 0.2, armA: POUND, armB: POUND }),
    k(0.56, { y: -0.15, tx: -0.1, cx: -0.08, hx: -0.22, legA: F(0, 0.5, 0.26), legB: F(0, 0.5, 0.26), armA: ROAR, armB: ROAR }),
    k(0.88, { y: -0.16, tx: -0.12, cx: -0.1, hx: -0.25, legA: F(0, 0.52, 0.26), legB: F(0, 0.52, 0.26), armA: { ...ROAR, sx: -0.85 }, armB: { ...ROAR, sx: -0.85 } }),
    k(1, GUARD),
  ],
  // Nova : salut taekwondo (charyeot, garde-à-vous ; kyungye, salut incliné), puis elle se redresse, recule le pied droit
  // d'un pas et monte les mains. Sa garde capturée prend le relais pendant ce pas (`look.mocap.entranceIdle`).
  nova: [
    k(0, NOVA_GUARD),
    k(0.07, { y: 0, tx: 0, legA: F(0, 0.03, 0.02), legB: F(0, 0.03, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.17, { y: 0, tx: 0, legA: F(0, 0.03, 0.02), legB: F(0, 0.03, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.27, { y: 0, tx: 0.3, cx: 0.06, hx: 0.04, legA: F(0, 0.03, 0.02), legB: F(0, 0.03, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.36, { y: 0, tx: 0.3, cx: 0.06, hx: 0.04, legA: F(0, 0.03, 0.02), legB: F(0, 0.03, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.45, { y: 0, tx: 0, legA: F(0, 0.03, 0.02), legB: F(0, 0.03, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.485, { y: 0, tx: 0, legA: F(0, 0.05, 0.02), legB: F(0, 0.05, 0.02), armA: NOVA_SIDE, armB: NOVA_SIDE }),
    k(0.54, { y: -0.03, yaw: -0.35, hy: 0.35, legA: UP(0.05, 0.75, 0.08), legB: F(-0.06, 0.2, 0.08), armA: { sx: -0.5, inw: 0, ex: -1.3 }, armB: { sx: -0.5, inw: -0.15, ex: -1.0 } }),
    k(0.59, NOVA_STANCE),
    k(1, NOVA_STANCE),
  ],
  // Flash : enchaînement de shadow-boxing en sautillant (jab, jab, direct, crochet, uppercut), puis pointe la caméra du gant.
  flash: [
    k(0, FLASH_GUARD),
    k(0.05, { ...FLASH_GUARD, y: 0.02, yaw: -0.2, armB: JAB }),
    k(0.09, { ...FLASH_GUARD, y: -0.02 }),
    k(0.13, { ...FLASH_GUARD, y: 0.02, yaw: -0.2, armB: JAB }),
    k(0.17, { ...FLASH_GUARD, y: -0.02 }),
    k(0.23, { ...FLASH_GUARD, y: 0.01, yaw: 0.35, tx: 0.18, armA: JAB }),
    k(0.28, { ...FLASH_GUARD, y: -0.02 }),
    k(0.35, { ...FLASH_GUARD, y: -0.04, yaw: -0.3, ty: -0.45, armB: HOOK }),
    k(0.41, { ...FLASH_GUARD, y: -0.02 }),
    k(0.47, { ...FLASH_GUARD, y: 0.03, yaw: 0.3, ty: 0.35, tx: -0.15, armA: UPPER }),
    k(0.53, { ...FLASH_GUARD, y: -0.02 }),
    k(0.6, { ...FLASH_GUARD, yaw: 0.25, hx: -0.12, tz: 0.08, armA: { sx: -1.6, inw: 0.08, ex: -0.05, wx: 0.3 } }),
    k(0.9, { ...FLASH_GUARD, yaw: 0.25, hx: -0.14, tz: 0.1, armA: { sx: -1.62, inw: 0.1, ex: -0.05, wx: 0.3 } }),
    k(1, FLASH_GUARD),
  ],
  // Kobra : Wai Kru abrégé (à genoux, trois saluts mains jointes), se relève en posture de ram muay, genou levé.
  kobra: [
    k(0, GUARD),
    k(0.1, { y: -0.45, tx: 0.05, legA: UP(0, 1.62, 0.1, 0.6), legB: UP(0, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.17, { y: -0.45, tx: 0.75, cx: 0.25, hx: 0.3, legA: UP(-0.05, 1.62, 0.1, 0.6), legB: UP(-0.05, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.23, { y: -0.45, tx: 0.05, legA: UP(0, 1.62, 0.1, 0.6), legB: UP(0, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.29, { y: -0.45, tx: 0.75, cx: 0.25, hx: 0.3, legA: UP(-0.05, 1.62, 0.1, 0.6), legB: UP(-0.05, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.35, { y: -0.45, tx: 0.05, legA: UP(0, 1.62, 0.1, 0.6), legB: UP(0, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.42, { y: -0.45, tx: 0.8, cx: 0.28, hx: 0.35, legA: UP(-0.05, 1.62, 0.1, 0.6), legB: UP(-0.05, 1.62, 0.1, 0.6), armA: PRAY, armB: PRAY }),
    k(0.5, { y: -0.2, tx: 0.2, legA: UP(-0.9, 1.6, 0.1), legB: F(0.15, 0.9, 0.08), armA: { sx: -1.2, inw: 0.4, ex: -1.4 }, armB: { sx: -1.2, inw: 0.4, ex: -1.4 } }),
    // Ram muay : debout sur une jambe, genou levé, garde longue, regard par-dessus les gants
    k(0.62, { y: -0.03, tx: 0.05, hx: 0.16, legA: UP(-1.35, 1.75, 0.08, 0.4), legB: F(0.04, 0.22), armA: { sx: -1.25, inw: 0.3, ex: -1.25, wx: -0.3 }, armB: { sx: -1.05, inw: 0.42, ex: -1.75 } }),
    k(0.9, { y: -0.04, tx: 0.06, hx: 0.18, legA: UP(-1.4, 1.8, 0.08, 0.4), legB: F(0.04, 0.24), armA: { sx: -1.28, inw: 0.3, ex: -1.25, wx: -0.3 }, armB: { sx: -1.05, inw: 0.42, ex: -1.75 } }),
    k(1, GUARD),
  ],
  // Ken (karaté) : salut « Osu » (garde-à-vous, bras croisés devant le visage puis rabattus), inclinaison,
  // le visage se relève pour la réplique, puis fente avant, gedan-barai et gyaku-zuki tenu avec kiai.
  ken: [
    k(0, GUARD),
    k(0.08, { ...STAND, armA: { sx: 0.05, inw: 0.1, ex: -0.3 }, armB: { sx: 0.05, inw: 0.1, ex: -0.3 } }),
    k(0.16, { ...STAND, armA: CROSS, armB: CROSS }),
    k(0.23, { ...STAND, cx: -0.06, armA: OSU_DOWN, armB: OSU_DOWN }),
    k(0.32, { ...STAND, tx: 0.45, cx: 0.12, hx: 0.25, armA: OSU_DOWN, armB: OSU_DOWN }),
    // Visage relevé, regard droit sur la caméra pendant la réplique
    k(0.42, { ...STAND, hx: -0.04, armA: OSU_DOWN, armB: OSU_DOWN }),
    k(0.54, { ...STAND, hx: -0.06, armA: OSU_DOWN, armB: OSU_DOWN }),
    k(0.62, { ...zenkutsu(true), yaw: -0.3, armA: HIKITE, armB: GEDAN }),
    // Signature (arrêt sur image) : gyaku-zuki tenu, kime
    k(0.7, { ...zenkutsu(true), yaw: 0.35, ty: 0.35, tx: 0.15, hx: 0.06, armA: ZUKI, armB: HIKITE }),
    k(0.92, { ...zenkutsu(true), yaw: 0.35, ty: 0.35, tx: 0.15, hx: 0.06, armA: ZUKI, armB: HIKITE }),
    k(1, GUARD),
  ],
  // Koffi (id `mantis`, boxe de la mante) : repli si son modèle n'a pas d'entrée capturée (look.mocap.entrance).
  // Salut poing-paume, regard sur la caméra pour la réplique, puis les bras s'ouvrent et se croisent devant lui.
  // Signature : avant-bras croisés sur la ligne centrale, en fente.
  mantis: [
    k(0, GUARD),
    k(0.08, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.17, { ...STAND, tx: 0.3, cx: 0.08, hx: 0.2, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.26, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    // Regard droit sur la caméra pendant la réplique
    k(0.37, { ...STAND, hx: -0.04, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.52, { ...STAND, hx: -0.06, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    // Les bras s'ouvrent puis se referment devant lui
    k(0.57, { ...LOTUS_READY, armA: KNIFE_OPEN, armB: KNIFE_OPEN }),
    k(0.63, { ...LOTUS_READY, armA: KNIFE_CROSS, armB: KNIFE_CROSS }),
    // Signature (arrêt sur image) : avant-bras croisés sur la ligne centrale, en fente
    k(0.7, { ...LOTUS_READY, y: -0.08, tx: 0.12, hx: 0.04, armA: KNIFE_CROSS, armB: { ...KNIFE_CROSS, sx: -1.55 } }),
    k(0.92, { ...LOTUS_READY, y: -0.09, tx: 0.12, hx: 0.05, armA: KNIFE_CROSS, armB: { ...KNIFE_CROSS, sx: -1.55 } }),
    k(1, GUARD),
  ],
  // Lotus : salut poing-paume et inclinaison, regard sur la caméra pour la réplique, puis ouverture
  // man sao / wu sao et rafale de poings en chaîne. Signature : garde Wing Chun tenue, paume avant tendue.
  lotus: [
    k(0, GUARD),
    k(0.08, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.17, { ...STAND, tx: 0.35, cx: 0.1, hx: 0.22, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.26, { ...STAND, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    // Regard droit sur la caméra pendant la réplique
    k(0.37, { ...STAND, hx: -0.04, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.52, { ...STAND, hx: -0.06, armA: SALUTE_FIST, armB: SALUTE_PALM }),
    k(0.57, { ...LOTUS_READY, tx: 0.1, bz: 0.04, armA: CHAIN, armB: WU_SAO }),
    k(0.61, { ...LOTUS_READY, tx: 0.1, bz: 0.04, armA: WU_SAO, armB: CHAIN }),
    k(0.65, { ...LOTUS_READY, tx: 0.1, bz: 0.04, armA: CHAIN, armB: WU_SAO }),
    // Signature (arrêt sur image) : garde Wing Chun, paume avant tendue sur la ligne centrale
    k(0.7, { ...LOTUS_READY, hx: 0.04, armA: WU_SAO, armB: { ...MAN_SAO, ex: -0.15, wx: -0.8 } }),
    k(0.92, { ...LOTUS_READY, hx: 0.05, armA: WU_SAO, armB: { ...MAN_SAO, ex: -0.15, wx: -0.8 } }),
    k(1, GUARD),
  ],
  // Jin-Soo : il boit à sa gourde imaginaire, titube, hoquette en regardant la caméra pour la réplique, puis se
  // fige d'un coup sec. Signature : jambe arrière armée haut, genou au menton, main en coupe devant la bouche.
  jinsoo: [
    k(0, GUARD),
    k(0.08, { ...STAND, tx: -0.1, hx: -0.15, armA: LOOSE, armB: TOAST }),
    k(0.16, { ...STAND, tx: -0.22, hx: -0.35, armA: LOOSE, armB: DRINK }),
    k(0.24, stagger(1)),
    k(0.31, stagger(-1)),
    // Regard sur la caméra pendant la réplique, un hoquet au milieu
    k(0.38, { ...STAND, tx: -0.06, hx: -0.04, tz: 0.06, armA: LOOSE, armB: DRINK }),
    k(0.44, { ...STAND, y: 0.04, cx: -0.1, hx: -0.15, tz: 0.06, armA: LOOSE, armB: DRINK }),
    k(0.48, { ...STAND, tx: -0.04, hx: -0.04, tz: 0.06, armA: LOOSE, armB: DRINK }),
    k(0.54, { ...STAND, tx: -0.06, hx: -0.05, tz: -0.04, armA: LOOSE, armB: DRINK }),
    k(0.6, { ...DRUNK_READY, tx: -0.15 }),
    // Signature (arrêt sur image) : genou armé haut, buste en arrière, main en coupe
    k(0.68, { y: 0.02, tx: -0.2, hx: 0.08, legA: UP(-1.3, 2.0, 0.08, 0.4), legB: F(0.02, 0.3), armA: LOOSE, armB: DRINK }),
    k(0.92, { y: 0.02, tx: -0.22, hx: 0.08, legA: UP(-1.35, 2.05, 0.08, 0.4), legB: F(0.02, 0.32), armA: LOOSE, armB: DRINK }),
    k(1, GUARD),
  ],  // Zumbi : repli de son macaco capturé
  zumbi: CAPOEIRA_ENTRANCE,
}


// ───────────────────────── Défaite (podium) ─────────────────────────

/**
 * Bras le long du corps, réglés perso par perso (carrure, gants) : `out` écarte le bras du flanc, `ex` plie à peine le
 * coude. Un réglage commun faisait entrer les avant-bras des plus larges dans leur ventre.
 */
const DEFEAT_ARMS: Record<CharacterId, { out: number; ex: number }> = {
  titan: { out: 0.4, ex: -0.3 },
  nova: { out: 0.36, ex: -0.25 },
  flash: { out: 0.3, ex: -0.25 },
  kobra: { out: 0.33, ex: -0.25 },
  ken: { out: 0.25, ex: -0.25 },
  mantis: { out: 0.34, ex: -0.25 },
  lotus: { out: 0.29, ex: -0.25 },
  jinsoo: { out: 0.38, ex: -0.25 },
  zumbi: { out: 0.27, ex: -0.25 },
}
/** Un « non » de la tête toutes les `NO_EVERY` secondes, pendant `NO_FOR` secondes. */
const NO_EVERY = 7
const NO_FOR = 1.6

/** Perdant au podium : tête basse, épaules tombantes, dos voûté, poids sur une jambe, souffle lent. */
export function evalDefeat(char: CharacterId, t: number): MovePose {
  const { out, ex } = DEFEAT_ARMS[char]
  const b = Math.sin(t * 1.5)
  const u = (((t % NO_EVERY) + NO_EVERY) % NO_EVERY) / NO_FOR
  const no = u < 1 ? Math.sin(u * Math.PI * 4) * Math.sin(u * Math.PI) : 0
  const arm = { sx: -0.06 + 0.02 * b, inw: -out - 0.015 * b, ex: ex - 0.02 * b }
  return pose({
    bx: 0.04,
    y: -0.02 + 0.004 * b,
    roll: -0.04,
    tx: 0.08,
    cx: 0.2 - 0.04 * b,
    cz: 0.03,
    hx: 0.36 - 0.02 * b,
    hy: 0.12 + 0.2 * no,
    legA: F(0.02, 0.28, 0.03),
    legB: F(0, 0.08, 0.02),
    armA: arm,
    armB: arm,
  })
}

/** Danse jouée par le rig : celle du perso, ou la pose neutre si son modèle porte sa propre danse (le floss de Nova reste en repli). */
const danceOf = (c: CharacterId) => (CHARACTERS[c].look.danceClip ? MODEL_DANCE : DANCES[c])

const FLAT_DANCES = Object.fromEntries(
  Object.keys(DANCES).map((c) => {
    const d = danceOf(c as CharacterId)
    return [c, { period: d.period, keys: flattenClip(d.keys) }]
  }),
) as Record<CharacterId, { period: number; keys: ReturnType<typeof flattenClip> }>
const FLAT_ENTRANCES = Object.fromEntries(Object.entries(ENTRANCES).map(([c, keys]) => [c, flattenClip(keys)])) as Record<CharacterId, ReturnType<typeof flattenClip>>

const FLAT_GINGA = flattenClip(GINGA_LOOP)

/**
 * Persos dont la garde est animée à l'arrêt : la ginga de Zumbi (repli de sa ginga capturée, pendant le chargement).
 */
const ANIMATED_STANCE: Partial<Record<CharacterId, 'ginga'>> = { zumbi: 'ginga' }

/** Garde animée du style, s'il en a une (ginga) : pose au temps `t`, sinon null (garde fixe de `styles.ts`). */
export function evalStance(char: CharacterId, t: number): MovePose | null {
  if (ANIMATED_STANCE[char] !== 'ginga') return null
  return evalClip(FLAT_GINGA, (((t / GINGA_PERIOD) % 1) + 1) % 1)
}

/** Pose de la danse de victoire du perso, au temps `t` (secondes, en boucle). */
export function evalDance(char: CharacterId, t: number): MovePose {
  const d = FLAT_DANCES[char]
  return evalClip(d.keys, (((t / d.period) % 1) + 1) % 1)
}

/** Durée d'une boucle de la danse du perso (secondes). */
export const dancePeriod = (char: CharacterId) => danceOf(char).period

/**
 * Pose du clip d'entrée du perso, à l'instant normalisé `p` de toute l'entrée (0..1).
 * Pendant la marche (p < ENTRANCE_WALK) : null, le boxeur marche avec le pas de son style.
 */
export function evalEntrance(char: CharacterId, p: number): MovePose | null {
  if (p < ENTRANCE_WALK) return null
  return evalClip(FLAT_ENTRANCES[char], Math.min(1, (p - ENTRANCE_WALK) / (1 - ENTRANCE_WALK)))
}
