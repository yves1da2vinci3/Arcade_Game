/** Ambiance de chaque map : ciel, brume, lumières, astre, particules, premier plan et pièces d'habillage. */
import type { RelaisMap } from '../../game/relais/types'
import type { PieceId } from './listePieces'

export interface Theme {
  brume: string
  /** Fond pâle des zones en 2D. */
  papier: string
  /** Début et fin de la brume. */
  fog: [number, number]
  ciel: [number, string][]
  /** Ciel de l'hémisphère, sol, force. */
  hemi: [string, string, number]
  soleil: [string, number]
  face: [string, number]
  contre: [string, number]
  /** Lueur qui suit le duo. */
  lueur: [string, number]
  /** Reflets : face, dos, fond ; force. */
  reflets: [string, string, string, number]
  astre: 'soleil' | 'lune' | 'puits' | 'halo'
  /** Nappes au pied du décor : centre, bord, force. */
  nappes: [string, string, number]
  /** Ce qui vole : couleur, taille, nombre, chute, lueur. */
  vol: { color: string; size: [number, number]; n: number; fall: number; drift: number; rond?: boolean }
  /** Premier plan flou : couleurs de la branche, et du pilier [clair, sombre]. */
  devant: { tige: string; feuilles: [string, string, string]; pilier: [string, string] }
  pilier: PieceId
  /** Vapeur au-dessus de l'eau. */
  vapeur?: boolean
  vignette: number
}

export const THEMES: Record<RelaisMap, Theme> = {
  crepuscule: {
    brume: '#b98aa0',
    papier: '#e9c3b4',
    fog: [20, 92],
    ciel: [[0, '#2b2556'], [0.3, '#5a3f7c'], [0.42, '#a9608a'], [0.485, '#ee9a7e'], [0.51, '#ffc792'], [0.56, '#c98fa0'], [1, '#8a6a90']],
    hemi: ['#b9a4ee', '#6a4660', 1.25],
    soleil: ['#ffd2a4', 2.7],
    face: ['#ffe2cc', 1.1],
    contre: ['#ff8e6a', 1.5],
    lueur: ['#ffb066', 16],
    reflets: ['#ffd6b0', '#a78ae0', '#ff9c7c', 0.5],
    astre: 'soleil',
    nappes: ['255,214,206', '236,186,200', 0.75],
    vol: { color: '#ffc2d2', size: [0.085, 0.06], n: 150, fall: 0.45, drift: 0.5 },
    devant: { tige: 'rgba(48,24,40,0.95)', feuilles: ['rgba(232,120,160,0.75)', 'rgba(196,84,128,0.75)', 'rgba(255,168,190,0.7)'], pilier: ['120,26,30', '70,14,30'] },
    pilier: 'pilier',
    vignette: 0.42,
  },
  neige: {
    brume: '#4a6796',
    papier: '#7f9cc6',
    fog: [22, 105],
    ciel: [[0, '#0a1230'], [0.3, '#13234f'], [0.42, '#22407c'], [0.5, '#4a72ae'], [0.56, '#5b80b4'], [1, '#2c4672']],
    hemi: ['#a9c4ff', '#3c4a78', 1.45],
    soleil: ['#cfe0ff', 2.3],
    face: ['#ffe6cc', 1.15],
    contre: ['#8fb6ff', 1.9],
    lueur: ['#ffb060', 22],
    reflets: ['#ffdcb0', '#7fa4f0', '#9cc0ff', 0.55],
    astre: 'lune',
    nappes: ['190,214,250', '140,172,224', 0.5],
    vol: { color: '#ffffff', size: [0.07, 0.07], n: 320, fall: 0.95, drift: 0.35, rond: true },
    devant: { tige: 'rgba(24,30,48,0.95)', feuilles: ['rgba(40,72,78,0.85)', 'rgba(220,234,255,0.85)', 'rgba(60,96,104,0.8)'], pilier: ['74,48,40', '30,22,34'] },
    pilier: 'pilier',
    vignette: 0.46,
  },
  bains: {
    brume: '#3d6466',
    papier: '#86aaa2',
    fog: [16, 62],
    ciel: [[0, '#8fc6cc'], [0.16, '#4c7f86'], [0.36, '#24474c'], [0.52, '#1d3a3e'], [1, '#17302f']],
    hemi: ['#a9dcdc', '#4c5a48', 1.45],
    soleil: ['#d8f2ea', 2.0],
    face: ['#ffe2bc', 1.25],
    contre: ['#7fd8dc', 1.3],
    lueur: ['#ffb25a', 24],
    reflets: ['#ffd9a8', '#6cc4c8', '#ffb870', 0.5],
    astre: 'puits',
    nappes: ['206,236,232', '150,200,198', 0.42],
    vol: { color: '#ffe6a8', size: [0.035, 0.035], n: 90, fall: -0.12, drift: 0.12, rond: true },
    devant: { tige: 'rgba(40,34,26,0.95)', feuilles: ['rgba(70,96,60,0.8)', 'rgba(50,74,52,0.8)', 'rgba(112,130,78,0.7)'], pilier: ['92,92,76', '40,48,44'] },
    pilier: 'pilier_moussu',
    vapeur: true,
    vignette: 0.55,
  },
  canyon: {
    brume: '#b4d6b8',
    papier: '#d3e6c4',
    fog: [18, 84],
    ciel: [[0, '#8cc4d8'], [0.3, '#bfe2e0'], [0.45, '#eaf4d6'], [0.52, '#f4f6d8'], [0.6, '#bcdcbc'], [1, '#7faa92']],
    hemi: ['#e2f4e4', '#5c7048', 1.5],
    soleil: ['#fff0c4', 3.0],
    face: ['#fff2dc', 0.9],
    contre: ['#d8ffc0', 1.2],
    lueur: ['#ffc070', 8],
    reflets: ['#fff0cc', '#a8dcc0', '#e4ffc8', 0.55],
    astre: 'halo',
    nappes: ['240,252,240', '206,232,214', 0.8],
    vol: { color: '#c4e08a', size: [0.1, 0.045], n: 90, fall: 0.4, drift: 0.5 },
    devant: { tige: 'rgba(60,92,40,0.95)', feuilles: ['rgba(88,140,56,0.85)', 'rgba(60,108,44,0.85)', 'rgba(136,178,76,0.75)'], pilier: ['96,134,58', '46,80,36'] },
    pilier: 'pilier_moussu',
    vignette: 0.34,
  },
}
