/** Réglages du Relais des Lanternes. Mètres et secondes. */
export const R = {
  step: 1 / 120,
  half: 0.28,
  height: 1.7,
  /** Hauteur de la ceinture, où la corde est nouée. */
  waist: 0.95,

  run: { sauteur: 5.4, ancre: 4.7 },
  accel: 34,
  brake: 42,
  airAccel: 20,
  gravity: 19,
  /** Retombée plus rapide que la montée : saut net. */
  fallGravity: 24,
  maxFall: 15,
  /** Hauteurs de saut : 1,6 m et 1,25 m. */
  jump: { sauteur: 7.8, ancre: 6.9 },
  /** Appui relâché pendant la montée : vitesse verticale divisée. */
  jumpCut: 0.45,
  /** Saut encore permis après le bord ; appui mémorisé avant le sol. */
  coyote: 0.12,
  buffer: 0.15,
  stepUp: 0.3,

  /** Bord attrapé : hauteur au-dessus des pieds. */
  ledgeMin: 0.45,
  ledgeMax: 1.95,
  climbLow: 0.55,
  climbHigh: 0.85,

  /** Une chute n'est retenue que jusqu'à cette distance de l'appui. */
  ropeCatch: 12,
  /** Mou affiché quand la corde est libre. */
  slack: 1.1,
  /** Corde tirée du haut d'un mur : durée d'une traction, vitesse moyenne ; plus vite quand celui qui monte marche sur la paroi. */
  stroke: 0.62,
  strokeHelp: 0.5,
  pullSpeed: 1.2,
  pullHelp: 2.2,
  /** Action relâchée : la corde file sans lâcher celui qui pend. */
  letOut: 1.7,
  /** Prise de la corde avant de quitter le sol ; elle doit pendre à cette distance de lui. */
  grabTime: 0.36,
  grabReach: 1.8,
  swingPump: 5.5,
  tugSpeed: 4.2,
  /** Corde libre après un lâcher volontaire. */
  freeTime: 0.7,

  crankUp: 0.55,
  crankDown: 0.3,
  leverTime: 0.7,
  crumble: 0.75,
  regrow: 2.6,
  /** Courte échelle : le pied se pose, l'Ancre plie, puis pousse. */
  boostStep: 0.24,
  boostDip: 0.16,
  boostPush: 0.26,
  boostLift: 0.85,
  /** Distance à laquelle le Sauteur prend appui, et sa place devant l'Ancre. */
  boostReach: 1.25,
  boostGap: 0.68,
  syncWait: 0.9,
  syncVx: 7.6,
  syncVy: 8.6,
  gongTime: 0.9,

  /** Neige : reprise et freinage faibles ; vitesse prise dans une pente, par mètre de dénivelé par mètre. */
  iceAccel: 15,
  iceBrake: 9,
  glide: 7,
  /** Treuil : descente et remontée (m/s). */
  winchDown: 4,
  winchUp: 3.4,
  /** Un joueur sous l'eau de cette hauteur est perdu. */
  drown: 0.9,
  tubSink: 0.6,
  tubRise: 0.8,
  vanneTime: 3.2,
  cascade: 10,
  /** Glaçon : il tremble, tombe, repousse. */
  icicle: { height: 4.6, warn: 0.75, regrow: 5 },

  trapWarn: 0.8,
  gustTime: 1.8,
  gust: 11,
  blockTime: 2.6,
  panelTime: 2.6,

  /** Salle d'essai : durée la plus longue par équipe, puis un instant pour fêter. */
  essaiTime: 25,
  essaiBravo: 1.8,
  introTime: 5,
  sabotageTime: 4,
  resultTime: 4,
  cap: 60,
  orbBonus: 1,
  fallPenalty: 2,
  fallDepth: 7,
}
