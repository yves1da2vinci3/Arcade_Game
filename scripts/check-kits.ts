/**
 * Vérifie les kits de coups (game/boxe/kits.ts) et les règles de combo de la simulation, pour chaque perso :
 * données cohérentes, chaque bouton part / touche / coûte / se recharge, chaque combo s'enchaîne sans
 * riposte possible, la garde casse la suite, pas de boucle infinie, balayage, recharges de l'instantané, bots.
 * Lancer : npm run check:kits
 */
import { CHARACTER_IDS, type CharacterId } from '../src/game/boxe/characters'
import { ACTION_IDS, CLIP_AT, FRAME, KITS, clipP, buttonMove, chainMove, type ActionId, type MoveDef } from '../src/game/boxe/kits'
import { RULES } from '../src/game/boxe/config'
import { BoxingSim, DOWN_TIME, type SimEvent } from '../src/game/boxe/sim'

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

const DT = 1 / 60

/** Départ de `a` : près d'une corde, pour que les longues distances tiennent dans le ring. */
const Z0 = -3

/** Duel face à face : `a` (perso testé), `b` devant lui à la distance `d`. Recharges à zéro. */
function duel(char: CharacterId, d: number, other: CharacterId = 'titan') {
  const sim = new BoxingSim([
    { slot: 0, name: 'A', color: '#fff', char },
    { slot: 1, name: 'B', color: '#000', char: other },
  ])
  sim.phase = 'fight'
  const [a, b] = sim.fighters
  a.x = 0
  a.z = Z0
  a.facing = 0
  b.x = 0
  b.z = Z0 + d
  b.facing = Math.PI
  a.cds = [0, 0, 0]
  b.cds = [0, 0, 0]
  const events: SimEvent[] = []
  sim.on((e) => events.push(e))
  return { sim, a, b, events }
}

/** Avance la simulation sans arrêt sur image ni ralenti (les durées restent celles des kits). */
function step(sim: BoxingSim, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    sim.hitStopT = 0
    sim.superT = 0
    for (const f of sim.fighters) f.freeze = 0
    sim.slowMoT = 0
    sim.timeScale = 1
    sim.step(DT)
    each?.()
  }
}

function untilIdle(sim: BoxingSim, who = 0) {
  for (let i = 0; i < 400; i++) {
    step(sim, DT)
    if (sim.fighters[who].state === 'idle') return
  }
  throw new Error('le coup ne se termine pas')
}

