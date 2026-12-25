/**
 * Persos jouables de Chat & Souris : trois lanceurs du Dodgeball (Blaze, Spark, Vortex) et deux boxeurs (Mantis,
 * Zumbi). Chacun garde son modèle texturé ; ses animations de course viennent de public/models/chase/{id}.glb
 * (scripts/build-chase.mjs : clips de Blaze_chasing/ transposés sur son squelette).
 */
import type { ChaseCharId } from './types'

/** Avantages de jeu (passifs du cahier § 4). Valeurs neutres : 1 pour les multiplicateurs, 0 pour les bonus. */
export interface ChaseMods {
  /** Vitesse de sprint. */
  sprint: number
  /** Durée du franchissement de bloc (plus petit : plus rapide). */
  vault: number
  /** Durée de la glissade. */
  slide: number
  /** Demi-tour sans perte de vitesse. */
  keepTurn: boolean
  /** Portée de la fente de capture, en plus (m). */
  lungeReach: number
  /** Recharge de l'esquive de la Souris. */
  dodgeCd: number
  /** Trébuchement et recharge après une fente ratée. */
  missPenalty: number
}

export interface ChaseChar {
  id: ChaseCharId
  name: string
  style: string
  tagline: string
  /** Passif, en une ligne (écran de choix). */
  perk: string
  accent: string
  /** Modèle texturé (squelette de jeu à 16 os). */
  model: string
  /** Animations du mode, transposées sur ce modèle. */
  anims: string
  mods: ChaseMods
}

const BASE = import.meta.env.BASE_URL
const NEUTRAL: ChaseMods = { sprint: 1, vault: 1, slide: 1, keepTurn: false, lungeReach: 0, dodgeCd: 1, missPenalty: 1 }

export const CHASE_CHARS: Record<ChaseCharId, ChaseChar> = {
  blaze: {
    id: 'blaze',
    name: 'Blaze',
    style: 'Chasseur',
    tagline: 'Chasseur • Fente de capture la plus longue',
    perk: 'Fente de capture +0,3 m',
    accent: '#ff4d4d',
    model: `${BASE}models/dodge/blaze.glb`,
    anims: `${BASE}models/chase/blaze.glb`,
    mods: { ...NEUTRAL, lungeReach: 0.3 },
  },
  spark: {
    id: 'spark',
    name: 'Spark',
    style: 'Réflexe',
    tagline: 'Réflexe • Se relève plus vite',
    perk: 'Fente ratée : trébuche et recharge −35 %',
    accent: '#ffd23f',
    model: `${BASE}models/dodge/spark.glb`,
    anims: `${BASE}models/chase/spark.glb`,
    mods: { ...NEUTRAL, missPenalty: 0.65 },
  },
  vortex: {
    id: 'vortex',
    name: 'Vortex',
    style: 'Agile',
    tagline: 'Agile • Esquives à répétition',
    perk: 'Esquive / feinte rechargée −30 %',
    accent: '#3fc8ff',
    model: `${BASE}models/dodge/vortex.glb`,
    anims: `${BASE}models/chase/vortex.glb`,
    mods: { ...NEUTRAL, dodgeCd: 0.7 },
  },
  mantis: {
    id: 'mantis',
    name: 'Koffi',
    style: 'Vitesse',
    tagline: 'Vitesse • Sprint et franchissements rapides',
    perk: 'Sprint +8 % · franchissement plus rapide',
    accent: '#7ee36b',
    model: `${BASE}models/mantis.glb`,
    anims: `${BASE}models/chase/mantis.glb`,
    mods: { ...NEUTRAL, sprint: 1.08, vault: 0.8 },
  },
  zumbi: {
    id: 'zumbi',
    name: 'Zumbi',
    style: 'Capoeira',
    tagline: 'Capoeira • Glissades et virages sans freiner',
    perk: 'Glissade +20 % · demi-tour sans perte de vitesse',
    accent: '#f0a03f',
    model: `${BASE}models/chase/corps_zumbi.glb`,
    anims: `${BASE}models/chase/zumbi.glb`,
    mods: { ...NEUTRAL, slide: 1.2, keepTurn: true },
  },
}

export const chaseCharOf = (id: ChaseCharId) => CHASE_CHARS[id] ?? CHASE_CHARS.blaze
