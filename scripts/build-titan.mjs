/**
 * Construit public/models/titan.glb à partir de Titan/base_basic_pbr.glb.
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (52 os), 12 influences
 * par sommet. Traitement de scripts/models/rigged.mjs : les poids d'origine sont regroupés sur les
 * articulations du jeu.
 *
 * Son animation `human_000038` (3,7 s) est sa danse de victoire : il s'accroupit, saute très haut,
 * atterrit accroupi mains au sol, puis se relève. Dans le fichier il atterrit 1,5 m plus loin : le
 * déplacement est retiré pendant le vol (`inPlace`), le saut retombe à sa place et la boucle se referme.
 * Elle est écrite sous le nom `dance` (look.danceClip, characters.ts).
 *
 * Les autres fichiers du dossier ne sont pas utilisés : base.glb (même maillage, sans texture) et
 * base_basic_shaded.glb (éclairage figé dans une texture émissive). L'ancien Titan, reconstruit depuis
 * la planche dessinée, est conservé dans scripts/legacy/build-titan-sheet.mjs.
 *
 * Usage : npm run build:titan
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'titan',
  src: 'Titan/base_basic_pbr.glb',
  out: 'public/models/titan.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cou et haut des épaules. */
  headFrac: 0.79,
  /** Gant sous le poignet ; bottes sous le bas du short (mesurés sur le modèle normalisé). */
  gloveBelow: 1.0,
  bootTop: 0.25,
  /** Triangles mêlant bras et corps retirés sous cette hauteur (gants contre les hanches). */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000038', as: 'dance', inPlace: { from: 0.45, to: 1.6 } },
})
