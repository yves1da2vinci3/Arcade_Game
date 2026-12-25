/** Règles du Relais des Lanternes en six cartes : le texte long pour la TV, le court pour le téléphone. */
import { Anchor, Cable, ChevronsUp, Gamepad2, Timer, Wind } from 'lucide-react'

export const RELAIS_TUTO_TIME = 10

export const RELAIS_TUTO = [
  { Icon: ChevronsUp, color: '#ffd21f', title: 'Sauteur', text: 'Court vite et saute haut. Il passe devant et ouvre la voie.', short: 'Saute haut, passe devant' },
  { Icon: Anchor, color: '#6fd8a0', title: 'Ancre', text: 'Tient la corde et les mécanismes. Les rôles changent à chaque section.', short: 'Tient la corde et les mécanismes' },
  { Icon: Cable, color: '#ff8a3d', title: 'La corde', text: 'Planté, joystick vers le haut pour tirer, vers le bas pour dérouler.', short: 'Planté : haut pour tirer, bas pour dérouler' },
  { Icon: Gamepad2, color: '#b79bff', title: 'Action', text: 'Restez appuyé pour tenir. Votre téléphone dit ce que fait le bouton.', short: 'Restez appuyé pour tenir' },
  { Icon: Wind, color: '#4fc3ff', title: 'Le piège', text: 'Pendant le tour des autres, choisissez un piège et lâchez-le au bon moment.', short: 'Au tour des autres : un seul, au bon moment' },
  { Icon: Timer, color: '#ff8fb1', title: 'Le temps', text: 'Le temps total le plus bas gagne. Une orbe retire 1 s, une chute ajoute 2 s.', short: 'Orbe −1 s, chute +2 s' },
]
