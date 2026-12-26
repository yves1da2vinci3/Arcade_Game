import { ArrowLeftRight, Bomb, Coins, Eye, Flame, Hand, HandHeart, Hourglass, Layers, Link2, Megaphone, Move, Palette, RefreshCcw, Shield, Shrink, Sparkles, Star, Swords, Timer, Trophy, Tv, Volleyball, Wind, Zap, type LucideIcon } from 'lucide-react'
import { RULES } from '../../../game/boxe/config'
import { finDe, JEU_INFO } from '../../../game/cartes/textes'
import type { CartesSettings } from '../../../game/cartes/types'
import { CHASE } from '../../../game/chase/config'
import { DODGE } from '../../../game/dodge/config'
import { gameOf } from '../../../game/games'
import { R } from '../../../game/relais/config'
import type { RoomView } from '../../../net/bus'

export interface Regles {
  nom: string
  accent: string
  sujet: string
  /** Comment on gagne, en une phrase ou deux. */
  but: string
  /** Quatre règles, cinq au plus : le popup tient sur un écran sans défiler. */
  points: { Icon: LucideIcon; titre: string; texte: string }[]
}

type Contenu = Pick<Regles, 'but' | 'points'>

/** Jeux de cartes : les règles suivent les options prises par l'hôte. */
function cartes(c: CartesSettings): Contenu {
  if (c.jeu === 'kems')
    return {
      but: `Deux contre deux. Réunissez quatre cartes de même valeur : la première équipe à ${c.kemsScore} points gagne.`,
      points: [
        { Icon: ArrowLeftRight, titre: 'Échanger', texte: 'Une carte de votre main contre une du centre, sans attendre de tour.' },
        { Icon: Eye, titre: 'Signe secret', texte: 'Convenez d’un signe avant de jouer. Carré en main ? Faites-le à votre équipier.' },
        { Icon: Megaphone, titre: 'Kem’s !', texte: `C’est l’équipier qui annonce. Juste : 1 point, faux : 1 point perdu. Deux carrés : ${c.kemsDouble} points.` },
        { Icon: Shield, titre: 'Contrer', texte: 'Un adversaire a son carré ? Contrez-le avant l’annonce : 1 point.' },
      ],
    }
  const but = `Posez toutes vos cartes avant les autres. Partie en ${finDe(c)}.`
  const derniere = { Icon: Megaphone, titre: 'Dernière carte', texte: 'Annoncez-la, ou un adversaire peut vous faire piocher deux cartes.' }
  if (c.jeu === 'rush')
    return {
      but,
      points: [
        { Icon: Layers, titre: 'À votre tour', texte: 'Même couleur ou même symbole, sinon piochez.' },
        { Icon: Bomb, titre: '+2 et +4', texte: c.rushCumul ? 'Le suivant pioche, ou renvoie : un +2 ou un +4 sur un +2, un +4 sur un +4.' : 'Le suivant pioche et passe son tour.' },
        { Icon: Palette, titre: 'Joker et +4', texte: 'Vous choisissez la couleur.' },
        { Icon: RefreshCcw, titre: 'Inversion et Passe', texte: 'Le sens change, ou le suivant est sauté.' },
        ...(c.rushOubli ? [derniere] : []),
      ],
    }
  const pioche = c.huitDeux ? 'un As ou un 2' : 'un As'
  return {
    but,
    points: [
      { Icon: Layers, titre: 'À votre tour', texte: 'Même enseigne ou même valeur, sinon piochez.' },
      { Icon: Sparkles, titre: 'Le 8', texte: 'Il change l’enseigne : c’est vous qui choisissez.' },
      { Icon: Bomb, titre: c.huitDeux ? 'L’As et le 2' : 'L’As', texte: `Le suivant pioche deux cartes${c.huitCumul ? `, ou renvoie avec ${pioche}` : ' et passe son tour'}.` },
      { Icon: RefreshCcw, titre: c.huitDix ? '7, Valet et 10' : '7 et Valet', texte: `Le ${c.huitSept === 'saute' ? '7 saute un tour, le Valet inverse le sens' : '7 inverse le sens, le Valet saute un tour'}${c.huitDix ? ', le 10 fait rejouer' : ''}.` },
      derniere,
    ],
  }
}

