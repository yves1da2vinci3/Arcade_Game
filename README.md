# Arcade Party — Boxe Royale

Plateforme de party games en local : la TV affiche le jeu, les téléphones servent de manettes.
Le jeu **Boxe Royale** se joue de bout en bout, du pairing au podium, de 1 à 6 joueurs (voir `docs/cahier_de_charges.md`).

<p align="center">
  <img src="docs/images/ring.jpg" alt="Mêlée sur le ring" width="900">
</p>

<p align="center">
  <img src="docs/images/select.jpg" alt="Choix du boxeur" width="440">
  <img src="docs/images/entree.jpg" alt="Entrée des boxeurs sur le ring" width="440">
</p>

<p align="center">
  <img src="docs/images/manette.jpg" alt="Manette sur le téléphone" width="720">
</p>

## Lancer

```bash
npm install
npm run dev      # développement
npm start        # build de production + serveur, même principe
```

1. Sur le PC branché à la TV, ouvrir http://localhost:5173/tv en plein écran. La console crée une salle et affiche son code et un QR code. L'adresse du QR code est l'IP du PC sur le Wi-Fi.
2. Sur chaque téléphone, sur le même Wi-Fi : scanner le QR code (ou ouvrir `/play` et saisir le code), puis choisir un pseudo et une couleur, puis appuyer sur **Prêt**.
3. Le premier téléphone arrivé est l'hôte. Il lance la partie depuis son téléphone. Seul, il ajoute un ou plusieurs bots (Facile / Normal / Fort).

Pour tester sur un seul PC : un onglet `/tv`, et un ou plusieurs onglets `/play?room=<code>`. Chaque onglet est un joueur différent.

| Route | Rôle |
| --- | --- |
| `/` | Accueil : ouvrir la console ou rejoindre |
| `/tv` | Console (TV) : salon, choix du boxeur, tutoriel, ring 3D, podium |
| `/play?room=1234` | Manette (téléphone) : rejoindre, prêt, choix, tutoriel, commandes, podium |
| `/dev/model` | Galerie des poses (développement uniquement) |

### Réseau

Le serveur de salle tourne dans le même process que Vite (`server/plugin.ts`, Socket.io sur `/socket.io`). La logique de salle est dans `server/room.ts` : places, hôte, étapes, reconnexion en 30 s, relais. Elle ne dépend pas du transport. Le protocole est dans `src/net/protocol.ts`, le client dans `src/net/bus.ts`. La simulation du combat (`src/game/sim.ts`) tourne sur la console.

```bash
npm run check:room   # scénarios de la salle : pairing, solo, rejouer, reconnexion, libération à 30 s
```

## Boxeurs

| Boxeur | Style | Force / Vitesse | Spéciale (uppercut) | Bonus |
| --- | --- | --- | --- | --- |
| Titan | Boxe anglaise | 95 / 55 | Coup de Tonnerre | recul des coups ×1,3 |
| Nova | Taekwondo | 70 / 92 | Pas de Comète | esquive rechargée en 1 s |
| Flash | Kickboxing | 65 / 96 | Rafale Éclair | endurance régénérée ×1,35 |
| Kobra | Muay-thaï | 82 / 78 | Morsure du Cobra | garde 88 % + contre +30 % juste après un blocage |

Chaque style a sa garde, ses appuis, son rebond et ses enchaînements d'attente dans les portraits (`src/three/boxer/styles.ts`).

Plusieurs joueurs peuvent prendre le même boxeur : l'anneau au sol et l'étiquette gardent la couleur du joueur.
Les modèles 3D (`src/three/boxer/`) servent à la fois au ring et aux portraits des écrans de sélection.

### Modèles 3D (boxeurs et bonus)

Les quatre boxeurs et les trois bonus utilisent des modèles 3D (`public/models/*.glb`, dans le dépôt), générés par des scripts.

