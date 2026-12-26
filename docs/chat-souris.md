# Chat & Souris

Course-poursuite parkour en 1 contre 1, inspirée du chase tag. Cahier des charges : `docs/cahier_de_charges_chase.md`. Simulation dans `src/game/chase/`, rendu dans `src/three/chase/`, écrans dans `src/screens/tv/chase/` et `src/screens/mobile/chase/`.

## Règles

- **Terrain** : 16 × 16 m, sur trois niveaux (sol, 1,2 m, 2,4 m). Départ à gauche (−2,5 ; 6,5) et à droite (6,5 ; −2,5) de l'écran, après le décompte 3-2-1-CHASE !
- **Manche** : 20 s. Le Chat (rouge `#FF2A4B`) doit toucher la Souris (cyan `#00E5FF`). Une capture donne +1 au Chat ; l'écart de hauteur doit être de moins de 1 m. Le Chat est amené en 0,12 s dans le dos de la Souris, l'image se fige 0,4 s au moment où les mains se referment, puis il la soulève et la repose. Si le temps s'écoule, la Souris marque +1.
- **Rôles** : ils s'inversent à chaque manche ; le coin de départ du Chat alterne aussi. Premier à 3 points gagne le duel.
- **Plus de 2 joueurs** : tournoi en rotation. Toutes les paires se rencontrent une fois. L'ordre des duels laisse souffler chacun quand c'est possible. Chaque duel est annoncé à l'avance (« Prochain duel »), avec le classement en cours : 4 s, ou 8 s quand des spectateurs peuvent voter.
- **Classement final** : duels gagnés, puis points, puis capture la plus rapide.

## Spectateurs du tournoi

Un joueur qui attend son duel agit depuis son téléphone (`ChaseSpectator.tsx`) :

- **Pronostic** : pendant l'annonce, il désigne le vainqueur. La TV montre la répartition des votes. Le podium récompense le « Meilleur pronostic ».
- **Encouragements** : pendant la manche, il martèle le bouton de son favori. La jauge de soutien est affichée sous le nom du duelliste, et le public de l'arène s'anime avec elle.
- **Coup de pouce** : jauge pleine, le duelliste gagne +6 % de vitesse pendant 2 s, puis la jauge se bloque 6 s. Mêmes règles pour les deux camps ; un téléphone compte pour 5 appuis par seconde au plus, et la jauge s'adapte au nombre de spectateurs. Réglages `cheer*` et `boost*` dans `config.ts`.

La simulation refuse les votes des duellistes et les places inconnues.

## Arènes

L'hôte choisit l'arène au salon, sur son téléphone (`chase:settings`, réglage `RoomView.chase`). Avec **Aléatoire** (par défaut), l'arène change à chaque duel : l'ordre est tiré d'une graine (code de salle + numéro de partie) et ne répète jamais la même arène deux duels de suite.

| Arène | Décor | Structures jouables | Portique |
| --- | --- | --- | --- |
| Toits d'Abidjan (`abidjan`) | Toit-terrasse au couchant, quartier, lagune et Plateau | Blocs de béton à graffitis, quarter-pipes, tour d'échafaudage, passerelles | Deux poteaux en treillis, corde et deux barres de fer |
| Dojo de nuit (`dojo`) | Pavillons à toits de tuiles, bassin à koïs, lanternes, cerisiers | Estrade rouge en V, deux tours, rampes de planches, marches de pierre | Bois et fer, coin avant en porte-à-faux, corde et deux barres |
| Cargo Dock (`cargo`) | Quai mouillé sous la pluie, piles de conteneurs, grues et navires | Conteneurs, passerelle métallique en V, rampes | Grandes poutres en I rouillées, corde |
| Stade WCT (`stade`) | Gradins pleins, rubans LED, cube vidéo, pont de projecteurs | Modules de bois rayés, escaliers, quarter-pipes, passerelle à garde-corps rouges | Truss aluminium sur quatre socles, corde |

