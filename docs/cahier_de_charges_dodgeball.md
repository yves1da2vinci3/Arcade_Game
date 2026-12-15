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
| Tutoriel | 8 cartes + « Coup d’envoi » 9 s + pastilles joueurs OK | Même contenu, **paysage obligatoire** |
| Manche | Terrain, HUD vies / timer / manches, balles, bonus | Joystick, Esquive, Attraper **ou** Lancer / Super-Tir |
| Éliminé | Cartouche ÉLIMINÉ | **Lâcher une balle** ou **Brouiller** un joueur en vie |
| Fin de manche | Vainqueur de la manche | Attente ; hôte peut **Passer** |
| Podium | Classement, titres, stats | Rang. Hôte : **Rejouer** / **Retour au salon** |

**Rejouer** : mêmes joueurs et lanceurs, tutoriel sauté. **Retour au salon** : tout le monde prêt.

## 4. Dodgeball Royale

Chacun pour soi, dans l’une des **4 arènes** : Plage, Toit, Gymnase, Néon (ou Aléatoire), au choix de l’hôte. Vue ¾ en diagonale. Une manche dure **90 s**. Partie en **3 manches au plus** : premier à **2 manches** gagne.

Fin de manche : **un seul survivant**, ou chrono à 0 (plus de vies restantes, puis plus d’éliminations infligées, puis ordre d’arrivée).

### 4.1. Lanceurs

Plusieurs joueurs peuvent prendre le même lanceur. La **couleur de place** (salon) reste l’identité HUD / anneau au sol.

| Lanceur | Style | Puissance | Vitesse | Avantage |
| --- | --- | --- | --- | --- |
| **Blaze** | Canonnier — tirs enflammés | 95 | 60 | Tir et Super-Tir plus rapides / dégât de trajectoire plus long (vitesse de balle ×1,15) |
| **Vortex** | Agile — esquives et tirs courbés | 65 | 95 | Dash recharge **1,0 s** (au lieu de 1,5) ; léger cintrage du tir |
| **Spark** | Interception — réflexe éclair | 70 | 80 | Fenêtre d’attrape **0,5 s** (au lieu de 0,4) ; rayon d’attrape ×1,15 |
| **Tank** | Défense solide — tirs rebondissants | 85 | 55 | +1 vie de départ (**3 cœurs**) ; Super-Tir rebondit 1 fois sur un mur |

Écran de choix : portraits, barres Puissance / Vitesse, verrouillage (maquette select). Compte à rebours 20 s ; à 0, verrouillage auto. L’hôte peut **Passer** dès qu’au moins un joueur a verrouillé.

### 4.2. Vies et élimination

* Départ : **2 vies** (3 pour Tank), cœurs dans le HUD.
* **Balle d’or** : une seule par manche, au centre au coup d’envoi. Touché par elle → **−1 vie**, puis 2 s de protection. Attrapée → son **lanceur** perd **1 vie**.
* **Balle normale** : touché → sonné 0,6 s et balle lâchée, sans vie perdue. Attrapée → son lanceur est sonné.
* L’attrapeur **tient** la balle dans les deux cas. Hors de la zone sûre, on perd toujours des vies.
* 0 vie → **éliminé** : grisé, mais il agit encore (voir 4.11).

### 4.3. Terrain et balles

* Rectangle néon, ligne médiane visuelle ; free-for-all (pas de camps fermés en v1).
* Terrain de 24 × 12,4 m, identique dans les 4 arènes ; les abris et leur disposition changent avec l’arène.
* Nombre de balles : `max(3, joueurs − 1)` plafonné à **5**, balle d’or comprise.
* **Chasse à l’or** : à **40 s** de la fin, les balles normales s’enfoncent dans le sol. Il ne reste que la balle d’or.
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
* Balle adverse dans le rayon pendant la fenêtre → interception : balle tenue, lanceur sonné (−1 vie si c’est la balle d’or), vibration + feedback TV.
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

Maquettes tutoriel + TV. Durée **9 s** (« Coup d’envoi »), non bloquant sur le contenu (compte à rebours commun).

Huit cartes :

