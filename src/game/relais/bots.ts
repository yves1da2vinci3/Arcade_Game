/** Équipiers et adversaires automatiques : chacun suit la marche de la section selon son rôle. */
import { R } from './config'
import { dessus } from './terrain'
import { consigne, pret, sec } from './guide'
import { TRAPS, type PadInput } from './types'
import type { RelaisSim, Runner, Solid } from './sim'

const top = (sim: RelaisSim, x: number, y: number): Solid | null => {
  let best: Solid | null = null
  let at = 0
  for (const q of sim.solids) {
    const t = q.kind === 'baquet' && q.top < sim.eau - 0.2 ? -99 : dessus(q, x)
    if (!q.on || x <= q.x0 || x >= q.x1 || t >= y + 0.8 || t <= y - 1.9 || (best && t <= at)) continue
    best = q
    at = t
  }
  return best
}

/** Au bout d'une poulie : pousse dans le sens du mouvement, comme sur une balançoire, jusqu'à atteindre l'autre bord. */
const elan = (p: Runner) => (p.vx > -0.15 ? 1 : -1)

/** Avance vers `to` : saute les vides et les marches, s'arrête si rien n'est à portée. */
function goTo(sim: RelaisSim, p: Runner, to: number, i: PadInput) {
  const d = Math.sign(to - p.x)
  if (Math.abs(to - p.x) < 0.15) return true
  i.x = Math.abs(to - p.x) < 0.5 ? d * 0.45 : d
  if (!p.grounded) {
    // Bord dépassé d'un cheveu : le saut reste permis un instant
    i.jump = p.vy > 0 || (p.coyote > 0 && p.state === 'fall' && !p.jumpHeld)
    return false
  }
  // Mur, porte ou marche juste devant
  const wall = sim.solids.find((q) => q.on && !q.thin && q.top > p.y + R.stepUp && q.bottom < p.y + 1.5 && (d > 0 ? q.x0 - p.x > 0 && q.x0 - p.x < 1 : p.x - q.x1 > 0 && p.x - q.x1 < 1))
  if (wall && wall.top - p.y < 3) {
    if (wall.kind === 'panneau' || wall.kind === 'porte') i.x = 0
    else i.jump = !p.jumpHeld
  }
  // Sur la neige, il freine plus tôt ; en descente, il voit le vide de plus loin
  const slip = p.grounded.glisse ? Math.max(0, p.vx * d) * 0.05 : 0
  if (!top(sim, p.x + d * (0.42 + slip), p.y)) {
    // Vide : atterrissage à portée ?
    const reach = p.role === 'sauteur' ? 4.3 : 3.5
    let ok = false
    for (let k = 0.8; k <= reach; k += 0.2) {
      const q = top(sim, p.x + d * k, p.y)
      if (q && !(q.kind === 'planche' && q.t > R.crumble - 0.55)) ok = true
    }
    // Rebord plus haut, à portée de saut et de mains : tombé sur le pilier du gong, on n'y reste pas
    ok ||= sim.solids.some((q) => q.on && q.kind === 'sol' && q.top > p.y + 0.8 && q.top < p.y + R.ledgeMax - 0.25 && (d > 0 ? q.x0 - p.x > 0 && q.x0 - p.x < 3.2 : p.x - q.x1 > 0 && p.x - q.x1 < 3.2))
    const gust = sim.trap.id === 'vent' && (sim.trap.step === 'warn' || sim.trap.step === 'on') && p.x > sim.sec.trap.gust[0] - 1 && p.x < sim.sec.trap.gust[1]
    const shaky = p.grounded.kind !== 'sol' && p.grounded.kind !== 'pilier' || !!p.grounded.pente
    if (!ok || (gust && !shaky)) i.x = 0
    else i.jump = !p.jumpHeld
  }
  // Bloc qui va se retirer sous les pieds ou à l'arrivée : attendre avant
  return false
}

