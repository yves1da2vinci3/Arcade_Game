/**
 * Textures des décors de Chat & Souris, peintes au canvas (aucun fichier à charger) : béton coulé, contreplaqué,
 * planches, tôles, conteneurs, pierre, tuiles, graffitis… Les matières teintées par pièce (planches, tôles,
 * conteneurs) sont peintes presque blanches : la couleur vient du sommet (kit.ts).
 */
import { rng } from './envKit'

type G = CanvasRenderingContext2D
export type Paint = (g: G, s: number) => void

const R = rng(7)
const rnd = (a = 1, b?: number) => (b === undefined ? R() * a : a + R() * (b - a))

/** Tache diffuse. */
function blob(g: G, x: number, y: number, r: number, color: string, a: number) {
  const k = g.createRadialGradient(x, y, 0, x, y, r)
  k.addColorStop(0, color)
  k.addColorStop(1, 'rgba(0,0,0,0)')
  g.globalAlpha = a
  g.fillStyle = k
  g.fillRect(x - r, y - r, r * 2, r * 2)
  g.globalAlpha = 1
}
/** Tache répétée sur les bords : la texture se raccorde. */
function tiled(s: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) {
  for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) fn(x + dx, y + dy)
}
export function speck(g: G, s: number, n: number, a = 0.12, size = 2.2) {
  for (let i = 0; i < n; i++) {
    const v = R() < 0.5 ? 0 : 255
    g.fillStyle = `rgba(${v},${v},${v},${R() * a})`
    g.fillRect(rnd(s), rnd(s), 1 + rnd(size), 1 + rnd(size))
  }
}
function crack(g: G, x: number, y: number, len: number, a = 0.4) {
  let ang = rnd(Math.PI * 2)
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass ? `rgba(255,240,220,${a * 0.3})` : `rgba(20,12,8,${a})`
    g.lineWidth = pass ? 1 : 1.6
  }
  g.strokeStyle = `rgba(20,12,8,${a})`
  g.beginPath()
  g.moveTo(x, y)
  for (let d = 0; d < len; d += 9) {
    ang += rnd(-0.6, 0.6)
    x += Math.cos(ang) * 9
    y += Math.sin(ang) * 9
    g.lineTo(x, y)
  }
  g.stroke()
}

/** Béton coulé : marbrures, banches, trous de coffrage, coulures. */
export const concrete =
  (base: string, o: { panels?: number; streaks?: number } = {}): Paint =>
  (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 60; i++) {
      const x = rnd(s)
      const y = rnd(s)
      const r = rnd(20, 110)
      const c = R() < 0.6 ? '#3a2c22' : '#fff2dc'
      const a = rnd(0.04, 0.16)
      tiled(s, x, y, r, (X, Y) => blob(g, X, Y, r, c, a))
    }
    const n = o.panels ?? 0
    if (n) {
      g.strokeStyle = 'rgba(30,20,14,0.28)'
      g.lineWidth = 2
      for (let k = 0; k < n; k++) {
        g.strokeRect(-2, (k * s) / n, s + 4, s / n)
        g.beginPath()
        g.moveTo((s * ((k % 2) + 0.5)) / 2, (k * s) / n)
        g.lineTo((s * ((k % 2) + 0.5)) / 2, ((k + 1) * s) / n)
        g.stroke()
      }
    }
    for (let i = 0; i < (o.streaks ?? 0); i++) {
      const x = rnd(s)
      const w = rnd(4, 22)
      const k = g.createLinearGradient(0, 0, 0, s)
      k.addColorStop(0, `rgba(52,34,22,${rnd(0.12, 0.34)})`)
      k.addColorStop(rnd(0.3, 0.95), 'rgba(52,34,22,0)')
      g.fillStyle = k
      g.fillRect(x, 0, w, s)
    }
    for (let i = 0; i < 4; i++) crack(g, rnd(s), rnd(s), rnd(60, 170), 0.3)
    speck(g, s, 2600, 0.14)
  }

