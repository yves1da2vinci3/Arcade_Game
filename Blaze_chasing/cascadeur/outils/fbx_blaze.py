# blender -b --factory-startup -P fbx_blaze.py -- geste.json sortie.fbx : le geste sur le squelette Mixamo de Blaze, à 60 images par seconde
import bpy, sys, json
from pathlib import Path
from mathutils import Matrix, Quaternion, Vector
a = sys.argv[sys.argv.index('--') + 1:]
d = json.load(open(a[0]))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(Path(__file__).resolve().parents[2] / 'Blaze_Idle.fbx'))
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
arm.animation_data_clear()
bpy.context.view_layer.objects.active = arm
# Le fichier est à l'échelle 1/100
if max((arm.matrix_world @ b.head_local).z for b in arm.data.bones) < 0.1: arm.scale *= 100
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
MAP = {'body': 'Hips', 'torso': 'Spine', 'chest': 'Spine2', 'head': 'Head'}
for c, C in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'sh{c}': C + 'Arm', f'el{c}': C + 'ForeArm', f'hand{c}': C + 'Hand', f'leg{c}': C + 'UpLeg', f'knee{c}': C + 'Leg', f'foot{c}': C + 'Foot'})
inv = {v: k for k, v in MAP.items()}
court = lambda n: n.split(':')[-1]
K = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
sc = bpy.context.scene
sc.render.fps = 60
for b in arm.pose.bones:
    b.matrix_basis = Matrix(); b.rotation_mode = 'QUATERNION'
bpy.context.view_layer.update()
# Coudes et genoux un peu pliés au repos : membres droits, Cascadeur ne sait pas de quel côté ils plient
avant = {b.name: b.matrix_local.copy() for b in arm.data.bones}
for nom, angle in (('LeftForeArm', -0.25), ('RightForeArm', -0.25), ('LeftLeg', 0.12), ('RightLeg', 0.12)):
    b = next(p for p in arm.pose.bones if court(p.name) == nom)
    m = b.matrix.copy()
    b.matrix = Matrix.Translation(m.translation) @ Matrix.Rotation(angle, 4, 'X') @ m.to_quaternion().to_matrix().to_4x4()
    bpy.context.view_layer.update()
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys: o.shape_key_clear()
    for mod in [m for m in o.modifiers if m.type == 'ARMATURE']:
        bpy.ops.object.modifier_copy(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
repos = {b.name: b.matrix_local.copy() for b in arm.data.bones}
par = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
hanches = sum((repos[n].translation for n in repos if court(n) in ('LeftUpLeg', 'RightUpLeg')), Vector()) / 2
racine = next(n for n, p in par.items() if not p)
def monde(t):
    x = min(t * 30, len(d['temps']) - 1); i = min(int(x), len(d['temps']) - 2); u = x - i
    D, M = {}, {}
    bas = Vector(d['bassin'][i]).lerp(Vector(d['bassin'][i + 1]), u)
    for b in arm.data.bones:
        n, p = b.name, par[b.name]
        g = inv.get(court(n))
        if g:
            qa, qb = (Quaternion((q[3], q[0], q[1], q[2])) for q in (d['os'][g][i], d['os'][g][i + 1]))
            if qa.dot(qb) < 0: qb.negate()
            q = qa.slerp(qb, u)
            D[n] = K @ q.to_matrix() @ K.transposed()
        else:
            D[n] = D[p] if p else Matrix.Identity(3)
        pos = (K @ bas + D[n] @ (avant[n].translation - hanches)) if not p else M[p].translation + D[p] @ (avant[n].translation - avant[p].translation)
        M[n] = Matrix.Translation(pos) @ (D[n] @ avant[n].to_3x3()).to_4x4()
    return M
n = int(round(d['temps'][-1] * 60)) + 1
suite = [monde(i / 60) for i in range(n)]
decale = Matrix.Translation(Vector((suite[0][racine].translation.x - repos[racine].translation.x, suite[0][racine].translation.y - repos[racine].translation.y, 0.09 - min(m.translation.z for k, m in repos.items() if court(k) in ('LeftFoot', 'RightFoot')))))
suite = [{k: decale @ m for k, m in repos.items()}] * 2 + suite
sc.frame_start, sc.frame_end = 0, len(suite) - 1
veille = {}
for f, M in enumerate(suite):
    for b in arm.pose.bones:
        p = par[b.name]
        q = ((repos[p].inverted() @ repos[b.name]) if p else repos[b.name]).inverted() @ ((M[p].inverted() @ M[b.name]) if p else M[b.name])
        r = q.to_quaternion()
        if b.name in veille: r.make_compatible(veille[b.name])
        veille[b.name] = r; b.rotation_quaternion = r
        b.keyframe_insert('rotation_quaternion', frame=f)
        if not p:
            b.location = q.translation; b.keyframe_insert('location', frame=f)
for b in arm.data.bones:
    if ':' not in b.name: b.name = 'mixamorig:' + b.name.replace('mixamorig', '')
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.fbx(filepath=a[1], use_selection=True, add_leaf_bones=False, bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0)
print('EXP', len(suite), len(arm.data.bones))
