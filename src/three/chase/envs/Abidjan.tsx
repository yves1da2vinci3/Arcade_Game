/**
 * Toits d'Abidjan : toit-terrasse au soleil couchant, blocs de béton à deux niveaux couverts de graffitis,
 * quarter-pipes, tour d'échafaudage et passerelles ; quartier, palmiers, lagune et Plateau tout autour.
 */
import { useMemo } from 'react'
import { LatheGeometry, Vector2 } from 'three'
import { chaseArenaOf } from '../../../game/chase/arenas'
import type { ChaseSim } from '../../../game/chase/sim'
import { rng } from '../../commun/envKit'
import type { Kit } from '../../commun/kit'
import { concrete, corrugated, facade, graffiti, plaster, speck } from '../../commun/paint'
import { BASE_MATS, bothSides, bounds, crateBox, drawObstacles, FENCE_MAT, fence, ladder, palletStack, plankDeck, plyRamp, scaffold, stairs, tire } from '../../commun/props'
import { rigAbidjan, Rope } from '../rigs'
import { Fans, Floor, frondPaint, Horizon, KeyLight, palm, rf, Sky, type Fan, type FloorPen } from '../../commun/scenery'
import { Static, type MatDef } from '../../commun/Static'

const ARENA = chaseArenaOf('abidjan')
/** Demi-côté de la terrasse, et niveau de la rue. */
const T = 9.4
const STREET = -9.5

const MATS: Record<string, MatDef> = {
  ...BASE_MATS,
  concrete: { paint: concrete('#c9baa6', { panels: 2, streaks: 14 }), bump: 1.2, rough: 0.92 },
  slab: { paint: concrete('#a99a88', { panels: 0 }), bump: 1, rough: 0.92 },
  facade: { paint: facade(0), size: 1024, bump: 0.8, rough: 0.95 },
  plaster: { paint: plaster, bump: 0.8, rough: 0.95 },
  tin: { paint: corrugated(12, 1.5), bump: 2, rough: 0.7, metal: 0.25 },
  canvas: { paint: (g, s) => {
    g.fillStyle = '#f6f2ea'
    g.fillRect(0, 0, s, s)
    speck(g, s, 2500, 0.12)
  }, size: 256, rough: 0.95 },
  mesh: FENCE_MAT,
  frond: { paint: frondPaint, size: 256, alpha: true, double: true, rough: 0.8 },
  tag1: { paint: graffiti('DJASSA', ['#58d0c8', '#2f7ea8', '#e07ab0'], -0.08), blend: true, rough: 0.9 },
  tag2: { paint: graffiti('WOROBA', ['#ffd23c', '#f0722c', '#8a3f9c'], 0.04), blend: true, rough: 0.9 },
  tag3: { paint: graffiti('GBAKA', ['#7fd84c', '#2c9a68', '#ff7a5a'], -0.05), blend: true, rough: 0.9 },
  tag4: { paint: graffiti('ZOUGLOU', ['#ff8fb0', '#c43a6a', '#4ac0e0'], 0.05), blend: true, rough: 0.9 },
  cloth: { rough: 0.95, double: true },
}

