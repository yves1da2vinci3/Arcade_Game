/**
 * Simulation du Relais des Lanternes, à pas fixe et sans affichage : tour de chaque équipe, mécanismes, corde, pièges.
 *
 * Corde : libre, elle se déroule sans retenir. Elle se bloque (`lock`) dès qu'un équipier part au bout d'une poulie tenue,
 * ou tombe plus bas que l'autre. Celui qui tient doit alors être planté, sinon il est entraîné vers le bord (`tug`).
 */
import { R } from './config'
import { dessus, ile, NIVEAUX, sectionDe, SECTIONS, SOLIDS, type Post, type Section, type SolidDef } from './level'
import { TRAPS, type PadInput, type RelaisAct, type RelaisEvent, type RelaisJump, type RelaisMap, type RelaisPhase, type RelaisResult, type RelaisSnapshot, type RelaisSpec, type RelaisState, type Role, type Team, type TrapId } from './types'

export interface Solid extends SolidDef {
  /** Collision active. */
  on: boolean
  /** Déplacement en x (en y pour le monte-charge) depuis la place de départ, et pendant le dernier pas. */
  dx: number
  moved: number
  /** Montée pendant le dernier pas. */
  rose: number
  /** Planche : temps depuis l'appui (−1 : intacte), puis repousse. */
  t: number
  /** 0 fermé ou en place, 1 ouvert ou retiré : pour l'affichage. */
  open: number
  /** Pont de corde : abscisses qui le font plier. */
  poids?: number[]
}

export interface Runner extends RelaisSpec {
  idx: number
  role: Role
  /** Équipe à trois : hors piste pour cette section. */
  rest: boolean
  x: number
  y: number
  vx: number
  vy: number
  /** 1 vers +x, −1 vers −x. */
  face: number
  state: RelaisState
  t: number
  dur: number
  grounded: Solid | null
  coyote: number
  buffer: number
  jumpHeld: boolean
  actHeld: boolean
  actFresh: boolean
  landT: number
  /** Hauteur du dernier sol touché : la corde ne retient qu'une chute sous ce niveau. */
  floorY: number
  checkpoint: number
  post: Post | null
  /** Grimpe : départ, bord. */
  fromX: number
  fromY: number
  topY: number
  grip: Solid | null
  orbs: number
  falls: number
  /** Cumul de la partie. */
  allOrbs: number
  allFalls: number
  /** Le dernier saut est un grand saut (à deux, ou courte échelle) : pas de coupe à l'appui relâché. */
  big: boolean
  /** Courte échelle : hauteur déjà gagnée dans les mains du partenaire, ajoutée à `y` pour l'affichage. */
  lift: number
}

export interface Lock {
  /** Indices de celui qui tient et de celui qui pend. */
  holder: number
  hung: number
  /** Longueur totale bloquée, de ceinture à ceinture en passant par l'appui. */
  len: number
  pivot: [number, number]
  pulley: boolean
}

const IDLE: PadInput = { x: 0, y: 0, jump: false, act: false }
const approach = (v: number, to: number, d: number) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d))
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u))
  return k * k * (3 - 2 * k)
}

/** Montée dans les mains du partenaire pendant la courte échelle (même loi dans scripts/relais/gestes.mjs). */
const boostLift = (t: number) => R.boostLift * smooth((t - 0.08) / (R.boostTime - 0.08))

export interface TurnResult {
  section: number
  team: Team
  raw: number
  orbs: number
  falls: number
  done: boolean
  time: number
}

export class RelaisSim {
  phase: RelaisPhase = 'INTRO'
  phaseT = 0
  /** Rangs des sections du niveau, dans SECTIONS, et place de la section en cours dans cette liste. */
  readonly order: number[]
  /** Décor de la partie. */
  readonly map: RelaisMap
  turn = 0
  teamTurn: Team = 'A'
  /** Chrono du passage, sans bonus ni pénalité. */
  clock = 0
  players: Runner[]
  /** Plateformes de l'île en cours. */
  solids: Solid[] = []
  private byId = new Map<string, Solid>()
  /** Surface de l'eau, angle des roues, temps de chaque glaçon depuis son réveil (−1 : intact). */
  eau = -99
  tours: number[] = []
  glacons: number[] = []
  orbs: boolean[] = []
  crank = 0
  leverDown = false
  plateOn = false
  gongHits = 0
  lock: Lock | null = null
  free = 0
  trap: { id: TrapId | null; step: 'ready' | 'warn' | 'on' | 'used'; t: number } = { id: null, step: 'ready', t: 0 }
  results: TurnResult[] = []
  inputs: PadInput[]
  time = 0
  private acc = 0
  private subs = new Set<(e: RelaisEvent) => void>()

  constructor(specs: RelaisSpec[], opts: { order?: number[]; map?: RelaisMap; niveau?: number } = {}) {
    this.map = opts.map ?? 'crepuscule'
    this.order = opts.order ?? NIVEAUX[this.map][opts.niveau ?? 5] ?? NIVEAUX[this.map][5]
    this.players = specs.map((s, idx) => ({
      ...s, idx, role: 'sauteur', rest: false, allOrbs: 0, allFalls: 0, x: 0, y: 0, vx: 0, vy: 0, face: 1, state: 'watch', t: 0, dur: 0, grounded: null, coyote: 0, buffer: 0,
      jumpHeld: false, actHeld: false, actFresh: false, landT: 0, floorY: 0, checkpoint: 0, post: null, fromX: 0, fromY: 0, topY: 0, grip: null, orbs: 0, falls: 0, big: false, lift: 0,
    }))
    this.inputs = specs.map(() => ({ ...IDLE }))
    this.setTurn()
  }