/** Veines de bois le long de x. */
function veins(g: G, x0: number, y0: number, w: number, h: number, n: number, a: number) {
  g.save()
  g.beginPath()
  g.rect(x0, y0, w, h)
  g.clip()
  for (let i = 0; i < n; i++) {
    const y = y0 + rnd(h)
    g.strokeStyle = `rgba(62,34,14,${rnd(a * 0.3, a)})`
    g.lineWidth = rnd(0.6, 2)
    g.beginPath()
    g.moveTo(x0, y)
    const b = rnd(-h * 0.18, h * 0.18)
    g.bezierCurveTo(x0 + w * 0.3, y + b, x0 + w * 0.6, y - b, x0 + w, y + rnd(-4, 4))
    g.stroke()
  }
  for (let i = 0; i < n / 14; i++) {
    const x = x0 + rnd(w)
    const y = y0 + rnd(h)
    g.strokeStyle = `rgba(60,32,14,${a})`
    for (let k = 1; k < 4; k++) {
      g.beginPath()
      g.ellipse(x, y, k * 5, k * 2.2, 0, 0, Math.PI * 2)
      g.stroke()
    }
  }
  g.restore()
}

/** Contreplaqué de rampe : deux panneaux, veines, vis, éraflures ; bandes à rayures en option. */
export const plywood =
  (base: string, o: { hazard?: 'top' | 'both' | 'none'; panels?: number } = {}): Paint =>
  (g, s) => {
    const n = o.panels ?? 2
    const w = s / n
    for (let k = 0; k < n; k++) {
      g.fillStyle = base
      g.fillRect(k * w, 0, w, s)
      g.fillStyle = `rgba(${R() < 0.5 ? '255,220,160' : '70,36,12'},${rnd(0.02, 0.1)})`
      g.fillRect(k * w, 0, w, s)
      g.save()
      g.translate(k * w, s)
      g.rotate(-Math.PI / 2)
      veins(g, 0, 0, s, w, 60, 0.28)
      g.restore()
      g.strokeStyle = 'rgba(40,20,8,0.75)'
      g.lineWidth = 3
      g.strokeRect(k * w + 1, 1, w - 2, s - 2)
      g.fillStyle = 'rgba(40,24,14,0.8)'
      for (let i = 0; i < 6; i++)
        for (const x of [k * w + 12, (k + 1) * w - 12]) {
          g.beginPath()
          g.arc(x, 14 + (i * (s - 28)) / 5, 3.4, 0, 7)
          g.fill()
        }
    }
    g.strokeStyle = 'rgba(40,20,8,0.5)'
    g.beginPath()
    g.moveTo(0, s * 0.5)
    g.lineTo(s, s * 0.5)
    g.stroke()
    // Traces de semelles
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(28,20,16,${rnd(0.05, 0.22)})`
      g.lineWidth = rnd(2, 7)
      const x = rnd(s)
      const y = rnd(s)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + rnd(-14, 14), y + rnd(20, 70))
      g.stroke()
    }
    speck(g, s, 900, 0.12)
    const hz = o.hazard ?? 'none'
    if (hz !== 'none') {
      stripes(g, 0, 0, s, s * 0.09)
      if (hz === 'both') stripes(g, 0, s * 0.91, s, s * 0.09)
    }
  }

/** Rayures jaunes et noires usées, dans un rectangle. */
export function stripes(g: G, x: number, y: number, w: number, h: number, step = h * 0.9) {
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.fillStyle = '#17161a'
  g.fillRect(x, y, w, h)
  g.fillStyle = '#f0bb1c'
  for (let i = x - h * 2; i < x + w + h; i += step * 2) {
    g.beginPath()
    g.moveTo(i, y + h)
    g.lineTo(i + step, y + h)
    g.lineTo(i + step + h, y)
    g.lineTo(i + h, y)
    g.fill()
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${R() < 0.5 ? '20,16,14' : '150,130,100'},${rnd(0.1, 0.45)})`
    g.fillRect(x + rnd(w), y + rnd(h), rnd(1, 9), rnd(1, 4))
  }
  g.restore()
}
/** Rayures raccordables (modules, barrières) : diagonales pleines sur la tuile. */
export const hazard: Paint = (g, s) => {
  g.fillStyle = '#1b1a1e'
  g.fillRect(0, 0, s, s)
  g.fillStyle = '#eeb91e'
  for (const o of [-s, 0, s]) {
    g.beginPath()
    g.moveTo(o, s)
    g.lineTo(o + s / 2, s)
    g.lineTo(o + s * 1.5, 0)
    g.lineTo(o + s, 0)
    g.fill()
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${R() < 0.6 ? '24,20,18' : '190,170,130'},${rnd(0.06, 0.35)})`
    g.fillRect(rnd(s), rnd(s), rnd(1, 8), rnd(1, 4))
  }
}

/** Planches claires (teintées par pièce), `n` lames le long de x. */
export const boards =
  (n: number, gap = 3): Paint =>
  (g, s) => {
    const h = s / n
    for (let k = 0; k < n; k++) {
      const v = rnd(196, 246)
      g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.96})`
      g.fillRect(0, k * h, s, h)
      veins(g, 0, k * h, s, h, 16, 0.3)
      g.fillStyle = 'rgba(18,9,4,0.85)'
      g.fillRect(0, k * h, s, gap)
      g.fillStyle = 'rgba(255,255,255,0.2)'
      g.fillRect(0, k * h + gap, s, 1.5)
      const cut = rnd(s)
      g.fillStyle = 'rgba(18,9,4,0.7)'
      g.fillRect(cut, k * h, 2, h)
      g.fillStyle = 'rgba(30,18,10,0.75)'
      for (const dx of [-8, 8])
        for (const y of [0.25, 0.75]) {
          g.beginPath()
          g.arc(cut + dx, k * h + h * y, 1.8, 0, 7)
          g.fill()
        }
    }
    speck(g, s, 700, 0.12)
  }

