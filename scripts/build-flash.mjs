/**
 * Construit public/models/flash.glb à partir de Sam/base_basic_pbr.glb (design de Flash par Sam).
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité en 2048²), ~500 k triangles, et déjà riggé : squelette de type Mixamo
 * (52 os, doigts compris), 12 influences par sommet, 4 animations (non utilisées : le jeu anime
 * ses boxeurs lui-même). Le traitement est celui de scripts/models/rigged.mjs : les gants touchent
 * la veste, donc les poids d'origine sont regroupés plutôt que recalculés par découpage géométrique.
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:flash
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'flash',
  src: 'Sam/base_basic_pbr.glb',
  out: 'public/models/flash.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cou et col de la veste. */
  headFrac: 0.79,
  /** Gant sous la manchette ; bottes sous le bas du pantalon (mesurés sur le modèle normalisé). */
  gloveBelow: 1.0,
  bootTop: 0.25,
  /** Les gants touchent veste et pantalon : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
})
