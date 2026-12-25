/** Les balles de Dodgeball Royale : fiche d'affichage (salon, terrain, portraits). Effets de jeu : BALL_RULES (config.ts). */
import { BALL_RULES } from './config'
import type { BallId } from './types'

export interface BallInfo {
  id: BallId
  name: string
  tagline: string
  /** Effet de jeu, en clair (salon). */
  effect: string
  /** Modèle glTF (scripts/build-balls.mjs), diamètre 1. */
  model: string
  /** Couleur de la traînée en vol (Super-Tir : `superTrail`). */
  trail: string
  superTrail: string
  /** Couleur d'accent (pastilles du salon, lueur). */
  accent: string
  /** Balle lumineuse : sa texture émissive pulse. */
  glow: boolean
  speedMul: number
  catchMul: number
}

const model = (id: BallId | 'gold') => `${import.meta.env.BASE_URL}models/dodge/ball_${id}.glb`

export const BALLS: Record<BallId, BallInfo> = {
  classic: {
    id: 'classic',
    name: 'Classique',
    tagline: 'Le cuir des gymnases',
    effect: 'Règles normales',
    model: model('classic'),
    trail: '#ff9a2e',
    superTrail: '#ff3d1f',
    accent: '#f4efe6',
    glow: false,
    ...BALL_RULES.classic,
  },
  lightning: {
    id: 'lightning',
    name: 'Éclair',
    tagline: 'Néon chargé à bloc',
    effect: 'Tirs ×1,12 · attrape plus dure',
    model: model('lightning'),
    trail: '#3fd0ff',
    superTrail: '#9be8ff',
    accent: '#3fd0ff',
    glow: true,
    ...BALL_RULES.lightning,
  },
}

/** Balle d'or : une par manche, en plus des balles choisies au salon (mêmes vitesse et fenêtre d'attrape). */
export const GOLD_BALL = { model: model('gold'), trail: '#ffd24a', accent: '#f7c548' }

export const ballOf = (id: BallId | undefined) => BALLS[id ?? 'classic'] ?? BALLS.classic