/** Tôle ondulée claire (teintée par pièce) : nervures en dégradé, rouille. */
export const corrugated =
  (ribs: number, rust = 0.5): Paint =>
  (g, s) => {
    const w = s / ribs
    for (let k = 0; k < ribs; k++) {
      const grd = g.createLinearGradient(k * w, 0, (k + 1) * w, 0)
      grd.addColorStop(0, '#8f8f8f')
      grd.addColorStop(0.18, '#ededed')
      grd.addColorStop(0.45, '#fafafa')
      grd.addColorStop(0.62, '#b4b4b4')
      grd.addColorStop(0.78, '#6e6e6e')
      grd.addColorStop(1, '#8f8f8f')
      g.fillStyle = grd
      g.fillRect(k * w, 0, w + 1, s)
    }
    for (let i = 0; i < 24 * rust; i++) {
      const x = rnd(s)
      const y = rnd(s)
      const r = rnd(20, 110)
      const a = rnd(0.08, 0.32)
      tiled(s, x, y, r, (X, Y) => blob(g, X, Y, r, '#6b3312', a))
    }
    for (let i = 0; i < 46 * rust; i++) {
      const x = rnd(s)
      const y = rnd(s * 0.6)
      const l = rnd(30, 180)
      const k = g.createLinearGradient(0, y, 0, y + l)
      k.addColorStop(0, `rgba(96,44,16,${rnd(0.3, 0.6)})`)
      k.addColorStop(1, 'rgba(96,44,16,0)')
      g.fillStyle = k
      g.fillRect(x, y, rnd(2, 9), l)
    }
    speck(g, s, 1400, 0.16)
  }

/** Portes de conteneur : deux vantaux, barres de verrouillage, marquages. */
export const containerDoor: Paint = (g, s) => {
  g.fillStyle = '#e2e2e2'
  g.fillRect(0, 0, s, s)
  for (const x of [0.03, 0.515]) {
    g.fillStyle = '#cfcfcf'
    g.fillRect(x * s, s * 0.04, s * 0.455, s * 0.92)
    g.strokeStyle = '#4c4c4c'
    g.lineWidth = 6
    g.strokeRect(x * s, s * 0.04, s * 0.455, s * 0.92)
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(0,0,0,0.2)'
      g.fillRect(x * s + 12, s * (0.1 + k * 0.22), s * 0.455 - 24, s * 0.04)
      g.fillStyle = 'rgba(255,255,255,0.4)'
      g.fillRect(x * s + 12, s * (0.14 + k * 0.22), s * 0.455 - 24, s * 0.012)
    }
    for (const b of [0.12, 0.33]) {
      g.fillStyle = '#f2f2f2'
      g.fillRect((x + b) * s, s * 0.02, 9, s * 0.96)
      g.fillStyle = 'rgba(0,0,0,0.55)'
      g.fillRect((x + b) * s + 9, s * 0.02, 5, s * 0.96)
      for (const y of [0.1, 0.5, 0.88]) {
        g.fillStyle = '#5a5a5a'
        g.fillRect((x + b) * s - 9, y * s, 30, 12)
      }
      g.fillStyle = '#444'
      g.fillRect((x + b) * s - 2, s * 0.62, 46, 9)
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.92)'
  g.font = `700 ${s * 0.052}px monospace`
  g.fillText('APTU 402218 5', s * 0.55, s * 0.17)
  g.font = `600 ${s * 0.03}px monospace`
  for (const [i, t] of ['MAX 30480 KG', 'TARE 2230 KG', 'NET 28250 KG'].entries()) g.fillText(t, s * 0.57, s * (0.23 + i * 0.04))
  for (let i = 0; i < 24; i++) blob(g, rnd(s), rnd(s), rnd(8, 46), '#6b3312', rnd(0.2, 0.6))
  speck(g, s, 1200, 0.16)
}

