/**
 * Noms d'os du mannequin Unreal → noms Mixamo, pour lire une animation capturée sur ce squelette avec le
 * pipeline des persos riggés (option `rename` de `fbxDocument`).
 * L'os principal de chaque segment prend le nom Mixamo (`upperarm_l` → `LeftArm`). Les os secondaires
 * (torsions, doigts, vertèbres en plus) gardent un nom unique, suffixé : `LeftArm~upperarm_twist_01_l`.
 * `gameBone` ignore ce suffixe, leurs poids vont donc au même os de jeu. Les fusionner sous un même nom ferait
 * écraser la piste de l'os principal par la leur.
 * Racine (`root`) et cibles d'IK (`ik_*`) gardent leur nom : `gameBone` les met au bassin.
 */
const SIDE = { l: 'Left', r: 'Right' }
/** [motif, segment Mixamo, os principal] ; le côté est le dernier groupe capturé. */
const LIMB = [
  [/^clavicle_([lr])$/, 'Shoulder', true],
  [/^upperarm_([lr])$/, 'Arm', true],
  [/^upperarm_twist_\d+_([lr])$/, 'Arm', false],
  [/^lowerarm_([lr])$/, 'ForeArm', true],
  [/^lowerarm_twist_\d+_([lr])$/, 'ForeArm', false],
  [/^hand_([lr])$/, 'Hand', true],
  [/^(thumb|index|middle|ring|pinky)(_\d+|_metacarpal)*(_leaf)?_([lr])$/, 'Hand', false],
  [/^thigh_([lr])$/, 'UpLeg', true],
  [/^thigh_twist_\d+_([lr])$/, 'UpLeg', false],
  [/^calf_([lr])$/, 'Leg', true],
  [/^calf_twist_\d+_([lr])$/, 'Leg', false],
  [/^foot_([lr])$/, 'Foot', true],
  [/^ball_([lr])$/, 'ToeBase', true],
  [/^ball_leaf_([lr])$/, 'ToeBase', false],
]
/** Tronc : os principal → nom Mixamo ; les secondaires suivent le segment indiqué. */
const TRUNK = { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head', Head: 'Head' }
const TRUNK_EXTRA = { spine_04: 'Spine2', spine_05: 'Spine2', neck_02: 'Neck', head_leaf: 'Head' }

/** @param {string} name */
export function unrealToMixamo(name) {
  if (TRUNK[name]) return TRUNK[name]
  if (TRUNK_EXTRA[name]) return `${TRUNK_EXTRA[name]}~${name}`
  for (const [re, part, main] of LIMB) {
    const m = name.match(re)
    if (m) return main ? SIDE[m[m.length - 1]] + part : `${SIDE[m[m.length - 1]]}${part}~${name}`
  }
  return name
}
