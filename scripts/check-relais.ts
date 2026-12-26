/** Les bots jouent des parties entières sans affichage : chaque section doit se finir, avec chaque piège et chaque répartition. */
import { botInput, botTrap, suivre } from '../src/game/relais/bots'
import { changerEquipe, choisir, repartir, verrouiller } from '../src/game/relais/choix'
import { R } from '../src/game/relais/config'
import { dessus, NIVEAUX, SECTIONS, sectionDe } from '../src/game/relais/level'
import { RelaisSim } from '../src/game/relais/sim'
import { RELAIS_MAPS, type PadInput, type RelaisPick, type RelaisSpec } from '../src/game/relais/types'

/** `G=1` : les joueurs ne font que suivre les consignes du guide, sans rien savoir du parcours. */
/** `N=6` : trois contre trois, un joueur au repos par section. */
const total = Number(process.env.N ?? 4)
const spec = (n: number): RelaisSpec => ({ name: `J${n}`, color: '#fff', char: 'blaze', team: n < total / 2 ? 'A' : 'B', bot: true })

// ── Choix des équipes et des persos ──
{
  const ok = (l: RelaisPick[], what: string) => {
    for (const t of ['A', 'B']) {
      const team = l.filter((p) => p.team === t)
      if (team.length !== l.length / 2) throw new Error(`${what} : équipes inégales`)
      if (new Set(team.map((p) => p.char)).size !== team.length) throw new Error(`${what} : deux équipiers avec le même perso`)
    }
    return l
  }
  const must = (c: boolean, what: string) => {
    if (!c) throw new Error(what)
  }
  const roster = (humans: number, all: number) => Array.from({ length: all }, (_, slot) => ({ slot, bot: slot >= humans ? 'normal' : undefined }))
  for (const all of [4, 6]) for (let h = 1; h <= all; h++) ok(repartir(roster(h, all)), `départ ${h}/${all}`)
  must(repartir(roster(2, 4)).slice(0, 2).every((p) => p.team === 'A'), 'deux joueurs commencent ensemble')
  let l = repartir(roster(2, 4))
  l = ok(changerEquipe(l, 1), 'échange avec un bot')
  must(l[1].team === 'B' && !l[1].wish, 'un bot laisse sa place tout de suite')
  l = ok(choisir(l, 0, l.find((p) => p.bot && p.team === 'A')!.char, true), 'perso d’un bot')
  must(l[0].locked, 'un bot cède son perso')
  must(changerEquipe(l, 0) === l, 'plus de changement une fois verrouillé')
  let q = repartir(roster(4, 4))
  q = changerEquipe(q, 0)
  must(q[0].wish && q[0].team === 'A', 'entre joueurs, la demande attend')
  q = ok(changerEquipe(q, 3), 'échange entre joueurs')
  must(q[0].team === 'B' && q[3].team === 'A' && !q[0].wish, 'échange fait quand les deux le demandent')
  q = choisir(q, 1, 'zumbi', true)
  must(!choisir(q, 3, 'zumbi', true)[3].locked, 'perso déjà verrouillé par un équipier refusé')
  ok(verrouiller(choisir(q, 3, 'zumbi', false)), 'verrouillage à la fin du temps')
  const again = verrouiller(q)
  must(repartir(roster(4, 4), again).every((p, i) => p.team === again[i].team && p.char === again[i].char), '« Rejouer » garde équipes et persos')
  ok(repartir(roster(3, 6), [{ char: 'blaze', team: 'B' }, { char: 'blaze', team: 'B' }, { char: 'spark', team: 'B' }]), 'reprise à effectif différent')
  let z = repartir(roster(3, 6))
  for (let n = 0; n < 400; n++) {
    const i = n * 7 % 3
    z = n % 3 ? choisir(z, i, (['blaze', 'spark', 'vortex', 'mantis', 'zumbi'] as const)[(n * 11) % 5], false) : changerEquipe(z, i)
    ok(verrouiller(z), `hasard ${n}`)
  }
}

let bad = 0
const verbose = process.env.V
/** `RETARD=8` : commandes reçues 8 images plus tard, comme depuis un téléphone. */
const retard = Number(process.env.RETARD ?? 0)
const only = process.env.S
/** Un niveau par map ; les sections empruntées sont jouées une fois, avec le Crépuscule. `M=neige` : une seule map. */
const orders = only ? [[Number(only) - 1]] : RELAIS_MAPS.filter((m) => !process.env.M || m === process.env.M).map((m) => NIVEAUX[m][m === 'crepuscule' ? 9 : 5])
for (const m of RELAIS_MAPS)
  for (const [n, l] of Object.entries(NIVEAUX[m])) if (l.length !== Number(n) || l.length % 2 === 0 || l.length < 5 || l.length > 9 || !SECTIONS[l[l.length - 1]].gong || l.slice(0, -1).some((k) => SECTIONS[k].gong) || new Set(l).size !== l.length) throw new Error(`niveau ${m} ${n} mal formé`)
