# Cahier des charges — Arcade Party, volet Dodgeball Royale

Sous-titre produit : **Balle au prisonnier**. Le PC branché à la télévision est la console. Les téléphones sont uniquement des manettes. Rien à installer : tout passe par le navigateur, sur le même Wi-Fi.

La console affiche un seul écran à la fois : salon, choix du lanceur, tutoriel, terrain, podium. Chaque téléphone affiche l’écran de la même étape, version manette. Le terrain n’est jamais affiché sur un téléphone.

Cette version couvre Dodgeball Royale de bout en bout, du pairing jusqu’au podium. Elle se joue de 2 à 6 joueurs (1 seul joueur : bots). Le mode réutilise la même salle et le même serveur que Boxe Royale et Quiz Éclair.

**Maquettes de référence** (design cible) :

| Écran | Fichier |
| --- | --- |
| TV / HUD / terrain | [`docs/ref/dodge-tv.jpg`](ref/dodge-tv.jpg) |
| Choix du lanceur | [`docs/ref/dodge-select.jpg`](ref/dodge-select.jpg) |
| Tutoriel express | [`docs/ref/dodge-tutorial.png`](ref/dodge-tutorial.png) |
| Manette — mains vides | [`docs/ref/dodge-pad.png`](ref/dodge-pad.png) |
| Manette — balle en main / Super-Tir | [`docs/ref/dodge-pad-throw.png`](ref/dodge-pad-throw.png) |

## 1. Rôles

| Appareil | Rôle | Ce qu’il affiche |
| --- | --- | --- |
| PC branché à la TV, `/tv` 16:9 | Console. Une seule par salle. | Salon, choix lanceurs, tutoriel, terrain, podium |
| Téléphone, 2 à 6 | Manette. | Rejoindre, prêt, choix lanceur, tutoriel, joystick + actions, éliminé, podium. L’hôte : bots + fin de partie |
| Le même PC | Serveur de salle | Rien. Il ne simule pas le terrain |

La simulation tourne sur la console. Les manettes envoient `input`, `dash`, `catch`, `throw` (appui / charge). Le serveur relaie et synchronise les étapes.

## 2. Salle et pairing

Identique à Boxe Royale (`docs/cahier_de_charges.md` § 2) : code 4 chiffres, QR, Wi-Fi local, pseudo + couleur, **Prêt**, hôte, reconnexion 30 s.

Au salon, l’hôte choisit **Boxe**, **Quiz** ou **Dodgeball Royale**. Seul l’hôte ajoute des bots. Lancement : au moins 2 combattants (humains + bots).

## 3. Déroulé d’une partie

| Étape | Console (TV) | Téléphone |
| --- | --- | --- |
| Salon | Code, QR, places, mode Dodgeball | Pseudo, couleur, **Prêt**. Hôte : bots + **Lancer** |
| Choix | Grille des 4 lanceurs, compte à rebours **20 s**, « n / m verrouillés » | Faire défiler / verrouiller son lanceur |
| Tutoriel | 3 cartes + « Coup d’envoi » 5 s + pastilles joueurs OK | Même contenu, **paysage obligatoire** |
| Manche | Terrain, HUD vies / timer / manches, balles, bonus | Joystick, Esquive, Attraper **ou** Lancer / Super-Tir |
| Éliminé | Cartouche ÉLIMINÉ | Commandes verrouillées |
| Fin de manche | Vainqueur de la manche | Attente ; hôte peut **Passer** |
| Podium | Classement, titres, stats | Rang. Hôte : **Rejouer** / **Retour au salon** |

**Rejouer** : mêmes joueurs et lanceurs, tutoriel sauté. **Retour au salon** : tout le monde prêt.

## 4. Dodgeball Royale

Chacun pour soi, terrain néon gymnase / street (maquette TV). Vue ¾. Une manche dure **90 s**. Partie en **3 manches au plus** : premier à **2 manches** gagne.

Fin de manche : **un seul survivant**, ou chrono à 0 (plus de vies restantes, puis plus d’éliminations infligées, puis ordre d’arrivée).

