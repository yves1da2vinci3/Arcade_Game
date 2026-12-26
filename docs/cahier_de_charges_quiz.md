# Cahier des charges — Arcade Party, volet Quiz

Le PC branché à la télévision est la console. Les téléphones sont uniquement des manettes / buzzers. Rien à installer : tout passe par le navigateur, sur le même Wi-Fi.

La console affiche un seul écran à la fois : salon, choix d’avatar, choix de thème, manche de questions, révélation, podium. Chaque téléphone affiche l’écran de la même étape, version manette. La question complète n’est jamais lue sur le téléphone : elle vit sur la TV.

Cette version couvre le Quiz de bout en bout, du pairing jusqu’au podium. Elle se joue de 1 à 6 joueurs : un joueur seul affronte des bots (§ 5). Le Quiz réutilise la même salle et le même serveur que Boxe Royale. Boxe Royale et le rail shooter ne sont pas décrits ici.

## 1. Rôles

| Appareil | Rôle | Ce qu’il affiche |
| --- | --- | --- |
| PC branché à la TV, page `/tv` en 16:9 | Console. Une seule par salle. | Salon, choix avatar / thème, question + timer + scores, révélation, podium |
| Téléphone, 1 à 6 | Manette / buzzer. | Rejoindre, prêt, choix d’avatar, 4 réponses A–D, révélation locale, podium. L’hôte a en plus les réglages et les boutons de fin |
| Le même PC | Serveur de salle | Rien. Il ne tire pas les questions et ne calcule pas les scores |

La logique de partie (timer, barème, révélation, classement) tourne sur la console. Les manettes envoient des réponses. Le serveur fait passer les messages et indique aux deux côtés l’étape en cours.

## 2. Salle et pairing

Identique à Boxe Royale (`docs/cahier_de_charges.md` § 2) :

* ouverture console → salle, code à 4 chiffres, QR code sur le Wi-Fi local ;
* téléphone : scan / code → pseudo + couleur libre → **Prêt** ;
* plein écran au premier toucher ; Wake Lock pendant la soirée ;
* premier téléphone = hôte (lance, réglages, rejouer, retour salon) ;
* 1 à 6 joueurs ; reconnexion 30 s ; transfert d’hôte si besoin.

Au salon, l’hôte choisit le mode de jeu (**Boxe** ou **Quiz**) avant de lancer. Une place vide n’est jamais tenue par une IA à l’insu des joueurs : seul l’hôte ajoute des bots.

## 3. Déroulé d’une partie

Les deux interfaces changent en même temps.

| Étape | Console (TV) | Téléphone |
| --- | --- | --- |
| Salon | Code, QR, places, prêts, mode Quiz sélectionné | Pseudo, couleur, **Prêt**. L’hôte règle bots, thème, nombre de questions, et a **Lancer** dès qu’au moins 1 joueur est prêt (2 combattants si bots inclus) |
| Choix d’avatar | Grille des mascottes, portraits verrouillés, compte à rebours (20 s) | Faire défiler les avatars et verrouiller le sien |
| Intro thème | Bannière du thème choisi, titre, « Prêts ? » 3 s | « Regardez la TV » |
| Question | Énoncé, 4 propositions A–D, timer, scores en bandeau | Uniquement 4 gros boutons A–D (couleurs), sans le texte de la question. Lock après un tap |
| Révélation | Bonne réponse mise en avant, qui a marqué, classement vivant | Feedback perso (bon / mauvais / trop tard) + points gagnés |
| Entre deux questions | Transition courte (1–2 s), prochain numéro | Attente |
| Podium | Classement, titres, stats. La manche ne repart pas toute seule | Rang et stats du joueur. L’hôte voit **Rejouer** et **Retour au salon** |

**Rejouer** relance une partie avec les mêmes joueurs et avatars. Le thème et le nombre de questions restent ; une nouvelle pioche dans le pack est tirée. L’intro thème peut être sautée. **Retour au salon** renvoie tout le monde à l’attente, toujours prêts.

Un téléphone qui rejoint pendant une partie, ou qui n’était pas prêt au lancement, attend : « Partie en cours, vous jouerez la prochaine ».

## 4. Quiz

Chacun pour soi. Une partie = une série de questions tirées d’un pack. Tout le monde répond dans le temps imparti ; le premier à taper ne gagne pas tout seul. Les points dépendent de l’exactitude et de la vitesse (esprit Kahoot).

### 4.1. Avatars

Chaque joueur choisit une mascotte. Plusieurs joueurs peuvent prendre le même avatar. La couleur de place (anneau, HUD, manette) reste celle du salon.

| Id | Nom | Accent |
| --- | --- | --- |
| fox | Renard | `#e87a2a` |
| owl | Hibou | `#f07a5a` |
| cat | Chat | `#e6b422` |
| bot | Bot | `#c44b3c` |
| chameleon | Caméléon | `#5b6fd6` |
| raccoon | Raton | `#2eb8a0` |
| panda | Panda | `#e88a9a` |
| wolf | Loup | `#4a5a9a` |
| parrot | Perroquet | `#e8b820` |

