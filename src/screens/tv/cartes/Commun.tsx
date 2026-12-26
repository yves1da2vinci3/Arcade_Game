/** Morceaux communs aux trois tables : bandeau du haut, enseigne, éventail de dos, barre du bas, tampon. */
import type { CSSProperties, ReactNode } from 'react'
import { Crown, Timer, Users } from 'lucide-react'
import { Carte, Enseignes, type Dos } from '../../../components/cartes/Carte'
import { SoundToggle } from '../../../components/SoundToggle'
import { TEINTES } from '../../../game/cartes/textes'
import type { JeuCartes } from '../../../game/cartes/types'
import styles from './Cartes.module.css'

export const css = (o: Record<string, string | number>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [`--${k}`, String(x)])) as CSSProperties
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function Haut({ code, joueurs, children, presse }: { code: string; joueurs: number; children: ReactNode; presse?: boolean }) {
  return (
    <>
      <div className={styles.salle}>
        <b>
          Salle : <span>{code}</span>
        </b>
        <em>
          <Users size={24} /> {joueurs} joueurs
        </em>
        <SoundToggle inline />
      </div>
      <div className={styles.tour} data-presse={presse || undefined}>
        {children}
      </div>
    </>
  )
}
export const Chrono = ({ s }: { s: number }) => (
  <span className={styles.chrono}>
    <Timer size={30} /> {mmss(s)}
  </span>
)

export function Enseigne({ jeu }: { jeu: JeuCartes }) {
  if (jeu === 'huit')
    return (
      <div className={`${styles.enseigne} ${styles.enseigneHuit}`}>
        <div className={styles.eventailNeon}>
          {(['pique', 'coeur', 'trefle', 'carreau'] as const).map((c, i) => (
            <i key={c} style={css({ k: TEINTES[c].clair, r: `${[-24, -12, 24, 12][i]}deg`, x: `${[-92, -52, 92, 52][i]}px`, y: `${[16, 2, 16, 2][i]}px` })}>
              <Enseignes c={c} />
            </i>
          ))}
          <i style={css({ k: '#c08bff', r: '0deg', x: '0px', y: '-12px' })} data-roi>
            <Crown size={62} fill="currentColor" />
          </i>
        </div>
        <div className={styles.plaque}>
          <b>8 Américain</b>
          <small>Arcade Party</small>
        </div>
      </div>
    )
  if (jeu === 'rush')
    return (
      <div className={`${styles.enseigne} ${styles.enseigneRush}`}>
        <div className={styles.eventailRush}>
          {(['rouge', 'bleu', 'jaune', 'vert'] as const).map((c, i) => (
            <i key={c} style={css({ k: TEINTES[c].fond, r: `${-24 + i * 16}deg`, x: `${-45 + i * 30}px`, y: `${Math.abs(i - 1.5) * 9}px` })} />
          ))}
          <Crown size={50} fill="currentColor" />
        </div>
        <div className={styles.plaque}>
          <b>
            Arcade Party <i>•</i> Card Rush
          </b>
        </div>
      </div>
    )
  return (
    <div className={`${styles.enseigne} ${styles.enseigneKems}`}>
      <Crown size={48} />
      <div className={styles.plaque}>
        <b>
          Arcade <i>Party</i>
        </b>
      </div>
      <small>Kem’s • 2 contre 2</small>
    </div>
  )
}

/** Main d'un joueur, toujours de dos. Au-delà de 9 cartes, l'éventail ne grossit plus : le nombre est écrit à côté. */
export function Eventail({ n, dos, ouvert = 62 }: { n: number; dos: Dos; ouvert?: number }) {
  const k = Math.min(n, 9)
  const pas = Math.min(13, ouvert / Math.max(1, k - 1))
  return (
    <div className={styles.eventail}>
      {Array.from({ length: k }, (_, i) => (
        <span key={i} style={css({ r: `${(i - (k - 1) / 2) * pas}deg` })}>
          <Carte dos={dos} />
        </span>
      ))}
    </div>
  )
}

export const Bas = ({ gauche, droite, children }: { gauche: ReactNode; droite: ReactNode; children: ReactNode }) => (
  <footer className={styles.bas}>
    <span>{gauche}</span>
    <p>{children}</p>
    <span>{droite}</span>
  </footer>
)

/** Mot géant tamponné en travers de l'écran. */
export const Tampon = ({ mot, ton }: { mot: string; ton: 'rouge' | 'or' | 'gris' }) => (
  <div className={styles.tampon} data-ton={ton}>
    <b>{mot}</b>
  </div>
)

/** Étincelles qui partent d'un point, à la couleur de la carte. */
export function Gerbe({ x, y, k, n = 22 }: { x: number; y: number; k: string; n?: number }) {
  return (
    <div className={styles.gerbe} style={{ left: x, top: y, ...css({ k }) }}>
      <u />
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={css({ a: `${(i * 360) / n + ((i * 37) % 13)}deg`, d: `${170 + ((i * 71) % 150)}px`, t: `${520 + ((i * 53) % 320)}ms` })} />
      ))}
    </div>
  )
}
