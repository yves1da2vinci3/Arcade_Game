/**
 * Ce que chaque joueur doit faire maintenant : une phrase, un endroit, un bouton. Calculé d'après l'état de la partie, pour toutes
 * les sections. Le téléphone l'affiche en grand, la TV pose une marque au sol à cet endroit.
 *
 * Chaque section est une suite d'étapes, dans l'ordre du parcours. Une étape rend `null` à celui qui l'a passée. `npm run
 * check:relais` avec `G=1` fait jouer des joueurs qui ne suivent que ces consignes : ils doivent finir toutes les sections.
 */
import type { RelaisSim, Runner, Solid } from './sim'
import type { Consigne } from './types'

type Etape = (sim: RelaisSim, p: Runner, m: Runner) => Consigne | null

const va = (texte: string, x: number): Consigne => ({ texte, x })
const attend = (texte: string, x?: number): Consigne => ({ texte, x, attend: true })
const tiens = (texte: string, x?: number): Consigne => ({ texte, x, bouton: 'act', tenir: true })
const appuie = (texte: string, x?: number): Consigne => ({ texte, x, bouton: 'act' })
const saute = (texte: string, x?: number): Consigne => ({ texte, x, bouton: 'jump' })

const passe = (texte: string, to: number): Etape => (_, p) => (p.x < to - 0.2 ? va(texte, to) : null)

/** Planches qui cèdent entre `a` et `b` : le Sauteur court, l'Ancre attend son tour ; personne ne part tant qu'il en manque. */
export const pret = (sim: RelaisSim, p: Runner, a: number, b: number) => p.x > a || ((p.role === 'sauteur' || sim.mate(p).x > b) && sim.solids.every((q) => q.kind !== 'planche' || q.x0 < a - 1 || q.x0 > b || q.on))
const planches =
  (a: number, b: number): Etape =>
  (sim, p) =>
    p.x > b + 0.3 ? null : pret(sim, p, a, b) ? va(p.x < a - 2 ? 'Avancez jusqu’aux planches' : 'Courez : les planches cèdent', b + 0.8) : attend('Attendez que les planches repoussent', a - 1)

/** Manivelle de l'Ancre, levier du Sauteur. `attente` : là où le Sauteur attend le pont ; `apres` : l'Ancre attend qu'il soit passé là. */
const manivelle =
  (quoi: string, attente: number, apres?: number): Etape =>
  (sim, p, m) => {
    const s = sim.sec
    if (sim.leverDown) return null
    if (p.role === 'ancre') return apres && m.x < apres && sim.crank < 0.05 ? attend('Attendez que le Sauteur soit en place', s.crank! - 0.5) : tiens(`Tournez la manivelle : ${quoi}`, s.crank! - 0.5)
    if (p.x < attente + 0.9 && p.grounded?.kind !== 'pont' && sim.crank < 0.97) return p.x < attente - 1 ? va('Avancez jusqu’au bord', attente) : attend(`Attendez : ${quoi}`, attente)
    return p.x < s.lever! - 2.5 ? va('Traversez jusqu’au levier', s.lever! - 0.5) : appuie('Abaissez le levier', s.lever! - 0.5)
  }

/** Porte ouverte par une dalle de chaque côté. `tient` : le rôle qui garde la première dalle. */
const porte =
  (id: string, avant: number, x: number, apres: number, tient: 'sauteur' | 'ancre'): Etape =>
  (sim, p, m) => {
    const open = sim.solid(id).open > 0.85
    const loin = p.x > x + 0.3
    if (p.role === tient) {
      if (loin) return null
      if (m.x > x + 0.3 && open && Math.abs(m.x - apres) < 0.7) return va('À vous : passez la porte', x + 1.6)
      return Math.abs(p.x - avant) < 0.6 ? attend('Restez sur la dalle : elle tient la porte', avant) : va('Montez sur la dalle : elle ouvre la porte', avant)
    }
    if (!loin) return open ? va('Passez la porte', apres) : attend('Attendez que la porte s’ouvre', x - 1.3)
    if (m.x > x + 0.3) return null
    return Math.abs(p.x - apres) < 0.6 ? attend('Restez sur la dalle pour lui ouvrir', apres) : va('Montez sur la dalle d’après', apres)
  }

