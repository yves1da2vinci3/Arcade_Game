import { Link } from 'react-router-dom'
import { MonitorPlay, Smartphone } from 'lucide-react'
import styles from './Hub.module.css'

const SCREENS = [
  {
    to: '/tv',
    title: 'Ouvrir la console',
    text: 'Sur le PC branché à la TV, en plein écran. Une salle est créée avec un code et un QR code.',
    Icon: MonitorPlay,
  },
  {
    to: '/play',
    title: 'Rejoindre avec ce téléphone',
    text: 'Scannez le QR code de la TV, ou entrez le code de la salle. Jouable seul contre des bots.',
    Icon: Smartphone,
  },
]

/** Accueil : choisir son rôle (console ou manette). */
export function Hub() {
  return (
    <div className={styles.root}>
      <header>
        <div className={styles.kicker}>Arcade Party</div>
        <h1>Arcade Party</h1>
        <p>
          Le PC branché à la TV est la console, les téléphones sont les manettes. Au salon, l’hôte choisit le jeu : Boxe Royale, Quiz Éclair, Dodgeball Royale ou Chat & Souris. Tout le monde sur le même Wi-Fi, rien à installer. De 1 à 6 joueurs :
          l’hôte peut ajouter des bots pour jouer seul ou compléter la partie.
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
    </div>
  )
}