/** Traverse un portique : la corde de celui qui est planté porte l'autre. Rend vrai une fois de l'autre côté, partenaire compris. */
function portique(sim: RelaisSim, p: Runner, i: PadInput, edge: number, both = true) {
  const m = sim.mate(p)
  const land = edge + 10
  if (sim.lock?.hung === p.idx) i.x = elan(p)
  else if (p.x < edge + 0.3) {
    const first = p.role === 'sauteur'
    if (first || m.x > land - 0.5) {
      if (!first && !both) return true
      if (m.state === 'plant' && m.post && m.post.pulley![0] === edge + 5) {
        i.x = 1
        i.jump = p.grounded ? p.x > edge - 0.5 && !p.jumpHeld : true
      } else goTo(sim, p, edge - 3.4, i)
    } else if (goTo(sim, p, edge - 1.6, i) || p.state === 'plant') i.act = true
  } else if (!p.grounded) i.x = 1
  else if (both && m.x < land - 0.5) {
    if (goTo(sim, p, land + 1.6, i) || p.state === 'plant') i.act = true
  } else return true
  return false
}

/** Franchit un mur : courte échelle pour le Sauteur, qui hisse ensuite l'Ancre. Rend vrai une fois les deux en haut. */
function mur(sim: RelaisSim, p: Runner, i: PadInput, foot: number, y: number, post: number) {
  const m = sim.mate(p)
  if (p.y < y - 0.8) {
    if (p.role === 'sauteur') {
      if (!p.grounded) i.x = 1
      else if (m.state === 'offer') i.x = Math.sign(foot - 0.3 - p.x)
      else if (p.state === 'run') goTo(sim, p, foot - 1.4, i)
    } else if (sim.lock?.hung === p.idx) i.x = 1
    else if (m.y < y - 0.8 && m.state !== 'climb') {
      if (goTo(sim, p, foot, i) || p.state === 'offer') i.act = true
    } else goTo(sim, p, foot + 0.5, i)
    return false
  }
  if (p.role === 'sauteur' && m.y < y - 0.8) {
    hisser(sim, p, i, post)
    return false
  }
  return true
}
function hisser(sim: RelaisSim, p: Runner, i: PadInput, post: number) {
  if (goTo(sim, p, post, i) || p.state === 'plant' || p.state === 'pull') i.act = true
}

/** Pont mobile : l'Ancre à la manivelle, le Sauteur attend en `wait` que le pont soit là, traverse et abaisse le levier. */
function manivelle(sim: RelaisSim, p: Runner, i: PadInput, wait: number) {
  const s = sim.sec
  if (p.role === 'sauteur') {
    if (!sim.leverDown && p.x > wait - 4.3 && p.x < wait + 0.9 && sim.crank < 0.97 && p.grounded && p.grounded.kind === 'sol') goTo(sim, p, wait, i)
    else if (!sim.leverDown && p.x > s.lever! - 1.2) {
      if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
    } else goTo(sim, p, s.end + 1.5, i)
  } else if (sim.leverDown) goTo(sim, p, s.end + 0.8, i)
  else if (goTo(sim, p, s.crank! - 0.5, i) || p.state === 'crank' || Math.abs(p.x - s.crank! + 0.5) < 0.3) i.act = true
}