  /** Rang dans SECTIONS. */
  get section() {
    return this.order[this.turn]
  }
  get sec(): Section {
    return SECTIONS[this.section]
  }
  /** Équipiers en piste : [Sauteur, Ancre]. */
  get duo(): [Runner, Runner] {
    const t = this.players.filter((p) => p.team === this.teamTurn && !p.rest)
    return t[0].role === 'sauteur' ? [t[0], t[1]] : [t[1], t[0]]
  }
  on(fn: (e: RelaisEvent) => void) {
    this.subs.add(fn)
    return () => void this.subs.delete(fn)
  }
  private emit(e: RelaisEvent) {
    for (const f of this.subs) f(e)
  }
  setInput(i: number, p: PadInput) {
    this.inputs[i] = p
  }
  total(team: Team) {
    return this.results.filter((r) => r.team === team).reduce((s, r) => s + r.time, 0)
  }
  get winner(): Team | null {
    const [a, b] = [this.total('A'), this.total('B')]
    return a === b ? null : a < b ? 'A' : 'B'
  }

  /** Ce que feraient les deux boutons maintenant (mêmes conditions que `act` et `move`), pour les manettes. */
  boutons(p: Runner): { act: RelaisAct | null; jump: RelaisJump | null } {
    const s = this.sec
    if (this.phase !== 'ACTING' || p.rest || p.team !== this.teamTurn) return { act: null, jump: null }
    const m = this.mate(p)
    if (p.state === 'plant' || p.state === 'pull') return { act: 'tenir', jump: 'tirer' }
    if (p.state === 'swing') return { act: null, jump: 'lacher' }
    if (p.state === 'tug') return { act: p.role === 'ancre' ? 'retenir' : null, jump: null }
    if (p.state === 'crank') return { act: 'manivelle', jump: null }
    if (p.state === 'offer') return { act: 'echelle', jump: null }
    if (p.state !== 'run' || !p.grounded) return { act: null, jump: null }
    const both = s.sync && [p, m].every((q) => q.grounded && q.x > s.sync![0] && q.x < s.sync![1])
    const jump: RelaisJump | null = both ? 'deux' : p.role === 'sauteur' && m.state === 'offer' && Math.abs(m.x - p.x) < 1.5 ? 'monter' : null
    let act: RelaisAct | null = p.role === 'ancre' || s.posts.some((q) => this.near(p, q.x, 0.9)) ? 'planter' : null
    if (this.near(p, s.crank) && !this.leverDown) act = 'manivelle'
    else if (this.near(p, s.lever) && !this.leverDown) act = 'levier'
    else if (p.role === 'ancre' && s.boosts?.some((x) => this.near(p, x, 1))) act = 'echelle'
    else if (this.near(p, s.gong, 1.3) && Math.abs(m.x - s.gong!) < 6 && m.grounded) act = 'gong'
    return { act, jump }
  }

  snapshot(): RelaisSnapshot {
    return {
      phase: this.phase,
      turn: this.turn,
      turns: this.order.length,
      section: this.sec.name,
      teamTurn: this.teamTurn,
      hint: this.sec.hint,
      clock: this.clock,
      trap: { id: this.trap.id, step: this.trap.step },
      players: this.players.map((p) => ({ slot: p.slot ?? p.idx, name: p.name, char: p.char, team: p.team, role: p.role, rest: p.rest, ...this.boutons(p) })),
    }
  }

  result(): RelaisResult {
    const time = (section: number, team: Team) => this.results.find((r) => r.section === section && r.team === team)?.time ?? 0
    const players = this.players.map((p) => ({ slot: p.slot ?? p.idx, name: p.name, color: p.color, char: p.char, team: p.team, bot: p.bot, orbs: p.allOrbs, falls: p.allFalls }))
    const titles: RelaisResult['titles'] = []
    const best = Math.max(...players.map((p) => p.orbs))
    const top = players.filter((p) => p.orbs === best)
    if (best > 0 && top.length === 1) titles.push({ label: 'Cueilleur d’orbes', slot: top[0].slot })
    const sure = players.filter((p) => !p.falls)
    if (sure.length === 1) titles.push({ label: 'Jamais tombé', slot: sure[0].slot })
    return {
      winner: this.winner,
      total: { A: this.total('A'), B: this.total('B') },
      sections: this.order.map((n) => ({ name: SECTIONS[n].name, A: time(n, 'A'), B: time(n, 'B') })),
      players,
      titles,
    }
  }

  // ───────────── Tours ─────────────

