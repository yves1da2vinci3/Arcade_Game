/**
 * Plein écran de la manette. Les navigateurs ne l'accordent qu'à la suite d'un geste : on le demande
 * au premier toucher (code, pseudo, couleur…), puis à chaque toucher tant qu'on n'y est pas.
 * Safari sur iPhone n'offre pas le plein écran aux pages web : la manette installée sur l'écran
 * d'accueil (manifest `display: fullscreen`) s'ouvre en plein écran, d'où l'astuce affichée.
 */
import { useEffect } from 'react'
import { Smartphone } from 'lucide-react'
import styles from './Pad.module.css'

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
type FsDocument = Document & { webkitFullscreenElement?: Element | null }

const root = () => document.documentElement as FsElement

export const isFullscreen = () => !!(document.fullscreenElement || (document as FsDocument).webkitFullscreenElement)

const canFullscreen = () => !!(root().requestFullscreen || root().webkitRequestFullscreen)

/** Lancée depuis l'application installée (écran d'accueil) : déjà sans barre du navigateur. */
const installed = () =>
  window.matchMedia('(display-mode: fullscreen)').matches ||
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Demande le plein écran (à appeler pendant un geste de l'utilisateur). Sans effet s'il n'est pas disponible. */
export async function enterFullscreen() {
  if (isFullscreen()) return
  const el = root()
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
    else await el.webkitRequestFullscreen?.()
  } catch {
    /* refusé (pas de geste, iframe…) : on retentera au prochain toucher */
  }
}

/** Plein écran automatique : au premier toucher, puis à chaque toucher si on en est sorti. */
export function useAutoFullscreen() {
  useEffect(() => {
    if (!canFullscreen() || installed()) return
    const onGesture = () => void enterFullscreen()
    window.addEventListener('pointerup', onGesture, true)
    window.addEventListener('keyup', onGesture, true)
    return () => {
      window.removeEventListener('pointerup', onGesture, true)
      window.removeEventListener('keyup', onGesture, true)
    }
  }, [])
}

/** Astuce iPhone (plein écran indisponible dans Safari) : installer la manette sur l'écran d'accueil. */
export function FullscreenTip() {
  if (canFullscreen() || installed() || !/iPhone|iPod/.test(navigator.userAgent)) return null
  return (
    <p className={styles.note}>
      <Smartphone size={16} /> Plein écran : Partager → « Sur l’écran d’accueil »
    </p>
  )
}
