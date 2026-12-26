# Arcade Party

Party games en local : TV = console, téléphones = manettes (même Wi‑Fi). L'hôte choisit le mode au salon.

| Mode | Cahier |
| --- | --- |
| **Boxe Royale** | [`docs/cahier_de_charges.md`](docs/cahier_de_charges.md) |
| **Quiz Éclair** | [`docs/cahier_de_charges_quiz.md`](docs/cahier_de_charges_quiz.md) |
| **Dodgeball Royale** | [`docs/cahier_de_charges_dodgeball.md`](docs/cahier_de_charges_dodgeball.md), ajouts [`../docs/cahier_de_charges_dodgeball_ajouts.md`](../docs/cahier_de_charges_dodgeball_ajouts.md) |
| **Chat & Souris** | [`docs/cahier_de_charges_chase.md`](docs/cahier_de_charges_chase.md) |
| **Le Relais des Lanternes** | section « Le Relais des Lanternes » ci-dessous |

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

Pour tester sur un seul PC : un onglet `/tv`, et un ou plusieurs onglets `/play?room=<code>`. Chaque onglet est un joueur différent.

| Route | Rôle |
| --- | --- |
| `/` | Accueil : ouvrir la console ou rejoindre |
| `/tv` | Console (TV) : salon, choix du boxeur, tutoriel, ring 3D, podium |
| `/play?room=1234` | Manette (téléphone) : rejoindre, prêt, choix, tutoriel, commandes, podium |
| `/dev/model` | Galerie des poses (développement uniquement) |
| `/dev/cartes` | Sujets des cartes de jeu, fond transparent (développement uniquement) |

### Chargement

- **TV** : à l'ouverture de `/tv`, l'écran « Chargement de la soirée » (`TvBoot`, `src/screens/tv/preload.ts`) charge le code des écrans des 5 jeux, et avec lui tous les modèles 3D (`useGLTF.preload` en tête des modules), les images et les voix. La salle s'ouvre en même temps ; le salon s'affiche à la fin (au plus tard après 25 s). Aucun perso n'apparaît plus en blocs (modèle de repli tant que son glb charge).
- **Téléphones** : au salon, les persos du jeu en cours chargent en fond (`usePadPreload`), avec un fin trait de progression au-dessus des boutons. Un seul jeu à la fois. Chez l'hôte, le chargement attend 1,2 s sur le même jeu, ou l'ouverture de sa fiche : balayer le carrousel ne charge donc rien.
- **Rideau « Préparation de l'arène »** (`ArenaCurtain`, `src/three/WarmUp.tsx`) : au début de chaque partie de Boxe Royale, Dodgeball et Chat & Souris, il cache la scène le temps de compiler ses shaders (`compileAsync`) et de rendre quelques images, puis s'ouvre. La simulation n'avance qu'à ce moment (`WarmGate`) : entrées, plan large et décompte ne sont jamais coupés par un gel.

### Réseau

Le serveur de salle tourne dans le même process que Vite (`server/plugin.ts`, Socket.io sur `/socket.io`). La logique de salle est dans `server/room.ts` : places, hôte, étapes, reconnexion en 30 s, relais. Elle ne dépend pas du transport. Le protocole est dans `src/net/protocol.ts`, le client dans `src/net/bus.ts`. La simulation du combat (`src/game/sim.ts`) tourne sur la console.

**Compteur de salles** (`server/stats.ts`) : l'accueil affiche le nombre de salles créées depuis le début et le nombre de salles en ligne, relus toutes les 10 s sur `GET /api/stats` (`{ total, online }`, ni code de salle ni pseudo).
- Créées : une de plus à chaque nouvelle salle. Recharger la TV reprend la même salle et ne compte pas.
- En ligne : salles dont la TV est connectée à cet instant.
- Le total est gardé dans `salles.json`, dans le dossier `DATA_DIR` (`data/` par défaut, ignoré par git). Un fichier abîmé est mis de côté et le total repart de zéro.
- **Coolify, à faire une fois** : dans l'application, ajouter un stockage permanent (« Persistent Storage ») monté sur `/app/data`, ajouter la variable d'environnement `DATA_DIR=/app/data`, puis redéployer. Sans ce stockage, le total repart de zéro à chaque mise à jour.

**Liaison directe téléphone → console** (`src/net/direct.ts`, WebRTC) : le serveur de salle met les deux appareils en relation, puis les ordres passent de l'un à l'autre sans Internet quand ils sont sur le même Wi-Fi.
- Chaque ordre part par **les deux chemins** (direct et serveur), avec un numéro. La console joue le premier arrivé et ignore l'autre (`inbox.ts`) : si un chemin tombe, il n'y a rien à basculer, et aucun appui n'est perdu ni doublé. Un coup resté bloqué plus de 0,4 s dans le réseau n'est plus joué.
- Direction et garde passent sans renvoi (seul le dernier état compte), les appuis sur un canal fiable. Une liaison directe muette est refaite toute seule.
- Par défaut, aucun service tiers. La variable d'environnement `STUN_URL` (par exemple `stun:mon-serveur:3478`, plusieurs séparés par des virgules) permet la liaison directe entre réseaux différents. Certains Wi-Fi publics la bloquent : le serveur prend alors tout le trafic, comme avant.
- **Coupures** : une connexion perdue est vue en 10 s au plus (ping de 5 s) et reprise dès le réveil du téléphone ou le retour du réseau. Le même onglet reprend sa place même si le serveur croit encore l'ancienne connexion vivante ; un deuxième onglet est un nouveau joueur. Un coup fait pendant une coupure attend 0,25 s, puis est abandonné, et la manette affiche « Réseau : appui perdu ».
- **Pastille** (`LinkDot`) : aller-retour jusqu'à la console, sur la manette et près du nom à la TV. Verte jusqu'à 60 ms, orange jusqu'à 130 ms, rouge au-delà.

```bash
npm run check:room   # scénarios de la salle : pairing, solo, rejouer, reconnexion, libération à 30 s, relais des boutons, liaison directe, appuis en double
npm run check:kits   # coups et combos des 9 boxeurs : portée, endurance, recharges, suites garanties, garde, saisie, contres, cordes, bots, frames
npm run check:arms   # bras dans le corps : échoue pour Lotus au-delà de 1,5 cm, liste les autres persos
npm run check:motion # fluidité des coups de pied et des combos (vrais modèles, sans navigateur) : coupures, membres qui sautent, tête, corps loin de sa place, appuis entre deux coups
```

## Boxeurs

