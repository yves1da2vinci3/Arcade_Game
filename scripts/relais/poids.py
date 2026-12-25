"""poids.py DOSSIER geste… : écart du bassin trouvé par AutoPhysics (NOM_avant.npz, NOM_apres.npz) → poids.json, en mètres, à 30 images par seconde."""
import json
import sys
from pathlib import Path

import numpy as np

ici = Path(__file__).with_name('poids.json')
out = json.loads(ici.read_text()) if ici.exists() else {}
noyau = np.exp(-0.5 * (np.arange(-6, 7) / 1.6) ** 2)
noyau /= noyau.sum()
for g in sys.argv[2:]:
    a, b = (np.load(f'{sys.argv[1]}/{g}_{k}.npz') for k in ('avant', 'apres'))
    i = list(a['noms']).index('Hips')
    d = np.pad(b['p'][:, i] - a['p'][:, i], ((6, 6), (0, 0)), mode='edge')
    out[g] = np.stack([np.convolve(d[:, k], noyau, 'valid') for k in range(3)], 1).round(4).tolist()
    print(g, len(out[g]), 'images, bassin en hauteur de', min(v[1] for v in out[g]), 'à', max(v[1] for v in out[g]))
ici.write_text(json.dumps(out))