/** Métal peint : éclats et rouille. */
export const metal =
  (rust = 0.3): Paint =>
  (g, s) => {
    g.fillStyle = '#e6e6e6'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 30; i++) {
      const x = rnd(s)
      const y = rnd(s)
      const r = rnd(14, 70)
      const c = R() < rust ? '#7a3a14' : R() < 0.5 ? '#222' : '#fff'
      const a = rnd(0.06, 0.32)
      tiled(s, x, y, r, (X, Y) => blob(g, X, Y, r, c, a))
    }
    for (let i = 0; i < 50; i++) {
      g.strokeStyle = `rgba(255,255,255,${rnd(0.04, 0.2)})`
      g.beginPath()
      const x = rnd(s)
      const y = rnd(s)
      g.moveTo(x, y)
      g.lineTo(x + rnd(-40, 40), y + rnd(-12, 12))
      g.stroke()
    }
    speck(g, s, 1600, 0.16)
  }

/** Tôle larmée. */
export const diamond: Paint = (g, s) => {
  metal(0.3)(g, s)
  const n = 10
  const w = s / n
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.save()
      g.translate((i + 0.5) * w, (j + 0.5) * w)
      g.rotate((i + j) % 2 ? 0.8 : -0.8)
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillRect(-w * 0.32, -w * 0.02, w * 0.64, w * 0.15)
      g.fillStyle = 'rgba(255,255,255,0.75)'
      g.fillRect(-w * 0.32, -w * 0.08, w * 0.64, w * 0.1)
      g.restore()
    }
}

/** Caillebotis (trous transparents). */
export const grating: Paint = (g, s) => {
  g.clearRect(0, 0, s, s)
  const n = 10
  const w = s / n
  for (let i = 0; i < n; i++) {
    g.fillStyle = '#b9bec4'
    g.fillRect(i * w, 0, w * 0.26, s)
    g.fillStyle = '#83898f'
    g.fillRect(0, i * w, s, w * 0.3)
  }
}

/** Caisse : cadre, planches, traverses en diagonale. */
export const crate: Paint = (g, s) => {
  boards(5, 4)(g, s)
  const f = s * 0.13
  const plank = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#dcd2bf'
    g.fillRect(x, y, w, h)
    veins(g, x, y, w, h, 10, 0.35)
    g.strokeStyle = 'rgba(24,12,4,0.8)'
    g.lineWidth = 4
    g.strokeRect(x, y, w, h)
  }
  g.save()
  g.translate(s / 2, s / 2)
  g.rotate(Math.PI / 4)
  plank(-s * 0.62, -f / 2, s * 1.24, f)
  g.restore()
  plank(0, 0, s, f)
  plank(0, s - f, s, f)
  plank(0, 0, f, s)
  plank(s - f, 0, f, s)
  g.fillStyle = 'rgba(30,20,12,0.9)'
  for (const x of [f / 2, s - f / 2])
    for (const y of [f / 2, s * 0.35, s * 0.65, s - f / 2]) {
      g.beginPath()
      g.arc(x, y, 4.5, 0, 7)
      g.fill()
    }
}

/** Pierres taillées (soubassements, marches) : assises décalées. */
export const masonry =
  (base: [number, number, number], rows = 5): Paint =>
  (g, s) => {
    g.fillStyle = '#23241f'
    g.fillRect(0, 0, s, s)
    const h = s / rows
    for (let j = 0; j < rows; j++) {
      let x = -rnd(h)
      const x0 = x
      while (x < s) {
        const w = Math.min(rnd(h * 1.1, h * 2.2), x + h * 2.4 > s ? s + x0 - x + h : 1e9)
        const v = rnd(0.72, 1.12)
        g.fillStyle = `rgb(${base[0] * v},${base[1] * v},${base[2] * v})`
        g.beginPath()
        g.roundRect(x + 3, j * h + 3, w - 5, h - 5, h * 0.16)
        g.fill()
        g.fillStyle = 'rgba(255,255,255,0.1)'
        g.fillRect(x + 8, j * h + 5, w - 18, 3)
        g.fillStyle = 'rgba(0,0,0,0.22)'
        g.fillRect(x + 8, (j + 1) * h - 9, w - 18, 4)
        x += w
      }
    }
    for (let i = 0; i < 16; i++) blob(g, rnd(s), rnd(s), rnd(14, 60), '#3f5a24', rnd(0.08, 0.32))
    speck(g, s, 2400, 0.2)
  }

