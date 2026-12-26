/** Toiles des rings de Boxe Royale, peintes au canvas : fond usé, bordure, logo de l'arène. */
import * as THREE from 'three'
import { rng } from '../commun/envKit'

type G = CanvasRenderingContext2D
const S = 2048
const FONT = '"Arial Black", "Arial Narrow", Impact, sans-serif'

function canvas(paint: (g: G, rnd: (a: number, b: number) => number) => void, seed: number) {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const R = rng(seed)
  paint(c.getContext('2d')!, (a, b) => a + R() * (b - a))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

/** Grain de toile, taches et traces de semelles. */
function wear(g: G, rnd: (a: number, b: number) => number, o: { stains: number; alpha: number; color: string; scuffs?: number }) {
  for (let i = 0; i < o.stains; i++) {
    const [x, y, r] = [rnd(0, S), rnd(0, S), rnd(40, 260)]
    const k = g.createRadialGradient(x, y, 0, x, y, r)
    k.addColorStop(0, o.color.replace('A', String(rnd(0.2, 1) * o.alpha)))
    k.addColorStop(1, o.color.replace('A', '0'))
    g.fillStyle = k
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < (o.scuffs ?? 60); i++) {
    g.strokeStyle = o.color.replace('A', String(rnd(0.05, 0.22)))
    g.lineWidth = rnd(1, 6)
    const [x, y, a] = [rnd(S * 0.12, S * 0.88), rnd(S * 0.12, S * 0.88), rnd(0, 6.3)]
    g.beginPath()
    g.arc(x, y, rnd(20, 130), a, a + rnd(0.2, 0.9))
    g.stroke()
  }
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = i % 2 ? `rgba(0,0,0,${rnd(0, 0.05)})` : `rgba(255,255,255,${rnd(0, 0.07)})`
    g.fillRect(rnd(0, S), rnd(0, S), rnd(1, 4), rnd(1, 3))
  }
}

function crown(g: G, x: number, y: number, w: number, color: string) {
  g.save()
  g.translate(x, y)
  g.fillStyle = color
  g.beginPath()
  const h = w * 0.55
  g.moveTo(-w / 2, 0)
  for (const [a, b] of [[-0.56, -0.8], [-0.26, -0.42], [0, -1], [0.26, -0.42], [0.56, -0.8], [0.5, 0]]) g.lineTo(a * w, b * h)
  g.closePath()
  g.fill()
  g.fillRect(-w / 2, h * 0.1, w, h * 0.16)
  for (const [a, b] of [[-0.56, -0.88], [0, -1.1], [0.56, -0.88]]) {
    g.beginPath()
    g.arc(a * w, b * h, w * 0.06, 0, 7)
    g.fill()
  }
  g.restore()
}

function glove(g: G, x: number, y: number, w: number, color: string, line: string) {
  g.save()
  g.translate(x, y)
  g.fillStyle = color
  g.strokeStyle = line
  g.lineWidth = w * 0.045
  g.beginPath()
  g.ellipse(0, 0, w * 0.5, w * 0.38, 0, 0, 7)
  g.fill()
  g.beginPath()
  g.ellipse(-w * 0.24, w * 0.16, w * 0.26, w * 0.17, 0.5, 0, 7)
  g.fill()
  g.stroke()
  g.beginPath()
  g.roundRect(-w * 0.78, -w * 0.2, w * 0.3, w * 0.42, w * 0.05)
  g.fill()
  g.restore()
}

