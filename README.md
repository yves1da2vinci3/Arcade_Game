# Arcade Party

Party games en local : TV = console, téléphones = manettes (même Wi‑Fi). L'hôte choisit le mode au salon.

| Jeu | Fonctionnement | Cahier des charges |
| --- | --- | --- |
| **Boxe Royale** | [`docs/boxe.md`](docs/boxe.md) | [`docs/cahier_de_charges.md`](docs/cahier_de_charges.md) |
| **Quiz Éclair** | — | [`docs/cahier_de_charges_quiz.md`](docs/cahier_de_charges_quiz.md) |
| **Dodgeball Royale** | [`docs/dodgeball.md`](docs/dodgeball.md) | [`docs/cahier_de_charges_dodgeball.md`](docs/cahier_de_charges_dodgeball.md), ajouts [`../docs/cahier_de_charges_dodgeball_ajouts.md`](../docs/cahier_de_charges_dodgeball_ajouts.md) |
| **Chat & Souris** | [`docs/chat-souris.md`](docs/chat-souris.md) | [`docs/cahier_de_charges_chase.md`](docs/cahier_de_charges_chase.md) |
| **Le Relais des Lanternes** | [`docs/relais.md`](docs/relais.md) | — |
| **Jeux de cartes** (Card Rush, 8 Américain, Kem's) | [`docs/cartes.md`](docs/cartes.md) | [`docs/cahier_de_charges_cartes.md`](docs/cahier_de_charges_cartes.md) |

Aussi : [salon et chargement](docs/salon.md), [modèles 3D](docs/modeles-3d.md), [son](docs/son.md).

<p align="center">
  <img src="docs/images/ring.jpg" alt="Mêlée sur le ring" width="900">
</p>

<p align="center">
  <img src="docs/images/select.jpg" alt="Choix du boxeur" width="440">
  <img src="docs/images/entree.jpg" alt="Entrée des boxeurs sur le ring" width="440">
</p>

<p align="center">
  <img src="docs/images/manette.jpg" alt="Manette sur le téléphone" width="720">
</p>

## Lancer

```bash
npm install
npm run dev      # développement
npm start        # build de production + serveur, même principe
```

1. Sur le PC branché à la TV, ouvrir http://localhost:5173/tv en plein écran. La console crée une salle et affiche son code et un QR code. L'adresse du QR code est l'IP du PC sur le Wi-Fi.
2. Sur chaque téléphone, sur le même Wi-Fi : scanner le QR code (ou ouvrir `/play` et saisir le code), puis choisir un pseudo et une couleur, puis appuyer sur **Prêt**.
3. Le premier téléphone arrivé est l'hôte. Il lance la partie depuis son téléphone. Seul, il ajoute un ou plusieurs bots (Facile / Normal / Fort).

**Tester sur un seul PC.** Ouvrir `/tv` dans une fenêtre, puis `/play?room=<code>` dans une **autre fenêtre** : un onglet caché met le rendu en pause. Un joueur seul ajoute un bot depuis le salon de sa manette.
En développement, le bouton « Simuler état » de la manette force Normal / Étourdi / Danger / K.O. Il n'apparaît pas dans le build de production.
Chaque onglet `/play` est un joueur différent.

| Route | Rôle |
| --- | --- |
| `/` | Accueil : ouvrir la console ou rejoindre |
| `/tv` | Console (TV) : salon, choix du boxeur, tutoriel, ring 3D, podium |
| `/play?room=1234` | Manette (téléphone) : rejoindre, prêt, choix, tutoriel, commandes, podium |
| `/dev/train`, `/dev/dodge`, `/dev/chase`, `/dev/relais`, `/dev/table` | Une partie sans salle ni téléphone (développement uniquement) |
| `/dev/model`, `/dev/arena`, `/dev/cartes` | Poses des persos, salon et choix de l'arène, sujets des cartes de jeu (développement uniquement) |

## Réseau

Le serveur de salle tourne dans le même process que Vite (`server/plugin.ts`, Socket.io sur `/socket.io`). La logique de salle est dans `server/room.ts` : places, hôte, étapes, reconnexion en 30 s, relais. Elle ne dépend pas du transport. Le protocole est dans `src/net/protocol.ts`, le client dans `src/net/bus.ts`. La simulation du combat (`src/game/boxe/sim.ts`) tourne sur la console.

**Historique des salles** (`server/db.ts`, SQLite) : chaque salle (création, fin, nombre maximum de téléphones) et chaque partie (jeu, début, fin, joueurs, bots, finie ou abandonnée, gagnée par un joueur ou un bot). Aucun pseudo, code de salle ni thème libre.

- Fichier `arcade.db`, dans le dossier `DATA_DIR` (`data/` par défaut, ignoré par git).
- L'accueil affiche le nombre de salles créées et en ligne, relus toutes les 10 s sur `GET /api/stats` (`{ total, online }`).
- **Page `/admin`** : totaux, jeux, salles par jour, 200 dernières salles. Définir la variable `ADMIN_KEY` (mot de passe long ; nom d'utilisateur libre). Sans elle, la page n'existe pas.
- **Ancien total** : `npm run db:import` reprend `DATA_DIR/salles.json` dans la base. Elle peut être relancée sans rien doubler et ne touche pas au fichier.
- Node 22.13 ou plus (`node:sqlite`).
- **Coolify, à faire une fois** : ajouter un stockage permanent (« Persistent Storage ») monté sur `/app/data`, les variables `DATA_DIR=/app/data` et `ADMIN_KEY`, redéployer, puis lancer `npm run db:import` dans le terminal de l'application. Sans ce stockage, l'historique repart de zéro à chaque mise à jour.

**Liaison directe téléphone → console** (`src/net/direct.ts`, WebRTC) : le serveur de salle met les deux appareils en relation, puis les ordres passent de l'un à l'autre sans Internet quand ils sont sur le même Wi-Fi.
- Chaque ordre part par **les deux chemins** (direct et serveur), avec un numéro. La console joue le premier arrivé et ignore l'autre (`inbox.ts`) : si un chemin tombe, il n'y a rien à basculer, et aucun appui n'est perdu ni doublé. Un coup resté bloqué plus de 0,4 s dans le réseau n'est plus joué.
- Direction et garde passent sans renvoi (seul le dernier état compte), les appuis sur un canal fiable. Une liaison directe muette est refaite toute seule.
- Par défaut, aucun service tiers. La variable d'environnement `STUN_URL` (par exemple `stun:mon-serveur:3478`, plusieurs séparés par des virgules) permet la liaison directe entre réseaux différents. Certains Wi-Fi publics la bloquent : le serveur prend alors tout le trafic, comme avant.
- **Coupures** : une connexion perdue est vue en 10 s au plus (ping de 5 s) et reprise dès le réveil du téléphone ou le retour du réseau. Le même onglet reprend sa place même si le serveur croit encore l'ancienne connexion vivante ; un deuxième onglet est un nouveau joueur. Un coup fait pendant une coupure attend 0,25 s, puis est abandonné, et la manette affiche « Réseau : appui perdu ».
- **Pastille** (`LinkDot`) : aller-retour jusqu'à la console, sur la manette et près du nom à la TV. Verte jusqu'à 60 ms, orange jusqu'à 130 ms, rouge au-delà.

## Quiz à thème libre

- Variable `ANTHROPIC_API_KEY` sur le serveur (Coolify, ou `.env` en local), et **recherche web activée** dans la console Anthropic.
- Coût : environ 7 à 9 centimes de dollar par quiz (recherches web et modèle). Attente : 60 à 90 s avant la partie.
- Les questions déjà posées sont gardées dans `DATA_DIR/questions.json` (même stockage permanent que ci-dessus).

## Commandes

```bash
npm run build        # typage puis build de production
npm run check:room   # scénarios de la salle : pairing, solo, rejouer, reconnexion, libération à 30 s, relais des boutons, liaison directe, appuis en double
npm run check:quiz   # packs du quiz (300 par thème, doublons), aucune répétition dans un salon, thème libre avec une API simulée
npm run check:kits   # coups et combos des 9 boxeurs : portée, endurance, recharges, suites garanties, garde, saisie, contres, cordes, bots, frames
npm run check:arms   # bras dans le corps : échoue pour Lotus au-delà de 1,5 cm, liste les autres persos
npm run check:motion # fluidité des coups de pied et des combos (vrais modèles, sans navigateur) : coupures, membres qui sautent, tête, corps loin de sa place, appuis entre deux coups
npm run check:relais # règles, niveaux et bots du Relais des Lanternes
npm run check:cartes # règles, options et bots des trois jeux de cartes
```

Les commandes `npm run build:<nom>` refont les modèles et les animations : [`docs/modeles-3d.md`](docs/modeles-3d.md).

## Structure

Un dossier par jeu (`boxe/`, `quiz/`, `dodge/`, `chase/`, `relais/`, `cartes/`), et `commun/` pour ce que plusieurs jeux partagent.

- `server/` : serveur de salle. Logique (`room.ts`), branchement Socket.io dans Vite (`plugin.ts`), historique des salles (`db.ts`), page admin (`admin.ts`), thème libre du quiz (`quiz-gen.ts`) et questions déjà posées (`asked.ts`).
- `src/net/` : protocole (`protocol.ts`), client réseau (`bus.ts`), liaison directe (`direct.ts`), tri des ordres reçus (`inbox.ts`).
- `src/game/<jeu>/` : règles et simulation, sans affichage. À la racine, ce qui est commun : liste des jeux (`games.ts`), joueurs et bots (`config.ts`), choix d'arène (`arenaCatalog.ts`), petits calculs (`math.ts`).
- `src/three/<jeu>/` : scènes 3D. `boxe/boxer/` anime les boxeurs ; `commun/` a les outils de décor (`kit.ts`, `paint.ts`, `scenery.tsx`, `japan.ts`), les mains (`doigts.ts`, `tenue.ts`) et le rideau de chargement (`WarmUp.tsx`).
- `src/screens/tv/<jeu>/` et `src/screens/mobile/<jeu>/` : écrans de la TV (calque 1920×1080) et du téléphone (paysage, multi-touch, vibrations). `commun/` a l'en-tête, le choix du perso, le tutoriel express et le podium ; `mobile/salon/`, les réglages du salon.
- `src/screens/dev/` : pages d'essai, absentes du build de production.
- `src/audio/` : moteur WebAudio, effets sonores, musique, voix.
- `scripts/` : tests (`check-*.ts`, lancés par `check.mjs`), construction des modèles, des animations et des voix.