  private setTurn() {
    const s = this.sec
    const all = SOLIDS.map((d): Solid => ({ ...d, on: d.kind !== 'panneau', dx: 0, moved: 0, rose: 0, t: -1, open: d.kind === 'panneau' ? 1 : 0 }))
    this.byId = new Map(all.map((q) => [q.id, q]))
    this.solids = all.filter((q) => ile(sectionDe((q.x0 + q.x1) / 2)) === ile(this.section))
    this.eau = s.eau ?? -99
    this.tours = (s.roues ?? []).map(() => 0)
    this.glacons = (s.glacons ?? []).map(() => -1)
    this.orbs = s.orbs.map(() => true)
    this.crank = 0
    this.leverDown = this.plateOn = false
    this.gongHits = 0
    this.lock = null
    this.free = this.clock = 0
    this.trap = { id: null, step: 'ready', t: 0 }
    for (const p of this.players) {
      // À chaque section, les rôles tournent dans l'équipe ; à trois, l'un des joueurs se repose
      const team = this.players.filter((q) => q.team === p.team)
      const place = (team.indexOf(p) - (this.turn % team.length) + team.length) % team.length
      p.role = place === 0 ? 'sauteur' : 'ancre'
      p.rest = place > 1
      Object.assign(p, { vx: 0, vy: 0, face: 1, t: 0, dur: 0, grounded: null, post: null, checkpoint: 0, floorY: 0, orbs: 0, falls: 0, landT: 0, y: 0, lift: 0, big: false, coyote: 0, buffer: 0 })
      p.x = s.start + (p.role === 'sauteur' ? 0.7 : -0.7)
      p.state = p.team === this.teamTurn && !p.rest ? 'run' : 'watch'
    }
  }
  private go(phase: RelaisPhase) {
    this.phase = phase
    this.phaseT = 0
    this.emit({ type: 'phase', phase })
  }
  private endTurn(done: boolean) {
    const duo = this.duo
    const orbs = duo[0].orbs + duo[1].orbs
    const falls = duo[0].falls + duo[1].falls
    const s = this.sec
    const goal = s.gong ?? s.end
    const left = Math.max(0, Math.min(1, 1 - (Math.min(duo[0].x, duo[1].x) - s.start) / (goal - s.start)))
    const raw = done ? this.clock : R.cap + 10 * left
    this.results.push({ section: this.section, team: this.teamTurn, raw, orbs, falls, done, time: Math.max(0, raw - orbs * R.orbBonus + falls * R.fallPenalty) })
    this.lock = null
    for (const p of duo) {
      p.allOrbs += p.orbs
      p.allFalls += p.falls
      this.set(p, done ? 'cheer' : 'run')
    }
    this.go('RESULT')
  }
  private nextTurn() {
    const last = this.teamTurn === 'B' && this.turn === this.order.length - 1
    if (last) return this.go('OVER')
    if (this.teamTurn === 'B') this.turn++
    this.teamTurn = this.teamTurn === 'A' ? 'B' : 'A'
    this.setTurn()
    this.go(this.teamTurn === 'A' ? 'INTRO' : 'SABOTAGE_WINDOW')
  }
  skip() {
    if (this.phase !== 'ACTING' && this.phase !== 'OVER') this.phaseT = 99
  }

  // ───────────── Piège ─────────────

  pickTrap(id: TrapId) {
    if (this.phase === 'SABOTAGE_WINDOW' && TRAPS.includes(id)) this.trap.id = id
  }
  fireTrap() {
    if (this.phase !== 'ACTING' || !this.trap.id || this.trap.step !== 'ready') return
    this.trap.step = 'warn'
    this.trap.t = 0
    this.emit({ type: 'trap', id: this.trap.id, step: 'warn' })
  }
  private stepTrap(dt: number) {
    const k = this.trap
    if (!k.id || k.step === 'ready' || k.step === 'used') return
    k.t += dt
    const s = k.id === 'vent' ? null : this.solid(k.id === 'bloc' ? this.sec.trap.block : this.sec.trap.panel)
    if (k.step === 'warn') {
      // Un panneau ne se ferme jamais sur quelqu'un
      if (k.t < R.trapWarn || (k.id === 'panneau' && this.duo.some((p) => p.x > s!.x0 - 0.5 && p.x < s!.x1 + 0.5))) return
      k.step = 'on'
      k.t = 0
      if (k.id === 'bloc') s!.on = false
      if (k.id === 'panneau') s!.on = true
      this.emit({ type: 'trap', id: k.id, step: 'on' })
    } else if (k.t > (k.id === 'vent' ? R.gustTime : k.id === 'bloc' ? R.blockTime : R.panelTime)) {
      // Le bloc ne revient pas dans un corps
      if (k.id === 'bloc' && this.duo.some((p) => p.x > s!.x0 - 0.4 && p.x < s!.x1 + 0.4 && p.y < s!.top - 0.05)) return
      k.step = 'used'
      if (k.id === 'bloc') s!.on = true
      if (k.id === 'panneau') s!.on = false
      this.emit({ type: 'trap', id: k.id, step: 'off' })
    }
  }

  // ───────────── Pas ─────────────