### 4.1. Lanceurs

Plusieurs joueurs peuvent prendre le même lanceur. La **couleur de place** (salon) reste l’identité HUD / anneau au sol.

| Lanceur | Style | Puissance | Vitesse | Avantage |
| --- | --- | --- | --- | --- |
| **Blaze** | Canonnier — tirs enflammés | 95 | 60 | Tir et Super-Tir plus rapides / dégât de trajectoire plus long (vitesse de balle ×1,15) |
| **Vortex** | Agile — esquives et tirs courbés | 65 | 95 | Dash recharge **1,0 s** (au lieu de 1,5) ; léger cintrage du tir |
| **Spark** | Interception — réflexe éclair | 70 | 80 | Fenêtre d’attrape **0,5 s** (au lieu de 0,4) ; rayon d’attrape ×1,15 |
| **Tank** | Défense solide — tirs rebondissants | 85 | 55 | +1 vie de départ (**4 cœurs**) ; Super-Tir rebondit 1 fois sur un mur |

Écran de choix : portraits, barres Puissance / Vitesse, verrouillage (maquette select). Compte à rebours 20 s ; à 0, verrouillage auto. L’hôte peut **Passer** dès qu’au moins un joueur a verrouillé.

### 4.2. Vies et élimination

* Départ : **3 vies** (4 pour Tank), cœurs dans le HUD.
* Touché par une balle adverse en vol → **−1 vie**, court stun, balle au sol.
* 0 vie → **éliminé** (grisé, plus d’ordres).
* **Attrape réussie** → le **lanceur** perd **1 vie** ; l’attrapeur **tient** la balle.

### 4.3. Terrain et balles

* Rectangle néon, ligne médiane visuelle ; free-for-all (pas de camps fermés en v1).
* Nombre de balles : `max(3, joueurs − 1)` plafonné à **5**.
* États : **au sol** / **tenue** / **en vol**.
* Ramassage auto (mains vides, proximité, 0,15 s).
* Direction de tir = joystick au moment du lancer (sinon face actuelle).
* Sortie de terrain → balle reposée dans les limites.

### 4.4. Commandes

Téléphone en **paysage** (rappel tutoriel). Layout :

| Zone | Contrôle | Comportement | Réemploi |
| --- | --- | --- | --- |
| Gauche | Joystick flottant 360° | Déplacement + orientation | `input` boxe |
| Haut droite | **Esquive (Dash)** | Dash directionnel, invuln **0,25 s**, CD **1,5 s** (1,0 s Vortex) | `dash` boxe |
| Bas droite | **Attraper** *ou* **Lancer** | Selon pastille mains | Nouveau |

Pastille : **Mains vides** / **Balle en main**. Pendant le dash : pas de ramasse ni de lancer.

### 4.5. Attraper (mains vides)

Bouton **Attraper / Intercepter** (maquette pad) :

* Tap → posture **0,4 s** (0,5 s Spark).
* Balle adverse dans le rayon pendant la fenêtre → interception : balle tenue, lanceur −1 vie, vibration + feedback TV.
* Échec → recovery 0,2 s.

### 4.6. Lancer et Super-Tir (balle en main)

Bouton **Lancer** (maquette throw) :

| Geste | Effet |
| --- | --- |
| **Appui court** | Tir rapide, vitesse de base (×1,15 Blaze) |
| **Appui maintenu** | Charge **Super-Tir** (barre 0→100 % sur le bouton) |

Règles de charge :

* Temps plein charge ≈ **0,85 s**.
* À **100 %** : vibreur (« SUPER-TIR CHARGÉ ») ; relâcher = Super-Tir.
* Relâcher entre 0 et 100 % : tir partiel (vitesse interpolée) ou annulable en relâchant hors bouton — **v1 : relâcher envoie toujours** (court = tir normal si charge &lt; 35 %, sinon proportionnel).
* Super-Tir : vitesse ×1,45, traînée / FX plus marqués ; Tank : **1 rebond** mur.
* Une seule balle tenue à la fois ; pas d’attrape tant qu’elle est en main.

