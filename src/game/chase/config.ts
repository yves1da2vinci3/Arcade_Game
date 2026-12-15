/** Réglages de Chat & Souris (cahier § 1 et § 3). Distances en mètres, temps en secondes. */
export const CHASE = {
  /** Durée d'une manche. */
  roundTime: 20,
  /** Points pour gagner un duel. */
  pointsToWin: 3,
  /** Annonce du duel, décompte 3-2-1, image figée de la capture, bannière de fin de manche, vainqueur du duel. */
  versusTime: 4,
  introTime: 3,
  freezeTime: 0.4,
  roundEndTime: 3,
  matchEndTime: 3.5,

  radius: 0.32,
  /** Contact qui vaut capture (centres). */
  tagDist: 0.72,
  /** Course, sprint (automatique après `sprintAfter` en ligne droite), accélération, freinage. */
  run: 4.6,
  sprint: 6.0,
  sprintAfter: 0.8,
  /** Écart de cap toléré en ligne droite (rad). */
  straightTol: 0.35,
  accel: 16,
  brake: 18,
  /** Rotation du cap vers le joystick (rad/s). */
  turnRate: 11,
  /** Demi-tour : joystick inversé de plus de 135° à pleine vitesse ; durée, vitesse gardée. */
  turnAngle: (135 * Math.PI) / 180,
  turnTime: 0.42,
  turnKeep: 0.35,

  /** Saut libre. */
  jumpTime: 0.6,
  /** Franchissement : bloc à moins de `vaultReach` devant ; durée. */
  vaultReach: 1.2,
  vaultTime: 0.75,
  /** Glissade : durée, vitesse (élan qui donne de la vitesse : on en ressort en sprint), recharge du bouton. */
  slideTime: 0.7,
  slideSpeed: 6.6,
  slideCd: 1.2,
  /** Course murale : mur à moins de `wallReach`, angle ras (< 35°) ; durée, vitesse. */
  wallReach: 0.95,
  wallAngle: (35 * Math.PI) / 180,
  wallTime: 0.75,
  wallSpeed: 7.4,
  /** Portique : corde (barre de fer) à moins de `swingReach` ; accroche, balancement, envol (distance). */
  swingReach: 1.0,
  hangTime: 0.45,
  swingTime: 0.6,
  releaseTime: 0.55,
  releaseDist: 2.8,
  /** Roulade de réception (après l'envol du portique). */
  landRollTime: 0.5,
  /** Passage automatique : obstacle touché (ou à moins de `autoReach` devant), en courant au-delà de `autoSpeed`. */
  autoReach: 0.3,
  autoSpeed: 1.2,
  /** Capture : vitesse des clips de saisie (Chat) et de chute (Souris). */
  grabRate: 1.15,

  /** Fente de capture du Chat : distance, durée, zone de capture élargie, trébuchement et recharge si ratée. */
  lungeDist: 1.5,
  lungeTime: 0.28,
  lungeRecover: 0.2,
  lungeHit: 0.85,
  missStumble: 0.8,
  lungeCd: 1.2,
  /** Esquive / feinte de la Souris : roulade (distance, durée), insaisissable au début, recharge. */
  dodgeDist: 2.2,
  dodgeTime: 0.45,
  dodgeSafe: 0.25,
  dodgeCd: 2.5,

  /** Regard arrière de la Souris : Chat à moins de 2,5 m derrière elle. */
  lookBackDist: 2.5,
}
