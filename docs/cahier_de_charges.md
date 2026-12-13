Voici le **Cahier des Charges Fonctionnel (CCF)** complet de l'application, structuré pour guider le développement et le design, avec un focus approfondi sur le jeu **Boxe Royale 2D** (tel qu'illustré précédemment).

---

## 1. Présentation Générale du Projet

### 1.1. Vision et Concept

Développement d'une plateforme web de **Party Games multijoueurs en local** (type *AirConsole* / *Jackbox*), conçue pour animer les soirées en salon.

* **Écran Hôte (TV / PC en 16:9) :** Sert d'écran central d'affichage (lobby, scène de jeu, scores, classements).
* **Contrôleurs (Smartphones des joueurs) :** Chaque joueur utilise son propre téléphone via un navigateur web (aucune application à installer) comme manette tactile et gyroscopique.
* **Nombre de joueurs :** 2 à 6 joueurs simultanés sur le même réseau Wi-Fi local.

### 1.2. Catalogue de Jeux (MVP)

La plateforme embarque 3 mini-jeux complémentaires :

1. **Boxe Royale (Mêlée Générale 2D)** — *Jeu phare détaillé ci-dessous.*
2. **Quiz en Temps Réel** — Jeu de rapidité et de culture générale avec buzzer mobile.
3. **Rail Shooter Arcade (FPS sur rails)** — Jeu de tir coopératif où le téléphone sert de viseur laser gyroscopique.

---

## 2. Fonctionnalités Transversales (Plateforme)

### 2.1. Système de Connexion et Lobby

* **Création de salle :** À l'ouverture sur la TV, génération automatique d'un **code de salle unique à 4 chiffres** (ex. `4821`) et d'un **QR Code** dynamique pointant vers l'URL locale.
* **Rejoindre une partie :** Le joueur scanne le QR Code ou saisit le code sur son téléphone, choisit un **pseudo**, sélectionne une **couleur/avatar** parmi les places disponibles, et appuie sur **« Prêt »**.
* **Attribution automatique de l'hôte :** Le premier joueur connecté devient l'hôte (il contrôle la navigation dans les menus, le choix du jeu et le lancement de la partie).
* **Gestion des déconnexions :** Si un téléphone passe en veille ou perd brièvement le réseau, sa session est conservée pendant 30 secondes pour permettre une reconnexion instantanée sans casser la partie.

### 2.2. Boucle de Jeu Globale

1. **Lobby TV** (attente des joueurs + choix du jeu).
2. **Écran Tutoriel (5 secondes)** : Affichage sur TV et Mobile de la prise en main du téléphone pour le jeu sélectionné.
3. **Session de jeu** (en 1 à 3 manches selon le jeu).
4. **Podium & Statistiques** : Classement final sur la TV avec titres honorifiques (ex. *« Cogneur fou »*, *« Intouchable »*) et options sur le mobile de l'hôte (*Rejouer*, *Changer de jeu*, *Retour au Lobby*).

---

## 3. Spécifications Fonctionnelles Détaillées : Volet « Boxe Royale 2D »

### 3.1. Principe et Règles du Jeu

* **Type :** Combat en arène 2D (vue de dessus inclinée / isométrique arcade) en **mêlée générale (Chacun pour soi)**.
* **Objectif :** Être le dernier boxeur debout sur le ring à la fin du temps imparti (90 secondes par manche). Le premier joueur à remporter **2 manches sur 3** gagne la partie.
* **Conditions de victoire d'une manche :**
* Tous les adversaires sont K.O. (Points de Vie à 0).
* À la fin du chronomètre (00:00), le joueur ayant le plus de Points de Vie (HP) remporte la manche.



### 3.2. Mécaniques de Gameplay et Commandes (Smartphone vs TV)

