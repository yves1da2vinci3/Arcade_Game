# Boxe Royale

Cahier des charges : [`cahier_de_charges.md`](cahier_de_charges.md). Modèles 3D des boxeurs : [`modeles-3d.md`](modeles-3d.md).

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

Chaque style a sa garde, ses appuis, son rebond (`src/three/boxe/boxer/styles.ts`).

**Capoeira.** Ken était capoeiriste avant de passer au karaté. Son ancien style sert maintenant à Zumbi : garde `CAPOEIRA_STYLE` avec l'esquiva (`styles.ts`), ginga animée (`ANIMATED_STANCE`), danse `capoeiraDance` et entrée `CAPOEIRA_ENTRANCE` en repli (`showClips.ts`), spéciale sonore `CAPOEIRA_SPECIAL` (`sfx.ts`), clips `clips/capoeira.ts` (base de ses clips de repli).

## Coups et combos

Chaque boxeur a son propre kit de coups (`src/game/boxe/kits.ts`), selon son art martial. La manette a 5 boutons d'attaque :

- **GAUCHE** et **DROITE** : les deux coups de base du boxeur ;
- **2 techniques**, à recharge courte (2,2 à 4 s) ;
- **1 spéciale**, à recharge longue (8 s, à moitié chargée au début de chaque manche). Secouer le téléphone la lance aussi.

