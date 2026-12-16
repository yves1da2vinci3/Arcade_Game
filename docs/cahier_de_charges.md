# Cahier des charges — Arcade Party, volet Boxe Royale

Le PC branché à la télévision est la console. Les téléphones sont uniquement des manettes. Rien à installer : tout passe par le navigateur, sur le même Wi-Fi.

La console affiche un seul écran à la fois : salon, choix du boxeur, tutoriel, ring ou podium. Chaque téléphone affiche l’écran de la même étape, version manette. Le ring n’est jamais affiché sur un téléphone.

Cette version couvre Boxe Royale de bout en bout, du pairing jusqu’au podium. Elle se joue de 1 à 6 joueurs : un joueur seul affronte des bots (§ 4.6). Le quiz et le rail shooter réutiliseront plus tard la même salle. Ils ne font pas partie de cette livraison.

## 1. Rôles

| Appareil | Rôle | Ce qu’il affiche |
| --- | --- | --- |
| PC branché à la TV, page `/tv` en 16:9 | Console. Une seule par salle. | Salon, choix, tutoriel, ring 3D, podium |
| Téléphone, 1 à 6 | Manette. | Rejoindre, prêt, choix du boxeur, tutoriel, commandes, K.O., podium. L’hôte a en plus les bots et les boutons de fin |
| Le même PC | Serveur de salle | Rien. Il ne dessine pas et ne calcule pas les coups |

La simulation du combat tourne sur la console. Les manettes envoient des ordres. Le serveur fait passer les messages. Il indique aussi aux deux côtés l’étape en cours, pour que les interfaces changent ensemble.

## 2. Salle et pairing

À l’ouverture de la console, le serveur crée une salle avec un code à 4 chiffres et un QR code. L’adresse du QR code est celle du PC sur le Wi-Fi (`http://192.168.x.x:5173/play?room=4821`), pas `localhost`.

Sur le téléphone :

1. Le joueur scanne le QR code ou saisit le code.
2. Il choisit un pseudo et une couleur parmi les places libres.
3. Il appuie sur **Prêt**.

Le téléphone passe en plein écran dès le premier toucher (les navigateurs exigent un geste), et y revient au toucher suivant si on en sort. Safari sur iPhone ne le permet pas aux pages web : une astuce propose d’ajouter la manette à l’écran d’accueil, d’où elle s’ouvre en plein écran.

Le premier téléphone connecté est l’hôte. Lui seul lance la partie, règle les bots, relance un combat et revient au salon. Le lancement demande au moins 1 joueur prêt et au moins 2 combattants, bots compris. Le maximum est de 6 combattants.

Si un téléphone passe en veille ou perd le réseau, sa place est gardée 30 secondes. Le même navigateur reprend la même place, sur l’écran de l’étape en cours. Au-delà de 30 secondes, la place se libère et le boxeur quitte le ring. La partie continue avec les combattants restants s’il en reste au moins 2. Sinon, le match se termine et passe au podium.

Si l’hôte perd le réseau, le téléphone arrivé juste après lui prend la main. L’hôte la récupère à son retour.

Le nombre de joueurs n’est plus un paramètre d’adresse. Une place vide n’est jamais tenue par une IA à l’insu des joueurs : seul l’hôte peut ajouter des bots, et il le fait explicitement.

## 3. Déroulé d’une partie

Les deux interfaces changent en même temps.

