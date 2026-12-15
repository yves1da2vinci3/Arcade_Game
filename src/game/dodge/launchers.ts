/** Les 4 lanceurs de Dodgeball Royale : fiche, stats et avantages de jeu (cahier dodgeball § 4.1). */
import { DODGE } from './config'
import type { LauncherId } from './types'

export interface LauncherMods {
  /** Multiplicateur de vitesse des balles lancées. */
  ballSpeed: number
  /** Multiplicateur de déplacement (dérivé de la Vitesse). */
  move: number
  dashCooldown: number
  catchWindow: number
  catchRadius: number
  lives: number
  /** Rebonds du Super-Tir sur les murs. */
  superBounce: number
  /** Cintrage latéral du tir (rad/s). */
  curve: number
}

export interface Launcher {
  id: LauncherId
  name: string
  style: string
  tagline: string
  perk: string
  power: number
  speed: number
  accent: string
  /** Couleur secondaire (maillot, short) de la silhouette provisoire. */
  trim: string
  /** Portrait illustré (fourni plus tard) : un repli dégradé s'affiche tant qu'il manque. */
  portrait: string
  /** Modèle glTF riggé (scripts/build-launchers.mjs) ; sans lui, la silhouette provisoire sert. */
  model?: string
  /** Animations capturées du lanceur (scripts/build-dodge-anims.mjs), os seuls. */
  anims: string
  mods: LauncherMods
}

const move = (speed: number) => 0.8 + speed * 0.004

export const LAUNCHERS: Record<LauncherId, Launcher> = {
  blaze: {
    id: 'blaze',
    name: 'Blaze',
    style: 'Canonnier',
    tagline: 'Canonnier • Tirs enflammés ultra-rapides',
    perk: 'Balles ×1,15 plus rapides',
    power: 95,
    speed: 60,
    accent: '#ff4d4d',
    trim: '#2a0d12',
    portrait: '/dodge/launchers/blaze.jpg',
    model: `${import.meta.env.BASE_URL}models/dodge/blaze.glb`,
    anims: `${import.meta.env.BASE_URL}models/dodge/anims/blaze.glb`,
    mods: { ballSpeed: 1.15, move: move(60), dashCooldown: 1.5, catchWindow: 0.4, catchRadius: 1, lives: DODGE.lives, superBounce: 0, curve: 0 },
  },
  vortex: {
    id: 'vortex',
    name: 'Vortex',
    style: 'Agile',
    tagline: 'Agile • Esquives et tirs courbés',
    perk: 'Dash rechargé en 1,0 s · tirs courbés',
    power: 65,
    speed: 95,
    accent: '#3fc8ff',
    trim: '#0d2a3a',
    portrait: '/dodge/launchers/vortex.jpg',
    model: `${import.meta.env.BASE_URL}models/dodge/vortex.glb`,
    anims: `${import.meta.env.BASE_URL}models/dodge/anims/vortex.glb`,
    mods: { ballSpeed: 1, move: move(95), dashCooldown: 1.0, catchWindow: 0.4, catchRadius: 1, lives: DODGE.lives, superBounce: 0, curve: 0.55 },
  },
  spark: {
    id: 'spark',
    name: 'Spark',
    style: 'Interception',
    tagline: 'Interception • Réflexe éclair au vol',
    perk: 'Attrape 0,5 s · rayon ×1,15',
    power: 70,
    speed: 80,
    accent: '#ffd23f',
    trim: '#1d1a3a',
    portrait: '/dodge/launchers/spark.jpg',
    model: `${import.meta.env.BASE_URL}models/dodge/spark.glb`,
    anims: `${import.meta.env.BASE_URL}models/dodge/anims/spark.glb`,
    mods: { ballSpeed: 1, move: move(80), dashCooldown: 1.5, catchWindow: 0.5, catchRadius: 1.15, lives: DODGE.lives, superBounce: 0, curve: 0 },
  },
  tank: {
    id: 'tank',
    name: 'Tank',
    style: 'Défense solide',
    tagline: 'Défense solide • Tirs rebondissants',
    perk: '3 cœurs · Super-Tir qui rebondit',
    power: 85,
    speed: 55,
    accent: '#3ddc84',
    trim: '#c9a227',
    portrait: '/dodge/launchers/tank.jpg',
    model: `${import.meta.env.BASE_URL}models/dodge/tank.glb`,
    anims: `${import.meta.env.BASE_URL}models/dodge/anims/tank.glb`,
    mods: { ballSpeed: 1, move: move(55), dashCooldown: 1.5, catchWindow: 0.4, catchRadius: 1, lives: DODGE.lives + 1, superBounce: 1, curve: 0 },
  },
}

export const launcherOf = (id: LauncherId) => LAUNCHERS[id] ?? LAUNCHERS.blaze