Les fichiers sources (`Titan_new/`, `Nova_lea/`, `Sam/`, `Chole/`, `Gant_or/`, `Canette/`, `Botte_eclair/`) pèsent plusieurs centaines de Mo et ne sont pas dans le dépôt (`.gitignore`). Pour reconstruire un modèle, déposer le dossier source à la racine du projet, puis lancer :

```bash
npm run build:models   # tout (boxeurs + bonus)
npm run build:titan
npm run build:nova
npm run build:flash
npm run build:kobra
npm run build:bonus
```

**Titan** (`scripts/build-titan.mjs`). Source : `Titan_new/` (archive `Titan_nex_UI.zip`), deux versions du même maillage :

- `base.glb` : riggé (squelette de type Mixamo), sans texture ;
- `base_basic_pbr.glb` : texturé en PBR, sans squelette.

Le script prend la géométrie et les textures du second, les poids du premier, puis suit le même traitement que Flash (~1,1 Mo).

**Nova** (`scripts/build-nova.mjs`). Source : `Nova_lea/base_basic_pbr.glb`, le personnage seul, texturé en PBR (couleur, normales, rugosité). Le script la simplifie (52 k triangles) en gardant ses textures, réduites. Fichier final : ~1,1 Mo.

**Flash** (`scripts/build-flash.mjs`). Source : `Sam/base_basic_pbr.glb`, même format que Nova, mais déjà riggé (squelette de type Mixamo à 52 os). Le script le simplifie et réduit ses textures comme pour Nova (~1,2 Mo). Il reprend les poids d'origine, regroupés sur les articulations du jeu : ses gants touchent la veste, donc un découpage géométrique des bras ne marcherait pas. Les animations du fichier ne sont pas utilisées.

**Kobra** (`scripts/build-kobra.mjs`). Source : `Chole/base_basic_pbr.glb`, même cas que Nova (texturé, sans squelette), ~1,1 Mo.

Les scripts partagent `scripts/models/common.mjs` ; Titan et Flash passent en plus par `scripts/models/rigged.mjs`, le pipeline des sources déjà riggées. `common.mjs` couvre simplification et textures des modèles PBR, squelette calqué sur le rig procédural, poids, découpe en primitives corps / gants / bottes, export compressé meshopt. Les repères des articulations sont propres à chaque perso et relevés sur ses tranches horizontales.

**Bonus** (`scripts/build-bonus.mjs`). Sources :

- `Gant_or/` : Gant d'Or ;
- `Canette/` : Boisson Énergisante ;
- `Botte_eclair/` : Bottes Éclair, avec la texture émissive `texture_emissive.png`.

Chaque objet est simplifié (12 k triangles) et ramené à une taille de 1. Ses textures sont réduites. Sorties : `bonus_gold.glb`, `bonus_drink.glb`, `bonus_boots.glb`, ~300–380 Ko chacun. Ils sont affichés à deux endroits :

- sur le ring (`src/three/PowerUp.tsx`, les formes procédurales servent de repli pendant le chargement) ;
- en icônes 3D tournantes (`src/components/BonusIcon.tsx`), dans l'encart du combat TV et dans l'étape « bonus » du tutoriel.

Pour les boxeurs, le modèle procédural (primitives) ne sert plus que de repli pendant le chargement. Pour un autre modèle, renseigner `look.model` dans `src/game/characters.ts` : le fichier doit avoir le même squelette et les primitives nommées `body`, `gloveL`, `gloveR`, `boots`.

En développement, `/dev/model?c=nova` affiche toutes les poses. Options :

- `view=front|three|side|back` ;
- `zoom` (pixels par unité, 95 par défaut) ;
- `y` (hauteur de caméra) ;
- `only=0,2` (sous-ensemble de poses) ;
- `clay=1` (matériau gris) ;
- `bind=1` (pose de liaison) ;
- `bonus=1` (les trois modèles de bonus à la place des poses) ;
- `moves=1` (front kick, high kick, coude, superman punch) avec `p=0..1` pour figer une phase, ou `p=hit` pour figer chaque coup à son impact. Sans `p`, les coups bouclent.

