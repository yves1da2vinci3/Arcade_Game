# Cahier des charges — Arcade Party, volet Jeux de cartes

Texte d’origine. Ce qui a été construit, et les règles fixées là où le cahier laisse le choix : [`cartes.md`](cartes.md). Le « Uno » du cahier s’appelle Card Rush dans le jeu.

Voici le **cahier des charges fonctionnel** (sans code) du module de **jeux de cartes** d’**Arcade Party**, regroupant **Uno**, **8 Américain** et **Kem's** sur un moteur commun **TV + smartphones en Wi-Fi local**.

---

## 1. Vision & Principes Directeurs

* **Règle d’or UX (zéro fatigue visuelle)** : la **TV** fait office de **table de jeu commune** (pioche, défausse, sens du tour, scores, alertes). Le **smartphone** sert uniquement de **main privée statique** (cartes du joueur + boutons d’action), avec un retour haptique (vibration) lorsqu’une action est requise.
* **Format** : parties courtes (2 à 5 min par manche, 10 à 15 min par session) pensées pour s’enchaîner facilement avec *Boxe Royale*, *Quiz Éclair*, *Dodgeball Royale* et *Chat & Souris*.
* **Écran mobile** : mode **Portrait** pour les 3 jeux, sans animation continue ni texte dense.

---

## 2. Configuration dans le Lobby (Hôte & Salle)

Depuis l’écran de configuration existant (code salle, statut *Prêt*, lancement) :

* **Sélecteur de variante** : choix entre **Uno**, **8 Américain** et **Kem's**.
* **Nombre de joueurs** :
* *Uno* & *8 Américain* : **2 à 6 joueurs** (bots autorisés pour compléter).
* *Kem's* : **4 joueurs** en **2 équipes de 2** (attribution manuelle ou aléatoire des duos avant lancement).


* **Options de partie (toggles simples)** :
* *Uno* : cumul des `+2 / +4` (oui/non), pénalité d’oubli *Dernière carte* (oui/non), score cible ou nombre de manches (1 / 3 / 5).
* *8 Américain* : cumul des **As** (`+2`, `+4`, `+6`...), **10 rejoue** (oui/non), **7 inverse ou saute** le tour, utilisation du **2** comme `+2` (oui/non).
* *Kem's* : score de victoire (3 ou 5 points), **Double Kem's** (2 ou 3 points), durée de la phase d’échange (rythme libre ou manches de 90 s).



---

## 3. Règles & Déroulement par Mode

### A. Mode **Uno** (*Card Rush*)

* **Mise en place** : 7 cartes par joueur, 1 carte retournée sur la défausse.
* **Tour de jeu** : jouer une carte de même couleur ou même valeur/symbole, ou piocher 1 carte (jouable immédiatement si compatible).
* **Cartes spéciales** : `+2`, **Inversion de sens**, **Passer le tour**, **Joker** (choix de couleur sur le smartphone), `+4` (choix de couleur + pénalité au suivant).
* **Dernière carte** : un bouton **`DERNIÈRE CARTE !`** apparaît sur le mobile dès que le joueur passe à 1 carte ; en cas d’oubli avant qu’un autre joueur le signale, pénalité de 2 cartes.
* **Fin de manche** : le premier à vider sa main remporte la manche.

### B. Mode **8 Américain**

* **Mise en place** : jeu de **52 cartes** (2 paquets si 5–6 joueurs), **7 ou 8 cartes** par joueur.
* **Tour de jeu** : poser une carte de même enseigne (*Pique, Cœur, Carreau, Trèfle*) ou de même valeur, sinon piocher 1 carte.
* **Cartes spéciales (selon toggles lobby)** :
* **8** : *Joker*, permet de choisir la nouvelle couleur (sélecteur à 4 icônes sur mobile).
* **As (A)** : oblige le suivant à piocher **+2** et passer son tour (cumulable si un autre As est posé).
* **7 / Valet** : inversion de sens ou saut de tour.
* **10** : permet de rejouer immédiatement.
* **2** (optionnel) : effet **+2** similaire à l’As.


* **Fin de manche** : annonce *Dernière carte* à 1 carte restante ; le premier sans carte gagne.

