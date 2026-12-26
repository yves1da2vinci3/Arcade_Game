/**
 * Mesure la fluidité des coups, sans navigateur : chaque coup de pied et chaque combo est joué
 * dans la simulation (vrais délais d'annulation, arrêts sur image compris) contre une cible passive,
 * et à chaque pas de 1/60 s le squelette est animé par `animateRig` comme sur le ring (`Boxer.tsx`).
 *
 * Le squelette et les animations sont ceux du vrai modèle (scripts/load-model.ts, modelPose.ts), comme à l'écran.
 *
 * Relevé dans le repère du boxeur : pieds et poings, rotation de la tête, et bassin.
 * - accélération max : intensité du geste (un fouetté est sec, c'est voulu) ; au-delà de ACCEL_MAX, le membre
 *   saute (jambe qui fait un tour parasite, angle qui bascule) même pendant un arrêt sur image ;
 * - coupure : pic d'accélération isolé sur une image, au-dessus de ses deux voisines. C'est ce que l'œil
 *   lit comme un mouvement « coupé » (membre qui saute, vitesse qui change d'un coup) : c'est le critère,
 *   jugé pendant les coups de pied et le retour en garde (ni les poings d'un combo, ni la reprise
 *   après l'arrêt sur image d'un impact, qui est un gel voulu) ;
 * - bassin : écart à la position du boxeur dans la simulation. Au-delà de DRIFT_MAX, le corps n'est plus là où il
 *   se bat : il traverse l'adversaire, ou revient d'un bond à la fin du geste (les balayages au sol s'étirent plus) ;
 * - appuis : au passage d'un coup au suivant dans un combo (fondu compris), vitesse du pied le plus lent. Les deux pieds
 *   rapides à la fois : le perso échange ses appuis en glissant, au lieu d'enchaîner (jugé aussi sur les combos de poings) ;
 * - tête : vitesse de rotation (un basculement d'un côté à l'autre dépasse largement le seuil).
 * Lancer : npm run check:motion  (MOTION_ALL=1 pour le détail de chaque scénario ;
 * MOTION_TRACE=ken:ushiro ou MOTION_TRACE=nova:#2 pour la trace image par image d'un coup ou d'un combo)
 */
import * as THREE from 'three'
import { CHARACTER_IDS, type CharacterId } from '../src/game/boxe/characters'
import { KITS, clipP, type ActionId, type MoveDef } from '../src/game/boxe/kits'
import { BoxingSim } from '../src/game/boxe/sim'
import { animateRig, type BoxerRig } from '../src/three/boxe/boxer/BoxerModel'
import { applyPose, type PosedModel } from '../src/three/boxe/boxer/modelPose'
import { loadModel } from './load-model'

const DT = 1 / 60
const SHOW_ALL = !!process.env.MOTION_ALL
const TRACE = process.env.MOTION_TRACE?.split(':')

/**
 * Seuils relevés sur les captures réelles, juste au-dessus du pire geste sain (vrilles de Jin-Soo et de Zumbi) :
 * au-delà, le membre change de vitesse en une image (coupure visible) ou la tête bascule.
 */
const CUT_WARN = 650 // m/s² au-dessus de la moyenne des deux images voisines
/** Garde-fou, y compris pendant les arrêts sur image : au-delà, le membre saute (tour parasite, angle qui bascule). */
const ACCEL_MAX = 3600 // m/s²
const HEAD_WARN = 90 // rad/s
const DRIFT_MAX = 0.8 // m, à l'échelle du modèle
/** Avertissement seulement (« ~ ») : un coup sauté ou au sol (Zumbi, Jin-Soo, Lotus) bouge les deux pieds exprès. */
const FEET_WARN = 15 // m/s
const PASSAGE = 8 // images jugées après le début du coup suivant