Assets : `public/quiz/avatars/{id}.jpg`. Catalogue : `src/game/quiz/catalog.json`.

Sur la TV, l’avatar apparaît à côté du score du joueur. Sur le téléphone, il sert d’identité visuelle sur les écrans prêt / podium.

Compte à rebours 20 s au choix : à 0, un avatar libre (ou le courant) est verrouillé automatiquement. L’hôte peut **Passer** l’attente des retardataires une fois qu’au moins un joueur a verrouillé.

### 4.2. Thèmes et packs

L’hôte choisit un thème au salon (ou juste après le lancement, avant les avatars — une seule fois par partie).

| Id | Nom |
| --- | --- |
| culture | Culture |
| cinema | Cinéma |
| sport | Sport |
| musique | Musique |
| sciences | Sciences |
| geo | Géo |
| histoire | Histoire |
| nature | Nature |
| tech | Tech |
| mix | Mix |

**Mix** pioche dans tous les packs disponibles.

**Répétitions** : la TV retient les questions déjà posées (mémoire du navigateur, commune aux thèmes et à Mix). Une partie prend d’abord les questions jamais vues, puis les plus anciennes, et jamais deux questions avec la même bonne réponse.

Assets bannières : `public/quiz/themes/{id}.jpg`.

Les thèmes fixes viennent de **packs locaux** (`public/quiz/packs/`, 300 questions par thème) et se jouent sans Internet. `npm run check:quiz` les contrôle.

Un pack contient au minimum :

* `id`, `theme` (référence au thème), `locale` (ex. `fr`) ;
* liste de questions : `id`, `prompt`, `choices` (4 libellés A–D), `correct` (index 0–3), `difficulty` optionnelle (`easy` | `normal` | `hard`).

#### Thème libre (Internet requis)

L’hôte écrit un thème. Le serveur (`server/quiz-gen.ts`, Claude Haiku 5.5) cherche des faits sur le web, écrit les questions à partir de ces seuls faits, puis les fait vérifier par un appel séparé. Un fait sans source dans les résultats, ou une question à la réponse douteuse, est retiré. La partie peut donc être plus courte que demandé ; sous 4 questions sûres, elle n’est pas lancée. Les questions déjà écrites pour un thème sont gardées (`DATA_DIR/questions.json`) pour ne pas les reposer.

### 4.3. Paramètres de partie (hôte)

| Paramètre | Valeurs | Défaut |
| --- | --- | --- |
| Thème | un des 10 thèmes, ou thème libre | Mix |
| Nombre de questions | 8, 10 ou 12 | 10 |
| Durée par question | 12 s, 15 s ou 18 s | 15 s |
| Bots | 0–5 (places libres) | 1 si solo, 0 sinon |
| Niveau bots | Facile, Normal, Fort | Normal |

Le lancement exige au moins 2 participants (humains + bots) ou 1 humain (solo avec bot proposé). Maximum 6.

### 4.4. Une question

Chronologie d’une question :

1. **Affichage** (TV) : numéro « 3 / 10 », énoncé, propositions A–D, timer circulaire ou barre, scores bandeau.
2. **Réponse** (téléphones) : 4 boutons A–D, gros, contrastés. Un tap **verrouille** la réponse : plus de changement. Vibration courte au lock.
3. **Fin du timer** ou **tous ont répondu** : passage immédiat à la révélation (pas d’attente inutile si tout le monde a lock).
4. **Révélation** (3–4 s) : bonne réponse en vert, mauvaises grisées ; points qui s’ajoutent ; classement qui se réordonne.
5. Enchaînement vers la question suivante, ou podium si c’était la dernière.

Règles :

* pas de texte de question sur le téléphone (lisibilité TV à 3 m, regards levés) ;
* pas de spam : une seule réponse par joueur et par question ;
* absence de réponse = 0 point ;
* déconnexion pendant une question : la place est gardée 30 s ; sans réponse à temps = 0.

### 4.5. Barème

* Bonne réponse : score de base **1000** points, décroissant linéairement jusqu’à **500** selon le temps restant (réponse à t=0 → 1000, à la fin du timer → 500).
* Mauvaise réponse ou silence : **0**.
* Égalité de points : départage par nombre de bonnes réponses, puis par temps cumulé de réponse (plus rapide gagne), puis par ordre d’arrivée en salle.

**Spéciale (une fois par partie, tirage aléatoire sur une question)** — l’une des deux, affichée clairement sur la TV au début de la question :

* **Double points** : le barème est ×2 pour cette question seulement ;
* **Tout faux = 0** déjà vrai par défaut ; variante « **Vol** » : si un seul joueur a juste, il gagne +250 bonus.

L’hôte peut désactiver les spéciales au salon (défaut : activées).