  step(dt: number) {
    this.acc = Math.min(0.1, this.acc + dt)
    while (this.acc >= R.step) {
      this.acc -= R.step
      this.tick(R.step)
    }
  }
  private tick(dt: number) {
    this.time += dt
    this.phaseT += dt
    if (this.phase === 'INTRO' && this.phaseT > R.introTime) this.go('SABOTAGE_WINDOW')
    else if (this.phase === 'SABOTAGE_WINDOW' && this.phaseT > R.sabotageTime) {
      this.trap.id ??= TRAPS[Math.floor(this.time * 97) % 3]
      this.go('ACTING')
    } else if (this.phase === 'RESULT' && this.phaseT > R.resultTime) this.nextTurn()
    for (const p of this.players) {
      p.t += dt
      p.landT = Math.max(0, p.landT - dt)
    }
    if (this.phase !== 'ACTING') {
      if (this.phase === 'RESULT') for (const p of this.duo) this.move(p, IDLE, dt)
      return
    }
    this.clock += dt
    this.free = Math.max(0, this.free - dt)
    this.stepTrap(dt)
    this.stepSolids(dt)
    const duo = this.duo
    for (const p of duo) {
      const i = this.inputs[p.idx]
      p.actFresh = i.act && !p.actHeld
      p.buffer = i.jump && !p.jumpHeld ? R.buffer : Math.max(0, p.buffer - dt)
      this.act(p, i, dt)
      this.move(p, i, dt)
      p.jumpHeld = i.jump
      p.actHeld = i.act
    }
    this.stepRope(dt)
    for (const p of duo) this.touch(p)
    const s = this.sec
    if (s.gong ? this.gongHits >= 1 && duo.every((p) => p.state !== 'gong') : duo.every((p) => p.x > s.end && p.grounded)) this.endTurn(true)
    else if (this.clock >= R.cap) this.endTurn(false)
  }

  solid(id: string) {
    return this.byId.get(id)!
  }
  /** Dalle sous le poids d'un équipier. */
  pressed(x: number) {
    return this.duo.some((p) => p.grounded && Math.abs(p.x - x) < 0.65)
  }
  private stepSolids(dt: number) {
    const s = this.sec
    const duo = this.duo
    const cranking = duo.some((p) => p.state === 'crank')
    this.crank = this.leverDown ? Math.min(1, this.crank + dt * (s.vanne ? 0.5 : 1.5)) : Math.max(0, Math.min(1, this.crank + (cranking ? (s.vanne ? 1 / R.vanneTime : R.crankUp) : -R.crankDown) * dt))
    const plate = !!s.plates?.some((x) => this.pressed(x))
    if (plate !== this.plateOn) {
      this.plateOn = plate
      this.emit({ type: 'mech', id: 'dalle', on: plate })
    }
    this.eau = (s.eau ?? -99) + (s.vanne ?? 0) * smooth(this.crank)
    s.roues?.forEach((w, n) => (this.tours[n] += w.v * (w.menee ? smooth(this.crank) : 1) * dt))
    this.stepGlacons(dt)
    for (const q of this.solids) {
      const [x0, y0] = [q.x0, q.top]
      q.moved = q.rose = 0
      const load = duo.filter((p) => p.grounded === q).length
      if (q.kind === 'radeau' || q.kind === 'baquet' || q.kind === 'cran' || q.kind === 'lame') {
        let [x, y] = [q.x0, q.top]
        if (q.kind === 'cran') {
          const w = s.roues![q.cran![0]]
          const a = q.cran![1] + this.tours[q.cran![0]]
          x = w.at[0] - w.r * Math.cos(a) - (q.x1 - q.x0) / 2
          y = w.at[1] + w.r * Math.sin(a)
        } else if (q.kind === 'radeau') {
          const [amp, every, off] = q.derive!
          const turn = (this.clock / every + off) * Math.PI * 2
          // Radeau de la vanne : il s'écarte vers la gauche quand l'eau est haute
          const to = q.haut ? -amp * (1 - Math.cos(turn)) * smooth(this.crank) : amp * Math.sin(turn)
          q.t = approach(Math.max(0, q.t), load * 0.1, dt * 0.5)
          x += approach(q.dx, to, dt * 1.6) - q.dx
          y = this.eau + 0.55 - q.t
        } else if (q.kind === 'baquet') y = approach(q.top, load ? -9 : this.eau + 0.7, dt * (load ? R.tubSink : R.tubRise))
        else q.poids = duo.filter((p) => p.grounded === q).map((p) => p.x)
        q.moved = x - x0
        q.dx += q.moved
        q.rose = y - y0
        q.x0 += q.moved
        q.x1 += q.moved
        q.top += q.rose
        q.bottom += q.rose
        continue
      }
      if (q.rise) {
        const to = q.rise * smooth(this.crank)
        q.top += to - q.dx
        q.bottom += to - q.dx
        q.dx = to
      } else if (q.kind === 'pont') {
        const to = q.slide! * smooth(this.crank)
        q.moved = to - q.dx
        q.dx = to
        q.x0 += q.moved
        q.x1 += q.moved
      } else if (q.kind === 'porte') {
        const want = (q.by ? s.plates?.some((x) => q.by!.includes(x) && this.pressed(x)) : plate) || duo.some((p) => p.x > q.x0 - 0.45 && p.x < q.x1 + 0.45 && q.open > 0.5)
        q.open = approach(q.open, want ? 1 : 0, dt * 3)
        q.on = q.open < 0.85
      } else if (q.kind === 'planche' && q.t >= 0) {
        q.t += dt
        if (q.on && q.t > R.crumble) q.on = false
        if (q.t > R.crumble + R.regrow) {
          q.on = true
          q.t = -1
        }
      } else if (q.kind === 'panneau') q.open = approach(q.open, q.on ? 0 : 1, dt * 5)
      if (q.id === s.trap.block && this.trap.id === 'bloc') q.open = approach(q.open, this.trap.step === 'on' ? 1 : 0, dt * 4)
    }
  }

