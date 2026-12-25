/** Les bots jouent des parties entières sans affichage : chaque section doit se finir, avec chaque piège et chaque répartition. */
import { botInput, botTrap } from '../src/game/relais/bots'
import { R } from '../src/game/relais/config'
import { NIVEAUX, SECTIONS } from '../src/game/relais/level'
import { RelaisSim } from '../src/game/relais/sim'
import type { RelaisSpec } from '../src/game/relais/types'

const spec = (n: number): RelaisSpec => ({ name: `J${n}`, color: '#fff', char: 'blaze', team: n < 2 ? 'A' : 'B', bot: true })
let bad = 0
const verbose = process.env.V
const only = process.env.S
const order = only ? [Number(only) - 1] : NIVEAUX[9]
for (const [n, l] of Object.entries(NIVEAUX)) if (l.length !== Number(n) || l.length % 2 === 0 || l.length < 5 || l.length > 9 || l[l.length - 1] !== 2 || new Set(l).size !== l.length) throw new Error(`niveau ${n} mal formé`)
for (const seed of [0, 1, 2])
  for (const fps of (process.env.FPS ?? '60,37').split(',').map(Number)) {
    const sim = new RelaisSim([0, 1, 2, 3].map(spec), { order })
    let still = 0
    let stretch = 0
    let n = 0
    sim.on((e) => verbose && e.type !== 'land' && e.type !== 'jump' && console.log(sim.clock.toFixed(2), JSON.stringify(e)))
    while (sim.phase !== 'OVER' && n++ < fps * 1800) {
      botTrap(sim, seed)
      for (const p of sim.duo) sim.setInput(p.idx, botInput(sim, p))
      sim.step(1 / fps)
      if (verbose && sim.phase === 'ACTING' && n % 20 === 0) console.log(sim.clock.toFixed(1), sim.duo.map((p) => `${p.role[0]} ${p.state} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' | '))
      const k = sim.lock
      if (k) {
        const [h, p] = [sim.players[k.holder], sim.players[k.hung]]
        stretch = Math.max(stretch, Math.hypot(h.x - k.pivot[0], h.y + R.waist - k.pivot[1]) + Math.hypot(p.x - k.pivot[0], p.y + R.waist - k.pivot[1]) - k.len)
      }
      for (const p of sim.duo) {
        for (const q of sim.solids) if (q.on && !q.thin && p.state !== 'climb' && p.x + 0.2 > q.x0 && p.x - 0.2 < q.x1 && p.y < q.top - 0.1 && p.y + 1.6 > q.bottom) still++
        if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) throw new Error('position perdue')
      }
    }
    const ko = sim.results.filter((r) => !r.done).length + (sim.results.length === order.length * 2 ? 0 : 1) + (stretch > 0.25 ? 1 : 0) + (still > 3 ? 1 : 0)
    bad += ko
    console.log(`piège ${seed}, ${fps} i/s : ${ko ? 'ÉCHEC' : 'ok'} · corde +${stretch.toFixed(2)} m · dans un mur ${still}`)
    for (const r of sim.results) console.log(`   S${SECTIONS[r.section].n}${r.team} ${r.done ? 'fini' : 'PAS FINI'} ${r.raw.toFixed(1)} s, ${r.orbs} orbes, ${r.falls} chutes → ${r.time.toFixed(1)}`)
  }
if (bad) process.exitCode = 1
