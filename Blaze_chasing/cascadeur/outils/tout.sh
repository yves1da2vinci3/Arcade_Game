# tout.sh DOSSIER NOM : DOSSIER/NOM.json → FBX → Cascadeur (rig, physique) → NOM_avant.npz, NOM_apres.npz, NOM.casc. Dans MON instance seulement (port 8766) : ferme les autres scènes
W=$1; N=$2; cd "$(dirname "$0")"
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P fbx_blaze.py -- $W/$N.json $W/$N.fbx 2>&1 | grep -E "EXP|rror|line"
python3 casc.py nouvelle.py 60 | grep -i error
(echo "ENTREE='$W/$N.fbx'"; cat import2.py) | python3 casc.py - 90 | grep -E "rror|frames"
python3 casc.py rig.py 120 | grep -E "^err|rror"
(echo "SORTIE='$W/${N}_avant.npz'"; cat lire.py) | python3 casc.py - 60 | grep -i error
python3 casc.py physique.py 60 | grep -i error
sleep ${3:-10}
echo 'app.get_tools_manager().get_tool("AutoPhysicsTool").editor(view).apply(True, False)' | python3 casc.py - 100 | grep -i error
(echo "SORTIE='$W/${N}_apres.npz'"; cat lire.py) | python3 casc.py - 60 | grep -i error
echo "view.save('$W/$N.casc')" | python3 casc.py - 60 | grep -i error
ls $W/${N}_a*.npz $W/$N.casc
