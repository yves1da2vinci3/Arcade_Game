/**
 * Les trois captures de Chat & Souris, à deux corps sur une même horloge (t = 0 : la capture est décidée).
 * Repère de la scène : la Souris part de l'origine vers +z ; le Chat est derrière elle (ou devant, pour la prise de face).
 */
import { V, creneau, doux } from './montage.mjs'

/** Point du corps de l'autre, dans le repère de repos d'un de ses os. */
export const prise = (autre, os, at) => (i) => {
  const { W, P } = autre.fk(Math.min(i, autre.n - 1))
  return P.get(os).clone().add(V(...at).applyQuaternion(W.get(os)))
}
const JAMBES = ['legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR']

/** Les deux mains (ou une) sur le corps de l'autre, coudes vers l'extérieur. */
function tenirCorps(qui, autre, prises, [a, c, d, e], coude = [1, 0, -0.2]) {
  const w = (t) => creneau(t, a, c, d, e)
  for (const [main, os, at] of prises) {
    qui.tenues = [...(qui.tenues ?? []), { main, os, at, w: [a, c, d, e] }]
    const s = main === 'handL' ? 1 : -1
    qui.atteindre(main, prise(autre, os, at), w, { pole: (i, { W }) => V(coude[0] * s, coude[1], coude[2]).applyQuaternion(W.get('chest')), garder: false })
  }
}

/** Plaquage : la Souris part en avant et tombe à plat ventre, le Chat plonge, lui ceinture les hanches et tombe avec elle. */
export function plaquage(b) {
  const D = 3.5
  const souris = b.prendre('Fall Flat', 0, 0, { reps: [[0, 0.22], [0.72, 0.98], [1.15, 1.42], [1.9, 2.1], [D, 2.52]] }).recentrer(0)
  // Le Chat lui tient les jambes : elles ne remontent pas après l'impact
  const plat = b.prendre('Fall Flat', 0, 0, { reps: [[0, 2.2], [1.2, 2.3], [D, 2.52]] })
  souris.fondre(plat, (t) => doux(t, 0.55, 0.85), JAMBES)
  // Jambes allongées au sol et rapprochées : le Chat tombe dessus, puis se relève à côté, sans passer au travers
  for (const c of ['L', 'R']) {
    const cote = c === 'L' ? 1 : -1
    souris.atteindre(
      `foot${c}`,
      (i, { P }) => {
        const h = P.get('legL').clone().add(P.get('legR')).multiplyScalar(0.5)
        const p = P.get(`leg${c}`)
        const long = p.distanceTo(P.get(`knee${c}`)) + P.get(`knee${c}`).distanceTo(P.get(`foot${c}`))
        const cap = souris.cap(i)
        const bas = 0.1
        const loin = Math.sqrt(Math.max(0.01, (long * 0.985) ** 2 - (p.y - bas) ** 2))
        return V(h.x, bas, h.z).add(V(0.1 * cote, 0, -loin).applyAxisAngle(V(0, 1, 0), cap))
      },
      (t) => doux(t, 0.46, 0.74),
      { garder: false },
    )
  }
  // Plongeon de la roulade, réception à plat de la chute, puis il se relève à côté d'elle, poing levé
  const plonge = b.prendre('Quick Roll To Run', 0.12, 0.56, { dur: 0.46 }).recentrer(0)
  const chat = plonge
    .puis(b.prendre('Fall Flat', 0, 0, { reps: [[0, 0.9], [0.3, 1.02], [0.85, 1.86], [1.35, 1.95]] }), 0.2)
    .puis(b.prendre('Climb Jumping Down', 2.2, 2.6, { dur: 1 }), 0.6)
    .puis(b.prendre('Jumping Down', 1.92, 2.45, { dur: 0.62 }), 0.25)
    .puis(b.prendre('Victory Idle', 0.3, 1.5), 0.25)
    .etendre(D)
  chat.suivre(souris, [[0, [0.12, -1.02]], [0.2, [0.2, -0.79]], [0.45, [0.2, -0.67]], [0.75, [0.18, -0.68]], [1.1, [0.17, -0.66]], [1.75, [0.6, -0.56]], [2.2, [0.64, -0.5]], [D, [0.64, -0.5]]])
  // Il retombe sur les jambes de la Souris, pas au sol
  chat.hauteur([[0, 0.66], [0.22, 0.74], [0.42, 0.66], [0.62, 0.5], [0.78, 0.38], [0.95, 0.33], [1.2, 0.3], [D, 0.3]], (t) => creneau(t, 0.1, 0.3, 1.15, 1.6))
  // La tête passe du côté de la hanche
  chat.tourner('torso', [[0, [0, 0, 0]], [0.2, [0, 0, -14]], [1.2, [0, 0, -14]], [1.6, [0, 0, 0]]])
  tenirCorps(chat, souris, [['handL', 'legL', [0.1, -0.17, 0.05]], ['handR', 'legR', [-0.1, -0.15, 0.05]]], [0.02, 0.2, 1.1, 1.45])
  chat.sol()
  souris.sol()
  return { souris, chat, D }
}

