/**
 * Gestes de parkour et de course de Chat & Souris, montés à partir des captures.
 *
 * Chaque geste est monté dans le monde (vrai trajet, vrais appuis), avec la loi de déplacement que la simulation suit pendant
 * cet état (`sim(t)` : x, y, z depuis le point de départ). `ecrire` retire cette loi : le clip ne garde que l'écart entre
 * le corps et le point que la simulation déplace. Les durées sont celles de `CHASE` (src/game/chase/config.ts).
 */
import fs from 'node:fs'
import { V, creneau, courbe, doux } from './montage.mjs'

/** Écart du bassin (m, 30 i/s) trouvé par la physique de Cascadeur (Blaze_chasing/cascadeur/outils/poids.py). */
const POIDS = JSON.parse(fs.readFileSync('Blaze_chasing/cascadeur/outils/poids.json', 'utf8'))
/** Hauteur du bassin corrigée à moitié : la physique ne connaît ni les mains au sol ni la vitesse d'entrée. */
const peser = (p, nom) => p.decaler(POIDS[nom].map((d, i) => [i / 30, [0, 0.5 * d[1] * doux(i, -1, 3) * (1 - doux(i, POIDS[nom].length - 4, POIDS[nom].length - 1)), 0]]))

const doux3 = (t) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** Hermite de 0 à 1 : pentes de départ et d'arrivée (même loi que `elan`, sim.ts). */
const elan = (u, a, b) => (u ** 3 - 2 * u * u + u) * a + (3 * u * u - 2 * u ** 3) + (u ** 3 - u * u) * b
/** Hauteurs de référence : niveau 1 et niveau 2. */
const L1 = 1.2
const L2 = 2.4
const coude = (s, y = -0.4, z = -0.3) => (i, { W }) => V(s, y, z).applyQuaternion(W.get('chest'))

/** Trajet au sol remplacé : le bassin suit `z(t)`, ce que la capture a de propre (oscillation) est gardé en partie. */
function trajet(p, z, x = () => 0) {
  const n = p.n
  const a = p.poses[0].body.clone()
  const b = p.poses[n - 1].body.clone()
  p.poses.forEach((q, i) => {
    const u = i / (n - 1)
    q.body.z = z(i / 60)
    q.body.x = x(i / 60) + (q.body.x - (a.x + (b.x - a.x) * u)) * 0.5
  })
  return p
}
/** Annule le cap du corps (hanches vers +z), à un poids près (nombre ou fonction du temps). */
function deDroit(p, k = 1) {
  const c = p.poses.map((_, i) => p.cap(i))
  for (let i = 1; i < c.length; i++) while (Math.abs(c[i] - c[i - 1]) > Math.PI) c[i] -= 2 * Math.PI * Math.sign(c[i] - c[i - 1])
  p.tourner('body', c.map((v, i) => [i / 60, [0, (-v * (typeof k === 'function' ? k(i / 60) : k) * 180) / Math.PI, 0]]))
  return p
}
const boucle = (b, nom, dur, tours, t0 = 0) => {
  const c = b.clip(nom)
  const T = c.times[c.times.length - 1]
  const n = Math.round(dur * 60) + 1
  const p = b.prendre(nom, 0, 0, { dur })
  for (let i = 0; i < n; i++) p.poses[i] = b.prendre(nom, (t0 + (tours * i) / (n - 1) * T) % T, 0, { dur: 0 }).poses[0]
  for (const q of p.poses) q.body.x = q.body.z = 0
  return p
}