1. **La balle d’or** — elle seule enlève une vie.
2. **Les autres balles** — elles sonnent et font lâcher la balle.
3. **Bouger et esquiver** — pouce gauche + Dash, fauchage.
4. **Lancer / Charger** — appui court vs maintien → Super-Tir.
5. **Attraper au vol** — sonne le lanceur, ou lui coûte une vie avec l’or.
6. **Arracher** — maintenir Attraper près d’un porteur, puis marteler.
7. **Chasse à l’or** — à 40 s de la fin.
8. **Éliminé ? Jouez encore** — lâcher une balle ou brouiller.

Bas d’écran : « Manettes en mode Paysage obligatoire » + pastilles `Pseudo • OK` par joueur connecté.

### 4.8. Bonus au sol

| Bonus | Effet | Durée |
| --- | --- | --- |
| **Bottes Éclair** | Déplacement ×1,35 | 3 s |

Apparition périodique. Icône éclair au-dessus du joueur (HUD + pastille).

### 4.9. HUD console (TV)

* Cartouches joueurs : avatar lanceur, pseudo, **cœurs**, pastille (balle / bottes / attrape / éliminé).
* Centre : **MANCHE x / 3** + chrono.
* Terrain : anneaux couleur, traînées dash, balles néon. Aucun texte au-dessus des personnages à l’impact.
* Porteur de l’or : anneau doré et colonne de lumière au sol, pastille dorée dans sa cartouche. Bandeau « CHASSE À L’OR ! » au début de la chasse.

### 4.10. Manette (détail UI)

* Mains vides : [`dodge-pad.png`](ref/dodge-pad.png) — Esquive + Attraper.
* Balle en main : [`dodge-pad-throw.png`](ref/dodge-pad-throw.png) — Esquive + Lancer (barre Super-Tir, texte charge, vibreur).
* Balle d’or en main : écran doré, « Vous êtes la cible ! ».
* Éliminé : panneau des deux actions ci-dessous, avec leurs recharges.

### 4.11. Éliminés

| Action | Effet | Limites |
| --- | --- | --- |
| **Lâcher une balle** | Une balle normale roule du bord vers le centre | Recharge 10 s, refusée pendant la chasse et au-delà de 7 balles |
| **Brouiller** | Joystick de la cible inversé **1 s** | Recharge 10 s, pas de cumul sur une même cible |

Les bots éliminés agissent aussi. Le joueur qui réussit le plus d’actions peut recevoir le titre « Fantôme » au podium.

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
| `dodge:ghost` | `{ act: 'drop' \| 'jam', target? }`, action d’un éliminé |
| `lancer` / `rejouer` / `salon` / `advance` / `result` | flow partie |

Étapes : `salon` → `choix` → `tutoriel` → `combat` → `podium`.

## 7. Réemploi technique

| Déjà là | Dodgeball |
| --- | --- |
| Salle, QR, hôte, bots | Mode `dodge` |
| Joystick + `input` | Sim terrain |
| Dash 1,5 s + invuln 0,25 s | CD selon lanceur (Vortex 1,0 s) |
| Écran choix + verrouillage 20 s | 4 lanceurs (pas les boxeurs) |
| Tutoriel | 8 cartes dodge, 9 s |
| Bonus au sol | Bottes Éclair |
| Manette paysage 2 actions | Dash + Attraper/Lancer chargé |
| Sim boxe (coups, garde, stamina) | **Non** : sim balles / vies / charge |

## 8. Hors de cette version

* Équipes / demi-terrains fermés.
* Autres lanceurs ou skins payants.
* Armes hors balle.
* Classement en ligne, hors Wi-Fi.

## 9. Critères d’acceptation

1. L’hôte lance Dodgeball Royale ; choix des 4 lanceurs puis tutoriel 8 cartes ; manche jouable 2–6 places.
2. Joystick + dash fonctionnent ; Vortex a un dash plus court.
3. Attrape 0,4 s (0,5 s Spark) donne la balle et sonne le lanceur ; avec la balle d’or, il perd une vie.
4. Appui court = tir ; maintien = Super-Tir avec barre + vibreur à 100 %.
5. Tank démarre à 3 vies ; son Super-Tir rebondit une fois.
6. 0 vie → panneau de l’éliminé sur la manette ; fin de manche au dernier survivant ou au timer.
7. Jouable en local sans Internet ; Rejouer / Salon OK.
8. Une seule balle d’or à tout instant ; plus aucune balle normale sous 40 s.
9. Les 4 arènes se choisissent au salon et se jouent avec les mêmes dimensions de terrain.
