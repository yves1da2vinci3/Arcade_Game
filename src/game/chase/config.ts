/** Réglages de Chat & Souris (cahier § 1 et § 3). Distances en mètres, temps en secondes. */
export const CHASE = {
  /** Durée d'une manche. */
  roundTime: 20,
  /** Points pour gagner un duel. */
  pointsToWin: 3,
  /** Annonce du duel, décompte 3-2-1, contact de la capture au ralenti, bannière de fin de manche, vainqueur du duel. */
  versusTime: 4,
  /** Annonce quand des spectateurs peuvent voter. */
  versusVoteTime: 8,
  introTime: 3,
  freezeTime: 0.52,
  roundEndTime: 3,
  matchEndTime: 3.5,

  radius: 0.32,
  /** Contact qui vaut capture (centres). */
  tagDist: 0.72,
  /** Course, sprint (automatique après `sprintAfter` en ligne droite), accélération, freinage. */
  run: 4.6,
  /** Le Chat court un peu moins vite : à vitesse égale, la Souris ne tient presque jamais 20 s. */
  catSpeed: 0.92,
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

  /** Saut libre : vitesse verticale, pesanteur ; durée de référence du geste (à plat). */
  jumpSpeed: 4.6,
  gravity: 14,
  jumpTime: 0.66,
  /** Chute plus haute que `landRoll` : réception en roulade (sans perte de vitesse). */
  landRoll: 1.0,
  /** Grimper : bord à moins de `climbUpMax` (se hisser), `climbHighMax` (accroche puis hisse) ; durées ; portée du bouton. */
  climbUpMax: 1.35,
  climbHighMax: 2.65,
  climbUpTime: 0.5,
  climbHighTime: 0.75,
  climbReach: 1.0,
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
  hangTime: 0.4,
  swingTime: 0.5,
  releaseTime: 0.55,
  releaseDist: 3.6,
  /** Plus haute plateforme qu'on atteint en lâchant la corde. */
  releaseRise: 1.3,
  /** Roulade de réception (après l'envol du portique). */
  landRollTime: 0.5,
  /** Passage automatique : obstacle touché (ou à moins de `autoReach` devant), en courant au-delà de `autoSpeed`. */
  autoReach: 0.3,
  autoSpeed: 1.2,
  /** Capture : écart de hauteur toléré. */
  tagHeight: 1.0,
  /**
   * Prise à deux (cf. prises.ts) : cadence du ralenti après le contact et sa durée ; vitesse de la Souris à partir de laquelle
   * le Chat plaque au sol ; raideur (1/s) avec laquelle l'écart de départ de chacun se résorbe.
   */
  grabSlow: 0.3,
  grabSlowTime: 0.24,
  tackleSpeed: 4.8,
  grabPull: 11,

  /** Fente de capture du Chat : distance, durée, zone de capture élargie, trébuchement et recharge si ratée. */
  lungeDist: 1.5,
  lungeTime: 0.28,
  lungeRecover: 0.2,
  lungeHit: 0.72,
  missStumble: 0.8,
  lungeCd: 1.2,
  /**
   * Esquive / feinte de la Souris : pas chassé à gauche ou à droite, ou plongeon-roulade vers l'avant (distance,
   * durée), insaisissable au début, recharge. `dodgeSide` : angle joystick / cap à partir duquel elle est latérale.
   * Fente évitée de justesse : ralenti bref.
   */
  dodgeDist: 2.2,
  dodgeTime: 0.5,
  dodgeSafe: 0.28,
  dodgeSide: (40 * Math.PI) / 180,
  slowmoTime: 0.3,
  slowmoRate: 0.35,
  dodgeCd: 2.5,

  /** Regard arrière de la Souris : Chat à moins de 2,5 m derrière elle. */
  lookBackDist: 2.5,

  /**
   * Encouragements des spectateurs : appuis pour remplir la jauge (par spectateur), appuis comptés par seconde et
   * par téléphone, baisse par seconde. Jauge pleine : coup de pouce (vitesse × `boostMul` pendant `boostTime`),
   * puis recharge. Mettre `boostMul` à 1 coupe l'effet sur le jeu.
   */
  cheerFill: 12,
  cheerRate: 5,
  cheerDecay: 0.06,
  boostMul: 1.06,
  boostTime: 2,
  boostCd: 6,
}
