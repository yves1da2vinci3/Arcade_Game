import { Zap } from 'lucide-react'
import type { BallId } from '../game/dodge/types'

/** Pastille 2D d'une balle de Dodgeball Royale (salon) : cuir noir et blanc, ou néon bleu à éclair. */
export function BallSwatch({ id, size = 32 }: { id: BallId; size?: number }) {
  const lightning = id === 'lightning'
  return (
    <span
      aria-hidden
      style={{
        position: 'relative',
        flex: '0 0 auto',
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: '50%',
        background: lightning
          ? 'radial-gradient(circle at 35% 30%, #9be8ff 0%, #1d8fc4 38%, #0b2a44 75%)'
          : 'radial-gradient(circle at 35% 30%, #ffffff 0%, #d9d3c7 30%, #2a2730 62%, #121016 85%)',
        boxShadow: lightning ? '0 0 12px rgba(63, 208, 255, 0.7), inset 0 0 0 2px rgba(155, 232, 255, 0.6)' : 'inset 0 0 0 2px rgba(255, 255, 255, 0.35)',
      }}
    >
      {lightning && <Zap size={size * 0.5} color="#e8fbff" fill="#e8fbff" />}
    </span>
  )
}
