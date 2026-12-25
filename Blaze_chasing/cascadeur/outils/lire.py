# Avant : SORTIE. Sans la première image (repos). Places (m) et rotations de chaque os, dans le monde
import numpy as np
J = {j.object.name.split(':')[-1]: j.object for j in ps.get_behaviours("Joint")}
n = scene.data_viewer().get_animation_size(); ks = sorted(J)
def R(o, f):
    r = o.Transform.global_rotation.get(f)
    for m in ('to_rotation_matrix', 'to_matrix'):
        if hasattr(r, m): return np.array(getattr(r, m)())
    return np.array(r, float)
np.savez(SORTIE, noms=np.array(ks), p=np.array([[J[k].Transform.global_position.get(f) for k in ks] for f in range(1, n)], float) / 100, r=np.array([[R(J[k], f) for k in ks] for f in range(1, n)]))
result = n - 1
