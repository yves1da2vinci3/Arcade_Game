/**
 * Chargement de la console à l'ouverture de /tv (écran TvBoot) : tout ce dont les jeux auront besoin, pour qu'aucun
 * perso n'apparaisse en blocs (modèle de repli tant que son glb charge) et qu'aucun écran n'attende son code.
 *   - le code des écrans des 6 jeux : leurs modules lancent, en tête, le chargement de tous les glb
 *     (`useGLTF.preload` : boxeurs et patin, lanceurs, balles, bonus, coureurs), suivi par le gestionnaire de
 *     chargement de three (`useProgress` de drei) ;
 *   - les images (cartes des jeux, vignettes d'arène, thèmes et mascottes du quiz, portraits des lanceurs) ;
 *   - les voix des boxeurs, mises en cache HTTP (décodées au moment de jouer : il faut un AudioContext).
 * Un fichier en erreur compte comme fait : le chargement ne bloque jamais la soirée.
 */
import { useProgress } from '@react-three/drei'
import { CHARACTER_IDS } from '../../game/boxe/characters'
import { GAMES } from '../../game/games'
import { arenaChoices } from '../../game/arenaCatalog'
import { AVATARS, THEMES } from '../../game/quiz/catalog'
import { LAUNCHERS } from '../../game/dodge/launchers'
import { JEU_INFO } from '../../game/cartes/textes'
import { MOTS_CARTES, urlMot } from '../../audio/cartes'
import { voiceUrls } from '../../audio/voices'

export interface BootProgress {
  /** 0..1, ne recule jamais. */
  ratio: number
  /** Ce qui charge en ce moment. */
  label: string
}

/** Code des écrans 3D et 2D des jeux (mêmes imports que les `lazy` de TvConsole : un seul téléchargement). */
const SCREENS: [string, () => Promise<unknown>][] = [
  ['Boxe Royale', () => import('./boxe/TvSelect')],
  ['Boxe Royale', () => import('./boxe/TvTutorial')],
  ['Boxe Royale', () => import('./boxe/TvFight')],
  ['Boxe Royale', () => import('./boxe/TvPodium')],
  ['Dodgeball Royale', () => import('./dodge/TvDodgeSelect')],
  ['Dodgeball Royale', () => import('./dodge/TvDodgeTutorial')],
  ['Dodgeball Royale', () => import('./dodge/TvDodge')],
  ['Dodgeball Royale', () => import('./dodge/TvDodgePodium')],
  ['Chat & Souris', () => import('./chase/TvChaseSelect')],
  ['Chat & Souris', () => import('./chase/TvChaseTutorial')],
  ['Chat & Souris', () => import('./chase/TvChase')],
  ['Chat & Souris', () => import('./chase/TvChasePodium')],
  ['Relais des Lanternes', () => import('./relais/TvRelaisSelect')],
  ['Relais des Lanternes', () => import('./relais/TvRelais')],
  ['Relais des Lanternes', () => import('./relais/TvRelaisPodium')],
  ['Quiz Éclair', () => import('./quiz/TvQuizAvatars')],
  ['Quiz Éclair', () => import('./quiz/TvQuiz')],
  ['Quiz Éclair', () => import('./quiz/TvQuizPodium')],
  ['Jeux de cartes', () => import('./cartes/TvCartesChoix')],
  ['Jeux de cartes', () => import('./cartes/TvCartes')],
  ['Jeux de cartes', () => import('./cartes/TvCartesPodium')],
]

function images(): string[] {
  const list = [
    '/logo.jpg',
    ...GAMES.flatMap((g) => [g.carte.fond, g.carte.sujet]),
    ...GAMES.flatMap((g) => arenaChoices(g.id).flatMap((c) => (c.image ? [c.image] : []))),
    ...THEMES.map((t) => t.src),
    ...AVATARS.map((a) => a.src),
    ...Object.values(JEU_INFO).map((j) => j.image),
    ...['huit', 'kems'].flatMap((t) => [`/cartes/tables/${t}.webp`, `/cartes/tables/${t}-neon.webp`]),
    ...['classique', 'arcade', 'neon', 'rush'].map((d) => `/cartes/dos/${d}.webp`),
    ...Object.values(LAUNCHERS).map((l) => l.portrait),
  ]
  return [...new Set(list.filter(Boolean))]
}

const loadImage = (src: string) =>
  new Promise<void>((resolve) => {
    const img = new Image()
    img.onload = img.onerror = () => resolve()
    img.src = src
  })

const fetchQuiet = (url: string) =>
  fetch(url)
    .then((r) => r.arrayBuffer())
    .then(
      () => undefined,
      () => undefined,
    )

/** Lance tout le chargement ; `onProgress` à chaque étape. Se résout quand tout est là. */
export async function preloadTv(onProgress: (p: BootProgress) => void): Promise<void> {
  const imgs = images()
  const voices = [...CHARACTER_IDS.flatMap(voiceUrls), ...MOTS_CARTES.map(urlMot)]
  let done = 0
  let label = 'Écrans des jeux'
  let best = 0
  const fixed = SCREENS.length + imgs.length + voices.length
  const report = () => {
    const g = useProgress.getState()
    // Les glb s'ajoutent au fil des imports : leur total n'est connu qu'à la fin des écrans
    const ratio = (done + g.loaded) / (fixed + Math.max(g.total, g.loaded))
    best = Math.max(best, Math.min(1, ratio))
    onProgress({ ratio: best, label: g.active ? 'Personnages et décors 3D' : label })
  }
  const unsub = useProgress.subscribe(report)
  const step = <T,>(p: Promise<T>) =>
    p.then(
      () => {
        done++
        report()
      },
      () => {
        done++
        report()
      },
    )
  try {
    report()
    // Écrans d'abord (ils déclenchent les glb), puis images et voix en parallèle
    await Promise.all(SCREENS.map(([, load]) => step(load())))
    label = 'Images'
    report()
    await Promise.all([...imgs.map((src) => step(loadImage(src))), ...voices.map((u) => step(fetchQuiet(u)))])
    label = 'Personnages et décors 3D'
    // Derniers glb
    await new Promise<void>((resolve) => {
      if (!useProgress.getState().active) return resolve()
      const off = useProgress.subscribe((s) => {
        if (!s.active) {
          off()
          resolve()
        }
      })
    })
    best = 1
    onProgress({ ratio: 1, label: 'Prêt !' })
  } finally {
    unsub()
  }
}