- **Disposition** : propre à chaque arène (`src/game/chase/arenas.ts`), symétrique par échange x ↔ z : le côté gauche et le côté droit de l'écran se valent. `catPace` règle l'allure du Chat par arène.
- **Surfaces** (`arena.ts`) : `deck` (plateforme, passage dessous si la place suffit) et `ramp` (pente, escalier ou quarter-pipe). Le dessin suit la même fonction de hauteur que la simulation (`topAt`).
- **Décors** : un fichier par arène dans `src/three/chase/envs/`, sans modèle à charger.
  - `kit.ts` assemble des milliers de petites pièces et les fusionne : un maillage par matière ; `Static.tsx` l'affiche ;
  - `paint.ts` peint les matières au canvas (béton, contreplaqué, tôle, tuiles, graffitis…) ;
  - `props.ts` dessine obstacles, rampes, escaliers, échafaudages ; `rigs.tsx` les quatre portiques et la corde ; `scenery.tsx` l'horizon, le sol et le public animé.
- **Images** : `public/chase/arenas/{id}.jpg` (vignettes du salon et de l'annonce) et `{abidjan,cargo}-horizon.jpg` (bande d'horizon tirée des images de référence).

## Obstacles

Aucun obstacle ne fait de tort : on les passe tout seuls au contact, en courant vers eux.

