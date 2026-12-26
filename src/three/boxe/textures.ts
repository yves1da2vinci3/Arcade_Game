/** Textures procédurales (canvas) : aucun asset externe requis. */
import * as THREE from 'three'

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function toTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function neonStroke(ctx: CanvasRenderingContext2D, color: string, width: number, draw: () => void) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = color
  for (const [w, blur, alpha] of [
    [width * 3, width * 4, 0.35],
    [width * 1.6, width * 2, 0.7],
    [width, width, 1],
  ] as const) {
    ctx.globalAlpha = alpha
    ctx.lineWidth = w
    ctx.shadowBlur = blur
    draw()
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  ctx.lineWidth = Math.max(1, width * 0.35)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  draw()
  ctx.stroke()
  ctx.restore()
}

/** Tapis du ring : toile violette usée, liseré, glyphes néon discrets. */
export function makeMatTexture() {
  const S = 1024
  const [c, ctx] = makeCanvas(S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.75)
  g.addColorStop(0, '#5a3a8f')
  g.addColorStop(0.6, '#3e2766')
  g.addColorStop(1, '#2a1849')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)

  // grain de toile
  const img = ctx.getImageData(0, 0, S, S)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)

  // taches d'usure
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(20,8,35,${Math.random() * 0.12})`
    ctx.beginPath()
    ctx.ellipse(Math.random() * S, Math.random() * S, 10 + Math.random() * 60, 6 + Math.random() * 30, Math.random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }

  // bordure
  ctx.strokeStyle = 'rgba(190,150,255,0.55)'
  ctx.lineWidth = 10
  ctx.strokeRect(40, 40, S - 80, S - 80)
  ctx.strokeStyle = 'rgba(190,150,255,0.18)'
  ctx.lineWidth = 3
  ctx.strokeRect(62, 62, S - 124, S - 124)

  // triangle central néon
  ctx.globalAlpha = 0.55
  neonStroke(ctx, '#ff4fd8', 5, () => {
    ctx.beginPath()
    ctx.moveTo(S / 2, S / 2 - 150)
    ctx.lineTo(S / 2 + 140, S / 2 + 95)
    ctx.lineTo(S / 2 - 140, S / 2 + 95)
    ctx.closePath()
  })
  ctx.globalAlpha = 0.45
  neonStroke(ctx, '#4fd8ff', 4, () => {
    ctx.beginPath()
    ctx.arc(S / 2, S / 2, 220, 0, Math.PI * 2)
  })
  ctx.globalAlpha = 1

  // logos de coin
  ctx.font = '700 58px Fredoka, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const corners: [number, number, number, string][] = [
    [S / 2, 140, 0, '#4fd8ff'],
    [S / 2, S - 140, Math.PI, '#ff9a3d'],
    [140, S / 2, -Math.PI / 2, '#ff4fd8'],
    [S - 140, S / 2, Math.PI / 2, '#b04fff'],
  ]
  for (const [x, y, r, col] of corners) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(r)
    ctx.globalAlpha = 0.35
    ctx.fillStyle = col
    ctx.shadowColor = col
    ctx.shadowBlur = 18
    ctx.fillText('BOXE ROYALE', 0, 0)
    ctx.restore()
  }
  return toTexture(c)
}

/** Enseigne néon (texture émissive sur fond transparent). */
export function makeNeonSign(kind: 'logo' | 'ko' | 'glove' | 'bolt' | 'pow' | 'gamepad', color: string, color2 = '#ffffff') {
  const W = 512
  const H = kind === 'logo' ? 256 : 512
  const [c, ctx] = makeCanvas(W, H)
  ctx.clearRect(0, 0, W, H)
  if (kind === 'logo' || kind === 'ko' || kind === 'pow') {
    const text = kind === 'logo' ? 'BOXE ROYALE' : kind === 'ko' ? 'K.O.' : 'POW!'
    ctx.font = `700 ${kind === 'logo' ? 78 : 150}px Fredoka, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.shadowColor = color
    ctx.strokeStyle = color
    for (const [w, b, a] of [
      [16, 40, 0.35],
      [9, 20, 0.7],
      [5, 8, 1],
    ] as const) {
      ctx.globalAlpha = a
      ctx.lineWidth = w
      ctx.shadowBlur = b
      ctx.strokeText(text, W / 2, H / 2)
    }
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
    ctx.lineWidth = 2
    ctx.strokeStyle = color2
    ctx.strokeText(text, W / 2, H / 2)
    ctx.restore()
    if (kind === 'logo') {
      neonStroke(ctx, color2 === '#ffffff' ? '#4fd8ff' : color2, 4, () => {
        ctx.beginPath()
        ctx.roundRect(18, 18, W - 36, H - 36, 40)
      })
    }
  } else if (kind === 'glove') {
    neonStroke(ctx, color, 7, () => {
      ctx.beginPath()
      ctx.roundRect(150, 110, 210, 210, 90)
      ctx.moveTo(165, 250)
      ctx.quadraticCurveTo(120, 220, 140, 170)
      ctx.roundRect(185, 320, 150, 80, 16)
    })
  } else if (kind === 'bolt') {
    neonStroke(ctx, color, 8, () => {
      ctx.beginPath()
      ctx.moveTo(290, 60)
      ctx.lineTo(160, 280)
      ctx.lineTo(250, 280)
      ctx.lineTo(210, 450)
      ctx.lineTo(360, 210)
      ctx.lineTo(265, 210)
      ctx.closePath()
    })
  } else {
    neonStroke(ctx, color, 7, () => {
      ctx.beginPath()
      ctx.roundRect(90, 170, 330, 170, 80)
      ctx.moveTo(170, 225)
      ctx.lineTo(170, 285)
      ctx.moveTo(140, 255)
      ctx.lineTo(200, 255)
    })
    neonStroke(ctx, color2, 6, () => {
      ctx.beginPath()
      ctx.arc(330, 230, 14, 0, Math.PI * 2)
      ctx.moveTo(384, 270)
      ctx.arc(370, 270, 14, 0, Math.PI * 2)
    })
  }
  return toTexture(c)
}

/** Écran géant (jumbotron) : dégradé + texte. */
export function makeScreenTexture(title: string, sub: string, a: string, b: string) {
  const [c, ctx] = makeCanvas(512, 288)
  const g = ctx.createLinearGradient(0, 0, 512, 288)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 288)
  for (let y = 0; y < 288; y += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(0, y, 512, 1.5)
  }
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.font = '700 64px Fredoka, sans-serif'
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 12
  ctx.fillText(title, 256, 140)
  ctx.font = '700 30px "JetBrains Mono", monospace'
  ctx.fillText(sub, 256, 200)
  return toTexture(c)
}

/** Ombre portée douce (disque radial). */
export function makeBlobTexture() {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,0.75)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.35)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return toTexture(c, false)
}

/** Halo coloré au sol. */
export function makeGlowTexture() {
  const [c, ctx] = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return toTexture(c, false)
}

/** Charge les polices avant de dessiner des textes sur canvas. */
export function fontsReady(): Promise<void> {
  if (!('fonts' in document)) return Promise.resolve()
  return Promise.all([
    document.fonts.load('700 64px Fredoka'),
    document.fonts.load('700 30px "JetBrains Mono"'),
  ]).then(() => undefined, () => undefined)
}
