/**
 * Simulation de Dodgeball Royale, sans rendu : joueurs, balles, vies, attrapes, Super-Tir, bonus, bots.
 * Tourne sur la console ; les manettes n'envoient que des intentions (joystick, dash, attraper, lancer).
 * Repère du terrain : x vers la droite de l'écran, z vers la caméra (le haut de l'écran est -z).
 */
import type { BotLevel } from '../config'
import { BALL_RULES, ballCount, DODGE, DODGE_BOTS } from './config'
import { launcherOf, type LauncherMods } from './launchers'
import type { BallId, DodgePhase, DodgePlayerState, DodgeResult, DodgeSnapshot, LauncherId } from './types'

export interface DodgeSpec {
  slot: number
  name: string
  color: string
  launcher: LauncherId
  bot?: BotLevel
}

export interface DodgePlayer extends DodgeSpec {
  idx: number
  mods: LauncherMods
  x: number
  z: number
  /** Orientation (rad, 0 = vers -z, sens horaire vu du dessus). */
  face: number
  vx: number
  vz: number
  mx: number
  mz: number
  state: DodgePlayerState
  stateT: number
  lives: number
  /** Balle tenue (index), ou -1. */
  ball: number
  /** Instant (horloge sim) du début de charge, ou -1. */
  chargeAt: number
  dashCd: number
  dashT: number
  invuln: number
  boots: number
  pickupT: number
  wins: number
  offline: boolean
  gone: boolean
  /** Stats : toutes manches. */
  outs: number
  hits: number
  catches: number
  throws: number
  roundOuts: number
  // IA
  think: number
  aimAt: number
  holdFor: number
}

export type BallState = 'ground' | 'held' | 'flying'

export interface Ball {
  idx: number
  state: BallState
  x: number
  z: number
  /** Hauteur visuelle (m). */
  y: number
  vx: number
  vz: number
  owner: number
  thrower: number
  super: boolean
  bounces: number
  travelled: number
  curve: number
}

export interface DodgeBonus {
  x: number
  z: number
  t: number
}

export type DodgeEvent =
  | { type: 'phase'; phase: DodgePhase; round: number; winner?: number; reason?: 'last' | 'time' | 'draw' }
  | { type: 'throw'; who: number; super: boolean }
  | { type: 'hit'; attacker: number; target: number; x: number; z: number; super: boolean }
  | { type: 'catch'; who: number; thrower: number; x: number; z: number }
  | { type: 'out'; target: number; by: number }
  | { type: 'pickup'; who: number }
  | { type: 'dash'; who: number }
  | { type: 'charged'; who: number }
  | { type: 'bonusSpawn' }
  | { type: 'bonusPick'; who: number }
  | { type: 'over' }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

export class DodgeSim {
  players: DodgePlayer[]
  balls: Ball[] = []
  bonus: DodgeBonus | null = null
  phase: DodgePhase = 'intro'
  phaseT = 0
  round = 1
  time = DODGE.roundTime
  /** Horloge de la simulation (s). */
  clock = 0
  roundWinner = -1
  matchWinner = -1
  roomCode: string
  private bonusT = DODGE.bonusEvery
  private listeners = new Set<(e: DodgeEvent) => void>()
  private overSent = false

  constructor(roster: DodgeSpec[], opts: { roomCode?: string; ball?: BallId } = {}) {
    this.roomCode = opts.roomCode ?? ''
    // La balle de la partie module la vitesse des tirs et la fenêtre d'attrape de tous les joueurs
    const ball = BALL_RULES[opts.ball ?? 'classic']
    this.players = roster.map((r, idx) => {
      const base = launcherOf(r.launcher).mods
      const mods = { ...base, ballSpeed: base.ballSpeed * ball.speedMul, catchWindow: base.catchWindow * ball.catchMul }
      return {
        ...r,
        idx,
        mods,
        x: 0,
        z: 0,
        face: 0,
        vx: 0,
        vz: 0,
        mx: 0,
        mz: 0,
        state: 'idle',
        stateT: 0,
        lives: mods.lives,
        ball: -1,
        chargeAt: -1,
        dashCd: 0,
        dashT: 0,
        invuln: 0,
        boots: 0,
        pickupT: 0,
        wins: 0,
        offline: false,
        gone: false,
        outs: 0,
        hits: 0,
        catches: 0,
        throws: 0,
        roundOuts: 0,
        think: 0,
        aimAt: 0,
        holdFor: 0,
      }
    })
    this.resetRound()
  }

