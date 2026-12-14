/**
 * Construit public/models/lotus.glb à partir de « LOTUS (Mei-Lin)/base_basic_pbr.glb » (Lotus, Mei-Lin).
 *
 * Le fichier source est le personnage seul (pose en A), texturé en PBR, ~500 k triangles, déjà riggé :
 * squelette de type Mixamo (55 os, doigts compris, os de bassin `Hip_L` / `Hip_R` comme Nova, orteils
 * `Toe_L` / `Toe_R`). Traitement de scripts/models/rigged.mjs : les poids d'origine sont regroupés sur les
 * articulations du jeu.
 *
 * Son animation d'origine (1,5 s) n'est pas reprise : sa danse de victoire est procédurale (showClips.ts).
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:lotus
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'lotus',
  src: 'LOTUS (Mei-Lin)/base_basic_pbr.glb',
  out: 'public/models/lotus.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, chignon et cou. */
  headFrac: 0.79,
  /** Gant (main et bandes de poignet, poignets à 1,04) ; chaussons sous le haut des chevilles. */
  gloveBelow: 1.08,
  bootTop: 0.16,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
})
