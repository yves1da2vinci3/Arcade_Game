/**
 * Préchauffe d'une arène, derrière le rideau « Préparation de l'arène » (ArenaCurtain, écrans TV des jeux) :
 *   1. attend que plus aucun fichier ne charge (glb d'un perso pas encore en cache : sinon son modèle de repli
 *      en blocs serait celui qu'on compile, puis qu'on montrerait) ;
 *   2. compile tous les shaders de la scène en parallèle (`compileAsync`), sans figer l'image ;
 *   3. laisse passer quelques images : ombres et post-traitement se compilent à leur premier rendu, encore cachés.
 *      L'une d'elles dessine aussi tout ce qui est masqué (bonus, ondes de choc, auras…) : leurs textures et leurs
 *      shaders partent sur la carte graphique maintenant, pas à leur première apparition en plein jeu ;
 *   4. ouvre la porte (`WarmGate`) : la simulation peut avancer, et `onReady` lève le rideau.
 * À placer dans le <Canvas>, sous le même <Suspense> que la scène (il ne monte qu'une fois la scène chargée).
 */
import { createContext, useContext, useEffect, useRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import type { Object3D } from 'three'

/** Porte de la simulation : fermée tant que l'arène se prépare. Ouverte par défaut (pas de rideau). */
export const WarmGate = createContext<MutableRefObject<boolean>>({ current: true })

/** Vrai quand la simulation peut avancer. */
export const useWarmGate = () => useContext(WarmGate)

/** Images rendues après la compilation, avant d'ouvrir. */
const SETTLE_FRAMES = 4
/** Au-delà, la porte s'ouvre quoi qu'il arrive (fichier bloqué, pilote lent). */
const MAX_WAIT = 12_000

export function WarmUp({ onReady }: { onReady?: () => void }) {
  const gate = useWarmGate()
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  /** Images restantes avant d'ouvrir (-1 : pas encore compilé). */
  const settle = useRef(-1)
  const done = useRef(false)
  /** Objets masqués ou hors champ, dessinés le temps d'une image. */
  const forced = useRef<{ hidden: Object3D[]; culled: Object3D[] }>({ hidden: [], culled: [] })
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady

  const open = () => {
    if (done.current) return
    done.current = true
    gate.current = true
    onReadyRef.current?.()
  }

  useEffect(() => {
    let alive = true
    const timeout = window.setTimeout(open, MAX_WAIT)
    const idle = () =>
      new Promise<void>((resolve) => {
        if (!useProgress.getState().active) return resolve()
        const unsub = useProgress.subscribe((s) => {
          if (!s.active) {
            unsub()
            resolve()
          }
        })
      })
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
    ;(async () => {
      await idle()
      // Les modèles chargés à l'instant se montent au rendu React suivant
      await frame()
      await frame()
      if (!alive) return
      try {
        await gl.compileAsync(scene, camera)
      } catch {
        // Pas de compilation parallèle : les shaders se compileront au premier rendu, toujours cachés
      }
      if (alive) settle.current = SETTLE_FRAMES
    })()
    return () => {
      alive = false
      window.clearTimeout(timeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera])

  useFrame(() => {
    // Fin de l'image « tout visible » : chacun retrouve son état
    const { hidden, culled } = forced.current
    for (const o of hidden) o.visible = false
    for (const o of culled) o.frustumCulled = true
    hidden.length = culled.length = 0
    if (settle.current < 0 || done.current) return
    // Monté après la scène : passe après ses animations, juste avant le rendu
    if (settle.current === SETTLE_FRAMES) {
      scene.traverse((o) => {
        if (!o.visible) hidden.push(o)
        if (o.frustumCulled) culled.push(o)
        o.visible = true
        o.frustumCulled = false
      })
    }
    if (settle.current-- <= 0) open()
  })
  return null
}
