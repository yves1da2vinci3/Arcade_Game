/**
 * Construit public/models/titan.glb à partir de Titan_new/ (nouveau design de Titan par Lucas,
 * archive Titan_nex_UI.zip).
 *
 * Le dossier contient deux versions du même maillage (mêmes sommets, mêmes UV, ~500 k triangles,
 * 1,9 m, pose en A) :
 *   - base.glb : riggé (squelette de type Mixamo, 52 os, 12 influences par sommet), sans texture ;
 *   - base_basic_pbr.glb : texturé en PBR (couleur, normales, métal / rugosité en 2048²), sans squelette.
 * Le script prend la géométrie et les textures du second, le squelette et les poids du premier,
 * puis applique le traitement de scripts/models/rigged.mjs.
 *
 * base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé. L'ancien Titan,
 * reconstruit depuis la planche dessinée, est conservé dans scripts/legacy/build-titan-sheet.mjs.
 *
 * Usage : npm run build:titan
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'titan',
  src: 'Titan_new/base_basic_pbr.glb',
  skinSrc: 'Titan_new/base.glb',
  out: 'public/models/titan.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cou et haut des épaules. */
  headFrac: 0.79,
  /** Gant sous le poignet ; bottes sous le bas du short (mesurés sur le modèle normalisé). */
  gloveBelow: 1.0,
  bootTop: 0.25,
  /** Triangles mêlant bras et corps retirés sous cette hauteur (gants contre les hanches). */
  cutBelow: 1.1,
})