| Étape | Console (TV) | Téléphone |
| --- | --- | --- |
| Salon | Code, QR code, places des joueurs et des bots, qui est prêt | Pseudo, couleur, **Prêt**. L’hôte choisit l’arène, règle les bots et a **Lancer** dès que 2 combattants sont prêts |
| Choix | Un boxeur par combattant, avec le compte à rebours (20 s) | Faire défiler les boxeurs et verrouiller le sien |
| Tutoriel | Prise en main, 5 secondes | Les mêmes gestes, téléphone à l’horizontale |
| Entrée | Chaque boxeur est présenté sur le ring, façon jeu de combat d’arcade (voir 4.1), puis écran « VS » | « Regardez la TV », puis la manette s’active au gong. L’hôte a **Passer** |
| Combat | Plan large sur l’arène, puis ring, HUD, bonus, K.O. | Joystick, coups, garde |
| K.O. d’un joueur | Le boxeur est au tapis | Ses commandes se verrouillent : **Encourager** ou **Huer** |
| Fin de manche | Vainqueur de la manche, puis la suivante tant que la partie n’a pas de vainqueur | La manette revient pour la manche suivante |
| Podium | Classement, titres, statistiques. Le combat ne repart pas tout seul | Rang et statistiques du joueur. L’hôte voit **Rejouer** et **Retour au salon** |

**Rejouer** relance une partie avec les mêmes combattants. Le choix du boxeur est conservé, le tutoriel et la cinématique d’entrée sont sautés. **Retour au salon** renvoie tout le monde à l’écran d’attente, toujours prêts, pour relancer.

Un téléphone qui rejoint pendant une partie, ou qui n’était pas prêt au lancement, attend : « Partie en cours, vous jouerez la prochaine ».

## 4. Boxe Royale

Mêlée générale, chacun pour soi. Vue de dessus inclinée, ring en 3D. Une manche dure 90 secondes. Le premier à gagner 2 manches remporte la partie, en 3 manches au plus.

Une manche se termine lorsque tous les adversaires sont K.O. À 00:00, c’est le combattant qui a le plus de points de vie qui l’emporte. En cas d’égalité de points de vie, la manche est nulle : personne ne la marque, et on en joue une autre dans la limite de 3. Après 3 manches sans vainqueur, la partie revient au combattant qui a gagné le plus de manches. En cas d’égalité, elle revient à celui qui a infligé le plus de dégâts.

### Arènes

La partie se joue dans une arène choisie par l’hôte au salon, ou tirée au sort (réglage par défaut) : Les Cascades, Temple de la Lune, Toit de Tokyo, Station fantôme, Salle néon. Toute la partie garde la même arène. Le décor ne change ni les dimensions du ring, ni les règles, ni l’angle de la caméra de combat.

Chaque manche s’ouvre sur un plan large de l’arène. Son nom s’affiche en bas de l’écran à la première manche.

### 4.1. Boxeurs

Plusieurs joueurs peuvent prendre le même boxeur. La couleur du joueur reste celle de sa place : anneau au sol, HUD, manette.

| Boxeur | Style | Force / Vitesse | Spéciale | Avantage |
| --- | --- | --- | --- | --- |
| Titan | Boxe anglaise | 95 / 55 | Coup de Tonnerre | Recul des coups ×1,3 |
| Nova | Taekwondo | 70 / 92 | Pas de Comète | Esquive rechargée en 1 s |
| Flash | Kickboxing | 65 / 96 | Rafale Éclair | Endurance régénérée ×1,35 |
| Kobra | Muay-thaï | 82 / 78 | Morsure du Cobra | Garde 88 %, et +30 % de dégâts juste après un blocage réussi |
| Ken (Kai) | Karaté full contact (Kyokushin) | 82 / 80 | Ichigeki | Garde de fer : bloque 85 % des dégâts |

Chaque style a sa garde, ses appuis et son rebond, sur le ring comme dans les portraits du choix des boxeurs. Les gardes sont définies par la position des gants (le visage reste visible au-dessus) ; les pieds sont écartés avant / arrière pour que la garde se lise aussi vue de haut :

| Boxeur | Garde | Attente au choix des boxeurs |
| --- | --- | --- |
| Titan | Accroupi, gant avant à hauteur du menton bien devant, gant arrière sous le menton, coudes serrés. Rebond lourd | Ses combos |
| Nova | De profil, main avant basse et longue, main arrière devant la poitrine. Rebond haut et élastique | Ses combos |
| Flash | Garde haute, gants à hauteur des joues, gant avant plus loin. Sautillement rapide | Ses combos |
| Kobra | Presque de face, gants écartés loin devant le visage, talon avant levé. Balancement d’un côté à l’autre | Ses combos |
| Ken | Posture basse et ancrée, de trois quarts, mains ouvertes devant le buste. Léger balancement | Ses combos |