// ── Squelette : groupes vides aux mesures du modèle procédural (BoxerModel.tsx, ProceduralModel) ──
const group = (parent: THREE.Object3D | null, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
const ref = <T,>(v: T) => ({ current: v })

function makeRig(model: PosedModel) {
  const root = group(null)
  const body = group(root)
  const torso = group(body, 0, 0.86, 0)
  const chest = group(torso, 0, 0.26, 0)
  const head = group(chest, 0, 0.51, 0.02)
  const arm = (x: number) => {
    const sh = group(chest, x, 0.24, 0)
    const el = group(sh, 0, -0.29, 0)
    const hand = group(el, 0, -0.17, 0)
    const fist = group(hand, 0, -0.14, 0)
    return { sh, el, hand, fist }
  }
  const leg = (x: number) => {
    const hip = group(body, x, 0.64, 0)
    const knee = group(hip, 0, -0.3, 0)
    const foot = group(knee, 0, -0.22, 0)
    const toe = group(foot, 0, -0.05, 0.12)
    return { hip, knee, foot, toe }
  }
  const aL = arm(0.37)
  const aR = arm(-0.37)
  const lL = leg(0.14)
  const lR = leg(-0.14)
  const rig: BoxerRig = {
    body: ref(body),
    torso: ref(torso),
    chest: ref(chest),
    head: ref(head),
    legL: ref(lL.hip),
    legR: ref(lR.hip),
    kneeL: ref(lL.knee),
    kneeR: ref(lR.knee),
    footL: ref(lL.foot),
    footR: ref(lR.foot),
    armL: { sh: ref(aL.sh), el: ref(aL.el), hand: ref(aL.hand) },
    armR: { sh: ref(aR.sh), el: ref(aR.el), hand: ref(aR.hand) },
    walk: ref(0),
    step: ref({ w: 0, dx: 0, dz: 1 }),
    dims: ref({
      hipL: new THREE.Vector3(0.14, 0.64, 0),
      hipR: new THREE.Vector3(-0.14, 0.64, 0),
      thigh: 0.3,
      shin: 0.22,
      ankleY: 0.12,
      scale: 1,
      upper: 0.29,
      fore: 0.31,
      shoulderX: 0.37,
      torso: new THREE.Vector3(0, 0.86, 0),
      chest: new THREE.Vector3(0, 0.26, 0),
      shL: new THREE.Vector3(0.37, 0.24, 0),
      shR: new THREE.Vector3(-0.37, 0.24, 0),
    }),
    guards: ref(null),
    clip: ref(null),
    koMem: ref({ state: null, from: null, pick: 0, up: null, upLen: 1, roll: null }),
    sway: ref({ lean: 0, roll: 0 }),
  } as BoxerRig
  // Vrai modèle, posé comme dans GltfBoxer : enfant du corps du rig
  const scale = model.dims?.scale ?? 1
  body.scale.setScalar(scale)
  body.add(model.root)
  rig.dims.current = model.dims
  const tip = (bone: THREE.Object3D, x: number, y: number, z: number) => bone.getObjectByName('bout') ?? Object.assign(group(bone, x, y, z), { name: 'bout' })
  return {
    root,
    rig,
    head: model.head,
    points: { 'pied G': tip(model.footL!, 0, -0.05, 0.12), 'pied D': tip(model.footR!, 0, -0.05, 0.12), 'poing G': tip(model.armL.hand, 0, -0.08, 0), 'poing D': tip(model.armR.hand, 0, -0.08, 0) },
  }
}

const isKick = (m: MoveDef) => m.kind === 'kick' || m.kind === 'knee' || m.kind === 'sweep'

interface Worst {
  accel: number
  where: string
  cut: number
  cutWhere: string
  head: number
  headWhere: string
  drift: number
  driftWhere: string
  feet: number
  feetWhere: string
}

/** Joue un scénario (appui suivant dès que la touche du coup en cours est comptée, comme un joueur) et relève le pire à-coup. */
function measure(model: PosedModel, char: CharacterId, presses: ActionId[] | MoveDef, dist: number, trace = false): Worst {
  const sim = new BoxingSim([
    { slot: 0, name: 'A', color: '#fff', char },
    { slot: 1, name: 'B', color: '#000', char: 'titan' },
  ])
  sim.phase = 'fight'
  const [a, b] = sim.fighters
  a.x = 0
  a.z = -3
  a.facing = 0
  b.x = 0
  b.z = -3 + dist
  b.facing = Math.PI
  a.cds = [0, 0, 0]
  const { root, rig, head, points } = makeRig(model)
  const prev = new Map<string, { p: THREE.Vector3; v: THREE.Vector3 | null; a: number[]; label: string; kick: boolean }>()
  const tmp = new THREE.Vector3()
  const worst: Worst = { accel: 0, where: '', cut: 0, cutWhere: '', head: 0, headWhere: '', drift: 0, driftWhere: '', feet: 0, feetWhere: '' }
  let prevHead: THREE.Quaternion | null = null
  let sinceFreeze = 99
  let current: MoveDef | null = null
  let sinceMove = 99
  const frame = (t: number, record: boolean) => {
    sim.step(DT)
    a.stamina = 100
    const f = a
    animateRig(
      rig,
      {
        state: f.state,
        stateT: f.stateT,
        side: f.side,
        guard: f.guard,
        moving: f.moving,
        speedBuff: false,
        winner: false,
        seed: 0,
        char,
        move: f.state === 'move' && f.move ? { clip: f.move.clip, p: clipP(f.move, f.stateT, f.recover), startup: f.move.hits[0].at } : null,
        stunFor: f.stunFor,
        show: null,
      },
      t,
      DT,
    )
    applyPose(model, rig)
    root.updateMatrixWorld(true)
    const label = f.state === 'move' && f.move ? `${f.move.name} à ${Math.round((f.stateT / f.move.duration) * 100)} %` : f.state
    // Seuls les coups de pied (et le retour en garde) sont jugés ; les poings d'un combo ne comptent pas,
    // ni la reprise après un arrêt sur image (le gel à l'impact est voulu)
    // (le compteur de gel tombe à zéro pendant le pas : les deux images qui suivent sont encore la reprise)
    sinceFreeze = sim.hitStopT > 0 || sim.superT > 0 || sim.fighters[0].freeze > 0 ? 0 : sinceFreeze + 1
    const kick = (f.state !== 'move' || !f.move || isKick(f.move)) && sinceFreeze > 2
    for (const [name, obj] of Object.entries(points)) {
      obj.getWorldPosition(tmp)
      const last = prev.get(name)
      const v = last ? tmp.clone().sub(last.p).divideScalar(DT) : null
      const hist = last?.a ?? []
      if (record && v && last?.v) {
        const acc = v.clone().sub(last.v).length() / DT
        if (acc > worst.accel) {
          worst.accel = acc
          worst.where = `${name}, ${label}`
        }
        // Image précédente : pic isolé si elle dépasse la moyenne de ses deux voisines
        if (hist.length >= 2) {
          const cut = hist[hist.length - 1] - (hist[hist.length - 2] + acc) / 2
          if (last.kick && cut > worst.cut) {
            worst.cut = cut
            worst.cutWhere = `${name}, ${last.label}`
          }
        }
        hist.push(acc)
        if (hist.length > 2) hist.shift()
      }
      prev.set(name, { p: tmp.clone(), v, a: hist, label, kick })
    }
    // Appuis : seulement quand un coup en remplace un autre (le premier part de la garde)
    const now = f.state === 'move' ? f.move : null
    sinceMove = now && current && now !== current ? 0 : now ? sinceMove + 1 : 99
    current = now
    const feet = Math.min(prev.get('pied G')?.v?.length() ?? 0, prev.get('pied D')?.v?.length() ?? 0)
    if (record && sinceMove < PASSAGE && feet > worst.feet) {
      worst.feet = feet
      worst.feetWhere = label
    }
    if (trace && record) {
      const r = (n: number) => n.toFixed(2).padStart(6)
      const speeds = Object.entries(points).map(([name]) => `${name} ${r(prev.get(name)?.v?.length() ?? 0)} m/s ${r((prev.get(name)?.a.at(-1) ?? 0) / 100)}`)
      console.log(`${label.padEnd(30)} poids ${r(rig.clip.current?.w ?? 0)} image ${r((rig.clip.current?.p ?? 0) * 100)} | ${speeds.join(' | ')}`)
    }
    // Bassin : écart horizontal à la position du boxeur
    const hipL = model.legL.getWorldPosition(new THREE.Vector3())
    const hip = model.legR.getWorldPosition(tmp).add(hipL).multiplyScalar(0.5)
    const drift = Math.hypot(hip.x, hip.z)
    if (record && drift > worst.drift) {
      worst.drift = drift
      worst.driftWhere = label
    }
    // Vitesse de rotation de la tête, tous axes confondus (le lacet seul bascule quand la tête s'incline)
    const hq = head.getWorldQuaternion(new THREE.Quaternion())
    if (record && prevHead) {
      const w = hq.angleTo(prevHead) / DT
      if (w > worst.head) {
        worst.head = w
        worst.headWhere = label
      }
    }
    prevHead = hq
  }
  let t = 0
  // Garde stable avant le premier appui
  for (let i = 0; i < 40; i++) frame((t += DT), false)
  let pressed = 1
  if (Array.isArray(presses)) sim.action(0, presses[0])
  else {
    // Coup seul (y compris ceux qui n'existent que dans les suites)
    ;(sim as unknown as { startMove: (f: typeof a, m: MoveDef, chain: string[], fin: null) => void }).startMove(a, presses, [], null)
    presses = []
  }
  for (let i = 0; i < 60 * 3; i++) {
    frame((t += DT), true)
    if (pressed < presses.length && a.state === 'move' && a.move && a.hitIdx >= a.move.hits.length) sim.action(0, presses[pressed++])
    if (a.state === 'idle' && pressed >= presses.length) {
      for (let k = 0; k < 20; k++) frame((t += DT), true)
      break
    }
  }
  return worst
}

const fmt = (w: Worst) =>
  `coupure ${Math.round(w.cut).toString().padStart(4)} (${w.cutWhere}) · accél. max ${Math.round(w.accel).toString().padStart(4)} · tête ${w.head.toFixed(1)} rad/s (${w.headWhere}) · bassin ${w.drift.toFixed(2)} m (${w.driftWhere}) · appuis ${w.feet.toFixed(1)} m/s (${w.feetWhere})`
const isBad = (w: Worst) => w.cut > CUT_WARN || w.accel > ACCEL_MAX || w.head > HEAD_WARN || w.drift > DRIFT_MAX

if (TRACE) {
  const kit = KITS[TRACE[0] as CharacterId]
  const combo = TRACE[1].startsWith('#') ? kit.combos[+TRACE[1].slice(1)] : null
  const m = combo ? kit.moves[combo.moves[0]] : kit.moves[TRACE[1]]
  console.log(fmt(measure(await loadModel(TRACE[0] as CharacterId), TRACE[0] as CharacterId, combo ? combo.seq : m, Math.max(1.06, m.range - 0.25), true)))
  process.exit(0)
}

let flagged = 0
let slides = 0
const rows: string[] = []
for (const char of CHARACTER_IDS) {
  const kit = KITS[char]
  const model = await loadModel(char)
  // Chaque coup de pied ou de genou du kit, seul
  for (const m of Object.values(kit.moves)) {
    if (!isKick(m)) continue
    const w = measure(model, char, m, Math.max(1.06, m.range - 0.25))
    const bad = isBad(w)
    if (bad) flagged += 1
    if (bad || SHOW_ALL) rows.push(`${bad ? '✗' : ' '} ${char.padEnd(6)} ${m.name.padEnd(22)} ${fmt(w)}`)
  }
  for (const c of kit.combos) {
    const first = kit.moves[c.moves[0]]
    const w = measure(model, char, c.seq, Math.max(1.06, first.range - 0.25))
    const bad = isBad(w)
    const slide = w.feet > FEET_WARN
    if (bad) flagged += 1
    if (slide) slides += 1
    if (bad || slide || SHOW_ALL) rows.push(`${bad ? '✗' : slide ? '~' : ' '} ${char.padEnd(6)} ${('combo ' + c.name).padEnd(22)} ${fmt(w)}`)
  }
}
console.log(rows.join('\n') || 'aucune coupure au-dessus des seuils')
console.log(`check-motion : ${flagged} scénario(s) au-delà des seuils (coupure ${CUT_WARN} m/s², accélération ${ACCEL_MAX} m/s², tête ${HEAD_WARN} rad/s, bassin ${DRIFT_MAX} m), ${slides} combo(s) aux appuis rapides (~, plus de ${FEET_WARN} m/s)`)
if (flagged) process.exitCode = 1