/** Fin de niveau, décalée de `o` : courte échelle, saut à deux, gong. */
function finale(sim: RelaisSim, p: Runner, i: PadInput, o: number) {
  const m = sim.mate(p)
  const s = sim.sec
  const jumper = p.role === 'sauteur'
  if (p.y < 3 && p.x < 130 + o) {
    if (jumper) {
      if (!p.grounded) i.x = 1
      else if (m.state === 'offer') i.x = Math.sign(s.boosts![0] - 0.3 - p.x)
      else if (p.state === 'run') goTo(sim, p, s.boosts![0] - 1.4, i)
    } else if (sim.lock?.hung === p.idx) i.x = 1
    else if (m.y < 3 && m.state !== 'climb') {
      if (goTo(sim, p, s.boosts![0], i) || p.state === 'offer') i.act = true
    } else goTo(sim, p, s.boosts![0] + 0.5, i)
  } else if (p.x < 131.5 + o) {
    if (jumper && (m.y < 3 || m.x < s.posts[0].x - 2.8)) {
      hisser(sim, p, i, s.posts[0].x)
    } else if (p.grounded && m.grounded && m.x > 136 + o) goTo(sim, p, s.gong! - 2, i) // parti seul : le suivre par le pilier
    else if (p.grounded) {
      if (goTo(sim, p, 130.6 + o - (jumper ? 0 : 0.6), i) || (p.x > 129.5 + o && Math.abs(p.vx) < 0.5)) {
        const ready = m.x > s.sync![0] && m.x < s.sync![1] && !!m.grounded
        i.jump = ready && !p.jumpHeld && p.t > 0.15
      }
    } else i.x = 1
  } else if (!p.grounded) {
    i.x = 1
    i.jump = true
  } else if (jumper) {
    if (goTo(sim, p, s.gong! - 1.1, i) && m.x > 138 + o && m.grounded) i.act = !p.actHeld
  } else goTo(sim, p, s.gong! - 2, i)
  }

/** Deux portes à dalles [avant, porte, après] : l'Ancre ouvre la première, le Sauteur la seconde. */
function portes(sim: RelaisSim, p: Runner, i: PadInput, id: string, a: [number, number, number], b: [number, number, number]) {
  const m = sim.mate(p)
  const mid = (a[2] + b[0]) / 2
  const pass = ([before, door, after]: [number, number, number], open: boolean, holds: boolean) => {
    if (holds ? p.x < door + 0.3 : p.x < door + 0.3 || m.x < door + 0.6) {
      if (holds) goTo(sim, p, m.x > door + 0.3 && open && Math.abs(m.x - after) < 0.7 ? door + 1.6 : before, i)
      else goTo(sim, p, p.x > door + 0.3 || open ? after : door - 1.3, i)
      return false
    }
    return true
  }
  if (p.x < mid - 1.5 && !pass(a, sim.solid(`${id}_1`).open > 0.85, p.role === 'ancre')) return
  if (p.x > mid + 0.5 && !pass(b, sim.solid(`${id}_2`).open > 0.85, p.role === 'sauteur')) return
  goTo(sim, p, p.x < mid + 0.5 ? b[0] : sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
}

/**
 * Traverse une roue : attend un cran à hauteur, saute dessus, s'y tient, et descend sur l'autre bord (`y` : sa hauteur).
 * Rend vrai une fois passé.
 */
function roue(sim: RelaisSim, p: Runner, i: PadInput, n: number, edge: number, land: number, y: number) {
  if (p.x > land + 0.2 && p.y > y - 0.3) return true
  const w = sim.sec.roues![n]
  const on = p.grounded?.kind === 'cran' ? p.grounded : null
  const mid = (q: Solid) => (q.x0 + q.x1) / 2
  if (on) {
    const gap = land - p.x
    const up = p.y - y
    // Assez près et assez haut pour l'autre bord
    if (mid(on) > w.at[0] + 0.3 && up > -0.9 && up < 2.2 && gap < (p.role === 'sauteur' ? 2.6 : 2.2) + Math.max(0, up) * 0.5) {
      i.x = 1
      i.jump = !p.jumpHeld && p.x > on.x1 - 0.7
    } else {
      const d = mid(on) - p.x
      i.x = Math.abs(d) > 0.12 ? Math.sign(d) * Math.min(1, Math.abs(d) * 2) : 0
    }
  } else if (p.grounded) {
    const near = sim.solids.find((q) => q.kind === 'cran' && q.cran![0] === n && mid(q) < w.at[0] - w.r * 0.8 && q.top > p.y - (w.v > 0 ? 1 : 0.4) && q.top < p.y + (w.v > 0 ? 0.1 : 0.9))
    if (p.x < edge - 0.75 || !near) goTo(sim, p, edge - 0.6, i)
    else {
      i.x = 1
      i.jump = !p.jumpHeld
    }
  } else {
    // En l'air : vers l'autre bord s'il est parti pour, sinon au-dessus du cran visé
    const t = sim.solids.filter((q) => q.kind === 'cran' && q.cran![0] === n && q.top < p.y + 0.2).sort((a, b) => Math.abs(mid(a) - p.x) - Math.abs(mid(b) - p.x))[0]
    if (p.x > w.at[0] + 0.3 || !t) i.x = 1
    else i.x = Math.max(-1, Math.min(1, (mid(t) - p.x) * 3))
    i.jump = p.vy > 0
  }
  return false
}

const but = (sim: RelaisSim, p: Runner) => sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8)