Les portraits du choix des boxeurs et du podium sont cadrés en pied. Au podium, le vainqueur danse en boucle, les autres se tiennent debout, détendus.

Les pieds restent ancrés au sol pendant que le bassin bouge (garde, danses).

**Entrée.** Elle n’a lieu qu’en début de partie. Chaque boxeur entre à son tour ; les suivants n’apparaissent qu’à leur présentation. Elle dure 6 s par boxeur à 2 combattants, 4,8 s jusqu’à 4, 4 s au-delà. Elle se déroule en 3 plans :

1. Arrivée : le boxeur marche depuis l’extérieur du ring jusqu’à sa place, filmé en contre-plongée.
2. Gros plan sur le visage, en lent travelling. Sa réplique s’écrit en sous-titre et se fait entendre (voix enregistrée).
3. Geste signature, puis arrêt sur image : flash, fond désaturé, nom en très grand et style.

Le HUD est masqué et l’image passe en bandes cinéma. Après la dernière entrée, un écran « VS » (2 combattants) ou « Mêlée générale » dure 1,6 s. L’hôte peut tout passer depuis sa manette.

| Boxeur | Réplique | Gestes de l’entrée |
| --- | --- | --- |
| Titan | « Un seul coup. C’est tout ce qu’il me faut. » | Frappe ses gants trois fois, puis rugit, bras écartés |
| Nova | « Tu me vois ? Plus maintenant. » | Salut taekwondo (garde-à-vous, salut incliné), puis high kick vers la caméra |
| Flash | « Cligne des yeux. C’est déjà fini. » | Shadow-boxing (jab, jab, direct, crochet, uppercut), puis pointe la caméra du gant |
| Kobra | « Le cobra ne prévient qu’une fois. » | Wai Kru abrégé : à genoux, trois saluts mains jointes, puis ram muay, genou levé |
| Ken | « Un coup. Une victoire. Osu ! » | Salut, main droite au front, tenue, puis redescendue |

**Danse de victoire.** Le vainqueur d’une manche danse 6 s, celui de la partie 11 s. La caméra passe d’un plan large à un plan rapproché, puis tourne autour de lui.

| Boxeur | Danse |
| --- | --- |
| Titan | Running man, puis poses de culturiste (double biceps, « most muscular ») et doigt vers le ciel |
| Nova | Floss, puis coup de pied retourné et salut |
| Flash | Ali shuffle, provocation de la tête, puis dab |
| Kobra | Pas du cheval façon Gangnam (galop, poignets croisés), puis lasso au-dessus de la tête |
| Ken | Kata court des deux côtés (fente avant, gedan-barai, gyaku-zuki), mae-geri sauté, puis salut « Osu » et inclinaison |

### 4.2. Commandes

Le téléphone est tenu à l’horizontale, en paysage.

