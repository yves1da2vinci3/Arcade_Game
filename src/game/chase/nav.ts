/**
 * Navigation des bots de Chat & Souris : grille de 0,5 m sur chaque niveau (sol, plateformes, rampes), reliée par
 * des passages chiffrés en secondes (courir, sauter en bas, grimper, franchir, glisser dessous, sauter un vide).
 * `times` donne le temps pour rejoindre chaque case (Dijkstra) ; `path` remonte le chemin.
 */
import { CHASE } from './config'
import { freeAt, groundAt, HALF, STEP, topAt, type Level } from './arena'

const CELL = 0.5
const N = Math.round((HALF * 2) / CELL)
const R = 0.3

export type LinkKind = 'walk' | 'drop' | 'climb' | 'vault' | 'under' | 'jump'

interface Link {
  to: number
  cost: number
  kind: LinkKind
}

export interface NavNode {
  x: number
  y: number
  z: number
  links: Link[]
}

export interface Field {
  time: Float32Array
  prev: Int32Array
  kind: (LinkKind | null)[]
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

export class Nav {
  nodes: NavNode[] = []
  /** Temps moyen pour repartir de chaque case vers le reste de l'arène : grand dans les coins et les culs-de-sac. */
  trap: Float32Array
  private cells: number[][] = Array.from({ length: N * N }, () => [])

