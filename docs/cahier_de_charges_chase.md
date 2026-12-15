<!--
Cahier des charges de Chat & Souris, tel que fourni. Les animations sont dans le dossier Blaze_chasing/.
Mise en œuvre et écarts (clips cuits au build au lieu de FBXLoader, persos du mode, tournoi à plus de 2 joueurs,
terrain de 16 × 16 m à plateformes, caméra en diagonale, saisie et esquives faites main, spectateurs actifs) : README, section « Chat & Souris ».
-->

# Cahier des Charges Fonctionnel — Mode *World Chase Tag (20s)*

## 1. Vue d'ensemble & Règles du Jeu

* **Concept :** Duel sportif en 1v1 dans une arène fermée (« Quad » de `14m × 14m`) remplie d'obstacles de parkour.
* **Format des manches :**
* **Durée d'une manche :** `20.00` secondes exactes.
* **Rôles asymétriques :**
* **Le Chat (*Chaser* — aura/anneau rouge `#FF2A4B`) :** Doit toucher physiquement la Souris avant `0.00s`.
* **La Souris (*Evader* — aura/anneau cyan `#00E5FF`) :** Doit survivre jusqu'à la fin des `20.00s`.
 
* **Attribution des points :**
* Capture avant `0.00s` $\rightarrow$ **+1 point pour le Chat** (le temps de capture est enregistré).
* Timer à `0.00s` sans capture $\rightarrow$ **+1 point pour la Souris**.


* **Rotation & Victoire :** Inversion automatique des rôles à chaque manche. Le premier joueur à **3 points** remporte le match.
* **Départ :** Compte à rebours de `3 - 2 - 1 - CHASE !` avec les deux joueurs placés aux coins opposés de l'arène (`(-5, -5)` et `(+5, +5)`).



---

## 2. Caméra & Rendu 3D (Three.js)