### 4.6. Commandes manette

Le téléphone est tenu en portrait ou paysage : les 4 boutons restent tactiles et larges.

| Action | Manette | Effet |
| --- | --- | --- |
| A / B / C / D | 4 boutons | Envoie la réponse ; lock immédiat |
| Prêt | Bouton salon | Place prête |
| Verrouiller avatar | Bouton choix | Confirme l’avatar |
| Lancer / Rejouer / Salon / Bots / Thème | Hôte seulement | Pilotage de la soirée |

Pas de joystick, pas de coups. Pas d’émotes pendant la question (elles restent réservées à la boxe). Sur révélation, vibration courte si bon, longue si mauvais.

### 4.7. Affichage TV (lisibilité)

* Typo d’énoncé très grande, contrastée ; max ~120 caractères recommandés par question.
* Propositions A–D en cartouches colorés stables (A rouge, B bleu, C jaune, D vert — convention party).
* Timer toujours visible ; scores des 6 places en bandeau bas ou latéral, avec avatar + pseudo + score.
* Aucun panneau dense : une composition claire par étape (salon / avatar / question / révélation / podium).

### 4.8. Podium

Classement 1–6, avatar + pseudo + score + bonnes réponses. Titres courts selon le rang (ex. « Cerveau de la soirée », « Presque », « À revoir »). Stats : % de réussite, temps moyen de réponse.

L’hôte : **Rejouer** / **Retour au salon**. Les autres : « Regardez la TV » + leur rang.

## 5. Mode solo et bots

* Au salon, l’hôte règle le nombre de bots (0 à 5) et leur niveau.
* Solo : 1 bot proposé par défaut.
* Un bot prend une couleur libre, un nom (« Bot Mira »…), un avatar au hasard, et répond avec un délai et une précision selon le niveau :

| Niveau | Précision approx. | Délai de réponse |
| --- | --- | --- |
| Facile | ~40 % | plutôt tard dans le timer |
| Normal | ~65 % | milieu de timer |
| Fort | ~85 % | plutôt tôt |

* L’IA ne pilote que les bots. Un humain qui ne touche pas sa manette marque 0 sur les questions sans réponse.

## 6. Serveur de salle

Même serveur que Boxe Royale (`docs/cahier_de_charges.md` § 5) : Socket.io, événement `msg`, protocole dans `src/net/protocol.ts`. Le serveur ne tire pas les questions et ne calcule pas les scores.

Extensions de protocole (côté fonctionnel) :

| Message | Sens | Rôle |
| --- | --- | --- |
| `mode` | boxe \| quiz | Hôte au salon |
| `quiz:settings` | thème, nb questions, durée, spéciales | Hôte → console |
| `quiz:pickAvatar` | id avatar | Manette → console |
| `quiz:answer` | index 0–3 + horodatage console | Manette → console |
| `quiz:state` | étape question, timer, scores, révélation | Console → tous |
| `lancer` / `rejouer` / `salon` | inchangés | Hôte |

Étapes partagées étendues : `salon`, `choix` (avatars), `quiz`, `reveal`, `podium` (ou sous-états de `quiz`).

La salle reste sur le réseau local. Pas de cloud obligatoire pour jouer.

## 7. Contenu livré avec cette version

* 9 avatars + 10 thèmes (images sous `public/quiz/`, catalogue dans `src/game/quiz/catalog.json`).
* Au moins un pack JSON jouable par thème hors Mix (Mix = agrégat), volume cible : **≥ 30 questions par thème** pour limiter les répétitions sur une soirée de plusieurs parties.
* UI console + manette pour tout le flow § 3.
* Bots § 5.
* Podium et rejouer.

Le contenu textuel des packs (rédaction / relecture) est une livraison séparée du runtime : le jeu doit pouvoir tourner dès qu’un pack minimal est présent.

## 8. Hors de cette version

* Génération de questions au milieu d’une partie (le thème libre est préparé avant).
* Questions à réponse libre (texte) ou image / audio imposés (pouvant venir plus tard comme types de question additionnels).
* Classement en ligne, comptes, parties hors Wi-Fi.
* Rail shooter et autres modes.
* Éditeur de packs intégré à la TV (un outil dev / hors-soirée suffit pour v1).

## 9. Critères d’acceptation

1. Depuis une salle existante, l’hôte lance une partie Quiz ; 2 à 6 places (humains / bots) jouent une série complète jusqu’au podium.
2. La question se lit clairement sur la TV ; le téléphone ne montre que A–D.
3. Une réponse est verrouillée au premier tap ; le barème vitesse + exactitude s’applique.
4. Thème Mix et thèmes dédiés piochent sans répéter dans la même partie.
5. Coupure réseau < 30 s : reconnexion sur la même place et l’étape en cours.
6. Partie jouable sans Internet externe (packs locaux + Wi-Fi salon).
7. Rejouer et Retour au salon se comportent comme en boxe.
