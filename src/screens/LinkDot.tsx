/** Pastille de liaison d'une manette : verte, orange ou rouge selon l'aller-retour jusqu'à la console. */
import { useLink } from '../net/bus'

const GOOD = 60 // ms
const FAIR = 130

export function LinkDot({ slot, always, size = 12 }: { slot: number; always?: boolean; size?: number }) {
  const link = useLink(slot)
  if (!link && !always) return null
  const color = !link || link.ms > FAIR ? '#ff4d5e' : link.ms > GOOD ? '#ffb020' : '#3ddc84'
  const text = link ? `${Math.round(link.ms)} ms` : 'coupé'
  return (
    <span
      title={link ? `Manette : ${text}, ${link.direct ? 'liaison directe' : 'par le serveur'}` : 'Manette : aucune réponse de la TV'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginLeft: 8, fontSize: size, fontWeight: 600, opacity: 0.9, whiteSpace: 'nowrap', verticalAlign: 'middle' }}
    >
      <i style={{ width: 9, height: 9, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }} />
      {text}
    </span>
  )
}
