/**
 * Animations capturées sur le mannequin Unreal (os `pelvis`, `spine_01`…), recopiées sur un boxeur du jeu.
 * Sert à Ken et Nova (build-ken.mjs, build-nova.mjs) ; le backfist de Jin-Soo suit le même chemin à la main.
 *
 * Étapes :
 *   1. FBX → Document, os renommés en Mixamo (`unrealToMixamo`, unreal.mjs). La pose de liaison de ces FBX n'est
 *      pas dans les axes de leurs os animés : elle est reprise du repos (`bindFromRest`) ;
 *   2. cuisson sur le mannequin lui-même (pipeline des persos riggés, glb temporaire, textures minuscules) ;
 *   3. transposition sur la cible (`transferClips`). Le repos du mannequin est sa garde de profil : le tronc est
 *      aligné aussi (`trunk`).
 */
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import os from 'node:os'
import { createIO } from './common.mjs'
import { fbxDocument } from './fbx.mjs'
import { buildRigged } from './rigged.mjs'
import { transferClips } from './transfer.mjs'
import { unrealToMixamo } from './unreal.mjs'

/**
 * @param {object} o
 * @param {import('@gltf-transform/core').Document} o.target  boxeur qui reçoit les clips (Document du glb construit)
 * @param {{ file: string, name: string }[]} o.animations  FBX du mannequin ; le premier sert aussi de maillage
 * @param {import('./rigged.mjs').BakeClip[]} o.bakeClip  extraits à cuire (`as` : nom du clip chez la cible)
 * @param {{ color: Buffer, normal?: Buffer, metalRough?: Buffer, mime?: string }} o.textures  n'importe lesquelles
 * @param {string} o.name  préfixe du glb temporaire et des logs
 * @param {boolean} [o.proxyMesh]  FBX sans maillage (captures MotionSmith, squelette UE5) : maillage de substitution
 *   (`proxyMesh` de fbx.mjs)
 * @param {(path: string) => Promise<import('three').Object3D>} [o.load]  lecteur de fichier (défaut : FBX), cf. fbxDocument
 * @param {(name: string) => string} [o.rename]  noms d'os ramenés à Mixamo (défaut : `unrealToMixamo`)
 * @param {boolean} [o.trunk]  aligne aussi bassin, buste et tête sur leurs repères de repos (défaut : oui, garde de profil
 *   du mannequin ; non pour une source déjà droite et de face, comme les clips vid2anim)
 * @param {boolean} [o.twist]  oriente aussi jambes et pieds comme le bassin (repos du mannequin de profil, cf. `transferClips`)
 * @param {(...a: unknown[]) => void} o.log
 */
export async function mannequinClips({ target, animations, bakeClip, textures, name, proxyMesh = false, load, rename = unrealToMixamo, trunk = true, twist = false, log }) {
  const tmp = `${os.tmpdir()}/${name}-mannequin.glb`
  const mlog = (...a) => log('[mannequin]', ...a)
  const doc = await fbxDocument({
    model: animations[0].file,
    animations,
    textures,
    material: 'mannequin',
    rename,
    load,
    bindFromRest: true,
    proxyMesh,
    log: mlog,
  })
  await buildRigged({
    name: 'mannequin',
    src: doc,
    out: tmp,
    headFrac: 0.8,
    gloveBelow: 1.05,
    bootTop: 0.15,
    cutBelow: 1.1,
    texSize: { color: 64, normal: 64, metalRough: 64 },
    bakeClip,
  })
  await MeshoptDecoder.ready
  const io = (await createIO()).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const r = transferClips(await io.read(tmp), bakeClip.map((c) => c.as), target, { label: 'mannequin', trunk, twist })
  fs.rmSync(tmp)
  log(`mannequin transposé : hanche ×${r.scale.toFixed(2)}, alignement épaule ${r.shoulder.toFixed(0)}°, coude ${r.elbow.toFixed(0)}°, hanche ${r.hip.toFixed(0)}°, buste ${r.chest.toFixed(0)}°`)
}