Messages : `throw` avec `charge` 0–1 (ou `press` / `release` selon l’implémentation).

### 4.7. Tutoriel express

Maquettes tutoriel + TV. Durée **5 s** (« Coup d’envoi »), non bloquant sur le contenu (compte à rebours commun).

Trois cartes :

1. **Bouger (360°)** — pouce gauche + Dash.
2. **Lancer / Charger** — appui court vs maintien → Super-Tir.
3. **Attraper au vol** — 0,4 s, élimine / blesse le lanceur.

Bas d’écran : « Manettes en mode Paysage obligatoire » + pastilles `Pseudo • OK` par joueur connecté.

### 4.8. Bonus au sol

| Bonus | Effet | Durée |
| --- | --- | --- |
| **Bottes Éclair** | Déplacement ×1,35 | 3 s |

Apparition périodique. Icône éclair au-dessus du joueur (HUD + pastille).

### 4.9. HUD console (TV)

* Cartouches joueurs : avatar lanceur, pseudo, **cœurs**, pastille (balle / bottes / attrape / éliminé).
* Centre : **MANCHE x / 3** + chrono.
* Terrain : anneaux couleur, traînées dash, balles néon, « POW! » à l’impact.

### 4.10. Manette (détail UI)

* Mains vides : [`dodge-pad.png`](ref/dodge-pad.png) — Esquive + Attraper.
* Balle en main : [`dodge-pad-throw.png`](ref/dodge-pad-throw.png) — Esquive + Lancer (barre Super-Tir, texte charge, vibreur).
* Éliminé : overlay, plus d’ordres.

## 5. Mode solo et bots

* 0–5 bots, Facile / Normal / Fort.
* Solo : 1 bot par défaut.
* Bots : ramassent, dash, attrapent, tirent (charge Super-Tir selon le niveau). Choix de lanceur aléatoire au verrouillage rapide.

## 6. Serveur de salle

Même serveur. Mode `dodge` (ou `dodgeball`) au salon.

| Message | Rôle |
| --- | --- |
| `mode` | boxe \| quiz \| dodge |
| `pick` / `dodge:pick` | lanceur + locked |
| `input` | joystick |
| `dash` | esquive |
| `dodge:catch` | posture attrape |
| `dodge:throw` | `{ charge: 0…1 }` ou press/release |
| `lancer` / `rejouer` / `salon` / `advance` / `result` | flow partie |

Étapes : `salon` → `choix` → `tutoriel` → `combat` → `podium`.

## 7. Réemploi technique

| Déjà là | Dodgeball |
| --- | --- |
| Salle, QR, hôte, bots | Mode `dodge` |
| Joystick + `input` | Sim terrain |
| Dash 1,5 s + invuln 0,25 s | CD selon lanceur (Vortex 1,0 s) |
| Écran choix + verrouillage 20 s | 4 lanceurs (pas les boxeurs) |
| Tutoriel 5 s | 3 cartes dodge |
| Bonus au sol | Bottes Éclair |
| Manette paysage 2 actions | Dash + Attraper/Lancer chargé |
| Sim boxe (coups, garde, stamina) | **Non** : sim balles / vies / charge |

## 8. Hors de cette version

* Équipes / demi-terrains fermés.
* Autres lanceurs ou skins payants.
* Plus de 5 balles, armes hors balle.
* Classement en ligne, hors Wi-Fi.

## 9. Critères d’acceptation

1. L’hôte lance Dodgeball Royale ; choix des 4 lanceurs puis tutoriel 3 cartes ; manche jouable 2–6 places.
2. Joystick + dash fonctionnent ; Vortex a un dash plus court.
3. Attrape 0,4 s (0,5 s Spark) blesse le lanceur et donne la balle.
4. Appui court = tir ; maintien = Super-Tir avec barre + vibreur à 100 %.
5. Tank démarre à 4 vies ; son Super-Tir rebondit une fois.
6. 0 vie → manette verrouillée ; fin de manche au dernier survivant ou au timer.
7. Jouable en local sans Internet ; Rejouer / Salon OK.