function contenu(v: RoomView): Contenu {
  switch (v.mode) {
    case 'boxe':
      return {
        but: `Chacun pour soi : le dernier debout gagne la manche. ${RULES.roundsToWin} manches gagnées, et le match est à vous.`,
        points: [
          { Icon: Swords, titre: 'Frapper', texte: 'Trois coups bien enchaînés, gauche et droite, font un combo.' },
          { Icon: Shield, titre: 'Garde et saisie', texte: 'Le coup bat la saisie, la saisie bat la garde, la garde bat le coup.' },
          { Icon: Wind, titre: 'Esquiver', texte: 'Balayez le joystick d’un coup sec : un instant, rien ne vous touche.' },
          { Icon: Flame, titre: 'Spéciale', texte: 'Votre plus gros coup. Le bouton se recharge entre deux.' },
        ],
      }
    case 'quiz':
      return {
        but: `${v.quiz.count} questions. Le plus de points à la fin gagne.`,
        points: [
          { Icon: Tv, titre: 'Lire, puis répondre', texte: 'Question et réponses sont sur la TV. Touchez A, B, C ou D sur le téléphone.' },
          { Icon: Timer, titre: 'Répondre vite', texte: '1 000 points tout de suite, 500 à la dernière seconde.' },
          { Icon: Hand, titre: 'Un seul essai', texte: 'La réponse est définitive. Une erreur ne retire aucun point.' },
          ...(v.quiz.specials ? [{ Icon: Star, titre: 'Question spéciale', texte: 'Points doublés, ou bonus si vous êtes seul à trouver.' }] : []),
        ],
      }
    case 'dodge':
      return {
        but: `Chacun pour soi : le dernier en jeu gagne la manche. ${DODGE.roundsToWin} manches gagnées, et le match est à vous.`,
        points: [
          { Icon: Trophy, titre: 'Balle d’or', texte: `La seule balle qui enlève une vie. Vous en avez ${DODGE.lives}, Tank en a ${DODGE.lives + 1}.` },
          { Icon: Volleyball, titre: 'Autres balles', texte: 'Elles sonnent et font lâcher la balle.' },
          { Icon: Hand, titre: 'Attraper au vol', texte: 'Mains vides, au bon moment. Si c’est l’or, le lanceur perd une vie.' },
          { Icon: Shrink, titre: 'Le terrain rétrécit', texte: 'À la fin de la manche, rester dehors coûte des vies.' },
        ],
      }
    case 'chase':
      return {
        but: `Le Chat doit toucher la Souris en ${CHASE.roundTime} secondes. ${CHASE.pointsToWin} points gagnent le duel.`,
        points: [
          { Icon: RefreshCcw, titre: 'Chacun son rôle', texte: 'Chat et Souris s’échangent à chaque manche.' },
          { Icon: Move, titre: 'Courir', texte: 'Foncez : le perso franchit et grimpe tout seul.' },
          { Icon: Zap, titre: 'Gros bouton', texte: 'Le Chat plonge sur sa proie, la Souris esquive.' },
          { Icon: Trophy, titre: 'À plus de deux', texte: 'Un tournoi : chacun affronte tous les autres.' },
        ],
      }
    case 'relais':
      return {
        but: `Deux équipes, chacune son tour, ${v.relais.niveau} sections à franchir. Le temps total le plus court gagne.`,
        points: [
          { Icon: Link2, titre: 'Une corde pour deux', texte: 'Le Sauteur passe devant, l’Ancre le retient et le hisse. Les rôles s’échangent à chaque section.' },
          { Icon: HandHeart, titre: 'S’entraider', texte: 'Tenez Action au pied d’un mur pour la courte échelle, en haut pour tirer la corde.' },
          { Icon: Coins, titre: 'Orbes et chutes', texte: `Un orbe enlève ${R.orbBonus} seconde, une chute en ajoute ${R.fallPenalty}.` },
          { Icon: Hourglass, titre: 'Piéger', texte: 'Pendant le tour adverse, choisissez un piège et déclenchez-le une fois.' },
        ],
      }
    case 'cartes':
      return cartes(v.cartes)
  }
}

/** Règles du jeu en cours dans la salle, avec les réglages de l'hôte. */
export function reglesDe(v: RoomView): Regles {
  const g = gameOf(v.mode)
  const c = v.mode === 'cartes' ? JEU_INFO[v.cartes.jeu] : null
  return { nom: c?.nom ?? g.name, accent: c?.accent ?? g.accent, sujet: g.carte.sujet, ...contenu(v) }
}