| Boxeur | Style | Force / Vitesse | Spéciale | Bonus |
| --- | --- | --- | --- | --- |
| Titan | Boxe anglaise | 95 / 55 | Coup de Tonnerre | recul des coups ×1,3 |
| Nova | Taekwondo | 70 / 92 | Pas de Comète | esquive rechargée en 1 s |
| Flash | Kickboxing | 65 / 96 | Rafale Éclair | endurance régénérée ×1,35 |
| Kobra | Muay-thaï | 82 / 78 | Fureur du Cobra | garde 88 % + riposte +30 % juste après un blocage ou une esquive |
| Ken (Kai) | Karaté full contact (Kyokushin) | 82 / 80 | Ichigeki | garde de fer : bloque 85 % des dégâts |
| Koffi (`mantis`) | Mante religieuse (Tang Lang Quan) | 75 / 98 | Rafale de la mante | parade au bon moment ; riposte : +35 % au coup qui suit une esquive ou une parade |
| Lotus (Mei-Lin) | Kung-fu & Aïkido | 70 / 90 | Rafale du Dragon Blanc | mains collantes : garde levée au bon moment = coup dévié + riposte, coup lourd = projection |
| Jin-Soo | Zui Quan (boxe de l'homme ivre) | 76 / 88 | Les Huit Immortels | ivresse : penché en arrière, esquive les coups hauts ; contre et riposte +20 % |
| Zumbi | Capoeira | 72 / 88 | Roda de Fogo | esquiva : en garde, accroupi très bas, les coups hauts passent au-dessus ; riposte +15 % |

Chaque style a sa garde, ses appuis, son rebond (`src/three/boxer/styles.ts`).

**Capoeira.** Ken était capoeiriste avant de passer au karaté. Ce qui restait en réserve sert maintenant à Zumbi : garde `CAPOEIRA_STYLE` avec l'esquiva (`styles.ts`), ginga animée (`ANIMATED_STANCE`), danse `capoeiraDance` et entrée `CAPOEIRA_ENTRANCE` en repli (`showClips.ts`), spéciale sonore `CAPOEIRA_SPECIAL` (`sfx.ts`), clips `clips/capoeira.ts` (base de ses clips de repli). Le kit `CAPOEIRA_KIT` (`kits.ts`) reste en réserve.

### Coups et combos

Chaque boxeur a son propre kit de coups (`src/game/kits.ts`), selon son art martial. La manette a 5 boutons d'attaque :

- **GAUCHE** et **DROITE** : les deux coups de base du boxeur ;
- **2 techniques**, à recharge courte (2,2 à 4 s) ;
- **1 spéciale**, à recharge longue (8 s, à moitié chargée au début de chaque manche). Secouer le téléphone la lance aussi.

| Boxeur | GAUCHE | DROITE | Technique 1 | Technique 2 | Combos (G / D) |
| --- | --- | --- | --- | --- | --- |
| Titan | Jab | Direct | Crochet au corps (vide l'endurance) | Uppercut | Le Marteau G G D · Un-Deux-Trois G D G · Démolisseur D G D |
| Nova | Jab | Direct | Latéral (repousse loin) | Coup de pied volant (élan de 1,6 m, brise la garde, fait tomber) | Éventail G G D (fin : circulaire) · La Toupie G D D (fin : coup de pied sauté) · Expulsion D G D (fin : double coup de pied, deux touches, repousse loin) |
| Flash | Jab | Low kick (ralentit) | Crochet | Superman punch | Un-Deux-Low G G D · La Feinte G D G · Coup de Foudre D G D |
| Kobra | Coude montant | Coude horizontal (repousse) | Clinch du Cobra (genou, brise-garde, vide l'endurance) | Grand coup de pied du Cobra (course d'élan, repousse loin) | La Morsure Rapide G G D (teep, puis pied retourné) · Tempête de Coudes G D G (coude plongeant, puis genou volant) · Brise-Côtes D G D (genou montant, puis middle kick) |
| Ken | Seiken-zuki (jab au corps) | Gyaku-zuki | Kakato-otoshi (talon en hache : brise-garde) | Ushiro-mawashi-geri (tournant à la tête, repousse loin) | Sanbon G D D (fin : ushiro-geri, coup de pied arrière, repousse loin) · Kumite D G D (fin : crochet plongeant) · Osu G G D (kagi-zuki, puis mae-geri : pied poussé, vide l'endurance) |
| Koffi (`mantis`) | Pique rapide | Crochet poignet | Balayage tournant (jambe tendue au ras du sol : fait tomber) | Crochet descendant (bond, puis poing marteau) | Piques G G D (fin : uppercut) · Jambes G D G (fin : coup de pied latéral) · Ciseaux D G D (fin : coude croisé, repousse) |
| Lotus | Poing en chaîne | Croissant intérieur (coup de pied haut, long) | Posture du Lotus (contre : coup reçu = projection) | Fauchage du Lotus (balayage : fait tomber) | Lien Wan Kuen G G G · Porte ouverte G D G · Fleur de Lotus D G D |
| Jin-Soo | Coup de pied ivre | Coupe de vin (crochet puis backfist, deux touches) | Roulade ivre (balayage : fait tomber) | Roue de l'ivrogne (roue, deux touches, fait tomber) | La Gourde qui roule G G G (fin : chute de l'ivrogne) · Sourire de l'ivrogne G G D (fin : coup de pied plongé) · Retour de bâton D G D (fin : gourde en massue) |
| Zumbi | Martelo (fouetté rapide) | Bênção (pied poussé, repousse) | Rasteira (balayage : fait tomber) | Meia-lua de compasso (main au sol, lourd, brise la garde) | La Roda G D D (fin : armada) · Malandro D G D (fin : martelo do chão, brise la garde) · Au Tapis G G D (fin : rasteira, fait tomber) |

Koffi (`mantis`) pratique la boxe de la mante à mains nues : mains en crochet, fentes basses, postures sur une jambe. Ses coups, sa garde, ses déplacements et son esquive viennent d'un moine Shaolin filmé (`video-to-motion/output/monk_gvhmr`, usage non commercial) et sont posés par `scripts/build-mantis-cascadeur.mjs` ; données et outils dans `Mantis/cascadeur/`. Dans un combo, chaque coup commence sur la pose où le jeu coupe le précédent : si `CLIP_AT` ou la récupération d'un coup change, refaire le raccord du coup suivant. Entrée (`entrance`) : bras ouverts, balayage des crochets, posture basse, puis la garde. Victoire (`dance`) : grand cercle des mains, poing contre paume devant la poitrine, pose tenue où seul le corps respire (`danceHold`). Son modèle (corps moulant, tête nue), sa rafale, sa victoire et ses réactions aux coups viennent du Studio 3D (projet `koffi_v2`, `Mantis/studio/mantis.json`) ; relivrer depuis ce projet remettrait l'ancien style ; l'ancien Koffi à capuche reste dans le projet `koffi`. `clips/mantis.ts` ne sert que de repli quand un clip manque au modèle. Sa parade suit les règles de `mods.parry` ci-dessous ; son geste est `look.mocap.parry`, déclenché par `parryT`. Pour le reconstruire : `npm run build:mantis`. Modèle d'avant : `Mantis/mantis_before_cascadeur.glb`.

Lotus pratique un kung-fu à paumes ouvertes, en fente basse. Tous ses coups, sa garde, sa parade, ses déplacements et son esquive sont des animations capturées de son modèle (`look.moveClips`, `look.mocap`), posées par `scripts/build-lotus-cascadeur.mjs` ; données et outils dans `Lotus/cascadeur/`. Comme pour Koffi, chaque coup d'un combo commence sur la pose où le jeu coupe le précédent : si `CLIP_AT` ou la récupération d'un coup change, refaire le raccord du coup suivant. Les clips de poses de `clips/lotus.ts` (repris d'autres styles, recalés sur les impacts de la mocap par `retime`) ne servent que pendant le chargement ; ses anciens clips de `clips/wingchun.ts` restent en réserve. Le poing en chaîne (GAUCHE) est rapide et haut. Le croissant intérieur (DROITE) balaie à hauteur de tête, de loin. Ses trois combos finissent chacun autrement :
- Lien Wan Kuen (G G G) : la paume du dragon (poussée à deux mains) repousse très loin ;
- Porte ouverte (G D G) : le coude plongeant brise la garde, puis le direct au corps vide l'endurance ;
- Fleur de Lotus (D G D) : le double coup de pied sauté met au sol (seul le second pied compte, pour garder la majoration).

Posture du Lotus (T1 : sur une jambe, main avant haute, posture tenue, puis riposte de la paume droite, `MoveDef.counter`) : pendant les premiers 55 % de la posture, un coup reçu (hors balayage et spéciale) est dévié puis retourné en projection, même léger. L'attaquant tombe et prend 8 dégâts. Lotus enchaîne alors aussitôt la riposte de son clip. Sans attaque, la posture finit par cette riposte.

La parade (mains collantes de Lotus, paume de Koffi ; `mods.parry`, `parry()` dans `sim.ts`) :
- un coup reçu dans les 0,4 s qui suivent la levée de la garde est dévié : aucun dégât, l'attaquant est sonné 0,35 s et la fenêtre de riposte de Lotus s'ouvre ;
- si ce coup est lourd (hors spéciale), l'attaquant est projeté au sol et prend 8 dégâts ;
- un balayage passe toujours ; une garde tenue plus longtemps bloque normalement (85 %).

La spéciale enchaîne huit poings (Combo Punch) ; le dernier, lourd, fait tomber (`MoveHit.down`, option `downLast` de `move()`).

Zumbi (capoeira) ne frappe qu'au pied. Tous ses coups sont joués par la mocap Mixamo de son modèle (`look.moveClips`, voir plus bas) ; les clips de poses de `clips/zumbi.ts` (repris de `clips/capoeira.ts` et du taekwondo, recalés sur les impacts de la mocap par `retime`) ne servent que pendant le chargement. Sa spéciale, la Roda de Fogo, enchaîne en 3,2 s une roue vers l'adversaire (aú, une touche par jambe), une armada, puis une meia-lua de compasso arrière qui fait tomber. Les trois premières touches ne repoussent presque pas, et Zumbi se tient à la portée réelle de son pied (`MoveDef.close: 1.15`) : les quatre pieds arrivent sur l'adversaire. Le coup est suivi (`MoveDef.track`, `sim.ts`) : jusqu'à la dernière touche, Zumbi reste tourné vers l'adversaire le plus proche. Lancé à portée, il le poursuit dès le début de la roue (`MoveDef.chase`, réservé à ce coup), même si l'adversaire marche. Seul un dash permet d'esquiver ; lancée de trop loin, la spéciale reste dans le vide.

Esquiva (`mods.lowGuard`, `sim.ts`) : quand la garde est tenue depuis 0,15 s au moins (`LOW_GUARD_DOWN`), Zumbi est accroupi très bas. Les coups hauts (hauteur ≥ 1,3, hors balayage et spéciale) passent au-dessus de lui, comme l'esquive passive de Jin-Soo : aucun dégât, la riposte s'ouvre et la manette affiche « Esquivé ! ». Les coups bas et moyens sont bloqués normalement.

Nova (taekwondo) frappe des poings avec ses coups de base et finit ses combos au pied. Tous ses coups sont joués par la mocap Mixamo de son modèle (`look.moveClips`, voir plus bas) ; les clips de poses de `clips/nova.ts` (repris de la boxe, du taekwondo et de Jin-Soo, recalés sur les impacts de la mocap par `retime`) ne servent que pendant le chargement. Sa spéciale, le Pas de Comète, est le Hurricane Kick : un tourbillon aérien qui avance, quatre touches, la dernière repousse. Sa suite Expulsion finit sur un double coup de pied de taekwondo (deux touches, la seconde repousse loin) : son T1, le latéral, n'y est plus rejoué.

Ken (Kyokushin) : striker lourd, posture basse. Tous ses coups sont joués par des animations de son modèle (`look.moveClips`, voir plus bas) : mocap Mixamo, et crochet, coup de pied marteau, coup de pied arrière et pied poussé repris du mannequin Unreal. Aucun de ses coups ne rejoue une animation de Nova, et ses suites ne rejouent pas ses techniques T1 et T2. Les clips de `clips/ken.ts` (ses anciens clips de karaté de `clips/karate.ts`, recalés par `retime`) ne servent que pendant le chargement. Sa spéciale, Ichigeki, est un coup de pied en vélo : il s'élance, pédale deux fois en l'air et retombe en garde. Quatre touches, la dernière met au tapis.

Jin-Soo (Zui Quan) : tous ses coups sont joués par des animations de son modèle (`look.moveClips`, voir plus bas) : mocap Mixamo, un backfist repris d'un autre squelette, et des gestes faits main. Les clips de poses de `clips/jinsoo.ts` (ses anciens clips de `clips/drunken.ts`, recalés sur les impacts par `retime`) ne servent que pendant le chargement. Poings et pieds alternent : GAUCHE donne un coup de pied, DROITE la Coupe de vin, un crochet suivi du revers du même poing (deux touches).

Dans les suites G G G et G G D, le coup du milieu est le crochet seul (`crochet`), pour garder trois touches en trois appuis. « Retour de bâton » (D G D) s'ouvre sur la Coupe de vin et fait donc quatre touches. Le coup final d'une suite garde au moins l'atténuation d'une suite de trois touches (×0,8, `sim.ts`), donc sa majoration tient.

« La Gourde qui roule » finit sur la chute de l'ivrogne, faite main : il bascule en arrière, une main au sol, et le pied part du sol. Le coup de pied plongé (Drop Kick) finit « Sourire de l'ivrogne ». Le piège annule vers le genou volant, qui fait tomber.

Sa spéciale, les Huit Immortels, s'ouvre sur une gorgée à la gourde (sans touche). Elle enchaîne ensuite quatre coups de gourde tenue comme une massue, puis le coup de pied plongé qui fait tomber. Elle est suivie (`MoveDef.track`, comme la Roda de Fogo de Zumbi). Mécaniques de l'ivresse (`sim.ts`) :
- **tangage** (`mods.sway`) : le buste tangue sur une période de 2,6 s (`Fighter.swayT`, `swayLean`). Le rendu lit la même horloge, donc ce qu'on voit est ce que la sim compte. Par-dessus l'idle ivre capturé, ce penché est ajouté au buste après l'animation (`BoxerRig.sway`, `GltfBoxer`) ;
- **esquive passive** : au repos, sans garde, penché en arrière (un tiers du temps environ), les coups hauts (hauteur ≥ 1,3, hors balayage et spéciale) passent dans le vide. La riposte s'ouvre, et la manette affiche « Esquivé ! » ;
- **marche titubante** : la vitesse oscille entre 0,8× et 1,2× ;
- **contre** (`mods.counterHit`) : +20 %, en plus des 15 % communs, sur un adversaire en plein démarrage de coup (mot « CONTRE ! ») ;
- **piège de l'ivrogne** (`mods.trap`) : si GAUCHE touche, DROITE pressé entre 60 et 85 % du coup l'annule vers le coup de pied plongé, qui fait alors tomber (coup `piege` du kit). Pressé plus tôt, l'appui attend dans le tampon que la fenêtre s'ouvre. Aucun combo ne commence par G D, et un combo qui continue par DROITE passe avant le piège (le pied ivre au milieu de « Retour de bâton »). En fin de combo, le coup de pied plongé ne fait pas tomber.

### Frames

Chaque coup a ses temps propres, en images à 60 par seconde, dans `src/game/kits.ts` : `f: [démarrage, récupération, avance si touché, avance si bloqué]`. Une avance négative veut dire que l'attaquant est libre après sa cible, donc punissable. L'entraînement affiche ces valeurs pour le dernier coup.

| Coup | Démarrage | Avance si bloqué |
| --- | --- | --- |
| Rapide | 5 à 9 | −1 à −3 |
| Moyen | 10 à 16 | −2 à −8 |
| Lourd | 14 à 32 | −10 à −16 |
| Spéciale | variable | −18 ou pire |

- **Dans le vide** : récupération allongée de 35 % (50 % pour un lourd), suite coupée, appuis mémorisés effacés (`WHIFF`).
- **Marteler** le même coup de base hors combo : dès le troisième, 3 images de démarrage en plus et une endurance × 1,5 (`MASH`).
- **Appuis mémorisés** : la suite d'un combo attend son tour si le coup touche ; sinon un seul appui, gardé 0,12 s.
- `clipP` cale l'animation sur ces temps : l'image d'impact du clip (`CLIP_AT`) tombe toujours sur l'image de la touche.
- Les bots punissent un coup raté ou bloqué selon leur niveau (`BOT_LEVELS.punish`).

### Combos

Un combo est une suite de 3 appuis GAUCHE / DROITE. Chaque appui joue un coup différent (la suite « D G D » de Titan : direct, crochet, uppercut). Règles (`src/game/sim.ts`) :

- un coup non bloqué sonne la cible le temps que le coup suivant de la suite arrive : elle ne peut ni frapper, ni se mettre en garde, ni esquiver ;
- seuls les coups d'une même suite sont garantis. Une nouvelle suite relâche la cible : marteler le premier coup ne l'enferme pas. Elle a le temps du démarrage du coup pour se défendre, et une garde tenue pendant qu'elle est sonnée bloque le coup suivant ;
- un coup bloqué ne sonne pas : la cible peut riposter, et le compteur repart à zéro. La cible recule un peu. Elle est figée un court instant, puis chacun repart selon l'avance du coup s'il est bloqué. La suite de l'attaquant est coupée : un coup lourd bloqué laisse une vraie fenêtre de riposte ;
- le compteur de coups et les dégâts cumulés s'affichent sous la carte du joueur, et le nom du combo au coup final ;
- le coup final d'une suite complète fait ×1,6 de dégâts et un gros recul ; les touches d'un même combo perdent 10 % de dégâts chacune (plancher 60 %) ;
- après un coup final, 4 coups ou 8 touches, la cible est repoussée et intouchable 0,5 s (pas de combo infini).

Les bots ont des réflexes, réglés par niveau dans `BOT_LEVELS` (`config.ts`) :
- `react` : leur délai de réaction ;
- `escape` : leur chance de se dégager d'une pression ;
- `grab`, `tech`, `perfect` : leurs chances de saisir un adversaire qui reste en garde, de se dégager d'une saisie, de réussir une garde parfaite.

Ils se mettent en garde quand un coup part à portée. Touchés, ils tiennent la garde ou prévoient une esquive. Après un blocage, ils ripostent avec leur coup de base le plus rapide, puis poursuivent un combo. Un perso aux coups de base lents esquive plutôt que de riposter.

`CLIP_AT` (`kits.ts`) donne l'instant d'impact de chaque clip : la simulation compte la touche à cet instant.

Plusieurs joueurs peuvent prendre le même boxeur : l'anneau au sol et l'étiquette gardent la couleur du joueur.
Les modèles 3D (`src/three/boxer/`) servent à la fois au ring et aux portraits des écrans de sélection.

### Règles du duel

Le cœur du combat est un triangle : **le coup bat la saisie, la saisie bat la garde, la garde bat le coup**. Tous les réglages sont dans `RULES` (`src/game/config.ts`).

| Action | Comment | Effet |
| --- | --- | --- |
| Saisie (`RULES.grab`) | Bouton **SAISIE**, à portée de bras (1,35 m) | Démarrage 0,12 s. Prend un adversaire en garde, au repos ou en fin de coup raté, et le projette en body slam : 14 dégâts, au tapis. Le lanceur la charge sur l'épaule, pivote et l'écrase au sol derrière lui (projection à 0,75 s, fin à 1,25 s). Le joystick oriente le lanceur pendant la prise. Un coup reçu pendant le démarrage l'annule ; ratée, 0,4 s à découvert |
| Dégagement | SAISIE dans les 0,25 s quand on est saisi | Les deux sont repoussés, aucun dégât |
| Garde parfaite (`RULES.perfect`) | Garde levée 0,15 s au plus avant le coup, relâchée depuis 0,3 s au moins | Aucun dégât, endurance rendue, attaquant figé 0,3 s, riposte |
| Esquive parfaite | Un coup traverse l'esquive | Moitié de la recharge rendue, riposte, court ralenti en duel |
| Riposte (`RULES.riposte`) | Frapper dans les 0,5 s qui suivent | +15 % pour tous ; un bonus de boxeur supérieur l'emporte |
| Contre, punition (`RULES.counter`) | Toucher pendant le démarrage d'un coup, ou pendant la fin d'un coup raté | « CONTRE ! » : +15 %, 0,15 s de plus sonné. « PUNI ! » : 0,1 s de plus sonné |
| Pas de côté | Marcher de côté | Les coups droits ne touchent qu'à 30° de chaque côté, les circulaires à 60° (`MoveDef.arc`) |
| Relevé rapide (`RULES.quickRise`) | Lever la garde en touchant le sol | Debout en 0,55 s au lieu de 0,9 s |
| Cordes (`RULES.rope`) | Pousser fort un adversaire au bord du ring | Il s'enfonce dans les cordes et revient sonné 0,55 s : un coup de plus, une seule fois par combo |

Impact :
- chaque touche fige seulement l'attaquant et la cible (`Fighter.freeze`, de 0,04 à 0,16 s selon le coup) ; l'arrêt général est réservé au K.O. ;
- le lancement d'une spéciale arrête le combat 0,45 s à deux boxeurs, 0,2 s au-delà (`RULES.superStop`) : la salle s'éteint, la caméra fond sur le lanceur et sa réplique joue une fois. L'adversaire peut encore réagir ensuite ;
- la réaction de la cible dépend de la zone touchée : tête, corps, jambe, ou gros choc (`Fighter.hitZone`).

À la TV, la caméra cadre les boxeurs debout et se rapproche quand ils sont proches (`frameFight`, `Arena.tsx`). Elle ne tourne jamais autour du ring, sinon le joystick ne correspondrait plus. À deux boxeurs, l'écran passe en duel : deux grandes barres face à face, chrono au centre.

### Arènes de Boxe Royale

L'hôte choisit l'arène au salon, sur son téléphone (`boxe:settings`, réglage `RoomView.boxe`). Avec **Aléatoire** (par défaut), elle change à chaque partie, sans jamais se répéter deux fois de suite (`pickBoxeArena`). L'entraînement utilise la même arène. Seul le décor change : le ring garde ses dimensions, ses cordes et ses règles.

| Arène | Décor | Animé |
| --- | --- | --- |
| Les Cascades (`cascades`) | Ring turquoise sur un piton de pierre, deux falaises, pont de pierre, pont suspendu, tribunes de bois sous des toiles | Chutes d'eau, rivière, embruns, arc-en-ciel, fanions |
| Temple de la Lune (`temple`) | Estrade de bois sculpté, cour dallée, galeries, pagode, pavillon, torii, lions de pierre, pleine lune | Feu de trois braseros, pétales, lanternes |
| Toit de Tokyo (`tokyo`) | Ring à tubes cyan et magenta, gradins, terrasses vitrées, portique et cube vidéo, tours allumées | Écrans géants, faisceaux, drones, guirlandes |
| Station fantôme (`metro`) | Ring d'acier grillagé, arcade de brique, quais, voie, deux rames, charpente rivetée | Étincelles, fumée, poussière, faisceaux |
| Salle néon (`neon`) | La salle d'origine | Néons, public |

- **Fiches et tirage** : `src/game/arenas.ts`. Vignettes dans `public/boxe/arenas/`, images de référence dans `docs/ref/boxe-arena-*.jpg`.
- **Décors** : un fichier par arène dans `src/three/boxe/envs/`, réunis dans `scenes.ts`, sans modèle à charger. Chacun décrit un `ArenaScene` (`theme.ts`) : décor, thème du ring (toile, cordes, estrade), reflets, halo, vignettage et plan large. Les toiles sont peintes dans `mats.ts`, les pièces de ring sont dans `ringKit.ts`, les effets communs dans `common.tsx`.
- **Plan large** : chaque manche s'ouvre sur le cadrage de l'image de référence, puis la caméra descend vers le combat avant le gong. Le nom de l'arène s'affiche en bas à gauche à la manche 1. Pendant ce plan, le groupe `Lift` abaisse le portique et le fond peint ; il les remonte ensuite hors du cadre de combat.
- **Cadrage à respecter** : rien de haut entre la caméra et le ring (|x| < 10 et z > 4,5 en coordonnées du monde).
- **Spéciale** : tout ce qui doit s'éteindre va dans `<Dim>` (lumières, et fonds peints marqués `userData.dim`).

Outil : `/dev/train?arena=cascades|temple|tokyo|metro|neon`.

### Salon : cartes de jeu et réglages

L'hôte choisit le jeu dans un **carrousel de cartes en relief**, sur son téléphone. La TV montre les mêmes cartes : celle de l'hôte grandit, ses réglages à côté.

- **Carte** (`src/components/CarteJeu.tsx`) : décor, halo, sujet détouré qui dépasse du cadre, reflet, titre. Chaque couche se décale quand la carte bascule sous le doigt, ou avec l'inclinaison du téléphone (Android en HTTPS seulement). Aucun moteur 3D : des transformations CSS, écrites sans rendu React.
- **Carrousel** (`src/screens/mobile/salon/Carrousel.tsx`) : sert aux jeux, arènes, maps, balles et thèmes. Le choix part au serveur quand le carrousel s'arrête (180 ms), pas pendant le geste.
- **Fiche du jeu** (toucher la carte ou « Régler ») : une ligne par réglage (`Fiche.tsx`), un seul réglage par écran. Choix en image : `Vitrine.tsx`. Choix courts (bots, questions, ambiance, longueur) : `Feuille.tsx`. « Prêt » et « Lancer » restent en bas : on peut lancer sans rien régler.
- **Autres joueurs** : la carte du jeu choisi, le résumé des réglages et le bouton Prêt.

Images : `public/lobby/cartes/{jeu}-{fond,sujet}.webp`, environ 370 Ko pour les dix. Pour les refaire, capturer les sujets sur `/dev/cartes` (fond transparent), puis lancer `node scripts/build-cartes.mjs <dossier des captures>`.

Nouveau jeu : ses deux images, une entrée dans `src/game/games.ts`, ses lignes dans `Fiche.tsx`. Outil sans salle : `/dev/arena?screen=salon|invite|tvsalon&game=boxe|quiz|dodge|chase|relais`.

### Écran de choix de l'arène (tous les jeux à arènes)

Boxe Royale, Dodgeball Royale et Chat & Souris partagent le même écran de choix. Au salon, la ligne « Arène » de la fiche du jeu ouvre un écran plein sur le téléphone de l'hôte (`Vitrine`, « Aléatoire » en premier, « OK » pour revenir) ; la TV affiche en même temps l'arène en cours de choix en grand (`TvArenaPick`), puis le salon reprend. L'état est `RoomView.arenaPick`, ouvert et fermé par `arena:screen` (hôte seul, au salon, jeu à arènes seulement) ; il se ferme au lancement, au changement de jeu et si l'hôte change. Le choix lui-même reste `boxe|dodge|chase:settings`.

Un nouveau jeu à arènes : `arenas: true` dans `src/game/games.ts`, une entrée dans `src/game/arenaCatalog.ts` et son message de réglages. Aucun écran à écrire. Outil : `/dev/arena?screen=tv|phone&game=boxe|dodge|chase&pick=<arène>`.

### Entraînement et esquives

Au salon, en mode Boxe, l'hôte a un bouton **Entraînement**. Il ouvre une partie sans manche ni podium : l'hôte et un deuxième joueur prêt au plus, face au **patin** : un mannequin de frappe en cuir noir capitonné (modèle `pantin.glb`), qui reprend le kit, la garde et l'esquive de Titan.

- **Choix des boxeurs** : se fait sur la TV et les téléphones, puis le ring s'ouvre directement, sans tutoriel ni cinématique d'entrée.
- **Patin** :
  - **Statue** : immobile ; il revient à sa place s'il est repoussé.
  - **Balancier** (par défaut) : va-et-vient latéral devant le joueur.
  - **Cible vive** : marche irrégulière, garde dans 20 % des cas, une esquive au plus toutes les 4 s, et de temps en temps un jab lent, à 30 % des dégâts.
  - **En garde** : garde levée en permanence, pour apprendre la saisie.
  - À 0 PV, le patin et les joueurs se relèvent après 1,5 s.
- **HUD TV** :
  - remplace le chrono par **ENTRAÎNEMENT** ;
  - affiche le dernier combo porté sur le patin (« Combo : Jab → Direct → … », fenêtre de 1,2 s) et les compteurs de coups et d'esquives réussies ;
  - donne une astuce quand le joueur encaisse 3 jabs du patin sans esquiver.
- **Manette de l'hôte** : le bouton ⚙ ouvre la difficulté du patin, **Reset patin**, **Esquives lentes** (dash à 70 %, seulement en entraînement) et **Quitter**.
- **Manettes des joueurs** : une puce « Riposte ! » s'affiche quand une fenêtre de riposte s'ouvre, « Esquivé ! » quand un coup du patin passe dans le vide, et « Dégage-toi » quand le boxeur est saisi.

**Esquives** : chaque style a sa signature (`FightStyle.dash`, `dashSig` dans `BoxerModel.tsx`). La pose monte vite, se tient pendant le dash, puis se réceptionne (le bassin amortit) avant le retour en garde.

| Boxeur | Signature d'esquive |
| --- | --- |
| Titan | Pas chassé lourd |
| Nova | Saut pivoté |
| Flash | Slip arrière-latéral |
| Kobra | Esquive muay, jambe chargée |
| Ken | Plongeon sur place, face à l'adversaire (Dodge duck right, `look.mocap.dash` avec `facing`) ; pendant le chargement : irimi en diagonale |
| Mantis | Plongée basse, crochets levés |
| Lotus | Plongée accroupie, bras ouverts, face à l'adversaire (`look.mocap.dash`) ; pendant le chargement : tenkan, pivot circulaire |
| Jin-Soo | Roulade capturée (Stand To Roll, `look.mocap.dash`) ; pendant le chargement : chute ivre rattrapée, bascule basse sur le côté, bras qui battent |
| Zumbi | Esquiva : très bas, buste couché, un bras devant le visage, l'autre vers le sol |

S'y ajoutent :
- des images rémanentes à la couleur du perso ;
- un anneau de poussière à la réception ;
- un whoosh propre à chaque perso (grave pour Titan, aigu pour Nova) ;
- sur la manette, une pastille de recharge sous le joystick et un flash du mot ESQUIVE ;
- garde tenue, une poussée sèche du joystick suffit : l'esquive part sans attendre le relâcher.

**Déplacements** : les boxeurs se déplacent en pas chassés, sur des poses clés (`chasse`, `placeChasse`). Le pied de tête part, l'autre le rejoint, les pieds ne se croisent jamais. Les chevilles sont posées par IK et la phase avance avec la distance parcourue : le pied d'appui ne glisse pas. Longueur, hauteur et creux du bassin sont propres à chaque style (`FightStyle.footwork`).

Pour tester au clavier, sans téléphone : `/dev/train?char=nova&diff=vive` (développement seulement).
Vrai match contre un bot : `/dev/train?char=titan&vs=nova&bot=fort` ; `&auto=1` fait aussi jouer un bot à la place de `char`, `&entrance=1` ajoute les entrées. Sert au tournage de la vidéo promo (`arcade-party-promo/`), qui peut aussi imposer la caméra par `window.__cine` (`src/three/cine.ts`).

| Touches | Action |
| --- | --- |
| ZQSD / WASD / flèches | Se déplacer |
| J / K | Coups gauche / droit |
| U / I | Techniques |
| O | Spéciale |
| Espace | Esquive |
| Maj | Garde |
| P | Saisie |
| 1 / 2 / 3 / 4 | Mode du patin (4 : en garde) |
| R | Reset |
| L | Esquives lentes |

### Modèles 3D (boxeurs et bonus)

Les neuf boxeurs et les trois bonus utilisent des modèles 3D (`public/models/*.glb`, dans le dépôt), générés par des scripts.

Les fichiers sources (`Titan/`, `Nova/`, `FLash/`, `Kobra/`, `Ken_character/`, `Kick/`, `Mantis_Koffi/`, `Lotus/`, `Jinsoo/`, `Zumbi_character/`, `Pantin/`, `Gant_or/`, `Canette/`, `Botte_eclair/`) pèsent plusieurs centaines de Mo et ne sont pas dans le dépôt (`.gitignore`). Pour reconstruire un modèle, déposer le dossier source à la racine du projet, puis lancer :

```bash
npm run build:models   # tout (boxeurs + bonus)
npm run build:titan
npm run build:nova
npm run build:flash
npm run build:kobra
npm run build:ken
npm run build:mantis
npm run build:lotus
npm run build:jinsoo
npm run build:zumbi
npm run build:pantin
npm run build:bonus
npm run build:knockouts  # K.O. communs, recopiés de lotus.glb dans chaque modèle, puis build:fight-anims
npm run build:fight-anims  # coups encaissés, saisie et projection, communs à tous les modèles
```

Chaque script de boxeur (`npm run build:titan`…) enchaîne `build:knockouts`, puisqu'il réécrit son glb. Pour la trace d'un build, lancer le script directement (`node scripts/build-nova.mjs --trace`).

**K.O. communs** (`scripts/build-knockouts.mjs`). Quatre animations Mixamo téléchargées sur le rig de Lotus (`Lotus/animations/`) sont cuites dans `lotus.glb` par `build-lotus.mjs` :
- `koA` (Knocked Out), `koB` (Knocked Out (1)), `koC` (Standing Death Left 02) : chutes K.O., titubation puis chute, avec 40 % du recul gardé (`inPlace.keep`) pour ne pas traverser les cordes ;
- `fall` : la bascule de Standing Death, pour le balayage ;
- `getUp` (Getting Up) : le relevé.

`build-knockouts.mjs` les recopie dans chaque modèle (Titan, Nova, Flash, Kobra, Ken, Mantis, Jin-Soo, Zumbi, Pantin), avec `transferClips` (`scripts/models/transfer.mjs`, repris pour le backfist de Jin-Soo). Tous ont le même squelette de jeu à 16 os : chaque image est transposée en alignant la direction de repos des segments de bras et de jambes du perso sur celle de Lotus, et la translation du bassin est mise à l'échelle de sa hauteur de hanche. Les animations du même nom sont remplacées, donc le script peut être relancé. Des noms en arguments limitent la copie à ces persos, ici comme pour `build-fight-anims.mjs` : `node scripts/build-knockouts.mjs nova zumbi`. `npm run build:nova` et les autres réécrivent, eux, tous les modèles.

En jeu (`stateClip` dans `BoxerModel.tsx`, mémoire `rig.koMem`), pour tout perso à modèle glTF :
- K.O. : une des trois chutes est tirée au hasard, jouée une fois puis figée au sol. La racine du boxeur ne bascule plus (elle le fait encore pour le modèle procédural affiché pendant le chargement) ;
- balayage (`down`, 0,9 s) : `fall` en 0,45 s, puis au sol ;
- retour en garde après un K.O. (nouvelle manche, reset de l'entraînement) ou un balayage : `getUp`, en 2 s ou 1,1 s. La garde ou un déplacement l'interrompent.

**Coups encaissés et saisie** (`scripts/build-fight-anims.mjs`, enchaîné après `build:knockouts`). Onze clips communs, copiés dans les neuf boxeurs et le patin (environ 100 Ko par modèle) :
- `hitHead` (Hit Reaction, repris de Zumbi), `hitBody` (Hit To Body, repris de Nova), `hitLeg` (fait main), `hitHeavy` (Stumble Backwards), et leurs miroirs `…M` pour un coup venu de l'autre côté ;
- `grab` et `slamEnd` (Grab And Slam en entier) pour le lanceur, `held` (fait main) puis `fall` pour la victime.

Le body slam : `grab` (1,25 s) enchaîne la prise (1,25 → 1,85 s du clip source) puis la levée sur l'épaule et l'impact (2,95 → 3,57 s). Le lanceur pivote de 132° dans le clip ; le script retire ce pivot et le déplacement des hanches, et la simulation tourne son orientation au moment de l'impact (`RULES.grab.turn`), où le clip passe sans fondu à `slamEnd` (genou au sol puis retour en garde). La victime suit les mains du lanceur, dont le trajet est relevé par le script et recopié dans `src/game/slam.ts` (`slamVictim`, partagé par la simulation et le rendu), en jouant `fall` ; la simulation la pose là où la chute se termine.

`stateClip` choisit la réaction selon `Fighter.hitZone` et `hitSide`, et la relance à chaque touche. Pendant une saisie, la simulation place les deux corps et les deux clips suivent l'horloge du lanceur. Pour les contrôler : `/dev/model?c=titan&react=tete` (ou `corps`, `jambe`, `lourd`, `grab`, `held`).

**Titan** (`scripts/build-titan.mjs`). Source : `Titan/base_basic_pbr.glb`, texturé en PBR et déjà riggé (squelette de type Mixamo à 52 os). Même traitement que Flash (~1,2 Mo). Sa danse de victoire est un saut (`human_000038`, 3,7 s) : accroupi, détente, réception mains au sol, puis il se relève. Dans la source, il atterrit 1,6 m plus loin. Le script retire ce déplacement pendant le vol (option `inPlace` de `bakeClip`), donc Titan retombe à sa place et la boucle se referme. Ses mains montent à plus de 3 m au sommet du saut.

**Nova** (`scripts/build-nova.mjs`). Source : le dossier `Nova/`, riggé sur Mixamo (65 os `mixamorig*`, en FBX) :
- `Nova_Fighting_Idle.fbx` : le personnage (500 k triangles, UV, poids) et sa garde ;
- `Animations/*.fbx` : 13 animations sans peau sur le même squelette.

Aucun outil de conversion n'est installé (ni Blender, ni assimp, ni FBX2glTF). `scripts/models/fbx.mjs` lit donc les FBX avec le `FBXLoader` de three, sous Node, avec de petites cales DOM. Il les convertit en document glTF : géométrie soudée dans le repère monde, os sans le préfixe `mixamorig`, matrices de liaison, une animation par fichier. Ce document passe ensuite par le pipeline des modèles riggés (`buildRigged`, 52 k triangles, poids regroupés sur les 16 os du jeu).

- Le FBX n'a pas de texture. Les trois textures PBR (couleur, normales, métal/rugosité) ont été extraites de l'ancien `nova.glb` dans `Nova/textures/` ; les UV du FBX leur correspondent sans retournement. Le script les extrait lui-même si ce dossier manque. La couleur est réduite à 1024² (mémoire vidéo des portables).
- Coups, cuits avec `once` et `inPlace` (l'élan est rendu par `lunge` dans la sim) : Lead Jab (`novaJab`), Jab Cross (`novaCross`, partie cross), Side Kick (`novaSide`), Roundhouse Kick (`novaRound`), Kicking (`novaJump`), Flying Kick (`novaFlying`), Hurricane Kick (`novaHurricane`). Le log du build donne l'instant où un poignet ou une cheville est le plus en avant ; les impacts de `CLIP_AT` en viennent.
- Animations d'état (`look.mocap`), jouées hors des coups : Fighting Idle (`idle`, boucle), Step Backward (`back`, la marche avant le rejoue à l'envers), Left Strafe (`left`) et son miroir (`right`, option `mirror` de `bakeClip`), Hit To Body (`hit`). Ses K.O. sont ceux de tous les persos (voir plus bas). Dancing Twerk (`dance`) est sa danse de victoire.
- Double coup de pied (`novaDouble`, fin de la suite Expulsion) : `Kick/Kick_-_double_kick.fbx`, capturé sur le mannequin Unreal, cuit sur le mannequin puis transposé sur Nova (`mannequinClips`, `scripts/models/mannequin.mjs`). La pose de repos du mannequin est de profil : sans l'option `twist` de `transferClips`, les tibias et les pieds de Nova restaient tournés de 80 à 90° par rapport aux genoux (pied déboîté, orteils vrillés). `DOUBLE_YAW` (clés : part du clip, degrés) pivote ensuite sur le pied d'appui, pour que les deux coups partent droit devant.
- Blocage (`guard`) : double avant-bras de taekwondo, posé à la main avec `keyedClip` (`scripts/models/keyed.mjs`) sur une image de sa garde. De profil, buste droit, avant-bras avant dressé devant le visage, l'autre devant les côtes ; boucle de 1,6 s qui respire à peine. La capture Right Block n'est plus utilisée : elle pliait Nova en deux, tête 40 cm plus bas.

`node scripts/build-nova.mjs --trace` détaille la course des poignets et des chevilles image par image. Fichier final : ~1,3 Mo.

**Flash** (`scripts/build-flash.mjs`). Source : `FLash/base_basic_pbr.glb`, texturé en PBR et déjà riggé (squelette de type Mixamo à 52 os). Le script le simplifie (52 k triangles) et réduit ses textures (~1,2 Mo). Il reprend les poids d'origine, regroupés sur les articulations du jeu : ses gants touchent la veste, donc un découpage géométrique des bras ne marcherait pas. Sa danse de victoire, un shuffle en garde (`human_000063`, boucle de 2,8 s), est reciblée et écrite sous le nom `dance`.

**Kobra** (`scripts/build-kobra-cascadeur.mjs`, `npm run build:kobra`). Part de `Kobra/kobra_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, déplacements, blocage, esquive, coups et entrée par les clips de `Kobra/cascadeur/`, corrige les poids de la peau autour de la brassière, écrit `public/models/pilot/kobra.glb`, sort les bras du corps, puis l'installe. `scripts/build-kobra.mjs` ne refait que l'ancien modèle (`--ancien`), et relivrer le projet `kobra` du Studio 3D remettrait l'ancien style.
- Maillage : construit dans le Studio 3D à partir de `Kobra/kobra_clean.glb`, tiré de `kobra_src.glb` par `studio3d/data/projects/kobra/clean_mesh.py` (pompons des brassards enlevés). Mains à « 2 doigts » : quatre doigts en un bloc, plus le pouce.
- Fureur du Cobra : corps-à-corps (`MoveDef.close: 0.7`, `track`) ; l'élan amène Kobra à 0,7 m, les deux corps restent à cette distance jusqu'à la fin du geste, et les deux premières touches ne repoussent pas : coude, saisie et genou touchent.
- Clips : garde, coude montant, coude plongeant, genou volant, grand coup de pied, blocage et entrée partent des clips du Studio 3D (vidéo de muay-thaï et MotionSmith) ; coude horizontal, genou montant, clinch, spéciale et esquive viennent de Mixamo ; teep, middle kick et pied retourné de captures de coups de pied. Les pas sont générés à partir de la garde. Victoire (`dance`), K.O. et réactions sont ceux du modèle d'avant.
- Combos : chaque coup commence sur la pose où le jeu coupe le précédent. Si `CLIP_AT` ou la récupération d'un coup change, refaire le raccord du coup suivant (`Kobra/cascadeur/outils/lots.py`).

**Ken** (`scripts/build-ken.mjs`). Sources dans `Ken_character/` :
- `Ken_Fighting Idle.fbx` : Ken riggé sur Mixamo, avec sa garde basse. Il a été fait à partir de l'ancien `ken.glb` (exporté en OBJ), donc mêmes sommets et mêmes UV ;
- `ancien_ken.glb` : cet ancien `public/models/ken.glb` (construit depuis `New_Ken/`). Le script en reprend les trois textures PBR et le salut (`dance`, main au front), joué en entrée et en victoire ;
- `Animations/` : Mma Kick (Mixamo) ; Hook, Axe kick, Block et Dodge (mannequin Unreal, transposés comme le backfist de Jin-Soo). Jab Cross, Roundhouse Kick et Inverted Double Kick To Kip Up y restent, inutilisés : Nova joue déjà les deux premiers.

Il emprunte aussi :
- à `Lotus/` : Body Jab Cross (le jab seul) et Cross Punch (gyaku-zuki) ;
- à `Nova/` : les pas arrière et chassés, et l'appel et la réception du Flying Kick ;
- à `Kick/` : Flying Bicycle Kick (Mixamo), back kick et push kick (mannequin Unreal).

La spéciale (`kenSpecial`, 2,5 s) est montée par `concatClips` (`scripts/models/keyed.mjs`) : appel du Flying Kick, deux cycles du Flying Bicycle Kick relevés de 43 cm (la capture pédale à hauteur de hanche), puis réception. Les animations du mannequin passent par `mannequinClips` (`scripts/models/mannequin.mjs`), commun avec Nova. Les impacts des coups sont dans le log du build (`--trace` pour la course des chevilles et poignets). Il a les mains nues : les primitives `gloveL` / `gloveR` portent ses mains (`look.gloves.bare` retire le vernis des gants). ~1,3 Mo.

**Mantis** (`scripts/build-mantis.mjs`, ancien modèle à lames, remplacé par la livraison du Studio 3D). Source : `Mantis_Koffi/base_basic_pbr.glb`, déjà riggé comme Flash (squelette de type Mixamo à 55 os), ~1 Mo. Les lames `L_MantisBlade` / `R_MantisBlade` suivent l'avant-bras. Le fichier contient aussi un flare de breakdance (`human_000017`, boucle de 1 s). Le script le recible sur le squelette du jeu et l'écrit dans `mantis.glb` sous le nom `dance` (`bakeClip` dans `rigged.mjs`). Il relève le clip si une main ou un pied passe sous le sol.

**Lotus** (`scripts/build-lotus-cascadeur.mjs`, `npm run build:lotus`). Part de `Lotus/lotus_before_cascadeur.glb` (modèle d'avant, jamais modifié), y remplace garde, déplacements, blocage, coups et entrée par les clips de `Lotus/cascadeur/`, et ajoute parade et esquive ; écrit `public/models/pilot/lotus.glb`, sort les bras du corps, puis l'installe. Les gestes viennent d'une combattante filmée (`video-to-motion/output/female_gvhmr`, usage non commercial) ; le fauchage et le double coup de pied partent de Mixamo. Les K.O., la chute et le relevé doivent rester ceux du modèle d'avant : ils servent de source aux autres persos.

Modèle d'avant (`scripts/build-lotus.mjs --ancien`). Source : le dossier `Lotus/`, riggé sur Mixamo, même chaîne que Nova (`fbx.mjs` puis `buildRigged`) :
- `Lotus_fighting_Idle.fbx` : l'ancien `lotus.glb` repassé par Mixamo. Ses 4 maillages (corps, gants, bottes) ont chacun un squelette partiel ; `fbxDocument` les fusionne sur un squelette unique (par nom d'os). Dans ce fichier, les pieds sont à y = −1, alors que les animations Mixamo mettent le sol à 0 : la pose de liaison est remontée au sol. Déjà à ~52 k triangles, il n'est pas simplifié.
- Bras hors du corps (`scripts/clear-arms.mjs`, `scripts/models/clear.mjs`) : les captures viennent d'autres corps, les avant-bras traversaient le ventre. Dernière passe de `build:lotus` : le coude s'écarte d'abord, la main ne bouge que si elle est dans le corps. Après un `build:knockouts` ou `build:fight-anims` seul, relancer `npm run clear:arms`. Réglages par animation dans `TUNE`.
- Textures extraites de l'ancien `lotus.glb` dans `Lotus/textures/` (couleur réduite à 1024²).
- Coups : Quad Punch (premier poing, `lotusPunch`), Inside Crescent Kick (`lotusCrescent`), Jab Cross (`lotusBlock`, posture : la garde du début est étirée jusqu'à 55 % du clip, option `warp` de `bakeClip`), Leg Sweep (`lotusSweep`), Illegal Elbow Punch (`lotusElbow`), Body Jab Cross (partie au corps, `lotusBody`), Push (`lotusPush`), double_Kicking (`lotusDouble`), Combo Punch (`lotusCombo`, spéciale).
- États (`look.mocap`) : Fighting Idle (`idle`), Step Backward (`back`), Jog Strafe Left / Right (`left` / `right`), Standing Block Idle (`guard`, en boucle). Pas de coup encaissé capturé : rig procédural.
- Entrée : Blow A Kiss (`entrance`, `look.mocap.entrance`), jouée après la marche et étirée sur la durée du geste. Victoire : Victory Idle (`dance`) ; `lotusDance` (`showClips.ts`) reste en repli.
- `Punch_-_backfist_right.fbx` est sur un autre squelette (mannequin Unreal, 116 os). Il n'est pas repris pour Lotus ; Jin-Soo l'utilise (copie dans `Jinsoo/Animations/`, voir plus bas).

~1,2 Mo.

**Zumbi** (`scripts/build-zumbi.mjs`). Source : le dossier `Zumbi_character/`, riggé sur Mixamo, même chaîne que Nova :
- `Zumbi_fighting_idle.fbx` : un maillage de 500 k triangles, simplifié à 52 k.
- Le FBX n'a pas de texture. Les trois textures PBR (PNG 2048) sont lues dans `Zumbi_character/base_basic_pbr.glb`, le modèle d'origine ; les UV du FBX leur correspondent sans retournement. La couleur est réduite à 1024².
- Coups (`Animations/`) : Martelo 2 (`zumbiMartelo`), Bencao (`zumbiBencao`), Rasteira 1 (`zumbiRasteira`), Meia Lua De Compasso (`zumbiCompasso`), et pour les combos Armada (`zumbiArmada`), Martelo 3 (`zumbiMartelo3`), Martelo Do Chau (`zumbiChao`), Rasteira 2 (`zumbiRasteira2`).
- Spéciale (`zumbiRoda`, 4,5 s) : un seul clip qui enchaîne Au, Armada et Meia Lua De Compasso Back (option `then` de `bakeClip`). Trois réglages par extrait : `turn` tourne la capture (la roue, captée de côté, roule vers l'adversaire), `pin` garde le bassin à la place du perso (c'est la simulation qui avance) et `blend` règle le fondu depuis l'extrait précédent. Le log du build donne le début et l'impact de chaque extrait (`CLIP_AT.zumbiRoda`).
- États (`look.mocap`) : Ginga Variation 1 (`idle`, en boucle, de face), la descente d'Esquiva 1 tenue basse (`guard`), Hit Reaction (`hit`). Pas d'animation de déplacement : en marche, la ginga est jouée plus vite (cadence selon la vitesse). L'esquive reste l'esquiva procédurale.
- Entrée : Macaco Side sur place (`entrance`), démarré à 44 % du geste (`from`) : ginga pendant le gros plan de la réplique, macaco dans le plan large. Victoire : Backflip (`dance`).
- Non repris : Ginga Sideways 1 (le bassin y tourne de 170° à chaque boucle : Zumbi finissait dos à l'adversaire), Armada To Esquiva, Esquiva 2 et 5, Stumble Backwards.

~1,3 Mo avec les K.O. communs.

**Jin-Soo** (`scripts/build-jinsoo.mjs`). Source : le dossier `Jinsoo/`, riggé sur Mixamo, même chaîne que Lotus :
- `Jinsoo_dle.fbx` : l'ancien `jinsoo.glb` repassé par Mixamo (4 maillages fusionnés sur un squelette unique, pieds remis au sol, ~52 k triangles) et son idle ivre.
- Textures extraites de l'ancien `jinsoo.glb` dans `Jinsoo/textures/` (couleur réduite à 1024²).
- Coups (`Animations/`) : Martelo 2 (`jinsooKick`), Hook (`jinsooHook`, crochet des suites), Leg Sweep (`jinsooSweep`), Cartwheel (`jinsooCartwheel`, T2), Drop Kick (`jinsooDrop`), Flying Knee Punch Combo (`jinsooKnee`, piège), le grand revers de One Hand Club Combo (`jinsooClub`).
- Backfist (`Animations/Backfist (Unreal).fbx`, capturé sur le mannequin Unreal) :
  - `fbxDocument` renomme ses os en noms Mixamo (option `rename`, `models/unreal.mjs`). Torsions et doigts gardent un nom unique suffixé (`LeftArm~upperarm_twist_01_l`), que `gameBone` ramène au segment ;
  - sa pose de liaison n'est pas dans les axes de ses os animés : elle est reprise de la pose de repos (option `bindFromRest`), et la racine du squelette est l'os `root` au-dessus du bassin ;
  - il est cuit sur le mannequin (glb temporaire), puis transposé sur Jin-Soo (`transferClips`, `models/transfer.mjs`). Son repos est une garde de profil : l'option `trunk` aligne aussi bassin, buste et tête sur leur repère de repos. Le poing droit arrive 0,51 m devant, à hauteur de tête.
- Gestes faits main (`models/keyed.mjs`), posés sur l'idle ivre : décalages d'os en degrés, et cibles des mains et des pieds résolues par IK à deux os (pieds gardés au sol). Le log donne la position des mains, des pieds et de la tête à chaque clé.
  - `jinsooSwig` : la gorgée (gourde à la bouche, tête renversée, il s'essuie du revers). Elle sert d'entrée (`look.mocap.entrance`, `from: 0.47` : la gourde passe devant le visage dans le plan large, pas pendant la réplique) et ouvre la spéciale.
  - `jinsooFall` : la chute de l'ivrogne (fin de « La Gourde qui roule »).
  - `hit` : le coup encaissé titubant (`look.mocap.hit`).
- Enchaînements (`concatClips`, fondu de 0,15 s entre les parties ; le log donne le début de chaque partie, pour `CLIP_AT`) :
  - `jinsooCoupe` = Hook puis le backfist (extrait 0,5 → 1,25 s) ;
  - `jinsooImmortals` = la gorgée, One Hand Club Combo coupé à 2,8 s (le bassin y a le cap du début du Drop Kick), puis Drop Kick. Les deux captures sont réunies par l'option `then`.
- États (`look.mocap`) : idle ivre (`idle`), Drunk Walk sur place jouée dans toutes les directions et à l'envers à reculons (`walk`), le départ en arrière de Dodging Back tenu (`guard`), la roulade de Stand To Roll (`dash`). La roulade dure 0,75 s depuis le début de l'esquive (réception comprise), Jin-Soo tourné dans le sens de l'esquive (`Boxer.tsx`). Victoire : Silly Dancing (`dance`).
- Non reprise : Drunk Run Forward.

~1,3 Mo avec les K.O. communs.

**Coups et états capturés** (tous les persos à mocap). Pendant un coup :
- `animateRig` met `rig.clip` sur l'avancement du coup (`p`), avec un fondu d'entrée réglé sur le démarrage du coup (0,06 à 0,12 s) et un retour en garde en 0,2 s. Il ramène aussi le bassin du rig au neutre, puisque la mocap porte la racine ;
- `modelPose.ts` joue l'animation à `p × durée`, pour le rendu (`GltfBoxer`) comme pour `check:motion`. D'un coup capturé à l'autre (piège, combo), l'animation précédente continue sur son élan sous le fondu, et chaque os garde son sens de rotation ;
- les captures sont à 30 images par seconde : elles sont lues en courbe lisse (`smoothTrack`), sinon la vitesse casse à chaque image clé ;
- `anchorClips` garde le bassin près de la position du boxeur dans la simulation. Certaines captures avancent d'elles-mêmes de 1 à 3 m : le corps traversait l'adversaire, puis revenait d'un bond.

Tant que les modèles du combat ne sont pas chargés, le rideau reste fermé : il n'y a plus de boxeur de remplacement en blocs.

Hors des coups, `stateClip` (`BoxerModel.tsx`) choisit l'animation d'état (`look.mocap`) : garde au repos, déplacement (clip de l'axe dominant de la vitesse, ou marche toutes directions `walk`, cadence calée sur la vitesse naturelle du clip), blocage tenu, coup encaissé calé sur l'étourdissement, roulade d'esquive (`dash`), geste d'entrée, plus les K.O. et le relevé communs. Fondu de 0,12 s d'un état à l'autre. Sans `dash`, l'esquive reste au rig.

**Patin** (`scripts/build-pantin.mjs`). Source : `Pantin/base_basic_pbr.glb`, le mannequin du mode Entraînement. Il est déjà riggé (squelette de type Mixamo à 52 os, sans os `Chest` comme Ken) et n'a pas d'animation. ~1 Mo. `PATIN_LOOK` (`characters.ts`) le désigne, et `GltfBoxer` le précharge avec les boxeurs.

Les scripts partagent `scripts/models/common.mjs` ; les neuf boxeurs passent en plus par `scripts/models/rigged.mjs`, le pipeline des sources déjà riggées. `common.mjs` couvre simplification et textures des modèles PBR, squelette calqué sur le rig procédural, poids, découpe en primitives corps / gants / bottes, export compressé meshopt. Les repères des articulations sont propres à chaque perso et relevés sur ses tranches horizontales.

**Bonus** (`scripts/build-bonus.mjs`). Sources :

- `Gant_or/` : Gant d'Or ;
- `Canette/` : Boisson Énergisante ;
- `Botte_eclair/` : Bottes Éclair, avec la texture émissive `texture_emissive.png`.

Chaque objet est simplifié (12 k triangles) et ramené à une taille de 1. Ses textures sont réduites. Sorties : `bonus_gold.glb`, `bonus_drink.glb`, `bonus_boots.glb`, ~300–380 Ko chacun. Ils sont affichés à trois endroits :

- sur le ring (`src/three/PowerUp.tsx`, les formes procédurales servent de repli pendant le chargement) ;
- en icônes 3D tournantes (`src/components/BonusIcon.tsx`), dans l'étape « bonus » du tutoriel ;
- en images fixes (`public/boxe/bonus/*.webp`), dans le message du combat TV : ouvrir un second contexte 3D en plein combat figeait l'image. À refaire si un modèle change.

Pour les boxeurs, le modèle procédural (primitives) ne sert plus que de repli pendant le chargement. Pour un autre modèle, renseigner `look.model` dans `src/game/characters.ts` : le fichier doit avoir le même squelette et les primitives nommées `body`, `gloveL`, `gloveR`, `boots`.

En développement, `/dev/model?c=nova` affiche toutes les poses. Options :

- `view=front|three|side|back` ;
- `zoom` (pixels par unité, 95 par défaut) ;
- `y` (hauteur de caméra) ;
- `only=0,2` (sous-ensemble de poses) ;
- `clay=1` (matériau gris) ;
- `bind=1` (pose de liaison) ;
- `bonus=1` (les trois modèles de bonus à la place des poses) ;
- `moves=1` : tous les coups du kit du perso, avec `p=0..1` pour figer une phase, ou `p=hit` pour figer chaque coup à son impact. Sans `p`, les coups bouclent ;
- `strip=i` : le coup n° i du kit décomposé en 7 instants, de l'appel au retour en garde ;
- `combo=i` : chaque perso joue son combo n° i en boucle ;
- `measure=1` (avec `moves=1&p=hit`) : écrit dans `window.__measure` la position de l'os qui frappe (repère du perso), pour vérifier qu'un coup arrive sur l'axe et à la bonne hauteur.

Tous les coups sont des clips de poses clés, rangés par art martial dans `src/three/boxer/clips/` (moteur dans `moves.ts`) : armé, impact calé sur `CLIP_AT`, rétraction. Un clip est écrit pour le côté droit et mis en miroir pour le gauche. Il ne décrit que les membres qui bougent : les autres restent dans la garde du style (canal `g`).

Coups de pied : chaque clip suit les mêmes phases, une clé par phase (aides `PUSH_OFF` / `SET_DOWN` dans `clips/util.ts`) :

1. appel (poids sur la jambe d'appui) ;
2. armé du genou ;
3. dépliement (visée à moitié) ;
4. impact ;
5. suivi (la jambe poursuit son arc ou reste tendue un instant) ;
6. réarmé ;
7. pied reposé.

Les coups tournants ont une clé tous les quarts de tour, la tête tournant en avance.

Côté moteur, trois réglages donnent la fluidité :

- les clés sont interpolées en Catmull-Rom non uniforme ;
- les articulations suivent leur cible par un ressort amorti critique, donc sans saut de vitesse quand un combo enchaîne ;
- un coup part de la pose réelle (fondu d'entrée) plutôt que de sauter à la garde.

`npm run check:motion` le vérifie sur les vrais modèles. Ses seuils sont posés juste au-dessus des gestes les plus vifs (vrilles de Jin-Soo et de Zumbi). Les combos marqués `~` échangent leurs appuis très vite entre deux coups : c'est un avertissement, normal pour un coup sauté ou au sol. Avec `MOTION_TRACE=ken:ushiro` (ou `nova:#2` pour un combo), il donne la trace image par image.

Visée : à l'impact, le membre qui frappe pointe vers une cible placée devant le boxeur (canaux `aim`, `ax`, `ay`, `az`, résolus par IK dans `animateRig`). Sans elle, un direct lancé d'une garde de profil part de travers, puisque le bassin et le buste tournent. L'inclinaison latérale du bassin pivote autour des hanches, pas du sol.

À l'impact, une technique ou une spéciale portée se démarque d'un coup de base de plusieurs façons :

- court arrêt sur image (`hitStopT` dans la simulation) ;
- zoom bref de la caméra vers le point touché ;
- onde de choc à la couleur du coup ;
- son par famille de coup (poing, pied, coude, genou, balayage), qui monte d'un ton à chaque touche d'un combo.

Les onomatopées (« BAM ! », « BLOQUÉ », « K.O. ! ») s'affichent sur les cartes des joueurs du HUD (`src/game/hitWords.ts`), pas sur le ring.

Le squelette compte aussi une poitrine (`chest`), des chevilles (`footL` / `footR`) et des poignets pondérés (`handL` / `handR`). Les pieds peuvent être ancrés au sol (canal `plant` des clips) : une IK à 2 os recalcule hanche et genou pour qu'ils ne glissent pas quand le bassin bouge.

Chaque perso a une entrée sur le ring et une danse de victoire (clips dans `src/three/boxer/showClips.ts`) :

- l'entrée se joue en 3 plans coupés net (`src/three/Arena.tsx`) : arrivée en contre-plongée, gros plan avec la réplique sous-titrée, geste signature avec arrêt sur image. Pendant l'entrée, la caméra suit le corps quand il s'écarte de plus de 25 cm de sa place (macaco de Zumbi) et ne descend pas de plus de 75 cm avec la tête. `look.mocap.entrance.from` retarde le geste capturé (première image tenue avant) pour qu'une acrobatie ou un bras devant le visage tombe dans le plan large. L'habillage (bandes cinéma, sous-titre, nom, écran VS) est dans `src/screens/tv/EntranceOverlay.tsx`. L'hôte peut passer les entrées depuis sa manette ;
- entrées en poses faites main (Titan, Nova, Flash) : les bras sont réglés pour chacun (`POUND`, `ROAR`, `NOVA_ARM`, `NOVA_SIDE`, `FLASH_ARM` dans `showClips.ts`) et pas avec la garde commune `ARM_GUARD`, qui croise leurs avant-bras dans la poitrine et cache le visage pendant la réplique. Titan rugit en double biceps (bras tirés en arrière, le buste s'étirait) ; le salut de Nova reste léger, pour que son visage se voie ; elle se redresse ensuite, recule le pied droit d'un pas et passe dans sa garde capturée (`look.mocap.entranceIdle` : moment où le clip `idle` se fond par-dessus la pose), qu'elle garde jusqu'au combat. `LegPose.hy` tourne la cuisse d'une jambe levée sur son axe (pied ouvert au repos qui se met de travers). `/dev/model?show=entrance&chars=titan,nova&p=0.6&view=side` les montre de près ;
- chaque perso danse l'animation de son modèle (`look.danceClip`) : Titan saute, Flash fait un shuffle en garde, Kobra danse, Mantis fait un flare de breakdance, Nova twerke et Ken salue (main au front). Ce ne sont pas des clips de poses. `animateRig` les déclenche par `rig.clip`, avec un fondu, et `GltfBoxer` les applique sur les os du modèle. Pendant ce temps, le rig reste dans une pose neutre (`evalDance`) ;
- les danses procédurales de `showClips.ts` restent en repli : running man (Titan), Ali shuffle et dab (Flash), pas du cheval (Kobra), floss (Nova), kata (Ken : mae-geri sauté, salut « Osu »).

Pour les voir dans la galerie : `/dev/model?show=dance` ou `/dev/model?show=entrance`, avec `p=0..1` pour figer une phase. `/dev/model?all=0` montre la garde de chaque perso côte à côte (`all=i` : la pose n° i de la liste), et `cam=ring` la montre sous l'angle de la caméra du ring.

Les gardes (`src/three/boxer/styles.ts`) donnent la position de chaque gant (repère de la poitrine, en mètres pour un boxeur de référence) ; `armIK` (`BoxerModel.tsx`) en tire les angles d'épaule et de coude pour les bras de chaque modèle.

## Dodgeball Royale

Règles et design : `../docs/cahier_de_charges_dodgeball.md` (refonte en stade) et `../docs/cahier_de_charges_dodgeball_ajouts.md` (manches dynamiques, fauchage, lutte). Simulation dans `src/game/dodge/`, rendu dans `src/three/dodge/`.

- **Vies** : 2 (3 pour Tank). Seules la balle d'or et la zone en enlèvent. Après une vie perdue, le joueur est intouchable 2 s (`DODGE.hurtInvuln`).
- **Balle d'or** (`Ball.gold`) : une seule par manche, au centre au coup d'envoi. La toucher en vol coûte une vie ; l'attraper en fait perdre une au lanceur. Une balle normale sonne 0,6 s et fait lâcher la balle tenue ; l'attraper sonne son lanceur. Le porteur de l'or est marqué par un anneau doré et une colonne de lumière (`marks.tsx`). Elle hérite de la vitesse et de la fenêtre d'attrape de la balle choisie au salon.
- **Chasse à l'or** (`DODGE.huntAt`, 40 s restantes) : les balles normales s'enfoncent dans le sol et passent à l'état `gone`. Elles restent dans la liste, car les joueurs et le rendu repèrent les balles par leur index.
- **Éliminés** (`DODGE.ghost`, message `dodge:ghost`) : `drop` fait rouler une balle normale du bord vers le centre (refusé pendant la chasse et au-delà de 7 balles), `jam` inverse le joystick d'un joueur en vie pendant 1 s. Recharge de 10 s pour chaque action. Les bots éliminés agissent aussi.
- **Arènes** (`arenas.ts`) : Plage, Toit, Gymnase et Néon, ou Aléatoire. L'hôte choisit au salon. Le décor de chaque arène est dans `src/three/dodge/envs/`, à partir des outils de `src/three/chase/` ; les images de référence sont dans `docs/ref/dodge-arena-*.jpg`.
- **Terrain** : 24 × 12,4 m (`DODGE.halfW` / `halfD`), le même dans les 4 arènes. La caméra est fixe et tournée de 43,5° (`view.ts`) : camp rouge en bas à gauche, camp bleu en haut à droite. Le joystick et le dash sont tournés du même angle, donc le haut du joystick reste le haut de l'écran.
- **Coup d'envoi** : deux camps de départ aux extrémités (⌈n/2⌉ à gauche), face au centre ; les balles sont dans la bande centrale. Les camps ne sont pas des équipes.
- **Abris** : objets bas, propres à chaque arène (`Cover.kind`, dessinés par `coverKit.ts`), qui arrêtent les joueurs et les balles. Une balle qui en touche un tombe à son pied ; le Super-Tir de Tank y rebondit une fois. L'aide à la visée ignore les adversaires cachés. Géométrie (collisions, ligne de tir, contournement) dans `covers.ts` : chaque fonction reçoit la liste des abris actifs. Un abri bloqué ne renvoie jamais un joueur hors du terrain ni dans l'abri collé à lui (muret d'angle).
- **Layouts** (`arenas.ts`) : 5 dispositions d'abris pour Plage, Toit et Gymnase, 6 pour Néon. Hors néon, la manche 1 joue le premier layout (l'esprit de l'image de référence) ; ensuite, l'ordre est mélangé selon (code de salle, numéro de partie), sans répétition dans la partie. Au néon, tout est mélangé. La TV affiche le nom et une mini-carte pendant l'intro.
  - Règles : 8 à 11 abris ; symétrie par demi-tour (`sym`), sauf « Vent contraire » et son miroir ; camps libres (|x| > 9,2) ; balles du centre dégagées ; passages d'au moins 1,5 m, entre abris comme avec le bord (ou abri collé au bord, à 0,4 m au plus) ; aucune ligne de tir droite d'un camp à l'autre, sauf un couloir voulu (au centre, ou le long des bords). « Ouvert » reste dégagé exprès.
  - Objets : glacières, transats, planches de surf, barque sur cales, poste de secours, château de sable, pile de caisses (plage) ; climatiseurs, ventilation, tuyaux, touret de câble, verrière, palettes, barils (toit) ; tapis et plinth, bancs et malle, plinth, cheval d'arçons, chariot à ballons, blocs de mousse, tapis roulés (gymnase) ; panneaux, colonnes et cubes lumineux, murets d'angle (néon, `CoverPanel` dans `Court.tsx`). Taille de collision dans `SIZE` (`arenas.ts`), dessin dans `coverKit.ts`. Les collisions restent des rectangles.
- **Réapparition de balle** : si aucune balle n'est libre au sol pendant 12 s, une balle apparaît au centre (jamais dans les 5 premières secondes ni pendant la chasse, 5 balles au plus).
- **Zone** : sous 30 s, deux fronts partent des extrémités et resserrent le terrain jusqu'à ±3 m. Hors zone, on perd une vie toutes les 2 s passées dehors (jamais au premier contact). Sous 15 s, s'il reste au moins 3 joueurs, les abris rentrent dans le sol en 2 s.
- **Fauchage** : un dash qui rencontre un adversaire (1,1 m, ±30° devant) le met à terre 1,2 s. Il ne perd pas de vie et garde sa balle, mais il reste touchable. Le faucheur s'arrête net (0,25 s de récupération) et ne peut plus faucher pendant 4,5 s.
- **Arracher** : mains vides, maintenir Attraper 0,35 s à moins d'1 m d'un porteur lance une lutte de 1,4 s. Chaque appui ajoute 9 d'effort ; le plus haut l'emporte, le porteur gagne les égalités. Le perdant est sonné 0,5 s. Une balle qui touche un lutteur casse la lutte : balle au sol, les deux sonnés 0,35 s. Recharge du vol : 8 s. Le reste du terrain continue de jouer. Message `dodge:catch` avec `act: 'press' | 'release'`.
- **Lancer** : état `throw`. La balle part 0,28 s après un appui court (`DODGE.throwWindup`), 0,16 s après une charge (`throwWhip`). L'aide à la visée est recalculée au départ de la balle. Les bots anticipent le déplacement de leur cible (`DODGE_BOTS.lead`).
- **Tir au pied** (`DODGE.kick`, message `dodge:kick` avec `act: 'press' | 'release'`, bouton « Pied » du téléphone) :
  - appui court, frappe en course : la balle part 0,45 s après le relâcher, à 0,5 m de haut, 1,5 fois plus vite ; le joueur avance un peu, puis récupère 0,3 s ;
  - maintenu 0,6 s, retourné acrobatique : départ à 0,6 s, de 1,7 m de haut, 1,8 fois plus vite, balle brûlante comme un Super-Tir ; le joueur reste ensuite au sol 1,3 s, touchable, sans bouger ni attraper ;
  - les modificateurs des lanceurs et les effets de la balle ne changent pas. Les bots frappent du pied environ 15 % de leurs tirs, et ne tentent un retourné que loin de tout adversaire armé.
- **Balle** : vraie pesanteur (`DODGE.gravity`) et rebonds amortis (`bounce`). La vitesse verticale est choisie au départ (`loft`) pour que l'arc arrive à hauteur de poitrine sur le premier joueur, abri ou bord. Aucune règle ne lit la hauteur : trajectoire au sol, vitesse et portées ne dépendent pas d'elle. Elle tourne avec un effet arrière en vol et roule sans glisser au sol (`DodgeArena.tsx`).
- **Attrape** : mêmes règles qu'avant (rayon, fenêtre). Le corps se tourne vers la balle, les deux mains vont la chercher à la hauteur où elle arrive, puis la ramènent à la poitrine ; elle passe ensuite dans la main droite, sans saut. Balle qui arrive sous 0,8 m (`LOW`) : il plonge pour la prendre au ras du sol, puis se relève ou reprend sa course avec elle. `DodgePlayer` est calculé avant son corps (priorité -0,5) : sans cela, le corps lit l'attrape ou le choc avec une image de retard.
- **Bots** : ils courent aux balles du centre au coup d'envoi (hésitation selon le niveau) et contournent les abris. Seul le bot sans balle le plus proche de l'or court après (deux à partir de 5 joueurs) ; les autres prennent une balle normale et gardent leurs distances. Une fois armés, ils visent d'abord le porteur de l'or. Ils ne tirent que sur un adversaire à découvert, sinon ils cherchent l'angle. Sans balle face à un adversaire armé, ils se mettent à couvert, le fauchent ou tentent de lui arracher la balle (selon le niveau). En lutte, ils tapent à 5, 7 ou 9 appuis/s. Ils restent dans la zone sûre.
- **Animations** (`launcherClips.ts`) : tout vient de captures ; seul le bras qui tient la balle reste une pose codée. `scripts/dodge/gestes.mjs` monte les gestes à la durée exacte du jeu.
  - Chocs (`hitF`, `hitB`), fauchage (`downF`, `downB`) et éliminations (`koF`, `koF2`, `koB`, `koB2`) existent dans deux sens : reçu de face (`F`) ou de dos (`B`). Le corps se tourne dans l'axe du choc (`pushX`, `pushZ`). Un Super-Tir donne la chute la plus forte. `recul` : sonné sans avoir été touché.
  - Faucheur : il finit sa course jusqu'au contact, épaule en avant (`tackle`).
  - Ramassage : `pickup` à l'arrêt, `pickupRun` en course, sans ralentir. Il commence dès que la balle est à portée, et la main descend sur elle.
  - Lutte (`tug`) : une horloge pour les deux joueurs, qui tirent tour à tour, à 1,12 m l'un de l'autre, quatre mains sur la balle (affichée à mi-chemin des deux bustes) : celles du voleur vers le dessus, celles du porteur vers le dessous.
  - Mains : la balle repose contre la paume et les doigts se ferment jusqu'à la toucher (`gripBall`). `DodgeContacts` (à monter une fois par partie, après les joueurs) sort les mains du corps d'un adversaire tout proche.
  - Poids : le corps se penche dans l'accélération, le freinage et le virage, et encaisse les chocs sur un ressort (`DodgePlayer.tsx`).
  - Lancer : un style par lanceur (`throw_blaze` : lancer de baseball, `throw_vortex` : frisbee, `throw_spark` : passe de quarterback, `throw_tank` : lancer de gardien), plus `super` (Super-Tir), `kick` et `scissor` (retourné). `THROW_CLIPS` donne pour chacun l'instant du bras armé, du départ et de la fin.
  - Trois temps calés sur la simulation : pendant la charge, l'élan monte jusqu'à l'armé puis tremble ; au relâcher, l'armé rejoint le départ dans le délai exact de la simulation (un appui rapide raccourcit l'élan au lieu de l'accélérer) ; après, l'accompagnement va jusqu'au bout, coupé dès que le joueur bouge ou agit.
  - À l'arrêt, tout le corps suit le clip ; en course, les jambes gardent la foulée captée (second mixeur, `under`) et la rotation du bassin du clip passe dans le buste. Le tir au pied prend toujours tout le corps.
  - La balle quitte la vraie main (ou le pied) et rejoint sa trajectoire en 0,1 s (`DodgeArena.tsx`). Pendant un tir au pied, la balle tenue descend devant le pied. Les deux se mélangent par groupe d'os (jambes, tronc, bras gauche, bras droit) avec un poids lissé. Le temps des clips est piloté par la simulation, et le bassin reste au-dessus de l'anneau du joueur.
- **Abri** (visuel seulement) : un joueur arrêté 0,3 s à moins de 0,5 m d'un abri s'accroupit dos à lui ; il se relève dès qu'il agit ou que l'abri s'enfonce. Il reste touchable comme debout.

`npm run build:dodge-anims` (`scripts/build-dodge-anims.mjs`) cuit les 35 clips de chaque lanceur dans `public/models/dodge/anims/`. Sources : la course de Chat & Souris (à construire avant), la bibliothèque de captures `Blaze_chasing/cascadeur/bibliotheque.glb`, les célébrations de Zumbi, Jin-Soo et Lotus (celle de Vortex est gardée dans `Blaze_chasing/cascadeur/vortex_victoire.glb`), les FBX d'abri et `Goalkeeper Catch.fbx` à la racine, et les lancers de `Throw_animation/` (hors du dépôt). `scripts/build-balls.mjs` construit les balles, dont la balle d'or (source : `Balle_dor/`, hors du dépôt).

**Écran de sélection et podium** (`LauncherPortrait3D.tsx`) : chaque lanceur joue sa boucle captée `sel` (`selection()` dans `scripts/dodge/gestes.mjs`), et sa célébration `dance` au verrouillage et à la première place. Blaze arme et feinte son lancer de baseball ; Vortex passe la balle d'une main à l'autre dans son élan de frisbee ; Spark la lance, la rattrape à deux mains et feinte une passe ; Tank la pose, la ramasse et arme son lancer. `SELECT` (`launcherClips.ts`) dit où est la balle à chaque instant : à changer avec les rythmes de `selection()`.

**Doigts** : `scripts/add-fingers.mjs` les ajoute aux modèles des lanceurs (lancé par `npm run build:launchers`), à partir du maillage de la main. Le majeur et l'annulaire de Blaze sont collés dans son maillage : ils bougent ensemble. `src/three/chase/doigts.ts` ouvre et ferme les mains. Zumbi a une copie à doigts pour Chat & Souris (`public/models/chase/corps_zumbi.glb`) ; `public/models/zumbi.glb`, partagé avec la Boxe, ne change pas.

Outil : `/dev/dodge?n=2..6&arena=plage|toit|gymnase|neon&layout=1..6` (bots seuls, sans salle ; `layout` impose un layout à chaque manche).

## Chat & Souris

Course-poursuite parkour en 1 contre 1, inspirée du chase tag. Cahier des charges : `docs/cahier_de_charges_chase.md`. Simulation dans `src/game/chase/`, rendu dans `src/three/chase/`, écrans dans `src/screens/tv/chase/` et `src/screens/mobile/chase/`.

### Règles

- **Terrain** : 16 × 16 m, sur trois niveaux (sol, 1,2 m, 2,4 m). Départ à gauche (−2,5 ; 6,5) et à droite (6,5 ; −2,5) de l'écran, après le décompte 3-2-1-CHASE !
- **Manche** : 20 s. Le Chat (rouge `#FF2A4B`) doit toucher la Souris (cyan `#00E5FF`). Une capture donne +1 au Chat ; l'écart de hauteur doit être de moins de 1 m. Le Chat est amené en 0,12 s dans le dos de la Souris, l'image se fige 0,4 s au moment où les mains se referment, puis il la soulève et la repose. Si le temps s'écoule, la Souris marque +1.
- **Rôles** : ils s'inversent à chaque manche ; le coin de départ du Chat alterne aussi. Premier à 3 points gagne le duel.
- **Plus de 2 joueurs** : tournoi en rotation. Toutes les paires se rencontrent une fois. L'ordre des duels laisse souffler chacun quand c'est possible. Chaque duel est annoncé à l'avance (« Prochain duel »), avec le classement en cours : 4 s, ou 8 s quand des spectateurs peuvent voter.
- **Classement final** : duels gagnés, puis points, puis capture la plus rapide.
### Spectateurs du tournoi

Un joueur qui attend son duel agit depuis son téléphone (`ChaseSpectator.tsx`) :

- **Pronostic** : pendant l'annonce, il désigne le vainqueur. La TV montre la répartition des votes. Le podium récompense le « Meilleur pronostic ».
- **Encouragements** : pendant la manche, il martèle le bouton de son favori. La jauge de soutien est affichée sous le nom du duelliste, et le public de l'arène s'anime avec elle.
- **Coup de pouce** : jauge pleine, le duelliste gagne +6 % de vitesse pendant 2 s, puis la jauge se bloque 6 s. Mêmes règles pour les deux camps ; un téléphone compte pour 5 appuis par seconde au plus, et la jauge s'adapte au nombre de spectateurs. Réglages `cheer*` et `boost*` dans `config.ts`.

La simulation refuse les votes des duellistes et les places inconnues.

### Arènes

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

### Obstacles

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

### Mouvements

- **Sauter** : vraie parabole ; on passe d'une plateforme à l'autre. Une chute de plus de 1 m finit en roulade, sans dégât.
- **Course** : le sprint se lance seul après 0,8 s en ligne droite (4,6 puis 6 m/s).
- **Demi-tour** : joystick inversé à plus de 135° à pleine vitesse. Le perso garde 35 % de sa vitesse.
- **Regard arrière** : la Souris regarde derrière elle quand le Chat est à moins de 2,5 m dans son dos.
- **Glissade boost** : Glisser à tout moment ; le perso ressort en plein sprint (6,6 m/s pendant la glissade). Recharge de 1,2 s, ignorée par la glissade automatique sous une barre.
- **Trébuchement** : seulement après une fente ratée.
- **Fente du Chat** : 1,5 m en 0,28 s, avec une zone de capture élargie. Ratée, le Chat trébuche sur son élan (environ 0,5 m) et attend 1,2 s avant de recommencer.
- **Esquive / feinte de la Souris** : pas chassé à gauche ou à droite selon le joystick, ou plongeon-roulade si l'on vise devant soi. Insaisissable pendant 0,28 s. Recharge de 2,5 s. Réussie face à une fente : bref ralenti et traînée à la couleur du joueur.
- **Bots** : `nav.ts` découpe chaque niveau en cases de 0,5 m reliées par marche, grimpe, saut et chute, pondérées en secondes. Le Chat prend le chemin le plus rapide ; la Souris va là où son avance est la plus grande.

### Persos et passifs

Leurs modèles texturés sont repris du Dodgeball et de la Boxe (`chars.ts`).

| Perso | Passif |
| --- | --- |
| Blaze | Fente +0,3 m |
| Spark | Fente ratée : trébuchement et recharge −35 % |
| Vortex | Esquive rechargée −30 % |
| Mantis | Sprint +8 %, franchissement plus rapide |
| Zumbi | Glissade +20 %, demi-tour sans perte de vitesse |

### Manette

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

### HUD TV

- **Caméra** : en diagonale. Plan d'ensemble à l'annonce et au décompte, puis suivi du milieu des deux coureurs (hauteur comprise) et gros plan à la capture. Le joystick est tourné de 45° pour que haut reste le haut de l'écran.
- **Résolution** : `PerformanceMonitor` baisse la définition du rendu si la cadence chute.
- **Chrono** : géant ; il passe au rouge et pulse sous 5 s.
- **Bandeau haut** : les deux duellistes, leur rôle et leurs points.
- **Marquage au sol** : cercle rouge et cône de portée de la fente sous le Chat (éteint pendant la recharge), cercle cyan sous la Souris. Aucun texte au-dessus des persos.
- **Bannières** : nom de l'arène au premier départ, « ATTRAPÉ EN XX.XXs ! », « ÉCHAPPÉ ! (20.00s) », « INVERSION DES RÔLES ».
- **Annonce du duel** : vignette et nom de l'arène.

### Animations

`npm run build:chase` (`scripts/build-chase.mjs`) cuit les clips du dossier `Blaze_chasing/` (Mixamo) sur le squelette de jeu, à partir de Blaze. Il les transpose ensuite sur les 5 persos.

- **Sortie** : `public/models/chase/{blaze,spark,vortex,mantis,zumbi}.glb`. Ces fichiers ne contiennent que les animations ; le modèle texturé reste celui du perso.
- **Montage** : `scripts/chase/bibliotheque.mjs` cuit les captures avec leur vrai déplacement (`Blaze_chasing/cascadeur/bibliotheque.glb`) ; `montage.mjs` les découpe, les raccorde et tient les appuis ; `parkour.mjs` et `captures.mjs` décrivent les gestes. La simulation déplace les persos ; le clip ne garde que l'écart avec sa loi de déplacement.
- **Captures** : `plaquage` (Chat lancé ou en fente, dans le dos), `ceinture` (dans le dos, moins vite, ou sans la place de tomber), `face` (Souris tournée vers lui, ou de côté). Les deux corps gardent leur élan et rejoignent un trajet commun (`src/game/chase/prises.ts`, généré). `startCapture` cherche une place libre : il décale, tourne ou raccourcit la scène, le moins possible.
- **Ralenti** : court, au contact (`grabSlow`, `grabSlowTime`), à la place de l'image figée ; la durée totale est la même.
- **Mains** : posées sur la vraie peau de l'autre. `surface.ts` lit au chargement l'épaisseur de chaque perso, os par os ; `tenue.ts` attache chaque paume à un point du corps choisi au contact, ferme les doigts dessus, écarte les coudes et sort du corps ce qui y entre encore (`surfaceHands`). Les deux corps s'écartent selon leur carrure, à l'affichage seulement. Une main peut encore entrer de quelques centimètres un court instant, surtout au contact et à l'impact. Au plaquage, la Souris tombe jambes allongées et rapprochées (`captures.mjs`) : le Chat atterrit dessus et se relève à côté.
- **Corde** : le corps et la corde partagent le même angle ; l'envol part de la vitesse du lâcher, en parabole.
- **Cascadeur** : sa physique a corrigé la hauteur du bassin de la roulade, de la glissade et du demi-tour (`Blaze_chasing/cascadeur/outils/`, appliquée à moitié). Ailleurs elle dégradait bras et jambes : la capture est gardée.
- **Retour arrière** : `Blaze_chasing/avant/` garde les modèles, le code et les scripts d'avant (Chat & Souris et Dodgeball) ; `Blaze_chasing/avant2/`, l'état d'avant les doigts, les prises à la surface et les boucles de sélection.
- **Écart avec le cahier** :
  - pas de FBXLoader à l'exécution : les FBX sont lourds et doivent être reciblés, donc les clips sont cuits au build ;
  - « Swing To Land » n'est pas repris (il finit hissé sur un rebord de 2,4 m) : après l'envol du portique, le perso fait un salto puis une roulade.

Outil : `/dev/chase?n=2..4` (bots seuls, à partir de 3 bots : tournoi) ; `?arena=abidjan|dojo|cargo|stade|random` ; `?screen=select` affiche l'écran de choix.

## Le Relais des Lanternes

Jeu de plateforme en duo : deux équipes, chacune son tour, 1 à 6 joueurs.

### Déroulé

- **Salon** : l'hôte choisit la map et 5, 7 ou 9 sections (`relais:settings`). « Surprise » tire une map au lancement, puis de nouveau à « Rejouer » ; le serveur fait le tirage. Les bots s'ajoutent tout seuls pour compléter les équipes : 2 contre 2 jusqu'à 4 joueurs prêts, 3 contre 3 au-delà (`relaisBots`). Ils n'ont pas de niveau de difficulté.
- **Choix** : perso et équipe, 25 s. Les premiers arrivés commencent ensemble. « Changer d'équipe » échange tout de suite avec un bot d'en face ; entre joueurs, l'échange se fait quand les deux le demandent. Deux équipiers n'ont jamais le même perso. Règles dans `src/game/relais/choix.ts`.
- **Persos** : Blaze, Spark, Vortex, Koffi et Zumbi, tous avec les mêmes capacités. Seul le rôle change la vitesse et le saut.
- **Salle d'essai** : avant la première section, chaque équipe qui compte au moins un humain franchit deux petits murs. Les rôles s'échangent entre les deux : chacun fait la courte échelle et tire la corde des deux côtés. Ni chrono ni score, 25 s au plus ; l'hôte peut la passer, « Rejouer » ne la relance pas. Phase `ESSAI` de `sim.ts`, terrain `ESSAI_SECTION` de `level.ts`.
- **Partie** : à trois par équipe, un joueur se repose à chaque section, à tour de rôle. Un téléphone coupé est remplacé par un bot jusqu'à son retour, pour ne pas bloquer son équipier.
- **Podium** : temps total et temps de chaque section par équipe, orbes et chutes de chacun. « Rejouer » garde équipes et persos.

### Maps

| Map (`?map=`) | Sections propres | Mécaniques |
| --- | --- | --- |
| Crépuscule (`crepuscule`) | 1 à 9 | pont mobile, portes, balançoires, monte-charge, mur |
| Toits enneigés (`neige`) | 10 toits glissants, 11 treuil, 12 pont de glace, 13 pagode, 14 gong de minuit | toits en pente où l'on freine moins ; treuil : l'Ancre enroule la corde et ramène le Sauteur ; glaçons qui tremblent puis tombent |
| Bains de pierre (`bains`) | 15 radeaux, 16 baquets, 17 vanne, 18 bassins jumeaux, 19 gong des vapeurs | radeau qui dérive et s'enfonce sous le poids ; baquet qui coule si l'on y reste ; vanne : l'Ancre fait monter l'eau, qui soulève les radeaux |
| Canyon de bambous (`canyon`) | 20 pont de corde, 21 roue, 22 engrenages, 23 cascade, 24 gong du canyon | roue de pierre à crans, entraînée par la manivelle de l'Ancre ; pont de corde qui plie et se balance ; cascade par vagues, qui repousse |

- Une partie de 5 ne joue que les sections de sa map. À 7 et 9, elle emprunte 2 puis 4 sections du Crépuscule (4 à 9), habillées avec le décor de la map.
- Terrain : `src/game/relais/maps/`. Noms et images : `MAP_INFO` (`textes.ts`), images dans `public/lobby/` (captures du jeu).
- Allure : `src/three/relais/themes.ts` (ciel, brume, lumières, astre, particules) et `habits.ts` (décor posé sur le terrain). Eau, cascades et vapeur : `Eau.tsx` ; neige au sol : `Neige.tsx` ; éclaboussures et éclats : `Gerbes.tsx`. Seules les pièces de la map jouée sont chargées.

### Écran TV

Un bandeau par équipe (portraits, rôles, temps, « Piège prêt »), un médaillon au centre (section, chrono, orbes) et un seul conseil en bas. Il s'adresse au joueur qui bloque l'équipe, à la première rencontre d'un geste ou après 3 s sans progrès. Une marque au sol, à la couleur du joueur, montre où aller (`Marques.tsx`). La corde dorée brille plus à chaque traction. Portraits : `public/relais/portraits/`, rendus depuis les modèles.

### Téléphone

- Joystick, **Action** et **Sauter**. En haut, la prochaine chose à faire ; seul le bouton utile s'allume. Un appui sans effet dit pourquoi (`pourquoi`, `sim.ts`).
- Les consignes viennent de `src/game/relais/guide.ts`, calculées à chaque instant pour les 24 sections et la salle d'essai. Toute nouvelle mécanique y ajoute la sienne.
- Équipe qui attend : choisir le piège, puis le déclencher une fois.
- Messages : `relais:pick`, `relais:team`, `relais:btn` (boutons tenus), `relais:trap` ; la TV envoie `relais:select`, `relais:state` (10 fois par seconde) et `relais:result`. Écrans : `src/screens/tv/relais/` et `src/screens/mobile/relais/`.

### Page d'essai

`/dev/relais`, au clavier, sans salle ni téléphone (développement uniquement).

- Adresse : `?joueurs=0|1|2` (humains dans l'équipe A, 1 par défaut ; les bots tiennent les autres places), `?niveau=5|7|9` (5 par défaut), `?map=crepuscule|neige|bains|canyon`, `?section=1..24` (une seule section du catalogue), `?essai=1` (commence par la salle d'essai), `?persos=zumbi,blaze` (persos de l'équipe A).
- Joueur 1 : ZQSD, action E. Joueur 2 : flèches, action Entrée. À un joueur, Tab change de perso. Pendant le tour adverse : 1, 2 ou 3 choisit le piège, Espace le déclenche. Espace passe aussi l'introduction.

### Règles et terrain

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

## Son

Les effets sonores et les ambiances du quiz sont synthétisés en direct (WebAudio) : `src/audio/`.

### Musique

Chaque arène a son thème, comme les stages d'un jeu de combat. Ce sont des morceaux libres (CC0 ou CC-BY) téléchargés sur OpenGameArt et incompetech. Auteurs, licences et liens : [`public/music/CREDITS.md`](public/music/CREDITS.md).

| Jeu | Arène | Fichier | Morceau |
|---|---|---|---|
| Boxe Royale | Cascades | `boxe/cascades.mp3` | Epic Boss Battle, Juhani Junkala |
| Boxe Royale | Temple | `boxe/temple.mp3` | Mountain Emperor, Kevin MacLeod |
| Boxe Royale | Tokyo | `boxe/tokyo.mp3` | JRPG Epic Rock Battle Theme #1, HydroGene |
| Boxe Royale | Métro | `boxe/metro.mp3` | To The Streets, FoxSynergy |
| Boxe Royale | Néon | `boxe/neon.mp3` | Orbital Colossus, Matthew Pablo |
| Dodgeball | Plage | `dodge/plage.mp3` | Lagoa v2, Kevin MacLeod |
| Dodgeball | Toit | `dodge/toit.mp3` | Planet Man, p0ss |
| Dodgeball | Gymnase | `dodge/gymnase.mp3` | Megasong, Emma_MA |
| Dodgeball | Néon | `dodge/neon.mp3` | Fighting Back, SplitDish Media |
| Chat & Souris | Abidjan | `chase/abidjan.mp3` | Freddy's Menagerie, Kevin MacLeod |
| Chat & Souris | Dojo | `chase/dojo.mp3` | Taiko drums, congusbongus |
| Chat & Souris | Cargo | `chase/cargo.mp3` | Problems, F@ck off!, Alexandr Zhelanov |
| Chat & Souris | Stade | `chase/stade.mp3` | Black Rock, marcelofg55 |
| Tous | Menus, sélection | `select.mp3` | Movement Proposition, Kevin MacLeod |
| Tous | Victoire (une fois) | `victory.mp3` | Victory Theme for RPG, cynicmusic |

Fonctionnement (`src/audio/music.ts`, table des fichiers dans `src/audio/tracks.ts`) :
- le morceau est lu en flux par un élément `<audio>` branché sur le bus musique : même volume et même bouton muet que le reste ;
- il est mis en cache pendant l'écran de chargement, puis boucle pendant toute la manche ;
- fondu de 0,6 s entre deux morceaux ;
- fin de manche (10 dernières secondes en boxe et dodge, 5 en chase) : la piste accélère de 6 % sans changer de hauteur ;
- si un fichier manque ou ne charge pas, l'ancien thème synthétisé est joué à la place.

Remplacer un morceau : poser un autre MP3 au même chemin dans `public/music/`, puis mettre à jour `CREDITS.md`. Pour garder les mêmes réglages (−16 LUFS, MP3 128 kbit/s, silences coupés) :

```sh
ffmpeg -i source.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-16:TP=-1.5" -ac 2 -ar 44100 -c:a libmp3lame -b:a 128k -map_metadata -1 public/music/boxe/neon.mp3
```

Licences acceptées : CC0, CC-BY 3.0 et 4.0. Pas de NC (non commercial), SA (partage à l'identique) ni ND (pas de modification).

### Voix


Les répliques des boxeurs (entrée, spéciale, victoire, K.O.) sont des mp3 dans `public/voices/<perso>/`, générés par ElevenLabs avec `npm run build:voices` (clé `ELEVENLABS_API_KEY` dans `.env`, voix dans `scripts/voice-ids.json`). Le script ne génère que les fichiers manquants : pour refaire une réplique, supprimer son mp3. Ken a en plus :

- 4 kiai (`kiai1` à `kiai4`), joués sur ses techniques et ses coups lourds ou finaux de combo : variante au hasard, jamais deux fois la même d'affilée, un cri au plus toutes les 0,6 s (`KIAI` et `speakKiai`, `src/audio/voices.ts`) ;
- `sweep` (« Au sol ! »), en réserve : il n'a plus de balayage depuis son kit capturé.

Zumbi a aussi une réplique `sweep` (rasteira), dans `public/voices/zumbi/`.
Le navigateur bloque le son jusqu'au premier geste : sur la TV, cliquer la pastille « Cliquez pour activer le son ».
Touche **M** ou la même pastille pour couper / remettre le son (choix mémorisé).

## Tester TV + manette sur un seul PC

Ouvrir `/tv` dans une fenêtre, puis `/play?room=<code>` dans une **autre fenêtre** : un onglet caché met le rendu en pause. Un joueur seul ajoute un bot depuis le salon de sa manette.
En développement, le bouton « Simuler état » de la manette force Normal / Étourdi / Danger / K.O. Il n'apparaît pas dans le build de production.

## Structure

- `server/` — serveur de salle : logique (`room.ts`), branchement Socket.io dans Vite (`plugin.ts`).
- `src/net/` — protocole (`protocol.ts`) client réseau (`bus.ts`), liaison directe (`direct.ts`) et tri des ordres reçus (`inbox.ts`).
- `src/game/` — boxe (`config.ts`, `sim.ts`), quiz, dodge (`dodge/`), chase (`chase/`).
- `src/game/characters.ts` — les 9 boxeurs : apparence, statistiques, bonus.
- `src/game/kits.ts` — coups, boutons et combos de chaque boxeur.
- `src/game/arenas.ts` — arènes de Boxe Royale : fiches et tirage.
- `src/three/` — scènes 3D : ring / boxeurs, dodge, chase, portraits, effets.
- `src/three/boxe/` — décors, rings et toiles des arènes de Boxe Royale.
- `src/three/chase/` — outils de décor communs aux jeux (`kit.ts`, `paint.ts`, `scenery.tsx`, `japan.ts` pour l'architecture japonaise).
- `src/audio/` — moteur WebAudio, effets sonores, musique.
- `src/screens/tv/` — écrans TV (HUD à l'échelle 1920×1080).
- `src/screens/mobile/` — écrans manette (paysage, multi-touch, vibrations).