| Action | Manette | Sur la TV | Règle |
| --- | --- | --- | --- |
| Déplacement | Joystick gauche | Le boxeur se déplace et s’oriente dans cette direction | Vitesse constante. Les cordes et les autres boxeurs bloquent |
| Coup de base | Bouton GAUCHE ou DROITE (le nom du coup du boxeur est écrit dessus) | Coup rapide du style du boxeur | 6 à 11 PV, 2,5 à 6 d’endurance. S’enchaînent en combos (4.2.2) |
| Technique 1 et 2 | Deux boutons à recharge | Coup plus fort, onomatopée | 8 à 20 PV, 9 à 18 d’endurance, recharge 2,2 à 4 s |
| Spéciale | Bouton à recharge, ou secouer le téléphone | Coup signature : arrêt sur image, gros recul | 27 à 30 PV, 24 ou 25 d’endurance, recharge 8 s. À moitié chargée au début de chaque manche |
| Garde | Maintenir Garde | Gants levés, halo de la couleur du joueur | Réduit les dégâts de 80 % (88 % pour Kobra) et annule le recul. La garde vide l’endurance et ralentit |
| Saisie | Bouton SAISIE | Attrape l’adversaire, le charge sur l’épaule et l’écrase au sol derrière soi (body slam) | 14 PV. À portée de bras. Bat la garde, perd contre un coup. Se dégage en appuyant sur SAISIE dans les 0,25 s |
| Esquive | Pichenette du joystick, ou poussée sèche en tenant la garde | Pas de côté avec une traînée | Invulnérable 0,25 s, recharge 1,5 s (1 s pour Nova) |

Règle centrale : le coup bat la saisie, la saisie bat la garde, la garde bat le coup.

Défendre au bon moment est récompensé, pour tous les boxeurs :

* **Garde parfaite** : garde levée juste avant le coup (0,15 s). Aucun dégât, l’attaquant est figé un instant.
* **Esquive parfaite** : un coup traverse l’esquive. La moitié de la recharge est rendue.
* **Riposte** : après l’une ou l’autre, le coup suivant fait +15 %.
* **Contre** : toucher un adversaire qui démarre son coup fait +15 %. Toucher un coup raté sonne plus longtemps.
* **Relevé rapide** : lever la garde en touchant le sol fait se relever plus vite.

Un bouton en recharge est grisé : un voile circulaire se vide et les secondes restantes s’affichent. Quand il est prêt, il flashe et le téléphone vibre. Le Gant d’Or double les dégâts de tous les coups.

#### 4.2.1. Coups par boxeur

Chaque boxeur a ses propres coups, selon son art martial.

| Boxeur | GAUCHE | DROITE | Technique 1 | Technique 2 | Spéciale |
| --- | --- | --- | --- | --- | --- |
| Titan | Jab | Direct | Crochet au corps : retire 14 d’endurance | Uppercut : gros recul | Coup de Tonnerre : overhand plongeant |
| Nova | Coup de pied avant | Circulaire | Latéral : repousse très loin | Marteau : brise la garde | Pas de Comète : circulaire puis retourné sauté (2 touches) |
| Flash | Jab | Low kick : ralentit la cible 1,2 s | Crochet | Superman punch : s’élance de loin | Rafale Éclair : 5 touches rapides |
| Kobra | Teep : repousse | Coude : corps à corps | Genou : retire 8 d’endurance | Middle kick | Morsure du Cobra : genou sauté |
| Ken | Seiken-zuki : jab au corps | Gyaku-zuki : direct arrière | Kakato-otoshi : le talon tombe comme une hache, brise la garde | Ushiro-mawashi-geri : coup de pied tournant à la tête, repousse loin | Ichigeki : élan, envol, pédalage en l’air (coup de pied en vélo), quatre touches, la dernière met au tapis, puis réception en garde |

Effets particuliers :

* **Brise-garde** (Marteau) : la garde n’absorbe que la moitié des dégâts et perd 22 d’endurance.
* **Balayage** (Fauchage de Lotus, rasteira de Zumbi) : passe sous la garde. La cible tombe 0,9 s, puis reste intouchable un court instant en se relevant.

Ken pratique le karaté full contact (Kyokushin) : ses poings vont au corps, jamais au visage ; ses pieds vont au corps et à la tête. Posture basse, frappes sèches, brise-garde : un striker lourd. Il pousse un kiai (cri d’effort) sur ses techniques et ses coups finaux de combo.

#### 4.2.2. Combos

Un combo est une suite de 3 appuis GAUCHE (G) / DROITE (D). Chaque appui joue un coup différent : c’est une vraie combinaison de coups, pas le même coup répété. Les 3 suites du boxeur sont rappelées en bas de sa manette et sur sa fiche.

