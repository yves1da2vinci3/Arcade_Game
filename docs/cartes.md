# Jeux de cartes

Trois jeux sur le même moteur : **Card Rush** (quatre couleurs, à la manière du Uno), **8 Américain** (jeu de 52) et **Kem's** (deux contre deux). La TV est la table, le téléphone ne montre que la main du joueur. 2 à 6 joueurs, téléphone en portrait. Images de référence : `docs/ref/cartes-{rush,huit,kems}.jpg`. Cahier des charges : [`cahier_de_charges_cartes.md`](cahier_de_charges_cartes.md).

## Déroulé

- **Salon** : jeu, règles, partie (manches ou points, temps), paquet, bots. Les valeurs permises sont dans `CARTES_CHOIX` (`src/game/cartes/types.ts`) ; le serveur refuse les autres. La première de chaque liste est celle par défaut.
- **Choix** : une mascotte du quiz par joueur, 25 s. Au Kem's, aussi l'équipe : « Changer » échange tout de suite avec un bot, ou avec un joueur qui le demande aussi. L'hôte peut mélanger les duos tant que personne n'est prêt.
- **Partie**, puis **podium**. « Rejouer » garde joueurs et mascottes. L'hôte peut choisir un autre des trois jeux sur le podium, sans repasser par le salon.
- **Kem's** : toujours quatre. Les bots complètent ; à plus de quatre, les premiers arrivés jouent et les autres regardent.

## Règles fixées

- **Cumul** : +2 sur +2, +4 sur +2 ou +4, jamais +2 sur +4. Au 8 Américain, l'As et le 2 (en option) se cumulent entre eux.
- **7 et Valet** : le 7 saute un tour ou inverse le sens (au choix), le Valet fait l'autre. À deux, inverser fait rejouer.
- **Distribution** : 7 cartes, ou 8 au 8 Américain à deux ou trois joueurs.
- **Dernière carte** (Card Rush) : le bouton apparaît quand il reste une carte. Après 2 s, les autres voient « Oubli ! », valable jusqu'au tour suivant du joueur. Pénalité : deux cartes.
- **Pioche** : une carte ; si elle est jouable, on la pose ou on la garde. Temps écoulé : pioche automatique. Pioche vide : la défausse est remélangée, sauf la carte du dessus.
- **Kem's** : la première annonce reçue par la TV fige la manche. Contre faux : pas de point perdu, mais l'équipe ne contre plus de la manche. Contre un double carré, le contre échoue de la même façon. Centre renouvelé après 6 s sans échange, ou par vote. Deux joueurs veulent la même carte : le premier l'a.
- **Équipier bot** : le téléphone dit quel geste guetter ; sa mascotte le fait sur la TV, parmi d'autres. Le joueur prévient un bot avec « Signe ». Les bots d'en face peuvent le remarquer, selon leur niveau.
- **Joueur absent** : coupé, son tour attend 15 s, puis un bot joue jusqu'à son retour. Présent mais inactif plusieurs tours de suite : un bot joue aussi, jusqu'à son prochain appui.

## Secret des mains

La TV tient la partie. Elle envoie à tous l'état de la table (`cartes:etat`, sans aucune main) et à chaque téléphone la sienne (`cartes:main`, adressée à une place par le serveur : `CONSOLE_TO_SLOT`, `protocol.ts`). Sur la TV, les cartes des joueurs sont toujours de dos. Au Kem's, le téléphone ne vibre pas quand on obtient un carré : le bruit le trahirait.

## Code

- `src/game/cartes/` : `defausse.ts` (Card Rush et 8 Américain), `kems.ts`, `bots.ts`, `equipes.ts`, `paquets.ts`, `resultat.ts`, `textes.ts` (noms, couleurs, phrases). Sans affichage, tirage reproductible.
- `src/components/cartes/` : `Carte.tsx` (toutes les faces, dessinées en SVG), `Tete.tsx` (mascotte, ses gestes et ses effets).
- `src/screens/tv/cartes/` : `TvCartes.tsx` (20 pas par seconde, 8 états), `TableDefausse.tsx`, `TableKems.tsx`, `Vols.tsx` (cartes en vol), `reactions.ts` (quel moment déclenche quelle réaction, jamais deux fois la même variante de suite), `partie.ts` (moteur, bots, absents).
- `src/screens/mobile/cartes/` : choix, manette de défausse, manette de Kem's, podium.
- `src/audio/cartes.ts` : bruits et réactions synthétisés, dix mots d'annonceur dans `public/voices/cartes/`.

## Images

- Tables : `public/cartes/tables/`, rendues dans Blender par `scripts/cartes/tables.py`, puis `tables.mjs`. Les néons sont à part (`-neon.webp`, un masque) : le jeu les teinte. L'anneau de Card Rush est dessiné en CSS et SVG.
- Dos : `public/cartes/dos/`, captures de `/dev/cartes?sujet=dos&qui=classique|arcade|neon|rush`.
- Figures du paquet Arcade : bustes des boxeurs (`/dev/cartes?sujet=figure&qui=titan`), assemblés par `scripts/cartes/figures.mjs`.
- Figures du paquet Classique : « English pattern », Dmitry Fomin, Wikimedia Commons, domaine public (CC0).
- Images du salon : `public/cartes/jeux/`, faites par `scripts/cartes/jeux.mjs`.

## Essais

- `npm run check:cartes` : des milliers de parties entre bots, toutes les options ; aucune carte perdue ni en double, aucune partie bloquée.
- `npm run check:room` : la main d'un joueur n'arrive jamais sur un autre téléphone, Kem's toujours à quatre, changement de jeu au podium.
- `/dev/table?jeu=huit|rush|kems` : partie entre bots, sans salle (développement uniquement). `&n=2..6` joueurs, `&paquet=classique|arcade|neon`, `&fin=1` une manche, `&podium=1` la fin de partie, boutons pour déclencher chaque réaction. `&tetes=1` : tous les effets sur les neuf mascottes.
