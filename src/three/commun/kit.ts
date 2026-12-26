/**
 * Atelier des décors de Chat & Souris : on assemble des pièces simples (planches, tubes, treillis, profilés…) dans
 * un `Kit`, qui les fusionne par matière. Des milliers de pièces détaillées ne coûtent alors qu'un maillage par
 * matière. Les textures se répètent en mètres (UV à l'échelle du monde) ; chaque pièce a sa teinte (couleur de
 * sommet), assombrie vers le bas pour l'ancrer au sol.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface PartOpts {
  /** Rotations (rad), appliquées dans l'ordre Y, X, Z. */
  rx?: number
  ry?: number
  rz?: number
  color?: string
  /** Assombrissement du bas de la pièce (0 : aucun). */
  ao?: number
  /** Biseau des arêtes (m). */
  bevel?: number
  /** Taille de la texture en mètres (une répétition), ou 'fit' : la texture couvre chaque face. */
  uv?: number | 'fit'
  /** Décalage d'UV (varier les planches). */
  shift?: number
  seg?: number
}

type V3 = [number, number, number]
const UP = new THREE.Vector3(0, 1, 0)

/** Boîte aux 12 arêtes biseautées : chaque face garde ses UV, les biseaux prennent la lumière. */
function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  if (b <= 0) return new THREE.BoxGeometry(w, h, d).toNonIndexed()
  const s = new THREE.Shape()
  const x = w / 2 - b
  const y = h / 2 - b
  s.moveTo(-x, -y)
  s.lineTo(x, -y)
  s.lineTo(x, y)
  s.lineTo(-x, y)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 })
  g.translate(0, 0, -(d / 2 - b))
  return g.index ? g.toNonIndexed() : g
}

