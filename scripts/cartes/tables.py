"""
Rend les tables vides des jeux de cartes (8 Américain et Kem's), en 1920 × 1080.

/Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/cartes/tables.py -- huit|kems <dossier> [essai]

`essai` : petite image en quelques secondes, pour régler.

Deux images par table : {table}-base.png (la salle, néons éteints) et {table}-neon.png (les seuls tubes, en blanc sur noir).
scripts/cartes/tables.mjs ajoute le halo et fait de la seconde un masque, que la TV teinte en jeu.
"""
import math
import sys

import bpy

quoi, dossier, *essai = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def lineaire(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v] + [1]


def matiere(nom, couleur, rugueux=0.5, metal=0.0, grain=0.0, echelle=60.0, vernis=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = lineaire(couleur)
    b.inputs["Roughness"].default_value = rugueux
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = vernis
    if grain:
        c = n.new("ShaderNodeTexCoord")
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = echelle
        t.inputs["Detail"].default_value = 6
        k = n.new("ShaderNodeBump")
        k.inputs["Strength"].default_value = grain
        k.inputs["Distance"].default_value = 0.02
        l.new(c.outputs["Object"], t.inputs["Vector"])
        l.new(t.outputs["Fac"], k.inputs["Height"])
        l.new(k.outputs["Normal"], b.inputs["Normal"])
    return m


def objet(nom, sommets, faces, mat, lisse=True):
    me = bpy.data.meshes.new(nom)
    me.from_pydata(sommets, [], faces)
    me.update()
    o = bpy.data.objects.new(nom, me)
    scene.collection.objects.link(o)
    me.materials.append(mat)
    if lisse:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return o


def courbe(a, b, n, cx=0.0, cy=0.0, pas=360):
    """Contour arrondi entre l'ellipse (n = 2) et le rectangle (n grand)."""
    pts = []
    for i in range(pas):
        t = 2 * math.pi * i / pas
        c, s = math.cos(t), math.sin(t)
        r = (abs(c / a) ** n + abs(s / b) ** n) ** (-1 / n)
        pts.append((cx + r * c, cy + r * s))
    return pts


def anneau(nom, dehors, dedans, profil, mat):
    """Bordure entre deux contours. `profil` : (part du chemin de dehors à dedans, hauteur)."""
    n = len(dehors)
    v = [(o[0] + (i[0] - o[0]) * t, o[1] + (i[1] - o[1]) * t, z) for t, z in profil for o, i in zip(dehors, dedans)]
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(profil) - 1) for i in range(n)]
    return objet(nom, v, f, mat)


def disque(nom, contour, z, mat):
    return objet(nom, [(x, y, z) for x, y in contour], [tuple(range(len(contour)))], mat, False)


neons, lampes = [], []