/** Corde passée dans une poulie au-dessus du vide : l'un se plante, l'autre se balance. `deux` : l'Ancre traverse aussi. */
const portique =
  (bord: number, deux = true): Etape =>
  (sim, p, m) => {
    const rive = bord + 10
    if (p.x < bord + 0.3) {
      const first = p.role === 'sauteur'
      if (first || (deux && m.x > rive - 0.5 && m.grounded)) {
        if (m.state !== 'plant' || !m.post) return attend('Attendez : il va tenir votre corde', bord - 3.4)
        const n = sim.sec.cascades ? sec(sim, 0, 2.4) : true
        return n || p.x > bord - 2 ? { ...saute('Courez, puis sautez au bord : la corde vous porte', rive + 1), bord } : attend('Attendez que la cascade s’arrête', bord - 3.4)
      }
      if (!deux && m.x > rive - 0.5) return null
      return tiens('Tenez la corde au poteau', bord - 1.6)
    }
    if (p.x < rive - 0.4) return va('Poussez vers l’autre rive', rive + 1)
    return deux && m.x < rive - 0.5 ? tiens('À vous de tenir la corde au poteau', rive + 1.6) : null
  }

/** Mur : courte échelle pour l'un, qui hisse l'autre ensuite. `pied` : place de l'Ancre ; `y` : le haut ; `poste` : où se planter. */
const mur =
  (pied: number, y: number, poste: number): Etape =>
  (_, p, m) => {
    // Passé le mur, le terrain peut redescendre
    const haut = (q: Runner) => (q.y > y - 0.8 && q.x > pied + 0.6) || q.x > pied + 6
    if (haut(p)) return !haut(m) || (m.state === 'climb' && m.y < y - 0.1) ? tiens(m.x > pied - 1 ? 'Tirez votre équipier' : 'Tenez la corde : il arrive', poste) : null
    if (haut(m) || m.vol || m.state === 'climb') return p.role === 'sauteur' || p.state === 'run' ? { ...attend('Collez-vous au mur : il vous tire', pied + 0.6), joy: 1 } : null
    if (p.role === 'ancre') return tiens(p.state === 'offer' ? 'Gardez les mains offertes' : 'Offrez vos mains au pied du mur', pied)
    return m.state === 'offer' ? va('Courez dans ses mains !', pied - 0.3) : attend('Attendez ses mains', pied - 1.8)
  }

/** Zone d'élan du saut à deux. */
const ensemble: Etape = (sim, p, m) => {
  const [a, b] = sim.sec.sync!
  if (p.x > b + 0.1 || (!p.grounded && p.x > a)) return null
  const x = b - (p.role === 'sauteur' ? 0.65 : 1.25)
  // Il est parti seul : on le suit par le pilier, ou au bout de sa corde
  if (m.x > b + 5 && m.grounded) return va('Suivez-le : sautez', b + 7)
  const dans = (q: Runner) => q.x > a && q.x < b && !!q.grounded
  if (dans(p) && dans(m)) return saute('Sautez ensemble, en même temps !', x)
  return dans(p) ? attend('Attendez votre équipier au bord', x) : va('Rejoignez le bord', x)
}
const gong: Etape = (sim, p, m) => {
  const g = sim.sec.gong!
  if (p.role === 'ancre') return va('Rejoignez le gong', g - 2.2)
  return Math.abs(p.x - g) < 3 && Math.abs(m.x - g) > 5.5 ? attend('Attendez votre équipier', g - 1.1) : appuie('Frappez le gong', g - 1.1)
}

/** Chute d'eau : il reste `need` secondes sans eau. */
export const sec = (sim: RelaisSim, n: number, need: number) => {
  const c = sim.sec.cascades![n]
  const t = sim.clock % c.every
  return t > c.on && c.every - t > need
}
/** Roue à crans `n`, de `bord` à `rive`. */
const roue =
  (n: number, bord: number, rive: number, y: number): Etape =>
  (_, p) => {
    if (p.x > rive + 0.2 && p.y > y - 0.3) return null
    const on: Solid | null = p.grounded?.kind === 'cran' ? p.grounded : null
    return { texte: on ? 'Restez sur le cran, puis sautez en face' : 'Sautez sur un cran quand il passe', x: on ? rive + 0.8 : bord - 0.6, bouton: 'jump', roue: [n, bord, rive, y] }
  }

const fin: Etape = (sim, p) => (sim.sec.gong ? gong(sim, p, sim.mate(p)) : p.x > sim.sec.end ? attend('Attendez votre équipier', sim.sec.end + 1.6) : va('Rejoignez l’arrivée', sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8)))

