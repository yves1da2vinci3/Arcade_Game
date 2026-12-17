/**
 * Construit public/models/zumbi.glb à partir du rig Mixamo de Zumbi (dossier Zumbi_character/, hors dépôt).
 *
 * Sources :
 *   - Zumbi_character/Zumbi_fighting_idle.fbx : le personnage riggé sur Mixamo (1 maillage, ~500 k triangles,
 *     os `mixamorig*`), sans texture ;
 *   - Zumbi_character/base_basic_pbr.glb : le modèle d'origine, dont seules les trois textures PBR (PNG 2048)
 *     sont reprises ; les UV du FBX tombent dessus sans retournement ;
 *   - Zumbi_character/Animations/*.fbx : animations Mixamo de capoeira, sans peau, même squelette.
 *
 * Même chaîne que Nova (build-nova.mjs) : FBX → Document (models/fbx.mjs), puis pipeline des persos riggés
 * (models/rigged.mjs), couleur en 1024². Animations reciblées :
 *   - coups (`look.moveClips`, impacts dans CLIP_AT) : extrait joué une fois, déplacement retiré (`inPlace`) ;
 *   - états (`look.mocap`, BoxerModel.tsx) : ginga au repos (et en déplacement, plus vite), garde basse
 *     (esquiva tenue), coup encaissé, geste d'entrée (macaco) ;
 *   - danse de victoire (`dance`, backflip). Les K.O. sont communs à tous (build-knockouts.mjs).
 *
 * Usage : npm run build:zumbi (`node scripts/build-zumbi.mjs --trace` : course des chevilles et poignets)
 */
import { NodeIO } from '@gltf-transform/core'
import fs from 'node:fs'
import { fbxDocument } from './models/fbx.mjs'
import { buildRigged } from './models/rigged.mjs'

const DIR = 'Zumbi_character'
/** `OUT=public/models/pilot/zumbi.glb` : essai, sans toucher au modèle du jeu. */
const OUT = process.env.OUT ?? 'public/models/zumbi.glb'
const log = (...a) => console.log('[zumbi]', ...a)

// ───────────── Textures du modèle d'origine ─────────────

const pbr = await new NodeIO().read(`${DIR}/base_basic_pbr.glb`)
const mat = pbr.getRoot().listMaterials()[0]
const image = (t) => {
  if (!t) throw new Error(`${DIR}/base_basic_pbr.glb : texture manquante`)
  return Buffer.from(t.getImage())
}

// ───────────── FBX → Document ─────────────

const anim = (file) => `${DIR}/Animations/${file}.fbx`
const MODEL = `${DIR}/Zumbi_fighting_idle.fbx`
const ANIMS = [
  'Martelo 2',
  'Bencao',
  'Rasteira 1',
  'Meia Lua De Compasso',
  'Au',
  'Armada',
  'Martelo 3',
  'Martelo Do Chau',
  'Rasteira 2',
  'Ginga Variation 1',
  'Meia Lua De Compasso Back',
  'Esquiva 1',
  'Hit Reaction',
  'Macaco Side',
  'Backflip',
]
const doc = await fbxDocument({
  model: MODEL,
  animations: ANIMS.map((n) => ({ file: anim(n), name: n })),
  textures: {
    color: image(mat.getBaseColorTexture()),
    normal: image(mat.getNormalTexture()),
    metalRough: image(mat.getMetallicRoughnessTexture()),
    mime: 'image/png',
  },
  material: 'zumbi',
  log,
})
if (!fs.existsSync('public/models')) fs.mkdirSync('public/models', { recursive: true })

const trace = process.argv.includes('--trace')