| Boxeur | GAUCHE | DROITE | Technique 1 | Technique 2 | Combos (G / D) |
| --- | --- | --- | --- | --- | --- |
| Titan | Jab | Direct | Crochet au corps (vide l'endurance) | Uppercut | Le Marteau G G D · Un-Deux-Trois G D G · Démolisseur D G D |
| Nova | Jab | Direct | Latéral (repousse loin) | Coup de pied volant (élan de 1,6 m, brise la garde, fait tomber) | Éventail G G D (fin : circulaire) · La Toupie G D D (fin : coup de pied sauté) · Expulsion D G D (fin : double coup de pied, deux touches, repousse loin) |
| Flash | Jab | Low kick (ralentit) | Crochet | Superman punch | Un-Deux-Low G G D (direct et crochet au foie, puis low kick lourd) · La Feinte G D G (corps, corps, crochet à la tête) · Coup de Foudre D G D (uppercut et droite par-dessus, puis high kick) |
| Kobra | Coude montant | Coude horizontal (repousse) | Clinch du Cobra (genou, brise-garde, vide l'endurance) | Grand coup de pied du Cobra (course d'élan, repousse loin) | La Morsure Rapide G G D (teep, puis pied retourné) · Tempête de Coudes G D G (coude plongeant, puis genou volant) · Brise-Côtes D G D (genou montant, puis middle kick) |
| Ken | Seiken-zuki (jab au corps) | Gyaku-zuki | Kakato-otoshi (talon en hache : brise-garde) | Ushiro-mawashi-geri (tournant à la tête, repousse loin) | Sanbon G D D (fin : ushiro-geri, coup de pied arrière, repousse loin) · Kumite D G D (fin : crochet plongeant) · Osu G G D (kagi-zuki, puis mae-geri : pied poussé, vide l'endurance) |
| Koffi (`mantis`) | Pique rapide | Crochet poignet | Balayage tournant (jambe tendue au ras du sol : fait tomber) | Crochet descendant (bond, puis poing marteau) | Piques G G D (fin : uppercut) · Jambes G D G (fin : coup de pied latéral) · Ciseaux D G D (fin : coude croisé, repousse) |
| Lotus | Poing en chaîne | Croissant intérieur (coup de pied haut, long) | Posture du Lotus (contre : coup reçu = projection) | Fauchage du Lotus (balayage : fait tomber) | Lien Wan Kuen G G G · Porte ouverte G D G · Fleur de Lotus D G D |
| Jin-Soo | Coup de pied ivre | Coupe de vin (crochet puis backfist, deux touches) | Roulade ivre (balayage : fait tomber) | Roue de l'ivrogne (roue, deux touches, fait tomber) | La Gourde qui roule G G G (fin : chute de l'ivrogne) · Sourire de l'ivrogne G G D (fin : coup de pied plongé) · Retour de bâton D G D (fin : gourde en massue) |
| Zumbi | Martelo (fouetté rapide) | Bênção (pied poussé, repousse) | Rasteira (balayage : fait tomber) | Meia-lua de compasso (main au sol, lourd, brise la garde) | La Roda G D D (fin : armada) · Malandro D G D (fin : martelo do chão, brise la garde) · Au Tapis G G D (fin : rasteira, fait tomber) |

Koffi (`mantis`) pratique la boxe de la mante à mains nues : mains en crochet, fentes basses, postures sur une jambe. Ses coups, sa garde, ses déplacements et son esquive viennent d'un moine Shaolin filmé (`video-to-motion/output/monk_gvhmr`, usage non commercial) et sont posés par `scripts/build-mantis-cascadeur.mjs` ; données et outils dans `Mantis/cascadeur/`. Dans un combo, chaque coup commence sur la pose où le jeu coupe le précédent : si `CLIP_AT` ou la récupération d'un coup change, refaire le raccord du coup suivant. Entrée (`entrance`) : bras ouverts, balayage des crochets, posture basse, puis la garde. Victoire (`dance`) : grand cercle des mains, poing contre paume devant la poitrine, pose tenue où seul le corps respire (`danceHold`). Son modèle (corps moulant, tête nue), sa rafale, sa victoire et ses réactions aux coups viennent du Studio 3D (projet `koffi_v2`) ; relivrer depuis ce projet remettrait l'ancien style ; l'ancien Koffi à capuche reste dans le projet `koffi`. `clips/mantis.ts` ne sert que de repli quand un clip manque au modèle. Sa parade suit les règles de `mods.parry` ci-dessous ; son geste est `look.mocap.parry`, déclenché par `parryT`. Pour le reconstruire : `npm run build:mantis`. Modèle d'avant : `Mantis/mantis_before_cascadeur.glb`.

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

Zumbi (capoeira) ne frappe qu'au pied. Tous ses coups sont joués par la mocap Mixamo de son modèle (`look.moveClips`, voir [`modeles-3d.md`](modeles-3d.md)) ; les clips de poses de `clips/zumbi.ts` (repris de `clips/capoeira.ts` et du taekwondo, recalés sur les impacts de la mocap par `retime`) ne servent que pendant le chargement. Sa spéciale, la Roda de Fogo, enchaîne en 3,2 s une roue vers l'adversaire (aú, une touche par jambe), une armada, puis une meia-lua de compasso arrière qui fait tomber. Les trois premières touches ne repoussent presque pas, et Zumbi se tient à la portée réelle de son pied (`MoveDef.close: 1.15`) : les quatre pieds arrivent sur l'adversaire. Le coup est suivi (`MoveDef.track`, `sim.ts`) : jusqu'à la dernière touche, Zumbi reste tourné vers l'adversaire le plus proche. Lancé à portée, il le poursuit dès le début de la roue (`MoveDef.chase`, réservé à ce coup), même si l'adversaire marche. Seul un dash permet d'esquiver ; lancée de trop loin, la spéciale reste dans le vide.

Esquiva (`mods.lowGuard`, `sim.ts`) : quand la garde est tenue depuis 0,15 s au moins (`LOW_GUARD_DOWN`), Zumbi est accroupi très bas. Les coups hauts (hauteur ≥ 1,3, hors balayage et spéciale) passent au-dessus de lui, comme l'esquive passive de Jin-Soo : aucun dégât, la riposte s'ouvre et la manette affiche « Esquivé ! ». Les coups bas et moyens sont bloqués normalement.

Nova (taekwondo) frappe des poings avec ses coups de base et finit ses combos au pied. Tous ses coups sont joués par la mocap Mixamo de son modèle (`look.moveClips`, voir [`modeles-3d.md`](modeles-3d.md)) ; les clips de poses de `clips/nova.ts` (repris de la boxe, du taekwondo et de Jin-Soo, recalés sur les impacts de la mocap par `retime`) ne servent que pendant le chargement. Sa spéciale, le Pas de Comète, est le Hurricane Kick : un tourbillon aérien qui avance, quatre touches, la dernière repousse. Sa suite Expulsion finit sur un double coup de pied de taekwondo (deux touches, la seconde repousse loin) : son T1, le latéral, n'y est plus rejoué.

Ken (Kyokushin) : striker lourd, posture basse. Tous ses coups sont joués par des animations de son modèle (`look.moveClips`, voir [`modeles-3d.md`](modeles-3d.md)) : mocap Mixamo, et crochet, coup de pied marteau, coup de pied arrière et pied poussé repris du mannequin Unreal. Aucun de ses coups ne rejoue une animation de Nova, et ses suites ne rejouent pas ses techniques T1 et T2. Les clips de `clips/ken.ts` (ses anciens clips de karaté de `clips/karate.ts`, recalés par `retime`) ne servent que pendant le chargement. Sa spéciale, Ichigeki, est un coup de pied en vélo : il s'élance, pédale deux fois en l'air et retombe en garde. Quatre touches, la dernière met au tapis.

Jin-Soo (Zui Quan) : tous ses coups sont joués par des animations de son modèle (`look.moveClips`, voir [`modeles-3d.md`](modeles-3d.md)) : mocap Mixamo, un backfist repris d'un autre squelette, et des gestes faits main. Les clips de poses de `clips/jinsoo.ts` (ses anciens clips de `clips/drunken.ts`, recalés sur les impacts par `retime`) ne servent que pendant le chargement. Poings et pieds alternent : GAUCHE donne un coup de pied, DROITE la Coupe de vin, un crochet suivi du revers du même poing (deux touches).

Dans les suites G G G et G G D, le coup du milieu est le crochet seul (`crochet`), pour garder trois touches en trois appuis. « Retour de bâton » (D G D) s'ouvre sur la Coupe de vin et fait donc quatre touches. Le coup final d'une suite garde au moins l'atténuation d'une suite de trois touches (×0,8, `sim.ts`), donc sa majoration tient.

« La Gourde qui roule » finit sur la chute de l'ivrogne, faite main : il bascule en arrière, une main au sol, et le pied part du sol. Le coup de pied plongé (Drop Kick) finit « Sourire de l'ivrogne ». Le piège annule vers le genou volant, qui fait tomber.

Sa spéciale, les Huit Immortels, s'ouvre sur une gorgée à la gourde (sans touche). Elle enchaîne ensuite quatre coups de gourde tenue comme une massue, puis le coup de pied plongé qui fait tomber. Elle est suivie (`MoveDef.track`, comme la Roda de Fogo de Zumbi). Mécaniques de l'ivresse (`sim.ts`) :
- **tangage** (`mods.sway`) : le buste tangue sur une période de 2,6 s (`Fighter.swayT`, `swayLean`). Le rendu lit la même horloge, donc ce qu'on voit est ce que la sim compte. Par-dessus l'idle ivre capturé, ce penché est ajouté au buste après l'animation (`BoxerRig.sway`, `GltfBoxer`) ;
- **esquive passive** : au repos, sans garde, penché en arrière (un tiers du temps environ), les coups hauts (hauteur ≥ 1,3, hors balayage et spéciale) passent dans le vide. La riposte s'ouvre, et la manette affiche « Esquivé ! » ;
- **marche titubante** : la vitesse oscille entre 0,8× et 1,2× ;
- **contre** (`mods.counterHit`) : +20 %, en plus des 15 % communs, sur un adversaire en plein démarrage de coup (mot « CONTRE ! ») ;
- **piège de l'ivrogne** (`mods.trap`) : si GAUCHE touche, DROITE pressé entre 60 et 85 % du coup l'annule vers le coup de pied plongé, qui fait alors tomber (coup `piege` du kit). Pressé plus tôt, l'appui attend dans le tampon que la fenêtre s'ouvre. Aucun combo ne commence par G D, et un combo qui continue par DROITE passe avant le piège (le pied ivre au milieu de « Retour de bâton »). En fin de combo, le coup de pied plongé ne fait pas tomber.

## Frames

Chaque coup a ses temps propres, en images à 60 par seconde, dans `src/game/boxe/kits.ts` : `f: [démarrage, récupération, avance si touché, avance si bloqué]`. Une avance négative veut dire que l'attaquant est libre après sa cible, donc punissable. L'entraînement affiche ces valeurs pour le dernier coup.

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

## Combos

Un combo est une suite de 3 appuis GAUCHE / DROITE. Chaque appui joue un coup différent (la suite « D G D » de Titan : direct, crochet, uppercut). Règles (`src/game/boxe/sim.ts`) :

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

Chaque touche peut avoir ses propres réglages (`fx`, type `HitTune` dans `kits.ts`) : hauteur, côté, famille du coup, réaction de la cible, arrêt sur image et secousse de la caméra. Seul Flash s'en sert : arrêt et secousse montent jusqu'au coup final. Sans `fx`, les règles communes s'appliquent.

Plusieurs joueurs peuvent prendre le même boxeur : l'anneau au sol et l'étiquette gardent la couleur du joueur.
Les modèles 3D (`src/three/boxe/boxer/`) servent à la fois au ring et aux portraits des écrans de sélection.

## Règles du duel

Le cœur du combat est un triangle : **le coup bat la saisie, la saisie bat la garde, la garde bat le coup**. Tous les réglages sont dans `RULES` (`src/game/boxe/config.ts`).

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

## Arènes de Boxe Royale

L'hôte choisit l'arène au salon, sur son téléphone (`boxe:settings`, réglage `RoomView.boxe`). Avec **Aléatoire** (par défaut), elle change à chaque partie, sans jamais se répéter deux fois de suite (`pickBoxeArena`). L'entraînement utilise la même arène. Seul le décor change : le ring garde ses dimensions, ses cordes et ses règles.

| Arène | Décor | Animé |
| --- | --- | --- |
| Les Cascades (`cascades`) | Ring turquoise sur un piton de pierre, deux falaises, pont de pierre, pont suspendu, tribunes de bois sous des toiles | Chutes d'eau, rivière, embruns, arc-en-ciel, fanions |
| Temple de la Lune (`temple`) | Estrade de bois sculpté, cour dallée, galeries, pagode, pavillon, torii, lions de pierre, pleine lune | Feu de trois braseros, pétales, lanternes |
| Toit de Tokyo (`tokyo`) | Ring à tubes cyan et magenta, gradins, terrasses vitrées, portique et cube vidéo, tours allumées | Écrans géants, faisceaux, drones, guirlandes |
| Station fantôme (`metro`) | Ring d'acier grillagé, arcade de brique, quais, voie, deux rames, charpente rivetée | Étincelles, fumée, poussière, faisceaux |
| Salle néon (`neon`) | La salle d'origine | Néons, public |

- **Fiches et tirage** : `src/game/boxe/arenas.ts`. Vignettes dans `public/boxe/arenas/`, images de référence dans `docs/ref/boxe-arena-*.jpg`.
- **Décors** : un fichier par arène dans `src/three/boxe/envs/`, réunis dans `scenes.ts`, sans modèle à charger. Chacun décrit un `ArenaScene` (`theme.ts`) : décor, thème du ring (toile, cordes, estrade), reflets, halo, vignettage et plan large. Les toiles sont peintes dans `mats.ts`, les pièces de ring sont dans `ringKit.ts`, les effets communs dans `common.tsx`.
- **Plan large** : chaque manche s'ouvre sur le cadrage de l'image de référence, puis la caméra descend vers le combat avant le gong. Le nom de l'arène s'affiche en bas à gauche à la manche 1. Pendant ce plan, le groupe `Lift` abaisse le portique et le fond peint ; il les remonte ensuite hors du cadre de combat.
- **Cadrage à respecter** : rien de haut entre la caméra et le ring (|x| < 10 et z > 4,5 en coordonnées du monde).
- **Spéciale** : tout ce qui doit s'éteindre va dans `<Dim>` (lumières, et fonds peints marqués `userData.dim`).

Outil : `/dev/train?arena=cascades|temple|tokyo|metro|neon`.

## Entraînement et esquives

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
| Titan | Une capture par direction (`look.mocap.dash.dirs`) : plongée sous le coup vers l'avant, saut en arrière, pas de côté tête rentrée ; pendant le chargement et pour le patin : pas chassé lourd |
| Nova | Saut pivoté |
| Flash | Une capture par direction, comme Titan ; pendant le chargement : slip arrière-latéral |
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
Vrai match contre un bot : `/dev/train?char=titan&vs=nova&bot=fort` ; `&auto=1` fait aussi jouer un bot à la place de `char`, `&entrance=1` ajoute les entrées. Sert au tournage de la vidéo promo (`arcade-party-promo/`), qui peut aussi imposer la caméra par `window.__cine` (`src/three/commun/cine.ts`).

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