  /** Glaçons : réveillés par qui passe dessous, ils tremblent, tombent, puis repoussent. */
  private stepGlacons(dt: number) {
    const s = this.sec
    s.glacons?.forEach((x, n) => {
      const t = this.glacons[n]
      if (t < 0) {
        if (this.duo.some((p) => Math.abs(p.x - x) < 1.1 && p.state !== 'climb')) this.glacons[n] = 0
        return
      }
      const y = this.glacon(n)
      this.glacons[n] = t + dt > R.icicle.regrow ? -1 : t + dt
      if (t < R.icicle.warn) return
      for (const p of this.duo) {
        if (Math.abs(p.x - x) > 0.45 || y > p.y + R.height || y < p.y + 0.2 || p.state === 'climb') continue
        this.glacons[n] = 2.5
        p.vx = -3.5
        p.vy = 3
        p.grounded = null
        p.post = null
        this.set(p, 'fall')
        this.emit({ type: 'glacon', who: p.idx })
      }
    })
  }
  /** Hauteur de la pointe d'un glaçon ; sous le sol une fois brisé. */
  glacon(n: number) {
    const x = this.sec.glacons![n]
    const t = this.glacons[n]
    const f = Math.max(0, t - R.icicle.warn)
    const floor = this.solids.reduce((h, q) => (q.kind === 'sol' && x > q.x0 && x < q.x1 ? Math.max(h, dessus(q, x)) : h), 0)
    return floor + R.icicle.height - 11 * f * f
  }
  /** Force d'une chute d'eau : 0 à 1. */
  coule(n: number) {
    const c = this.sec.cascades![n]
    const t = this.clock % c.every
    return smooth(t / 0.3) * smooth((c.on - t) / 0.3)
  }

  // ───────────── Joueur ─────────────

  private set(p: Runner, state: RelaisState, dur = 0) {
    p.state = state
    p.t = 0
    p.dur = dur
  }
  private near(p: Runner, x: number | undefined, d = 0.85) {
    return x !== undefined && Math.abs(p.x - x) < d
  }
  mate(p: Runner) {
    return this.players.find((q) => q.team === p.team && q !== p && !q.rest)!
  }

  /** Action tenue : le mécanisme à portée, sinon se planter (l'Ancre partout, le Sauteur à un poteau). */
  private act(p: Runner, i: PadInput, dt: number) {
    const s = this.sec
    const m = this.mate(p)
    if ((p.state === 'plant' || p.state === 'pull') && (!i.act || !p.grounded)) {
      p.post = null
      this.set(p, p.grounded ? 'run' : 'fall')
    }
    if ((p.state === 'crank' || p.state === 'offer') && !i.act) this.set(p, 'run')
    if (p.state === 'tug' && this.lock?.holder !== p.idx) this.set(p, p.grounded ? 'run' : 'fall')
    if (p.state === 'tug' && p.actFresh && p.role === 'ancre') {
      this.set(p, 'plant')
      p.vx = 0
      this.emit({ type: 'catch', who: p.idx })
    }
    if (p.state === 'lever' && p.t > p.dur) {
      if (!this.leverDown) this.emit({ type: 'mech', id: 'levier', on: true })
      this.leverDown = true
      this.set(p, 'run')
    }
    if (p.state === 'gong' && p.t > p.dur) this.set(p, 'cheer')
    if (p.state === 'gong' && p.t > p.dur * 0.5 && !this.gongHits) {
      this.gongHits = 1
      this.emit({ type: 'gong', who: p.idx })
    }
    if (p.state === 'boost' && p.t > p.dur) this.set(p, 'run')
    if (p.state === 'prime') {
      if (m.state === 'prime') {
        for (const q of [p, m]) {
          this.leap(q, R.syncVy)
          q.vx = R.syncVx
          q.big = true
        }
        this.emit({ type: 'sync', who: p.idx })
      } else if (p.t > R.syncWait) this.set(p, 'run')
    }
    if (p.state !== 'run' || !p.grounded) return
    if (i.act) {
      if (this.near(p, s.crank) && !this.leverDown) {
        p.x = approach(p.x, s.crank! - 0.55, 3 * dt)
        p.face = 1
        if (Math.abs(p.x - s.crank! + 0.55) < 0.02) this.set(p, 'crank')
        else p.vx = 0
        return
      }
      if (p.actFresh && this.near(p, s.lever) && !this.leverDown) {
        p.x = s.lever! - 0.5
        p.face = 1
        return this.set(p, 'lever', R.leverTime)
      }
      const foot = s.boosts?.find((x) => this.near(p, x, 1))
      if (p.role === 'ancre' && foot !== undefined) {
        p.x = foot
        p.face = -1
        return this.set(p, 'offer')
      }
      if (p.actFresh && this.near(p, s.gong, 1.3) && Math.abs(m.x - s.gong!) < 6 && m.grounded) {
        p.x = s.gong! - 1.12
        p.face = 1
        return this.set(p, 'gong', R.gongTime)
      }
      const post = s.posts.find((q) => this.near(p, q.x, 0.9)) ?? null
      if (post || p.role === 'ancre') {
        p.post = post
        if (post) {
          p.x = post.x
          p.face = Math.sign((post.pulley?.[0] ?? post.x + (post.treuil ? 5 : -5)) - post.x)
        } else p.face = Math.sign(m.x - p.x) || 1
        return this.set(p, 'plant')
      }
    }
  }

