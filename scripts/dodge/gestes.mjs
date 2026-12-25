/**
 * Gestes de Dodgeball Royale montés sur de vraies captures (outils de scripts/chase/montage.mjs), à la durée exacte du jeu.
 *
 * Tous sont écrits sur place : la simulation déplace le joueur. Les chocs existent dans deux sens, « devant » (la balle ou le
 * faucheur arrive de face : le corps part en arrière) et « derrière » (il part en avant) ; le jeu tourne le corps pour que la
 * chute suive exactement le choc.
 */
import { V } from '../chase/montage.mjs'
import { gestes as parkour } from '../chase/parkour.mjs'

export function gestes(b) {
  const G = {}
  const chase = parkour(b)
  G.roll = chase.roll.piste
  G.dodgeL = chase.dodgeL.piste
  G.dodgeR = chase.dodgeR.piste

  // ── Esquive arrière (0,5 s) : flexion, bond en arrière, réception sur les deux pieds ──
  G.hopBack = b.prendre('Dodging Back', 0, 0, { reps: [[0, 0.56], [0.1, 0.8], [0.24, 1.12], [0.36, 1.4], [0.5, 1.72]] }).recentrer(0).sol()

  // ── Ramassage ── à l'arrêt : accroupi et remonté (0,55 s) ; en course : plongée basse, puis relance du départ en sprint
  G.pickup = b.prendre('Gathering Objects', 0, 0, { reps: [[0, 0.5], [0.17, 1.15], [0.25, 1.35], [0.27, 3.45], [0.55, 4.35]] }).recentrer(0).sol()
  G.pickupRun = b
    .prendre('Sprint', 0.12, 0.26, { dur: 0.14 })
    .recentrer(0)
    .puis(b.prendre('Crouched To Sprinting', 0, 0.48, { dur: 0.42 }), 0.1)
    .versDevant()
    .sol()

  // ── Touché (0,6 s) ──
  G.hitF = b.prendre('Hit To Body', 0, 0, { reps: [[0, 0.24], [0.14, 0.44], [0.32, 0.66], [0.6, 1.12]] }).recentrer(0)
  G.hitB = b.prendre('Jogging Stumble', 0, 0, { reps: [[0, 0.36], [0.16, 0.58], [0.38, 0.84], [0.6, 1.16]] }).recentrer(0).versDevant(20)
  G.hitF.sol()
  G.hitB.sol()

  // ── Fauché (1,2 s) ── de face : à la renverse, puis relevé ; de dos : projeté en avant, roulade, debout
  G.downF = b
    .prendre('Stumble Backwards', 0, 0, { reps: [[0, 0.66], [0.16, 0.9], [0.36, 1.2], [0.52, 1.6]] })
    .recentrer(0)
    .puis(b.prendre('Getting Up', 0, 0, { reps: [[0, 0.45], [0.16, 0.72], [0.46, 1.26], [0.72, 1.62]] }), 0.1)
    .etendre(1.2)
    .sol()
  G.downB = b.prendre('Stand To Roll', 0, 0, { reps: [[0, 0.44], [0.24, 0.84], [0.5, 1.22], [0.8, 1.58], [1.2, 2.0]] }).recentrer(0).versDevant(30).sol()

  // ── Éliminé ── deux chutes par sens, selon la force du tir ; la dernière image est tenue
  const chute = (nom, reps) => b.prendre(nom, 0, 0, { reps }).recentrer(0)
  G.koF = chute('Knocked Out', [[0, 1.08], [0.4, 1.66], [0.85, 2.2], [1.25, 2.62], [1.9, 3.3]]).sol()
  G.koF2 = chute('Stumble Backwards', [[0, 0.58], [0.3, 0.9], [0.62, 1.22], [1.02, 1.6], [1.5, 2.1], [2.4, 3.0]]).sol()
  G.koB = chute('Fall Flat', [[0, 0.3], [0.38, 0.66], [0.84, 1.04], [1.4, 1.6], [2.1, 2.4]]).sol()
  G.koB2 = chute('Nova Knocked Out', [[0, 1.75], [0.45, 2.24], [0.85, 2.64], [1.3, 3.1], [2.1, 3.9]]).sol()

  // ── Faucheur (0,45 s) : épaule en avant, poids bas, puis relance ──
  G.tackle = b
    .prendre('Push', 0, 0, { reps: [[0, 1.6], [0.1, 2.05], [0.24, 2.5]] })
    .recentrer(0)
    .puis(b.prendre('Jogging Stumble', 0.72, 1.12, { dur: 0.3 }), 0.12)
    .versDevant(20)
  G.tackle.pencher([[0, [14, 0, 0]], [0.12, [26, 0, 0]], [0.28, [14, 0, 0]], [0.42, [0, 0, 0]]])
  G.tackle.sol()

  // ── Lutte pour la balle : un à-coup (0,7 s, en boucle) ── il tire de tout son poids en arrière, puis se laisse entraîner
  G.tug = b.prendre('Pull Heavy Object', 0, 0, { reps: [[0, 0.1], [0.35, 0.62], [0.7, 1.06]] }).recentrer(0)
  G.tug.pencher([[0, [-6, 0, 0]], [0.32, [-26, 0, 0]], [0.7, [-6, 0, 0]]])
  G.tug.tourner('torso', [[0, [4, 10, 0]], [0.32, [-4, -10, 0]], [0.7, [4, 10, 0]]])
  G.tug.decaler([[0, [0, 0, 0]], [0.32, [0, -0.07, 0]], [0.7, [0, 0, 0]]])
  G.tug.sol()
  // Balle arrachée, ou surprise d'être attrapé : un pas en arrière, déséquilibré, sans avoir été touché
  G.recul = b.prendre('Dodging Back', 0, 0, { reps: [[0, 0.98], [0.2, 1.24], [0.6, 1.8]] }).recentrer(0).sol()

  // ── À bout de souffle (boucle de 1,6 s) : mains sur les genoux ──
  {
    const p = b.tenir('Jogging Stumble', 0.64, 1.6).recentrer(0).versDevant(20)
    p.tourner('chest', [[0, [-2, 0, 0]], [0.6, [4, 0, 0]], [1.6, [-2, 0, 0]]])
    p.planter('footL', 0, 1.7, { y: 0.13, f: 0 }).planter('footR', 0, 1.7, { y: 0.13, f: 0 })
    for (const c of ['L', 'R']) {
      const s = c === 'L' ? 1 : -1
      p.atteindre(`hand${c}`, (i, { P, W }) => P.get(`knee${c}`).clone().add(V(0.02 * s, 0.09, 0.05).applyQuaternion(W.get(`leg${c}`))), () => 1, { pole: (i, { W }) => V(s, -0.2, -0.2).applyQuaternion(W.get('chest')), garder: false })
    }
    G.tired = p.sol()
  }
  return G
}

