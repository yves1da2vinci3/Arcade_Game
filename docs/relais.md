# Le Relais des Lanternes

Jeu de plateforme en duo : deux équipes, chacune son tour, 1 à 6 joueurs.

## Déroulé

- **Salon** : l'hôte choisit la map et 5, 7 ou 9 sections (`relais:settings`). « Surprise » tire une map au lancement, puis de nouveau à « Rejouer » ; le serveur fait le tirage. Les bots s'ajoutent tout seuls pour compléter les équipes : 2 contre 2 jusqu'à 4 joueurs prêts, 3 contre 3 au-delà (`relaisBots`). Ils n'ont pas de niveau de difficulté.
- **Choix** : perso et équipe, 25 s. Les premiers arrivés commencent ensemble. « Changer d'équipe » échange tout de suite avec un bot d'en face ; entre joueurs, l'échange se fait quand les deux le demandent. Deux équipiers n'ont jamais le même perso. Règles dans `src/game/relais/choix.ts`.
- **Persos** : Blaze, Spark, Vortex, Koffi et Zumbi, tous avec les mêmes capacités. Seul le rôle change la vitesse et le saut.
- **Salle d'essai** : avant la première section, chaque équipe qui compte au moins un humain franchit deux petits murs. Les rôles s'échangent entre les deux : chacun fait la courte échelle et tire la corde des deux côtés. Ni chrono ni score, 25 s au plus ; l'hôte peut la passer, « Rejouer » ne la relance pas. Phase `ESSAI` de `sim.ts`, terrain `ESSAI_SECTION` de `level.ts`.
- **Partie** : à trois par équipe, un joueur se repose à chaque section, à tour de rôle. Un téléphone coupé est remplacé par un bot jusqu'à son retour, pour ne pas bloquer son équipier.
- **Podium** : temps total et temps de chaque section par équipe, orbes et chutes de chacun. « Rejouer » garde équipes et persos.

## Maps

| Map (`?map=`) | Sections propres | Mécaniques |
| --- | --- | --- |
| Crépuscule (`crepuscule`) | 1 à 9 | pont mobile, portes, balançoires, monte-charge, mur |
| Toits enneigés (`neige`) | 10 toits glissants, 11 treuil, 12 pont de glace, 13 pagode, 14 gong de minuit | toits en pente où l'on freine moins ; treuil : l'Ancre enroule la corde et ramène le Sauteur ; glaçons qui tremblent puis tombent |
| Bains de pierre (`bains`) | 15 radeaux, 16 baquets, 17 vanne, 18 bassins jumeaux, 19 gong des vapeurs | radeau qui dérive et s'enfonce sous le poids ; baquet qui coule si l'on y reste ; vanne : l'Ancre fait monter l'eau, qui soulève les radeaux |
| Canyon de bambous (`canyon`) | 20 pont de corde, 21 roue, 22 engrenages, 23 cascade, 24 gong du canyon | roue de pierre à crans, entraînée par la manivelle de l'Ancre ; pont de corde qui plie et se balance ; cascade par vagues, qui repousse |

- Une partie de 5 ne joue que les sections de sa map. À 7 et 9, elle emprunte 2 puis 4 sections du Crépuscule (4 à 9), habillées avec le décor de la map.
- Terrain : `src/game/relais/maps/`. Noms et images : `MAP_INFO` (`textes.ts`), images dans `public/lobby/` (captures du jeu).
- Allure : `src/three/relais/themes.ts` (ciel, brume, lumières, astre, particules) et `habits.ts` (décor posé sur le terrain). Eau, cascades et vapeur : `Eau.tsx` ; neige au sol : `Neige.tsx` ; éclaboussures et éclats : `Gerbes.tsx`. Seules les pièces de la map jouée sont chargées.

## Écran TV

Un bandeau par équipe (portraits, rôles, temps, « Piège prêt »), un médaillon au centre (section, chrono, orbes) et un seul conseil en bas. Il s'adresse au joueur qui bloque l'équipe, à la première rencontre d'un geste ou après 3 s sans progrès. Une marque au sol, à la couleur du joueur, montre où aller (`Marques.tsx`). La corde dorée brille plus à chaque traction. Portraits : `public/relais/portraits/`, rendus depuis les modèles.

## Téléphone

- Joystick, **Action** et **Sauter**. En haut, la prochaine chose à faire ; seul le bouton utile s'allume. Un appui sans effet dit pourquoi (`pourquoi`, `sim.ts`).
- Les consignes viennent de `src/game/relais/guide.ts`, calculées à chaque instant pour les 24 sections et la salle d'essai. Toute nouvelle mécanique y ajoute la sienne.
- Équipe qui attend : choisir le piège, puis le déclencher une fois.
- Messages : `relais:pick`, `relais:team`, `relais:btn` (boutons tenus), `relais:trap` ; la TV envoie `relais:select`, `relais:state` (10 fois par seconde) et `relais:result`. Écrans : `src/screens/tv/relais/` et `src/screens/mobile/relais/`.

## Page d'essai

`/dev/relais`, au clavier, sans salle ni téléphone (développement uniquement).