| Action | Interaction sur Smartphone (Manette) | Résultat sur Écran TV | Règles & Paramètres |
| --- | --- | --- | --- |
| **Déplacement** | **Joystick virtuel gauche** (glisser le pouce) | Le boxeur se déplace sur le ring et s'oriente dans la direction du mouvement. | Vitesse constante. Collision bloquante avec les cordes du ring et les autres joueurs. |
| **Coup Direct (Jab)** | **Appui court** sur le bouton d'attaque (droite) | Le boxeur donne un coup de poing rapide devant lui (animation + onomatopée *« BAM! »*). | Portée courte, dégâts faibles (10 HP), cooldown très court (0.3s). |
| **Coup Puissant (Uppercut)** | **Appui maintenu (0.5s) puis relâché** ou secousse du téléphone | Coup chargé avec effet visuel lumineux qui projette l'adversaire en arrière (*knockback*). | Portée moyenne, dégâts élevés (25 HP), consomme de l'endurance (Stamina). |
| **Garde / Blocage** | **Maintenir le bouton Bouclier** | Le boxeur lève ses gants et s'entoure d'un halo protecteur de sa couleur. | Réduit les dégâts reçus de **80 %** et annule le recul. Consomme l'endurance tant qu'il est maintenu. |
| **Esquive (Dash)** | **Balayage rapide (Swipe)** ou inclinaison brusque du téléphone | Le boxeur effectue un pas de côté ultra-rapide avec une traînée visuelle. | Invulnérabilité pendant 0.25s. Cooldown de 1.5s. |

### 3.3. Gestion des Ressources du Boxeur

* **Points de Vie (HP) :** 100 HP au début de chaque manche. Affichés sur le HUD supérieur de la TV et en arrière-plan sur l'écran du smartphone (l'écran du téléphone vire au rouge clignotant sous 20 HP).
* **Endurance (Stamina / MP) :** Jauge de 100 points qui se régénère automatiquement au repos. Si la jauge tombe à 0, le boxeur est **étourdi (Stun)** pendant 1.5 seconde (étoiles au-dessus de la tête, impossible d'attaquer ou de bloquer).

### 3.4. Système de Bonus (Power-Ups) sur le Ring

Toutes les 15 secondes, un objet bonus apparaît au centre du ring (ex. *Gant d'Or* comme sur le visuel) :

* **Gant d'Or (Super Force) :** Double les dégâts des coups pendant 8 secondes.
* **Boisson Énergisante (Soin) :** Restaure immédiatement +30 HP.
* **Bottes Éclair (Vitesse) :** Augmente la vitesse de déplacement de 40 % pendant 8 secondes.

### 3.5. Interface et Retours Sensoriels (Feedback)

* **Sur TV :**
* Bandeau supérieur fixe : Avatar, Pseudo, Barre de HP et d'Endurance de chaque joueur, Chronomètre central (`01:24 - Manche 1/3`).
* Indicateurs en bas de page : Rappel discret du code de salle (`4821`) et tableau des manches gagnées par joueur.
* Effets visuels : Tremblement léger de la caméra (*screen shake*) lors d'un K.O. ou d'un coup puissant.


* **Sur Smartphone :**
* **Retour haptique (Vibrations) :** Vibration courte quand le joueur porte un coup ; vibration longue et forte lorsqu'il encaisse un coup puissant ou tombe K.O.
* **Mode K.O. :** Lorsqu'un joueur est éliminé avant la fin de la manche, ses commandes se verrouillent et son téléphone affiche un bouton **« Encourager / Huer »** permettant d'envoyer des émojis animés sur le bord du ring sur la TV.



---

## 4. Spécifications des Deux Autres Jeux (Résumé Fonctionnel)

### 4.1. Quiz en Temps Réel

* **TV :** Affiche la question, le chronomètre (15s), les illustrations éventuelles et le statut des joueurs (en réflexion / a répondu).
* **Mobile :** Affiche 4 gros boutons colorés (A, B, C, D) avec formes géométriques. Plus la réponse est rapide, plus le score attribué est élevé (de 500 à 1000 points).

### 4.2. Rail Shooter Arcade (FPS Coopératif)

* **TV :** Caméra 3D avançant automatiquement dans un décor (vagues de cibles/robots). Chaque joueur contrôle un **viseur coloré** à l'écran.
* **Mobile :** Le joueur pointe son téléphone vers la TV (gyroscope). Un gros bouton central sert de gâchette de tir, un bouton de recalibrage recentre le viseur, et secouer le téléphone recharge l'arme.

---