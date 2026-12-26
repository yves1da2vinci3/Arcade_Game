/**
 * Raccord d'un geste au suivant, pour tout le corps. Au changement, l'écart entre la pose montrée (mains comprises) et la nouvelle
 * est relevé, avec sa vitesse, puis s'efface comme un ressort sans rebond. La pose montrée ne saute donc jamais, même quand
 * un geste en coupe un autre, et un seul clip joue à la fois.
 */
import * as THREE from 'three'

const CORPS = ['body', 'torso', 'chest', 'head', 'shL', 'elL', 'handL', 'shR', 'elR', 'handR', 'legL', 'kneeL', 'footL', 'legR', 'kneeR', 'footR']
/** Os suivant dans le membre : donne la direction de l'os. */
const SUITE: Record<string, string> = { shL: 'elL', elL: 'handL', shR: 'elR', elR: 'handR', legL: 'kneeL', kneeL: 'footL', legR: 'kneeR', kneeR: 'footR' }
const q = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const dir = new THREE.Vector3()
const old = new THREE.Vector3()
const v = new THREE.Vector3()

/** Rotation → vecteur (axe × angle), par le plus court chemin. */
function enVecteur(r: THREE.Quaternion, out: THREE.Vector3) {
  const s = r.w < 0 ? -1 : 1
  const n = Math.hypot(r.x, r.y, r.z)
  return n < 1e-7 ? out.set(0, 0, 0) : out.set(r.x, r.y, r.z).multiplyScalar((s * 2 * Math.atan2(n, Math.abs(r.w))) / n)
}
function enRotation(x: THREE.Vector3, out: THREE.Quaternion) {
  const a = x.length()
  return a < 1e-7 ? out.identity() : out.setFromAxisAngle(v.copy(x).divideScalar(a), a)
}

/** Ressort critique : `x` revient à zéro. */
function rappel(x: THREE.Vector3, d: THREE.Vector3, w: number, dt: number) {
  const e = Math.exp(-w * dt)
  v.copy(d).addScaledVector(x, w)
  x.addScaledVector(v, dt).multiplyScalar(e)
  d.addScaledVector(v, -w * dt).multiplyScalar(e)
}

/** Secondes par radian d'écart. */
const LENT = 0.15

interface Os {
  b: THREE.Object3D
  /** Pose du clip, rendue au mixeur avant l'image suivante : il n'écrit un os que si sa valeur change. */
  brut: THREE.Quaternion
  montre: THREE.Quaternion
  avant: THREE.Quaternion
  /**
   * Écart et sa vitesse. Pour un membre, `x` ne porte que la direction de l'os, par le plus court chemin ; sa torsion est à part (`t`) :
   * mêlées, elles feraient tournoyer le bras.
   */
  x: THREE.Vector3
  d: THREE.Vector3
  axe: THREE.Vector3 | null
  t: [x: number, v: number]
}

export class Raccord {
  private os: Os[]
  private corps: THREE.Object3D
  private p = { brut: new THREE.Vector3(), montre: new THREE.Vector3(), avant: new THREE.Vector3(), x: new THREE.Vector3(), d: new THREE.Vector3() }
  private coupe = false
  private pret = false
  private w = 20
  private duree = 0.2
  private dt = 1 / 60

  constructor(bones: Record<string, THREE.Object3D>) {
    this.corps = bones.body
    this.os = CORPS.filter((n) => bones[n]).map((n) => ({ b: bones[n], brut: bones[n].quaternion.clone(), montre: new THREE.Quaternion(), avant: new THREE.Quaternion(), x: new THREE.Vector3(), d: new THREE.Vector3(), axe: bones[SUITE[n]] ? bones[SUITE[n]].position.clone().normalize() : null, t: [0, 0] }))
    this.p.brut.copy(this.corps.position)
  }
  /** Avant le mixeur. */
  rendre() {
    for (const o of this.os) o.b.quaternion.copy(o.brut)
    this.corps.position.copy(this.p.brut)
  }
  /** Après le mixeur, avant les corrections de l'image. */
  relever() {
    for (const o of this.os) o.brut.copy(o.b.quaternion)
    this.p.brut.copy(this.corps.position)
  }
  /** Nouveau geste à cette image. `duree` : l'écart est effacé aux neuf dixièmes ; un grand écart prend plus longtemps, un bras ne fouette pas. */
  couper(duree: number) {
    this.coupe = true
    this.duree = duree
  }
  /** Pose finale de l'image calculée : y ajoute ce qui reste de l'écart. */
  poser(dt: number) {
    const cut = this.coupe && this.pret
    if (cut) {
      let ecart = 0
      for (const o of this.os) {
        enVecteur(q.copy(o.avant).invert().premultiply(o.montre), o.d).divideScalar(this.dt).clampLength(0, 7)
        if (o.axe) {
          dir.copy(o.axe).applyQuaternion(o.b.quaternion)
          old.copy(o.axe).applyQuaternion(o.montre)
          q2.setFromUnitVectors(dir, old)
          enVecteur(q2, o.x)
          // Ce qui reste une fois la direction rejointe : une rotation autour de l'os
          enVecteur(q.copy(o.b.quaternion).premultiply(q2).invert().premultiply(o.montre), v)
          o.t[0] = v.dot(old)
          o.t[1] = o.d.dot(old)
          o.d.addScaledVector(old, -o.t[1])
        } else enVecteur(q.copy(o.b.quaternion).invert().premultiply(o.montre), o.x)
        ecart = Math.max(ecart, o.x.length())
      }
      this.w = 3.9 / Math.max(this.duree, Math.min(0.34, ecart * LENT))
    }
    for (const o of this.os) {
      if (this.pret) rappel(o.x, o.d, this.w, dt)
      if (o.axe && this.pret) {
        const e = Math.exp(-this.w * dt)
        const k = o.t[1] + this.w * o.t[0]
        o.t[0] = (o.t[0] + k * dt) * e
        o.t[1] = (o.t[1] - this.w * k * dt) * e
        if (Math.abs(o.t[0]) > 1e-4) o.b.quaternion.premultiply(q.setFromAxisAngle(dir.copy(o.axe).applyQuaternion(o.b.quaternion), o.t[0]))
      }
      if (o.x.lengthSq() > 1e-8) o.b.quaternion.premultiply(enRotation(o.x, q))
      o.avant.copy(this.pret ? o.montre : o.b.quaternion)
      o.montre.copy(o.b.quaternion)
    }
    const { p, corps } = this
    if (cut) {
      p.x.subVectors(p.montre, corps.position)
      p.d.subVectors(p.montre, p.avant).divideScalar(this.dt).clampLength(0, 3)
    }
    if (this.pret) rappel(p.x, p.d, this.w, dt)
    corps.position.add(p.x)
    p.avant.copy(this.pret ? p.montre : corps.position)
    p.montre.copy(corps.position)
    this.coupe = false
    this.pret = true
    this.dt = Math.max(dt, 1 / 240)
    corps.updateWorldMatrix(true, true)
  }
}