  on(fn: (e: DodgeEvent) => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit(e: DodgeEvent) {
    this.listeners.forEach((f) => f(e))
  }

  indexOf(slot: number) {
    return this.players.findIndex((p) => p.slot === slot)
  }

  setOffline(i: number, offline: boolean) {
    const p = this.players[i]
    if (!p) return
    p.offline = offline
    if (offline) {
      p.mx = 0
      p.mz = 0
    }
  }

  /** Joueur parti pour de bon : éliminé, il ne revient pas aux manches suivantes. */
  drop(i: number) {
    const p = this.players[i]
    if (!p || p.gone) return
    p.gone = true
    this.eliminate(p, -1)
  }

  private alive() {
    return this.players.filter((p) => !p.gone && p.lives > 0)
  }

  resetRound() {
    const n = this.players.length
    this.players.forEach((p, i) => {
      // Places réparties sur une ellipse, face au centre
      const a = (i / n) * Math.PI * 2 + Math.PI / 2
      p.x = Math.cos(a) * DODGE.halfW * 0.72
      p.z = Math.sin(a) * DODGE.halfD * 0.7
      p.face = Math.atan2(-p.x, p.z) + Math.PI
      p.vx = p.vz = p.mx = p.mz = 0
      p.lives = p.gone ? 0 : p.mods.lives
      p.state = p.gone ? 'out' : 'idle'
      p.stateT = 0
      p.ball = -1
      p.chargeAt = -1
      p.dashCd = p.dashT = p.invuln = p.boots = p.pickupT = 0
      p.roundOuts = 0
      p.think = rand(0.4, 1)
    })
    const nb = ballCount(n)
    this.balls = Array.from({ length: nb }, (_, idx) => ({
      idx,
      state: 'ground' as BallState,
      x: (idx - (nb - 1) / 2) * 1.6,
      z: 0,
      y: DODGE.ballRadius,
      vx: 0,
      vz: 0,
      owner: -1,
      thrower: -1,
      super: false,
      bounces: 0,
      travelled: 0,
      curve: 0,
    }))
    this.bonus = null
    this.bonusT = DODGE.bonusEvery * 0.6
    this.time = DODGE.roundTime
    this.roundWinner = -1
    this.phase = 'intro'
    this.phaseT = 0
    this.emit({ type: 'phase', phase: 'intro', round: this.round })
  }

  // ───────────────────────── Ordres ─────────────────────────

  private canAct(p: DodgePlayer) {
    return this.phase === 'play' && !p.gone && p.lives > 0 && p.state !== 'stun' && p.state !== 'out'
  }

  setInput(i: number, mx: number, mz: number) {
    const p = this.players[i]
    if (!p) return
    const len = Math.hypot(mx, mz)
    p.mx = len > 1 ? mx / len : mx
    p.mz = len > 1 ? mz / len : mz
  }

  dash(i: number, mx: number, mz: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.dashCd > 0 || p.state === 'dash') return
    let dx = mx
    let dz = mz
    if (Math.hypot(dx, dz) < 0.2) {
      dx = Math.sin(p.face)
      dz = -Math.cos(p.face)
    }
    const len = Math.hypot(dx, dz) || 1
    p.vx = (dx / len) * DODGE.dash.speed
    p.vz = (dz / len) * DODGE.dash.speed
    p.chargeAt = -1
    this.setState(p, 'dash')
    p.dashT = DODGE.dash.duration
    p.invuln = DODGE.dash.invuln
    p.dashCd = p.mods.dashCooldown
    this.emit({ type: 'dash', who: p.idx })
  }

