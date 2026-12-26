# Modèles 3D : boxeurs et bonus

Les neuf boxeurs et les trois bonus utilisent des modèles 3D (`public/models/*.glb`, dans le dépôt), générés par des scripts.

Les fichiers sources (`Titan/`, `Flash/`, `Nova/`, `Kobra/`, `Ken_character/`, `Kick/`, `Mantis/`, `Lotus/`, `Jinsoo/`, `Zumbi_character/`) ne sont pas dans le dépôt (`.gitignore`). Pour reconstruire un modèle, son dossier source doit être à la racine du projet :

```bash
npm run build:titan
npm run build:flash
npm run build:nova
npm run build:kobra
npm run build:ken
npm run build:mantis
npm run build:lotus
npm run build:jinsoo
npm run build:zumbi
npm run build:knockouts  # K.O. communs, recopiés de lotus.glb dans chaque modèle, puis build:fight-anims
npm run build:fight-anims  # coups encaissés, saisie et projection, communs à tous les modèles
```

Le patin, les lanceurs, les balles et les bonus n'ont plus de source ni de script : leurs `.glb` dans `public/models/` font foi.

Chaque script de boxeur (`npm run build:nova`…) enchaîne `build:knockouts`, puisqu'il réécrit son glb (`build:titan` et `build:flash` les limitent à leur perso : les autres modèles ne changent pas). Pour la trace d'un build, lancer le script directement (`node scripts/build-nova.mjs --trace`).

**K.O. communs** (`scripts/build-knockouts.mjs`). Quatre animations Mixamo téléchargées sur le rig de Lotus (`Lotus/animations/`) sont cuites dans `lotus.glb` :
- `koA` (Knocked Out), `koB` (Knocked Out (1)), `koC` (Standing Death Left 02) : chutes K.O., titubation puis chute, avec 40 % du recul gardé (`inPlace.keep`) pour ne pas traverser les cordes ;
- `fall` : la bascule de Standing Death, pour le balayage ;
- `getUp` (Getting Up) : le relevé.

`build-knockouts.mjs` les recopie dans chaque modèle (Titan, Nova, Flash, Kobra, Ken, Mantis, Jin-Soo, Zumbi, Pantin), avec `transferClips` (`scripts/models/transfer.mjs`, repris pour le backfist de Jin-Soo). Tous ont le même squelette de jeu à 16 os : chaque image est transposée en alignant la direction de repos des segments de bras et de jambes du perso sur celle de Lotus, et la translation du bassin est mise à l'échelle de sa hauteur de hanche. Les animations du même nom sont remplacées, donc le script peut être relancé. Des noms en arguments limitent la copie à ces persos, ici comme pour `build-fight-anims.mjs` : `node scripts/build-knockouts.mjs nova zumbi`. `npm run build:nova` et les autres réécrivent, eux, tous les modèles.