/**
 * Boucles de l'écran de sélection, une par lanceur : de vraies captures, avec leurs pas. Chaque boucle revient exactement à sa
 * première pose. `lib` : captures communes ; `lancers` : captures entières des lancers. Une feinte est l'élan capté, freiné
 * juste avant le lâcher puis repris à rebours. Les instants où la balle change de place sont dans `SELECT` (launcherClips.ts).
 */
export function selection(lib, lancers) {
  const D = Math.PI / 180
  const S = {}
  // Blaze : lanceur de baseball de trois quarts, jambe levée, bras armé, feinte, retour
  S.blaze = lancers
    .prendre('entier Baseball Pitching', 0, 0, { reps: [[0, 0.02], [0.9, 0.3], [1.5, 0.66], [2.2, 1.0], [2.75, 1.36], [3.15, 1.7], [3.4, 1.77], [3.7, 1.7], [4.5, 1.3], [5.4, 0.7], [6.1, 0.3], [7.0, 0.02]] })
    .recentrer(0)
    .placer({ cap: -48 * D })
  // Vortex : appuis de frisbee, balle passée à gauche devant le ventre, reprise à droite, élan retenu
  S.vortex = lancers
    .prendre('entier Frisbee Throw', 0, 0, { reps: [[0, 0], [0.5, 0.12], [1.2, 0.62], [1.85, 1.07], [2.15, 1.1], [2.9, 0.6], [3.3, 0.55], [4.05, 1.07], [4.35, 1.1], [5.0, 0.62], [5.5, 1.1], [5.75, 1.16], [6.1, 1.0], [6.7, 0.4], [7.2, 0]] })
    .recentrer(0, 0)
  // Spark : balle lancée en l'air et reprise à deux mains (gardien), puis passe de quarterback feintée
  {
    const jongle = lib.prendre('Goalkeeper Catch', 0, 0, { reps: [[0, 1.26], [0.35, 1.2], [0.75, 0.46], [1.05, 0.38], [1.4, 0.46], [2.0, 1.1], [2.5, 1.26], [2.85, 1.2], [3.25, 0.46], [3.55, 0.38], [3.9, 0.46], [4.5, 1.1], [5.0, 1.26]] })
    const passe = lancers.prendre('entier Quarterback Pass', 0, 0, { reps: [[0, 4.05], [0.5, 4.2], [1.0, 4.62], [1.4, 5.02], [1.65, 5.06], [2.0, 4.95], [2.6, 4.4], [3.1, 4.05]] })
    const retour = lib.tenir('Goalkeeper Catch', 1.26, 0.4)
    S.spark = jongle.recentrer(0).puis(passe, 0.35).puis(retour, 0.4)
  }
  // Tank : balle posée et ramassée accroupi, puis élan de gardien retenu
  {
    const pose = lib.prendre('Gathering Objects', 0, 0, { reps: [[0, 0.3], [0.4, 0.55], [1.2, 1.2], [1.7, 1.5]] })
    const reprise = lib.prendre('Gathering Objects', 0, 0, { reps: [[0, 3.0], [0.5, 3.4], [1.0, 3.75], [1.8, 4.4], [2.2, 4.7]] })
    const elan = lancers.prendre('entier Goalie Throw', 0, 0, { reps: [[0, 0.05], [0.6, 0.45], [1.1, 0.76], [1.5, 0.9], [1.75, 0.92], [2.1, 0.88], [2.8, 0.6], [3.4, 0.3], [3.9, 0.05]] })
    S.tank = lancers.tenir('entier Goalie Throw', 0.05, 0.4).recentrer(0).puis(pose, 0.4).puis(reprise, 0.25).puis(elan, 0.4)
  }
  for (const p of Object.values(S)) boucler(p).sol()
  return S
}
/** Dernière image ramenée sur la première (corps, trajet et cap), l'écart réparti sur les `f` dernières secondes. */
function boucler(p, f = 0.6) {
  const n = p.n
  const m = Math.round(f * 60)
  const a = p.poses[0]
  const d = a.body.clone().sub(p.poses[n - 1].body)
  const ecart = new Map([...a.rot].map(([k, q]) => [k, q.clone().multiply(p.poses[n - 1].rot.get(k).clone().invert())]))
  for (let i = n - 1 - m; i < n; i++) {
    const u = (i - (n - 1 - m)) / m
    const w = u * u * (3 - 2 * u)
    p.poses[i].body.addScaledVector(d, w)
    for (const [k, q] of p.poses[i].rot) q.premultiply(ecart.get(k).clone().identity().slerp(ecart.get(k), w))
  }
  return p
}
