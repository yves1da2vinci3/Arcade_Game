"""python3 poids.py DOSSIER geste… : écart du bassin trouvé par AutoPhysics (NOM_avant.npz, NOM_apres.npz) → poids.json, en mètres, à 30 images par seconde."""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d

ici = Path(__file__).with_name('poids.json')
out = json.loads(ici.read_text()) if ici.exists() else {}
for g in sys.argv[2:]:
    a, b = (np.load(f'{sys.argv[1]}/{g}_{k}.npz') for k in ('avant', 'apres'))
    i = list(a['noms']).index('Hips')
    out[g] = gaussian_filter1d(b['p'][:, i] - a['p'][:, i], 1.6, axis=0, mode='nearest').round(4).tolist()
ici.write_text(json.dumps(out))