Les coups spéciaux sont des clips de poses clés (`src/three/boxer/moves.ts`) : armé, impact calé sur l'instant où la simulation compte le coup, rétraction. Ils animent aussi les genoux, présents dans le squelette de tous les modèles (os `kneeL` / `kneeR`).

À l'impact, un coup spécial (ou l'uppercut) porté se démarque d'un jab de plusieurs façons :

- court arrêt sur image (`hitStopT` dans la simulation) ;
- zoom bref de la caméra vers le point touché ;
- onde de choc à la couleur du coup ;
- son propre à chaque coup.

Les onomatopées (« BAM ! », « BLOQUÉ », « K.O. ! ») s'affichent sur les cartes des joueurs du HUD (`src/game/hitWords.ts`), pas sur le ring.

Le squelette compte aussi une poitrine (`chest`), des chevilles (`footL` / `footR`) et des poignets pondérés (`handL` / `handR`). Les pieds peuvent être ancrés au sol (canal `plant` des clips) : une IK à 2 os recalcule hanche et genou pour qu'ils ne glissent pas quand le bassin bouge.

Chaque perso a une entrée sur le ring et une danse de victoire (clips dans `src/three/boxer/showClips.ts`) :

- l'entrée se joue en 3 plans coupés net (`src/three/Arena.tsx`) : arrivée en contre-plongée, gros plan avec la réplique sous-titrée, geste signature avec arrêt sur image. L'habillage (bandes cinéma, sous-titre, nom, écran VS) est dans `src/screens/tv/EntranceOverlay.tsx`. L'hôte peut passer les entrées depuis sa manette ;
- les danses sont des séquences de 4 à 6 s : running man (Titan), floss (Nova), Ali shuffle et dab (Flash), pas du cheval (Kobra).

Pour les voir dans la galerie : `/dev/model?show=dance` ou `/dev/model?show=entrance`, avec `p=0..1` pour figer une phase. `/dev/model?all=0` montre la garde de chaque perso côte à côte (`all=i` : la pose n° i de la liste), et `cam=ring` la montre sous l'angle de la caméra du ring.

Les gardes (`src/three/boxer/styles.ts`) donnent la position de chaque gant (repère de la poitrine, en mètres pour un boxeur de référence) ; `armIK` (`BoxerModel.tsx`) en tire les angles d'épaule et de coude pour les bras de chaque modèle.

## Son

Musique et effets sont synthétisés en direct (WebAudio, aucun fichier) : `src/audio/`.
Le navigateur bloque le son jusqu'au premier geste : sur la TV, cliquer la pastille « Cliquez pour activer le son ».
Touche **M** ou la même pastille pour couper / remettre le son (choix mémorisé).

## Tester TV + manette sur un seul PC

Ouvrir `/tv` dans une fenêtre, puis `/play?room=<code>` dans une **autre fenêtre** : un onglet caché met le rendu en pause. Un joueur seul ajoute un bot depuis le salon de sa manette.
En développement, le bouton « Simuler état » de la manette force Normal / Étourdi / Danger / K.O. Il n'apparaît pas dans le build de production.

## Structure

- `server/` — serveur de salle : logique (`room.ts`), branchement Socket.io dans Vite (`plugin.ts`).
- `src/net/` — protocole (`protocol.ts`) et client réseau (`bus.ts`).
- `src/game/` — règles (`config.ts`) et simulation du combat (`sim.ts`, bots compris), indépendantes de React.
- `src/game/characters.ts` — les 4 boxeurs : apparence, statistiques, bonus.
- `src/three/` — scène 3D : ring, boxeurs (`boxer/`), portraits, foule, structure, bonus, effets.
- `src/audio/` — moteur WebAudio, effets sonores, musique.
- `src/screens/tv/` — écrans TV (HUD à l'échelle 1920×1080).
- `src/screens/mobile/` — écrans manette (paysage, multi-touch, vibrations).
