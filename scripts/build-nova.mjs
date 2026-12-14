/**
 * Construit public/models/nova.glb à partir de New_Nova/base_basic_pbr.glb.
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (55 os, doigts compris,
 * plus deux os de bassin `Hip_L` / `Hip_R` parents des cuisses), 16 influences par sommet.
 * Même traitement que Flash et Mantis (scripts/models/rigged.mjs) : les poids d'origine sont regroupés
 * sur les articulations du jeu, ce qui donne des jambes bien pondérées pour ses coups de pied.
 *
 * Son animation `human_000010` (15 s) : debout jusqu'à ~4,5 s, twerk accroupie de ~5 à ~11 s, puis elle
 * se relève. Seul l'extrait 6,20 → 10,47 s (twerk, bassin qui bat sans arrêt) est gardé : la victoire ne
 * dure que quelques secondes, il doit commencer tout de suite. Le point de boucle a été choisi là où la pose
 * de fin rejoint celle du début. Il est reciblé sur le squelette du jeu et écrit sous le nom `dance` :
 * c'est sa danse de victoire (look.danceClip, characters.ts).
 * L'autre animation du fichier (`human_000007`, une course sur place) n'est pas utilisée, ni base_basic_shaded.glb
 * (éclairage figé dans une texture émissive).
 *
 * Usage : npm run build:nova
 */
import { buildRigged } from './models/rigged.mjs'

await buildRigged({
  name: 'nova',
  src: 'New_Nova/base_basic_pbr.glb',
  out: 'public/models/nova.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, cou et locks. */
  headFrac: 0.76,
  /** Gant sous l'avant-bras (poignets à 0,98) ; bottes sous le haut des chaussures. */
  gloveBelow: 1.03,
  bootTop: 0.2,
  /** Les mains frôlent les hanches : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000010', as: 'dance', start: 6.2, end: 10.47 },
})