await buildRigged({
  name: 'zumbi',
  src: doc,
  out: OUT,
  /** Au-dessus de cette fraction de la hauteur : tête et cou (cou à 1,48). */
  headFrac: 0.77,
  /** Poignets vers 1,0 ; chevilles vers 0,13. */
  gloveBelow: 1.02,
  bootTop: 0.14,
  cutBelow: 1.06,
  texSize: { color: 1024 },
  bakeClip: [
    // ── Coups (CLIP_AT : impacts relevés dans le log de ce build ; tous partent de la ginga et y reviennent) ──
    // Martelo : fouetté de la jambe gauche, pied à hauteur de tête vers 0,47 s
    { from: 'Martelo 2', as: 'zumbiMartelo', start: 0.1, end: 1.1, once: true, trace },
    // Bênção : pied droit poussé dans le ventre, au plus loin vers 0,63 s
    { from: 'Bencao', as: 'zumbiBencao', start: 0.1, end: 1.25, once: true, trace },
    // Rasteira : accroupi, la jambe gauche fauche au ras du sol (0,5 → 0,8 s)
    { from: 'Rasteira 1', as: 'zumbiRasteira', start: 0.15, end: 1.6, once: true, inPlace: { from: 0.15, to: 1.6 }, trace },
    // Meia-lua de compasso : main au sol, tour complet, talon droit qui passe devant vers 1,2 s
    { from: 'Meia Lua De Compasso', as: 'zumbiCompasso', start: 0.2, end: 1.65, once: true, inPlace: { from: 0.2, to: 1.65 }, trace },
    // Spéciale « Roda de Fogo » : trois extraits en un clip (option `then`). Le bassin reste à la place du perso (`pin`),
    // la simulation avance (`lunge`). Aú tourné vers l'adversaire : il roule sur lui, les deux jambes retombent devant
    // (deux touches) ; armada, qui continue le tour ; meia-lua de compasso arrière en finale (fait tomber)
    {
      from: 'Au',
      as: 'zumbiRoda',
      start: 0.3,
      end: 2.15,
      once: true,
      turn: [[0, 0], [0.3, -90], [1.45, -90], [1.85, -60]],
      pin: true,
      then: [
        { from: 'Armada', start: 0.3, end: 1.5, turn: [[0, -60], [0.4, 0]], pin: true, blend: 0.25 },
        { from: 'Meia Lua De Compasso Back', start: 0.6, end: 2.0, pin: true, blend: 0.2 },
      ],
      trace,
    },
    // Armada : coup de pied retourné, pied gauche devant vers 1,25 s
    { from: 'Armada', as: 'zumbiArmada', start: 0.15, end: 1.6, once: true, inPlace: { from: 0.15, to: 1.6 }, trace },
    // Martelo rodado : pas croisé puis fouetté gauche, vers 0,92 s
    { from: 'Martelo 3', as: 'zumbiMartelo3', start: 0.3, end: 1.9, once: true, inPlace: { from: 0.3, to: 1.9 }, trace },
    // Martelo do chão : appui sur les mains, pied droit qui monte vers 1,1 s
    { from: 'Martelo Do Chau', as: 'zumbiChao', start: 0.1, end: 2.0, once: true, inPlace: { from: 0.1, to: 2.0 }, trace },
    // Rasteira de frente : très bas, la jambe droite fauche vers 0,9 s
    { from: 'Rasteira 2', as: 'zumbiRasteira2', start: 0.3, end: 1.5, once: true, inPlace: { from: 0.3, to: 1.5 }, trace },
    // ── États ──
    // Ginga de face, sur place (3,53 s, en boucle) ; la Ginga Sideways tournait le dos à l'adversaire à chaque pas
    { from: 'Ginga Variation 1', as: 'idle' },
    // Garde basse : descente en esquiva (bassin de 0,78 à 0,46 m), tenue sur la dernière image
    { from: 'Esquiva 1', as: 'guard', start: 1.6, end: 2.3, once: true },
    { from: 'Hit Reaction', as: 'hit', start: 0, end: 1.6, once: true },
    { from: 'Macaco Side', as: 'entrance', start: 0, end: 3.3, once: true, inPlace: { from: 0, to: 3.3 } },
    { from: 'Backflip', as: 'dance', start: 0, end: 2.17 },
  ],
})