/** « BOXE / ROYALE » : lettres grasses penchées, centrées en (0, 0), largeur ≈ `w`. */
function logo(g: G, w: number, color: string, o: { crown?: string; glove?: string; bg?: string; dashes?: boolean; sub?: string } = {}) {
  const h = w * 0.27
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const word = (t: string, x: number, y: number, size: number, max: number) => {
    g.font = `italic 900 ${size}px ${FONT}`
    if (o.bg) {
      g.lineJoin = 'round'
      g.lineWidth = size * 0.2
      g.strokeStyle = color
      g.strokeText(t, x, y, max)
      g.fillStyle = o.bg
    } else g.fillStyle = color
    g.fillText(t, x, y, max)
  }
  word('BOXE', -w * 0.07, -h * 0.52, h * 1.12, w * 0.68)
  word('ROYALE', w * 0.02, h * 0.52, h * 1.12, w * 0.98)
  if (o.crown) crown(g, w * 0.37, -h * 0.5, w * 0.19, o.crown)
  if (o.glove) glove(g, -w * 0.02, h * 1.42, w * 0.2, o.glove, o.bg ?? '#fff')
  if (o.dashes) {
    g.strokeStyle = color
    g.lineWidth = w * 0.012
    for (const [a, r0, r1] of [[-2.7, 0.56, 0.64], [-2.9, 0.58, 0.68], [-2.5, 0.52, 0.6], [0.35, 0.56, 0.66], [0.2, 0.58, 0.68], [0.5, 0.54, 0.62], [-1.9, 0.36, 0.44], [-1.75, 0.35, 0.42]]) {
      g.beginPath()
      g.moveTo(Math.cos(a) * r0 * w, Math.sin(a) * r0 * w * 0.8)
      g.lineTo(Math.cos(a) * r1 * w, Math.sin(a) * r1 * w * 0.8)
      g.stroke()
    }
  }
  if (o.sub) {
    g.font = `900 ${h * 0.3}px ${FONT}`
    g.fillStyle = color
    g.fillText(o.sub, w * 0.06, h * 1.3, w * 0.86)
  }
}
/** Dessin centré sur le tapis ; `turn` : le logo se lit depuis l'autre côté du coin. */
const centered = (g: G, turn: boolean, fn: () => void, x = S / 2, y = S / 2, rot = 0) => {
  g.save()
  g.translate(x, y)
  g.rotate(rot + (turn ? Math.PI / 2 : 0))
  fn()
  g.restore()
}

/** Cascades : toile blanche, bord turquoise, logo turquoise à couronne dorée. */
export const cascadesMat = () =>
  canvas((g, rnd) => {
    g.fillStyle = '#d3ccbc'
    g.fillRect(0, 0, S, S)
    wear(g, rnd, { stains: 60, alpha: 0.14, color: 'rgba(150,124,92,A)' })
    g.strokeStyle = '#2b9c98'
    g.lineWidth = 190
    g.strokeRect(0, 0, S, S)
    g.strokeStyle = 'rgba(255,255,255,0.35)'
    g.lineWidth = 6
    g.strokeRect(104, 104, S - 208, S - 208)
    centered(g, true, () => logo(g, 940, '#2b9c98', { crown: '#e3a23a', glove: '#2b9c98', bg: '#ded8ca', dashes: true }))
  }, 11)

/** Temple : toile écrue, sceau doré, logo brun. */
export const templeMat = () =>
  canvas((g, rnd) => {
    g.fillStyle = '#e2d0a6'
    g.fillRect(0, 0, S, S)
    wear(g, rnd, { stains: 70, alpha: 0.16, color: 'rgba(120,84,44,A)' })
    g.strokeStyle = 'rgba(120,96,64,0.5)'
    g.lineWidth = 16
    g.strokeRect(96, 96, S - 192, S - 192)
    const gold = '#b98c45'
    // Volutes des coins
    for (let q = 0; q < 4; q++)
      centered(g, false, () => {
        g.strokeStyle = 'rgba(185,140,69,0.62)'
        g.lineWidth = 9
        for (const d of [-1, 1])
          for (let i = 0; i < 3; i++) {
            g.beginPath()
            g.arc(d * (90 + i * 92), -i * 12, 46 - i * 7, d > 0 ? Math.PI : 0, d > 0 ? Math.PI * 2.5 : -Math.PI * 1.5, d < 0)
            g.stroke()
          }
        g.beginPath()
        g.moveTo(0, -64)
        g.lineTo(38, 0)
        g.lineTo(0, 64)
        g.lineTo(-38, 0)
        g.closePath()
        g.stroke()
      }, S / 2 + [-1, 1, 1, -1][q] * 690, S / 2 + [-1, -1, 1, 1][q] * 690, (-Math.PI * 1) / 4 + (q * Math.PI) / 2)
    centered(g, true, () => {
      g.strokeStyle = gold
      for (const [r, w] of [[448, 12], [372, 8]]) {
        g.lineWidth = w
        g.beginPath()
        g.arc(0, 0, r, 0, 7)
        g.stroke()
      }
      // Grecque entre les deux cercles
      g.lineWidth = 11
      for (let i = 0; i < 28; i++) {
        g.save()
        g.rotate((i / 28) * Math.PI * 2)
        g.beginPath()
        g.moveTo(-34, -392)
        g.lineTo(-34, -430)
        g.lineTo(22, -430)
        g.lineTo(22, -404)
        g.lineTo(-8, -404)
        g.stroke()
        g.restore()
      }
      for (const a of [-0.8, Math.PI - 0.8]) {
        g.save()
        g.rotate(a)
        g.translate(410, 0)
        g.rotate(Math.PI / 4)
        g.fillStyle = '#e2d0a6'
        g.fillRect(-78, -78, 156, 156)
        g.strokeRect(-70, -70, 140, 140)
        g.fillStyle = gold
        g.fillRect(-36, -36, 72, 72)
        g.restore()
      }
      // Le logo coupe le sceau
      g.fillStyle = '#e2d0a6'
      g.fillRect(-500, -190, 1000, 380)
      logo(g, 900, '#4a2f22')
    })
    wear(g, rnd, { stains: 14, alpha: 0.1, color: 'rgba(255,240,200,A)', scuffs: 20 })
  }, 12)

