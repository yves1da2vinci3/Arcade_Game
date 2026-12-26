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

/**
 * Entrée d'un geste tenu : de l'attente à sa première image, un pas après l'autre, sans que les pieds glissent.
 * Joué à l'envers pour en sortir.
 */
const entree = (b, but, dur) => {
  const p = surPlace(droit(b.tenir('Idle', 0, dur).recentrer(0)))
  const pieds = Object.fromEntries(['footL', 'footR'].map((f) => [f, [p.os(0, f).clone(), but.os(0, f).clone()]]))
  p.fondre(but.couper(0, 1 / 60).etendre(dur), (t) => doux(t, 0, dur))
  for (const [f, a, c] of [['footR', 0, 0.55], ['footL', 0.3, 0.95]])
    p.atteindre(f, (i) => {
      const u = doux(i / 60 / dur, a, c)
      const q = pieds[f][0].clone().lerp(pieds[f][1], u)
      q.y += 0.07 * Math.sin(Math.PI * u)
      return q
    })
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

  // ── Tirer la corde main après main : deux tractions par tour. Effort des jambes et du dos (70 % du temps), puis la main libre repart devant ──
  {
    const T = 1.24
    const p = surPlace(droit(boucle(b, 'Pull Heavy Object', T).recentrer(0)))
    /** Effort, de 0 à 1, à l'instant u du tour. */
    const effort = (u) => { const v = (u * 2) % 1; return v < 0.7 ? Math.sin((v / 0.7) * Math.PI) : 0 }
    const cle = (f) => Array.from({ length: 41 }, (_, i) => [(T * i) / 40, f(i / 40)])
    p.pencher(cle((u) => [-15 - 17 * effort(u), 9 * Math.cos(2 * Math.PI * (u - 0.17)), 0]))
    p.hauteur(cle((u) => 0.67 - 0.06 * effort(u)))
    p.decaler(cle((u) => [0, 0, -0.07 * effort(u)]))
    plantes(p, 0.42, -0.02)
    // Même loi que `main` dans RelaisPlayer.tsx
    const passe = (u) => (u < 0.35 ? 0.66 - 0.46 * doux(u, 0, 0.35) : u < 0.85 ? 0.2 : 0.2 + 0.46 * doux(u, 0.85, 1))
    for (const [c, s] of COTES)
      p.atteindre(`hand${c}`, (i) => { const u = (i / 60 / T + (s > 0 ? 0 : 0.5)) % 1; return V(0.03 * s, 0.98 + (u > 0.85 ? 0.1 * Math.sin(((u - 0.85) / 0.15) * Math.PI) : 0), passe(u)) }, () => 1, { pole: coude(s), garder: false })
    G.pull = p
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

  // ── Prendre la corde au pied du mur : il plie, lève les deux mains et s'étire ──
  {
    const T = 0.36
    const p = surPlace(droit(b.prendre('Idle To Braced Hang', 0, 0, { reps: [[0, 0.18], [0.13, 0.33], [T, 0.54]] }).recentrer(0)))
    p.hauteur([[0, 0.79], [0.13, 0.7], [T, 0.87]])
    plantes(p, 0.12, -0.12, 0.14)
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, () => V(0.03 * s, c === 'L' ? 1.62 : 1.86, 0.25), (t) => doux(t, 0.08, 0.3), { pole: coude(s, -0.6, 0.1), garder: false })
    G.attrape = p
  }

  // ── Pendu à la corde, pieds posés contre la paroi : la prise captée, main au-dessus de l'autre ──
  {
    const T = 1.5
    const p = surPlace(droit(vaEtVient(b, 'Braced Hang', 0.6, 1, T).recentrer(0)))
    for (const q of p.poses) q.body.y = 0.86
    p.atteindre('footL', () => V(0.13, 0.42, 0.2))
    p.atteindre('footR', () => V(-0.14, 0.56, 0.2))
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, () => V(0.03 * s, c === 'L' ? 1.6 : 1.84, 0.22), () => 1, { pole: coude(s, -0.6, 0.1), garder: false })
    G.pendu = p
  }

  /**
   * Courte échelle, sur une même durée pour les deux (`BOOST_TIME`, src/game/relais/sim.ts) : le pied se pose (0 à 0,24 s), l'Ancre
   * plie (à 0,40 s), puis pousse des jambes et des bras (à 0,66 s).
   */
  const PIED = [[0, 0.55], [0.24, 0.55], [0.4, 0.44], [0.62, 1.38], [0.66, 1.42], [0.78, 1.56], [1.08, 1]]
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
    G.offerIn = entree(b, G.offer, 0.28)
    const lever = b.prendre('Idle To Braced Hang', 0, 0, { reps: [[0, 0.26], [0.18, 0.36], [0.4, 0.53], [0.78, 0.28]] })
    const q = surPlace(droit(b.prendre('Lifting Object', 4.62, 5.02).recentrer(0).puis(lever, 0.14).etendre(1.08)))
    q.hauteur([[0, 0.6], [0.24, 0.6], [0.4, 0.52], [0.66, 0.86], [0.78, 0.88], [1.08, 0.79]])
    q.pencher([[0, [0, 0, 0]], [0.4, [6, 0, 0]], [0.66, [-6, 0, 0]], [1.08, [0, 0, 0]]])
    plantes(q, 0.12, -0.1, 0.19)
    for (const [c, s] of COTES) q.atteindre(`hand${c}`, (i) => V(0.06 * s, courbe(PIED, i / 60)[0], 0.42), (t) => 1 - doux(t, 0.8, 1.06), { pole: coude(s, -0.3, -0.2), garder: false })
    G.boost = q
  }

  // ── Courte échelle, celui qui monte : le pied droit se pose dans les mains, la jambe pousse, l'autre se ramène ──
  {
    const T = 0.66
    const p = surPlace(droit(b.prendre('Vault Over Box', 0, 0, { reps: [[0, 0.16], [0.24, 0.3], [0.4, 0.34], [T, 0.55]] }).recentrer(0)))
    p.hauteur([[0, 0.79], [0.24, 0.84], [0.4, 0.78], [0.6, 1.62], [T, 1.72]])
    p.pencher([[0, [2, 0, 0]], [0.24, [-10, 0, 0]], [T, [-18, 0, 0]]])
    for (const q of p.poses) q.body.z -= 0.06
    p.atteindre('footR', (i) => { const t = i / 60; return V(-0.02, courbe(PIED, t)[0] + 0.1 + 0.05 * Math.sin(Math.PI * Math.min(1, t / 0.24)), 0.25) }, (t) => doux(t, 0, 0.22), { garder: false, pole: () => V(-0.25, 0.25, 1) })
    p.atteindre('footL', () => V(0.09, 0.1, -0.1), (t) => doux(t, 0, 0.1) * (1 - doux(t, 0.42, 0.52)))
    for (const [c, s] of COTES) p.atteindre(`hand${c}`, (i) => V(0.17 * s, 1.18 + 0.28 * doux(i / 60, 0.4, 0.62), 0.6), (t) => creneau(t, 0.08, 0.22, 0.54, T), { pole: coude(s), garder: false })
    // La simulation porte la montée (`boostLift`, src/game/relais/sim.ts) : elle est retirée du clip
    const s = (t) => { const u = Math.min(1, Math.max(0, (t - 0.4) / 0.26)); return 0.85 * u * u * (3 - 2 * u) }
    p.poses.forEach((q, i) => (q.body.y -= s(i / 60)))
    G.boosted = p
  }

  // ── Se planter : un pas en arrière, puis il s'assoit contre la corde ──
  G.plantIn = entree(b, G.plant, 0.32)

  // ── Se hisser sur un bord : la montée captée à bout de bras, un genou puis l'autre, il se relève ──
  // La simulation porte le trajet (`climb`, src/game/relais/sim.ts) : il est retiré du clip. Bord à z = 0, dessus à y = L
  const hisser = (T, H, bas, reps) => {
    const L = 2.22
    const p = b.prendre('Freehang Climb', 0, 0, { reps })
    droit(p, 0.75)
    const s = (u) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k) }
    p.poses.forEach((q, i) => {
      const t = i / 60
      q.body.x *= 0.5
      // D'abord pendu plus bas et plus loin de la paroi : les épaules ne sont pas encore au-dessus des mains
      q.body.y -= bas * (1 - doux(t, 0, T * 0.34))
      q.body.z -= 0.06 + 0.26 * (1 - doux(t, T * 0.1, T * 0.45))
    })
    // Rien ne traverse la paroi : le pied reste devant tant qu'il n'est pas au-dessus du bord
    for (const f of ['footL', 'footR']) p.atteindre(f, (i, { P }) => { const q = P.get(f).clone(); const k = 1 - doux(q.y, L + 0.04, L + 0.14); q.z = Math.min(q.z, q.z + (-0.2 - q.z) * k); return q })
    p.poses.forEach((q, i) => {
      const u = i / 60 / T
      q.body.y -= L - H + H * s(u / 0.75)
      q.body.z -= -0.42 + 0.82 * s((u - 0.45) / 0.55)
    })
    return p.lisser(0.018)
  }
  G.hisse = hisser(0.85, 1.65, 0.8, [[0, 1.74], [0.17, 1.95], [0.31, 2.2], [0.43, 2.6], [0.53, 2.82], [0.65, 3.08], [0.85, 3.72]])
  G.hisseBas = hisser(0.55, 1, 0.3, [[0, 2.05], [0.12, 2.3], [0.25, 2.62], [0.34, 2.84], [0.43, 3.1], [0.55, 3.62]])

  // ── Freiner net : le demi-tour en course capté, le temps du freinage ──
  {
    const p = surPlace(droit(b.prendre('Running Turn 180', 0, 0, { reps: [[0, 0.03], [0.14, 0.19], [0.3, 0.12]] }).recentrer(0), 0.8))
    p.hauteur([[0, 0.8], [0.14, 0.67], [0.3, 0.77]])
    G.freine = p.sol({ footL: 0.1, footR: 0.1 }, 0.03)
  }

  // ── Retombée à l'arrêt : la réception captée, moins profonde ──
  {
    const T = 0.42
    const p = surPlace(droit(b.prendre('Jumping Down', 0, 0, { reps: [[0, 1.6], [0.1, 1.76], [T, 2.24]] }).recentrer(0)))
    p.hauteur([[0, 0.76], [0.1, 0.62], [T, 0.8]])
    plantes(p, 0.16, -0.14, 0.15)
    G.recep = p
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
