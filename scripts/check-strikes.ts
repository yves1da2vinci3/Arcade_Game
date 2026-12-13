/**
 * Vérifie que les quatre coups spéciaux partent, touchent et respectent portée / endurance / recharge.
 * Lancer : node --input-type=module -e "import { createServer } from 'vite'; const s = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }); await s.ssrLoadModule('/scripts/check-strikes.ts'); await s.close()"
 */
import { RULES } from '../src/game/config'
import { BoxingSim } from '../src/game/sim'

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

function fresh() {
  const sim = new BoxingSim(2)
  sim.phase = 'fight'
  const [a, b] = sim.fighters
  a.x = 0
  a.z = 0
  a.facing = 0
  b.x = 0
  b.facing = Math.PI
  sim.setInput(0, 0, 0, false)
  sim.setInput(1, 0, 0, false)
  return { sim, a, b }
}

function untilIdle(sim: BoxingSim, who = 0) {
  for (let i = 0; i < 80; i++) {
    sim.step(1 / 30)
    if (sim.fighters[who].state === 'idle') return
  }
  throw new Error('le coup ne se termine pas')
}

const front = fresh()
front.b.z = 1.45
const words: string[] = []
front.sim.on((e) => {
  if (e.type === 'hit' && e.word) words.push(e.word)
})
const hp0 = front.b.hp
front.sim.action(0, 'frontKick', 'R')
assert(front.a.state === 'strike' && front.a.strike === 'frontKick', 'front kick ne démarre pas')
untilIdle(front.sim)
assert(front.b.hp < hp0, 'front kick ne touche pas')
assert(words.includes('FRONT !'), 'onomatopée front kick absente')

const far = fresh()
far.b.z = 1.7
const hpFar = far.b.hp
far.sim.action(0, 'elbow', 'L')
untilIdle(far.sim)
assert(far.b.hp === hpFar, 'le coude touche trop loin')

const close = fresh()
close.b.z = 1.05
const hpClose = close.b.hp
close.sim.action(0, 'elbow', 'R')
untilIdle(close.sim)
assert(close.b.hp < hpClose, 'le coude ne touche pas au corps à corps')

const tired = fresh()
tired.a.stamina = 5
tired.sim.action(0, 'superman', 'R')
assert(tired.a.state === 'idle', 'superman part sans endurance')

const lock = fresh()
lock.b.z = 1.45
lock.sim.action(0, 'highKick', 'L')
assert(lock.a.strike === 'highKick', 'high kick ne démarre pas')
lock.sim.action(0, 'superman', 'R')
assert(lock.a.strike === 'highKick', 'un second coup annule le high kick')

const dive = fresh()
dive.b.z = 2.7
const z0 = dive.a.z
const hpDive = dive.b.hp
dive.sim.action(0, 'superman', 'R')
untilIdle(dive.sim)
assert(dive.a.z > z0 + 0.8, 'le superman ne s’élance pas')
assert(dive.b.hp < hpDive, 'le superman ne touche pas après l’élan')
assert(dive.b.hp <= RULES.hp - 20, 'le superman ne fait pas assez mal')

console.log('strikes ok')