export function gestes(b) {
  const G = {}

  // ── Boucles de course, bassin au-dessus du point simulé ──
  for (const [nom, capture] of [['jog', 'Slow Run'], ['run', 'Running'], ['sprint', 'Sprint']]) {
    const t = b.clip(capture).times
    G[nom] = { piste: boucle(b, capture, Math.round(t[t.length - 1] * 30) / 30, 1), sim: () => [0, 0, 0] }
  }

  // ── Franchissement (0,75 s, 2,1 m) : mains posées sur le bloc, jambes regroupées, reprise de la course sans arrêt ──
  {
    const T = 0.75
    const D = 2.1
    const z = (t) => D * elan(t / T, 1.64, 1.64)
    const p = b
      .prendre('Vault Over Box', 0, 0, { reps: [[0, 0.3], [0.16, 0.5], [0.4, 0.92], [0.62, 1.34], [0.66, 1.4]] })
      .recentrer(0)
      .puis(b.prendre('Running', 0.02, 0.2, { dur: 0.21 }), 0.12)
    deDroit(p, (t) => 1 - 0.55 * creneau(t, 0.1, 0.3, 0.42, 0.62))
    trajet(p, z)
    p.decaler([[0, [0, 0, 0]], [0.16, [0, 0.05, 0]], [0.36, [0, 0.13, 0]], [0.56, [0, 0.04, 0]], [T, [0, 0, 0]]])
    // Bloc : 1,1 m de haut, 0,9 m de profondeur, au milieu du trajet
    const haut = (zz) => (Math.abs(zz - D / 2) < 0.56 ? 1.2 : 0)
    for (const f of ['footL', 'footR']) p.atteindre(f, (i, { P }) => { const q = P.get(f).clone(); q.y = Math.max(q.y, haut(q.z)); return q }, (t) => creneau(t, 0.12, 0.24, 0.5, 0.6))
    p.atteindre('handL', () => V(0.2, 1.13, D / 2 - 0.2), (t) => creneau(t, 0.06, 0.17, 0.33, 0.45), { pole: coude(1), garder: false })
    p.atteindre('handR', () => V(-0.2, 1.13, D / 2 - 0.12), (t) => creneau(t, 0.06, 0.17, 0.38, 0.5), { pole: coude(-1), garder: false })
    G.vault = { piste: p, sim: (t) => [0, 0, z(t)], boites: [{ s: [1.1, 1.1, 0.9], at: [0, 0.55, D / 2] }] }
  }

  // ── Glissade (0,7 s, 6,6 m/s) ──
  {
    const T = 0.7
    const z = (t) => 6.6 * t - 0.6 * t * t
    const p = b.prendre('Running Slide', 0, 0, { reps: [[0, 0.17], [0.12, 0.34], [0.42, 0.72], [0.58, 0.95], [T, 1.16]] }).recentrer(0)
    trajet(p, z)
    peser(p, 'slide').sol()
    G.slide = { piste: p, sim: (t) => [0, 0, z(t)] }
  }

  // ── Roulade (0,5 s) ──
  {
    const p = b.prendre('Quick Roll To Run', 0, 0, { reps: [[0, 0.44], [0.16, 0.72], [0.34, 0.98], [0.5, 1.24]] }).recentrer(0)
    const z = (t) => 4.6 * t
    trajet(p, z)
    peser(p, 'roll').sol()
    G.roll = { piste: p, sim: (t) => [0, 0, z(t)] }
  }

  // ── Course murale (0,75 s, 7,4 m/s) : foulée du sprint, corps incliné, pieds sur la paroi (mur à gauche) ──
  {
    const T = 0.75
    const p = boucle(b, 'Sprint', T, 1.9, 0.05)
    const incl = (t) => 52 * creneau(t, 0, 0.2, 0.52, T + 0.04)
    p.tourner('body', p.poses.map((_, i) => [i / 60, [0, 0, incl(i / 60)]]))
    p.tourner('torso', [[0, [0, 0, 0]], [0.2, [0, 0, -16]], [0.52, [0, 0, -16]], [T, [0, 0, 0]]])
    p.tourner('head', [[0, [0, 0, 0]], [0.2, [0, 0, -14]], [0.52, [0, 0, -14]], [T, [0, 0, 0]]])
    p.poses.forEach((q, i) => {
      const t = i / 60
      q.body.z = 7.4 * t
      q.body.x += -0.13 * (incl(t) / 52)
      q.body.y += 0.46 * creneau(t, -0.02, 0.24, 0.45, T + 0.06)
    })
    // Paroi à 0,36 m : semelle au contact, jamais au travers
    for (const f of ['footL', 'footR']) p.atteindre(f, (i, { P }) => { const q = P.get(f).clone(); q.x = Math.min(q.x, 0.28); return q }, (t) => creneau(t, 0, 0.1, 0.62, T))
    p.atteindre('handL', (i, { P }) => { const q = P.get('handL').clone(); q.x = Math.min(q.x, 0.3); return q }, () => 1)
    const mur = [{ s: [0.24, 2.2, 6], at: [0.48, 1.1, 2.7] }]
    G.wallRunL = { piste: p, sim: (t) => [0, 0, 7.4 * t], boites: mur }
    G.wallRunR = { piste: p.copie().miroir(), sim: (t) => [0, 0, 7.4 * t], boites: [{ ...mur[0], at: [-0.48, 1.1, 2.7] }] }
  }

  // ── Grimper : même loi que la simulation (monter, puis avancer), mains tenues sur le bord ──
  const monter = (T, H) => (t) => {
    const u = t / T
    return [0, H * doux3(u / 0.75), 0.82 * doux3((u - 0.45) / 0.55)]
  }
  const BORD = 0.42
  {
    const T = 0.5
    const sim = monter(T, L1)
    const p = b
      .prendre('Vault Over Box', 0, 0, { reps: [[0, 0.34], [0.14, 0.52], [0.34, 0.88], [0.4, 0.95]] })
      .recentrer(0)
      .puis(b.prendre('Crouched To Sprinting', 0.26, 0.46, { dur: 0.22 }), 0.12)
    deDroit(p, 0.8)
    // Bassin : appel au sol, poussée sur les mains, accroupi sur le bord, reprise
    const y0 = p.poses[0].body.y
    p.hauteur([[0, y0], [0.12, 0.95], [0.3, L1 + 0.42], [0.4, L1 + 0.52], [T, L1 + 0.74]])
    trajet(p, (t) => courbe([[0, 0], [0.14, 0.02], [0.32, 0.3], [T, 0.82]], t)[0])
    for (const [m, x] of [['handL', 0.2], ['handR', -0.2]]) p.atteindre(m, () => V(x, L1 + 0.04, BORD + 0.06), (t) => creneau(t, 0, 0.09, 0.3, 0.42), { pole: coude(Math.sign(x)), garder: false })
    // Un pied pousse sur le flanc, l'autre passe le bord
    p.atteindre('footR', () => V(-0.12, 0.62, BORD - 0.12), (t) => creneau(t, 0.06, 0.15, 0.2, 0.3))
    p.atteindre('footL', () => V(0.13, L1 + 0.12, BORD + 0.22), (t) => creneau(t, 0.14, 0.28, 0.4, 0.5))
    p.atteindre('footR', (i, { P }) => { const q = P.get('footR').clone(); q.y = Math.max(q.y, L1 + 0.12); return q }, (t) => doux(t, 0.3, 0.4))
    G.climbUp = { piste: p, sim, boites: [{ s: [1.6, L1, 1.6], at: [0, L1 / 2, BORD + 0.8] }] }
  }
  {
    const T = 0.75
    const sim = monter(T, L2)
    const p = b
      .prendre('Idle To Braced Hang', 0, 0, { reps: [[0, 0.44], [0.2, 0.66], [0.3, 0.78]] })
      .recentrer(0)
      .puis(b.prendre('Vault Over Box', 0, 0, { reps: [[0, 0.42], [0.12, 0.56], [0.34, 0.9], [0.4, 0.95]] }), 0.14)
      .puis(b.prendre('Crouched To Sprinting', 0.26, 0.46, { dur: 0.3 }), 0.12)
    deDroit(p, 0.85)
    p.hauteur([[0, 0.72], [0.2, 1.38], [0.32, 1.66], [0.5, L2 + 0.32], [0.62, L2 + 0.5], [T, L2 + 0.74]])
    trajet(p, (t) => courbe([[0, 0], [0.2, 0.06], [0.38, 0.06], [0.54, 0.32], [T, 0.82]], t)[0])
    for (const [m, x] of [['handL', 0.2], ['handR', -0.2]]) p.atteindre(m, () => V(x, L2 + 0.04, BORD + 0.06), (t) => creneau(t, 0.06, 0.17, 0.52, 0.64), { pole: coude(Math.sign(x)), garder: false })
    p.atteindre('footL', () => V(0.13, 1.1, BORD - 0.12), (t) => creneau(t, 0.14, 0.22, 0.32, 0.42))
    p.atteindre('footR', () => V(-0.12, 1.55, BORD - 0.12), (t) => creneau(t, 0.24, 0.34, 0.42, 0.52))
    p.atteindre('footL', () => V(0.13, L2 + 0.12, BORD + 0.22), (t) => creneau(t, 0.38, 0.52, 0.62, T))
    p.atteindre('footR', (i, { P }) => { const q = P.get('footR').clone(); q.y = Math.max(q.y, L2 + 0.12); return q }, (t) => doux(t, 0.52, 0.62))
    G.climbHigh = { piste: p, sim, boites: [{ s: [1.6, L2, 1.6], at: [0, L2 / 2, BORD + 0.8] }] }
  }

  // ── Corde et barre : accroche, vrai pendule autour de la prise (2,3 m), envol en parabole ──
  const PRISE = 2.3
  {
    const pend = (t) => courbe([[0, -26], [0.12, -20], [0.5, 46]], t)[0]
    const suspendre = (p, t0, w) => {
      deDroit(p, 1)
      p.poses.forEach((q, i) => {
        const t = i / 60 + t0
        const k = w(i / 60)
        const a = (pend(t) * Math.PI) / 180
        const { P } = p.fk(i)
        const m = P.get('handL').clone().add(P.get('handR')).multiplyScalar(0.5).sub(q.body)
        const L = Math.min(1.02, m.length())
        q.body.lerp(V(0, PRISE - L * Math.cos(a), L * Math.sin(a)), k)
      })
      for (const [m, x, y] of [['handL', 0.06, 0.05], ['handR', -0.06, -0.05]]) p.atteindre(m, () => V(x, PRISE + y, 0), w, { pole: coude(Math.sign(x), -0.2, 0.4), garder: false })
      return p
    }
    const T1 = 0.4
    const saut = b.prendre('Running Jump (1)', 0, 0.22).recentrer(0).puis(b.prendre('Jump To Hang', 0.04, 0.34), 0.12)
    trajet(saut, (t) => -0.7 + 0.7 * doux3(t / T1))
    const sim1 = (t) => [0, 0, -0.7 + 0.7 * doux3(t / T1)]
    suspendre(saut, -T1, (t) => doux(t, 0.12, 0.34))
    G.hang = { piste: saut, sim: sim1 }
    const T2 = 0.5
    const bal = b.prendre('Jump To Hang', 0.34, 0.84).recentrer(0)
    suspendre(bal, 0, () => 1)
    bal.tourner('body', bal.poses.map((_, i) => [i / 60, [-0.55 * pend(i / 60), 0, 0]]))
    suspendre(bal, 0, () => 1)
    G.swing = { piste: bal, sim: () => [0, 0, 0] }
    const T3 = 0.55
    const fin = bal.poses[bal.n - 1].body
    const y0 = fin.y
    const y1 = 0.72
    const v = (y1 - y0 + 7 * T3 * T3) / T3
    // En l'air : bras ouverts, jambes ramenées dessous, puis le buste plonge vers la roulade de réception
    const vol = bal.couper(0.4).recentrer(0).puis(b.prendre('Climb Jumping Down', 1.05, 1.62, { dur: 0.6 }), 0.1).etendre(T3).couper(0, T3)
    vol.tourner('body', [[0, [0, 0, 0]], [0.3, [6, 0, 0]], [T3, [38, 0, 0]]])
    vol.hauteur(vol.poses.map((_, i) => [i / 60, y0 + v * (i / 60) - 7 * (i / 60) ** 2]))
    trajet(vol, (t) => fin.z + (3.6 - fin.z) * (t / T3))
    G.release = { piste: vol, sim: (t) => [0, 0, (3.6 * t) / T3] }
  }

  // ── Fente (0,48 s) puis trébuchement (0,8 s) : une seule capture, le bras tendu puis le corps qui bascule ──
  {
    const T = 0.48
    const p = b.prendre('Jogging Stumble', 0, 0, { reps: [[0, 0.1], [0.14, 0.27], [0.28, 0.4], [T, 0.54]] }).recentrer(0)
    const sim = (t) => [0, 0, Math.min(1.5, (1.5 / 0.28) * t)]
    trajet(p, (t) => courbe([[0, 0], [0.14, 0.66], [0.28, 1.22], [T, 1.5]], t)[0])
    p.tourner('torso', [[0, [0, 0, 0]], [0.16, [14, 0, 0]], [0.3, [16, 0, 0]], [T, [2, 0, 0]]])
    p.tourner('head', [[0, [0, 0, 0]], [0.16, [-12, 0, 0]], [0.3, [-14, 0, 0]], [T, [0, 0, 0]]])
    // Les deux mains partent chercher la taille de la Souris
    for (const [m, s] of [['handL', 1], ['handR', -1]]) p.atteindre(m, (i, { P }) => P.get('chest').clone().add(V(0.17 * s, -0.2, 0.5)), (t) => creneau(t, 0.02, 0.15, 0.3, T), { pole: coude(s), garder: false })
    G.lunge = { piste: p, sim }
    const q = b.prendre('Jogging Stumble', 0, 0, { reps: [[0, 0.54], [0.3, 0.72], [0.8, 1.1]] }).recentrer(0)
    const z = (t) => courbe([[0, 0], [0.3, 0.38], [0.61, 0.56], [0.8, 0.56]], t)[0]
    trajet(q, z)
    G.stumble = { piste: q, sim: (t) => [0, 0, 1.84 * Math.min(t, 0.613) - 1.5 * Math.min(t, 0.613) ** 2] }
  }

  // ── Esquive de côté (0,5 s, 2,2 m) : pas chassé capté, poussée franche, corps incliné, reprise ──
  {
    const T = 0.5
    const cote = (nom, s) => {
      const p = b.prendre(nom, 0, 0, { reps: [[0, 0.02], [0.16, 0.24], [0.36, 0.52], [T, 0.66]] }).recentrer(0)
      const x = (t) => s * courbe([[0, 0], [0.12, 0.42], [0.36, 1.78], [T, 2.2]], t)[0]
      trajet(p, () => 0, x)
      p.decaler([[0, [0, -0.03, 0]], [0.1, [0, -0.17, 0]], [0.25, [0, -0.02, 0]], [0.38, [0, -0.14, 0]], [T, [0, -0.02, 0]]])
      p.pencher([[0, [4, 0, 0]], [0.12, [16, 0, -30 * s]], [0.28, [10, 0, -14 * s]], [0.4, [10, 0, 20 * s]], [T, [6, 0, 0]]])
      p.tourner('torso', [[0, [0, 0, 0]], [0.14, [10, 22 * s, 0]], [0.36, [6, -10 * s, 0]], [T, [0, 0, 0]]])
      p.tourner('head', [[0, [0, 0, 0]], [0.14, [-10, -14 * s, 10 * s]], [0.36, [-6, 6 * s, 0]], [T, [0, 0, 0]]])
      p.sol({ footL: 0.11, footR: 0.11 }, 0.04)
      return p
    }
    const p = cote('Jog Strafe Left', 1)
    G.dodgeL = { piste: p, sim: (t) => [4.4 * t, 0, 0] }
    G.dodgeR = { piste: p.copie().miroir(), sim: (t) => [-4.4 * t, 0, 0] }
  }

  // ── Saut (la simulation porte la parabole), chute, réception ──
  {
    const hip = 0.84
    const saut = b.prendre('Running Jump (1)', 0, 0, { reps: [[0, 0.06], [0.33, 0.33], [0.66, 0.6]] }).recentrer(0)
    trajet(saut, () => 0)
    saut.hauteur([[0, hip], [0.66, hip]])
    G.jump = { piste: saut, sim: () => [0, 0, 0] }
    const chute = b.prendre('Climb Jumping Down', 1.2, 1.62, { dur: 0.6 }).recentrer(0)
    trajet(chute, () => 0)
    chute.hauteur([[0, hip], [1, hip]])
    G.fall = { piste: chute, sim: () => [0, 0, 0] }
    const recep = b.prendre('Running Jump (1)', 0, 0, { reps: [[0, 0.6], [0.3, 0.88]] }).recentrer(0)
    recep.decaler([[0, [0, 0, 0]], [0.09, [0, -0.1, 0]], [0.3, [0, 0, 0]]])
    trajet(recep, () => 0)
    recep.sol({ footL: 0.12, footR: 0.12 }, 0.02)
    G.land = { piste: recep, sim: () => [0, 0, 0] }
  }

  // ── Demi-tour (0,42 s) : il file sur son élan, s'accroupit, pivote et repart ; la simulation tourne le cap de la même façon ──
  {
    const T = 0.42
    const p = b.prendre('Running Turn 180', 0, 0.66, { dur: T }).recentrer(0)
    for (const q of p.poses) q.body.z *= 0.6
    peser(p, 'turnR').sol()
    const cap = (t) => -Math.PI * doux3(t / T)
    G.turnR = { piste: p, sim: () => [0, 0, 0], simCap: cap }
    G.turnL = { piste: p.copie().miroir(), sim: () => [0, 0, 0], simCap: (t) => -cap(t) }
  }

  // ── Regard en arrière : jambes et bassin de la course, buste, bras et tête du regard capté, à la même foulée ──
  {
    const T = 38 / 60
    const jambes = boucle(b, 'Running', T, 1)
    const haut = boucle(b, 'Look Behind Run', T, 1)
    jambes.fondre(haut, () => 1, ['torso', 'chest', 'head', 'shL', 'elL', 'handL', 'shR', 'elR', 'handR'], false)
    G.lookBack = { piste: jambes, sim: () => [0, 0, 0] }
  }
  return G
}