/** Sol : béton clair au centre, ceinture de peinture terre cuite écaillée, lignes blanches. */
function paintFloor({ g, m, s, px, rect, line, rnd }: FloorPen) {
  concrete('#b5a596')(g, s)
  // Peinture rouge en périphérie, bord irrégulier
  g.save()
  g.beginPath()
  g.rect(0, 0, s, s)
  const q = [[-4.4, -4.4], [4.2, -4.4], [5.4, 1.4], [5.9, 5.9], [1.4, 5.4], [-4.4, 4.2]]
  g.moveTo(px(q[0][0]), px(q[0][1]))
  for (let i = q.length - 1; i >= 0; i--) g.lineTo(px(q[i][0]), px(q[i][1]))
  g.closePath()
  g.clip('evenodd')
  g.fillStyle = 'rgba(160,110,94,0.85)'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 700; i++) {
    const x = rnd(0, s)
    const y = rnd(0, s)
    g.fillStyle = i % 3 ? `rgba(181,160,142,${rnd(0.15, 0.7)})` : `rgba(120,50,32,${rnd(0.1, 0.4)})`
    g.beginPath()
    g.ellipse(x, y, rnd(2, 26), rnd(1, 9), rnd(0, 3), 0, 7)
    g.fill()
  }
  g.restore()
  // Bords rongés de la peinture
  for (let i = 0; i < 260; i++) {
    const k = i % q.length
    const [a, b] = [q[k], q[(k + 1) % q.length]]
    const t = rnd(0, 1)
    g.fillStyle = i % 2 ? 'rgba(160,110,94,0.7)' : 'rgba(181,165,150,0.85)'
    g.beginPath()
    g.ellipse(px(a[0] + (b[0] - a[0]) * t + rnd(-0.25, 0.25)), px(a[1] + (b[1] - a[1]) * t + rnd(-0.25, 0.25)), rnd(4, 26), rnd(3, 12), rnd(0, 3), 0, 7)
    g.fill()
  }
  // Joints de dalles
  g.strokeStyle = 'rgba(50,30,20,0.35)'
  g.lineWidth = 2
  for (let v = -8; v <= 8; v += 3.2) {
    g.beginPath()
    g.moveTo(px(v), 0)
    g.lineTo(px(v), s)
    g.moveTo(0, px(v))
    g.lineTo(s, px(v))
    g.stroke()
  }
  // Fissures
  for (let i = 0; i < 16; i++) {
    let x = rnd(0, s)
    let y = rnd(0, s)
    let a = rnd(0, 6.28)
    g.strokeStyle = `rgba(40,24,16,${rnd(0.3, 0.6)})`
    g.lineWidth = rnd(1, 3)
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 26; k++) {
      a += rnd(-0.7, 0.7)
      x += Math.cos(a) * 12
      y += Math.sin(a) * 12
      g.lineTo(x, y)
    }
    g.stroke()
  }
  // Lignes blanches du terrain
  const w = 0.13
  line([[-4.2, 7.3], [7.3, 7.3], [7.3, -4.2]], w, 'rgba(246,238,224,0.92)')
  line([[7.3, -4.2], [4.6, -4.2]], w, 'rgba(246,238,224,0.8)')
  line([[-4.2, 7.3], [-4.2, 4.6]], w, 'rgba(246,238,224,0.8)')
  for (let i = 0; i < 420; i++) {
    const t = rnd(-4.2, 7.3)
    g.fillStyle = 'rgba(160,100,76,0.6)'
    if (i % 2) g.fillRect(px(t), px(7.3 + rnd(-0.09, 0.09)), rnd(2, 12), rnd(1, 4))
    else g.fillRect(px(7.3 + rnd(-0.09, 0.09)), px(t), rnd(1, 4), rnd(2, 12))
  }
  // Ombres de contact au pied des blocs
  g.fillStyle = 'rgba(30,16,12,0.28)'
  for (const [x0, z0, x1, z1] of [[-8, -4, -4.15, 4.8], [-4, -8, 4.8, -4.15], [-6, -6, -3.4, -3.4]]) rect(x0, z0, x1, z1)
  // Taches de peinture des graffeurs
  for (const [x, z, c] of [[-3.9, 3.6, '#4aa0a8'], [3.6, -3.9, '#d8703a'], [-3.6, 0.4, '#8a5aa0']] as const)
    for (let i = 0; i < 14; i++) {
      g.globalAlpha = rnd(0.2, 0.55)
      g.fillStyle = c
      g.beginPath()
      g.arc(px(x + rnd(-0.4, 0.4)), px(z + rnd(-0.4, 0.4)), rnd(0.02, 0.16) * m, 0, 7)
      g.fill()
    }
  g.globalAlpha = 1
}

/** Bloc de béton : murs, acrotère débordant, taches d'angle. */
function concreteBlock(k: Kit, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color = '#ffffff') {
  const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0]
  k.slab('concrete', x, y0, z, w, y1 - y0 - 0.14, d, { uv: 2.6, color, ao: 0.3, shift: x0 * 0.13 + z0 * 0.07 })
  k.slab('slab', x, y1 - 0.14, z, w + 0.08, 0.14, d + 0.08, { uv: 3, color: '#d8ccbc', bevel: 0.03, shift: z0 * 0.2 })
}

/** Baie sombre : encadrement, rideau de fond. */
function doorway(k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number) {
  k.at([x, y, z], ry, () => {
    k.box('dark', 0, h / 2, 0, w, h, 0.04, { color: '#15100e' })
    for (const s of [-1, 1]) k.slab('slab', (s * (w + 0.1)) / 2, 0, 0.02, 0.1, h + 0.1, 0.09, { color: '#a2937f' })
    k.slab('slab', 0, h, 0.02, w + 0.2, 0.12, 0.1, { color: '#a2937f' })
  })
}