const inReach = (m: MoveDef) => Math.max(1.06, m.range - 0.25)
/** Touches et combos du boxeur testé (index 0) ; les coups de son adversaire ne comptent pas. */
const hits = (ev: SimEvent[]) => ev.filter((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit' && e.attacker === 0)
const combos = (ev: SimEvent[]) => ev.filter((e): e is Extract<SimEvent, { type: 'combo' }> => e.type === 'combo' && e.who === 0)

let moveCount = 0
let comboCount = 0

for (const char of CHARACTER_IDS) {
  const kit = KITS[char]
  const tag = (s: string) => `${char} : ${s}`

  // ── Données ──
  for (const m of Object.values(kit.moves)) {
    assert(CLIP_AT[m.clip], tag(`clip inconnu pour ${m.id}`))
    assert(m.hits.length === CLIP_AT[m.clip].length || m.hits.length === 1, tag(`${m.id} : touches et impacts du clip ne correspondent pas`))
    m.hits.forEach((h, i) => {
      assert(h.at > 0 && h.at < m.duration, tag(`${m.id} : touche hors de la durée du coup`))
      assert(i === 0 || h.at > m.hits[i - 1].at + 0.05, tag(`${m.id} : touches trop rapprochées`))
    })
    // Temps de jeu : fourchettes communes, d'après la rapidité et le poids du coup
    const startup = Math.round(m.hits[0].at / FRAME)
    const block = Math.round(m.onBlock / FRAME)
    const range: [number, number] = m.special ? [-24, -18] : m.heavy ? [-16, -10] : startup <= 9 ? [-3, -1] : [-10, -2]
    if (!m.sweep) assert(block >= range[0] && block <= range[1], tag(`${m.id} : ${block} en garde, attendu entre ${range[0]} et ${range[1]}`))
    if (m.heavy && !m.special) assert(startup >= 14, tag(`${m.id} : coup lourd trop rapide (${startup})`))
    // L'impact du clip tombe sur la touche, et l'animation n'avance jamais à l'envers
    m.hits.forEach((h, i) => assert(Math.abs(clipP(m, h.at) - CLIP_AT[m.clip][i]) < 0.001, tag(`${m.id} : impact du clip décalé`)))
    for (let t = 0, p = 0; t < m.duration; t += FRAME) {
      const q = clipP(m, t)
      assert(q >= p, tag(`${m.id} : clip joué à l’envers`))
      p = q
    }
    moveCount += 1
  }
  for (const id of [kit.L, kit.R, ...kit.tech, kit.special]) assert(kit.moves[id], tag(`coup de bouton inconnu : ${id}`))
  assert(kit.moves[kit.special].special, tag('la spéciale n’est pas marquée comme telle'))
  assert(kit.combos.length === 3, tag('il faut 3 combos'))
  for (const c of kit.combos) {
    assert(c.seq.length === 3 && c.moves.length === 3, tag(`combo ${c.name} : 3 appuis attendus`))
    c.moves.forEach((id) => assert(kit.moves[id], tag(`combo ${c.name} : coup inconnu ${id}`)))
    assert(c.moves[0] === kit[c.seq[0]], tag(`combo ${c.name} : le premier coup doit être le coup de base du bouton`))
    // Deux combos qui commencent pareil jouent les mêmes coups tant qu'ils ne divergent pas
    for (const o of kit.combos) {
      for (let n = 1; n <= 3; n++) {
        if (c.seq.slice(0, n).join() === o.seq.slice(0, n).join()) assert(c.moves[n - 1] === o.moves[n - 1], tag(`combos ${c.name} / ${o.name} : coups différents pour le même début`))
      }
    }
    const end = chainMove(kit, c.seq.slice(0, 2), c.seq[2])
    assert(end?.combo === c && end.move.id === c.moves[2], tag(`combo ${c.name} : la suite ne mène pas au coup final`))
  }

  // ── Chaque bouton : part, touche à portée, coûte de l'endurance, se recharge, rate de trop loin ──
  for (const btn of ACTION_IDS) {
    const m = buttonMove(kit, btn)
    const near = duel(char, inReach(m))
    const hp0 = near.b.hp
    near.sim.action(0, btn)
    assert(near.a.state === 'move' && near.a.move === m, tag(`${btn} (${m.name}) ne part pas`))
    assert(near.a.stamina <= 100 - m.stamina + 0.001, tag(`${m.name} ne coûte pas son endurance`))
    untilIdle(near.sim)
    const landed = hits(near.events).filter((e) => !e.blocked)
    assert(landed.length === m.hits.length, tag(`${m.name} : ${landed.length} touche(s) au lieu de ${m.hits.length}`))
    assert(near.b.hp < hp0, tag(`${m.name} ne fait pas de dégâts`))
    if (m.word) assert(landed.some((e) => e.word === m.word), tag(`${m.name} : onomatopée absente`))
    if (btn !== 'L' && btn !== 'R') {
      const slot = btn === 'T1' ? 0 : btn === 'T2' ? 1 : 2
      assert(near.a.cds[slot] > 0, tag(`${m.name} ne se recharge pas`))
      near.a.stamina = 100
      step(near.sim, 0.4)
      near.sim.action(0, btn)
      step(near.sim, 0.4)
      assert(near.a.state === 'idle', tag(`${m.name} repart pendant sa recharge`))
      const snap = near.sim.snapshot().players[0].cd[slot]
      assert(snap > 0 && snap < 1, tag(`${m.name} : recharge absente de l’instantané`))
      step(near.sim, m.cooldown)
      assert(near.sim.snapshot().players[0].cd[slot] === 0, tag(`${m.name} : recharge jamais terminée`))
      near.sim.action(0, btn)
      assert(near.a.state === 'move', tag(`${m.name} ne repart pas une fois rechargé`))
    }

    const far = duel(char, m.range + m.lunge + 0.9)
    const hpFar = far.b.hp
    far.sim.action(0, btn)
    untilIdle(far.sim)
    assert(far.b.hp === hpFar, tag(`${m.name} touche de trop loin`))

    const tired = duel(char, inReach(m))
    tired.a.stamina = Math.max(0.5, m.stamina - 1)
    tired.sim.action(0, btn)
    assert(tired.a.state === 'idle', tag(`${m.name} part sans endurance`))
  }

  // ── Chaque combo : les bons coups, 3 touches garanties, compteur, coup final majoré ──
  for (const c of kit.combos) {
    const first = kit.moves[c.moves[0]]
    const final = kit.moves[c.moves[2]]
    const run = duel(char, inReach(first))
    run.b.hp = 1000
    const played: string[] = []
    run.sim.on((e) => {
      if (e.type === 'swing' && e.who === 0) played.push(run.a.move?.id ?? '?')
    })
    let pressed = 1
    let escaped = false
    run.sim.action(0, c.seq[0])
    step(run.sim, 2.2, () => {
      const landed = hits(run.events).length
      // Le joueur appuie sur le bouton suivant dès que sa touche est comptée
      if (pressed < 3 && run.a.state === 'move' && run.a.move && run.a.hitIdx >= run.a.move.hits.length) run.sim.action(0, c.seq[pressed++])
      // La cible essaie de se protéger et de riposter dès le premier coup reçu : elle ne doit pas y arriver
      if (landed >= 1) {
        run.sim.setInput(1, 0, 0, true)
        run.sim.action(1, 'L')
        const total = c.moves.reduce((n, id) => n + kit.moves[id].hits.length, 0)
        if (landed < total && run.b.state !== 'hit' && run.b.state !== 'down') escaped = true
      }
    })
    assert(played.join() === c.moves.join(), tag(`combo ${c.name} : coups joués ${played.join()} au lieu de ${c.moves.join()}`))
    const landed = hits(run.events)
    const total = c.moves.reduce((n, id) => n + kit.moves[id].hits.length, 0)
    assert(landed.length === total && landed.every((e) => !e.blocked), tag(`combo ${c.name} : ${landed.filter((e) => !e.blocked).length} touche(s) portée(s) sur ${total}`))
    assert(!escaped, tag(`combo ${c.name} : la cible a pu se dégager entre deux coups`))
    const counts = combos(run.events)
    assert(counts.length === total - 1 && counts[counts.length - 1].count === total, tag(`combo ${c.name} : compteur incorrect`))
    assert(counts[counts.length - 1].name === c.name, tag(`combo ${c.name} : nom absent du coup final`))
    assert(landed[landed.length - 1].strong, tag(`combo ${c.name} : coup final non marqué comme fort`))

    // Coup final seul, pour comparer les dégâts
    const solo = duel(char, inReach(final))
    solo.b.hp = 1000
    solo.a.finisher = null
    // Coup de base ou technique : on le lance tel quel (hors bouton s'il n'existe que dans les suites)
    ;(solo.sim as unknown as { startMove: (f: typeof solo.a, m: MoveDef, chain: string[], fin: null) => void }).startMove(solo.a, final, [], null)
    untilIdle(solo.sim)
    const soloHit = hits(solo.events)
    assert(soloHit.length === final.hits.length, tag(`${final.name} seul ne touche pas`))
    const lastSolo = soloHit[soloHit.length - 1].dmg
    const lastCombo = landed[landed.length - 1].dmg
    assert(lastCombo >= lastSolo * 1.15, tag(`combo ${c.name} : coup final ${lastCombo} pas majoré (seul : ${lastSolo})`))
    comboCount += 1
  }

  // ── Garde : les coups sont bloqués, pas d'étourdissement, pas de combo, la cible peut riposter ──
  {
    const c = kit.combos.find((x) => !x.moves.some((id) => kit.moves[id].sweep)) ?? kit.combos[0]
    const first = kit.moves[c.moves[0]]
    const g = duel(char, inReach(first))
    g.b.hp = 1000
    g.sim.setInput(1, 0, 0, true)
    step(g.sim, 0.1)
    assert(g.b.guard, tag('la cible ne se met pas en garde'))
    let pressed = 1
    let stunned = false
    g.sim.action(0, c.seq[0])
    step(g.sim, 2, () => {
      if (pressed < 3 && g.a.state === 'move' && g.a.move && g.a.hitIdx >= g.a.move.hits.length) g.sim.action(0, c.seq[pressed++])
      if (g.b.state === 'hit') stunned = true
    })
    const all = hits(g.events)
    assert(all.length >= 1 && all.every((e) => e.blocked), tag('un coup traverse la garde'))
    assert(!stunned, tag('un coup bloqué étourdit la cible'))
    assert(combos(g.events).length === 0, tag('des coups bloqués comptent pour un combo'))
    // Riposte : la cible lâche la garde et frappe, sans attendre
    const r = duel(char, inReach(first))
    r.sim.setInput(1, 0, 0, true)
    step(r.sim, 0.1)
    r.sim.action(0, c.seq[0])
    step(r.sim, first.hits[0].at + 0.02)
    assert(hits(r.events).some((e) => e.blocked), tag('le premier coup n’est pas bloqué'))
    r.sim.setInput(1, 0, 0, false)
    let free = 0
    while (r.b.blockStun > 0 && free < 60) {
      step(r.sim, DT)
      free += 1
    }
    r.sim.action(1, 'L')
    assert(r.b.state === 'move', tag('la cible ne peut pas riposter après un blocage'))
    assert(r.a.state === 'move', tag('l’attaquant bloqué est libre avant sa cible'))
  }

  // ── Coup lourd bloqué ou coup raté : le coup rapide de l'adversaire le punit ──
  for (const m of Object.values(kit.moves)) {
    if (!m.heavy || m.sweep || m.special) continue
    const p = duel(char, inReach(m), 'ken')
    p.sim.setInput(1, 0, 0, true)
    step(p.sim, 0.4)
    ;(p.sim as unknown as { startMove: (f: typeof p.a, m: MoveDef, chain: string[], fin: null) => void }).startMove(p.a, m, [], null)
    let wait = 0
    while (!p.b.blockStun && wait++ < 200) step(p.sim, DT)
    p.sim.setInput(1, 0, 0, false)
    while (p.b.blockStun > 0) step(p.sim, DT)
    // À portée : la distance est une autre question
    p.b.z = p.a.z + 1.2
    p.b.vz = p.a.vz = 0
    const hp = p.a.hp
    p.sim.action(1, 'L')
    step(p.sim, 0.3)
    assert(p.a.hp < hp && p.events.some((e) => e.type === 'hit' && e.attacker === 1 && e.word === 'PUNI !') === !p.a.landed, tag(`${m.id} bloqué n’est pas punissable`))
  }
  {
    const m = buttonMove(kit, 'L')
    const w = duel(char, 5)
    w.sim.action(0, 'L')
    untilIdle(w.sim)
    const miss = w.a.recover
    assert(miss > m.recovery * 1.3, tag('un coup dans le vide ne coûte rien'))
    // Trois fois le même coup dans le vide : le troisième part plus tard
    for (let k = 0; k < 2; k++) {
      step(w.sim, 0.02)
      while (w.a.basicCd > 0) step(w.sim, DT)
      w.a.stamina = 100
      w.sim.action(0, 'L')
      if (k < 1) untilIdle(w.sim)
    }
    assert(w.a.stateT < 0, tag('marteler dans le vide ne ralentit pas'))
  }

  // ── Touché : sans défense le temps de l'étourdissement, puis de nouveau libre ──
  {
    const m = buttonMove(kit, 'L')
    const h = duel(char, inReach(m))
    h.sim.action(0, 'L')
    step(h.sim, m.hits[0].at + 0.02)
    assert(h.b.state === 'hit', tag('la cible touchée n’est pas étourdie'))
    h.sim.action(1, 'L')
    h.sim.dash(1, 1, 0)
    assert(h.b.state === 'hit', tag('une cible étourdie peut agir'))
    step(h.sim, 1.2)
    assert(h.b.state === 'idle', tag('la cible reste étourdie'))
  }

  // ── Pas de boucle infinie : en martelant un bouton, la cible est relâchée à chaque nouvelle suite ──
  for (const btn of ['L', 'R'] as ActionId[]) {
    const m = buttonMove(kit, btn)
    const run = (guardAfterHit: boolean) => {
      const mash = duel(char, inReach(m))
      mash.b.hp = 100000
      let landed = 0
      let since = 0
      let worst = 0
      let afterGuard = 0
      let freed = 0
      let wasBusy = false
      step(mash.sim, 6, () => {
        mash.a.stamina = 100
        mash.b.stamina = 100
        mash.sim.action(0, btn)
        // On ramène la cible à portée : seule la règle de la nouvelle suite doit la libérer, pas le recul
        mash.b.z = mash.a.z + inReach(m)
        mash.b.x = 0
        mash.b.vx = mash.b.vz = 0
        const n = hits(mash.events).filter((e) => !e.blocked).length
        if (n > landed) {
          since += n - landed
          if (guardAfterHit && landed > 0) afterGuard += n - landed
          landed = n
          worst = Math.max(worst, since)
        }
        // La cible tient la garde dès le premier coup reçu, comme un joueur qui se défend
        if (guardAfterHit && landed > 0) mash.sim.setInput(1, 0, 0, true)
        const busy = mash.b.state === 'hit' || mash.b.state === 'down'
        if (wasBusy && !busy) {
          freed += 1
          since = 0
        }
        wasBusy = busy
      })
      return { landed, worst, afterGuard, freed }
    }
    const passive = run(false)
    assert(passive.landed > 0, tag(`${btn} martelé ne touche jamais`))
    assert(passive.worst <= 3, tag(`${btn} martelé : ${passive.worst} touches d'affilée sans que la cible soit relâchée`))
    const guarded = run(true)
    assert(guarded.afterGuard <= 3, tag(`${btn} martelé : ${guarded.afterGuard} touches portées malgré la garde tenue`))
  }
}

// ── Spéciale à moitié chargée au début de la manche ──
{
  const sim = new BoxingSim(2)
  const cd = sim.snapshot().players[0].cd
  assert(cd[0] === 0 && cd[1] === 0 && Math.abs(cd[2] - 0.5) < 0.02, `recharges de début de manche : ${cd}`)
}

// ── Balayage de Lotus (fauchage) : passe sous la garde, met au tapis, la cible se relève intouchable ──
{
  const m = KITS.lotus.moves.fauchage
  const s = duel('lotus', inReach(m))
  s.sim.setInput(1, 0, 0, true)
  step(s.sim, 0.1)
  s.sim.action(0, 'T2')
  step(s.sim, m.hits[0].at + 0.03)
  const h = hits(s.events)
  assert(h.length === 1 && !h[0].blocked, 'le fauchage est bloqué par la garde')
  assert(s.b.state === 'down', 'le fauchage ne met pas au tapis')
  const hp = s.b.hp
  s.a.cds = [0, 0, 0]
  s.sim.setInput(1, 0, 0, false)
  step(s.sim, 0.45)
  s.sim.action(0, 'L')
  step(s.sim, 0.3)
  assert(s.b.hp === hp, 'on peut frapper un boxeur au tapis')
  step(s.sim, DOWN_TIME)
  assert(s.b.state === 'idle', 'le boxeur ne se relève pas')
}

// ── Effets des techniques : coup au corps (endurance), low kick (ralenti), brise-garde ──
{
  const body = duel('titan', 1.2)
  body.sim.action(0, 'T1')
  untilIdle(body.sim)
  assert(body.b.stamina < 100 - 10, 'le crochet au corps ne coupe pas le souffle')
  const low = duel('flash', 1.4)
  low.sim.action(0, 'R')
  step(low.sim, 0.25)
  assert(low.b.slowT > 0, 'le low kick ne ralentit pas')
  const axe = duel('nova', 1.5)
  axe.sim.setInput(1, 0, 0, true)
  step(axe.sim, 0.1)
  const st = axe.b.stamina
  axe.sim.action(0, 'T2')
  untilIdle(axe.sim)
  assert(hits(axe.events)[0]?.blocked && axe.b.stamina < st - 20, 'le marteau ne brise pas la garde')
}

// ── Coup > saisie > garde > coup ──
{
  const g = RULES.grab
  // Saisie contre garde : la cible est projetée
  const s = duel('titan', 1.3)
  s.sim.setInput(1, 0, 0, true)
  step(s.sim, 0.5)
  s.sim.grab(0)
  step(s.sim, g.startup + 0.05)
  assert(s.b.state === 'held', 'la saisie ne prend pas un adversaire en garde')
  step(s.sim, g.slam + 0.05)
  assert(s.b.state === 'down' && s.b.hp < 100, 'la saisie ne projette pas')

  // Dégagement : à temps, personne n'est blessé ; trop tard, la projection passe
  for (const [wait, ok] of [[0.1, true], [g.tech + 0.1, false]] as const) {
    const t = duel('titan', 1.3)
    t.sim.grab(0)
    step(t.sim, g.startup + 0.05 + wait)
    t.sim.grab(1)
    step(t.sim, 1)
    assert((t.b.hp === 100) === ok, `dégagement à ${wait} s : ${t.b.hp} PV`)
  }

  // Un coup pendant le démarrage l'annule, une esquive y échappe, trop loin elle rate
  const c = duel('titan', 1.3)
  c.sim.action(1, 'L')
  step(c.sim, 0.04)
  c.sim.grab(0)
  step(c.sim, 0.12)
  assert(c.a.state === 'hit' && c.b.state !== 'held', 'un coup n’annule pas la saisie')
  const e = duel('titan', 1.3)
  e.sim.grab(0)
  e.sim.dash(1, 1, 0)
  step(e.sim, g.startup + 0.05)
  assert(e.b.state !== 'held', 'l’esquive n’échappe pas à la saisie')
  const far = duel('titan', 2.4)
  far.sim.grab(0)
  step(far.sim, g.startup + 0.1)
  assert(far.b.state === 'idle' && far.a.state === 'grab', 'la saisie prend de trop loin')
  step(far.sim, g.whiff)
  assert(far.a.state === 'idle', 'une saisie ratée ne se termine pas')
}

// ── Garde parfaite : levée au dernier moment, aucun dégât, attaquant figé ; pas en martelant ──
{
  const m = KITS.titan.moves.direct
  const p = duel('titan', 1.4)
  p.sim.action(0, 'R')
  step(p.sim, m.hits[0].at - 0.06)
  p.sim.setInput(1, 0, 0, true)
  step(p.sim, 0.1)
  assert(p.b.hp === 100 && p.a.state === 'hit' && p.b.counterT > 0, 'garde parfaite sans effet')
  const spam = duel('titan', 1.4)
  for (let k = 0; k < 6; k++) {
    spam.sim.setInput(1, 0, 0, k % 2 === 0)
    step(spam.sim, 0.05)
  }
  spam.sim.action(0, 'R')
  for (let t = 0, on = false; t < m.hits[0].at + 0.05; t += 0.05) {
    on = !on
    spam.sim.setInput(1, 0, 0, on)
    step(spam.sim, 0.05)
  }
  assert(!hits(spam.events).some((x) => x.perfect), 'marteler la garde donne une garde parfaite')
}

// ── Contre, pas de côté, cordes, relevé rapide ──
{
  const c = duel('titan', 1.4)
  c.sim.action(1, 'SP')
  step(c.sim, 0.05)
  c.sim.action(0, 'L')
  step(c.sim, 0.15)
  assert(hits(c.events).some((x) => x.word === 'CONTRE !'), 'un coup dans le démarrage adverse n’est pas un contre')

  // Coup droit lent : un pas de côté l'évite ; coup circulaire : il rattrape
  const side = (char: CharacterId, btn: ActionId) => {
    const s = duel(char, 1.5)
    s.sim.action(0, btn)
    s.b.x = Math.sin((42 * Math.PI) / 180) * 1.5
    s.b.z = s.a.z + Math.cos((42 * Math.PI) / 180) * 1.5
    s.a.lunge = 0
    untilIdle(s.sim)
    return hits(s.events).length
  }
  assert(side('titan', 'SP') === 0, 'un pas de côté n’évite pas un coup droit')
  assert(side('ken', 'T2') === 1, 'un pas de côté évite un coup circulaire')

  // Cordes : un uppercut près du bord renvoie la cible vers le centre, une seule fois par combo
  const r = duel('titan', 1.3)
  r.a.z = RULES.ringHalf - 1.5
  r.b.z = RULES.ringHalf - 0.2
  r.b.hp = 1000
  r.sim.action(0, 'T2')
  untilIdle(r.sim)
  step(r.sim, 0.15)
  assert(r.events.filter((x) => x.type === 'ropes').length === 1, 'pas de rebond dans les cordes')
  assert(r.b.state === 'hit' && r.b.z < RULES.ringHalf - 0.1, 'la cible ne revient pas des cordes')
  r.a.z = r.b.z - 1.3
  r.sim.action(0, 'R')
  step(r.sim, 1.5)
  const n = combos(r.events)
  assert(n.length === 1 && n[0].count === 2, 'le coup après les cordes ne continue pas le combo')
  assert(r.events.filter((x) => x.type === 'ropes').length === 1, 'deux rebonds dans le même combo')

  const q = duel('lotus', inReach(KITS.lotus.moves.fauchage))
  q.sim.action(0, 'T2')
  step(q.sim, KITS.lotus.moves.fauchage.hits[0].at + 0.1)
  assert(q.b.state === 'down', 'le balayage ne fait pas tomber')
  q.sim.setInput(1, 0, 0, true)
  step(q.sim, RULES.quickRise.time)
  assert(q.b.state === 'idle', 'pas de relevé rapide')
}

// ── Bots : chaque perso contre le suivant, 60 s de combat sans erreur, avec des coups et des combos ──
{
  let bigCombos = 0
  let specials = 0
  CHARACTER_IDS.forEach((char, i) => {
    const sim = new BoxingSim([
      { slot: 0, name: 'A', color: '#fff', char, bot: 'fort' },
      { slot: 1, name: 'B', color: '#000', char: CHARACTER_IDS[(i + 1) % CHARACTER_IDS.length], bot: 'normal' },
    ])
    const ev: SimEvent[] = []
    sim.on((e) => ev.push(e))
    for (let t = 0; t < 60; t += 1 / 30) {
      sim.step(1 / 30)
      for (const f of sim.fighters) assert(Number.isFinite(f.x + f.z + f.hp + f.stamina), `bot ${f.char} : état non numérique`)
    }
    const h = hits(ev)
    assert(h.length > 10, `bots ${char} : seulement ${h.length} touches en 60 s`)
    bigCombos += combos(ev).filter((e) => e.count >= 3).length
    specials += h.filter((e) => e.special && !e.blocked).length
  })
  assert(bigCombos >= 3, `les bots ne placent presque aucun combo (${bigCombos})`)
  assert(specials >= 2, `les bots ne placent presque aucune spéciale (${specials})`)
  console.log(`bots : ${bigCombos} combos de 3 touches ou plus, ${specials} spéciales portées`)
}

// ── Une identité par boxeur : aucun coup de base partagé, image pour image ──
{
  const seen = new Map<string, string>()
  for (const char of CHARACTER_IDS) {
    const kit = KITS[char]
    const sign = [kit.L, kit.R].map((id) => kit.moves[id]).map((m) => [m.hits[0].at, m.recovery, m.onHit, m.onBlock].map((t) => Math.round(t / FRAME)).join('/')).join(' ')
    assert(!seen.has(sign), `${char} et ${seen.get(sign)} : mêmes temps de base`)
    seen.set(sign, char)
  }
}

console.log(`kits ok : ${CHARACTER_IDS.length} persos, ${moveCount} coups, ${comboCount} combos`)