  constructor(private level: Level) {
    const at = (i: number) => -HALF + (i + 0.5) * CELL
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x = at(i)
        const z = at(j)
        const heights = new Set<number>([0])
        for (const s of level.surfaces) if (Math.abs(x - s.x) <= s.hw && Math.abs(z - s.z) <= s.hd) heights.add(topAt(s, x, z))
        for (const y of heights) {
          if (Math.abs(groundAt(level, x, z, y) - y) > 0.02 || !freeAt(level, x, z, R, y)) continue
          this.cells[i * N + j].push(this.nodes.length)
          this.nodes.push({ x, y, z, links: [] })
        }
      }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const a of this.cells[i * N + j]) this.link(a, i, j)
    this.trap = new Float32Array(this.nodes.length)
    for (let a = 0; a < this.nodes.length; a++) {
      const { time } = this.times(a)
      let sum = 0
      let n = 0
      for (const t of time) if (t < Infinity) {
        sum += t
        n++
      }
      this.trap[a] = sum / Math.max(1, n)
    }
  }

  private cell(i: number, j: number) {
    return i < 0 || j < 0 || i >= N || j >= N ? [] : this.cells[i * N + j]
  }

  private link(a: number, i: number, j: number) {
    const A = this.nodes[a]
    const add = (to: number, cost: number, kind: LinkKind) => A.links.push({ to, cost, kind })
    for (const [di, dj] of DIRS) {
      const diag = di !== 0 && dj !== 0
      const d1 = CELL * (diag ? Math.SQRT2 : 1)
      const near = this.cell(i + di, j + dj).find((b) => Math.abs(this.nodes[b].y - A.y) <= STEP)
      if (near !== undefined) {
        // En biais : les deux cases voisines doivent être libres, sinon on frotte un coin
        const open = !diag || [this.cell(i + di, j), this.cell(i, j + dj)].every((c) => c.some((b) => Math.abs(this.nodes[b].y - A.y) <= STEP))
        if (open) add(near, d1 / CHASE.run, 'walk')
        continue
      }
      if (diag) continue
      // Passage sans case voisine au même niveau : bord, obstacle ou vide
      const bar = this.level.obstacles.find((o) => o.kind === 'lowBar' && Math.abs(o.y - A.y) < 0.3 && this.crosses(o, A, di, dj, 1.6))
      const block = this.level.obstacles.find((o) => o.kind === 'vault' && Math.abs(o.y - A.y) < 0.3 && this.crosses(o, A, di, dj, 1))
      const tall = this.level.obstacles.some((o) => (o.kind === 'post' || o.kind === 'wallRun') && Math.abs(o.y - A.y) < 1.5 && this.crosses(o, A, di, dj, 1))
      if (tall) continue
      for (let k = 1; k <= 5; k++) {
        const d = k * CELL
        const to = this.cell(i + di * k, j + dj * k)
        const same = to.find((b) => Math.abs(this.nodes[b].y - A.y) <= STEP)
        if (same !== undefined && k > 1) {
          if (bar && k <= 3) add(same, d / CHASE.slideSpeed + 0.1, 'under')
          else if (block && k <= 5) add(same, CHASE.vaultTime + 0.15, 'vault')
          // Vide entre deux plateformes
          else if (!bar && !block && A.y > STEP && k <= 4) add(same, CHASE.jumpTime + 0.2, 'jump')
          break
        }
        if (bar || block) continue
        const up = to.find((b) => this.nodes[b].y > A.y + STEP && this.nodes[b].y - A.y <= CHASE.climbHighMax)
        if (up !== undefined && k <= 2) {
          const rise = this.nodes[up].y - A.y
          add(up, rise <= CHASE.climbUpMax ? CHASE.climbUpTime + 0.1 : CHASE.climbHighTime + 0.15, 'climb')
          break
        }
        const down = to.find((b) => this.nodes[b].y < A.y - STEP)
        if (down !== undefined && k <= 3 && !to.some((b) => this.nodes[b].y >= A.y - STEP)) {
          add(down, d / CHASE.run + 0.3, 'drop')
          break
        }
      }
    }
  }

  /** L'obstacle coupe-t-il la ligne partant de A vers (di, dj), à moins de `reach` ? */
  private crosses(o: { x: number; z: number; hw: number; hd: number }, A: NavNode, di: number, dj: number, reach: number) {
    const along = di ? (o.x - A.x) * di - o.hw : (o.z - A.z) * dj - o.hd
    const off = di ? Math.abs(o.z - A.z) - o.hd : Math.abs(o.x - A.x) - o.hw
    return along > -0.2 && along < reach && off < R
  }

  /** Case la plus proche d'un coureur. */
  nearest(x: number, y: number, z: number): number {
    const ci = Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / CELL)))
    const cj = Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / CELL)))
    let best = -1
    let bd = Infinity
    for (let rad = 0; rad <= 4; rad++) {
      for (let i = ci - rad; i <= ci + rad; i++)
        for (let j = cj - rad; j <= cj + rad; j++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== rad) continue
          for (const n of this.cell(i, j)) {
            const q = this.nodes[n]
            const d = Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 2
            if (d < bd) {
              bd = d
              best = n
            }
          }
        }
      if (best >= 0 && bd < (rad + 1) * CELL) break
    }
    return best < 0 ? 0 : best
  }

  /** Temps depuis `from` vers toutes les cases (au plus `max` s). `allow` : filtre de passage (fuite). */
  times(from: number, max = Infinity, allow?: (n: number, t: number) => boolean): Field {
    const n = this.nodes.length
    const time = new Float32Array(n).fill(Infinity)
    const prev = new Int32Array(n).fill(-1)
    const kind: (LinkKind | null)[] = Array(n).fill(null)
    // Files par tranche de 0,05 s : plus simple et plus rapide qu'un tas à cette taille
    const SLOT = 0.05
    const slots: number[][] = [[from]]
    time[from] = 0
    for (let s = 0; s < slots.length; s++) {
      const q = slots[s]
      if (!q) continue
      for (let k = 0; k < q.length; k++) {
        const a = q[k]
        const ta = time[a]
        if (Math.floor(ta / SLOT) !== s) continue
        for (const l of this.nodes[a].links) {
          const t = ta + l.cost
          if (t >= time[l.to] - 1e-6 || t > max || (allow && !allow(l.to, t))) continue
          time[l.to] = t
          prev[l.to] = a
          kind[l.to] = l.kind
          const b = Math.floor(t / SLOT)
          ;(slots[b] ??= []).push(l.to)
        }
      }
    }
    return { time, prev, kind }
  }

  /** Chemin depuis la source du champ jusqu'à `to` (source exclue). */
  path(f: Field, to: number): number[] {
    const out: number[] = []
    for (let n = to; n >= 0 && f.prev[n] >= 0; n = f.prev[n]) out.push(n)
    return out.reverse()
  }
}

const cache = new WeakMap<Level, Nav>()
export function navOf(level: Level): Nav {
  let n = cache.get(level)
  if (!n) cache.set(level, (n = new Nav(level)))
  return n
}
