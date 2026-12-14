/**
 * Construit public/models/ken.glb à partir de New_Ken/base_basic_pbr.glb (Ken Nakamura).
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (52 os, doigts compris ;
 * pas d'os `Chest`, `Spine2` porte le cou et les épaules), 8 influences par sommet.
 * Même traitement que Flash, Mantis et Nova (scripts/models/rigged.mjs) : les poids d'origine sont
 * regroupés sur les articulations du jeu. Les primitives « gants » portent ses mains.
 *
 * Son animation `human_000052` (salut : main droite au front, tenue, puis redescendue ; boucle de 2,8 s)
 * est reciblée sur le squelette du jeu et écrite sous le nom `dance` : c'est sa danse de victoire
 * (look.danceClip, characters.ts).
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:ken
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'ken',
  src: 'New_Ken/base_basic_pbr.glb',
  out: 'public/models/ken.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cheveux et col. */
  headFrac: 0.8,
  /** Mains sous l'avant-bras (poignets à 1,01) ; bottes sous le haut des chaussures. */
  gloveBelow: 1.06,
  bootTop: 0.2,
  /** Les mains frôlent les cuisses : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000052', as: 'dance' },
})
