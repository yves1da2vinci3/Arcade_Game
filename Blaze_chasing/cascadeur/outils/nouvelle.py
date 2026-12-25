# Avant : ENTREE. Nouvelle scène, puis le .fbx
sm = app.get_scene_manager()
v = sm.create_application_scene(); sm.set_current_scene(v)
for s in list(sm.scenes()):
    if s != v: sm.remove_application_scene(s)