const PIPE = '#9299a2'

function structures(k: Kit) {
  for (const s of ARENA.surfaces) {
    const b = bounds(s)
    switch (s.skin) {
      case 'concrete':
        if (s.kind === 'deck') concreteBlock(k, b.x0, b.x1, b.z0, b.z1, s.top > 2 ? 1.2 : 0, s.top, s.top > 2 ? '#f2e8da' : '#e6dccd')
        break
      case 'tower':
        concreteBlock(k, b.x0, b.x1, b.z0, b.z1, 0, s.top, '#e0d4c4')
        // Échafaudage posé dessus : le plancher haut et ses croix, pieds aux quatre coins
        scaffold(k, b.x0 + 0.06, b.x1 - 0.06, b.z0 + 0.06, b.z1 - 0.06, s.top, 6, { floors: [4.95], cross: false, color: PIPE, plank: '#9a6a3c' })
        for (const [p, q] of [[b.x0 + 0.06, 0], [0, b.z0 + 0.06]] as const)
          for (let i = 0; i < 2; i++) {
            const u0 = b.x0 + 0.06 + i * 1.04
            const at = (t: number, y: number): [number, number, number] => (p ? [p, y, t] : [t, y, q])
            k.bar('steel', at(u0, 2.4), at(u0 + 1.04, 4.8), 0.02, { color: PIPE })
            k.bar('steel', at(u0 + 1.04, 2.4), at(u0, 4.8), 0.02, { color: PIPE })
          }
        break
      case 'gangway': {
        const ax = s.hw > s.hd
        plankDeck(k, b.x0, b.x1, b.z0, b.z1, s.top, '#8c5a38', { alongZ: ax, w: 0.2 })
        for (const t of [-1, 1]) {
          const a: [number, number, number] = ax ? [b.x0, s.top - 0.16, s.z + t * (s.hd - 0.05)] : [s.x + t * (s.hw - 0.05), s.top - 0.16, b.z0]
          const c: [number, number, number] = ax ? [b.x1, s.top - 0.16, s.z + t * (s.hd - 0.05)] : [s.x + t * (s.hw - 0.05), s.top - 0.16, b.z1]
          k.bar('steel', a, c, 0.07, { square: true, color: '#7a4630' })
          if (t < 0) k.railing('steel', [a[0], s.top, a[2]], [c[0], s.top, c[2]], { color: '#74483a', every: 0.6, rails: 3, h: 0.95 })
        }
        break
      }
      case 'stairs':
        stairs(k, s, 'slab', { color: '#c9baa6', side: 'slab', sideColor: '#bfae98', n: 6, uv: 2 })
        break
      case 'plywood':
        plyRamp(k, s, { mat: s.x < 0 ? 'ply' : 'plyHz' })
        break
      case 'scaffold': {
        scaffold(k, b.x0 + 0.04, b.x1 - 0.04, b.z0 + 0.04, b.z1 - 0.04, 0, 1.14, { color: '#5d6269' })
        plankDeck(k, b.x0, b.x1, b.z0, b.z1, s.top, '#b07a45', { alongZ: s.x > s.z })
        break
      }
    }
  }

  bothSides((m, side) => {
    const bar = (a: [number, number], b: [number, number], y: number, o = {}) => {
      const [x0, z0] = m(...a)
      const [x1, z1] = m(...b)
      k.railing('steel', [x0, y, z0], [x1, y, z1], { color: PIPE, ...o })
    }
    // Garde-corps : bords extérieurs, et bouts de rive qui ne gênent pas la grimpe
    bar([-7.95, -4], [-7.95, 0.35], 2.4, { rails: 2 })
    bar([-7.95, 0.35], [-6.9, 0.35], 2.4)
    bar([-5.65, -3.95], [-5.65, -2.9], 2.4)
    bar([-7.95, 0.45], [-7.95, 4.5], 1.2)
    bar([-4.45, -0.2], [-4.45, 1.1], 1.2, { h: 0.6, rails: 1, every: 1.4 })
    bar([-4.45, 3.35], [-4.45, 4.4], 1.2, { h: 0.6, rails: 1, every: 1.4 })
    bar([-7.95, 4.5], [-7.95, 6.2], 1.2)
    bar([-7.95, 6.18], [-6.3, 6.18], 1.2)
    const [lx, lz] = m(-4.36, 4.05)
    ladder(k, lx, 0, lz, 1.2, side ? 0 : Math.PI / 2, '#565b62')

    // Graffitis, sur les murs tournés vers la caméra
    const tag = (mat: string, x: number, y: number, z: number, w: number, h: number) => {
      const [X, Z] = m(x, z)
      k.decal(mat, X, y, Z, w, h, { ry: side ? 0 : Math.PI / 2 })
    }
    tag(side ? 'tag2' : 'tag3', -4.385, 0.6, -0.55, 2.5, 1.5)
    tag(side ? 'tag4' : 'tag1', -5.585, 1.82, -3.3, 1.2, 0.9)
    if (side) tag('tag1', -5.585, 1.85, -0.2, 1.1, 0.95)
    // Bout du bloc (+z) : baie et affiches
    const [ex, ez] = m(-6.75, 0.415)
    doorway(k, ex, 1.2, ez, 0.8, 1.0, side ? Math.PI / 2 : 0)

    // Caisses et palettes du bloc gauche (décor : hors des passages)
    const [cx, cz] = m(-7.5, 1.0)
    crateBox(k, cx, 1.2, cz, 0.62, 0.6, 0.62, 0.1)
    if (!side) {
      crateBox(k, cx + 0.05, 1.8, cz - 0.02, 0.5, 0.48, 0.5, 0.5, '#b98548')
      const [px, pz] = m(-7.45, -3.4)
      crateBox(k, px, 2.4, pz, 0.66, 0.62, 0.66, 0.3, '#a97840')
    } else {
      const [px, pz] = m(-5.2, -3.3)
      k.box('wood', px, 1.5, pz, 0.7, 0.6, 0.06, { color: '#a37a48', rx: -0.3 })
      k.box('wood', px + 0.4, 1.45, pz - 0.05, 0.5, 0.5, 0.06, { color: '#7d5a34', rx: -0.34, rz: 0.1 })
    }
    // Palettes et caisses au pied du bloc gauche
    if (!side) {
      palletStack(k, -8.7, 0, 7.4, 0.9, 0.6, 0.9, 0.2)
    } else tire(k, 8.6, 0, -6.9, 0.42, false, 0.5)
  })
  // Baies de la tour, vers le palier
  doorway(k, -5.79, 1.2, -6.3, 0.62, 1.02, Math.PI / 2)
  doorway(k, -6.3, 1.2, -5.79, 0.62, 1.02, 0)
  tire(k, 8.3, 0, 8.5, 0.46, true)
  tire(k, 8.5, 0, 7.3, 0.46, true)
  tire(k, 8.42, 0.3, 8.0, 0.44, true, 0.4)

  drawObstacles(k, ARENA.obstacles, { wallH: 1.5, crate: '#b98a50', rail: '#777c84', plinth: '#4b4547' })
  rigAbidjan(k)
}

