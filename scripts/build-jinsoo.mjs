/**
 * Construit public/models/jinsoo.glb à partir de JinSOO/base_basic_pbr.glb (Jin-Soo, boxe de l'homme ivre).
 *
 * Le fichier source est le personnage seul (pose en A), texturé en PBR, ~500 k triangles, déjà riggé :
 * squelette de type Mixamo (55 os, doigts compris, os de bassin `Hip_L` / `Hip_R` comme Nova, orteils
 * `LeftToeBase` / `RightToeBase`). Traitement de scripts/models/rigged.mjs : les poids d'origine sont
 * regroupés sur les articulations du jeu.
 *
 * Deux de ses trois animations sont reciblées et jouées en combat (look.moveClips, characters.ts) :
 *   - `human_000059` (coup de pied sur place) → `drunkKick`, coup de base GAUCHE ;
 *   - `human_000018` (coup de pied sauté, 2 m vers l'avant) → `flyingKick`, coup de base DROITE.
 *     Le déplacement est retiré (`inPlace`) : c'est la simulation qui fait avancer le boxeur.
 * Chaque extrait est joué une fois (`once`), calé sur l'avancement du coup. L'instant d'impact
 * donné par le log (cheville la plus en avant) est reporté dans CLIP_AT (kits.ts).
 * La troisième (`human_000082`, marche avant) n'est pas utilisée : la marche ivre est procédurale.
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:jinsoo
 */
import { buildRigged } from './models/rigged.mjs'

const trace = process.argv.includes('--trace')

await buildRigged({
  name: 'jinsoo',
  src: 'JinSOO/base_basic_pbr.glb',
  out: 'public/models/jinsoo.glb',
  /** Au-dessus de cette fraction de la hauteur : tête et cheveux. */
  headFrac: 0.79,
  /** Gant (main et poignet) ; chaussures sous le haut des chevilles. */
  gloveBelow: 1.05,
  bootTop: 0.16,
  /** Triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: [
    // Armé de la jambe droite (pied à 0,28 m) → extension, pied à 1,45 m vers 0,62 s → retour au sol vers 1,1 s
    { from: 'human_000059', as: 'drunkKick', start: 0.3, end: 1.12, once: true, trace },
    // Impulsion → pied gauche tendu à 1,5 m de haut et 1 m devant (0,33 → 0,55 s) → réception accroupie vers 1 s
    { from: 'human_000018', as: 'flyingKick', start: 0, end: 1.0, once: true, trace, inPlace: { from: 0.02, to: 0.85 } },
  ],
})