/** Monte-charge : l'Ancre fait monter le Sauteur, qui la hisse. */
const monteCharge: Etape = (sim, p, m) => {
  const haut = (q: Runner) => q.y > 4.4 && q.x > 509.4
  if (haut(p)) return haut(m) ? null : tiens('Tirez votre équipier', 512)
  if (p.role === 'sauteur') {
    if (p.y > 4.2 || (p.grounded?.rise && sim.crank > 0.97)) return va('Descendez du plateau, en haut', 511)
    if (p.grounded?.rise) return attend('Restez sur le plateau : il monte', 507.8)
    return sim.crank < 0.05 ? va('Montez sur le plateau', 507.8) : attend('Attendez que le plateau redescende', 505)
  }
  if (haut(m) || m.state === 'climb') return sim.crank < 0.05 || p.grounded?.rise ? { ...attend('Au pied du mur : il vous tire', 508.7), joy: 1 } : attend('Attendez que le plateau redescende', 505.4)
  return p.state === 'crank' || (m.grounded?.rise && Math.abs(m.x - 507.8) < 0.6) ? tiens('Tournez la manivelle : il monte', sim.sec.crank! - 0.5) : attend('Attendez qu’il soit sur le plateau', sim.sec.crank! - 0.5)
}

/** Treuil : l'Ancre descend le Sauteur jusqu'au levier, puis le remonte. */
const treuil: Etape = (sim, p, m) => {
  const s = sim.sec
  const poste = s.posts[0].x
  const tient = p.state === 'plant' || p.state === 'pull'
  if (sim.leverDown) {
    if (p.y < -1) return { ...attend('Collez-vous à la paroi : elle vous remonte', 906), joy: -1 }
    if (m.y < -0.5) return tient ? { ...tiens('Action tenue, joystick vers le haut', poste), joyY: 1 } : tiens('Reprenez le treuil', poste)
    return null
  }
  if (p.role === 'ancre') return tient && sim.lock ? { ...tiens('Action tenue, joystick vers le bas', poste), joyY: -1 } : tiens('Tenez le treuil', poste)
  if (p.y < -3) return appuie('Abaissez le levier', s.lever! - 0.5)
  return m.state === 'plant' ? { texte: 'Laissez-vous descendre dans le vide', joy: 1 } : attend('Attendez qu’elle tienne le treuil', 902)
}

/** Dernière montée puis saut à deux, communs aux gongs de quatre maps. */
const finale = (o: number): Etape[] => [mur(116.9 + o, 3.8, 120.6 + o), ensemble, gong]

