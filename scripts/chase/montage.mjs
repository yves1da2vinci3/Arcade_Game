/**
 * Montage de gestes à partir de vraies captures (bibliotheque.glb), sur le squelette de jeu de Blaze.
 *
 * Une `Piste` est une suite d'images à 60 i/s dans le repère du sol, avec le vrai déplacement du corps (x à la
 * gauche du perso, y en haut, z devant). On prend des extraits, on les raccorde, on tient les appuis et les prises
 * par IK, puis `ecrire` sépare le trajet au sol (confié à la simulation) du geste sur place.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import { forward, framesOut, sampleClip, solveReach } from '../models/keyed.mjs'
import { readAnimation, removeAnimations, skeleton, writeAnimation } from '../models/transfer.mjs'

export const FPS = 60
const D2R = Math.PI / 180
export const V = (x, y, z) => new Vector3(x, y, z)
export const doux = (t, a = 0, b = 1) => {
  const u = b === a ? (t >= b ? 1 : 0) : Math.min(1, Math.max(0, (t - a) / (b - a)))
  return u * u * u * (u * (6 * u - 15) + 10)
}
/** Poids 0 → 1 → 0 : monte de a à b, redescend de c à d. */
export const creneau = (t, a, b, c, d) => doux(t, a, b) * (1 - doux(t, c, d))
/** Courbe lissée (Hermite monotone) par des clés [[t, valeur ou tableau]…]. */
export function courbe(cles, t) {
  const val = (k) => [cles[k][1]].flat()
  const n = cles.length
  if (n === 1 || t <= cles[0][0]) return val(0)
  if (t >= cles[n - 1][0]) return val(n - 1)
  let i = 0
  while (cles[i + 1][0] < t) i++
  const h = cles[i + 1][0] - cles[i][0]
  const u = (t - cles[i][0]) / h
  const pente = (k, c) => (val(k + 1)[c] - val(k)[c]) / (cles[k + 1][0] - cles[k][0])
  const tan = (k, c) => {
    if (k === 0 || k === n - 1) return 0
    const a = pente(k - 1, c)
    const b = pente(k, c)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  return val(i).map((a, c) => {
    const b = val(i + 1)[c]
    return a * (2 * u ** 3 - 3 * u * u + 1) + b * (3 * u * u - 2 * u ** 3) + h * (tan(i, c) * (u ** 3 - 2 * u * u + u) + tan(i + 1, c) * (u ** 3 - u * u))
  })
}
const autre = (n) => n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L'))
const CHAIN = { handL: ['shL', 'elL'], handR: ['shR', 'elR'], footL: ['legL', 'kneeL'], footR: ['legR', 'kneeR'] }

export class Banc {
  constructor(doc) {
    this.doc = doc
    const os = skeleton(doc)
    this.vrai = os
    // L'os `body` part du sol : une piste suit le milieu des hanches, pour que mélanges et rotations tournent autour du bassin
    const at = (n) => new Vector3(...os.find((b) => b.name === n).node.getTranslation())
    this.hanches = at('legL').add(at('legR')).multiplyScalar(0.5)
    this.sk = os.map((b) => (b.parent === 'body' ? { ...b, node: { getTranslation: () => at(b.name).sub(this.hanches).toArray() } } : b))
    this.clips = new Map()
  }
  clip(nom) {
    if (!this.clips.has(nom)) {
      const c = readAnimation(this.doc, nom)
      if (!c) throw new Error(`capture absente : ${nom}`)
      this.clips.set(nom, c)
    }
    return this.clips.get(nom)
  }
  /** Extrait [t0, t1] d'une capture ; `reps` : [[instant du geste, instant de la capture]…] pour changer le rythme. */
  prendre(nom, t0, t1, { dur = t1 - t0, reps } = {}) {
    const c = this.clip(nom)
    if (reps) dur = reps[reps.length - 1][0]
    const n = Math.round(dur * FPS) + 1
    const poses = []
    for (let i = 0; i < n; i++) {
      const t = i / FPS
      const p = sampleClip(c, this.sk, reps ? courbe(reps, t)[0] : dur > 0 ? t0 + ((t1 - t0) * t) / dur : t0)
      p.body.add(this.hanches.clone().applyQuaternion(p.rot.get('body')))
      poses.push(p)
    }
    return new Piste(this.sk, poses)
  }
  /** Une image tenue `dur` secondes. */
  tenir(nom, t, dur) {
    return this.prendre(nom, t, t, { dur })
  }
}

export class Piste {
  constructor(sk, poses) {
    this.sk = sk
    this.poses = poses
  }
  get n() {
    return this.poses.length
  }
  get dur() {
    return (this.n - 1) / FPS
  }
  copie() {
    return new Piste(this.sk, this.poses.map((p) => ({ rot: new Map([...p.rot].map(([k, q]) => [k, q.clone()])), body: p.body.clone() })))
  }
  couper(a, b = this.dur) {
    const c = this.copie()
    c.poses = c.poses.slice(Math.round(a * FPS), Math.round(b * FPS) + 1)
    return c
  }
  /** Prolonge la dernière image jusqu'à `dur`. */
  etendre(dur) {
    const c = this.copie()
    while (c.dur < dur - 1e-6) {
      const p = c.poses[c.n - 1]
      c.poses.push({ rot: new Map([...p.rot].map(([k, q]) => [k, q.clone()])), body: p.body.clone() })
    }
    return c
  }
  fk(i) {
    return forward(this.poses[i], this.sk)
  }
  os(i, nom) {
    return this.fk(i).P.get(nom)
  }
  /** Cap des hanches à l'image i (0 : vers +z). */
  cap(i, a = 'legR', b = 'legL') {
    const { P } = this.fk(i)
    const x = P.get(b).clone().sub(P.get(a))
    return Math.atan2(-x.z, x.x)
  }
  /** Tourne autour de l'origine (rad) puis déplace. */
  placer({ x = 0, y = 0, z = 0, cap = 0 }) {
    const q = new Quaternion().setFromAxisAngle(V(0, 1, 0), cap)
    for (const p of this.poses) {
      p.body.applyQuaternion(q).add(V(x, y, z))
      p.rot.set('body', q.clone().multiply(p.rot.get('body')))
    }
    return this
  }
  /** Image `i` au-dessus de l'origine, hanches (ou `cap` donné) vers +z. */
  recentrer(i = 0, cap = this.cap(i)) {
    this.placer({ cap: -cap })
    const b = this.poses[i].body
    return this.placer({ x: -b.x, z: -b.z })
  }
  /** Tourne la piste pour que son trajet, du début à l'image `i`, aille vers +z. */
  versDevant(i = this.n - 1) {
    const d = this.poses[i].body.clone().sub(this.poses[0].body)
    this.placer({ cap: -Math.atan2(d.x, d.z) })
    const b = this.poses[0].body
    return this.placer({ x: -b.x, z: -b.z })
  }
  miroir() {
    for (const p of this.poses) {
      const r = new Map()
      for (const [k, q] of p.rot) r.set(autre(k), new Quaternion(q.x, -q.y, -q.z, q.w))
      p.rot = r
      p.body.x *= -1
    }
    return this
  }
  /** Étire le déplacement au sol (x, z) autour de la première image. */
  etirer(kz, kx = kz) {
    const o = this.poses[0].body.clone()
    for (const p of this.poses) {
      p.body.x = o.x + (p.body.x - o.x) * kx
      p.body.z = o.z + (p.body.z - o.z) * kz
    }
    return this
  }
  /** Raccorde `b` : les `f` dernières secondes d'ici jouent avec les `f` premières de `b`, posée au même endroit et au même cap. */
  puis(b, f = 0.2, { cap = true, hauteur = true } = {}) {
    b = b.copie()
    const m = Math.round(f * FPS)
    const i0 = this.n - 1 - m
    const mi = Math.round(m / 2)
    if (cap) b.placer({ cap: this.cap(i0 + mi) - b.cap(mi) })
    const d = this.poses[i0 + mi].body.clone().sub(b.poses[mi].body)
    b.placer({ x: d.x, z: d.z })
    const out = this.copie()
    for (let k = 0; k <= m; k++) {
      const w = doux(k, 0, m)
      const p = out.poses[i0 + k]
      const q = b.poses[Math.min(k, b.n - 1)]
      for (const [n, r] of p.rot) r.slerp(q.rot.get(n), w)
      const y = p.body.y
      p.body.lerp(q.body, w)
      if (!hauteur) p.body.y = y
    }
    out.poses.push(...b.poses.slice(m + 1))
    return out
  }
  /** Mélange avec `b` (même repère, même durée) sur des os ; `w(t)`. */
  fondre(b, w, os = null, bassin = !os) {
    this.poses.forEach((p, i) => {
      const k = w(i / FPS)
      if (k <= 0) return
      const q = b.poses[Math.min(i, b.n - 1)]
      for (const n of os ?? p.rot.keys()) p.rot.get(n).slerp(q.rot.get(n), k)
      if (bassin) p.body.lerp(q.body, k)
    })
    return this
  }
  /** Décalage du corps par clés [[t, [x, y, z]]…]. */
  decaler(cles) {
    this.poses.forEach((p, i) => p.body.add(V(...courbe(cles, i / FPS))))
    return this
  }
  /** Bassin placé par rapport à celui de `autre` : écart [x, z] par clés, avec un poids. */
  suivre(autre, cles, w = () => 1) {
    this.poses.forEach((p, i) => {
      const k = w(i / FPS)
      const [x, z] = courbe(cles, i / FPS)
      const a = autre.poses[Math.min(i, autre.n - 1)].body
      p.body.x += (a.x + x - p.body.x) * k
      p.body.z += (a.z + z - p.body.z) * k
    })
    return this
  }
  /** Hauteur du bassin imposée par clés, avec un poids. */
  hauteur(cles, w = () => 1) {
    this.poses.forEach((p, i) => {
      const k = w(i / FPS)
      p.body.y += (courbe(cles, i / FPS)[0] - p.body.y) * k
    })
    return this
  }
  /** Rotation ajoutée à un os (degrés, axes du parent ; `body` : axes du monde) par clés. */
  tourner(os, cles) {
    this.poses.forEach((p, i) => {
      const d = courbe(cles, i / FPS)
      p.rot.get(os).premultiply(new Quaternion().setFromEuler(new Euler(d[0] * D2R, d[1] * D2R, d[2] * D2R, 'YXZ')))
    })
    return this
  }
  /** Penche ou tourne tout le corps (degrés, axes du monde) sans bouger les pieds. */
  pencher(cles) {
    const avant = this.copie()
    this.tourner('body', cles)
    for (const pied of ['footL', 'footR']) this.atteindre(pied, (i) => avant.os(i, pied), () => 1, { sens: (i) => avant.fk(i).W.get(pied) })
    return this
  }
  /**
   * Main ou pied amené à une cible. `cible(i, fk)` : point du monde ; `w(t)` : poids ; coude ou genou : là où il est déjà,
   * ou vers `pole` (monde). La main ou le pied garde son orientation dans le monde.
   */
  atteindre(bout, cible, w = () => 1, { pole = null, garder = true, sens = null } = {}) {
    const [haut, mil] = CHAIN[bout]
    this.poses.forEach((p, i) => {
      const k = w(i / FPS)
      if (k <= 1e-4) return
      const { W, P } = this.fk(i)
      const c = cible(i, { W, P })
      const but = P.get(bout).clone().lerp(c, k)
      const S = P.get(haut)
      const axe = P.get(bout).clone().sub(S).normalize()
      const genou = P.get(mil).clone().sub(S)
      genou.sub(axe.clone().multiplyScalar(genou.dot(axe)))
      // Membre presque tendu : plier vers l'avant de la cuisse, ou l'arrière du bras
      const secours = V(0, bout.startsWith('hand') ? -1 : 0, bout.startsWith('hand') ? -0.3 : 1).applyQuaternion(W.get(bout.startsWith('hand') ? 'chest' : 'body'))
      const dir = genou.length() > 0.03 ? genou.normalize() : secours
      if (pole) dir.lerp((typeof pole === 'function' ? pole(i, { W, P }) : V(...pole)).clone().normalize(), k)
      const wb = sens ? sens(i) : W.get(bout).clone()
      solveReach(p, this.sk, bout, but, dir)
      if (garder) {
        const { W: W2 } = this.fk(i)
        p.rot.set(bout, W2.get(mil).clone().invert().multiply(wb))
      }
    })
    return this
  }
  /** Pied planté de a à b : à sa place moyenne sur la fenêtre (ou `en`), à la hauteur `y` ; entrée et sortie en `f` s. */
  planter(pied, a, b, { en = null, y = null, f = 0.08 } = {}) {
    const i0 = Math.max(0, Math.round(a * FPS))
    const i1 = Math.min(this.n - 1, Math.round(b * FPS))
    const c = V(0, 0, 0)
    for (let i = i0; i <= i1; i++) c.add(this.os(i, pied))
    c.multiplyScalar(1 / (i1 - i0 + 1))
    if (en) c.set(en[0], c.y, en[1])
    if (y !== null) c.y = y
    return this.atteindre(pied, () => c, (t) => creneau(t, a - f, a, b, b + f))
  }
  /** Pointe du pied sous le sol (à genoux, en poussée) : la cheville plie, comme les orteils de la capture que le squelette n'a pas. */
  pointes(semelle = 0.085, long = 0.15) {
    this.poses.forEach((p, i) => {
      const { P, W } = this.fk(i)
      for (const c of ['L', 'R']) {
        const q = W.get(`foot${c}`)
        const h = P.get(`foot${c}`).y
        const bout = V(0, -semelle, long).applyQuaternion(q)
        if (h + bout.y >= 0) continue
        // Tourne dans le plan vertical du pied jusqu'à ce que la pointe touche (70° au plus)
        const plat = V(bout.x, 0, bout.z)
        const axe = plat.lengthSq() > 1e-6 ? V(plat.z, 0, -plat.x).normalize() : V(1, 0, 0).applyQuaternion(q)
        let k = 0
        while (k < 1.2 && h + bout.clone().applyAxisAngle(axe, -k).y < 0) k += 0.02
        const w = new Quaternion().setFromAxisAngle(axe, -k).multiply(q)
        p.rot.set(`foot${c}`, W.get(`knee${c}`).clone().invert().multiply(w))
      }
    })
    return this
  }
  /** Rien sous le sol : le corps monte d'une courbe lissée si une partie passe dessous. */
  sol(rayons = { body: 0.11, chest: 0.13, head: 0.1, handL: 0.03, handR: 0.03, elL: 0.045, elR: 0.045, kneeL: 0.065, kneeR: 0.065, footL: 0.085, footR: 0.085 }, lisse = 0.08) {
    this.pointes()
    const d = this.poses.map((_, i) => {
      const { P, W } = this.fk(i)
      // Pied incliné vers l'arrière : c'est le talon qui touche, pas l'aplomb de la cheville
      const bouts = ['footL', 'footR'].flatMap((o) => [-0.06].map((z) => -P.get(o).y - V(0, -(rayons[o] ?? 0.085), z).applyQuaternion(W.get(o)).y))
      return Math.max(0, ...bouts, ...Object.entries(rayons).map(([o, r]) => r - P.get(o).y))
    })
    const m = Math.round(lisse * FPS)
    // Maximum glissant puis moyenne : jamais moins que le besoin
    const mx = d.map((_, i) => Math.max(...d.slice(Math.max(0, i - m), i + m + 1)))
    this.poses.forEach((p, i) => {
      const s = mx.slice(Math.max(0, i - m), i + m + 1)
      p.body.y += s.reduce((a, b) => a + b, 0) / s.length
    })
    return this
  }
  /** Lisse les rotations et le bassin (moyenne gaussienne, écart type en s), avec un poids. */
  lisser(s, w = () => 1) {
    const src = this.copie().poses
    const m = Math.ceil(2.5 * s * FPS)
    this.poses.forEach((p, i) => {
      const k = w(i / FPS)
      if (k <= 0) return
      const acc = new Map([...p.rot.keys()].map((n) => [n, [0, 0, 0, 0]]))
      const b = V(0, 0, 0)
      let tot = 0
      for (let j = -m; j <= m; j++) {
        const q = src[Math.min(this.n - 1, Math.max(0, i + j))]
        const g = Math.exp(-0.5 * (j / FPS / s) ** 2)
        tot += g
        b.addScaledVector(q.body, g)
        for (const [n, r] of q.rot) {
          const a = acc.get(n)
          const sg = r.dot(src[i].rot.get(n)) < 0 ? -g : g
          a[0] += r.x * sg
          a[1] += r.y * sg
          a[2] += r.z * sg
          a[3] += r.w * sg
        }
      }
      p.body.lerp(b.multiplyScalar(1 / tot), k)
      for (const [n, a] of acc) p.rot.get(n).slerp(new Quaternion(...a).normalize(), k)
    })
    return this
  }
}

/**
 * Écrit la piste dans `doc` à 30 i/s sous le nom `nom`. `surPlace` : le bassin reste au-dessus de l'origine, et le trajet
 * au sol est rendu ([[x, z]…] à 30 i/s). `sim(t)` : loi de déplacement que la simulation applique, retirée du clip ;
 * `simCap(t)` : cap (rad) qu'elle donne au perso.
 */
export function ecrire(banc, doc, nom, piste, { surPlace = true, sim = null, simCap = null } = {}) {
  const poses = piste.copie().poses.filter((_, i) => i % 2 === 0)
  const trajet = poses.map((p) => [p.body.x, p.body.z])
  if (sim) poses.forEach((p, i) => p.body.sub(V(...sim(i / 30))))
  else if (surPlace) for (const p of poses) p.body.x = p.body.z = 0
  if (simCap)
    poses.forEach((p, i) => {
      const q = new Quaternion().setFromAxisAngle(V(0, 1, 0), -simCap(i / 30))
      p.body.applyQuaternion(q)
      p.rot.get('body').premultiply(q)
    })
  for (const p of poses) p.body.sub(banc.hanches.clone().applyQuaternion(p.rot.get('body')))
  const { rot, bodyT } = framesOut(piste.sk, poses)
  removeAnimations(doc, [nom])
  writeAnimation(doc, nom, poses.map((_, i) => i / 30), rot, bodyT)
  return trajet
}

// ───────────── Mesures à deux corps ─────────────

/** Capsules du corps : [os a, os b, rayon]. */
export const CAPSULES = [
  ['body', 'torso', 0.13],
  ['torso', 'chest', 0.13],
  ['chest', 'head', 0.1],
  ['head', 'head', 0.11],
  ['legL', 'kneeL', 0.075],
  ['legR', 'kneeR', 0.075],
  ['kneeL', 'footL', 0.055],
  ['kneeR', 'footR', 0.055],
  ['shL', 'elL', 0.05],
  ['shR', 'elR', 0.05],
  ['elL', 'handL', 0.04],
  ['elR', 'handR', 0.04],
]
/** Distance entre deux segments. */
function segments(a, b, c, d) {
  const u = b.clone().sub(a)
  const v = d.clone().sub(c)
  const w = a.clone().sub(c)
  const A = u.dot(u) + 1e-9
  const B = u.dot(v)
  const C = v.dot(v) + 1e-9
  const D = u.dot(w)
  const E = v.dot(w)
  const den = A * C - B * B
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * E - C * D) / den)) : 0
  let t = (B * s + E) / C
  if (t < 0) {
    t = 0
    s = Math.min(1, Math.max(0, -D / A))
  } else if (t > 1) {
    t = 1
    s = Math.min(1, Math.max(0, (B - D) / A))
  }
  return a.clone().addScaledVector(u, s).distanceTo(c.clone().addScaledVector(v, t))
}
/** Les trois plus fortes traversées entre deux corps à l'image i : [[profondeur, a, b]…]. */
export function traversees(a, b, i, seuil = 0.02) {
  const A = a.fk(i).P
  const B = b.fk(i).P
  const out = []
  for (const [p, q, r] of CAPSULES) for (const [s, t, k] of CAPSULES) {
    const d = r + k - segments(A.get(p), A.get(q), B.get(s), B.get(t))
    if (d > seuil) out.push([+d.toFixed(2), `${p}-${q}`, `${s}-${t}`])
  }
  return out.sort((x, y) => y[0] - x[0]).slice(0, 3)
}