| Boxeur | Combo 1 | Combo 2 | Combo 3 |
| --- | --- | --- | --- |
| Titan | Le Marteau (G G D) : jab, jab, direct | Un-Deux-Trois (G D G) : jab, direct, crochet | Démolisseur (D G D) : direct, crochet, uppercut |
| Nova | Éventail (G G D) : avant, avant, circulaire haut | La Toupie (G D D) : avant, circulaire, retourné | Expulsion (D D G) : circulaire, circulaire haut, double coup de pied (deux touches, repousse loin) |
| Flash | Un-Deux-Low (G G D) : jab, direct, low kick | La Feinte (G D G) : jab, low kick, crochet | Coup de Foudre (D G D) : low kick, direct, high kick |
| Kobra | Double Tranchant (G D D) : teep, coude, coude retourné | L’Étau (D D G) : coude, genou, teep | Le Venin (G G D) : teep, middle kick, genou |
| Ken | Sanbon (G D D) : seiken-zuki, gyaku-zuki, ushiro-geri (coup de pied arrière, repousse loin) | Kumite (D G D) : gyaku-zuki, seiken-zuki, kagi-zuki (crochet plongeant, repousse) | Osu (G G D) : seiken-zuki, kagi-zuki, mae-geri (pied poussé, vide l’endurance) |

Règles :

* Le coup suivant se lance en appuyant pendant le coup en cours ou dans les 0,28 s qui suivent. Les appuis sont mis en file (3 au plus) : pas besoin d’un rythme parfait.
* Si un coup touche sans être bloqué, la cible est sonnée jusqu’au coup suivant de la suite : elle ne peut ni frapper, ni se mettre en garde, ni esquiver, ni bouger.
* Si la cible était en garde, le coup est bloqué : elle n’est pas sonnée, peut riposter, et le compteur repart à zéro.
* Le compteur de coups et les dégâts cumulés s’affichent sous la carte du joueur à partir de 2 touches. Le nom du combo s’affiche au coup final.
* Le coup final d’une suite complète fait ×1,6 de dégâts et un gros recul. Dans un même combo, chaque touche perd 10 % de dégâts (plancher : 60 %).
* Après un coup final, 4 coups ou 8 touches d’affilée, la cible est repoussée et intouchable 0,5 s. Marteler un seul bouton ne fait pas de combo sans fin.
* Un adversaire poussé fort au bord du ring rebondit dans les cordes et revient sonné : l’attaquant a droit à un coup de plus, une seule fois par combo.
* Les bots font aussi des combos. Ils les terminent plus ou moins souvent selon leur niveau (30 % Facile, 65 % Normal, 90 % Fort).

Au podium, le titre « Roi du combo » va au plus long combo de la partie (3 touches au moins).

### 4.3. Vie et endurance

* **Vie :** 100 au début de chaque manche. Sous 20 PV, la manette clignote en rouge.
* **Endurance :** 100. Elle remonte au repos. À 0, le boxeur est étourdi 1,5 s : des étoiles tournent au-dessus de sa tête et il ne peut ni attaquer ni se mettre en garde. Il revient avec 35 d’endurance.

### 4.4. Bonus

Toutes les 15 secondes, un bonus apparaît au centre du ring. Un seul à la fois. Le premier boxeur qui le touche le prend.

| Bonus | Effet |
| --- | --- |
| Gant d’Or | Dégâts ×2 pendant 8 s |
| Boisson énergisante | +30 PV immédiatement |
| Bottes Éclair | Vitesse +40 % pendant 8 s |

### 4.5. Retours

Sur la TV :