/** Étapes de chaque section (rang dans SECTIONS). */
const ETAPES: Etape[][] = [
  // ── Crépuscule ──
  [manivelle('le pont avance', 15.3), fin],
  [porte('porte', 50.5, 55.1, 58.6, 'ancre'), portique(66), fin],
  [planches(97, 109), ...finale(0)],
  [planches(206.2, 215.2), passe('Sautez de pilier en pilier', 228.6), planches(230.2, 237.2), fin],
  [porte('dp_1', 303, 307, 310, 'ancre'), porte('dp_2', 319, 323, 326, 'sauteur'), fin],
  [portique(404), portique(424), fin],
  [monteCharge, fin],
  [passe('Avancez jusqu’au mur', 598), mur(602.9, 3.8, 606.6), mur(612.9, 7.6, 616.6), fin],
  [
    portique(704, false),
    (sim, p) => (p.role === 'sauteur' && !sim.leverDown ? appuie('Abaissez le levier : le pont sort', 716.9) : p.x < 714 && sim.crank < 0.97 ? attend('Attendez : le pont arrive', 702.6) : null),
    ensemble,
    fin,
  ],
  // ── Neige ──
  [passe('Prenez de l’élan : la neige glisse', 820.4), passe('Freinez avant le bord', 824), planches(826, 831.8), fin],
  [treuil, fin],
  [manivelle('le pont avance', 1003.3), fin],
  [passe('Avancez jusqu’au mur', 1099), mur(1102.9, 3.8, 1106.6), passe('Sautez de toit en toit', 1124.2), planches(1125, 1128.6), fin],
  [passe('Passez les toits glissants', 1214.6), ...finale(1104)],
  // ── Bains ──
  [passe('Sautez de radeau en radeau', 1326), fin],
  [passe('Sautez vite : les baquets coulent', 1427), fin],
  [
    (sim, p) => (p.role === 'sauteur' && !sim.leverDown && p.x < 1515.6 ? va('Allez sur le second radeau', 1516.5) : null),
    (sim, p, m) => {
      if (p.role === 'ancre' || sim.leverDown) return manivelle('l’eau monte', 1516.5, 1515.4)(sim, p, m)
      return p.x < 1519.2 && sim.crank < 0.97 ? attend('Restez sur le radeau : l’eau monte', 1516.5) : appuie('Abaissez le levier', 1522.1)
    },
    fin,
  ],
  [porte('bj_1', 1603, 1607, 1610, 'ancre'), porte('bj_2', 1622.4, 1626.4, 1629.4, 'sauteur'), fin],
  [passe('Sautez de baquet en baquet', 1713.6), ...finale(1604)],
  // ── Canyon ──
  [passe('Traversez le pont de corde', 1816.4), (sim, p) => (p.x < 1820.7 && !sec(sim, 0, 1.4) ? attend('Attendez que la cascade s’arrête', 1817) : p.x < 1827 ? va('Passez maintenant !', 1828) : null), fin],
  [
    (sim, p, m) => (p.role === 'ancre' && !sim.leverDown ? tiens('Tournez la manivelle : la roue tourne', 1900.1) : roue(0, 1904, 1913.3, 0)(sim, p, m)),
    (sim, p) => (p.role === 'sauteur' && !sim.leverDown ? appuie('Abaissez le levier : la roue continue', 1915.9) : null),
    fin,
  ],
  [roue(0, 2003, 2012.3, 0), roue(1, 2016, 2025.2, 0), fin],
  [portique(2104), fin],
  [
    passe('Traversez le pont de corde', 2209.6),
    (sim, p, m) => (p.y > 3 && p.x > 2222 ? null : roue(0, 2213, 2222, 3.8)(sim, p, m)),
    (_, p, m) => (p.role !== 'sauteur' || m.x > 2222 ? null : m.x > 2218.5 && m.y < p.y - 1.2 ? tiens('Tirez votre équipier', 2224.6) : attend('Attendez-le près du bord', 2224.6)),
    ensemble,
    gong,
  ],
  // ── Salle d'essai ──
  [mur(2306.9, 3.8, 2310.6), mur(2316.9, 7.6, 2320.6), fin],
]

/** Action ne s'annonce qu'une fois sur place : tenue trop tôt, elle planterait le joueur loin de son but. */
function aPortee(sim: RelaisSim, p: Runner, c: Consigne): Consigne {
  if (c.bouton !== 'act' || c.x === undefined || (p.state !== 'run' && (p.state !== 'plant' || p.post || sim.lock)) || p.va || Math.abs(p.x - c.x) < 1.25) return c
  const but = sim.intention(p)?.but
  return but && but !== 'planter' ? c : { texte: c.texte, x: c.x, joy: c.x > p.x ? 1 : -1 }
}

/** Consigne du moment, ou `null` hors piste. */
export function consigne(sim: RelaisSim, p: Runner): Consigne | null {
  if (!sim.joue || p.rest || p.team !== sim.teamTurn) return null
  const m = sim.mate(p)
  const k = sim.lock
  const vers = k ? Math.sign(k.pivot[0] - p.x) || 1 : 1
  if (p.state === 'tug') return appuie('Retenez-le ! Appuyez')
  if (p.state === 'boosted') return p.haut ? attend('Accrochez-vous !') : saute('Sautez : vous irez plus haut')
  if (p.state === 'boost') return attend('Vous le poussez !')
  if (p.state === 'prime') return attend('Votre équipier doit sauter aussi')
  // Au treuil, pousser vers la paroi le ferait remonter avant d'avoir atteint le levier
  if (p.state === 'hoisted' && k && sim.players[k.holder].post?.treuil && !sim.leverDown) return attend('Laissez-vous descendre')
  if (p.state === 'attrape' || p.state === 'hoisted') return { texte: k && sim.players[k.holder].post?.treuil ? 'Elle vous remonte' : 'Poussez vers le mur : vous grimpez', joy: k?.cote ?? (m.x > p.x ? 1 : -1) }
  if (p.state === 'swing') return k?.pulley ? { texte: 'Balancez-vous jusqu’à l’autre rive', joy: p.vx > -0.15 ? 1 : -1 } : { texte: 'Tenez bon : il vous remonte', joy: vers }
  // Équipier tombé au bout de la corde
  if (k?.holder === p.idx && !k.pulley && !p.post?.treuil) return tiens('Tirez votre équipier')
  for (const e of ETAPES[sim.section]) {
    const c = e(sim, p, m)
    if (c) return aPortee(sim, p, c)
  }
  return null
}
