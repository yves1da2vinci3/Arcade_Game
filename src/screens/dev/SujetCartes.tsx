import { useEffect } from 'react'
import { Carte } from '../../components/cartes/Carte'
import { Tete } from '../../components/cartes/Tete'
import { PAQUET_INFO } from '../../game/cartes/textes'
import type { Carte as Donnee, JeuCartes, Paquet } from '../../game/cartes/types'

type Pose = [carte: Omit<Donnee, 'id'>, paquet: Paquet | undefined, x: number, y: number, r: number]
const eventail = (p: Paquet): Pose[] => [
  [{ v: 'V', c: 'pique' }, p, 90, 312, -27],
  [{ v: 'D', c: 'coeur' }, p, 178, 284, -10],
  [{ v: 'R', c: 'trefle' }, p, 268, 284, 8],
  [{ v: 'A', c: 'carreau' }, p, 358, 312, 25],
]
const MAINS: Record<JeuCartes | Paquet | 'salon', Pose[]> = {
  classique: eventail('classique'),
  arcade: eventail('arcade'),
  neon: eventail('neon'),
  salon: [
    [{ v: '8', c: 'coeur' }, 'classique', 62, 330, -30],
    [{ v: '+4', c: null }, undefined, 138, 292, -15],
    [{ v: 'A', c: 'pique' }, 'classique', 225, 278, 0],
    [{ v: '+2', c: 'rouge' }, undefined, 312, 292, 15],
    [{ v: 'R', c: 'coeur' }, 'arcade', 388, 330, 30],
  ],
  rush: [
    [{ v: '7', c: 'bleu' }, undefined, 90, 312, -27],
    [{ v: 'inverse', c: 'vert' }, undefined, 178, 284, -10],
    [{ v: '+4', c: null }, undefined, 268, 284, 8],
    [{ v: '+2', c: 'rouge' }, undefined, 358, 312, 25],
  ],
  huit: [
    [{ v: '8', c: 'pique' }, 'classique', 90, 312, -27],
    [{ v: '8', c: 'coeur' }, 'classique', 178, 284, -10],
    [{ v: '8', c: 'trefle' }, 'classique', 268, 284, 8],
    [{ v: '8', c: 'carreau' }, 'classique', 358, 312, 25],
  ],
  kems: [
    [{ v: 'R', c: 'pique' }, 'arcade', 90, 312, -27],
    [{ v: 'R', c: 'coeur' }, 'arcade', 178, 284, -10],
    [{ v: 'R', c: 'trefle' }, 'arcade', 268, 284, 8],
    [{ v: 'R', c: 'carreau' }, 'arcade', 358, 312, 25],
  ],
}

const MASCOTTES = [
  ['panda', '#5fe0f5', 142, 480, 'lunettes'],
  ['fox', '#ff8a3d', 308, 480, null],
] as const

/** Sujet de la carte du salon (450 × 600, fond transparent) : un éventail tenu par deux mascottes. `qui` : image d'un des trois jeux, ou d'un des trois paquets (sans mascotte). */
export function SujetCartes({ qui }: { qui: string }) {
  useEffect(() => {
    for (const e of [document.documentElement, document.body, document.getElementById('root')!]) e.style.background = 'transparent'
  }, [])
  const main = MAINS[qui as JeuCartes | Paquet] ?? MAINS.salon
  return (
    <div style={{ position: 'fixed', left: 0, top: 0, width: 450, height: 600, transform: qui in MAINS ? 'scale(0.8)' : 'translateY(-26px) scale(0.7)' }}>
      {main.map(([c, paquet, x, y, r], i) => (
        <div key={i} style={{ position: 'absolute', left: x - 88, top: y - 123, width: 176, transform: `rotate(${r}deg)`, filter: 'drop-shadow(0 8px 9px #0009)' }}>
          <Carte carte={{ ...c, id: i }} paquet={paquet} />
        </div>
      ))}
      {(qui in PAQUET_INFO ? [] : MASCOTTES).map(([a, k, x, y, effet]) => (
        <div key={a} style={{ position: 'absolute', left: x - 92, top: y - 92, width: 184, padding: 8, borderRadius: '50%', background: k, filter: 'drop-shadow(0 8px 12px #000a)' }}>
          <Tete avatar={a} effet={effet} />
        </div>
      ))}
    </div>
  )
}