  /** Posture d'attrape (mains vides). */
  catch(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball >= 0 || p.state === 'dash' || p.state === 'catch' || p.state === 'recover') return
    this.setState(p, 'catch')
  }

  throwPress(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash' || p.chargeAt >= 0) return
    p.chargeAt = this.clock
  }

  /** Relâcher : la charge est mesurée ici, depuis l'appui (un relâcher sans appui reçu = tir rapide). */
  throwRelease(i: number) {
    const p = this.players[i]
    if (!p || !this.canAct(p) || p.ball < 0 || p.state === 'dash') {
      if (p) p.chargeAt = -1
      return
    }
    const charge = p.chargeAt >= 0 ? clamp((this.clock - p.chargeAt) / DODGE.chargeTime, 0, 1) : 0
    p.chargeAt = -1
    this.launch(p, charge)
  }

  chargeOf(p: DodgePlayer) {
    return p.chargeAt >= 0 ? clamp((this.clock - p.chargeAt) / DODGE.chargeTime, 0, 1) : -1
  }

  /** Hôte : passer l'attente de fin de manche. */
  skipRoundEnd() {
    if (this.phase === 'roundEnd') this.phaseT = DODGE.roundEndTime
  }

  private setState(p: DodgePlayer, s: DodgePlayerState) {
    p.state = s
    p.stateT = 0
  }

  // ───────────────────────── Boucle ─────────────────────────

  step(rawDt: number) {
    const dt = Math.min(rawDt, 0.05)
    this.clock += dt
    this.phaseT += dt
    switch (this.phase) {
      case 'intro':
        if (this.phaseT >= DODGE.introTime) {
          this.phase = 'play'
          this.phaseT = 0
          this.emit({ type: 'phase', phase: 'play', round: this.round })
        }
        break
      case 'play':
        this.time = Math.max(0, this.time - dt)
        for (const p of this.players) if (p.bot) this.runAI(p, dt)
        for (const p of this.players) this.updatePlayer(p, dt)
        this.resolveBodies()
        this.updateBalls(dt)
        this.updateBonus(dt)
        this.checkRoundEnd()
        break
      case 'roundEnd':
        for (const p of this.players) this.updatePlayer(p, dt)
        this.updateBalls(dt)
        if (this.phaseT >= DODGE.roundEndTime) this.nextRound()
        break
      case 'matchEnd':
        for (const p of this.players) this.updatePlayer(p, dt)
        if (this.phaseT >= DODGE.matchEndTime && !this.overSent) {
          this.overSent = true
          this.emit({ type: 'over' })
        }
        break
    }
  }

  private updatePlayer(p: DodgePlayer, dt: number) {
    p.stateT += dt
    p.dashCd = Math.max(0, p.dashCd - dt)
    p.invuln = Math.max(0, p.invuln - dt)
    p.boots = Math.max(0, p.boots - dt)
    if (p.state === 'out') {
      p.vx = p.vz = 0
      return
    }
    const playing = this.phase === 'play'
    if (p.state === 'dash') {
      p.dashT -= dt
      if (p.dashT <= 0) {
        p.vx *= 0.25
        p.vz *= 0.25
        this.setState(p, 'idle')
      }
    } else if (p.state === 'stun') {
      p.vx *= 0.85
      p.vz *= 0.85
      if (p.stateT >= DODGE.stunTime) this.setState(p, 'idle')
    } else if (p.state === 'catch') {
      if (p.stateT >= p.mods.catchWindow) this.setState(p, 'recover')
    } else if (p.state === 'recover') {
      if (p.stateT >= DODGE.catchRecover) this.setState(p, 'idle')
    }

    if (p.state !== 'dash' && p.state !== 'stun') {
      const active = playing && !p.offline
      let speed = DODGE.moveSpeed * p.mods.move * (p.boots > 0 ? DODGE.bootsMul : 1)
      if (p.chargeAt >= 0) speed *= DODGE.chargeMove
      if (p.state === 'catch' || p.state === 'recover') speed *= 0.45
      const mx = active ? p.mx : 0
      const mz = active ? p.mz : 0
      const k = 1 - Math.exp(-dt * 14)
      p.vx += (mx * speed - p.vx) * k
      p.vz += (mz * speed - p.vz) * k
      const mag = Math.hypot(mx, mz)
      if (mag > 0.2) {
        const want = Math.atan2(mx, -mz)
        let d = want - p.face
        d = Math.atan2(Math.sin(d), Math.cos(d))
        p.face += d * Math.min(1, dt * 16)
        if (p.state === 'idle') p.state = 'move'
      } else if (p.state === 'move' && Math.hypot(p.vx, p.vz) < 0.3) p.state = 'idle'
    }

    p.x += p.vx * dt
    p.z += p.vz * dt
    const r = DODGE.bodyRadius
    p.x = clamp(p.x, -DODGE.halfW + r, DODGE.halfW - r)
    p.z = clamp(p.z, -DODGE.halfD + r, DODGE.halfD - r)

    if (playing && p.chargeAt >= 0 && this.clock - p.chargeAt >= DODGE.chargeTime && this.clock - p.chargeAt - dt < DODGE.chargeTime) {
      this.emit({ type: 'charged', who: p.idx })
    }

    // Ramassage auto : mains vides, à côté d'une balle au sol
    if (playing && p.ball < 0 && (p.state === 'idle' || p.state === 'move')) {
      const near = this.balls.find((b) => b.state === 'ground' && Math.hypot(b.x - p.x, b.z - p.z) < DODGE.pickupRadius)
      if (near) {
        p.pickupT += dt
        if (p.pickupT >= DODGE.pickupTime) {
          this.hold(p, near)
          this.emit({ type: 'pickup', who: p.idx })
        }
      } else p.pickupT = 0
    }
  }

  private hold(p: DodgePlayer, b: Ball) {
    b.state = 'held'
    b.owner = p.idx
    b.thrower = -1
    b.super = false
    b.vx = b.vz = 0
    p.ball = b.idx
    p.pickupT = 0
  }

  private dropBall(p: DodgePlayer) {
    if (p.ball < 0) return
    const b = this.balls[p.ball]
    b.state = 'ground'
    b.owner = -1
    b.vx = rand(-2, 2)
    b.vz = rand(-2, 2)
    p.ball = -1
    p.chargeAt = -1
  }

  private launch(p: DodgePlayer, charge: number) {
    const b = this.balls[p.ball]
    if (!b) return
    // Direction : le joystick, sinon la face ; légère aide à la visée vers l'adversaire le plus proche dans le cône
    let dx = p.mx
    let dz = p.mz
    if (Math.hypot(dx, dz) < 0.25) {
      dx = Math.sin(p.face)
      dz = -Math.cos(p.face)
    }
    let ang = Math.atan2(dx, -dz)
    if (!p.bot) ang = this.assist(p, ang)
    const isSuper = charge >= 0.999
    const k = charge < DODGE.chargeMin ? 0 : (charge - DODGE.chargeMin) / (1 - DODGE.chargeMin)
    const speed = DODGE.throwSpeed * p.mods.ballSpeed * (1 + (DODGE.superMul - 1) * k)
    b.state = 'flying'
    b.owner = -1
    b.thrower = p.idx
    b.super = isSuper
    b.bounces = isSuper ? p.mods.superBounce : 0
    b.travelled = 0
    b.curve = p.mods.curve * (Math.random() < 0.5 ? -1 : 1)
    b.x = p.x + Math.sin(ang) * (DODGE.bodyRadius + 0.3)
    b.z = p.z - Math.cos(ang) * (DODGE.bodyRadius + 0.3)
    b.y = 1.2
    b.vx = Math.sin(ang) * speed
    b.vz = -Math.cos(ang) * speed
    p.face = ang
    p.ball = -1
    p.throws += 1
    this.emit({ type: 'throw', who: p.idx, super: isSuper })
  }

  private assist(p: DodgePlayer, ang: number) {
    let best = ang
    let bestD = 0.45
    for (const o of this.players) {
      if (o === p || o.gone || o.lives <= 0) continue
      const a = Math.atan2(o.x - p.x, -(o.z - p.z))
      const d = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang)))
      if (d < bestD) {
        bestD = d
        best = a
      }
    }
    return ang + Math.atan2(Math.sin(best - ang), Math.cos(best - ang)) * 0.6
  }

  private resolveBodies() {
    const r2 = DODGE.bodyRadius * 2
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i]
      if (a.state === 'out') continue
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j]
        if (b.state === 'out') continue
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d > 0 && d < r2) {
          const push = (r2 - d) / 2
          a.x -= (dx / d) * push
          a.z -= (dz / d) * push
          b.x += (dx / d) * push
          b.z += (dz / d) * push
        }
      }
    }
  }

  private updateBalls(dt: number) {
    const W = DODGE.halfW - DODGE.ballRadius
    const D = DODGE.halfD - DODGE.ballRadius
    for (const b of this.balls) {
      if (b.state === 'held') {
        const p = this.players[b.owner]
        if (!p) {
          b.state = 'ground'
          continue
        }
        b.x = p.x + Math.sin(p.face + 0.9) * 0.45
        b.z = p.z - Math.cos(p.face + 0.9) * 0.45
        b.y = 1.05
        continue
      }
      if (b.state === 'ground') {
        const f = Math.exp(-dt * DODGE.groundFriction)
        b.vx *= f
        b.vz *= f
        b.x += b.vx * dt
        b.z += b.vz * dt
        b.y += (DODGE.ballRadius - b.y) * Math.min(1, dt * 8)
        if (Math.abs(b.x) > W) {
          b.x = Math.sign(b.x) * W
          b.vx *= -0.5
        }
        if (Math.abs(b.z) > D) {
          b.z = Math.sign(b.z) * D
          b.vz *= -0.5
        }
        continue
      }
      // En vol
      if (b.curve) {
        const c = b.curve * dt
        const vx = b.vx * Math.cos(c) - b.vz * Math.sin(c)
        const vz = b.vx * Math.sin(c) + b.vz * Math.cos(c)
        b.vx = vx
        b.vz = vz
      }
      const step = Math.hypot(b.vx, b.vz) * dt
      b.x += b.vx * dt
      b.z += b.vz * dt
      b.travelled += step
      b.y = Math.max(DODGE.ballRadius, 1.2 - Math.max(0, b.travelled - DODGE.throwRange * 0.6) * 0.15)
      let wall = false
      if (Math.abs(b.x) > W) {
        b.x = Math.sign(b.x) * W
        b.vx = -b.vx
        wall = true
      }
      if (Math.abs(b.z) > D) {
        b.z = Math.sign(b.z) * D
        b.vz = -b.vz
        wall = true
      }
      if (wall) {
        if (b.bounces > 0) b.bounces -= 1
        else this.ground(b, 0.25)
        continue
      }
      if (b.travelled > DODGE.throwRange) {
        this.ground(b, 0.35)
        continue
      }
      this.collideBall(b)
    }
  }

  private ground(b: Ball, keep: number) {
    b.state = 'ground'
    b.vx *= keep
    b.vz *= keep
    b.thrower = -1
    b.super = false
  }

  private collideBall(b: Ball) {
    // Lu avant ground(), qui efface le lanceur de la balle
    const by = b.thrower
    const thrower = this.players[by]
    // Attrape d'abord (rayon plus large), puis touche
    for (const p of this.players) {
      if (p.idx === by || p.state !== 'catch' || p.ball >= 0) continue
      if (Math.hypot(b.x - p.x, b.z - p.z) > DODGE.catchRadius * p.mods.catchRadius) continue
      this.hold(p, b)
      this.setState(p, 'idle')
      p.catches += 1
      this.emit({ type: 'catch', who: p.idx, thrower: by, x: p.x, z: p.z })
      if (thrower && thrower.lives > 0) this.damage(thrower, p.idx)
      return
    }
    for (const p of this.players) {
      if (p.idx === by || p.state === 'out' || p.gone || p.invuln > 0) continue
      if (Math.hypot(b.x - p.x, b.z - p.z) > DODGE.bodyRadius + DODGE.ballRadius) continue
      this.emit({ type: 'hit', attacker: by, target: p.idx, x: b.x, z: b.z, super: b.super })
      if (thrower) thrower.hits += 1
      const len = Math.hypot(b.vx, b.vz) || 1
      p.vx = (b.vx / len) * (b.super ? 6 : 3.5)
      p.vz = (b.vz / len) * (b.super ? 6 : 3.5)
      b.vx = -b.vx * 0.2 + rand(-1.5, 1.5)
      b.vz = -b.vz * 0.2 + rand(-1.5, 1.5)
      this.ground(b, 1)
      this.damage(p, by)
      return
    }
  }

  private damage(p: DodgePlayer, by: number) {
    p.lives = Math.max(0, p.lives - 1)
    if (p.lives <= 0) {
      this.eliminate(p, by)
      return
    }
    this.dropBall(p)
    this.setState(p, 'stun')
  }

  private eliminate(p: DodgePlayer, by: number) {
    p.lives = 0
    this.dropBall(p)
    this.setState(p, 'out')
    const killer = this.players[by]
    if (killer && killer !== p) {
      killer.outs += 1
      killer.roundOuts += 1
    }
    this.emit({ type: 'out', target: p.idx, by })
  }

  private updateBonus(dt: number) {
    if (this.bonus) {
      this.bonus.t += dt
      const taker = this.players.find((p) => p.state !== 'out' && Math.hypot(p.x - this.bonus!.x, p.z - this.bonus!.z) < 0.8)
      if (taker) {
        taker.boots = DODGE.bootsTime
        this.bonus = null
        this.bonusT = DODGE.bonusEvery
        this.emit({ type: 'bonusPick', who: taker.idx })
      }
      return
    }
    this.bonusT -= dt
    if (this.bonusT <= 0) {
      this.bonus = { x: rand(-DODGE.halfW * 0.5, DODGE.halfW * 0.5), z: rand(-DODGE.halfD * 0.5, DODGE.halfD * 0.5), t: 0 }
      this.emit({ type: 'bonusSpawn' })
    }
  }

  // ───────────────────────── Manches ─────────────────────────

  private checkRoundEnd() {
    const alive = this.alive()
    if (alive.length > 1 && this.time > 0) return
    let winner: DodgePlayer | undefined
    let reason: 'last' | 'time' | 'draw' = 'last'
    if (alive.length === 1) winner = alive[0]
    else if (alive.length === 0) reason = 'draw'
    else {
      reason = 'time'
      winner = [...alive].sort((a, b) => b.lives - a.lives || b.roundOuts - a.roundOuts || a.idx - b.idx)[0]
    }
    if (winner) winner.wins += 1
    this.roundWinner = winner?.idx ?? -1
    this.players.forEach((p) => {
      p.chargeAt = -1
      p.mx = p.mz = 0
    })
    const done = (winner && winner.wins >= DODGE.roundsToWin) || this.round >= DODGE.maxRounds || this.players.filter((p) => !p.gone).length < 2
    this.phaseT = 0
    if (done) {
      this.phase = 'matchEnd'
      const ranked = this.ranked()
      this.matchWinner = ranked[0]?.idx ?? -1
      this.emit({ type: 'phase', phase: 'matchEnd', round: this.round, winner: this.matchWinner })
    } else {
      this.phase = 'roundEnd'
      this.emit({ type: 'phase', phase: 'roundEnd', round: this.round, winner: this.roundWinner, reason })
    }
  }

  private nextRound() {
    this.round += 1
    this.resetRound()
  }

  private ranked() {
    return [...this.players].sort((a, b) => b.wins - a.wins || b.outs - a.outs || b.hits - a.hits || a.idx - b.idx)
  }

  // ───────────────────────── Bots ─────────────────────────

  private runAI(p: DodgePlayer, dt: number) {
    if (p.state === 'out' || p.gone) return
    const lv = DODGE_BOTS[p.bot ?? 'normal']
    const enemies = this.players.filter((o) => o !== p && o.state !== 'out' && !o.gone)
    if (!enemies.length) return
    const near = enemies.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a))

    // Réflexes : une balle arrive sur moi
    if (p.ball < 0 && p.state !== 'catch' && p.state !== 'recover' && p.state !== 'dash') {
      for (const b of this.balls) {
        if (b.state !== 'flying' || b.thrower === p.idx) continue
        const rx = p.x - b.x
        const rz = p.z - b.z
        const sp = Math.hypot(b.vx, b.vz) || 1
        const along = (rx * b.vx + rz * b.vz) / sp
        if (along <= 0) continue
        const tti = along / sp
        const miss = Math.abs((rx * b.vz - rz * b.vx) / sp)
        if (tti > 0.45 || miss > 1.1) continue
        if (p.aimAt !== b.idx + 100) {
          p.aimAt = b.idx + 100 // une seule décision par balle
          const roll = Math.random()
          if (roll < lv.catchChance) this.catch(p.idx)
          else if (roll < lv.catchChance + lv.dodgeChance) this.dash(p.idx, -b.vz / sp, b.vx / sp)
        }
        break
      }
    }

    p.think -= dt
    if (p.ball >= 0) {
      // Balle en main : se placer, charger peut-être, tirer
      const d = Math.hypot(near.x - p.x, near.z - p.z)
      const want = 4.5
      let mx = 0
      let mz = 0
      if (d > want + 1) {
        mx = (near.x - p.x) / d
        mz = (near.z - p.z) / d
      } else if (d < want - 1.5) {
        mx = -(near.x - p.x) / d
        mz = -(near.z - p.z) / d
      } else {
        mx = -(near.z - p.z) / d * 0.6
        mz = (near.x - p.x) / d * 0.6
      }
      this.setInput(p.idx, mx, mz)
      if (p.chargeAt < 0 && p.think <= 0) {
        p.holdFor = Math.random() < lv.superChance ? DODGE.chargeTime + 0.05 : rand(0, 0.15)
        p.chargeAt = this.clock
      }
      if (p.chargeAt >= 0 && this.clock - p.chargeAt >= p.holdFor) {
        const err = (Math.random() - 0.5) * 2 * lv.aimErr
        const ang = Math.atan2(near.x - p.x, -(near.z - p.z)) + err
        p.face = ang
        p.mx = 0
        p.mz = 0
        this.throwRelease(p.idx)
        p.think = rand(lv.think[0], lv.think[1]) + 0.3
      }
      return
    }
    // Mains vides : vers la balle libre la plus proche, sinon tourner autour
    if (p.think > 0) return
    p.think = rand(lv.think[0], lv.think[1])
    const free = this.balls.filter((b) => b.state === 'ground')
    if (free.length) {
      const b = free.reduce((a, c) => (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? c : a))
      const d = Math.hypot(b.x - p.x, b.z - p.z) || 1
      this.setInput(p.idx, (b.x - p.x) / d, (b.z - p.z) / d)
    } else {
      const d = Math.hypot(near.x - p.x, near.z - p.z) || 1
      const side = p.idx % 2 ? 1 : -1
      this.setInput(p.idx, (-(near.z - p.z) / d) * side * 0.7 - (near.x - p.x) / d * 0.3, ((near.x - p.x) / d) * side * 0.7 - (near.z - p.z) / d * 0.3)
    }
  }

  // ───────────────────────── Sorties ─────────────────────────

  snapshot(): DodgeSnapshot {
    return {
      phase: this.phase,
      round: this.round,
      time: this.time,
      players: this.players.map((p) => ({
        slot: p.slot,
        name: p.name,
        color: p.color,
        launcher: p.launcher,
        lives: p.lives,
        maxLives: p.mods.lives,
        state: p.state,
        holding: p.ball >= 0,
        charge: this.chargeOf(p),
        dashCd: p.mods.dashCooldown ? p.dashCd / p.mods.dashCooldown : 0,
        boots: p.boots,
        wins: p.wins,
        bot: p.bot,
        offline: p.offline || undefined,
      })),
    }
  }

  result(): DodgeResult {
    const ranked = this.ranked()
    const ranking = ranked.map((p, i) => ({
      slot: p.slot,
      name: p.name,
      color: p.color,
      launcher: p.launcher,
      bot: p.bot,
      rank: i + 1,
      wins: p.wins,
      outs: p.outs,
      hits: p.hits,
      catches: p.catches,
      throws: p.throws,
    }))
    const titles: { label: string; slot: number }[] = []
    const best = (key: 'outs' | 'catches' | 'hits') => [...this.players].sort((a, b) => b[key] - a[key])[0]
    const sniper = best('outs')
    if (sniper?.outs) titles.push({ label: 'Sniper', slot: sniper.slot })
    const velcro = best('catches')
    if (velcro?.catches) titles.push({ label: 'Mains de velcro', slot: velcro.slot })
    const acc = [...this.players].filter((p) => p.throws >= 3).sort((a, b) => b.hits / b.throws - a.hits / a.throws)[0]
    if (acc) titles.push({ label: 'Œil de lynx', slot: acc.slot })
    return { winner: ranked[0]?.slot ?? -1, ranking, titles }
  }
}
