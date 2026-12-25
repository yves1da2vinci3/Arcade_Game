# Physique automatique de Cascadeur sur toute la durée, puis recopie sur les clés
ids = list(scene.layers_viewer().all_layer_ids()); n = scene.data_viewer().get_animation_size()
scene.get_layers_selector().set_full_selection_by_parts(ids, 1, n - 1)
ed = app.get_tools_manager().get_tool("AutoPhysicsTool").editor(view)
print(ed.turn_on())