/** UV par projection selon la normale dominante, en mètres (ou ajustés à la boîte englobante). */
function boxUV(g: THREE.BufferGeometry, uv: number | 'fit', shift: number) {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  g.computeBoundingBox()
  const bb = g.boundingBox!
  const size = bb.getSize(new THREE.Vector3())
  const out = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    let u: number
    let v: number
    let su: number
    let sv: number
    if (ay >= ax && ay >= az) {
      u = p.getX(i) - bb.min.x
      v = bb.max.z - p.getZ(i)
      su = size.x
      sv = size.z
    } else if (ax >= az) {
      u = n.getX(i) > 0 ? bb.max.z - p.getZ(i) : p.getZ(i) - bb.min.z
      v = p.getY(i) - bb.min.y
      su = size.z
      sv = size.y
    } else {
      u = n.getZ(i) > 0 ? p.getX(i) - bb.min.x : bb.max.x - p.getX(i)
      v = p.getY(i) - bb.min.y
      su = size.x
      sv = size.y
    }
    out[i * 2] = uv === 'fit' ? u / (su || 1) : u / uv + shift
    out[i * 2 + 1] = uv === 'fit' ? v / (sv || 1) : v / uv + shift * 0.37
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2))
}

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]

  /** Pièces placées dans un repère local (position, rotation autour de y, échelle). */
  at(pos: V3, ry: number, fn: () => void, scale: V3 = [1, 1, 1]) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(...scale))
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m))
    fn()
    this.stack.pop()
  }

  /** Ajoute une géométrie quelconque, déjà orientée, à la position donnée. */
  add(mat: string, geo: THREE.BufferGeometry, pos: V3 = [0, 0, 0], o: PartOpts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    if (o.uv !== undefined) boxUV(g, o.uv, o.shift ?? 0)
    const p = g.getAttribute('position')
    g.computeBoundingBox()
    const y0 = g.boundingBox!.min.y
    const h = Math.max(1e-3, g.boundingBox!.max.y - y0)
    const c = new THREE.Color(o.color ?? '#ffffff')
    const ao = o.ao ?? 0
    const col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const k = 1 - ao * (1 - Math.min(1, (p.getY(i) - y0) / Math.min(h, 0.9)))
      col[i * 3] = c.r * k
      col[i * 3 + 1] = c.g * k
      col[i * 3 + 2] = c.b * k
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    )
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(m))
    const list = this.parts.get(mat)
    if (list) list.push(g)
    else this.parts.set(mat, [g])
  }

  /** Boîte centrée en (x, y, z). */
  box(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, o: PartOpts = {}) {
    const b = Math.min(o.bevel ?? 0, w / 3, h / 3, d / 3)
    this.add(mat, bevelBox(w, h, d, b), [x, y, z], { uv: 1, ...o })
  }

  /** Boîte posée : `y` est le dessous. */
  slab(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, o: PartOpts = {}) {
    this.box(mat, x, y + h / 2, z, w, h, d, o)
  }

  cyl(mat: string, x: number, y: number, z: number, r: number, h: number, o: PartOpts & { r2?: number; open?: boolean } = {}) {
    this.add(mat, new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 12, 1, o.open), [x, y, z], o)
  }

  sphere(mat: string, x: number, y: number, z: number, r: number, o: PartOpts & { sy?: number } = {}) {
    const g = new THREE.SphereGeometry(r, o.seg ?? 12, Math.max(6, Math.round((o.seg ?? 12) * 0.7)))
    if (o.sy) g.scale(1, o.sy, 1)
    this.add(mat, g, [x, y, z], o)
  }

  /** Tube (ou barre carrée avec `square`) d'un point à un autre. */
  bar(mat: string, a: V3, b: V3, r: number, o: PartOpts & { square?: boolean } = {}) {
    const A = new THREE.Vector3(...a)
    const B = new THREE.Vector3(...b)
    const len = A.distanceTo(B)
    if (len < 1e-4) return
    const g = o.square ? new THREE.BoxGeometry(r * 2, len, r * 2) : new THREE.CylinderGeometry(r, r, len, o.seg ?? 7, 1)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()))
    this.add(mat, g, A.add(B).multiplyScalar(0.5).toArray() as V3, { ...o, uv: o.uv ?? (o.square ? 1 : undefined) })
  }

  /** Tube cintré passant par des points (coudes arrondis). */
  pipe(mat: string, pts: V3[], r: number, o: PartOpts & { bend?: number } = {}) {
    const path = new THREE.CurvePath<THREE.Vector3>()
    const P = pts.map((p) => new THREE.Vector3(...p))
    const bend = o.bend ?? 0.12
    let cur = P[0]
    for (let i = 1; i < P.length; i++) {
      if (i === P.length - 1) {
        path.add(new THREE.LineCurve3(cur, P[i]))
        break
      }
      const inn = P[i].clone().add(P[i - 1].clone().sub(P[i]).normalize().multiplyScalar(bend))
      const out = P[i].clone().add(P[i + 1].clone().sub(P[i]).normalize().multiplyScalar(bend))
      path.add(new THREE.LineCurve3(cur, inn))
      path.add(new THREE.QuadraticBezierCurve3(inn, P[i], out))
      cur = out
    }
    this.add(mat, new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(6, P.length * 8), r, o.seg ?? 8), [0, 0, 0], o)
  }

  /** Poutre en treillis (4 membrures, croisillons sur les 4 faces) d'un point à un autre. */
  truss(mat: string, a: V3, b: V3, s = 0.3, o: PartOpts & { r?: number; step?: number } = {}) {
    const A = new THREE.Vector3(...a)
    const B = new THREE.Vector3(...b)
    const dir = B.clone().sub(A)
    const len = dir.length()
    dir.normalize()
    const side = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const u = new THREE.Vector3().crossVectors(dir, side).normalize().multiplyScalar(s / 2)
    const v = new THREE.Vector3().crossVectors(dir, u).normalize().multiplyScalar(s / 2)
    const r = o.r ?? 0.028
    const corner = (k: number) => u.clone().multiplyScalar(k === 0 || k === 3 ? 1 : -1).add(v.clone().multiplyScalar(k < 2 ? 1 : -1))
    const n = Math.max(1, Math.round(len / (o.step ?? s * 1.1)))
    for (let k = 0; k < 4; k++) {
      const c = corner(k)
      const c2 = corner((k + 1) % 4)
      this.bar(mat, A.clone().add(c).toArray() as V3, B.clone().add(c).toArray() as V3, r, { seg: 6, ...o })
      for (let i = 0; i < n; i++) {
        const p0 = A.clone().add(dir.clone().multiplyScalar((i * len) / n))
        const p1 = A.clone().add(dir.clone().multiplyScalar(((i + 1) * len) / n))
        const [q0, q1] = i % 2 ? [c, c2] : [c2, c]
        this.bar(mat, p0.add(q0).toArray() as V3, p1.add(q1).toArray() as V3, r * 0.55, { seg: 4, ...o })
      }
    }
  }

  /** Garde-corps en tubes : poteaux, lisses. */
  railing(mat: string, a: V3, b: V3, o: PartOpts & { h?: number; every?: number; rails?: number; r?: number; square?: boolean } = {}) {
    const h = o.h ?? 0.9
    const r = o.r ?? 0.025
    const A = new THREE.Vector3(...a)
    const B = new THREE.Vector3(...b)
    const n = Math.max(1, Math.round(A.distanceTo(B) / (o.every ?? 1.1)))
    for (let i = 0; i <= n; i++) {
      const p = A.clone().lerp(B, i / n)
      this.bar(mat, p.toArray() as V3, [p.x, p.y + h, p.z], r * (o.square ? 1.4 : 1), o)
    }
    const rails = o.rails ?? 2
    for (let k = 1; k <= rails; k++) {
      const y = (h * k) / rails
      this.bar(mat, [A.x, A.y + y, A.z], [B.x, B.y + y, B.z], k === rails ? r * 1.25 : r * 0.9, o)
    }
  }

  /**
   * Profil extrudé : `pts` dans le plan (avance, hauteur), largeur `w`. Le repère local avance vers +z ; sert aux
   * rampes, quarter-pipes et escaliers.
   */
  profile(mat: string, pts: [number, number][], w: number, pos: V3, ry: number, o: PartOpts = {}) {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 1 })
    g.translate(0, 0, -w / 2)
    // (avance, hauteur, largeur) → (z, y, x)
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2))
    this.add(mat, g, pos, { uv: 1, ...o, ry })
  }

  /** Nappe courbe posée sur un profil (dessus de rampe) : UV le long de la pente. */
  sheet(mat: string, pts: [number, number][], w: number, pos: V3, ry: number, o: PartOpts = {}) {
    const P: number[] = []
    const U: number[] = []
    let len = 0
    const acc = pts.map((p, i) => (len += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0))
    for (let i = 0; i < pts.length - 1; i++) {
      const [z0, y0] = pts[i]
      const [z1, y1] = pts[i + 1]
      const a = [-w / 2, y0, z0, 0, acc[i] / len]
      const b = [w / 2, y0, z0, 1, acc[i] / len]
      const c = [w / 2, y1, z1, 1, acc[i + 1] / len]
      const d = [-w / 2, y1, z1, 0, acc[i + 1] / len]
      const up = z1 > z0
      for (const t of up ? [a, d, c, a, c, b] : [a, c, d, a, b, c]) {
        P.push(t[0], t[1], t[2])
        U.push(t[3], t[4])
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
    g.computeVertexNormals()
    this.add(mat, g, pos, { ...o, uv: undefined, ry })
  }

  /** Panneau plat (décalcomanie, affiche) tourné vers +z avant rotation. */
  decal(mat: string, x: number, y: number, z: number, w: number, h: number, o: PartOpts = {}) {
    this.add(mat, new THREE.PlaneGeometry(w, h), [x, y, z], o)
  }

  torus(mat: string, x: number, y: number, z: number, R: number, r: number, o: PartOpts = {}) {
    this.add(mat, new THREE.TorusGeometry(R, r, 9, o.seg ?? 20), [x, y, z], o)
  }

  /** Un maillage par matière. */
  build(): { mat: string; geo: THREE.BufferGeometry }[] {
    const out = [...this.parts].map(([mat, list]) => {
      for (const g of list) if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2))
      const geo = mergeGeometries(list)
      if (!geo) throw new Error(`fusion impossible : ${mat}`)
      for (const g of list) g.dispose()
      return { mat, geo }
    })
    this.parts.clear()
    return out
  }
}
