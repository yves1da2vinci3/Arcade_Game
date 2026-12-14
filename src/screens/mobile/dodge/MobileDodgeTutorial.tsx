import { Flame, Hand, HandMetal, Move, Shield, Zap } from 'lucide-react'
import { useCountdown } from '../../../components/ScaledStage'
import type { PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import styles from './MobileDodge.module.css'

const ROWS = [
  { Icon: Move, color: '#6ccff0', title: 'Bouger (360°) + Dash', text: 'Pouce gauche n’importe où · Dash : bond invulnérable 0,25 s' },
  { Icon: Flame, color: '#f4a6a6', title: 'Lancer / Charger', text: 'Appui court = tir rapide · maintenir = Super-Tir' },
  { Icon: Hand, color: '#6fd8a0', title: 'Attraper au vol', text: 'Mains vides, au bon moment : le lanceur perd une vie' },
  { Icon: Shield, color: '#b79bff', title: 'Abris', text: 'Balles au centre · un abri arrête les tirs' },
  { Icon: Zap, color: '#ffc53d', title: 'Faucher', text: 'Dash dans un adversaire : à terre 1 s' },
  { Icon: HandMetal, color: '#ff8fb1', title: 'Arracher', text: 'Maintenir Attraper près d’un porteur, puis taper LUTTE !' },
]

/** Prise en main pendant le tutoriel de la TV (paysage obligatoire). */
export function MobileDodgeTutorial({ player }: { player: PadPlayer }) {
  const n = useCountdown(6)
  return (
    <div className={styles.tutoRoot} style={{ ['--c' as string]: player.color }}>
      <RotateHint />
      <header className={styles.selHead}>
        <span className={styles.who}>{player.name} • OK</span>
        <span className={styles.selTime}>Coup d’envoi {String(n).padStart(2, '0')}</span>
      </header>
      <main className={styles.tutoRows}>
        {ROWS.map((r) => (
          <div key={r.title} className={styles.tutoRow} style={{ ['--k' as string]: r.color }}>
            <span>
              <r.Icon size={24} />
            </span>
            <div>
              <b>{r.title}</b>
              <em>{r.text}</em>
            </div>
          </div>
        ))}
      </main>
      <footer className={styles.tutoFoot}>Manette prête • regardez le terrain sur la TV</footer>
    </div>
  )
}
