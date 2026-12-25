/**
 * Gestes du Relais des Lanternes, montés à partir de vraies captures (relais.glb, scripts/relais/captures.mjs).
 *
 * Tous sont sur place : la simulation porte le trajet. Les mains sont posées ici là où l'objet se trouve d'habitude, puis
 * ramenées exactement dessus en jeu (src/three/relais/RelaisPlayer.tsx), selon la taille du perso.
 */
import fs from 'node:fs'
import { V, courbe, creneau, doux } from '../chase/montage.mjs'

/** Écart du bassin (m, 30 i/s) trouvé par la physique de Cascadeur (scripts/relais/cascadeur.mjs). */
const F = 'scripts/relais/poids.json'
const POIDS = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}
const peser = (p, nom, k = 0.6) => {
  const d = POIDS[nom]
  if (!d || process.env.SANS_POIDS) return p
  // Rien au départ ni à l'arrivée : le geste se raccorde aux autres
  const cles = d.map((v, i) => [i / 30, [0, k * v[1] * doux(i, 0, 4) * (1 - doux(i, d.length - 5, d.length - 1)), 0]])
  p.decaler(cles)
  // Les pieds restent où ils étaient : seules les jambes plient
  for (const f of ['footL', 'footR']) p.atteindre(f, (i, { P }) => { const q = P.get(f).clone(); q.y -= courbe(cles, i / 60)[1]; return q })
  return p
}
const coude = (s, y = -0.45, z = -0.15) => (i, { W }) => V(s, y, z).applyQuaternion(W.get('chest'))
const COTES = [['L', 1], ['R', -1]]

/** Bassin gardé au-dessus de l'origine. */
const surPlace = (p, k = 0) => {
  const x0 = p.poses[0].body.x
  const z0 = p.poses[0].body.z
  for (const q of p.poses) {
    q.body.x = (q.body.x - x0) * k
    q.body.z = (q.body.z - z0) * k
  }
  return p
}
/** Hanches vers +z sur toute la durée. */
const droit = (p, k = 1) => p.tourner('body', p.poses.map((_, i) => [i / 60, [0, (-p.cap(i) * k * 180) / Math.PI, 0]]))
/** Aller et retour dans un extrait, pour une boucle sans raccord. */
const vaEtVient = (b, nom, a, c, dur) => b.prendre(nom, 0, 0, { reps: Array.from({ length: 25 }, (_, i) => [(dur * i) / 24, a + (c - a) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 24))]) })
/** Boucle capturée, à une autre durée. */
const boucle = (b, nom, dur) => {
  const t = b.clip(nom).times
  return b.prendre(nom, 0, 0, { reps: [[0, 0], [dur, t[t.length - 1]]].map(([x, y]) => [x, y]) })
}
const plantes = (p, zL, zR, large = 0.15, y = 0.1) => {
  p.atteindre('footL', () => V(large, y, zL))
  p.atteindre('footR', () => V(-large, y, zR))
  return p.pointes()
}