/** Mains posées sur les genoux, à bout de souffle : buste qui monte et descend. */
function souffler(qui, w) {
  for (const c of ['L', 'R']) {
    const s = c === 'L' ? 1 : -1
    qui.atteindre(`hand${c}`, (i, { P, W }) => P.get(`knee${c}`).clone().add(V(0.02 * s, 0.09, 0.05).applyQuaternion(W.get(`leg${c}`))), w, { pole: (i, { W: Q }) => V(s, -0.2, -0.2).applyQuaternion(Q.get('chest')), garder: false })
  }
}
const respirer = (D, t0, amp = 3) => {
  const k = [[0, [0, 0, 0]], [t0, [0, 0, 0]]]
  for (let t = t0 + 0.32, s = 1; t < D; t += 0.32, s = -s) k.push([t, [amp * s, 0, 0]])
  return k
}

/** Ceinturage : le Chat l'attrape à la taille en courant, freine en se penchant en arrière ; elle tire, cède, reprend son souffle. */
export function ceinture(b) {
  const D = 3.5
  // Elle trébuche sous la prise, puis pousse sur ses jambes pour s'arracher, puis se plie, mains sur les genoux
  const souris = b
    .prendre('Jogging Stumble', 0.36, 0.92, { dur: 0.6 })
    .recentrer(0)
    .puis(b.prendre('Push', 0, 0, { reps: [[0, 1.8], [0.5, 2.5], [1.0, 3.2], [1.35, 3.5]] }).etirer(0.35), 0.25)
    .puis(b.prendre('Jogging Stumble', 0.6, 0.68, { dur: 1.7 }), 0.45)
    .etendre(D)
    .versDevant()
  // Il la retient : le buste part en avant, puis elle est ramenée en arrière par à-coups
  souris.pencher( [[0, [0, 0, 0]], [0.45, [8, 0, 0]], [0.75, [-9, 6, 0]], [1.05, [6, -6, 0]], [1.35, [-6, 5, 0]], [1.8, [0, 0, 0]]])
  souris.tourner('torso', [[0, [0, 0, 0]], [0.7, [-6, 12, 0]], [1.05, [4, -12, 0]], [1.4, [-4, 8, 0]], [1.8, [0, 0, 0]], [2.2, [6, 0, 0]]])
  souris.tourner('chest', respirer(D, 2.1))
  const chat = b
    .prendre('Running To Turn', 0.36, 0.78, { dur: 0.45 })
    .recentrer(0, 0.6)
    .puis(b.prendre('Pull Heavy Object', 0, 0, { reps: [[0, 0.1], [0.5, 0.65], [0.85, 0.95], [1.2, 0.6], [1.5, 0.75]] }), 0.25)
    .puis(b.prendre('Victory Idle', 0.2, 1.7), 0.35)
    .etendre(D)
  chat.suivre(souris, [[0, [0.05, -0.82]], [0.2, [0.05, -0.46]], [0.45, [0.05, -0.37]], [1.6, [0.05, -0.38]], [2.2, [0.2, -0.56]], [D, [0.2, -0.58]]])
  // Appui bas, poids en arrière, tête du côté gauche de la Souris
  chat.pencher( [[0, [10, 0, 0]], [0.25, [4, 0, 0]], [0.6, [-14, 0, 0]], [0.95, [-6, 0, 0]], [1.3, [-14, 0, 0]], [1.8, [0, 0, 0]]])
  chat.tourner('torso', [[0, [10, 0, 0]], [0.3, [14, 0, -8]], [1.4, [12, 0, -10]], [1.9, [0, 0, 0]]])
  chat.tourner('head', [[0, [0, 0, 0]], [0.4, [0, 0, -8]], [1.4, [0, 0, -8]], [1.9, [0, 0, 0]]])
  tenirCorps(chat, souris, [['handL', 'torso', [-0.1, -0.02, 0.19]], ['handR', 'torso', [0.09, 0.04, 0.2]]], [0.02, 0.18, 1.6, 1.95], [1, -0.15, 0.1])
  // Ses mains tirent sur les bras qui la serrent
  tenirCorps(souris, chat, [['handL', 'elL', [0.03, -0.1, 0.05]], ['handR', 'elR', [-0.03, -0.1, 0.05]]], [0.35, 0.6, 1.45, 1.75])
  // Pieds posés à plat dès qu'elle cède
  souris.planter('footL', 2, D, { y: 0.13, f: 0.35 }).planter('footR', 2, D, { y: 0.13, f: 0.35 })
  souffler(souris, (t) => doux(t, 1.8, 2.3))
  chat.sol()
  souris.sol()
  return { souris, chat, D }
}

