/** Les boxeurs jouables : fiche, statistiques, bonus de gameplay et apparence 3D. */

export type CharacterId = 'titan' | 'nova' | 'flash' | 'kobra'

export interface CharacterLook {
  skin: string
  /** Échelle globale du modèle. */
  scale: number
  /** Largeur d'épaules / volume du buste (1 = gabarit moyen). */
  shoulders: number
  chest: number
  hair: 'curly' | 'locs' | 'spiky' | 'braid'
  hairColor: string
  /** Couleur des locks (Nova), si différente des cheveux. */
  locColor?: string
  beadColor?: string
  beard?: boolean
  headwear: { kind: 'band' | 'visor' | 'hood' | 'none'; color: string }
  top: { kind: 'tank' | 'bra' | 'jacket'; color: string; trim: string; inner?: string }
  gloves: { L: string; R: string; glow?: string; metalR?: boolean; tape?: boolean }
  bottoms: { kind: 'shorts' | 'pants'; color: string; trim: string }
  boots: string
  /** Ceinture (sinon la bordure du short). */
  belt?: string
  /** Modèle glTF riggé (remplace le modèle procédural, qui sert alors de repli pendant le chargement). */
  model?: string
}

export interface CharacterMods {
  /** Multiplicateur de dégâts (dérivé de la Force). */
  dmg: number
  /** Multiplicateur de vitesse de déplacement (dérivé de la Vitesse). */
  speed: number
  knockback: number
  dashCooldown: number
  staminaRegen: number
  guardReduction: number
  /** Bonus de dégâts d'un coup porté juste après un blocage réussi. */
  counterBonus: number
}

export interface Character {
  id: CharacterId
  name: string
  className: string
  tagline: string
  special: string
  /** Onomatopée et couleur de l'uppercut (la « spéciale »). */
  specialWord: string
  accent: string
  stats: { force: number; vitesse: number }
  perk: string
  mods: CharacterMods
  look: CharacterLook
}

const dmgFromForce = (f: number) => 0.55 + f * 0.0055
const speedFromVitesse = (v: number) => 0.6 + v * 0.005

const BASE_MODS = { knockback: 1, dashCooldown: 1.5, staminaRegen: 1, guardReduction: 0.8, counterBonus: 0 }

