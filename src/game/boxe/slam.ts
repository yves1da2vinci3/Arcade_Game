/**
 * Body slam (saisie réussie) : trajectoire de la victime, partagée par la simulation (point de chute) et le rendu
 * (vol de la victime, Boxer.tsx). Le lanceur joue Grab And Slam sur place (scripts/build-fight-anims.mjs) : il
 * soulève la victime au-dessus de son épaule, pivote et la plaque au sol derrière sa position de départ.
 * Pendant le vol, la poitrine de la victime suit les mains du lanceur, et la victime joue la chute `fall`.
 */
import { RULES } from './config'
import { CHARACTERS, PATIN_LOOK, type CharacterId } from './characters'

/** Échelle d'affichage des boxeurs (BOXER_SCALE, src/three/Boxer.tsx). */
const VIEW_SCALE = 1.3

/**
 * Mains du lanceur (milieu des deux poignets) pendant le soulevé, de la reprise à l'impact, en 7 instants égaux :
 * repère du lanceur au début de la saisie (x à sa gauche, y en haut, z devant), unités du modèle.
 * Imprimé par build-fight-anims.mjs (« mains pendant le soulevé ») : à reprendre si le clip change.
 */
const SLAM_PATH: [number, number, number][] = [
  [-0.1, 1.14, 0.42],
  [-0.11, 1.18, 0.4],
  [-0.05, 1.35, 0.32],
  [0.05, 1.37, -0.06],
  [0.01, 1.07, -0.28],
  [-0.14, 0.64, -0.24],
  [-0.13, 0.53, -0.09],
]

/** Poitrine de la victime pendant la chute `fall` (0 → 1), dans son repère : elle bascule sur sa gauche. */
const FALL_CHEST: [number, number, number][] = [
  [0.09, 1.18, -0.15],
  [0.24, 0.87, 0.04],
  [0.82, 0.34, -0.06],
  [0.95, 0.17, -0.46],
]

/** Plaquée un peu au-delà des mains, pour ne pas tomber dans les genoux du lanceur (unités du modèle). */
const LAND_BEYOND = 0.3

const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u))
  return k * k * (3 - 2 * k)
}

/** Point d'une suite de points répartis également sur 0..1. */
function along(path: [number, number, number][], u: number): [number, number, number] {
  const k = Math.min(1, Math.max(0, u)) * (path.length - 1)
  const i = Math.min(path.length - 2, Math.floor(k))
  const w = k - i
  const a = path[i]
  const b = path[i + 1]
  return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w]
}

const unitOf = (char: CharacterId, dummy?: boolean) => VIEW_SCALE * (dummy ? PATIN_LOOK.scale : CHARACTERS[char].look.scale)

export interface SlamBody {
  x: number
  z: number
  char: CharacterId
  dummy?: boolean
}

/**
 * Racine de la victime à l'avancement `u` du vol (0 : soulevée, 1 : au sol), repère du ring. `facing` : orientation
 * du lanceur pendant la prise ; la victime garde la sienne (face au lanceur au départ), sa chute la couche sur le côté.
 */
export function slamVictim(g: SlamBody & { facing: number }, v: SlamBody, u: number, out = { x: 0, y: 0, z: 0, facing: 0 }) {
  const ug = unitOf(g.char, g.dummy)
  const uv = unitOf(v.char, v.dummy)
  const [hx, hy, hz] = along(SLAM_PATH, u)
  const [cx, cy, cz] = along(FALL_CHEST, u)
  const s = Math.sin(g.facing)
  const c = Math.cos(g.facing)
  // Mains du lanceur, repère du ring ; au sol, un peu au-delà dans l'axe du lanceur retourné
  const beyond = LAND_BEYOND * smooth((u - 0.6) / 0.4)
  const lx = hx * ug
  const lz = (hz - beyond) * ug
  const px = g.x + lx * c + lz * s
  const pz = g.z - lx * s + lz * c
  // La victime regarde le lanceur : son repère est celui du lanceur retourné
  const facing = g.facing + Math.PI
  const vs = Math.sin(facing)
  const vc = Math.cos(facing)
  out.facing = facing
  out.x = px - (cx * vc + cz * vs) * uv
  out.z = pz - (-cx * vs + cz * vc) * uv
  // Soulevée tant que les mains sont au-dessus de sa poitrine ; posée au sol à l'impact
  out.y = Math.max(0, hy * ug - cy * uv) * (1 - smooth((u - 0.7) / 0.3))
  const h = RULES.ringHalf
  out.x = Math.min(h, Math.max(-h, out.x))
  out.z = Math.min(h, Math.max(-h, out.z))
  return out
}

/** Avancement du vol d'après l'horloge du lanceur (s depuis la prise) ; négatif : encore tenue devant lui. */
export const slamProgress = (t: number) => (t - RULES.grab.tech) / (RULES.grab.slam - RULES.grab.tech)
