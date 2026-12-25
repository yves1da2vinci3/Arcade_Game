/** Équipiers et adversaires automatiques : chacun suit la marche de la section selon son rôle. */
import { R } from './config'
import { TRAPS, type PadInput } from './types'
import type { RelaisSim, Runner, Solid } from './sim'

const top = (sim: RelaisSim, x: number, y: number): Solid | null => {
  let best: Solid | null = null
  for (const q of sim.solids) if (q.on && x > q.x0 && x < q.x1 && q.top < y + 0.8 && q.top > y - 1.6 && (!best || q.top > best.top)) best = q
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
  if (!top(sim, p.x + d * 0.42, p.y)) {
    // Vide : atterrissage à portée ?
    const reach = p.role === 'sauteur' ? 4.3 : 3.5
    let ok = false
    for (let k = 0.8; k <= reach; k += 0.2) {
      const q = top(sim, p.x + d * k, p.y)
      if (q && !(q.kind === 'planche' && q.t > R.crumble - 0.55)) ok = true
    }
    const gust = sim.trap.id === 'vent' && (sim.trap.step === 'warn' || sim.trap.step === 'on') && p.x > sim.sec.trap.gust[0] - 1 && p.x < sim.sec.trap.gust[1]
    const shaky = p.grounded.kind === 'planche' || p.grounded.kind === 'pont'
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
      else if (m.state === 'offer') {
        if (goTo(sim, p, foot - 0.7, i) || Math.abs(p.x - foot + 0.7) < 0.3) i.jump = !p.jumpHeld
      } else if (p.state === 'run') goTo(sim, p, foot - 1.4, i)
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
  if (goTo(sim, p, post, i) || p.state === 'plant' || p.state === 'pull') {
    i.act = true
    i.jump = p.state === 'plant' || p.state === 'pull'
  }
}
/** Attend que les planches de [a, b] aient repoussé avant de s'y lancer. */
const pret = (sim: RelaisSim, p: Runner, a: number, b: number) => p.role === 'sauteur' || p.x > a || (sim.mate(p).x > b && sim.solids.every((q) => q.kind !== 'planche' || q.x0 < a - 1 || q.x0 > b || q.on))

/** Marche à suivre des îles (rang dans SECTIONS). */
const ILES: Record<number, (sim: RelaisSim, p: Runner, i: PadInput) => void> = {
  // La spirale
  3: (sim, p, i) => {
    if (p.x < 216 && !pret(sim, p, 206.2, 215)) goTo(sim, p, 205, i)
    else if (p.x > 226 && p.x < 237 && !pret(sim, p, 230.2, 237)) goTo(sim, p, 229, i)
    else goTo(sim, p, sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
  },
  // Les deux portes : l'Ancre ouvre la première, le Sauteur la seconde
  4: (sim, p, i) => {
    const m = sim.mate(p)
    const pass = (door: number, before: number, after: number, holds: boolean) => {
      const open = sim.solid(door === 307 ? 'dp_1' : 'dp_2').open > 0.85
      if (holds ? p.x < door + 0.3 : p.x < door + 0.3 || m.x < door + 0.6) {
        if (holds) goTo(sim, p, m.x > door + 0.3 && open && Math.abs(m.x - after) < 0.7 ? door + 1.6 : before, i)
        else goTo(sim, p, p.x > door + 0.3 || open ? after : door - 1.3, i)
        return false
      }
      return true
    }
    if (p.x < 313 && !pass(307, 303, 310, p.role === 'ancre')) return
    if (p.x > 315 && !pass(323, 319, 326, p.role === 'sauteur')) return
    goTo(sim, p, p.x < 315 ? 319 : sim.sec.end + (p.role === 'sauteur' ? 1.6 : 0.8), i)
  },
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
    if (p.x < 714 && (jumper || (!sim.leverDown && !sim.lock))) return void portique(sim, p, i, 704, false)
    if (jumper && !sim.leverDown) {
      if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
    } else if (p.x < 728.2) {
      if (!p.grounded) i.x = 1
      else if (!jumper && sim.crank < 0.97 && p.x < 704.2) goTo(sim, p, 702.6, i)
      else if (goTo(sim, p, 727 - (jumper ? 0 : 0.6), i) || (p.x > 725.9 && Math.abs(p.vx) < 0.5)) {
        const ready = m.x > s.sync![0] && m.x < s.sync![1] && !!m.grounded
        i.jump = ready && !p.jumpHeld && p.t > 0.15
      }
    } else if (!p.grounded) {
      i.x = 1
      i.jump = true
    } else goTo(sim, p, s.end + (jumper ? 1.6 : 0.8), i)
  },
}

export function botInput(sim: RelaisSim, p: Runner): PadInput {
  const i: PadInput = { x: 0, y: 0, jump: false, act: false }
  if (sim.phase !== 'ACTING') return i
  const m = sim.mate(p)
  const s = sim.sec
  const jumper = p.role === 'sauteur'
  if (p.state === 'climb') return i
  if (p.state === 'tug') {
    i.act = p.t > 0.18
    return i
  }
  const held = sim.lock?.hung === p.idx
  // Partenaire pendu sous le bord : le remonter
  const mateHangs = sim.lock?.holder === p.idx && !sim.lock.pulley
  if (mateHangs && (p.state === 'plant' || p.state === 'pull')) {
    i.act = i.jump = true
    return i
  }
  if (held && !sim.lock!.pulley) {
    i.x = Math.sign(sim.lock!.pivot[0] - p.x)
    return i
  }
  if (sim.section === 0) {
    if (jumper) {
      if (!sim.leverDown && p.x > 11 && p.x < 16.2 && sim.crank < 0.97 && p.grounded && p.grounded.kind === 'sol') goTo(sim, p, 15.3, i)
      else if (!sim.leverDown && p.x > s.lever! - 1.2) {
        if (goTo(sim, p, s.lever! - 0.5, i) || p.state === 'lever') i.act = !p.actHeld
      } else goTo(sim, p, s.end + 1.5, i)
    } else if (sim.leverDown) goTo(sim, p, s.end + 0.8, i)
    else if (goTo(sim, p, s.crank! - 0.5, i) || p.state === 'crank' || Math.abs(p.x - s.crank! + 0.5) < 0.3) i.act = true
  } else if (sim.section === 1) {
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
    } else if (p.y < 3) {
      if (jumper) {
        if (!p.grounded) i.x = 1
        else if (m.state === 'offer') {
          if (goTo(sim, p, s.boosts![0] - 0.7, i) || Math.abs(p.x - s.boosts![0] + 0.7) < 0.3) i.jump = !p.jumpHeld
        } else if (p.state === 'run') goTo(sim, p, s.boosts![0] - 1.4, i)
      } else if (held) i.x = 1
      else if (m.y < 3 && m.state !== 'climb') {
        if (goTo(sim, p, s.boosts![0], i) || p.state === 'offer') i.act = true
      } else goTo(sim, p, s.boosts![0] + 0.5, i)
    } else if (p.x < 131.5) {
      if (jumper && m.y < 3) {
        if (goTo(sim, p, s.posts[0].x, i) || p.state === 'plant' || p.state === 'pull') {
          i.act = true
          i.jump = p.state === 'plant' || p.state === 'pull'
        }
      } else if (p.grounded) {
        if (goTo(sim, p, 130.6 - (jumper ? 0 : 0.6), i) || (p.x > 129.5 && Math.abs(p.vx) < 0.5)) {
          const ready = m.x > s.sync![0] && m.x < s.sync![1] && !!m.grounded
          i.jump = ready && !p.jumpHeld && p.t > 0.15
        }
      } else i.x = 1
    } else if (!p.grounded) {
      i.x = 1
      i.jump = true
    } else if (jumper) {
      if (goTo(sim, p, s.gong! - 0.75, i) && m.x > 138 && m.grounded) i.act = !p.actHeld
    } else goTo(sim, p, s.gong! - 2, i)
  } else ILES[sim.section](sim, p, i)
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