/**
 * De face : elle lui rentre dedans en freinant, il la reçoit contre lui, recule de deux pas et la tient par le haut des bras ; elle le
 * repousse à la taille, puis cède. Le Chat est en +z et regarde vers elle (-z).
 */
export function face(b) {
  const D = 3.5
  const souris = b
    .prendre('Running To Turn', 0.3, 0.72, { dur: 0.42 })
    .recentrer(0, 0.35)
    .etirer(0.75, 0.1)
    .puis(b.prendre('Pull Heavy Object', 0, 0, { reps: [[0, 0.15], [0.5, 0.65], [0.95, 1.0], [1.35, 0.7]] }), 0.22)
    .puis(b.prendre('Jogging Stumble', 0.6, 0.68, { dur: 1.8 }), 0.45)
    .etendre(D)
  souris.versDevant(20)
  souris.tourner('chest', respirer(D, 2.1))
  const chat = b
    .prendre('Running Backward', 0.1, 0.62, { dur: 0.6 })
    .recentrer(0)
    .puis(b.prendre('Push', 0, 0, { reps: [[0, 1.5], [0.6, 2.1], [1.2, 2.6]] }).etirer(0.2), 0.25)
    .puis(b.prendre('Victory Idle', 0.2, 1.7), 0.35)
    .etendre(D)
  chat.placer({ cap: Math.PI })
  // Il résiste, le poids en arrière, les bustes épaule contre épaule
  chat.pencher( [[0, [0, 0, 0]], [0.3, [4, 0, 0]], [0.6, [22, 0, 0]], [0.95, [30, 6, 0]], [1.35, [22, -4, 0]], [1.8, [0, 0, 0]]])
  souris.pencher( [[0, [-6, 0, 0]], [0.3, [-4, 0, 0]], [0.7, [-16, -6, 0]], [1.0, [-8, 5, 0]], [1.35, [-14, -3, 0]], [1.8, [0, 0, 0]]])
  souris.tourner('head', [[0, [0, 0, 0]], [0.5, [-14, 10, 0]], [1.4, [-10, -10, 0]], [1.8, [0, 0, 0]]])
  chat.suivre(souris, [[0, [0, 0.95]], [0.2, [0.1, 0.55]], [0.45, [0.17, 0.47]], [1.5, [0.17, 0.5]], [2.1, [0.22, 0.76]], [D, [0.22, 0.8]]])
  tenirCorps(chat, souris, [['handL', 'shR', [-0.08, -0.13, 0.03]], ['handR', 'shL', [0.08, -0.13, 0.03]]], [0.02, 0.18, 1.5, 1.85], [1, -0.6, 0])
  tenirCorps(souris, chat, [['handL', 'torso', [-0.12, 0.03, 0.09]], ['handR', 'torso', [0.12, 0.03, 0.09]]], [0.05, 0.25, 1.4, 1.75], [1, -0.6, 0])
  // Pieds posés à plat dès qu'elle cède
  souris.planter('footL', 2, D, { y: 0.13, f: 0.35 }).planter('footR', 2, D, { y: 0.13, f: 0.35 })
  souffler(souris, (t) => doux(t, 1.8, 2.3))
  chat.sol()
  souris.sol()
  return { souris, chat, D }
}
