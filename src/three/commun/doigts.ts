/**
 * Doigts des persos (os `dig…`, scripts/add-fingers.mjs ou Studio 3D). Les captures n'ont pas de doigts : leur flexion est réglée
 * ici selon l'action, main par main.
 *
 * Les os n'ont pas de rotation de repos. La main du modèle est au repos à demi ouverte : `curl` 0 la laisse ainsi, 1 ferme le
 * poing, -0,4 la tend.
 */
import * as THREE from 'three'

const NAMES = ['Index', 'Middle', 'Ring', 'Pinky'] as const
/** Flexion de chaque phalange à `curl` 1 (rad), en plus de la courbure de repos. */
const FLEX = [1.0, 1.25, 0.8]
const THUMB = [0.45, 0.6, 0.6]

interface Digit {
  bones: THREE.Object3D[]
  axis: THREE.Vector3
  /** Écartement : axe et part de chaque doigt (index vers le pouce, auriculaire à l'opposé). */
  fan: number
  /** Écart de repos vers l'index (rad), repris quand la main se ferme : les doigts se rejoignent. */
  splay: number
  thumb: boolean
}

export interface HandRig {
  hand: THREE.Object3D
  /** Repère de repos de la main (repère de l'os) : vers les doigts, sortie de la paume, vers l'index. */
  dir: THREE.Vector3
  normal: THREE.Vector3
  across: THREE.Vector3
  /** Centre de la paume, sur la peau. */
  palm: THREE.Vector3
  digits: Digit[]
  curl: number
  spread: number
  /** Pouce : flexion à part (négative : écarté dans le plan de la paume). */
  thumb: number
}

/** Main articulée, ou null si le modèle n'a pas de doigts. */
export function handRig(bones: Record<string, THREE.Object3D>, side: 'L' | 'R'): HandRig | null {
  const hand = bones['hand' + side]
  const base = NAMES.map((n) => bones[`dig${n}1${side}`]).filter(Boolean)
  if (!hand || base.length < 2) return null
  const dir = base.reduce((s, b) => s.add(b.position), new THREE.Vector3()).divideScalar(base.length)
  const knuckles = dir.clone()
  dir.normalize()
  const across = base[0].position.clone().sub(base[base.length - 1].position)
  across.addScaledVector(dir, -across.dot(dir)).normalize()
  const normal = new THREE.Vector3().crossVectors(dir, across).multiplyScalar(side === 'L' ? 1 : -1)
  const digits: Digit[] = []
  for (const n of [...NAMES, 'Thumb']) {
    const d = [1, 2, 3].map((k) => bones[`dig${n}${k}${side}`]).filter(Boolean)
    if (d.length < 3) continue
    const along = d[1].position.clone().normalize()
    const thumb = n === 'Thumb'
    // Le pouce se ferme en travers de la paume, les autres vers elle
    const to = thumb ? normal.clone().multiplyScalar(0.6).addScaledVector(across, -0.8) : normal
    digits.push({ bones: d, axis: new THREE.Vector3().crossVectors(along, to).normalize(), fan: thumb ? 0 : [0.16, 0.03, -0.08, -0.2][NAMES.indexOf(n as (typeof NAMES)[number])], splay: thumb ? 0 : Math.asin(along.dot(across)), thumb })
  }
  return { hand, dir, normal, across, palm: knuckles.multiplyScalar(0.72).addScaledVector(normal, 0.018), digits, curl: 0, spread: 0, thumb: 0 }
}

/** Règle le centre de la paume sur la vraie épaisseur de la main : `pts`, sommets de l'os de la main (repère de l'os). */
export function fitPalm(h: HandRig, pts: THREE.Vector3[]) {
  const mid = h.palm.dot(h.dir)
  const c = h.palm.clone().addScaledVector(h.normal, -h.palm.dot(h.normal))
  const d = pts.filter((p) => Math.abs(p.dot(h.dir) - mid) < 0.025 && Math.abs(p.clone().sub(c).dot(h.across)) < 0.025).map((p) => p.dot(h.normal)).sort((a, b) => a - b)
  if (d.length > 3) h.palm.copy(c).addScaledVector(h.normal, d[Math.floor(d.length * 0.92)])
}

const q = new THREE.Quaternion()

/**
 * Ferme (`curl` 1) ou ouvre (-0,4) la main ; `spread` 1 écarte les doigts. `k` : part du chemin faite à cette image. `thumb` :
 * flexion du pouce, celle des doigts par défaut.
 */
export function setHand(h: HandRig | null | undefined, curl: number, spread: number, k = 1, thumb = curl) {
  if (!h) return
  h.thumb += (thumb - h.thumb) * k
  h.curl += (curl - h.curl) * k
  h.spread += (spread - h.spread) * k
  for (const d of h.digits) {
    const flex = d.thumb ? THUMB : FLEX
    // Vers l'index quand le doigt tourne autour de la sortie de paume : même sens des deux côtés grâce au repère de la main
    q.setFromAxisAngle(h.normal, (d.fan * h.spread - d.splay * Math.max(0, h.curl)) * (d.bones[0].name.endsWith('L') ? 1 : -1))
    d.bones.forEach((b, i) => {
      b.quaternion.setFromAxisAngle(d.axis, flex[i] * (d.thumb ? h.thumb : h.curl))
      if (i === 0) b.quaternion.premultiply(q)
    })
  }
}

const mid = new THREE.Vector3()
const ax = new THREE.Vector3()
const tipW = new THREE.Vector3()
const boneQ = new THREE.Quaternion()
/** Centre (monde) d'une balle de rayon `r` posée dans la main : contre la paume et la base des doigts. */
export function ballInPalm(h: HandRig, r: number, out: THREE.Vector3) {
  h.hand.getWorldQuaternion(boneQ)
  ax.copy(h.normal).addScaledVector(h.dir, 0.45).normalize().applyQuaternion(boneQ)
  return h.hand.localToWorld(out.copy(h.palm)).addScaledVector(ax, r)
}
/** Ferme la main sur une balle (centre `c`, rayon `r`, monde) : les doigts s'arrêtent quand leur bout la touche. `k` : part du chemin faite à cette image. */
export function gripBall(h: HandRig | null | undefined, c: THREE.Vector3, r: number, k: number) {
  if (!h) return
  const old = [h.curl, h.spread, h.thumb]
  const close = (thumb: boolean) => {
    let v = -0.4
    for (; v < 0.8; v += 0.1) {
      if (thumb) setHand(h, h.curl, 0.8, 1, v + 0.1)
      else setHand(h, v + 0.1, 0.8, 1, h.thumb)
      h.hand.updateWorldMatrix(false, true)
      let near = Infinity
      for (const d of h.digits) {
        if (d.thumb !== thumb) continue
        for (const u of [0, 0.7]) near = Math.min(near, d.bones[2].localToWorld(tipW.copy(d.bones[2].position).multiplyScalar(u)).distanceTo(mid.copy(c)) - r - 0.008)
      }
      if (near < 0) break
    }
    return v
  }
  const thumb = close(true)
  const curl = close(false)
  ;[h.curl, h.spread, h.thumb] = old
  setHand(h, curl, 0.8, k, thumb)
  h.hand.updateWorldMatrix(false, true)
}