/** Terrasse : parapets, grillages, flancs de l'immeuble. */
function terrace(k: Kit) {
  // Corps de l'immeuble : enduit ocre, soubassement rouge
  k.slab('facade', 0, STREET, 0, T * 2, -STREET - 0.5, T * 2, { uv: 6.5, color: '#d8a878', shift: 0.2 })
  k.slab('slab', 0, -0.5, 0, T * 2 + 0.3, 0.48, T * 2 + 0.3, { uv: 4, color: '#b79c80' })
  bothSides((m, side) => {
    const wall = (a: number, b: number, h: number) => {
      const [x, z] = m((a + b) / 2, T)
      const L = b - a
      // m échange x et z : longueur selon x côté 0, selon z côté 1
      k.slab('concrete', x, 0, z, side ? 0.3 : L, h, side ? L : 0.3, { uv: 2.4, color: '#d9c8b2', ao: 0.2 })
      k.slab('slab', x, h, z, side ? 0.42 : L + 0.1, 0.1, side ? L + 0.1 : 0.42, { uv: 2, color: '#cbb89f', bevel: 0.02 })
    }
    wall(-2.8, T + 0.15, 0.62)
    wall(-T, -6.4, 0.5)
    // Garde-corps à barreaux entre les deux, grillage plus haut vers le fond
    const [ax, az] = m(-6.4, T)
    const [bx, bz] = m(-2.8, T)
    k.railing('steel', [ax, 0, az], [bx, 0, bz], { h: 0.95, every: 0.17, rails: 1, r: 0.016, color: '#54585e' })
    const [fx, fz] = m(-T, T)
    const [gx, gz] = m(-6.4, T)
    fence(k, [fx, fz], [gx, gz], 0.6, 1.0, PIPE)
    const [hx, hz] = m(-T, -T)
    k.slab('concrete', (fx + hx) / 2, 0, (fz + hz) / 2, side ? T * 2 : 0.3, 0.5, side ? 0.3 : T * 2, { uv: 2.4, color: '#cdbba4', ao: 0.2 })
    fence(k, [fx, fz], [hx, hz], 0.5, 1.1, PIPE)

    // Façades visibles sous le parapet : pans rouges, corniches, climatiseurs, linge
    const at = (u: number, y: number, out: number, fn: () => void) => {
      const [x, z] = m(u, T + out)
      k.at([x, y, z], side ? Math.PI / 2 : 0, fn)
    }
    at(4.2, -6, 0.05, () => k.box('plaster', 0, 0.2, 0, 9.6, 10.4, 0.12, { uv: 4, color: side ? '#c8663f' : '#b9532f' }))
    for (const u of [-7.6, -5.2, 1.6, 4.4, 7.2])
      at(u, -2.6, 0.12, () => {
        k.box('dark', 0, 0, 0, 1.05, 1.3, 0.06, { color: '#2c2522' })
        k.slab('slab', 0, -0.78, 0.04, 1.3, 0.1, 0.22, { color: '#d2b795' })
        k.box('tin', 0, 0.85, 0.28, 1.35, 0.04, 0.62, { rx: 0.35, uv: 1, color: side ? '#4c7a78' : '#9a5a40' })
        for (let i = -3; i <= 3; i++) k.bar('steel', [i * 0.16, -0.65, 0.07], [i * 0.16, 0.65, 0.07], 0.012, { color: '#3a3532' })
        for (const y of [-0.4, 0, 0.4]) k.bar('steel', [-0.52, y, 0.07], [0.52, y, 0.07], 0.012, { color: '#3a3532' })
      })
    at(-4, -1.6, 0.3, () => {
      k.box('pad', 0, 0, 0, 0.85, 0.6, 0.42, { color: '#d9d3c6', bevel: 0.03 })
      k.torus('steel', -0.12, 0, 0.215, 0.2, 0.02, { color: '#8d8a84' })
      for (let i = -3; i <= 3; i++) k.box('steel', -0.12, i * 0.055, 0.215, 0.38, 0.012, 0.01, { color: '#8d8a84' })
    })
    // Fil à linge
    const cloths = ['#8fb0c8', '#e0a83c', '#d4655a', '#f0e6d4', '#6a8a5c', '#c88ab0']
    at(-2.6, -1.35, 1.5, () => {
      k.pipe('rubber', [[-4.2, 0.3, -1.4], [-2, -0.1, 0], [1.4, -0.18, 0.1], [4.4, 0.3, -1.4]], 0.014, { color: '#2a2522', bend: 0.9 })
      for (let i = 0; i < 6; i++) {
        const x = -1.9 + i * 0.66
        const h = 0.5 + ((i * 7) % 4) * 0.13
        k.box('cloth', x, -0.14 - h / 2, 0.05, 0.46, h, 0.015, { color: cloths[(i + side * 2) % 6], rz: 0.04 * ((i % 3) - 1) })
        if (i % 2) for (const s of [-1, 1]) k.box('cloth', x + s * 0.27, -0.3, 0.05, 0.16, 0.26, 0.015, { color: cloths[(i + side * 2) % 6], rz: s * 0.5 })
      }
    })
  })
}