export const CHARACTERS: Record<CharacterId, Character> = {
  titan: {
    id: 'titan',
    name: 'Titan',
    className: 'Poids lourd',
    tagline: 'Poids lourd • Coups dévastateurs',
    special: 'Coup de Tonnerre',
    specialWord: 'TONNERRE !',
    accent: '#ffd23a',
    stats: { force: 95, vitesse: 55 },
    perk: 'Recul des coups ×1,3',
    mods: { ...BASE_MODS, dmg: dmgFromForce(95), speed: speedFromVitesse(55), knockback: 1.3 },
    look: {
      skin: '#5a3620',
      scale: 1.08,
      shoulders: 1.22,
      chest: 1.12,
      hair: 'curly',
      hairColor: '#140c08',
      beard: true,
      headwear: { kind: 'band', color: '#e0262f' },
      top: { kind: 'tank', color: '#d6232f', trim: '#f4f1ea' },
      gloves: { L: '#ece8e2', R: '#ece8e2', tape: true },
      bottoms: { kind: 'shorts', color: '#c81e2a', trim: '#f4f1ea' },
      boots: '#d32a2e',
      belt: '#e0b23a',
      model: `${import.meta.env.BASE_URL}models/titan.glb`,
    },
  },
  nova: {
    id: 'nova',
    name: 'Nova',
    className: 'Agile',
    tagline: 'Agile • Esquives ultra-rapides',
    special: 'Pas de Comète',
    specialWord: 'COMÈTE !',
    accent: '#4fd8ff',
    stats: { force: 70, vitesse: 92 },
    perk: 'Esquive rechargée en 1 s',
    mods: { ...BASE_MODS, dmg: dmgFromForce(70), speed: speedFromVitesse(92), dashCooldown: 1.0 },
    look: {
      skin: '#6e4128',
      scale: 0.96,
      shoulders: 0.92,
      chest: 0.92,
      hair: 'locs',
      hairColor: '#1a1210',
      locColor: '#1fb5a8',
      beadColor: '#ffd23a',
      headwear: { kind: 'visor', color: '#3fd0ff' },
      top: { kind: 'bra', color: '#141820', trim: '#3fd0ff' },
      gloves: { L: '#59dcff', R: '#59dcff', glow: '#2fc8ff' },
      bottoms: { kind: 'shorts', color: '#16a3b8', trim: '#0d2630' },
      boots: '#e8f6ff',
      model: `${import.meta.env.BASE_URL}models/nova.glb`,
    },
  },
  flash: {
    id: 'flash',
    name: 'Flash',
    className: 'Rafale',
    tagline: 'Combos en rafale • Endurance +',
    special: 'Rafale Éclair',
    specialWord: 'ÉCLAIR !',
    accent: '#ffd23a',
    stats: { force: 65, vitesse: 96 },
    perk: 'Endurance régénérée ×1,35',
    mods: { ...BASE_MODS, dmg: dmgFromForce(65), speed: speedFromVitesse(96), staminaRegen: 1.35 },
    look: {
      skin: '#d9a272',
      scale: 1.0,
      shoulders: 1.0,
      chest: 1.0,
      hair: 'spiky',
      hairColor: '#15121c',
      headwear: { kind: 'none', color: '#000000' },
      top: { kind: 'jacket', color: '#2140b8', trim: '#ffd23a', inner: '#16161f' },
      gloves: { L: '#1c1c24', R: '#f2b51d', metalR: true },
      bottoms: { kind: 'pants', color: '#1a2350', trim: '#f2b51d' },
      boots: '#15121c',
      model: `${import.meta.env.BASE_URL}models/flash.glb`,
    },
  },
  kobra: {
    id: 'kobra',
    name: 'Kobra',
    className: 'Contre-attaque',
    tagline: 'Contre-attaque • Garde solide',
    special: 'Morsure du Cobra',
    specialWord: 'SSSNAP !',
    accent: '#3dff9a',
    stats: { force: 82, vitesse: 78 },
    perk: 'Garde 88 % · contre +30 %',
    mods: { ...BASE_MODS, dmg: dmgFromForce(82), speed: speedFromVitesse(78), guardReduction: 0.88, counterBonus: 0.3 },
    look: {
      skin: '#b9794e',
      scale: 0.98,
      shoulders: 0.95,
      chest: 0.95,
      hair: 'braid',
      hairColor: '#1a120e',
      headwear: { kind: 'hood', color: '#2a9a4e' },
      top: { kind: 'bra', color: '#141a16', trim: '#2fc46f' },
      gloves: { L: '#2fc46f', R: '#2fc46f' },
      bottoms: { kind: 'shorts', color: '#1f7a3e', trim: '#121212' },
      boots: '#151515',
      model: `${import.meta.env.BASE_URL}models/kobra.glb`,
    },
  },
}

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[]

export function isCharacterId(v: string): v is CharacterId {
  return v in CHARACTERS
}

/** Persos par défaut : un différent par joueur, en boucle. */
export function defaultCharacters(n: number): CharacterId[] {
  return Array.from({ length: n }, (_, i) => CHARACTER_IDS[i % CHARACTER_IDS.length])
}

const STORAGE_KEY = 'boxe-royale-picks'

/** Lit les persos choisis : `?c=titan,nova,…`, sinon la dernière sélection, sinon les défauts. */
export function resolveCharacters(search: string, n: number): CharacterId[] {
  const fromUrl = (new URLSearchParams(search).get('c') ?? '').split(',').filter(isCharacterId)
  let picks: CharacterId[] = fromUrl
  if (picks.length === 0) {
    try {
      picks = (JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as string[]).filter(isCharacterId)
    } catch {
      picks = []
    }
  }
  const def = defaultCharacters(n)
  return def.map((d, i) => picks[i] ?? d)
}

export function storeCharacters(picks: CharacterId[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(picks))
  } catch {
    /* stockage indisponible : la route ?c= suffit */
  }
}
