/**
 * Construit public/models/pantin.glb à partir de Pantin/base_basic_pbr.glb : le patin du mode Entraînement.
 *
 * Le fichier source est le mannequin seul (pose en A, 1,9 m), texturé en PBR (cuir noir capitonné, cibles
 * blanches et numéros, liserés rouges et fauves), ~500 k triangles, déjà riggé : squelette de type Mixamo
 * (52 os, sans os `Chest` comme Ken, orteils `LeftToeBase` / `RightToeBase`), sans animation.
 * Traitement de scripts/models/rigged.mjs : les poids d'origine sont regroupés sur les articulations du jeu.
 * Le patin garde le kit, la garde et l'esquive de Titan (sim.ts, PATIN_LOOK dans characters.ts).
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:pantin
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'pantin',
  src: 'Pantin/base_basic_pbr.glb',
  out: 'public/models/pantin.glb',
  /** Au-dessus de cette fraction de la hauteur : tête (plus dense). */
  headFrac: 0.8,
  /** Gant (main et poignet) ; pieds sous le haut des chevilles. */
  gloveBelow: 1.05,
  bootTop: 0.16,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
})