/** Citerne en plastique, cerclée. */
function tank(k: Kit, x: number, y: number, z: number, color: string, r = 0.55) {
  k.slab('slab', x, y, z, r * 2.3, 0.2, r * 2.3, { color: '#b9a68c' })
  k.cyl('pad', x, y + 0.2 + r * 1.05, z, r, r * 2.1, { seg: 18, color, ao: 0.3 })
  for (let i = 0; i < 4; i++) k.torus('pad', x, y + 0.4 + i * r * 0.55, z, r, 0.035, { rx: Math.PI / 2, seg: 18, color })
  k.cyl('pad', x, y + 0.2 + r * 2.22, z, r * 0.96, r * 0.26, { seg: 18, r2: r * 0.4, color })
  k.cyl('pad', x, y + 0.2 + r * 2.4, z, r * 0.3, 0.12, { seg: 12, color: '#22262c' })
}

/** Antenne parabolique sur son mât. */
function dish(k: Kit, x: number, y: number, z: number, r: number, ry: number) {
  k.bar('steel', [x, y, z], [x, y + r * 1.1, z], 0.045, { color: '#777' })
  k.at([x, y + r * 1.35, z], ry, () => {
    const g: [number, number][] = []
    for (let i = 0; i <= 6; i++) g.push([(i / 6) * r, Math.pow(i / 6, 2) * r * 0.3])
    for (let i = 0; i < 6; i++) k.add('cloth', ringPatch(g[i], g[i + 1]), [0, 0, 0], { rx: 0.95, color: '#d9d5cb' })
    k.bar('steel', [0, -r * 0.5, r * 0.4], [0, r * 0.45, r * 0.75], 0.018, { color: '#555' })
    k.sphere('steel', 0, r * 0.45, r * 0.75, 0.07, { color: '#333', seg: 8 })
  })
}
const ringPatch = (a: [number, number], b: [number, number]) => new LatheGeometry([new Vector2(a[0], a[1]), new Vector2(b[0], b[1])], 22)

