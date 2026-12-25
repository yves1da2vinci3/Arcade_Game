import { useEffect, useState } from 'react'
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

/** Salles créées depuis le début et ouvertes en ce moment (`/api/stats`). Rien ne s'affiche si le serveur ne répond pas. */
function Rooms() {
  const [n, setN] = useState<{ total: number; online: number } | null>(null)
  useEffect(() => {
    let on = true
    const load = () =>
      fetch('/api/stats')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => on && setN(typeof d?.total === 'number' && typeof d?.online === 'number' ? d : null))
        .catch(() => on && setN(null))
    void load()
    const t = setInterval(load, 10_000)
    return () => {
      on = false
      clearInterval(t)
    }
  }, [])
  if (!n) return null
  const s = (k: number) => (k > 1 ? 's' : '')
  return (
    <div className={styles.rooms}>
      <span>
        <b>{n.total.toLocaleString('fr-FR')}</b> salle{s(n.total)} créée{s(n.total)}
      </span>
      <span data-live={n.online > 0 || undefined}>
        <i />
        <b>{n.online.toLocaleString('fr-FR')}</b> en ligne
      </span>
    </div>
  )
}

/** Accueil : choisir son rôle (console ou manette). */
export function Hub() {
  return (
    <div className={styles.root}>
      <header>
        <div className={styles.kicker}>Arcade Party</div>
        <h1>Arcade Party</h1>
        <p>
          Le PC branché à la TV est la console, les téléphones sont les manettes. Au salon, l’hôte choisit le jeu : Boxe Royale, Quiz Éclair, Dodgeball Royale, Chat & Souris ou Le Relais des Lanternes. Tout le monde sur le même Wi-Fi, rien à installer. De 1 à 6 joueurs :
          l’hôte peut ajouter des bots pour jouer seul ou compléter la partie.
        </p>
        <Rooms />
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