  private leap(p: Runner, vy: number) {
    p.vy = vy
    p.grounded = null
    p.coyote = p.buffer = 0
    p.big = false
    this.set(p, 'jump')
  }

  private move(p: Runner, i: PadInput, dt: number) {
    if (p.state === 'climb') {
      // Bord d'une plateforme mobile : il emporte celui qui s'y hisse
      if (p.grip) {
        p.fromX += p.grip.moved
        p.fromY += p.grip.rose
        p.topY += p.grip.rose
      }
      const u = p.t / p.dur
      p.y = p.fromY + (p.topY - p.fromY) * smooth(u / 0.75)
      p.x = p.fromX + p.face * 0.82 * smooth((u - 0.45) / 0.55)
      if (u >= 1) {
        p.vx = p.face * 1.5
        p.vy = 0
        this.set(p, 'run')
        this.ground(p)
      }
      return
    }
    const s = this.sec
    const m = this.mate(p)
    const active = this.phase === 'ACTING'
    const air = !p.grounded
    const held = this.lock?.hung === p.idx
    const busy = !['run', 'jump', 'fall', 'swing', 'hoisted', 'boosted'].includes(p.state)
    const x = busy || !active ? 0 : i.x
    const top = R.run[p.role]
    if (p.state === 'tug') p.vx = Math.sign((this.lock?.pivot[0] ?? p.x) - p.x) * R.tugSpeed
    else if (!air) {
      const g = p.grounded!
      const push = x && Math.sign(x) === Math.sign(p.vx || x)
      if (g.glisse && !busy) p.vx = approach(p.vx, x * top - ((g.pente ?? 0) / (g.x1 - g.x0)) * R.glide, (push ? R.iceAccel : R.iceBrake) * dt)
      else p.vx = approach(p.vx, x * top, (push ? R.accel : R.brake) * dt)
      if (x && !busy) p.face = Math.sign(x)
    } else if (!held && x) {
      // Un grand élan n'est pas freiné par la vitesse de course
      const want = x * Math.max(top, p.big ? Math.abs(p.vx) : 0)
      p.vx = approach(p.vx, want, R.airAccel * dt)
      p.face = Math.sign(x)
    } else if (!held) p.vx = approach(p.vx, 0, 4 * dt)
    if (active && this.trap.id === 'vent' && this.trap.step === 'on' && p.x > s.trap.gust[0] && p.x < s.trap.gust[1] && !busy) p.vx -= (air ? R.gust : R.gust * 1.2) * dt

    if (active && !busy)
      s.cascades?.forEach((c, n) => {
        const f = p.x > c.x0 && p.x < c.x1 ? this.coule(n) : 0
        // Au bout de la corde, l'eau freine sans emporter
        p.vx -= R.cascade * (held ? 0.5 : air ? 1 : 4) * f * dt
        if (air) p.vy -= 6 * f * dt
      })

    p.coyote = air ? Math.max(0, p.coyote - dt) : R.coyote
    if (active && p.buffer > 0 && !busy) {
      const inSync = s.sync && p.grounded && p.x > s.sync[0] && p.x < s.sync[1] && m.x > s.sync[0] && m.x < s.sync[1] && m.grounded
      if (inSync) {
        p.buffer = p.vx = 0
        p.face = 1
        this.set(p, 'prime')
      } else if (p.role === 'sauteur' && m.state === 'offer' && Math.abs(m.x - p.x) < 1.5 && p.grounded) {
        // Courte échelle : le pied dans les mains, puis la poussée
        p.buffer = 0
        p.x = m.x - 0.68
        p.vx = 0
        p.face = 1
        this.set(p, 'boosted', R.boostTime)
        this.set(m, 'boost', R.boostTime + 0.35)
      } else if (held && this.lock!.hung === p.idx && p.state !== 'hoisted') {
        // Lâcher en balancement : la corde se libère, petit élan vers le haut
        this.lock = null
        this.free = R.freeTime
        p.vy += 2.6
        p.buffer = 0
        this.set(p, 'jump')
        p.big = true
      } else if (p.coyote > 0) {
        this.leap(p, R.jump[p.role])
        this.emit({ type: 'jump', who: p.idx })
      }
    }
    p.lift = p.state === 'boosted' ? boostLift(p.t) : 0
    if (p.state === 'boosted' && p.grounded && p.t > p.dur) {
      p.y += R.boostLift
      p.lift = 0
      this.leap(p, R.boostSpeed)
      p.big = true
      this.emit({ type: 'boost', who: p.idx })
    }
    if (!p.grounded) {
      if (p.state === 'jump' && !p.big && p.vy > 0 && !i.jump) p.vy -= p.vy * R.jumpCut * Math.min(1, dt * 60)
      p.vy = Math.max(-R.maxFall, p.vy - (p.vy > 0 || held ? R.gravity : R.fallGravity) * dt)
      if (p.state === 'jump' && p.vy < -2) this.set(p, 'fall')
      else if (busy) this.set(p, 'fall')
    }
    this.collide(p, dt)
    if (!p.grounded) this.ledge(p, held ? Math.sign(p.vx) || p.face : x)
  }

