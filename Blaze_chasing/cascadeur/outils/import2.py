l = app.get_tools_manager().get_tool("FbxSceneLoader").get_fbx_loader(view)
l.import_scene(ENTREE)
js = ps.get_behaviours("Joint")
P = {j.object.name.split(':')[-1]: j.object.Transform.global_position.get(0) for j in js}
result = {"joints": len(js), "frames": scene.data_viewer().get_animation_size(), "Hips": [round(float(x), 2) for x in P["Hips"]], "Head": [round(float(x), 2) for x in P["Head"]], "RightHand": [round(float(x), 2) for x in P["RightHand"]]}