/** Marche à suivre des îles (rang dans SECTIONS). */
const ILES: Record<number, (sim: RelaisSim, p: Runner, i: PadInput) => void> = {
  // La spirale
  3: (sim, p, i) => {
    if (p.x < 216 && !pret(sim, p, 206.2, 215)) goTo(sim, p, 205, i)
    else if (p.x > 226 && p.x < 237 && !pret(sim, p, 230.2, 237)) goTo(sim, p, 229, i)
    else goTo(sim, p, sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
  },
  // Les deux portes
  4: (sim, p, i) => portes(sim, p, i, 'dp', [303, 307, 310], [319, 323, 326]),
  // Les balançoires
  5: (sim, p, i) => {
    const m = sim.mate(p)
    if (p.x < 413.9 || m.x < 413.5) return void portique(sim, p, i, 404)
    if (portique(sim, p, i, 424)) goTo(sim, p, sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
  },
  // Le monte-charge
  6: (sim, p, i) => {
    const m = sim.mate(p)
    const s = sim.sec
    const up = (q: Runner) => q.y > 4.4 && q.x > 509.4
    if (p.role === 'sauteur') {
      if (up(p)) m.y < 4.4 ? hisser(sim, p, i, s.posts[0].x) : goTo(sim, p, s.end + 1.6, i)
      else if (p.y > 4.2 || (p.grounded?.rise && sim.crank > 0.97)) goTo(sim, p, 511, i)
      else if (p.grounded?.rise) goTo(sim, p, 507.8, i)
      else if (sim.crank < 0.05) goTo(sim, p, 507.8, i)
      else goTo(sim, p, 505, i)
    } else if (up(p)) goTo(sim, p, s.end + 0.8, i)
    else if (sim.lock?.hung === p.idx) i.x = 1
    else if (up(m) || m.state === 'climb') sim.crank < 0.05 || p.grounded?.rise ? goTo(sim, p, 508.4, i) : goTo(sim, p, 505.4, i)
    else if (p.state === 'crank' || (m.grounded?.rise && Math.abs(m.x - 507.8) < 0.5)) {
      if (p.state === 'crank' || goTo(sim, p, s.crank! - 0.5, i) || Math.abs(p.x - s.crank! + 0.5) < 0.3) i.act = true
    } else goTo(sim, p, s.crank! - 0.5, i)
  },
  // Le mur à deux étages
  7: (sim, p, i) => {
    const s = sim.sec
    const low = Math.min(p.y, sim.mate(p).y)
    if (p.x < 600.5 && p.y < 3) goTo(sim, p, 601.6 + (p.role === 'ancre' ? 0.6 : 0), i)
    else if (low < 3 || p.x < 603.8) mur(sim, p, i, s.boosts![0], 3.8, s.posts[0].x)
    else if (mur(sim, p, i, s.boosts![1], 7.6, s.posts[1].x)) goTo(sim, p, s.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
  },
  // Les deux rives
  8: (sim, p, i) => {
    const m = sim.mate(p)
    const s = sim.sec
    const jumper = p.role === 'sauteur'
    if (p.x < 714 && (jumper || !sim.leverDown)) return void portique(sim, p, i, 704, false)
    if (jumper && !sim.leverDown) {
      if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
    } else if (p.x < 728.2) {
      if (!p.grounded) i.x = 1
      else if (!jumper && sim.crank < 0.97 && p.x < 704.2) goTo(sim, p, 702.6, i)
      else if (m.grounded && m.x > s.sync![1] + 5) goTo(sim, p, s.end, i) // parti seul : le suivre
      else if (goTo(sim, p, 727 - (jumper ? 0 : 0.6), i) || (p.x > 725.9 && Math.abs(p.vx) < 0.5)) {
        const ready = m.x > s.sync![0] && m.x < s.sync![1] && !!m.grounded
        i.jump = ready && !p.jumpHeld && p.t > 0.15
      }
    } else if (!p.grounded) {
      i.x = 1
      i.jump = true
    } else goTo(sim, p, s.end + (jumper ? 1.6 : 0.8), i)
  },
  // ── Neige ──
  9: (sim, p, i) => {
    if (p.x < 833 && !pret(sim, p, 826, 832)) goTo(sim, p, 820.4, i)
    else goTo(sim, p, but(sim, p), i)
  },
  // Le treuil : descendre le Sauteur, puis le remonter
  10: (sim, p, i) => {
    const m = sim.mate(p)
    const s = sim.sec
    if (sim.leverDown) {
      if (p.y < -3) goTo(sim, p, 906, i)
      else if (m.y < -2) {
        if (goTo(sim, p, s.posts[0].x, i) || p.state === 'plant' || p.state === 'pull') {
          i.act = true
          i.y = 1
        }
      } else goTo(sim, p, but(sim, p), i)
    } else if (p.role === 'sauteur') {
      if (p.y < -3) {
        if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
      } else if (sim.lock?.hung === p.idx) i.x = 0
      else if (m.state === 'plant') i.x = 1
      else goTo(sim, p, 902, i)
    } else {
      if (goTo(sim, p, s.posts[0].x, i) || p.state === 'plant') i.act = true
      if (sim.lock?.hung === m.idx) i.y = -1
    }
  },
  11: (sim, p, i) => manivelle(sim, p, i, 1003.3),
  12: (sim, p, i) => {
    if (p.x < 1104.6 && p.x < 1100.6 && p.y < 3) goTo(sim, p, 1101.6 + (p.role === 'ancre' ? 0.6 : 0), i)
    else if (p.x > 1111 || mur(sim, p, i, 1102.9, 3.8, 1106.6)) {
      if (p.x > 1111 && p.x < 1129 && !pret(sim, p, 1125, 1129)) goTo(sim, p, 1124.2, i)
      else goTo(sim, p, but(sim, p), i)
    }
  },
  13: (sim, p, i) => (p.x < 1213 ? goTo(sim, p, 1215, i) : finale(sim, p, i, 1104)),
  // ── Bains ──
  14: (sim, p, i) => void goTo(sim, p, but(sim, p), i),
  15: (sim, p, i) => void goTo(sim, p, but(sim, p), i),
  // La vanne : le Sauteur attend l'eau sur le second radeau, puis abaisse le levier
  16: (sim, p, i) => {
    const m = sim.mate(p)
    const s = sim.sec
    if (p.role === 'sauteur') {
      if (sim.leverDown || p.x < 1514) goTo(sim, p, sim.leverDown ? but(sim, p) : 1516.5, i)
      else if (p.x > 1519.2) {
        if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
      } else goTo(sim, p, sim.crank > 0.97 ? 1521 : 1516.5, i)
    } else if (sim.leverDown) goTo(sim, p, but(sim, p), i)
    else if (p.state === 'crank' || (m.x > 1515.4 && m.grounded)) {
      if (p.state === 'crank' || goTo(sim, p, s.crank! - 0.5, i) || Math.abs(p.x - s.crank! + 0.5) < 0.3) i.act = true
    } else goTo(sim, p, s.crank! - 0.5, i)
  },
  17: (sim, p, i) => portes(sim, p, i, 'bj', [1603, 1607, 1610], [1622.4, 1626.4, 1629.4]),
  18: (sim, p, i) => (p.x < 1711.6 ? goTo(sim, p, 1714, i) : finale(sim, p, i, 1604)),
  // ── Canyon ──
  19: (sim, p, i) => {
    if (p.x > 1817 && p.x < 1820.7 && !sec(sim, 0, 1.4)) goTo(sim, p, 1817, i)
    else goTo(sim, p, but(sim, p), i)
  },
  20: (sim, p, i) => {
    const s = sim.sec
    if (p.role === 'ancre' && !sim.leverDown) {
      if (goTo(sim, p, s.crank! - 0.5, i) || p.state === 'crank' || Math.abs(p.x - s.crank! + 0.5) < 0.3) i.act = true
    } else if (roue(sim, p, i, 0, 1904, 1913.3, 0)) {
      if (sim.leverDown) goTo(sim, p, but(sim, p), i)
      else if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
    }
  },
  21: (sim, p, i) => {
    if (p.x < 2012.6) roue(sim, p, i, 0, 2003, 2012.3, 0)
    else if (roue(sim, p, i, 1, 2016, 2025.2, 0)) goTo(sim, p, but(sim, p), i)
  },
  22: (sim, p, i) => {
    const m = sim.mate(p)
    if (p.x < 2113.9 || m.x < 2113.5) {
      // Élan pris seulement si la cascade laisse le temps de passer
      if (p.state === 'run' && p.x < 2103 && m.state === 'plant' && !sec(sim, 0, 2.4)) goTo(sim, p, 2100.6, i)
      else portique(sim, p, i, 2104)
    } else goTo(sim, p, but(sim, p), i)
  },
  23: (sim, p, i) => {
    if (p.x < 2209.4) goTo(sim, p, 2211, i)
    else if (p.y > 3 && p.x > 2222) finale(sim, p, i, 2104)
    else roue(sim, p, i, 0, 2213, 2222, 3.8)
  },
  // Salle d'essai
  24: (sim, p, i) => {
    const s = sim.sec
    if (!sim.echange) mur(sim, p, i, s.boosts![0], 3.8, s.posts[0].x)
    else if (mur(sim, p, i, s.boosts![1], 7.6, s.posts[1].x)) goTo(sim, p, but(sim, p), i)
  },
}

export function botInput(sim: RelaisSim, p: Runner): PadInput {
  const i: PadInput = { x: 0, y: 0, jump: false, act: false }
  if (!sim.joue) return i
  const m = sim.mate(p)
  const s = sim.sec
  const jumper = p.role === 'sauteur'
  if (p.state === 'climb' || p.state === 'attrape') return i
  if (p.state === 'boosted') {
    // Un bot sur deux réussit l'envol haut
    i.jump = p.idx % 2 === 0 && p.t > R.boostStep + 0.1 && !p.jumpHeld
    return i
  }
  if (p.state === 'tug') {
    i.act = p.t > 0.18
    return i
  }
  const held = sim.lock?.hung === p.idx
  // Treuil : la descente du Sauteur est voulue
  if (sim.section === 10 && !sim.leverDown && sim.lock) {
    ILES[10](sim, p, i)
    return i
  }
  // Partenaire pendu sous le bord : le remonter
  const mateHangs = sim.lock?.holder === p.idx && !sim.lock.pulley
  if (mateHangs && (p.state === 'plant' || p.state === 'pull')) {
    i.act = true
    i.y = p.post?.treuil ? 1 : 0
    return i
  }
  if (held && !sim.lock!.pulley) {
    i.x = Math.sign(sim.lock!.pivot[0] - p.x)
    return i
  }
  if (sim.section === 0) manivelle(sim, p, i, 15.3)
  else if (sim.section === 1) {
    const [p1, p2] = s.plates!
    const door = sim.solid('porte').x1
    if (held) {
      i.x = elan(p)
      return i
    }
    if (jumper) {
      if (p.x < door) goTo(sim, p, sim.solid('porte').open > 0.85 ? p2 : door - 1.2, i)
      else if (m.x < door + 0.3 && p.x < 63) goTo(sim, p, p2, i)
      else if (p.x < 66.3) {
        // Portique : élan et saut une fois l'Ancre plantée
        if (m.state === 'plant' && m.post) {
          i.x = 1
          i.jump = p.grounded ? p.x > 65.5 && !p.jumpHeld : true
        } else goTo(sim, p, 62.6, i)
      } else if (!p.grounded) i.x = 1
      else if (m.x < 75.5) {
        if (goTo(sim, p, s.posts[1].x, i) || p.state === 'plant') i.act = true
      } else goTo(sim, p, s.end + 1.5, i)
    } else if (p.x < door) goTo(sim, p, m.x > door + 0.3 && sim.solid('porte').open > 0.85 && Math.abs(m.x - p2) < 0.7 ? 60 : p1, i)
    else if (p.x < 66.3) {
      if (m.x < 75.5 || !m.grounded) {
        if (goTo(sim, p, s.posts[0].x, i) || p.state === 'plant') i.act = true
      } else if (m.state === 'plant' && m.post) {
        i.x = 1
        i.jump = p.grounded ? p.x > 65.5 && !p.jumpHeld : true
      }
    } else if (!p.grounded) i.x = 1
    else goTo(sim, p, s.end + 0.8, i)
  } else if (sim.section === 2) {
    if (p.x < 109) {
      // L'Ancre laisse repousser les planches
      const clear = jumper || (m.x > 108.5 && sim.solids.every((q) => q.kind !== 'planche' || q.on || q.x0 > p.x + 5)) || p.x > 97.2
      if (clear) goTo(sim, p, 111, i)
      else goTo(sim, p, 96, i)
    } else finale(sim, p, i, 0)
  } else ILES[sim.section](sim, p, i)
  return i
}

/** Joueur qui ne fait que suivre les consignes du guide, pour les essais. */
export function suivre(sim: RelaisSim, p: Runner): PadInput {
  const i: PadInput = { x: 0, y: 0, jump: false, act: false }
  const c = consigne(sim, p)
  if (!c) return i
  if (c.roue) {
    roue(sim, p, i, ...c.roue)
    return i
  }
  if (c.joyY) i.y = c.joyY
  const near = c.x === undefined || Math.abs(p.x - c.x) < 0.3 || (c.bouton === 'act' && Math.abs(p.x - c.x) < 0.9)
  const busy = p.state !== 'run' && p.state !== 'jump' && p.state !== 'fall'
  if (c.bord) {
    i.x = 1
    i.jump = p.grounded ? p.x > c.bord - 0.5 && !p.jumpHeld : true
    return i
  }
  if (!busy && c.x !== undefined && !(c.bouton === 'act' && near)) goTo(sim, p, c.x, i)
  if (near && c.joy) i.x = c.joy
  if (c.bouton === 'act' && (near || busy)) i.act = c.tenir ? true : !p.actHeld
  if (c.bouton === 'jump' && near) i.jump = !p.jumpHeld
  return i
}

/** Piège d'une équipe de bots : tiré au sort, lâché quand l'équipe en piste approche. */
export function botTrap(sim: RelaisSim, seed: number) {
  if (sim.phase === 'SABOTAGE_WINDOW' && !sim.trap.id && sim.phaseT > 1.6) sim.pickTrap(TRAPS[(seed + sim.turn * 2 + (sim.teamTurn === 'A' ? 1 : 0)) % 3])
  if (sim.phase !== 'ACTING' || sim.trap.step !== 'ready' || !sim.trap.id) return
  const t = sim.sec.trap
  const at = sim.trap.id === 'vent' ? t.gust[0] : sim.solid(sim.trap.id === 'bloc' ? t.block : t.panel).x0
  if (sim.duo[0].x > at - 3.5) sim.fireTrap()
}