def neon(nom, points, rayon, ferme=True, force=9.0):
    c = bpy.data.curves.new(nom, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = rayon
    c.bevel_resolution = 4
    s = c.splines.new("POLY")
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_cyclic_u = ferme
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    n = m.node_tree.nodes
    n.clear()
    e = n.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = force
    s = n.new("ShaderNodeOutputMaterial")
    m.node_tree.links.new(e.outputs[0], s.inputs[0])
    c.materials.append(m)
    o = bpy.data.objects.new(nom, c)
    scene.collection.objects.link(o)
    neons.append(o)


def lampe(x, y, z, taille, watts, couleur, vers=(0, 0, 0)):
    d = bpy.data.lights.new("lampe", "AREA")
    d.size, d.energy, d.color = taille, watts, lineaire(couleur)[:3]
    o = bpy.data.objects.new("lampe", d)
    o.location = (x, y, z)
    from mathutils import Vector
    o.rotation_euler = (Vector(vers) - o.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)
    lampes.append(o)


cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
scene.camera = cam
monde = bpy.data.worlds.new("monde")
monde.use_nodes = True
scene.world = monde
fond = monde.node_tree.nodes["Background"]
fond.inputs["Color"].default_value = lineaire("#3a2468")

if quoi == "huit":
    # Vue de dessus : 100 pixels de la TV font une unité, l'origine est au centre de l'écran
    P = lambda x, y: ((x - 960) / 100, (540 - y) / 100)
    cx, cy = P(960, 600)
    dehors = courbe(10.15, 4.72, 2.7, cx, cy)
    dx, dy = P(960, 577)
    dedans = courbe(8.66, 3.32, 2.75, dx, dy)
    disque("sol", courbe(20, 20, 2), -3, matiere("sol", "#1a0f33", 0.75))
    anneau("cuir", dehors, dedans, [(0, -2.6), (0.0, -0.5), (0.035, -0.1), (0.1, 0.22), (0.2, 0.42), (0.32, 0.46), (0.43, 0.36), (0.5, 0.16), (0.53, -0.02)], matiere("cuir", "#2a1e3a", 0.5, grain=0.22, echelle=16, vernis=0.08))
    anneau("gorge", dehors, dedans, [(0.53, -0.02), (0.55, -0.06), (0.63, -0.06), (0.65, 0.06)], matiere("gorge", "#1a1026", 0.35))
    anneau("bord", dehors, dedans, [(0.65, 0.06), (0.69, 0.14), (0.78, 0.17), (0.9, 0.13), (0.97, 0.02), (1.0, -0.12)], matiere("bord", "#432a6c", 0.46, grain=0.12, echelle=30, vernis=0.2))
    disque("tapis", courbe(8.75, 3.4, 2.75, dx, dy), -0.1, matiere("tapis", "#0d6b3b", 0.95, grain=0.55, echelle=34))
    neon("neon", [(o[0] + (i[0] - o[0]) * 0.59, o[1] + (i[1] - o[1]) * 0.59, 0.03) for o, i in zip(dehors, dedans)], 0.045)
    lampe(-3, 7, 9, 7, 900, "#cdb8ff")
    lampe(0, 0.5, 8, 3.5, 620, "#fff0d2")
    lampe(9, -6, 6, 5, 110, "#9a86e8")
    fond.inputs["Strength"].default_value = 0.35
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 19.2
    cam.location = (0, 0, 20)
else:
    # Table en perspective : l'anneau de néon mesuré sur l'image de référence (haut 1081 px à y = 406, bas 1521 px à y = 883)
    H, Y = 5.0, 6.075
    cam.location = (0, 0, H)
    cam.rotation_euler = (math.radians(90 - 37.3), 0, 0)
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(35)
    cuir = matiere("cuir", "#2c1b40", 0.45, grain=0.1, echelle=34, vernis=0.15)
    tapis = matiere("tapis", "#3a2468", 0.9, grain=0.35, echelle=40)
    dehors = courbe(3.42, 2.16, 5, 0, Y - 0.03)
    dedans = courbe(2.8, 1.57, 5, 0, Y)
    anneau("bourrelet", dehors, dedans, [(0.0, -0.5), (-0.01, -0.3), (0.03, -0.12), (0.12, 0.02), (0.3, 0.09), (0.55, 0.08), (0.74, 0.02), (0.79, -0.02)], cuir)
    anneau("socle", dehors, dedans, [(0.1, -2.4), (0.1, -0.6)], matiere("socle", "#1a1028", 0.5))
    disque("tapis", courbe(2.98, 1.75, 5, 0, Y), -0.02, tapis)
    neon("neon", [(x, y, 0.0) for x, y in courbe(2.9, 1.67, 5, 0, Y)], 0.017, force=8)
    neon("liseré", [(x, y, -0.012) for x, y in courbe(2.68, 1.46, 5, 0, Y)], 0.0055, force=1.6)
    neon("ceinture", [(x, y, -0.3) for x, y in courbe(3.45, 2.19, 5, 0, Y - 0.03)], 0.02, force=7)
    disque("sol", courbe(30, 30, 2, 0, 8), -2.4, matiere("sol", "#1d1138", 0.32, grain=0.1, echelle=8))
    # Banquettes en arc, dossier à coussins verticaux, de chaque côté du passage
    velours = matiere("velours", "#5a2a80", 0.55, grain=0.25, echelle=30, vernis=0.1)
    laiton = matiere("laiton", "#b98645", 0.3, metal=1)
    for cote in (-1, 1):
        R, ox, oy = 6.1, 0.0, 6.9
        a0, a1, n = math.radians(23), math.radians(122), 15
        for k in range(n):
            u0, u1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
            v, f = [], []
            NU, prof = 10, [(0.0, -1.0), (0.0, -0.5), (0.05, 0.35), (0.12, 0.85), (0.3, 1.02), (0.5, 0.95)]
            for j in range(NU + 1):
                w = j / NU
                bombe = 0.22 * math.sin(math.pi * w) ** 0.6
                u = u0 + (u1 - u0) * w
                for d, z in prof:
                    r = R + d - bombe * (1 if z < 0.9 else 0.5)
                    v.append((ox + cote * r * math.sin(u), oy + r * math.cos(u) * 0.62, z))
            m = len(prof)
            f = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(NU) for i in range(m - 1)]
            objet("dossier", v, f, velours)
        # Assise
        v, f, NA = [], [], 60
        prof = [(-1.45, -2.2), (-1.45, -1.25), (-1.38, -1.05), (-1.2, -0.98), (0.0, -0.98)]
        for j in range(NA + 1):
            u = a0 + (a1 - a0) * j / NA
            v += [(ox + cote * (R + d) * math.sin(u), oy + (R + d) * math.cos(u) * 0.62, z) for d, z in prof]
        m = len(prof)
        f = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(NA) for i in range(m - 1)]
        objet("assise", v, f, velours)
        bout = [(ox + cote * (R + d) * math.sin(a0), oy + (R + d) * math.cos(a0) * 0.62, z) for d, z in [(-1.5, -2.3), (0.6, -2.3), (0.6, 1.05), (0.0, 1.05), (-0.15, -0.9), (-1.5, -0.9)]]
        objet("joue", bout, [tuple(range(6))], velours, False)
        neon("dossier", [(ox + cote * (R + 0.42) * math.sin(a0 + (a1 - a0) * j / 60), oy + (R + 0.42) * math.cos(a0 + (a1 - a0) * j / 60) * 0.62, 1.12) for j in range(61)], 0.022, False, 5)
        b = bout[2]
        neon("montant", [(b[0], b[1] - 0.12, -0.9), (b[0], b[1] - 0.12, 1.12)], 0.02, False, 5)
        # Tabouret : pied en laiton et assise ronde, au bord de l'image
        for r, z0, z1, mat in ((0.36, -2.4, -2.34, laiton), (0.05, -2.34, -1.3, laiton), (0.62, -1.3, -1.02, velours)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=r, depth=z1 - z0, location=(cote * 4.35, 7.0, (z0 + z1) / 2))
            o = bpy.context.object
            o.data.materials.append(mat)
            o.modifiers.new("b", "BEVEL").width = min(0.05, (z1 - z0) * 0.4)
            bpy.ops.object.shade_smooth_by_angle()
    objet("mur", [(-14, 12.2, -3), (14, 12.2, -3), (14, 12.2, 8), (-14, 12.2, 8)], [(0, 1, 2, 3)], matiere("mur", "#241546", 0.6))
    lampe(0, 6, 7, 4, 360, "#c9b2ff", (0, 6, 0))
    lampe(-7, 5, 5, 4, 130, "#6a7bff", (0, 7, 0))
    lampe(7, 5, 5, 4, 130, "#e069c8", (0, 7, 0))
    lampe(0, 1.5, 3.5, 3, 90, "#ffd7ae", (0, 5, 0))
    fond.inputs["Strength"].default_value = 0.22

r = scene.render
r.engine = "CYCLES"
scene.cycles.samples = 12 if essai else 24
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
r.resolution_x, r.resolution_y = 1920, 1080
r.resolution_percentage = 40 if essai else 100
r.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"

for o in neons:
    o.hide_render = True
r.filepath = f"{dossier}/{quoi}-base.png"
bpy.ops.render.render(write_still=True)

# Les tubes seuls, cachés là où un meuble passe devant
for o in neons:
    o.hide_render = False
for o in lampes:
    o.hide_render = True
fond.inputs["Strength"].default_value = 0
scene.cycles.max_bounces = 0
for m in bpy.data.materials:
    b = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = (0, 0, 0, 1)
        b.inputs["Specular IOR Level"].default_value = 0
        b.inputs["Metallic"].default_value = 0
        b.inputs["Coat Weight"].default_value = 0
scene.cycles.samples = 12
scene.cycles.use_denoising = False
r.filepath = f"{dossier}/{quoi}-neon.png"
bpy.ops.render.render(write_still=True)
