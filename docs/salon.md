# Salon et chargement

## Salon : cartes de jeu et réglages

L'hôte choisit le jeu dans un **carrousel de cartes en relief**, sur son téléphone. La TV montre les mêmes cartes : celle de l'hôte grandit, ses réglages à côté.

- **Carte** (`src/components/CarteJeu.tsx`) : décor, halo, sujet détouré qui dépasse du cadre, reflet, titre. Chaque couche se décale quand la carte bascule sous le doigt, ou avec l'inclinaison du téléphone (Android en HTTPS seulement). Aucun moteur 3D : des transformations CSS, écrites sans rendu React.
- **Carrousel** (`src/screens/mobile/salon/Carrousel.tsx`) : sert aux jeux, arènes, maps, balles, thèmes, jeux et paquets de cartes. Le choix part au serveur quand le carrousel s'arrête (180 ms), pas pendant le geste.
- **Fiche du jeu** (toucher la carte ou « Régler ») : une ligne par réglage (`Fiche.tsx`), un seul réglage par écran. Choix en image : `Vitrine.tsx`. Choix courts (bots, questions, ambiance, longueur, options et partie des jeux de cartes) : `Feuille.tsx`. « Prêt » et « Lancer » restent en bas : on peut lancer sans rien régler.
- **Autres joueurs** : la carte du jeu choisi, le résumé des réglages et le bouton Prêt.
- **Règles du jeu** (hôte et autres joueurs, avant « Prêt ») : un popup par jeu, le but puis quatre ou cinq règles (`ReglesPopup.tsx`, textes dans `regles.ts`). Il suit les réglages de l'hôte : options des jeux de cartes, nombre de questions, sections du Relais. Aussi sur le choix de mascotte des jeux de cartes, car le podium permet de changer de jeu sans repasser par le salon.

Images : `public/lobby/cartes/{jeu}-{fond,sujet}.webp`, environ 480 Ko pour les douze. Pour les refaire, capturer les sujets sur `/dev/cartes` (fond transparent), puis lancer `node scripts/build-cartes.mjs <dossier des captures> [jeu…]`.

Nouveau jeu : ses deux images, une entrée dans `src/game/games.ts`, ses lignes dans `Fiche.tsx`, ses règles dans `regles.ts`. Outil sans salle : `/dev/arena?screen=salon|invite|tvsalon&game=boxe|quiz|dodge|chase|relais|cartes` (`&pick=rush|huit|kems` pour les cartes).

## Écran de choix de l'arène (tous les jeux à arènes)

Boxe Royale, Dodgeball Royale et Chat & Souris partagent le même écran de choix. Au salon, la ligne « Arène » de la fiche du jeu ouvre un écran plein sur le téléphone de l'hôte (`Vitrine`, « Aléatoire » en premier, « OK » pour revenir) ; la TV affiche en même temps l'arène en cours de choix en grand (`TvArenaPick`), puis le salon reprend. L'état est `RoomView.arenaPick`, ouvert et fermé par `arena:screen` (hôte seul, au salon, jeu à arènes seulement) ; il se ferme au lancement, au changement de jeu et si l'hôte change. Le choix lui-même reste `boxe|dodge|chase:settings`.

Un nouveau jeu à arènes : `arenas: true` dans `src/game/games.ts`, une entrée dans `src/game/arenaCatalog.ts` et son message de réglages. Aucun écran à écrire. Outil : `/dev/arena?screen=tv|phone&game=boxe|dodge|chase&pick=<arène>`.

## Chargement

- **TV** : à l'ouverture de `/tv`, l'écran « Chargement de la soirée » (`TvBoot`, `src/screens/tv/preload.ts`) charge le code des écrans des 6 jeux, et avec lui tous les modèles 3D (`useGLTF.preload` en tête des modules), les images et les voix. La salle s'ouvre en même temps ; le salon s'affiche à la fin (au plus tard après 25 s). Aucun perso n'apparaît plus en blocs (modèle de repli tant que son glb charge).
- **Téléphones** : au salon, les persos du jeu en cours chargent en fond (`usePadPreload`), avec un fin trait de progression au-dessus des boutons. Un seul jeu à la fois. Chez l'hôte, le chargement attend 1,2 s sur le même jeu, ou l'ouverture de sa fiche : balayer le carrousel ne charge donc rien.
- **Rideau « Préparation de l'arène »** (`ArenaCurtain`, `src/three/commun/WarmUp.tsx`) : au début de chaque partie de Boxe Royale, Dodgeball et Chat & Souris, il cache la scène le temps de compiler ses shaders (`compileAsync`) et de rendre quelques images, puis s'ouvre. La simulation n'avance qu'à ce moment (`WarmGate`) : entrées, plan large et décompte ne sont jamais coupés par un gel.