if (SECTIONS.some((s, k) => s.n !== k + 1 || sectionDe(s.start) !== k)) throw new Error('catalogue décalé')
for (const order of orders)
for (const seed of [0, 1, 2])
  for (const fps of (process.env.FPS ?? '60,37').split(',').map(Number)) {
    const sim = new RelaisSim(Array.from({ length: total }, (_, n) => spec(n)), { order, essai: only ? [] : ['A', 'B'] })
    /** Salle d'essai : les deux murs passés par chaque équipe, rôles échangés. */
    let essais = only ? 2 : 0
    let duree = 0
    sim.on((e) => e.type === 'essai' && e.etape === 'bravo' && sim.echange && (essais++, (duree = Math.max(duree, sim.clock))))
    const passes = sim.players.map(() => 0)
    const files = sim.players.map((): PadInput[] => [])
    sim.on((e) => e.type === 'phase' && e.phase === 'ACTING' && sim.duo.forEach((p) => passes[p.idx]++))
    let still = 0
    let stretch = 0
    let n = 0
    /** Déplacements brusques à un changement d'état, et états qui battent (moins de 0,1 s, plusieurs fois de suite). */
    const sauts: string[] = []
    const bat = new Map<number, { st: string; t: number; n: number }>()
    const avant = new Map<number, { x: number; y: number; vx: number; vy: number; falls: number; st: string }>()
    let battements = 0
    sim.on((e) => verbose && e.type !== 'land' && e.type !== 'jump' && console.log(sim.clock.toFixed(2), JSON.stringify(e)))
    while (sim.phase !== 'OVER' && n++ < fps * 1800) {
      botTrap(sim, seed)
      for (const p of sim.duo) {
        const file = files[p.idx]
        file.push((process.env.G ? suivre : botInput)(sim, p))
        sim.setInput(p.idx, file.length > retard ? file.shift()! : file[0])
      }
      sim.step(1 / fps)
      if (!sim.joue) avant.clear()
      else
        for (const p of sim.duo) {
          const [o, y] = [avant.get(p.idx), p.y + p.lift]
          if (o && o.falls === p.falls) {
            const d = Math.hypot(p.x - o.x, y - o.y) - Math.max(Math.hypot(p.vx, p.vy), Math.hypot(o.vx, o.vy)) * (1 / fps + R.step)
            if (o.st !== p.state && d > 0.1) sauts.push(`S${sim.sec.n} ${o.st}>${p.state} ${d.toFixed(2)}`)
            const b = bat.get(p.idx)
            if (!b || b.st !== p.state) {
              const court = b && sim.clock - b.t < 0.1 ? b.n + 1 : 0
              if (court === 4) {
                battements++
                if (process.env.V || only) console.log('bat', sim.sec.n, o.st, p.state, p.x.toFixed(1), sim.clock.toFixed(1))
              }
              bat.set(p.idx, { st: p.state, t: sim.clock, n: court })
            }
          } else bat.delete(p.idx)
          avant.set(p.idx, { x: p.x, y, vx: p.vx, vy: p.vy, falls: p.falls, st: p.state })
        }
      if (verbose && sim.phase === 'ACTING' && n % 20 === 0) console.log(sim.clock.toFixed(1), sim.duo.map((p) => `${p.role[0]} ${p.state} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' | '))
      const k = sim.lock
      if (k) {
        const [h, p] = [sim.players[k.holder], sim.players[k.hung]]
        stretch = Math.max(stretch, Math.hypot(h.x - k.pivot[0], h.y + R.waist - k.pivot[1]) + Math.hypot(p.x - k.pivot[0], p.y + R.waist - k.pivot[1]) - k.len)
      }
      for (const p of sim.duo) {
        for (const q of sim.solids) if (q.on && !q.thin && p.state !== 'climb' && p.x + 0.2 > q.x0 && p.x - 0.2 < q.x1 && p.y < dessus(q, p.x) - 0.1 && p.y + 1.6 > q.bottom) {
          still++
          if (only && still % 40 === 1) console.log('mur', sim.sec.n, q.id, p.state, p.x.toFixed(2), p.y.toFixed(2), sim.clock.toFixed(1))
        }
        if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) throw new Error('position perdue')
      }
    }
    const ko = sim.results.filter((r) => !r.done).length + (sim.results.length === order.length * 2 ? 0 : 1) + (stretch > 0.3 ? 1 : 0) + (still > 3 ? 1 : 0) + (sauts.length || battements ? 1 : 0) + (essais === 2 ? 0 : 1)
    if (Math.max(...passes) - Math.min(...passes) > 1) throw new Error(`passages inégaux : ${passes}`)
    bad += ko
    console.log(`piège ${seed}, ${fps} i/s : ${ko ? 'ÉCHEC' : 'ok'} · corde +${stretch.toFixed(2)} m · dans un mur ${still} · déplacements brusques ${sauts.length} · états qui battent ${battements} · essai ${essais}/2 en ${duree.toFixed(1)} s`)
    if (sauts.length) console.log('   ', [...new Set(sauts)].slice(0, 8).join(' | '))
    for (const r of sim.results) console.log(`   S${SECTIONS[r.section].n}${r.team} ${r.done ? 'fini' : 'PAS FINI'} ${r.raw.toFixed(1)} s, ${r.orbs} orbes, ${r.falls} chutes → ${r.time.toFixed(1)}`)
  }
if (bad) process.exitCode = 1