const WALLS = ['#e3bd8c', '#d9a877', '#cf9468', '#e6cfa8', '#c98a6c', '#d8c3a2', '#c07a5a', '#e0b890']

/** Maison du quartier : façades à fenêtres, dalle ou toit de tôle, petits équipements. */
function house(k: Kit, x: number, z: number, w: number, d: number, top: number, i: number, o: { tin?: boolean; ry?: number; detail?: boolean } = {}) {
  k.at([x, 0, z], o.ry ?? 0, () => {
    const h = top - STREET
    k.slab('facade', 0, STREET, 0, w, h, d, { uv: 5.4, color: WALLS[i % WALLS.length], shift: (i % 3) / 3, ao: 0.1 })
    if (o.tin) {
      // Toit de tôle à un pan, rapiécé
      const n = Math.max(2, Math.round(w / 1.3))
      for (let t = 0; t < n; t++) {
        const c = ['#a5a29c', '#8f6a50', '#b06a44', '#93989a', '#9c5a3c'][(t * 3 + i) % 5]
        k.box('tin', -w / 2 + ((t + 0.5) * w) / n, top + 0.42 + (t % 2) * 0.015, 0.1, w / n + 0.05, 0.035, d + 0.9, { rx: 0.13, uv: 2, color: c, shift: t * 0.3 })
      }
    } else {
      k.slab('slab', 0, top, 0, w + 0.25, 0.16, d + 0.25, { uv: 3, color: '#cdb79a' })
      for (const s of [-1, 1]) {
        k.slab('plaster', 0, top + 0.16, (s * (d + 0.05)) / 2, w + 0.2, 0.5, 0.16, { uv: 3, color: WALLS[i % WALLS.length] })
        k.slab('plaster', (s * (w + 0.05)) / 2, top + 0.16, 0, 0.16, 0.5, d + 0.2, { uv: 3, color: WALLS[i % WALLS.length] })
      }
      if (i % 3 === 0) tank(k, w * 0.25, top + 0.16, -d * 0.22, i % 2 ? '#3a6a9c' : '#4a5058', 0.5)
      if (i % 4 === 1) k.slab('plaster', -w * 0.2, top + 0.16, 0, w * 0.4, 1.7, d * 0.45, { uv: 3, color: WALLS[(i + 3) % WALLS.length] })
    }
  })
}