  private hitsX(p: Runner, q: Solid) {
    return p.x + R.half > q.x0 && p.x - R.half < q.x1
  }
  /** Repose le joueur sur ce qu'il a sous les pieds. */
  private ground(p: Runner) {
    p.grounded = this.solids.find((q) => q.on && this.hitsX(p, q) && Math.abs(dessus(q, p.x) - p.y) < 0.06) ?? null
    if (p.grounded) p.y = dessus(p.grounded, p.x)
  }
  private collide(p: Runner, dt: number) {
    const g = p.grounded
    if (g?.moved) p.x += g.moved
    // Horizontal
    p.x += p.vx * dt
    for (const q of this.solids) {
      const top = dessus(q, p.x)
      if (!q.on || q.thin || !this.hitsX(p, q) || p.y >= top - 1e-6 || p.y + R.height <= q.bottom) continue
      if ((g || q.pente) && top - p.y <= R.stepUp) {
        p.y = top
        continue
      }
      const left = p.x < (q.x0 + q.x1) / 2
      p.x = left ? q.x0 - R.half : q.x1 + R.half
      if (left ? p.vx > 0 : p.vx < 0) p.vx = 0
    }
    // Vertical
    const y0 = p.y
    if (g) {
      // Marches et petites descentes suivies sans décoller
      let best: Solid | null = null
      let at = 0
      for (const q of this.solids) {
        const top = dessus(q, p.x)
        if (!q.on || !this.hitsX(p, q) || top > p.y + R.stepUp || top < p.y - R.stepUp || (best && top <= at)) continue
        best = q
        at = top
      }
      if (best) {
        p.y = at
        p.vy = 0
        p.grounded = best
      } else {
        p.grounded = null
        p.vy = 0
        if (p.state === 'run') this.set(p, 'fall')
      }
    } else {
      p.y += p.vy * dt
      for (const q of this.solids) {
        if (!q.on || !this.hitsX(p, q)) continue
        const top = dessus(q, p.x)
        // Une plateforme qui monte a pu passer ses pieds pendant ce pas
        if (p.vy <= 0 && y0 >= top - 0.02 - Math.max(0, q.rose) - (q.kind === 'lame' ? 0.05 : 0) && p.y <= top) {
          p.y = top
          p.grounded = q
          p.landT = 0.25
          p.vy = 0
          p.big = false
          if (this.lock?.hung === p.idx) this.lock = null
          this.set(p, 'run')
          this.emit({ type: 'land', who: p.idx })
        } else if (!q.thin && p.vy > 0 && y0 + R.height <= q.bottom + 0.02 && p.y + R.height > q.bottom) {
          p.y = q.bottom - R.height
          p.vy = 0
        }
      }
    }
    if (p.grounded?.kind === 'planche' && p.grounded.t < 0) p.grounded.t = 0
  }

  /** Bord à portée de mains devant : se hisser. */
  private ledge(p: Runner, dir: number) {
    const d = Math.sign(dir)
    if (!d || p.vy > 0.8 || this.phase !== 'ACTING') return
    for (const q of this.solids) {
      if (!q.on || (q.kind !== 'sol' && q.kind !== 'pilier' && q.kind !== 'pont' && q.kind !== 'radeau' && q.kind !== 'baquet' && q.kind !== 'cran')) continue
      const edge = d > 0 ? q.x0 : q.x1
      const gap = (edge - p.x) * d
      const top = dessus(q, edge)
      const h = top - p.y
      if (gap < 0 || gap > 0.62 || h < R.ledgeMin || h > R.ledgeMax) continue
      // Place libre au-dessus
      const nx = edge + d * 0.4
      if (this.solids.some((o) => o.on && o !== q && !o.thin && nx + R.half > o.x0 && nx - R.half < o.x1 && dessus(o, nx) > top + 0.05 + (o.pente ? 0.2 : 0) && o.bottom < top + R.height)) continue
      if (this.lock?.hung === p.idx) this.lock = null
      this.free = Math.max(this.free, 0.4)
      p.face = d
      p.fromX = edge - d * 0.42
      p.fromY = p.y
      p.topY = top
      p.grip = q
      p.vx = p.vy = 0
      this.set(p, 'climb', h > 1.35 ? R.climbHigh : R.climbLow)
      this.emit({ type: 'climb', who: p.idx })
      return
    }
  }

  // ───────────── Corde ─────────────

