/**
 * Vue de Dodgeball Royale, la même pour les 4 arènes : caméra tournée d'un angle fixe autour du terrain (camp rouge
 * en bas à gauche, camp bleu en haut à droite), comme sur les images de référence (docs/ref/dodge-arena-*.jpg).
 */
export const VIEW_YAW = (43.5 * Math.PI) / 180
const C = Math.cos(VIEW_YAW)
const S = Math.sin(VIEW_YAW)

/** Repère de l'écran : `r` vers la droite, `f` vers la caméra → (x, z) du terrain. */
export const view = (r: number, f: number): [number, number] => [r * C - f * S, r * S + f * C]

/** Joystick (x à droite, y vers le haut de l'écran) → direction sur le terrain. */
export const stickToField = (jx: number, jy: number): [number, number] => view(jx, -jy)

/** Cap d'un personnage (0 : vers −z) tourné vers la caméra. */
export const FACE_CAMERA = Math.PI + VIEW_YAW
