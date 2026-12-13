import { Link } from 'react-router-dom'
import { Gamepad2, MonitorPlay, Smartphone, Tv, UserRound, Users } from 'lucide-react'
import { PLAYER_PRESETS } from '../game/config'
import styles from './Hub.module.css'

const SCREENS = [
  { to: '/tv/select?n=4', title: 'TV — Sélection', text: 'Choix des boxeurs, portraits 3D, verrouillage.', Icon: Users },
  { to: '/tv/tutorial?n=4', title: 'TV — Tutoriel', text: 'Compte à rebours « Gong », prise en main animée.', Icon: Tv },
  { to: '/tv/fight?n=4', title: 'TV — Combat', text: 'Ring 3D, HUD des boxeurs, bonus, K.O.', Icon: MonitorPlay },
  { to: '/play/select?p=1', title: 'Manette — Sélection', text: 'Choisir son boxeur (paysage).', Icon: UserRound },
  { to: '/play/tutorial?p=1', title: 'Manette — Tutoriel', text: 'Prise en main rapide (paysage).', Icon: Smartphone },
  { to: '/play/controller?p=1', title: 'Manette — Jeu', text: 'Joystick, coups, garde, états.', Icon: Gamepad2 },
]

/** Hub de développement : accès direct à chaque écran. */
export function Hub() {
  return (
    <div className={styles.root}>
      <header>
        <div className={styles.kicker}>Arcade Party • Prototype UI</div>
        <h1>Boxe Royale</h1>
        <p>
          Parcours complet : ouvrez <b>TV — Sélection</b> et <b>Manette — Sélection</b> dans deux fenêtres du même navigateur. La TV enchaîne
          sélection, tutoriel puis combat ; la manette suit et pilote son boxeur en direct.
        </p>
      </header>
      <div className={styles.grid}>
        {SCREENS.map((s) => (
          <Link key={s.to} to={s.to} className={styles.card}>
            <s.Icon size={34} />
            <strong>{s.title}</strong>
            <span>{s.text}</span>
            <code>{s.to}</code>
          </Link>
        ))}
      </div>
      <div className={styles.players}>
        Manettes :
        {PLAYER_PRESETS.slice(0, 4).map((p, i) => (
          <Link key={p.name} to={`/play/select?p=${i + 1}`} style={{ ['--c' as string]: p.color }}>
            J{i + 1} • {p.name}
          </Link>
        ))}
        <span className={styles.sep}>TV :</span>
        {[2, 4, 6].map((n) => (
          <Link key={n} to={`/tv/select?n=${n}`} style={{ ['--c' as string]: '#b18cff' }}>
            {n} joueurs
          </Link>
        ))}
      </div>
    </div>
  )
}
