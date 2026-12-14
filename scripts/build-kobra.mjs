/**
 * Construit public/models/kobra.glb à partir de Kobra_new/base_basic_pbr.glb (Kobra, design de Chloé).
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (53 os, avec un os
 * `Chest`), 8 influences par sommet, pensé pour le muay-thaï (coudes, genoux, tibias). Traitement de
 * scripts/models/rigged.mjs : les poids d'origine sont regroupés sur les articulations du jeu.
 *
 * Son animation `human_000079` (boucle de 4,5 s, sur place) est sa danse de victoire, écrite sous le
 * nom `dance` (look.danceClip, characters.ts).
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:kobra
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'kobra',
  src: 'Kobra_new/base_basic_pbr.glb',
  out: 'public/models/kobra.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, tresse et cou (cou à 1,53). */
  headFrac: 0.79,
  /** Gant sous l'avant-bras (poignets à 1,06) ; bottes sous le haut des chevilles. */
  gloveBelow: 1.1,
  bootTop: 0.2,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000079', as: 'dance' },
})