* bandeau de chaque combattant : pseudo, boxeur, vie, endurance, badge BOT, badge « Déconnecté · 23 s » ;
* chronomètre central (`01:24`, manche 1/3) ;
* code et adresse de la salle ;
* manches gagnées ;
* caméra qui cadre les boxeurs debout et se rapproche quand ils sont proches, sans jamais tourner autour du ring ;
* à deux boxeurs, écran de duel : deux grandes barres de vie face à face, chrono au centre ;
* lancement d’une spéciale : le combat s’arrête un instant, la salle s’éteint, la caméra fond sur le lanceur ;
* réaction de la cible selon la zone touchée (tête, corps, jambe, gros choc) ;
* secousse de caméra sur un coup puissant ou un K.O. ;
* onomatopées à l’impact.

Sur le téléphone :

* vibration courte quand le joueur touche ;
* vibration et message « Dégage-toi » quand il est saisi ;
* vibration longue quand il encaisse un coup puissant ou tombe K.O. ;
* en K.O., ses émojis partent sur le bord du ring, sur la TV ;
* l’écran reste allumé pendant la soirée (Wake Lock), pour limiter les déconnexions dues à la veille ;
* un bandeau signale une coupure réseau ou une TV déconnectée.

Le son de la TV démarre au premier geste sur la console. La touche **M** le coupe.

### 4.6. Mode solo et bots

* Au salon, l’hôte règle le nombre de bots (0 à 5, dans la limite des places libres) et leur niveau : Facile, Normal ou Fort.
* Avec un seul joueur, 1 bot est proposé par défaut : on peut jouer seul. Avec 2 joueurs ou plus, aucun bot par défaut.
* Un bot prend une couleur libre et un nom (« Bot Rocky », « Bot Mira »…). Il choisit son boxeur au hasard et le verrouille vite.
* Le niveau règle la vitesse de réaction du bot, son agressivité et sa défense (garde, esquive).
* Un joueur humain qui ne touche pas à sa manette reste immobile : l’IA ne pilote que les bots.

## 5. Serveur de salle

Le serveur de salle est un processus sur le même PC que la console : il est intégré au serveur de Vite, en `npm run dev` comme en `npm start`. Le transport est Socket.io (événement unique `msg`). Le passage à des WebSocket bruts reste possible si le besoin se fait sentir : le protocole est indépendant du transport (`src/net/protocol.ts`). Le serveur ne simule pas le combat.

* Une console par salle. Un téléphone qui rejoint obtient une place de 0 à 5, c’est-à-dire une couleur.
* Les ordres des manettes (`pick`, `input`, `action`, `dash`, `emote`) vont à la console. Le serveur y inscrit lui-même la place du téléphone.
* L’état du combat et les événements vont aux téléphones, chacun pour sa propre interface.
* Les changements d’étape (`salon`, `choix`, `tutoriel`, `combat`, `podium`) sont envoyés aux deux, et chacun affiche l’écran de son rôle.
* L’hôte envoie `lancer`, `rejouer`, `salon`, le réglage des bots et l’arène (`boxe:settings`). Le serveur refuse une arène inconnue, un réglage hors du salon ou envoyé par un autre téléphone.
* Pour tout jeu à plusieurs arènes (Boxe Royale, Dodgeball Royale, Chat & Souris), l’hôte les choisit sur un écran dédié de son téléphone (`arena:screen`) ; la TV montre l’arène en cours de choix en grand. Le serveur refuse le message d’un autre téléphone, hors du salon, ou pour un jeu sans arène (Quiz) ; l’écran se ferme au lancement, au changement de jeu et si l’hôte change.
* La reconnexion en moins de 30 secondes réutilise la même place. Un jeton est gardé par le navigateur.
* Si la console est rechargée, elle retrouve la même salle. Les places sont gardées, et tout le monde revient au salon.

La salle reste sur le réseau local. Le code à 4 chiffres est le seul accès. Ce n’est pas une partie ouverte sur Internet.

## 6. Hors de cette version

* Quiz en temps réel et rail shooter : même principe console / manettes, plus tard.
* Comptes, classement en ligne, partie hors du Wi-Fi.
* Les clips d’animation exportés depuis Tripo. Les coups sont animés par le jeu sur les modèles déjà en place.