En jeu (`stateClip` dans `BoxerModel.tsx`, mémoire `rig.koMem`), pour tout perso à modèle glTF :
- K.O. : une des trois chutes est tirée au hasard, jouée une fois puis figée au sol. La racine du boxeur ne bascule plus (elle le fait encore pour le modèle procédural affiché pendant le chargement) ;
- balayage (`down`, 0,9 s) : `fall` en 0,45 s, puis au sol ;
- retour en garde après un K.O. (nouvelle manche, reset de l'entraînement) ou un balayage : `getUp`, en 2 s ou 1,1 s. La garde ou un déplacement l'interrompent.

**Coups encaissés et saisie** (`scripts/build-fight-anims.mjs`, enchaîné après `build:knockouts`). Onze clips communs, copiés dans les neuf boxeurs et le patin (environ 100 Ko par modèle) :
- `hitHead` (Hit Reaction, repris de Zumbi), `hitBody` (Hit To Body, repris de Nova), `hitLeg` (fait main), `hitHeavy` (Stumble Backwards), et leurs miroirs `…M` pour un coup venu de l'autre côté ;
- `grab` et `slamEnd` (Grab And Slam en entier) pour le lanceur, `held` (fait main) puis `fall` pour la victime.

Le body slam : `grab` (1,25 s) enchaîne la prise (1,25 → 1,85 s du clip source) puis la levée sur l'épaule et l'impact (2,95 → 3,57 s). Le lanceur pivote de 132° dans le clip ; le script retire ce pivot et le déplacement des hanches, et la simulation tourne son orientation au moment de l'impact (`RULES.grab.turn`), où le clip passe sans fondu à `slamEnd` (genou au sol puis retour en garde). La victime suit les mains du lanceur, dont le trajet est relevé par le script et recopié dans `src/game/boxe/slam.ts` (`slamVictim`, partagé par la simulation et le rendu), en jouant `fall` ; la simulation la pose là où la chute se termine.

`stateClip` choisit la réaction selon `Fighter.hitZone` et `hitSide`, et la relance à chaque touche. Pendant une saisie, la simulation place les deux corps et les deux clips suivent l'horloge du lanceur. Pour les contrôler : `/dev/model?c=titan&react=tete` (ou `corps`, `jambe`, `lourd`, `grab`, `held`).

**Titan** (`scripts/build-titan-cascadeur.mjs`, `npm run build:titan`). Part de `Titan/titan_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, pas, pivots, blocage, esquives, coups, entrée, étourdissement et coups reçus (tête, corps) par les clips de `Titan/cascadeur/`, écrit `public/models/pilot/titan.glb`, sort les bras du corps, puis l'installe. Sources : les captures Mixamo de `New_Titan/` (à côté du projet), et le lancer `Throw_animation/Baseball Pitching.fbx` pour le Coup de Tonnerre : un overhand, le gant passe par-dessus la tête puis s'abat.
- Coups (`Titan/cascadeur/outils/coups.py`) : une image de clip = une image de jeu, impact compris. Chaque coup d'un combo commence là où le jeu coupe le précédent (jab, direct, crochet, uppercut). Si les images (`f`), la fente (`lunge`) ou `CLIP_AT` d'un coup changent, relancer `coups.py`.
- La fente vient de la simulation : le clip la retire de ses pieds, qui restent donc posés au sol.
- Cascadeur : raccords du jab et du crochet (intercalage ; ceux de l'uppercut et du Tonnerre ajoutaient des à-coups, ils sont écartés), poids du bassin des six coups. Les esquives n'en gardent rien : 1,4 m en 0,18 s, sa physique y voit une chute.
- `hitHead` et `hitBody` (et leurs miroirs) sont à lui : `build-fight-anims.mjs` ne les remplace pas (`OWN`).
- Le patin prend la garde et le kit de Titan, pas ses captures (`PATIN_LOOK` dans `animateRig`).

Sa danse de victoire est un saut de 3,7 s : accroupi, détente, réception mains au sol, puis il se relève. Il retombe à sa place, donc la boucle se referme. Ses mains montent à plus de 3 m au sommet du saut.

**Nova** (`scripts/build-nova.mjs`). Source : le dossier `Nova/`, riggé sur Mixamo (65 os `mixamorig*`, en FBX) :
- `Nova_Fighting_Idle.fbx` : le personnage (500 k triangles, UV, poids) et sa garde ;
- `Animations/*.fbx` : 13 animations sans peau sur le même squelette.

Aucun outil de conversion n'est installé (ni Blender, ni assimp, ni FBX2glTF). `scripts/models/fbx.mjs` lit donc les FBX avec le `FBXLoader` de three, sous Node, avec de petites cales DOM. Il les convertit en document glTF : géométrie soudée dans le repère monde, os sans le préfixe `mixamorig`, matrices de liaison, une animation par fichier. Ce document passe ensuite par le pipeline des modèles riggés (`buildRigged`, 52 k triangles, poids regroupés sur les 16 os du jeu).

- Le FBX n'a pas de texture. Les trois textures PBR (couleur, normales, métal/rugosité) ont été extraites de l'ancien `nova.glb` dans `Nova/textures/` ; les UV du FBX leur correspondent sans retournement. Le script les extrait lui-même si ce dossier manque. La couleur est réduite à 1024² (mémoire vidéo des portables).
- Coups, cuits avec `once` et `inPlace` (l'élan est rendu par `lunge` dans la sim) : Lead Jab (`novaJab`), Jab Cross (`novaCross`, partie cross), Side Kick (`novaSide`), Roundhouse Kick (`novaRound`), Kicking (`novaJump`), Flying Kick (`novaFlying`), Hurricane Kick (`novaHurricane`). Le log du build donne l'instant où un poignet ou une cheville est le plus en avant ; les impacts de `CLIP_AT` en viennent.
- Animations d'état (`look.mocap`), jouées hors des coups : Fighting Idle (`idle`, boucle), Step Backward (`back`, la marche avant le rejoue à l'envers), Left Strafe (`left`) et son miroir (`right`, option `mirror` de `bakeClip`), Hit To Body (`hit`). Ses K.O. sont ceux de tous les persos (voir plus haut). Dancing Twerk (`dance`) est sa danse de victoire.
- Double coup de pied (`novaDouble`, fin de la suite Expulsion) : `Kick/Kick_-_double_kick.fbx`, capturé sur le mannequin Unreal, cuit sur le mannequin puis transposé sur Nova (`mannequinClips`, `scripts/models/mannequin.mjs`). La pose de repos du mannequin est de profil : sans l'option `twist` de `transferClips`, les tibias et les pieds de Nova restaient tournés de 80 à 90° par rapport aux genoux (pied déboîté, orteils vrillés). `DOUBLE_YAW` (clés : part du clip, degrés) pivote ensuite sur le pied d'appui, pour que les deux coups partent droit devant.
- Blocage (`guard`) : double avant-bras de taekwondo, posé à la main avec `keyedClip` (`scripts/models/keyed.mjs`) sur une image de sa garde. De profil, buste droit, avant-bras avant dressé devant le visage, l'autre devant les côtes ; boucle de 1,6 s qui respire à peine. La capture Right Block n'est plus utilisée : elle pliait Nova en deux, tête 40 cm plus bas.

`node scripts/build-nova.mjs --trace` détaille la course des poignets et des chevilles image par image. Fichier final : ~1,3 Mo.

**Flash** (`scripts/build-flash-cascadeur.mjs`, `npm run build:flash`, 52 k triangles, ~2 Mo). Même chaîne que Titan : part de `Flash/flash_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, pas, pivots, blocage, esquives, coups, entrée, étourdissement et coups reçus (tête, corps) par les clips de `Flash/cascadeur/`. Sources : les captures Mixamo de `New_Flash/` et `New_Titan/` (à côté du projet) ; rythme et poses clés étudiés sur une vidéo de kickboxing.
- Un appui peut lancer plusieurs coups dans un seul clip (`flashOneTwo`, `flashFeint`, `flashThunder`, `flashFlurry`). Chaque coup part de l'image où le jeu coupe le précédent : si `f`, `lunge`, `CLIP_AT` ou l'ordre d'un combo change, relancer `Flash/cascadeur/outils/coups.py`.
- La vitesse maximale du gant ou du pied tombe sur l'image de l'impact (`claque`, `base.py`). Les touches 2 et suivantes visent plus bas : la cible est déjà courbée par la touche d'avant.
- Cascadeur : poids du bassin, calculé sur chaque enchaînement d'un seul tenant puis rendu coup par coup.
- `hitHead` et `hitBody` sont à lui (`OWN`, `build-fight-anims.mjs`). La danse, les K.O. et les saisies n'ont pas changé.

Sa danse de victoire est un shuffle en garde, une boucle de 2,8 s nommée `dance`.

**Kobra** (`scripts/build-kobra-cascadeur.mjs`, `npm run build:kobra`). Part de `Kobra/kobra_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, déplacements, blocage, esquive, coups et entrée par les clips de `Kobra/cascadeur/`, corrige les poids de la peau autour de la brassière, écrit `public/models/pilot/kobra.glb`, sort les bras du corps, puis l'installe. Relivrer le projet `kobra` du Studio 3D remettrait l'ancien style.
- Maillage : construit dans le Studio 3D à partir de `Kobra/kobra_clean.glb`, tiré de `kobra_src.glb` par `studio3d/data/projects/kobra/clean_mesh.py` (pompons des brassards enlevés). Mains à « 2 doigts » : quatre doigts en un bloc, plus le pouce.
- Fureur du Cobra : corps-à-corps (`MoveDef.close: 0.7`, `track`) ; l'élan amène Kobra à 0,7 m, les deux corps restent à cette distance jusqu'à la fin du geste, et les deux premières touches ne repoussent pas : coude, saisie et genou touchent.
- Clips : garde, coude montant, coude plongeant, genou volant, grand coup de pied, blocage et entrée partent des clips du Studio 3D (vidéo de muay-thaï et MotionSmith) ; coude horizontal, genou montant, clinch, spéciale et esquive viennent de Mixamo ; teep, middle kick et pied retourné de captures de coups de pied. Les pas sont générés à partir de la garde. Victoire (`dance`), K.O. et réactions sont ceux du modèle d'avant.
- Combos : chaque coup commence sur la pose où le jeu coupe le précédent. Si `CLIP_AT` ou la récupération d'un coup change, refaire le raccord du coup suivant (`Kobra/cascadeur/outils/lots.py`).

**Ken** (`scripts/build-ken.mjs`). Sources dans `Ken_character/` :
- `Ken_Fighting Idle.fbx` : Ken riggé sur Mixamo, avec sa garde basse. Il a été fait à partir de l'ancien `ken.glb` (exporté en OBJ), donc mêmes sommets et mêmes UV ;
- `ancien_ken.glb` : cet ancien `public/models/ken.glb`. Le script en reprend les trois textures PBR et le salut (`dance`, main au front), joué en entrée et en victoire ;
- `Animations/` : Mma Kick (Mixamo) ; Hook, Axe kick, Block et Dodge (mannequin Unreal, transposés comme le backfist de Jin-Soo). Jab Cross, Roundhouse Kick et Inverted Double Kick To Kip Up y restent, inutilisés : Nova joue déjà les deux premiers.

Il emprunte aussi :
- à `Lotus/` : Body Jab Cross (le jab seul) et Cross Punch (gyaku-zuki) ;
- à `Nova/` : les pas arrière et chassés, et l'appel et la réception du Flying Kick ;
- à `Kick/` : Flying Bicycle Kick (Mixamo), back kick et push kick (mannequin Unreal).

La spéciale (`kenSpecial`, 2,5 s) est montée par `concatClips` (`scripts/models/keyed.mjs`) : appel du Flying Kick, deux cycles du Flying Bicycle Kick relevés de 43 cm (la capture pédale à hauteur de hanche), puis réception. Les animations du mannequin passent par `mannequinClips` (`scripts/models/mannequin.mjs`), commun avec Nova. Les impacts des coups sont dans le log du build (`--trace` pour la course des chevilles et poignets). Il a les mains nues : les primitives `gloveL` / `gloveR` portent ses mains (`look.gloves.bare` retire le vernis des gants). ~1,3 Mo.

**Mantis** (`scripts/build-mantis-cascadeur.mjs`, `npm run build:mantis`). Part de `Mantis/mantis_before_cascadeur.glb` (modèle d'avant, jamais modifié) et y pose les clips de `Mantis/cascadeur/` ; écrit `public/models/pilot/mantis.glb`, sort les bras du corps, puis l'installe. Son style est décrit dans [`boxe.md`](boxe.md).

**Lotus** (`scripts/build-lotus-cascadeur.mjs`, `npm run build:lotus`). Part de `Lotus/lotus_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, déplacements, blocage, coups et entrée par les clips de `Lotus/cascadeur/`, et ajoute parade et esquive ; écrit `public/models/pilot/lotus.glb`, sort les bras du corps, puis l'installe. Les gestes viennent d'une combattante filmée (`video-to-motion/output/female_gvhmr`, usage non commercial) ; le fauchage et le double coup de pied partent de Mixamo. Les K.O., la chute et le relevé doivent rester ceux du modèle d'avant : ils servent de source aux autres persos.

Poids de la peau (`scripts/fix-skin.mjs`, calcul dans `scripts/models/skin.mjs`) : le flanc suivait l'os du bras (jusqu'à 90 % sur Titan) et s'étirait en ailes dès que le bras montait. L'influence du bras diminue maintenant avec la distance mesurée sur la peau depuis l'aisselle ; formes, textures et animations ne changent pas.
- Passe de chaque `build:*`, avant `clear-arms.mjs`, qui lit le volume du tronc sur ces poids. Koffi n'y gagnait rien : `mantis.glb` et `build:mantis` restent sans cette passe.
- `node scripts/fix-skin.mjs <perso> --check` mesure l'étirement sans rien écrire. Réglages par perso dans `TUNE`.
- Le flanc compte désormais comme du tronc dans `check:arms` : à gestes égaux, les chiffres montent (Zumbi surtout).

Bras hors du corps (`scripts/clear-arms.mjs`, `scripts/models/clear.mjs`) : les captures viennent d'autres corps, les avant-bras traversaient le ventre. Dernière passe de `build:lotus` : le coude s'écarte d'abord, la main ne bouge que si elle est dans le corps. Après un `build:knockouts` ou `build:fight-anims` seul, relancer `npm run clear:arms`. Réglages par animation dans `TUNE`.

~1,2 Mo.

**Zumbi** (`scripts/build-zumbi.mjs`). Source : le dossier `Zumbi_character/`, riggé sur Mixamo, même chaîne que Nova :
- `Zumbi_fighting_idle.fbx` : un maillage de 500 k triangles, simplifié à 52 k.
- Le FBX n'a pas de texture. Les trois textures PBR (PNG 2048) sont lues dans `Zumbi_character/base_basic_pbr.glb`, le modèle d'origine ; les UV du FBX leur correspondent sans retournement. La couleur est réduite à 1024².
- Coups (`Animations/`) : Martelo 2 (`zumbiMartelo`), Bencao (`zumbiBencao`), Rasteira 1 (`zumbiRasteira`), Meia Lua De Compasso (`zumbiCompasso`), et pour les combos Armada (`zumbiArmada`), Martelo 3 (`zumbiMartelo3`), Martelo Do Chau (`zumbiChao`), Rasteira 2 (`zumbiRasteira2`).
- Spéciale (`zumbiRoda`, 4,5 s) : un seul clip qui enchaîne Au, Armada et Meia Lua De Compasso Back (option `then` de `bakeClip`). Trois réglages par extrait : `turn` tourne la capture (la roue, captée de côté, roule vers l'adversaire), `pin` garde le bassin à la place du perso (c'est la simulation qui avance) et `blend` règle le fondu depuis l'extrait précédent. Le log du build donne le début et l'impact de chaque extrait (`CLIP_AT.zumbiRoda`).
- États (`look.mocap`) : Ginga Variation 1 (`idle`, en boucle, de face), la descente d'Esquiva 1 tenue basse (`guard`), Hit Reaction (`hit`). Pas d'animation de déplacement : en marche, la ginga est jouée plus vite (cadence selon la vitesse). L'esquive reste l'esquiva procédurale.
- Entrée : Macaco Side sur place (`entrance`), démarré à 44 % du geste (`from`) : ginga pendant le gros plan de la réplique, macaco dans le plan large. Victoire : Backflip (`dance`).
- Non repris : Ginga Sideways 1 (le bassin y tourne de 170° à chaque boucle : Zumbi finissait dos à l'adversaire), Armada To Esquiva, Esquiva 2 et 5, Stumble Backwards.

~1,3 Mo avec les K.O. communs.

**Jin-Soo** (`scripts/build-jinsoo-cascadeur.mjs`, `npm run build:jinsoo`). Part de `Jinsoo/jinsoo_before_cascadeur.glb` (modèle d'avant, jamais modifié) et y pose les clips de `Jinsoo/cascadeur/` ; écrit `public/models/pilot/jinsoo.glb`, sort les bras du corps, puis l'installe. Son style est décrit dans [`boxe.md`](boxe.md).

~1,3 Mo avec les K.O. communs.

**Coups et états capturés** (tous les persos à mocap). Pendant un coup :
- `animateRig` met `rig.clip` sur l'avancement du coup (`p`), avec un fondu d'entrée réglé sur le démarrage du coup (0,06 à 0,12 s) et un retour en garde en 0,2 s. Il ramène aussi le bassin du rig au neutre, puisque la mocap porte la racine ;
- `modelPose.ts` joue l'animation à `p × durée`, pour le rendu (`GltfBoxer`) comme pour `check:motion`. D'un coup capturé à l'autre (piège, combo), l'animation précédente continue sur son élan sous le fondu, et chaque os garde son sens de rotation ;
- les captures sont à 30 images par seconde : elles sont lues en courbe lisse (`smoothTrack`), sinon la vitesse casse à chaque image clé ;
- `anchorClips` garde le bassin près de la position du boxeur dans la simulation. Certaines captures avancent d'elles-mêmes de 1 à 3 m : le corps traversait l'adversaire, puis revenait d'un bond.

Tant que les modèles du combat ne sont pas chargés, le rideau reste fermé : il n'y a plus de boxeur de remplacement en blocs.

Hors des coups, `stateClip` (`BoxerModel.tsx`) choisit l'animation d'état (`look.mocap`) : garde au repos, déplacement (clip de l'axe dominant de la vitesse, ou marche toutes directions `walk`, cadence calée sur la vitesse naturelle du clip), blocage tenu, coup encaissé calé sur l'étourdissement, roulade d'esquive (`dash`), geste d'entrée, plus les K.O. et le relevé communs. Fondu de 0,12 s d'un état à l'autre. Sans `dash`, l'esquive reste au rig.

**Patin** (`pantin.glb`, ~1 Mo). Le mannequin du mode Entraînement, sans animation propre. `PATIN_LOOK` (`characters.ts`) le désigne, et `GltfBoxer` le précharge avec les boxeurs.

Les scripts partagent `scripts/models/common.mjs` ; les boxeurs construits depuis un FBX passent en plus par `scripts/models/rigged.mjs`, le pipeline des sources déjà riggées. `common.mjs` couvre simplification et textures des modèles PBR, squelette calqué sur le rig procédural, poids, découpe en primitives corps / gants / bottes, export compressé meshopt. Les repères des articulations sont propres à chaque perso et relevés sur ses tranches horizontales.

**Bonus** : Gant d'Or, Boisson Énergisante et Bottes Éclair.

Chaque objet est simplifié (12 k triangles) et ramené à une taille de 1. Ses textures sont réduites. Sorties : `bonus_gold.glb`, `bonus_drink.glb`, `bonus_boots.glb`, ~300–380 Ko chacun. Ils sont affichés à trois endroits :

- sur le ring (`src/three/boxe/PowerUp.tsx`, les formes procédurales servent de repli pendant le chargement) ;
- en icônes 3D tournantes (`src/components/BonusIcon.tsx`), dans l'étape « bonus » du tutoriel ;
- en images fixes (`public/boxe/bonus/*.webp`), dans le message du combat TV : ouvrir un second contexte 3D en plein combat figeait l'image. À refaire si un modèle change.

Pour les boxeurs, le modèle procédural (primitives) ne sert plus que de repli pendant le chargement. Pour un autre modèle, renseigner `look.model` dans `src/game/boxe/characters.ts` : le fichier doit avoir le même squelette et les primitives nommées `body`, `gloveL`, `gloveR`, `boots`.

En développement, `/dev/model?c=nova` affiche toutes les poses. Options :

- `view=front|three|side|back` ;
- `zoom` (pixels par unité, 95 par défaut) ;
- `y` (hauteur de caméra) ;
- `only=0,2` (sous-ensemble de poses) ;
- `clay=1` (matériau gris) ;
- `bind=1` (pose de liaison) ;
- `bonus=1` (les trois modèles de bonus à la place des poses) ;
- `moves=1` : tous les coups du kit du perso, avec `p=0..1` pour figer une phase, ou `p=hit` pour figer chaque coup à son impact. Sans `p`, les coups bouclent ;
- `strip=i` : le coup n° i du kit décomposé en 7 instants, de l'appel au retour en garde ;
- `combo=i` : chaque perso joue son combo n° i en boucle ;
- `measure=1` (avec `moves=1&p=hit`) : écrit dans `window.__measure` la position de l'os qui frappe (repère du perso), pour vérifier qu'un coup arrive sur l'axe et à la bonne hauteur.

Tous les coups sont des clips de poses clés, rangés par art martial dans `src/three/boxe/boxer/clips/` (moteur dans `moves.ts`) : armé, impact calé sur `CLIP_AT`, rétraction. Un clip est écrit pour le côté droit et mis en miroir pour le gauche. Il ne décrit que les membres qui bougent : les autres restent dans la garde du style (canal `g`).

Coups de pied : chaque clip suit les mêmes phases, une clé par phase (aides `PUSH_OFF` / `SET_DOWN` dans `clips/util.ts`) :

1. appel (poids sur la jambe d'appui) ;
2. armé du genou ;
3. dépliement (visée à moitié) ;
4. impact ;
5. suivi (la jambe poursuit son arc ou reste tendue un instant) ;
6. réarmé ;
7. pied reposé.

Les coups tournants ont une clé tous les quarts de tour, la tête tournant en avance.

Côté moteur, trois réglages donnent la fluidité :

- les clés sont interpolées en Catmull-Rom non uniforme ;
- les articulations suivent leur cible par un ressort amorti critique, donc sans saut de vitesse quand un combo enchaîne ;
- un coup part de la pose réelle (fondu d'entrée) plutôt que de sauter à la garde.

`npm run check:motion` le vérifie sur les vrais modèles. Ses seuils sont posés juste au-dessus des gestes les plus vifs (vrilles de Jin-Soo et de Zumbi). Les combos marqués `~` échangent leurs appuis très vite entre deux coups : c'est un avertissement, normal pour un coup sauté ou au sol. Avec `MOTION_TRACE=ken:ushiro` (ou `nova:#2` pour un combo), il donne la trace image par image.

Visée : à l'impact, le membre qui frappe pointe vers une cible placée devant le boxeur (canaux `aim`, `ax`, `ay`, `az`, résolus par IK dans `animateRig`). Sans elle, un direct lancé d'une garde de profil part de travers, puisque le bassin et le buste tournent. L'inclinaison latérale du bassin pivote autour des hanches, pas du sol.

À l'impact, une technique ou une spéciale portée se démarque d'un coup de base de plusieurs façons :

- court arrêt sur image (`hitStopT` dans la simulation) ;
- zoom bref de la caméra vers le point touché ;
- onde de choc à la couleur du coup ;
- son par famille de coup (poing, pied, coude, genou, balayage), qui monte d'un ton à chaque touche d'un combo.

Les onomatopées (« BAM ! », « BLOQUÉ », « K.O. ! ») s'affichent sur les cartes des joueurs du HUD (`src/game/boxe/hitWords.ts`), pas sur le ring.

Le squelette compte aussi une poitrine (`chest`), des chevilles (`footL` / `footR`) et des poignets pondérés (`handL` / `handR`). Les pieds peuvent être ancrés au sol (canal `plant` des clips) : une IK à 2 os recalcule hanche et genou pour qu'ils ne glissent pas quand le bassin bouge.

Chaque perso a une entrée sur le ring et une danse de victoire (clips dans `src/three/boxe/boxer/showClips.ts`) :

- l'entrée se joue en 3 plans coupés net (`src/three/boxe/Arena.tsx`) : arrivée en contre-plongée, gros plan avec la réplique sous-titrée, geste signature avec arrêt sur image. Pendant l'entrée, la caméra suit le corps quand il s'écarte de plus de 25 cm de sa place (macaco de Zumbi) et ne descend pas de plus de 75 cm avec la tête. `look.mocap.entrance.from` retarde le geste capturé (première image tenue avant) pour qu'une acrobatie ou un bras devant le visage tombe dans le plan large. L'habillage (bandes cinéma, sous-titre, nom, écran VS) est dans `src/screens/tv/boxe/EntranceOverlay.tsx`. L'hôte peut passer les entrées depuis sa manette ;
- entrées en poses faites main (Nova ; Flash et Titan pendant le chargement) : les bras sont réglés pour chacun (`POUND`, `ROAR`, `NOVA_ARM`, `NOVA_SIDE`, `FLASH_ARM` dans `showClips.ts`) et pas avec la garde commune `ARM_GUARD`, qui croise leurs avant-bras dans la poitrine et cache le visage pendant la réplique. Titan rugit en double biceps (bras tirés en arrière, le buste s'étirait) ; le salut de Nova reste léger, pour que son visage se voie ; elle se redresse ensuite, recule le pied droit d'un pas et passe dans sa garde capturée (`look.mocap.entranceIdle` : moment où le clip `idle` se fond par-dessus la pose), qu'elle garde jusqu'au combat. `LegPose.hy` tourne la cuisse d'une jambe levée sur son axe (pied ouvert au repos qui se met de travers). `/dev/model?show=entrance&chars=titan,nova&p=0.6&view=side` les montre de près ;
- chaque perso danse l'animation de son modèle (`look.danceClip`) : Titan saute, Flash fait un shuffle en garde, Kobra danse, Mantis fait un flare de breakdance, Nova twerke et Ken salue (main au front). Ce ne sont pas des clips de poses. `animateRig` les déclenche par `rig.clip`, avec un fondu, et `GltfBoxer` les applique sur les os du modèle. Pendant ce temps, le rig reste dans une pose neutre (`evalDance`) ;
- les danses procédurales de `showClips.ts` restent en repli : running man (Titan), Ali shuffle et dab (Flash), pas du cheval (Kobra), floss (Nova), kata (Ken : mae-geri sauté, salut « Osu »).

Pour les voir dans la galerie : `/dev/model?show=dance` ou `/dev/model?show=entrance`, avec `p=0..1` pour figer une phase. `/dev/model?all=0` montre la garde de chaque perso côte à côte (`all=i` : la pose n° i de la liste), et `cam=ring` la montre sous l'angle de la caméra du ring.

Les gardes (`src/three/boxe/boxer/styles.ts`) donnent la position de chaque gant (repère de la poitrine, en mètres pour un boxeur de référence) ; `armIK` (`BoxerModel.tsx`) en tire les angles d'épaule et de coude pour les bras de chaque modèle.