/** Tokyo : toile blanche, logo gris au centre et aux quatre coins, liseré violet. */
export const tokyoMat = () =>
  canvas((g, rnd) => {
    g.fillStyle = '#c6c9d2'
    g.fillRect(0, 0, S, S)
    wear(g, rnd, { stains: 50, alpha: 0.12, color: 'rgba(110,116,140,A)' })
    g.strokeStyle = '#6e6a86'
    g.lineWidth = 60
    g.strokeRect(0, 0, S, S)
    const ink = '#565a68'
    centered(g, false, () => logo(g, 1060, ink, { crown: ink, glove: ink, bg: undefined, dashes: true }))
    // Un logo par coin, lisible depuis la caméra
    for (const [x, y] of [[330, 330], [S - 330, 330], [S - 330, S - 330], [330, S - 330]])
      centered(g, false, () => {
        g.globalAlpha = 0.85
        g.fillStyle = ink
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = `900 92px ${FONT}`
        g.fillText('BOXE', 0, -44, 300)
        g.fillText('ROYALE', 0, 44, 380)
      }, x, y, Math.PI / 4)
  }, 13)

/** Métro : béton peint fissuré, pochoir noir, bande de danger. */
export const metroMat = () =>
  canvas((g, rnd) => {
    g.fillStyle = '#a39c8d'
    g.fillRect(0, 0, S, S)
    wear(g, rnd, { stains: 150, alpha: 0.3, color: 'rgba(52,44,36,A)', scuffs: 160 })
    wear(g, rnd, { stains: 40, alpha: 0.22, color: 'rgba(214,206,190,A)', scuffs: 30 })
    centered(g, false, () => {
      logo(g, 1080, 'rgba(36,32,30,0.92)', { crown: 'rgba(36,32,30,0.9)', sub: 'TOURNOI DE RUE' })
    })
    for (const [x, y, r] of [[360, 360, Math.PI / 4], [S - 360, S - 360, Math.PI / 4]])
      centered(g, false, () => {
        g.globalAlpha = 0.6
        logo(g, 420, 'rgba(36,32,30,0.9)')
      }, x, y, r)
    // Le pochoir s'écaille
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(163,156,141,${rnd(0.3, 0.95)})`
      const r = rnd(1, 8)
      g.fillRect(rnd(300, S - 300), rnd(300, S - 300), r * rnd(0.5, 3), r)
    }
    // Sang séché et rouille
    for (const [x, y] of [[420, 1250], [470, 1330], [1640, 780], [1560, 700], [900, 1700]])
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(112,30,22,${rnd(0.1, 0.4)})`
        g.beginPath()
        g.ellipse(x + rnd(-90, 90), y + rnd(-70, 70), rnd(3, 34), rnd(2, 16), rnd(0, 3), 0, 7)
        g.fill()
      }
    // Fissures
    for (let i = 0; i < 26; i++) {
      let [x, y, a] = [rnd(0, S), rnd(0, S), rnd(0, 6.3)]
      g.strokeStyle = `rgba(30,24,20,${rnd(0.35, 0.8)})`
      g.lineWidth = rnd(1.5, 4.5)
      g.beginPath()
      g.moveTo(x, y)
      for (let k = 0; k < rnd(10, 40); k++) {
        a += rnd(-0.7, 0.7)
        x += Math.cos(a) * 24
        y += Math.sin(a) * 24
        g.lineTo(x, y)
      }
      g.stroke()
    }
    // Bande jaune et noire
    const B = 74
    g.save()
    g.beginPath()
    g.rect(0, 0, S, S)
    g.rect(B, B, S - 2 * B, S - 2 * B)
    g.clip('evenodd')
    g.fillStyle = '#d3a21d'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#1d1a17'
    for (let d = -S; d < S * 2; d += 128) {
      g.beginPath()
      g.moveTo(d, 0)
      g.lineTo(d + 64, 0)
      g.lineTo(d + 64 - S, S)
      g.lineTo(d - S, S)
      g.fill()
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(70,60,48,${rnd(0.2, 0.7)})`
      g.fillRect(rnd(0, S), rnd(0, S), rnd(2, 12), rnd(1, 6))
    }
    g.restore()
  }, 14)