/** Dallage irrégulier : dalles coupées au hasard dans une grille, mousse dans les joints. */
export const flagstones =
  (base: [number, number, number], n = 6): Paint =>
  (g, s) => {
    g.fillStyle = '#2e3226'
    g.fillRect(0, 0, s, s)
    const w = s / n
    // Coins de grille décalés, raccordés sur les bords
    const jit = Array.from({ length: n * n }, () => [rnd(-0.16, 0.16) * w, rnd(-0.16, 0.16) * w])
    const pt = (i: number, j: number) => {
      const q = jit[((j + n) % n) * n + ((i + n) % n)]
      return [i * w + q[0], j * w + q[1]]
    }
    for (let i = -1; i <= n; i++)
      for (let j = -1; j <= n; j++) {
        const v = 0.78 + ((Math.abs(i * 31 + j * 17) % n) / n) * 0.34
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
        const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4
        const cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4
        const at = (p: number[], k: number) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]
        for (const [k, c] of [
          [0.95, `rgb(${base[0] * v * 0.72},${base[1] * v * 0.72},${base[2] * v * 0.72})`],
          [0.89, `rgb(${base[0] * v},${base[1] * v},${base[2] * v})`],
        ] as const) {
          g.fillStyle = c
          g.beginPath()
          q.forEach((p, m) => {
            const [x, y] = at(p, k)
            if (m) g.lineTo(x, y)
            else g.moveTo(x, y)
          })
          g.fill()
        }
      }
    for (let i = 0; i < 30; i++) {
      const x = rnd(s)
      const y = rnd(s)
      const r = rnd(16, 80)
      const c = R() < 0.4 ? '#39501f' : '#14151a'
      const a = rnd(0.06, 0.22)
      tiled(s, x, y, r, (X, Y) => blob(g, X, Y, r, c, a))
    }
    speck(g, s, 4200, 0.18)
  }

/** Tuiles de toit japonaises : rangs de demi-cylindres. */
export const roofTiles: Paint = (g, s) => {
  g.fillStyle = '#1c2230'
  g.fillRect(0, 0, s, s)
  const n = 8
  const w = s / n
  for (let i = 0; i < n; i++) {
    const k = g.createLinearGradient(i * w, 0, (i + 1) * w, 0)
    k.addColorStop(0, '#141926')
    k.addColorStop(0.25, '#48556f')
    k.addColorStop(0.45, '#6d7c99')
    k.addColorStop(0.7, '#2c3548')
    k.addColorStop(1, '#10141f')
    g.fillStyle = k
    g.fillRect(i * w, 0, w, s)
  }
  for (let j = 0; j < 8; j++) {
    g.fillStyle = 'rgba(6,8,14,0.75)'
    g.fillRect(0, (j * s) / 8, s, 5)
    g.fillStyle = 'rgba(170,190,225,0.22)'
    g.fillRect(0, (j * s) / 8 + 5, s, 3)
  }
  speck(g, s, 1500, 0.16)
}

/** Palissade de bambous. */
export const bamboo: Paint = (g, s) => {
  const n = 12
  const w = s / n
  for (let i = 0; i < n; i++) {
    const h = rnd(40, 50)
    const k = g.createLinearGradient(i * w, 0, (i + 1) * w, 0)
    k.addColorStop(0, `hsl(${h},42%,16%)`)
    k.addColorStop(0.35, `hsl(${h},48%,52%)`)
    k.addColorStop(0.6, `hsl(${h},46%,40%)`)
    k.addColorStop(1, `hsl(${h},42%,14%)`)
    g.fillStyle = k
    g.fillRect(i * w, 0, w, s)
    for (let y = rnd(60); y < s; y += rnd(70, 110)) {
      g.fillStyle = 'rgba(40,26,8,0.8)'
      g.fillRect(i * w, y, w, 3)
      g.fillStyle = 'rgba(240,220,150,0.4)'
      g.fillRect(i * w, y + 3, w, 2)
    }
  }
}