export function gestes(b) {
  const G = {}

  // ── Se planter : traction captée, assis en arrière contre la corde, un pied loin devant ──
  {
    const p = surPlace(droit(vaEtVient(b, 'Pull Heavy Object', 0.38, 0.62, 1.8).recentrer(0)))
    p.pencher([[0, [-25, 0, 0]], [0.9, [-28, 0, 0]], [1.8, [-25, 0, 0]]])
    p.tourner('head', [[0, [10, 0, 0]], [1.8, [10, 0, 0]]])
    p.hauteur([[0, 0.63], [0.9, 0.605], [1.8, 0.63]])
    plantes(p, 0.46, 0.06)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, () => V(0.03 * s, 0.92, c === 'L' ? 0.5 : 0.3), () => 1, { pole: coude(s), garder: false })
    G.plant = p
  }

  // ── Tirer la corde main après main : toute la boucle de traction, le bassin recule et revient ──
  {
    const T = 1.1
    const p = surPlace(droit(boucle(b, 'Pull Heavy Object', T).recentrer(0)))
    p.pencher(Array.from({ length: 13 }, (_, i) => [(T * i) / 12, [-19 - 9 * Math.sin((4 * Math.PI * i) / 12), 6 * Math.cos((2 * Math.PI * i) / 12), 0]]))
    p.hauteur(Array.from({ length: 13 }, (_, i) => [(T * i) / 12, 0.655 - 0.025 * Math.sin((4 * Math.PI * i) / 12)]))
    plantes(p, 0.42, -0.02)
    const passe = (u) => (u < 0.6 ? 0.66 - 0.46 * doux(u, 0, 0.6) : 0.2 + 0.46 * doux(u, 0.6, 1))
    for (const [c, s] of COTES)
      p.atteindre(`hand${c}`, (i) => { const u = (i / 60 / T + (s > 0 ? 0 : 0.5)) % 1; return V(0.03 * s, 0.98 + (u > 0.6 ? 0.07 * Math.sin(((u - 0.6) / 0.4) * Math.PI) : 0), passe(u)) }, () => 1, { pole: coude(s), garder: false })
    G.pull = peser(p, 'pull')
  }

  // ── Entraîné vers le bord : même capture, corps emporté vers l'avant, talons qui raclent ──
  {
    const T = 0.55
    const p = surPlace(droit(vaEtVient(b, 'Pull Heavy Object', 0.02, 0.3, T).recentrer(0)))
    p.pencher([[0, [6, 0, 0]], [T / 2, [13, 0, 4]], [T, [6, 0, 0]]])
    p.hauteur([[0, 0.76], [T / 2, 0.72], [T, 0.76]])
    plantes(p, 0.3, 0.06)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, () => V(0.04 * s, 0.9, c === 'L' ? 0.74 : 0.6), () => 1, { pole: coude(s), garder: false })
    G.tug = p
  }

  // ── Manivelle : le corps suit le tour de la poignée (moyeu à 1 m, 0,55 m devant, rayon 0,24 m) ──
  {
    const T = 1
    const p = surPlace(droit(vaEtVient(b, 'Pull Heavy Object', 0, 0.5, T).recentrer(0)))
    const tour = (i) => (2 * Math.PI * i) / 60 / T
    const cle = (f) => Array.from({ length: 17 }, (_, i) => [(T * i) / 16, f((2 * Math.PI * i) / 16)])
    p.pencher(cle((a) => [-7 + 8 * Math.sin(a), 0, 0]))
    p.hauteur(cle((a) => 0.77 + 0.035 * Math.cos(a)))
    plantes(p, 0.22, -0.24, 0.17)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, (i) => V(0.07 * s, 1 + 0.24 * Math.cos(tour(i)), 0.55 + 0.24 * Math.sin(tour(i))), () => 1, { pole: coude(s), garder: false })
    G.crank = p
  }

  // ── Levier : poussée captée, il pèse de tout son poids sur la poignée ──
  {
    const T = 0.7
    const p = surPlace(droit(b.prendre('Push', 0, 0, { reps: [[0, 0.35], [0.24, 0.85], [0.5, 1.35], [T, 1.6]] }).recentrer(0)), 0.4)
    p.sol({ footL: 0.1, footR: 0.1 }, 0.03)
    const a = (t) => courbe([[0, 28], [0.18, 28], [0.52, -52], [T, -52]], t)[0] * (Math.PI / 180)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, (i) => V(0.05 * s, 0.25 + 0.85 * Math.cos(a(i / 60)), 0.5 - 0.85 * Math.sin(a(i / 60)) * 0.55), (t) => creneau(t, 0.02, 0.16, 0.56, 0.7), { pole: coude(s), garder: false })
    G.lever = peser(p, 'lever')
  }

  // ── Balancement : la capture de corde, de l'arrière (0) à l'avant (1) de l'arc ; le jeu choisit l'image selon l'angle ──
  {
    const p = surPlace(droit(b.prendre('Rope Swinging', 0.74, 1.66).recentrer(0), 0.9))
    for (const q of p.poses) q.body.y = 0.9
    G.swing = p
  }

  // ── Hissé : l'échelle captée, main après main, les pieds marchent sur la paroi ──
  {
    const p = surPlace(droit(boucle(b, 'Climbing Ladder', 0.9).recentrer(0)))
    for (const q of p.poses) q.body.y = 0.86
    p.pencher([[0, [-8, 0, 0]], [0.9, [-8, 0, 0]]])
    G.hoisted = p
  }

  // ── Courte échelle, celui qui porte : accroupi, mains en coupe ; puis poussée des jambes et des bras ──
  {
    const T = 2
    const coupe = (p, w = () => 1) => {
      for (const [c, s] of COTES) p.atteindre(`hand${c}`, () => V(0.055 * s, 0.55, 0.44), w, { pole: coude(s), garder: false })
      return p
    }
    const p = surPlace(droit(vaEtVient(b, 'Lifting Object', 4.62, 5.4, T).recentrer(0)))
    p.hauteur([[0, 0.6], [1, 0.615], [T, 0.6]])
    plantes(p, 0.12, -0.1, 0.19)
    G.offer = coupe(p)
    const q = surPlace(droit(b.prendre('Lifting Object', 4.62, 4.74).recentrer(0).puis(b.prendre('Idle To Braced Hang', 0, 0, { reps: [[0, 0.3], [0.14, 0.42], [0.34, 0.53]] }), 0.12).etendre(0.68)))
    q.hauteur([[0, 0.6], [0.1, 0.57], [0.3, 0.84], [0.44, 0.88], [0.68, 0.84]])
    plantes(q, 0.12, -0.1, 0.19)
    const h = (t) => courbe([[0, 0.55], [0.1, 0.52], [0.32, 1.42], [0.44, 1.62], [0.68, 1.35]], t)[0]
    for (const [c, s] of COTES) q.atteindre(`hand${c}`, (i) => V(0.06 * s, h(i / 60), 0.42), () => 1, { pole: coude(s, -0.3, -0.2), garder: false })
    G.boost = peser(q, 'boost')
  }

  // ── Courte échelle, celui qui monte : le pied droit dans les mains, l'autre jambe pousse puis se ramène ──
  {
    const T = 0.36
    const p = surPlace(droit(b.prendre('Vault Over Box', 0, 0, { reps: [[0, 0.24], [0.12, 0.36], [T, 0.55]] }).recentrer(0)))
    p.hauteur([[0, 0.8], [0.1, 0.84], [0.3, 1.58], [T, 1.7]])
    p.pencher([[0, [-15, 0, 0]], [T, [-20, 0, 0]]])
    for (const q of p.poses) q.body.z -= 0.06
    const h = (t) => courbe([[0, 0.55], [0.1, 0.52], [0.32, 1.42], [T, 1.5]], t)[0]
    p.atteindre('footR', (i) => V(-0.02, h(i / 60) + 0.1, 0.25), (t) => doux(t, 0, 0.06), { garder: false })
    p.atteindre('footL', (i, { P }) => { const q = P.get('footL').clone(); q.y = Math.max(q.y, 0.1); return q }, (t) => 1 - doux(t, 0.1, 0.2))
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, (i) => V(0.17 * s, 1.18 + 0.28 * doux(i / 60, 0.1, 0.32), 0.6), (t) => creneau(t, 0, 0.05, 0.22, T), { pole: coude(s), garder: false })
    // La simulation porte la montée (`boostLift`, src/game/relais/sim.ts) : elle est retirée du clip
    const s = (t) => { const u = Math.min(1, Math.max(0, (t - 0.08) / 0.24)); return 0.85 * u * u * (3 - 2 * u) }
    p.poses.forEach((q, i) => (q.body.y -= s(i / 60)))
    G.boosted = p
  }

  // ── Élan à deux : accroupi, prêt à bondir ──
  {
    const p = surPlace(droit(vaEtVient(b, 'Idle To Braced Hang', 0.16, 0.28, 0.9).recentrer(0)))
    p.hauteur([[0, 0.7], [0.45, 0.66], [0.9, 0.7]])
    plantes(p, 0.16, -0.18, 0.14)
    G.prime = p
  }

  // ── Gong : armé puis frappe du revers, maillet en main droite ──
  {
    const p = surPlace(droit(b.prendre('Smash', 0, 0, { reps: [[0, 0.42], [0.26, 0.74], [0.45, 1.12], [0.62, 1.34], [0.9, 1.72]] }).recentrer(0), 0.5), 0.6)
    p.sol({ footL: 0.1, footR: 0.1 }, 0.03)
    G.gong = peser(p, 'gong')
  }

  // ── Glissade sur la neige : garde basse captée, un pied devant l'autre, bras écartés qui corrigent ──
  {
    const T = 1.2
    const cle = (f) => Array.from({ length: 13 }, (_, i) => [(T * i) / 12, f((2 * Math.PI * i) / 12)])
    const p = surPlace(droit(vaEtVient(b, 'Goalkeeper Catch', 0.02, 0.22, T).recentrer(0)))
    p.pencher(cle((a) => [-10 + 3 * Math.sin(a), 0, 4 * Math.cos(a)]))
    p.hauteur(cle((a) => 0.68 + 0.02 * Math.sin(2 * a)))
    plantes(p, 0.36, -0.3, 0.1)
    p.atteindre('handL', (i) => { const a = (2 * Math.PI * i) / 60 / T; return V(0.4, 1.06 + 0.1 * Math.sin(a), 0.34 + 0.05 * Math.cos(a)) }, () => 1, { pole: coude(1, -0.4, -0.3), garder: false })
    p.atteindre('handR', (i) => { const a = (2 * Math.PI * i) / 60 / T; return V(-0.5, 1.14 - 0.12 * Math.sin(a), -0.12 + 0.06 * Math.cos(a)) }, () => 1, { pole: coude(-1, -0.4, -0.3), garder: false })
    G.slide = p
  }

  // ── Équilibre sur un appui qui bouge : même garde, pieds écartés, le poids passe d'une jambe à l'autre ──
  {
    const T = 2.2
    const cle = (f) => Array.from({ length: 17 }, (_, i) => [(T * i) / 16, f((2 * Math.PI * i) / 16)])
    const p = surPlace(droit(vaEtVient(b, 'Goalkeeper Catch', 0.02, 0.2, T).recentrer(0)))
    p.pencher(cle((a) => [2 + 3 * Math.cos(2 * a), 0, 6 * Math.sin(a)]))
    p.hauteur(cle((a) => 0.76 - 0.025 * Math.cos(2 * a)))
    p.decaler(cle((a) => [-0.045 * Math.sin(a), 0, 0]))
    plantes(p, 0.1, -0.1, 0.2)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, (i) => { const a = (2 * Math.PI * i) / 60 / T; return V(0.52 * s, 1.08 + 0.15 * s * Math.sin(a - 0.4), 0.16 + 0.05 * Math.cos(a + s)) }, () => 1, { pole: coude(s, -0.5, -0.25), garder: false })
    G.balance = p
  }

  // ── Treuil : poussée captée, le bras gauche pompe le levier, la main droite guide la corde ──
  {
    const T = 0.8
    const p = surPlace(droit(vaEtVient(b, 'Push', 0.5, 1.3, T).recentrer(0)), 0.4)
    const cle = (f) => Array.from({ length: 13 }, (_, i) => [(T * i) / 12, f((2 * Math.PI * i) / 12)])
    p.pencher(cle((a) => [2 - 9 * Math.cos(a), 5 * Math.cos(a), 0]))
    p.hauteur(cle((a) => 0.76 + 0.04 * Math.cos(a)))
    plantes(p, 0.3, -0.2, 0.17)
    p.atteindre('handL', (i) => { const a = 0.55 + 0.42 * Math.cos((2 * Math.PI * i) / 60 / T); return V(0.42, 0.3 + 0.8 * Math.sin(a + 0.35), -0.2 + 0.8 * Math.cos(a + 0.35) * 0.7) }, () => 1, { pole: coude(1), garder: false })
    p.atteindre('handR', () => V(-0.02, 1, 0.42), () => 1, { pole: coude(-1), garder: false })
    G.winch = p
  }

  // ── Chute dans l'eau : réception captée en plein vol, bras jetés vers le haut, jambes qui battent ──
  {
    const T = 0.6
    const p = surPlace(droit(b.prendre('Jumping Down', 0, 0, { reps: [[0, 1.0], [T, 1.45]] }).recentrer(0)))
    for (const q of p.poses) q.body.y = 0.9
    p.pencher([[0, [-6, 0, 0]], [0.3, [-16, 0, 5]], [T, [-10, 0, -4]]])
    for (const [c, s] of COTES) {
      p.atteindre(`hand${c}`, (i) => { const a = (i / 60) * 11 + (s > 0 ? 0 : 2.2); return V(0.36 * s + 0.07 * Math.sin(a), 1.62 + 0.12 * Math.cos(a), 0.12 + 0.1 * Math.sin(a)) }, (t) => doux(t, 0, 0.16), { pole: (i, { W }) => V(s, 0.1, -0.4).applyQuaternion(W.get('chest')), garder: false })
      p.atteindre(`foot${c}`, (i) => { const a = (i / 60) * 10 + (s > 0 ? 0 : Math.PI); return V(0.12 * s, 0.2 + 0.09 * Math.cos(a), 0.06 + 0.24 * Math.sin(a)) }, (t) => doux(t, 0, 0.16), { garder: false })
    }
    G.plouf = p
  }

  // ── Victoire de section ──
  {
    const t = b.clip('Victory Idle').times
    G.cheer = surPlace(droit(boucle(b, 'Victory Idle', t[t.length - 1]).recentrer(0), 1), 1)
  }
  return G
}
