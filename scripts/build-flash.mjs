/**
 * Construit public/models/flash.glb à partir de FLash/base_basic_pbr.glb.
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (52 os), 12 influences
 * par sommet. Traitement de scripts/models/rigged.mjs : ses gants touchent la veste, donc les poids
 * d'origine sont regroupés plutôt que recalculés par découpage géométrique.
 *
 * Son animation `human_000063` (boucle de 2,8 s, sur place) est sa danse de victoire, écrite sous le
 * nom `dance` (look.danceClip, characters.ts).
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:flash
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'flash',
  src: 'FLash/base_basic_pbr.glb',
  out: 'public/models/flash.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cou et col de la veste. */
  headFrac: 0.79,
  /** Gant sous la manchette ; bottes sous le bas du pantalon (mesurés sur le modèle normalisé). */
  gloveBelow: 1.0,
  bootTop: 0.25,
  /** Les gants touchent veste et pantalon : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000063', as: 'dance' },
})