/** Enduit de façade : taches, coulures, éclats montrant la brique. */
export const plaster: Paint = (g, s) => {
  g.fillStyle = '#f0ece4'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 46; i++) {
    const x = rnd(s)
    const y = rnd(s)
    const r = rnd(20, 100)
    const c = R() < 0.65 ? '#5a3a24' : '#fff'
    const a = rnd(0.05, 0.22)
    tiled(s, x, y, r, (X, Y) => blob(g, X, Y, r, c, a))
  }
  for (let i = 0; i < 12; i++) {
    const k = g.createLinearGradient(0, 0, 0, s)
    k.addColorStop(0, `rgba(60,36,20,${rnd(0.1, 0.34)})`)
    k.addColorStop(1, 'rgba(60,36,20,0)')
    g.fillStyle = k
    g.fillRect(rnd(s), 0, rnd(4, 18), s)
  }
  speck(g, s, 1800, 0.14)
}

/** Graffiti : lettres rondes superposées, contour, halo, coulures. Fond transparent. */
export const graffiti =
  (word: string, colors: [string, string, string], tilt = -0.06): Paint =>
  (g, s) => {
    g.clearRect(0, 0, s, s)
    for (let i = 0; i < 16; i++) blob(g, rnd(0.12, 0.88) * s, rnd(0.3, 0.7) * s, rnd(0.08, 0.2) * s, colors[i % 2 ? 2 : 0], 0.4)
    g.save()
    g.translate(s / 2, s / 2)
    g.rotate(tilt)
    const n = word.length
    const size = (s * 1.22) / n
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.font = `900 ${size * 1.25}px "Fredoka", "Arial Rounded MT Bold", Impact, sans-serif`
    for (const pass of [0, 1, 2, 3]) {
      ;[...word].forEach((c, i) => {
        g.save()
        g.translate((i - (n - 1) / 2) * size * 0.72, Math.sin(i * 2.1) * size * 0.12)
        g.rotate(Math.sin(i * 1.7) * 0.16)
        g.scale(1, 1.25)
        if (pass === 0) {
          g.strokeStyle = colors[2]
          g.lineWidth = size * 0.36
          g.strokeText(c, size * 0.05, size * 0.06)
        } else if (pass === 1) {
          g.strokeStyle = '#191420'
          g.lineWidth = size * 0.22
          g.strokeText(c, 0, 0)
        } else if (pass === 2) {
          const k = g.createLinearGradient(0, -size * 0.6, 0, size * 0.6)
          k.addColorStop(0, colors[0])
          k.addColorStop(1, colors[1])
          g.fillStyle = k
          g.fillText(c, 0, 0)
        } else {
          g.fillStyle = 'rgba(255,255,255,0.75)'
          g.beginPath()
          g.ellipse(-size * 0.12, -size * 0.28, size * 0.09, size * 0.04, -0.5, 0, 7)
          g.fill()
        }
        g.restore()
      })
    }
    g.restore()
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = colors[i % 3]
      g.globalAlpha = 0.65
      g.lineWidth = rnd(2, 5)
      const x = rnd(0.2, 0.8) * s
      const y = rnd(0.55, 0.66) * s
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x, y + rnd(20, 80))
      g.stroke()
    }
    // Usure : la peinture s'écaille
    g.globalAlpha = 1
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(0,0,0,${rnd(0.2, 0.9)})`
      g.fillRect(rnd(s), rnd(s), rnd(1, 7), rnd(1, 5))
    }
    g.globalCompositeOperation = 'source-over'
  }

/** Façade : fenêtres à volets, portes, balcons peints ; allumées au hasard. */
export const facade =
  (lit = 0): Paint =>
  (g, s) => {
    plaster(g, s)
    const n = 3
    const w = s / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x = i * w + w * 0.28
        const y = j * w + w * 0.2
        const on = R() < lit
        g.fillStyle = 'rgba(60,40,30,0.5)'
        g.fillRect(x - 5, y - 5, w * 0.44 + 10, w * 0.5 + 14)
        g.fillStyle = on ? '#ffcf7a' : '#4a4648'
        g.fillRect(x, y, w * 0.44, w * 0.5)
        g.fillStyle = on ? 'rgba(120,70,20,0.4)' : 'rgba(150,140,130,0.5)'
        for (let k = 0; k < 6; k++) g.fillRect(x, y + (k * w * 0.5) / 6, w * 0.44, 2)
        g.fillRect(x + w * 0.21, y, 4, w * 0.5)
        g.fillStyle = 'rgba(255,250,240,0.55)'
        g.fillRect(x - 9, y + w * 0.5 + 8, w * 0.44 + 18, 6)
        g.fillStyle = 'rgba(60,36,20,0.25)'
        g.fillRect(x, y + w * 0.5 + 14, 6, rnd(10, 40))
      }
  }
