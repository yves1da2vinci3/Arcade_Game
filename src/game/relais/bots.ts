/** Équipiers et adversaires automatiques : chacun suit la marche de la section selon son rôle. */
import { R } from './config'
import { TRAPS, type PadInput } from './types'
import type { RelaisSim, Runner, Solid } from './sim'

const top = (sim: RelaisSim, x: number, y: number): Solid | null => {
  let best: Solid | null = null
  for (const q of sim.solids) if (q.on && x > q.x0 && x < q.x1 && q.top < y + 0.6 && q.top > y - 1.6 && (!best || q.top > best.top)) best = q
  return best
}

/** Avance vers `to` : saute les vides et les marches, s'arrête si rien n'est à portée. */
function goTo(sim: RelaisSim, p: Runner, to: number, i: PadInput) {
  const d = Math.sign(to - p.x)
  if (Math.abs(to - p.x) < 0.15) return true
  i.x = Math.abs(to - p.x) < 0.5 ? d * 0.45 : d
  if (!p.grounded) {
    i.jump = p.vy > 0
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
      i.x = 1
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
  } else {
    if (p.x < 109) {
      // L'Ancre laisse repousser les planches
      const clear = jumper || (m.x > 108.5 && sim.solids.every((q) => q.kind !== 'planche' || q.on || q.x0 > p.x + 5)) || p.x > 97.2
      if (clear) goTo(sim, p, 111, i)
      else goTo(sim, p, 96, i)
    } else if (p.y < 3) {
      if (jumper) {
        if (!p.grounded) i.x = 1
        else if (m.state === 'offer') {
          if (goTo(sim, p, s.boost! - 0.7, i) || Math.abs(p.x - s.boost! + 0.7) < 0.3) i.jump = !p.jumpHeld
        } else if (p.state === 'run') goTo(sim, p, s.boost! - 1.4, i)
      } else if (held) i.x = 1
      else if (m.y < 3 && m.state !== 'climb') {
        if (goTo(sim, p, s.boost!, i) || p.state === 'offer') i.act = true
      } else goTo(sim, p, s.boost! + 0.5, i)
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
  }
  return i
}

/** Piège d'une équipe de bots : tiré au sort, lâché quand l'équipe en piste approche. */
export function botTrap(sim: RelaisSim, seed: number) {
  if (sim.phase === 'SABOTAGE_WINDOW' && !sim.trap.id && sim.phaseT > 1.6) sim.pickTrap(TRAPS[(seed + sim.section * 2 + (sim.teamTurn === 'A' ? 1 : 0)) % 3])
  if (sim.phase !== 'ACTING' || sim.trap.step !== 'ready' || !sim.trap.id) return
  const t = sim.sec.trap
  const at = sim.trap.id === 'vent' ? t.gust[0] : sim.solid(sim.trap.id === 'bloc' ? t.block : t.panel).x0
  if (sim.duo[0].x > at - 3.5) sim.fireTrap()
}