/** Voisin à balcons (les spectateurs s'y tiennent) : `y` des dalles. */
function balconyHouse(k: Kit, side: 0 | 1) {
  const [x, z] = side ? [12.4, -16.6] : [-16.6, 12.4]
  const c = side ? '#e2cdaa' : '#d99f5c'
  k.at([x, 0, z], side ? 0 : Math.PI / 2, () => {
    // Repère local : façade tournée vers +z, vers la terrasse
    k.slab('facade', 0, STREET, 0, 8.5, 1.2 - STREET, 5, { uv: 5, color: c, shift: 0.1 })
    if (side) {
      k.slab('slab', 0, 1.2, 0, 8.8, 0.16, 5.3, { uv: 3, color: '#d8c6a8' })
      tank(k, 2.6, 1.36, -0.8, '#2f6aa6', 0.6)
      k.slab('plaster', -2.2, 1.36, -0.6, 3, 1.8, 2.6, { uv: 3, color: '#d8c09a' })
    } else for (let t = 0; t < 7; t++) k.box('tin', -4 + t * 1.32, 1.75 + (t % 2) * 0.02, 0.2, 1.4, 0.04, 6.4, { rx: 0.16, uv: 2, color: ['#b0603a', '#a8a49c', '#94502f', '#b98a60', '#8f9496', '#a5552f', '#b0aca4'][t], shift: t * 0.3 })
    for (const y of [-1.6, -4.8]) {
      k.slab('slab', 0, y - 0.18, 3.1, 8.6, 0.18, 1.5, { uv: 3, color: '#cbb394' })
      k.railing('steel', [-4.2, y, 3.8], [4.2, y, 3.8], { h: 0.9, every: 0.22, rails: 1, r: 0.016, color: '#5a4a40' })
      if (y > -2) for (const [u, col] of [[-2.8, '#d89ab0'], [0.4, '#6aa8c8'], [2.9, '#d8685a']] as const) k.box('cloth', u, y + 0.62, 3.84, 0.6, 0.6, 0.03, { color: col })
      for (const u of [-2.6, 0.2, 2.8]) k.box('dark', u, y + 0.95, 2.52, 0.95, 1.9, 0.05, { color: '#3a2c26' })
    }
    k.box('tin', 0, -2.15 - 1.2, 3.9, 6, 0.04, 1.2, { rx: 0.3, uv: 2, color: '#5a8a88' })
  })
}

function city(k: Kit) {
  const R = rng(23)
  // Toit de tôle au premier plan à gauche, terrasse des voisins à droite
  const [ax, az] = rf(-15.6, 4.6)
  house(k, ax, az, 6.6, 6.2, -2.7, 2, { tin: true, ry: Math.PI / 4 + 0.5 })
  dish(k, ax + 1.2, -2, az - 1.4, 0.85, 1.1)
  const [bx, bz] = rf(15.2, 5.4)
  k.at([bx, 0, bz], Math.PI / 4, () => {
    k.slab('facade', 0, STREET, 0, 7, -2.6 - STREET, 6.5, { uv: 5, color: '#dcb98c' })
    k.slab('slab', 0, -2.6, 0, 7, 0.12, 6.5, { uv: 3, color: '#d2bea0' })
    k.slab('plaster', -3.4, -2.5, 0, 0.2, 0.8, 6.5, { uv: 3, color: '#d8c09c' })
    k.slab('plaster', 0, -2.5, 3.2, 7, 0.8, 0.2, { uv: 3, color: '#d8c09c' })
    k.slab('plaster', 2.2, -2.5, -1.6, 2.8, 2.6, 2.8, { uv: 3, color: '#e0c49a' })
    k.box('dark', 1.6, -1.5, -0.18, 0.8, 1.9, 0.05, { color: '#3f7a78' })
    for (let t = 0; t < 3; t++) k.box('tin', 1.2 + t * 1.05, 0.3 + (t % 2) * 0.02, -1.5, 1.1, 0.04, 3.6, { rx: 0.14, uv: 2, color: ['#a5562f', '#a9a59d', '#b06a44'][t] })
    k.slab('wood', 0.2, -2.48, 0.6, 0.5, 0.45, 0.5, { color: '#8a5a34' })
  })
  balconyHouse(k, 0)
  balconyHouse(k, 1)

  // Quartier : rangées qui descendent vers la lagune
  let i = 0
  for (let f = -14; f > -40; f -= 5.2)
    for (let r = -62; r <= 62; r += 5.6) {
      const jr = r + (R() - 0.5) * 2
      const jf = f + (R() - 0.5) * 1.8
      if (f > -19 && Math.abs(jr) < 14) continue
      const [x, z] = rf(jr, jf)
      const top = -1.4 - (-14 - f) * 0.085 + (R() - 0.5) * 2.6 - (Math.abs(jr) < 9 ? 1 : 0)
      house(k, x, z, 3.6 + R() * 1.8, 3.4 + R() * 1.6, top, i++, { tin: R() < 0.42, ry: R() < 0.5 ? 0 : 0.2 })
    }
  for (const s of [-1, 1])
    for (let f = -10; f < 14; f += 5.5) {
      const [x, z] = rf(s * (25 + R() * 3), f)
      house(k, x, z, 5 + R() * 2, 5, -1 + R() * 2.5, i++, { tin: R() < 0.4 })
      const [x2, z2] = rf(s * (33 + R() * 4), f - 3)
      house(k, x2, z2, 5 + R() * 2, 5, -0.5 + R() * 3, i++, { tin: R() < 0.3 })
    }
  // Rue et lagune
  k.slab('slab', 0, STREET - 0.2, 0, 160, 0.2, 160, { uv: 8, color: '#9c7c62' })
  const palms: [number, number, number, number][] = [
    [-21.5, -13, -7, 8.6], [22.5, -13.5, -7, 9], [-14, -21, -7.5, 7.4], [12.5, -22, -7.5, 7.6], [-9.5, -31, -7.5, 8], [-5, -33, -7.5, 8.4], [19, -33, -7.5, 8], [-27, -24, -7.5, 8.4], [33, -27, -7.5, 8.6],
  ]
  palms.forEach(([r, f, y, h], n) => {
    const [x, z] = rf(r, f)
    palm(k, x, y, z, h, n + 1)
  })
}

