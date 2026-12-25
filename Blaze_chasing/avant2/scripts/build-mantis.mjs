/**
 * Construit public/models/mantis.glb à partir de Mantis_Koffi/base_basic_pbr.glb (Mantis, Kofi).
 *
 * Le fichier source est le personnage seul (1,9 m, pose en A), texturé en PBR (couleur, normales,
 * métal / rugosité), ~500 k triangles, déjà riggé : squelette de type Mixamo (55 os, doigts compris,
 * plus les lames `L_MantisBlade` / `R_MantisBlade` fixées sur les avant-bras), 12 influences par sommet.
 * Même traitement que Flash (scripts/models/rigged.mjs) : les poids d'origine sont regroupés sur les
 * articulations du jeu ; les lames suivent l'avant-bras.
 *
 * Son animation `human_000017` (flare de breakdance, boucle de 1 s) est reciblée sur le squelette du
 * jeu et écrite sous le nom `dance` : c'est sa danse de victoire (look.danceClip, characters.ts).
 *
 * Le fichier base_basic_shaded.glb (éclairage figé dans une texture émissive) n'est pas utilisé.
 *
 * Usage : npm run build:mantis
 */
import { buildRigged } from './models/rigged.mjs'

// Remplacé le 24 décembre 2026 par build-mantis-cascadeur.mjs : relancer ce script remettrait un ancien Koffi.
if (!process.argv.includes('--ancien')) {
  console.error('Script remplacé par build-mantis-cascadeur.mjs (npm run build:mantis). Pour refaire l’ancien modèle : --ancien')
  process.exit(1)
}

await buildRigged({
  name: 'mantis',
  src: 'Mantis_Koffi/base_basic_pbr.glb',
  out: 'public/models/mantis.glb',
  /** Au-dessus de cette fraction de la hauteur : tête, masque et capuche. */
  headFrac: 0.78,
  /** Gant (mitaine + lame) sous le haut du protège-avant-bras ; bottes sous le haut des baskets montantes. */
  gloveBelow: 1.0,
  bootTop: 0.22,
  /** Les mains frôlent les poches du pantalon : triangles mêlant bras et corps retirés sous cette hauteur. */
  cutBelow: 1.1,
  bakeClip: { from: 'human_000017', as: 'dance' },
})
