# Son

Les effets sonores et les ambiances du quiz sont synthétisés en direct (WebAudio) : `src/audio/`.

## Musique

Chaque arène a son thème, comme les stages d'un jeu de combat. Ce sont des morceaux libres (CC0 ou CC-BY) téléchargés sur OpenGameArt et incompetech. Auteurs, licences et liens : [`public/music/CREDITS.md`](../public/music/CREDITS.md).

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

## Voix

Les répliques des boxeurs (entrée, spéciale, victoire, K.O.) sont des mp3 dans `public/voices/<perso>/`, générés par ElevenLabs avec `npm run build:voices` (clé `ELEVENLABS_API_KEY` dans `.env`, voix dans `scripts/voice-ids.json`). Le script ne génère que les fichiers manquants : pour refaire une réplique, supprimer son mp3. Ken a en plus :

- 4 kiai (`kiai1` à `kiai4`), joués sur ses techniques et ses coups lourds ou finaux de combo : variante au hasard, jamais deux fois la même d'affilée, un cri au plus toutes les 0,6 s (`KIAI` et `speakKiai`, `src/audio/voices.ts`) ;
- `sweep` (« Au sol ! »), en réserve : il n'a plus de balayage depuis son kit capturé.

Les jeux de cartes ont un annonceur : dix mots dans `public/voices/cartes/` (`src/audio/cartes.ts`). Leur musique et leurs bruits sont synthétisés.

Zumbi a aussi une réplique `sweep` (rasteira), dans `public/voices/zumbi/`.
Le navigateur bloque le son jusqu'au premier geste : sur la TV, cliquer la pastille « Cliquez pour activer le son ».
Touche **M** ou la même pastille pour couper / remettre le son (choix mémorisé).
