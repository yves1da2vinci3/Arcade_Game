/** Choix du perso et de l'équipe : fonctions pures, appelées par l'écran de la TV. Deux équipiers n'ont jamais le même perso. */
import { CHASE_CHAR_IDS, type ChaseCharId } from '../chase/types'
import type { RelaisPick, Team } from './types'

type List = RelaisPick[]
const other = (t: Team): Team => (t === 'A' ? 'B' : 'A')
const mates = (l: List, i: number) => l.filter((q, k) => k !== i && q.team === l[i].team)
/** Premier perso que personne n'a pris dans l'équipe. */
const libre = (l: List, i: number): ChaseCharId => CHASE_CHAR_IDS.find((c) => !mates(l, i).some((q) => q.char === c))!
const put = (l: List, i: number, p: Partial<RelaisPick>) => l.map((q, k) => (k === i ? { ...q, ...p } : q))
/** Change le perso de `i` si un équipier l'a déjà. */
const distinct = (l: List, i: number) => (mates(l, i).some((q) => q.char === l[i].char) ? put(l, i, { char: libre(l, i) }) : l)

/** Équipes de départ : celles de la partie précédente si possible, sinon les premiers arrivés ensemble. */
export function repartir(roster: { slot: number; bot?: unknown }[], last?: ({ char: ChaseCharId; team: Team } | undefined)[]): List {
  const half = roster.length / 2
  const teams = roster.map((_, i) => last?.[i]?.team)
  const count = (t: Team) => teams.filter((x) => x === t).length
  for (const t of ['A', 'B'] as Team[]) while (count(t) > half) teams[teams.lastIndexOf(t)] = undefined
  teams.forEach((t, i) => (teams[i] = t ?? (count('A') < half ? 'A' : 'B')))
  let list: List = roster.map((r, i) => ({ slot: r.slot, char: last?.[i]?.char ?? CHASE_CHAR_IDS[i % CHASE_CHAR_IDS.length], team: teams[i]!, wish: false, locked: false, bot: !!r.bot }))
  for (let i = list.length - 1; i >= 0; i--) list = distinct(list, i)
  return list
}

export function choisir(l: List, i: number, char: ChaseCharId, locked: boolean): List {
  if (l[i].locked) return l
  let out = put(l, i, { char })
  const same = out.findIndex((q, k) => k !== i && q.team === l[i].team && q.char === char)
  // Un bot cède son perso ; un joueur qui a verrouillé le garde
  if (same >= 0 && out[same].bot) out = distinct(out, same)
  else if (same >= 0 && out[same].locked) locked = false
  return locked ? put(out, i, { locked, wish: false }) : out
}

/** Échange avec un bot d'en face, sinon avec un joueur d'en face qui le demande aussi ; sinon la demande reste affichée. */
export function changerEquipe(l: List, i: number): List {
  const me = l[i]
  if (me.locked) return l
  const facing = (ok: (q: RelaisPick) => boolean) => l.findIndex((q) => q.team !== me.team && ok(q))
  let k = facing((q) => q.bot)
  if (k < 0) k = facing((q) => q.wish)
  if (k < 0) return put(l, i, { wish: !me.wish })
  const out = put(put(l, i, { team: other(me.team), wish: false }), k, { team: me.team, wish: false })
  // Dans chaque équipe, l'arrivant prend un autre perso si le sien est déjà pris ; un bot cède toujours le sien
  const bot = (n: number) => out.findIndex((q, j) => j !== n && q.bot && q.team === out[n].team && q.char === out[n].char)
  return [i, k].reduce((acc, n) => distinct(acc, bot(n) >= 0 ? bot(n) : n), out)
}

/** Fin du temps : tout le monde est verrouillé, avec un perso différent par équipier. */
export function verrouiller(l: List): List {
  let out = l
  l.forEach((p, i) => {
    if (!p.locked) out = distinct(out, i)
  })
  return out.map((p) => ({ ...p, locked: true, wish: false }))
}
