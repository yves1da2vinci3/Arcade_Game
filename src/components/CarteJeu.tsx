import { useEffect, useRef, type RefObject } from 'react'
import type { GameInfo } from '../game/games'
import { GameIcon } from './GameIcon'
import styles from './CarteJeu.module.css'

export const calme = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fait partir un élément de la place qu'occupait un autre : une carte glisse et change de taille sans refaire la page. */
export function depuis(el: Element | null | undefined, avant: DOMRect | null, echelle = 1) {
  if (!el || !avant || calme()) return
  const r = el.getBoundingClientRect()
  if (!r.width || !avant.width) return
  const dx = avant.left + avant.width / 2 - r.left - r.width / 2
  const dy = avant.top + avant.height / 2 - r.top - r.height / 2
  el.animate([{ transform: `translate(${dx / echelle}px, ${dy / echelle}px) scale(${avant.width / r.width})` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' })
}

/**
 * Bascule d'une carte sous le doigt (ou la souris), retour en douceur. Écrit `--bx` et `--by` (−1 à 1) sur l'élément, sans rendu React ;
 * les couches de la carte se décalent d'après ces deux valeurs. Suit aussi l'inclinaison du téléphone là où aucune autorisation
 * n'est demandée (Android en HTTPS).
 */
function useBascule(ref: RefObject<HTMLElement | null>, actif: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!el || !actif || calme()) return
    const doigt = { x: 0, y: 0 }
    const incline = { x: 0, y: 0 }
    const vu = { x: 0, y: 0 }
    let repos: { b: number; g: number } | null = null
    let raf = 0
    let avant = 0
    const borne = (v: number) => Math.max(-1, Math.min(1, v))
    const pas = (t: number) => {
      const k = 1 - Math.exp(-Math.min(0.05, (t - avant) / 1000) * 11)
      avant = t
      const bx = borne(doigt.x + incline.x)
      const by = borne(doigt.y + incline.y)
      vu.x += (bx - vu.x) * k
      vu.y += (by - vu.y) * k
      const fini = Math.abs(bx - vu.x) + Math.abs(by - vu.y) < 0.004
      el.style.setProperty('--bx', (fini ? bx : vu.x).toFixed(3))
      el.style.setProperty('--by', (fini ? by : vu.y).toFixed(3))
      raf = fini ? 0 : requestAnimationFrame(pas)
    }
    const bouge = () => {
      if (raf) return
      avant = performance.now()
      raf = requestAnimationFrame(pas)
    }
    const suit = (e: PointerEvent) => {
      if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.pressure) return
      const r = el.getBoundingClientRect()
      doigt.x = borne(((e.clientX - r.left) / r.width) * 2 - 1)
      doigt.y = borne(((e.clientY - r.top) / r.height) * 2 - 1)
      bouge()
    }
    const lache = () => {
      doigt.x = doigt.y = 0
      bouge()
    }
    const penche = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return
      // La tenue du téléphone devient peu à peu le repos : on ne garde que le mouvement
      repos ??= { b: e.beta, g: e.gamma }
      repos.b += (e.beta - repos.b) * 0.02
      repos.g += (e.gamma - repos.g) * 0.02
      const [a, b] = [borne((e.gamma - repos.g) / 28), borne((e.beta - repos.b) / 28)]
      const plat = !(screen.orientation?.type ?? 'portrait').startsWith('landscape')
      const [x, y] = plat ? [a, b] : [b, -a]
      if (Math.abs(x - incline.x) + Math.abs(y - incline.y) < 0.03) return
      incline.x = x
      incline.y = y
      bouge()
    }
    const gyro = window.isSecureContext && 'DeviceOrientationEvent' in window && !('requestPermission' in DeviceOrientationEvent)
    el.addEventListener('pointerdown', suit)
    el.addEventListener('pointermove', suit)
    for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.addEventListener(t, lache)
    if (gyro) window.addEventListener('deviceorientation', penche)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('pointerdown', suit)
      el.removeEventListener('pointermove', suit)
      for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.removeEventListener(t, lache)
      window.removeEventListener('deviceorientation', penche)
      el.style.removeProperty('--bx')
      el.style.removeProperty('--by')
    }
  }, [ref, actif])
}

/**
 * Carte d'un jeu en relief : décor, halo, sujet détouré qui dépasse du cadre, reflet, titre. Que du CSS, aucun moteur 3D.
 * Prend la largeur de son parent (format 3:4) ; laisser environ 10 % de sa hauteur libre au-dessus. `fond` : arène choisie, à la
 * place du décor de la carte. `nu` : sans titre (il est écrit à côté).
 */
export function CarteJeu({ game, actif = false, fond, nu = false }: { game: GameInfo; actif?: boolean; fond?: string | null; nu?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useBascule(ref, actif)
  return (
    <div ref={ref} className={styles.scene} data-actif={actif || undefined} style={{ ['--a' as string]: game.accent }}>
      <div className={styles.carte}>
        <div className={styles.cadre}>
          <img className={styles.fond} src={game.carte.fond} alt="" draggable={false} />
          {fond && <img key={fond} className={`${styles.fond} ${styles.arene}`} src={fond} alt="" draggable={false} />}
          <i className={styles.halo} />
        </div>
        <div className={styles.sortie}>
          <img className={styles.sujet} src={game.carte.sujet} alt="" draggable={false} />
        </div>
        <div className={styles.verre}>
          <i className={styles.reflet} />
        </div>
        {!nu && (
          <div className={styles.titre}>
            <b>{game.name}</b>
            <span>
              <GameIcon id={game.id} size={16} /> {game.players.replace(' J', ' joueurs')}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