export function AbidjanEnv({ sim }: { sim: ChaseSim }) {
  const fans = useMemo<Fan[]>(() => {
    const out: Fan[] = []
    const R = rng(9)
    const toCenter = (x: number, z: number) => Math.atan2(-x, -z)
    const put = (x: number, y: number, z: number, up: boolean) => out.push({ x, y, z, rot: toCenter(x, z) + (R() - 0.5) * 0.5, up, s: 0.94 + R() * 0.14 })
    // Balcons des voisins
    for (let i = 0; i < 9; i++) {
      const u = -3.8 + i * 0.95
      put(-13.4, -1.6, 12.4 - u, R() < 0.75)
      put(12.4 + u, -1.6, -13.4, R() < 0.75)
      if (i % 3 === 0) {
        put(-13.4, -4.8, 12.4 - u, false)
        put(12.4 + u, -4.8, -13.4, R() < 0.5)
      }
    }
    // Deux voisins sur la terrasse du premier plan
    for (const [r, f] of [[12.6, 6.4], [13.6, 7.4], [14.9, 8.1]] as const) {
      const [x, z] = rf(r, f)
      put(x, -2.48, z, true)
    }
    // Sur les toits du quartier
    for (const [r, f] of [[-25, -10], [-24.2, -10.4], [25, -9.5], [26, -10]] as const) {
      const [x, z] = rf(r, f)
      put(x, 0.6, z, true)
    }
    return out
  }, [])
  return (
    <>
      <color attach="background" args={['#f0bd7c']} />
      <fog attach="fog" args={['#eeb67c', 34, 120]} />
      <Sky
        stops={[
          [0, '#c98f74'],
          [0.36, '#e6b078'],
          [0.5, '#eebc7c'],
          [1, '#e2a56c'],
        ]}
      />
      <Horizon src={`${import.meta.env.BASE_URL}chase/arenas/abidjan-horizon.jpg`} tint="#fff6ea" />
      <hemisphereLight args={['#ffe2bd', '#a87458', 1.5]} />
      <KeyLight from={[-15, 12, 4]} color="#ffca90" intensity={2.8} />
      {/* Ciel clair côté caméra : les murs à l’ombre gardent leur matière */}
      <directionalLight position={[12, 9, 10]} intensity={1.25} color="#ffe0c4" />
      <Floor half={T} paint={paintFloor} bump={1.2} rough={0.92} />
      <Static mats={MATS} build={structures} />
      <Static mats={MATS} build={terrace} shadow={false} />
      <Static mats={MATS} build={city} shadow={false} />
      <mesh rotation-x={-Math.PI / 2} position={[-36, STREET + 3.6, -36]} rotation-z={Math.PI / 4}>
        <planeGeometry args={[150, 44]} />
        <meshStandardMaterial color="#e2b07e" roughness={0.18} metalness={0.45} fog />
      </mesh>
      <Rope sim={sim} top={3.95} />
      <Fans list={fans} sim={sim} calm={0.45} />
    </>
  )
}
