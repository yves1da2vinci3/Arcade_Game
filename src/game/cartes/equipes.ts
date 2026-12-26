/** Choix de la mascotte et, au Kem's, de l'équipe : fonctions pures, appelées par l'écran de la TV. */
import { AVATAR_IDS, type AvatarId } from '../quiz/types'
import { melange, type Rng } from './paquets'
import type { CartesPick, Equipe } from './types'

type Liste = CartesPick[]
const autre = (e: Equipe): Equipe => (e === 'A' ? 'B' : 'A')
const pose = (l: Liste, i: number, p: Partial<CartesPick>) => l.map((q, k) => (k === i ? { ...q, ...p } : q))

/** Départ : mascottes et équipes de la partie précédente si possible ; sinon une mascotte différente chacun, premiers arrivés ensemble. */
export function depart(roster: { slot: number; bot?: unknown }[], avant?: (Pick<CartesPick, 'avatar' | 'equipe'> | undefined)[]): Liste {
  const moitie = Math.ceil(roster.length / 2)
  const eq = roster.map((_, i) => avant?.[i]?.equipe)
  const nb = (e: Equipe) => eq.filter((x) => x === e).length
  for (const e of ['A', 'B'] as Equipe[]) while (nb(e) > moitie) eq[eq.lastIndexOf(e)] = undefined
  eq.forEach((e, i) => (eq[i] = e ?? (nb('A') < moitie ? 'A' : 'B')))
  const pris = new Set(avant?.map((a) => a?.avatar))
  const libres = AVATAR_IDS.filter((a) => !pris.has(a))
  return roster.map((r, i) => ({ slot: r.slot, avatar: avant?.[i]?.avatar ?? libres.shift() ?? AVATAR_IDS[i], equipe: eq[i]!, veut: false, locked: false, bot: !!r.bot }))
}

/** Une mascotte par joueur : un bot cède la sienne, un joueur qui a verrouillé la garde. */
export function choisir(l: Liste, i: number, avatar: AvatarId, locked: boolean): Liste {
  if (l[i].locked) return l
  let out = pose(l, i, { avatar })
  const k = out.findIndex((q, j) => j !== i && q.avatar === avatar)
  if (k >= 0 && out[k].bot) out = pose(out, k, { avatar: AVATAR_IDS.find((a) => !out.some((q) => q.avatar === a))! })
  else if (k >= 0 && out[k].locked) locked = false
  return locked ? pose(out, i, { locked, veut: false }) : out
}

/** Échange avec un bot d'en face, sinon avec un joueur d'en face qui le demande aussi ; sinon la demande reste affichée. */
export function changer(l: Liste, i: number): Liste {
  const moi = l[i]
  if (moi.locked) return l
  const face = (ok: (q: CartesPick) => boolean) => l.findIndex((q) => q.equipe !== moi.equipe && ok(q))
  let k = face((q) => q.bot)
  if (k < 0) k = face((q) => q.veut)
  if (k < 0) return pose(l, i, { veut: !moi.veut })
  return pose(pose(l, i, { equipe: autre(moi.equipe), veut: false }), k, { equipe: moi.equipe, veut: false })
}

/** L'hôte mélange les duos : toujours une répartition différente de celle à l'écran. */
export function melanger(l: Liste, rng: Rng = Math.random): Liste {
  const cle = (eq: Equipe[]) => eq.map((e) => (e === eq[0] ? 0 : 1)).join('')
  const avant = l.map((p) => p.equipe)
  let eq = avant
  for (let k = 0; k < 40 && cle(eq) === cle(avant); k++) eq = melange(avant, rng)
  return l.map((p, i) => ({ ...p, equipe: eq[i], veut: false }))
}

/** Fin du temps : tout le monde est verrouillé, une mascotte chacun. */
export function verrouiller(l: Liste): Liste {
  const pris = new Set(l.filter((p) => p.locked).map((p) => p.avatar))
  return l.map((p) => {
    const avatar = p.locked || !pris.has(p.avatar) ? p.avatar : AVATAR_IDS.find((a) => !pris.has(a) && !l.some((q) => q.avatar === a))!
    pris.add(avatar)
    return { ...p, avatar, locked: true, veut: false }
  })
}
