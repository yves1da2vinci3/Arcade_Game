import { useEffect, useState, type ReactNode } from 'react'

/** Calque 1920×1080 mis à l'échelle de la fenêtre (TV), centré. */
export function ScaledStage({ children, className }: { children: ReactNode; className?: string }) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: 1920,
        height: 1080,
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformOrigin: 'center center',
      }}
    >
      {children}
    </div>
  )
}

export function useCountdown(from: number, onDone?: () => void) {
  const [n, setN] = useState(from)
  useEffect(() => {
    if (n <= 0) {
      onDone?.()
      return
    }
    const id = window.setTimeout(() => setN((v) => v - 1), 1000)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  return n
}