- Adresse : `?joueurs=0|1|2` (humains dans l'équipe A, 1 par défaut ; les bots tiennent les autres places), `?niveau=5|7|9` (5 par défaut), `?map=crepuscule|neige|bains|canyon`, `?section=1..24` (une seule section du catalogue), `?essai=1` (commence par la salle d'essai), `?persos=zumbi,blaze` (persos de l'équipe A).
- Joueur 1 : ZQSD, action E. Joueur 2 : flèches, action Entrée. À un joueur, Tab change de perso. Pendant le tour adverse : 1, 2 ou 3 choisit le piège, Espace le déclenche. Espace passe aussi l'introduction.

## Règles et terrain

- L'action, tenue, dépend du lieu : manivelle, courte échelle au pied du mur, corde à tirer au bord d'un mur, sinon se planter pour retenir l'équipier. Le perso marche seul jusqu'à sa place.
- Tirer la corde : tenir Action en haut, l'équipier étant au pied du mur. Il attrape la corde et monte par tractions ; s'il pousse son joystick vers le mur, il marche sur la paroi et monte environ deux fois plus vite. Action relâchée, la corde file doucement.
- Treuil : Action tenue, joystick en haut pour remonter, en bas pour descendre. Poulie : Action retient seulement. En balancement, sauter lâche la corde.
- Courte échelle : l'Ancre tient Action au pied du mur, le Sauteur court dans ses mains, sans appuyer. Il attrape le bord tout seul. Sauter pendant la poussée l'envoie plus haut : il arrive debout.
- Vingt-quatre sections au catalogue (voir « Maps »). Celles du Crépuscule : 1 pont mobile, 2 porte et corde, 3 saut du gong, 4 spirale, 5 deux portes, 6 balançoires, 7 monte-charge, 8 mur, 9 deux rives. `NIVEAUX` (`level.ts`) dit lesquelles composent un niveau de 5, 7 ou 9 pour chaque map ; le gong est toujours la dernière. L'équipe A passe, puis l'équipe B ; les rôles Sauteur et Ancre s'échangent à la section suivante.
- Score : temps cumulé, le plus bas gagne. Orbe −1 s, chute +2 s, 60 s au plus par passage.

Un même niveau mêle zones en 2D et en 2.5D (`vues` de chaque section, `level.ts`). La vue bascule en jouant, sans coupure : 1 passe de la 2D à la 2.5D, 7 fait l'inverse ; 2, 5 et 8 sont en 2D ; 3, 4, 6 et 9 en 2.5D. Neige : 10 passe à la 2.5D, 12 à la 2D, 13 en 2D, 11 et 14 en 2.5D. Bains : 17 passe à la 2D, 15 et 18 en 2D, 16 et 19 en 2.5D. Canyon : 21 et 23 en 2D, 20, 22 et 24 en 2.5D.

- 2D : la caméra (`RelaisArena.tsx`) recule en resserrant son objectif jusqu'à effacer la perspective, le fond pâlit, et `Estampe.tsx` dessine l'image à l'encre. Une zone en 2D doit rester droite dans `chemin.ts`.
- 2.5D : la simulation reste sur une ligne, `chemin.ts` la courbe à l'affichage (`monde`, `aplat`, `cap`). Caméra par endroit : `vues.ts`. Premier plan flou : `PremierPlan.tsx`.
- Les sections 1 à 3 partagent une île ; chaque autre a la sienne, tous les 100 m.

Règles : `src/game/relais/` (`config.ts` pour les réglages, `level.ts` pour le terrain). Affichage : `src/three/relais/`.

- `npm run check:relais` : des bots jouent les sections des 4 maps avec chaque piège, sans affichage (`M=neige` : une seule map, `S=4` : une seule section, `FPS=15,30` : autres cadences, `N=6` : trois contre trois, `V=1` : détail, `G=1` : des joueurs qui ne suivent que les consignes de `guide.ts`, preuve qu'elles suffisent ; `RETARD=6` : commandes reçues 6 images plus tard, comme depuis un téléphone, pour trouver les situations où l'on reste bloqué après une erreur. Avec `RETARD`, un échec isolé peut venir du robot, qui vise mal en retard : regarder où il s'arrête). Il vérifie aussi le choix des équipes et des persos.
- `npm run build:relais` : gestes (`scripts/relais/gestes.mjs`), montés à partir de captures. Le poids du corps de la courte échelle, du hissage, du levier et du gong vient de Cascadeur (`scripts/relais/cascadeur.mjs`, `poids.py`, `poids.json`). Les autres gestes sont montés sans Cascadeur : glissade, équilibre, treuil, chute dans l'eau, prise de corde, corps pendu, se planter, offrir ses mains, freinage, réception, montée sur le rebord.
- Enchaînements : `src/three/relais/raccord.ts` efface l'écart entre la pose affichée et le geste suivant, en 0,15 à 0,34 s selon l'ampleur. Il remplace le fondu : un geste coupé par un autre ne claque pas.
- `npm run build:relais-decor` : décor modelé avec Sculta (`scripts/relais/decor/*.sculta`), outil de fabrication jamais importé dans `src/`.