  /** Appui de la corde : poulie du poteau, sinon l'arête du sol de celui qui tient. */
  private pivot(h: Runner, p: Runner): { at: [number, number]; pulley: boolean } | null {
    if (h.post?.pulley && (h.state === 'plant' || h.state === 'pull')) return { at: h.post.pulley, pulley: true }
    const g = h.grounded
    if (!g) return null
    // Sols bout à bout : l'arête est celle du bloc sous ses pieds
    const right = p.x > h.x
    return { at: [right ? g.x1 : g.x0, dessus(g, right ? g.x1 : g.x0) + 0.05], pulley: false }
  }
  private stepRope(dt: number) {
    const duo = this.duo
    const waist = (p: Runner): [number, number] => [p.x, p.y + R.waist]
    if (!this.lock && this.free <= 0)
      for (const h of duo) {
        const p = this.mate(h)
        if (!h.grounded || p.state === 'climb') continue
        const v = this.pivot(h, p)
        if (!v) continue
        const holds = h.state === 'plant' || h.state === 'pull'
        const swing = v.pulley && !p.grounded && Math.abs(p.x - v.at[0]) < 6
        const below = !p.grounded && p.vy < 0 && p.y < Math.min(h.y, p.floorY) - 0.7 && (p.x > h.grounded.x1 || p.x < h.grounded.x0)
        const lift = !v.pulley && holds && this.inputs[h.idx].jump && h.y - p.y > 1.2 && Math.abs(p.x - v.at[0]) < 2.5 && p.state !== 'boosted'
        if (!swing && !below && !lift) continue
        const w = waist(p)
        const hw = waist(h)
        this.lock = { holder: h.idx, hung: p.idx, pivot: v.at, pulley: v.pulley, len: Math.hypot(hw[0] - v.at[0], hw[1] - v.at[1]) + Math.hypot(w[0] - v.at[0], w[1] - v.at[1]) }
        if (lift) {
          p.grounded = null
          p.x = v.at[0] - Math.sign(v.at[0] - p.x || 1) * (R.half + 0.02)
        }
        this.set(p, lift ? 'hoisted' : 'swing')
        if (!holds) {
          this.set(h, 'tug')
          this.emit({ type: 'tug', who: h.idx })
        }
        break
      }
    const k = this.lock
    if (!k) return
    const h = this.players[k.holder]
    const p = this.players[k.hung]
    const holds = h.state === 'plant' || h.state === 'pull'
    if (!h.grounded || p.grounded || p.state === 'climb' || (k.pulley && !holds)) {
      this.lock = null
      if (h.state === 'tug') this.set(h, h.grounded ? 'run' : 'fall')
      return
    }
    const i = this.inputs[h.idx]
    if (holds) {
      const pull = i.jump
      const fast = h.post?.treuil ? R.winch : 1
      if (pull) k.len -= R.pullSpeed * fast * dt
      else if (i.y < 0) k.len += R.payOut * fast * dt
      if (pull !== (h.state === 'pull')) this.set(h, pull ? 'pull' : 'plant')
      if (pull && !k.pulley && p.state !== 'hoisted') this.set(p, 'hoisted')
      if (!pull && p.state === 'hoisted') this.set(p, 'swing')
    } else if (h.state !== 'tug') this.set(h, 'tug')
    if (p.state !== 'swing' && p.state !== 'hoisted') this.set(p, 'swing')
    const hw = waist(h)
    const r = Math.max(0.35, k.len - Math.hypot(hw[0] - k.pivot[0], hw[1] - k.pivot[1]))
    const [wx, wy] = waist(p)
    let nx = wx - k.pivot[0]
    let ny = wy - k.pivot[1]
    const d = Math.hypot(nx, ny) || 1e-3
    nx /= d
    ny /= d
    const pump = this.inputs[p.idx].x
    if (pump && p.state === 'swing') {
      // Élan donné le long de l'arc, tant que la corde n'est pas à l'horizontale
      const a = R.swingPump * pump * dt * Math.max(0, -ny)
      p.vx += a * -ny
      p.vy += a * nx
      p.face = Math.sign(pump)
    }
    if (d > r) {
      const vr = p.vx * nx + p.vy * ny
      if (vr > 0) {
        p.vx -= vr * nx
        p.vy -= vr * ny
      }
      // Replacé sur l'arc, sans entrer dans un mur
      const ox = p.x
      const oy = p.y
      p.x = k.pivot[0] + nx * r
      p.y = k.pivot[1] + ny * r - R.waist
      const bad = this.solids.some((q) => q.on && !q.thin && this.hitsX(p, q) && p.y < dessus(q, p.x) - 0.01 && p.y + R.height > q.bottom)
      if (bad) {
        // Contre la paroi : seule la hauteur suit la corde
        p.x = ox
        const gx = ox - k.pivot[0]
        p.y = Math.max(oy, k.pivot[1] - Math.sqrt(Math.max(0, r * r - gx * gx)) - R.waist)
        p.vy = Math.max(p.vy, 0)
      }
      p.vx *= 1 - 0.12 * dt
      p.vy *= 1 - 0.12 * dt
    }
    if (p.state === 'hoisted') this.ledge(p, Math.sign(h.x - p.x))
  }

  /** Orbes, points de reprise, chutes. */
  private touch(p: Runner) {
    const s = this.sec
    if (p.grounded) p.floorY = p.y
    s.orbs.forEach(([x, y], n) => {
      if (this.orbs[n] && Math.hypot(p.x - x, p.y + 0.9 - y) < 0.95) {
        this.orbs[n] = false
        p.orbs++
        this.emit({ type: 'orb', who: p.idx })
      }
    })
    s.checkpoints.forEach(([x, y], n) => {
      if (n > p.checkpoint && p.grounded && p.x >= x - 0.2 && Math.abs(p.y - y) < 0.3) p.checkpoint = n
    })
    const [cx, cy] = s.checkpoints[p.checkpoint]
    const wet = p.y < this.eau - R.drown && p.state !== 'climb' && p.state !== 'hoisted'
    if (wet) this.emit({ type: 'splash', who: p.idx })
    if (wet || p.y < Math.min(0, cy) - R.fallDepth) {
      p.falls++
      this.emit({ type: 'fall', who: p.idx })
      Object.assign(p, { x: cx, y: cy + 0.6, floorY: cy, vx: 0, vy: 0, grounded: null, face: 1, post: null, big: false })
      this.set(p, 'fall')
      this.free = 0.6
      if (this.lock?.hung === p.idx) this.lock = null
    }
  }
}
