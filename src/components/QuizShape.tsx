/** Forme d'un cartouche de réponse : A triangle, B rond, C croix, D carré. */
export function QuizShape({ index, size = 32, color = 'currentColor' }: { index: number; size?: number; color?: string }) {
  const common = { width: size, height: size, viewBox: '0 0 32 32', 'aria-hidden': true } as const
  switch (index) {
    case 0:
      return (
        <svg {...common}>
          <path d="M16 4 L29 27 H3 Z" fill={color} strokeLinejoin="round" stroke={color} strokeWidth={2} />
        </svg>
      )
    case 1:
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="12" fill={color} />
        </svg>
      )
    case 2:
      return (
        <svg {...common}>
          <path d="M7 7 L25 25 M25 7 L7 25" stroke={color} strokeWidth={5.5} strokeLinecap="round" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <rect x="5" y="5" width="22" height="22" rx="3" fill={color} />
        </svg>
      )
  }
}