* **Caméra unique 3D Isométrique Dynamique :**
* Angle de vue en plongée (3/4 en hauteur, ~40° d'inclinaison).
* **Cadrage dynamique :** La caméra suit en douceur (`lerp`) le point milieu entre les deux joueurs et ajuste sa distance (zoom avant/arrière) en fonction de l'écart entre le Chat et la Souris pour que les deux combattants restent toujours lisibles à l'écran.


* **Arène procédurale (Primitives Three.js) :**
* Sol carré de `14m × 14m` avec grille visuelle et 4 murs d'enceinte.
* Obstacles générés par code (sans modèles `.glb` externes) avec des boîtes de collision (*colliders*) exactes :
1. **Blocs moyens (`Vault Box`) :** Hauteur `1.1m`.
2. **Barres basses (`Low Bar`) :** Barre horizontale suspendue à `0.85m` du sol.
3. **Murs inclinés (`Wall Run Wall`) :** Hauteur `2.4m`, longueur `3.5m`.
4. **Portique / Barre haute (`Swing Bar`) :** Barre suspendue à `2.3m` au-dessus d'un couloir central.





---

## 3. Mapping Exact des Animations (`.fbx`) & Machine à États

Le système doit charger les fichiers `.fbx` suivants et piloter les transitions via `THREE.AnimationMixer` :

| État / Action Gameplay | Fichier `.fbx` Exact | Déclencheur & Comportement |
| --- | --- | --- |
| **Attente (Décompte)** | `Crouched To Sprinting.fbx` *(ou Idle)* | Joué pendant le compte à rebours `3 - 2 - 1` avant le `GO !`. |
| **Course normale** | `Running.fbx` | Déplacement standard au stick / clavier. |
| **Sprint (Accélération)** | `Sprint.fbx` | Activé automatiquement après `0.8s` de course en ligne droite ou via le bouton Sprint. |
| **Virage serré (180°)** | `Running Turn 180.fbx` *(ou `Running To Turn.fbx`)* | Déclenché quand le joueur inverse brusquement sa direction (`angle > 135°`) à pleine vitesse. |
| **Regard arrière (Souris)** | `Look Behind Run.fbx` | Joué automatiquement par la **Souris** quand elle court et que le **Chat** entre dans un rayon de `2.5m` derrière elle (feedback visuel de tension). |
| **Saut simple** | `Jump.fbx` | Saut standard en espace libre. |
| **Franchissement de bloc** | `Vault Over Box.fbx` *(ou `Jump Over.fbx`)* | Déclenché automatiquement si le joueur appuie sur **Saut** à moins de `1.2m` devant un **Bloc moyen (`Vault Box`)**. |
| **Glissade (Barre basse)** | `Running Slide.fbx` | Déclenché via le bouton **Glissade/Esquive** : réduit la hauteur du *collider* du personnage pendant `0.7s` pour passer sous les **Barres basses (`Low Bar`)**. |
| **Course murale** | `Wall Run.fbx` | Déclenché si le joueur saute en longeant un **Mur incliné (`Wall Run Wall`)** avec un angle ras (`< 35°`), lui donnant un boost de vitesse latéral. |
| **Balancement (Barre haute)** | `Jump To Hang.fbx` $\rightarrow$ `Rope Swinging.fbx` $\rightarrow$ `Swing To Land.fbx` | Si le joueur saute sous le **Portique central**, il s'accroche, se balance et est propulsé vers l'avant à l'atterrissage. |
| **Fente de Capture (*Tag Lunge*)** | `Push.fbx` *(ou `Grab And Slam.fbx`)* | **Exclusif au Chat :** Déclenche un court *dash* vers l'avant (`1.5m`) avec une *hitbox* de capture élargie. |
| **Trébuchement (Pénalité)** | `Jogging Stumble.fbx` | Joué si le Chat rate son *Tag Lunge* dans le vide (`cooldown` de `1.2s`) ou si un joueur percute un obstacle de face sans sauter ni glisser. |
| **Roulade de réception** | `Quick Roll To Run.fbx` | Transition fluide après un saut depuis un mur haut (`Jumping Down.fbx`). |
| **Défaite / Capture** | `Fall Flat.fbx` | Joué par la Souris au moment exact où elle est touchée (avec un *Freeze Frame* de `0.4s`). |

---

## 4. Passifs des Personnages (Équilibrage)

* **Nova (Taekwondo) :** Vitesse de `Sprint.fbx` augmentée de **+8 %** et transition plus rapide sur `Vault Over Box.fbx`.
* **Zumbi (Capoeira) :** `Running Slide.fbx` **+20 % plus longue** et aucune perte de vitesse lors des `Running Turn 180.fbx`.
* **Jin-Soo (Drunken Fist) :** *Hurtbox* réduite pendant `Running Slide.fbx` et `Jogging Stumble.fbx` (peut esquiver un *Tag Lunge* in extremis).

---

## 5. HUD & Retours Visuels (UI)

* **Haut centre :** Chronomètre géant `20.00` (passe en rouge pulsant sous `5.00s`) encadré par les pastilles de score (`● ● ○` vs `● ○ ○`).
* **Sol (UI Diégétique) :**
* Cercle rouge sous le Chat avec cône de portée du *Tag Lunge*.
* Cercle cyan sous la Souris.


* **Fin de manche (3s) :** Bannière centrale *"ATTRAPÉ EN XX.XXs !"* ou *"ÉCHAPPÉ ! (20.00s)"* + annonce *"INVERSION DES RÔLES"*.

---

**Instruction à ajouter tout en bas quand tu colles ce document à Claude :**

> *"Génère d'abord l'architecture modulaire des fichiers (`ChaseTagArena.ts`, `ChaseTagController.ts`, `ChaseTagHUD.tsx` / HTML) en t'assurant que toutes les animations `.fbx` de la liste soient chargées via `FBXLoader`, mises en cache dans un dictionnaire global d'animations, et jouées avec un `crossFadeTo(0.15)` fluide sans déplacement parasite de racine (`root motion` verrouillé sur l'axe X/Z)."*