| Obstacle | Au contact | Bouton d'action |
| --- | --- | --- |
| Bloc (1,1 m ou moins) | Franchissement automatique, le perso retombe derrière | « Franchir » |
| Barre basse (0,85 m) | Glissade automatique dessous ; ses poteaux bloquent toujours | « Passer dessous » |
| Mur de course (2,2 m) | Course murale dans le sens du mouvement (vers le bout le plus éloigné si on arrive de face), puis sprint | « Course murale » |
| Bord de plateforme (jusqu'à 1,35 m) | Se hisse en 0,5 s | « Grimper » |
| Bord haut (jusqu'à 2,65 m) | Accroche puis se hisse, 0,75 s | « Grimper » |
| Rampe, escalier | On court dessus | — |
| Corde, barre de fer | — | Sauter (ou « Barre ») à portée : accroche, balancement, envol dans la direction de course, roulade |

Poteaux et bords du terrain : le perso glisse le long, sans perdre sa vitesse.

## Mouvements

- **Sauter** : vraie parabole ; on passe d'une plateforme à l'autre. Une chute de plus de 1 m finit en roulade, sans dégât.
- **Course** : le sprint se lance seul après 0,8 s en ligne droite (4,6 puis 6 m/s).
- **Demi-tour** : joystick inversé à plus de 135° à pleine vitesse. Le perso garde 35 % de sa vitesse.
- **Regard arrière** : la Souris regarde derrière elle quand le Chat est à moins de 2,5 m dans son dos.
- **Glissade boost** : Glisser à tout moment ; le perso ressort en plein sprint (6,6 m/s pendant la glissade). Recharge de 1,2 s, ignorée par la glissade automatique sous une barre.
- **Trébuchement** : seulement après une fente ratée.
- **Fente du Chat** : 1,5 m en 0,28 s, avec une zone de capture élargie. Ratée, le Chat trébuche sur son élan (environ 0,5 m) et attend 1,2 s avant de recommencer.
- **Esquive / feinte de la Souris** : pas chassé à gauche ou à droite selon le joystick, ou plongeon-roulade si l'on vise devant soi. Insaisissable pendant 0,28 s. Recharge de 2,5 s. Réussie face à une fente : bref ralenti et traînée à la couleur du joueur.
- **Bots** : `nav.ts` découpe chaque niveau en cases de 0,5 m reliées par marche, grimpe, saut et chute, pondérées en secondes. Le Chat prend le chemin le plus rapide ; la Souris va là où son avance est la plus grande.

## Persos et passifs

Leurs modèles texturés sont repris du Dodgeball et de la Boxe (`chars.ts`).

| Perso | Passif |
| --- | --- |
| Blaze | Fente +0,3 m |
| Spark | Fente ratée : trébuchement et recharge −35 % |
| Vortex | Esquive rechargée −30 % |
| Mantis | Sprint +8 %, franchissement plus rapide |
| Zumbi | Glissade +20 %, demi-tour sans perte de vitesse |

## Manette

En paysage :

- à gauche : rôle, perso et chrono, puis le joystick flottant « Course & esquive » ;
- à droite : **Sauter** (corde et barres, allumé quand elles sont à portée) et **Glisser** (vitesse, avec sa jauge de recharge) ;
- le gros bouton contextuel : près d'un objet, son action (Franchir, Grimper, Course murale, Barre, Passer dessous) ; sinon **Tag Lunge** pour le Chat, **Esquive / Feinte** pour la Souris, avec sa recharge. L'objet à portée arrive dans l'instantané (`ctx`).

Messages réseau :

- `chase:act` (`jump` | `slide` | `action`) ; le joystick passe par `input` ;
- `chase:vote` et `chase:cheer` (`for` : place du duelliste) pour les spectateurs ;
- `chase:pick` et `chase:select` pour le choix ;
- `chase:state` pour l'instantané à 10 Hz ;
- `chase:result` pour le résultat.

## HUD TV

- **Caméra** : en diagonale. Plan d'ensemble à l'annonce et au décompte, puis suivi du milieu des deux coureurs (hauteur comprise) et gros plan à la capture. Le joystick est tourné de 45° pour que haut reste le haut de l'écran.
- **Résolution** : `PerformanceMonitor` baisse la définition du rendu si la cadence chute.
- **Chrono** : géant ; il passe au rouge et pulse sous 5 s.
- **Bandeau haut** : les deux duellistes, leur rôle et leurs points.
- **Marquage au sol** : cercle rouge et cône de portée de la fente sous le Chat (éteint pendant la recharge), cercle cyan sous la Souris. Aucun texte au-dessus des persos.
- **Bannières** : nom de l'arène au premier départ, « ATTRAPÉ EN XX.XXs ! », « ÉCHAPPÉ ! (20.00s) », « INVERSION DES RÔLES ».
- **Annonce du duel** : vignette et nom de l'arène.

## Animations

`npm run build:chase` (`scripts/build-chase.mjs`) cuit les clips du dossier `Blaze_chasing/` (Mixamo) sur le squelette de jeu, à partir de Blaze. Il les transpose ensuite sur les 5 persos.

- **Sortie** : `public/models/chase/{blaze,spark,vortex,mantis,zumbi}.glb`. Ces fichiers ne contiennent que les animations ; le modèle texturé reste celui du perso.
- **Montage** : `scripts/chase/bibliotheque.mjs` cuit les captures avec leur vrai déplacement (`Blaze_chasing/cascadeur/bibliotheque.glb`) ; `montage.mjs` les découpe, les raccorde et tient les appuis ; `parkour.mjs` et `captures.mjs` décrivent les gestes. La simulation déplace les persos ; le clip ne garde que l'écart avec sa loi de déplacement.
- **Captures** : `plaquage` (Chat lancé ou en fente, dans le dos), `ceinture` (dans le dos, moins vite, ou sans la place de tomber), `face` (Souris tournée vers lui, ou de côté). Les deux corps gardent leur élan et rejoignent un trajet commun (`src/game/chase/prises.ts`, généré). `startCapture` cherche une place libre : il décale, tourne ou raccourcit la scène, le moins possible.
- **Ralenti** : court, au contact (`grabSlow`, `grabSlowTime`), à la place de l'image figée ; la durée totale est la même.
- **Mains** : posées sur la vraie peau de l'autre. `surface.ts` lit au chargement l'épaisseur de chaque perso, os par os ; `tenue.ts` attache chaque paume à un point du corps choisi au contact, ferme les doigts dessus, écarte les coudes et sort du corps ce qui y entre encore (`surfaceHands`). Les deux corps s'écartent selon leur carrure, à l'affichage seulement. Une main peut encore entrer de quelques centimètres un court instant, surtout au contact et à l'impact. Au plaquage, la Souris tombe jambes allongées et rapprochées (`captures.mjs`) : le Chat atterrit dessus et se relève à côté.
- **Corde** : le corps et la corde partagent le même angle ; l'envol part de la vitesse du lâcher, en parabole.
- **Cascadeur** : sa physique a corrigé la hauteur du bassin de la roulade, de la glissade et du demi-tour (`Blaze_chasing/cascadeur/outils/`, appliquée à moitié). Ailleurs elle dégradait bras et jambes : la capture est gardée.
- **Retour arrière** : l'état d'avant (modèles, code, scripts) est dans git, au commit `39c3f2b`, dossiers `Blaze_chasing/avant/` et `Blaze_chasing/avant2/`.
- **Écart avec le cahier** :
  - pas de FBXLoader à l'exécution : les FBX sont lourds et doivent être reciblés, donc les clips sont cuits au build ;
  - « Swing To Land » n'est pas repris (il finit hissé sur un rebord de 2,4 m) : après l'envol du portique, le perso fait un salto puis une roulade.

Outil : `/dev/chase?n=2..4` (bots seuls, à partir de 3 bots : tournoi) ; `?arena=abidjan|dojo|cargo|stade|random` ; `?screen=select` affiche l'écran de choix.