### C. Mode **Kem's** (2v2 — Équipes)

* **Mise en place** : 2 équipes de 2. Chaque joueur reçoit **4 cartes privées** sur son téléphone ; **4 cartes visibles** sont exposées au centre de la TV.
* **Objectif** : réunir un **carré** (4 cartes de même valeur) et se faire annoncer par son partenaire grâce à un **signe secret** décidé à l’oral dans le salon.
* **Phase d’échange** : échanges en temps réel (1 carte de sa main contre 1 carte du centre) jusqu’à ce qu’une équipe annonce. Si aucun joueur n’échange pendant quelques secondes, les 4 cartes du centre sont renouvelées automatiquement (ou via un vote rapide **`RENOUVELER`**).
* **Annonces (boutons dédiés sur smartphone)** :
* **`KEM'S !`** : si le partenaire possède effectivement un carré → **+1 point**. Si faux → **-1 point** (ou pénalité de manche).
* **`DOUBLE KEM'S !`** : si les deux partenaires ont un carré simultanément → **+2 ou +3 points** (immunisé au *Contre-Kem's* en règle classique).
* **`CONTRE-KEM'S !`** : permet à l’équipe adverse d’accuser un joueur adverse d’avoir son carré. Si vrai → **+1 point** pour les contre-attaquants.


* **Fin de partie** : première équipe au score cible (3 ou 5 points).

---

## 4. Spécifications d’Interface (TV vs Smartphone)

| Écran | Rôle & Éléments affichés |
| --- | --- |
| **TV (Hôte)** | **Bandeau supérieur** : code salle, nom de la variante, joueur/équipe active, chrono/manche.<br>

<br>**Zone centrale** : pioche + défausse + couleur active + sens de rotation (*Uno / 8 Américain*), ou les **4 cartes communes** (*Kem's*).<br>

<br>**Périphérie** : avatars des joueurs, nombre de cartes restantes (dos de cartes), badges d’alerte (`DERNIÈRE CARTE !`, `+4 CUMULÉ`, `KEM'S !`). |
| **Smartphone (Manette)** | **Écran fixe** (pas de scroll complexe) affichant uniquement la main privée du joueur.<br>

<br>**Actions contextuelles** : glisser/taper une carte jouable (les cartes non jouables sont grisées), bouton **`PIOCHER`**, sélecteur de couleur (4 gros boutons lors d’un `8` ou `Joker`), et boutons **`KEM'S !` / `CONTRE !`** en mode Kem's.<br>

<br>**Vibration** : 1 courte au début de son tour, 2 courtes sur alerte (`+2/+4`, `Dernière carte`, `Kem's`). |

---

## 5. Parcours & États de Partie (Communs)

1. **Attente & Configuration** : choix de la variante, toggles de règles, composition des équipes (*Kem's*).
2. **Distribution** : animation rapide sur la TV + vibration et affichage des mains sur chaque téléphone.
3. **Boucle de jeu** :
* Tour par tour avec chrono configurable (ex. **15 à 20 s**, pioche/jeu automatique si dépassé) pour *Uno* et *8 Américain*.
* Temps réel contrôlé pour les échanges sur *Kem's*.


4. **Annonce / Événement spécial** : pause visuelle courte (1,5–2 s) sur la TV pour mettre en scène un `+4`, un changement de couleur, un *Kem's* ou un *Contre-Kem's*.
5. **Fin de manche & Classement** : podium simple, récapitulatif des scores et boutons **`REJOUER`** / **`CHANGER DE MODE`** / **`RETOUR AU LOBBY`**.

---

## 6. Cas Limites à Gérer

* **Pioche vide** : remélange automatique de la défausse (en gardant la carte du dessus) dans *Uno* et *8 Américain*.
* **Déconnexion d’un smartphone** : mise en pause brève ou passage temporaire en *mode auto / bot* si le joueur ne revient pas sous 15 s.
* **Tour bloqué / AFK** : fin de chrono déclenchant automatiquement une pioche (*Uno / 8 Américain*) afin de ne jamais bloquer le salon.
* **Annonce simultanée (*Kem's*)** : la première annonce enregistrée par l’hôte (TV) est prioritaire et verrouille la manche le temps de la vérification.
