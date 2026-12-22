"""Fabrique les oiseaux avec Blender et les exporte en .glb pour le jeu.

    pip install bpy==5.3.1          (ou : blender -b -P tools/birds/build.py -- cigogne)
    python tools/birds/build.py [--apercu DOSSIER] [cigogne faucon chouette coq corbeau vautour]

--apercu rend aussi une image de chaque oiseau, et sa silhouette seule.
"""
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bpy  # noqa: E402
import kit  # noqa: E402
from designs import ALL  # noqa: E402

OUT = HERE.parents[1] / 'client' / 'public' / 'birds'
MAX_TRIS = 15000


def make(name, preview):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(name)
    parts, table, marks = ALL[name]()
    mats = {k: kit.material(k, color, **opts) for k, color, opts in table}
    objects = [p.build({k: m['mat'] for k, m in mats.items()}) for p in parts]
    wing = next(p for p in parts if p.name == 'aile')
    tris = sum(len(o.data.polygons) * (2 if o.name.startswith('aile') else 1) for o in objects)
    print(f'{name} : {tris} triangles', {o.name: len(o.data.polygons) for o in objects}, flush=True)
    assert tris < MAX_TRIS, f'{name} dépasse {MAX_TRIS} triangles'

    # l'autre aile, seulement pour les ombres et l'aperçu
    twins = []
    root = bpy.data.objects.new('miroir', None)
    bpy.context.collection.objects.link(root)
    root.scale.x = -1
    pairs = {}
    for p in parts:
        if p.name.startswith('aile'):
            t = p.object.copy()
            bpy.context.collection.objects.link(t)
            t.parent = pairs[p.parent.name] if p.parent else root
            pairs[p.name] = t
            t.hide_render = True
            twins.append(t)

    maps = kit.bake(objects, mats, twins)
    images = [kit.image(f'{name}_couleur', maps[0], 1024, True), kit.image(f'{name}_masque', maps[1], 512, False)]
    final = kit.final_material(name, images)
    for o in objects:
        o.data.materials.clear()
        o.data.materials.append(final)
        o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
        o.data.color_attributes.remove(o.data.color_attributes['info'])
    empties = []
    for key, (part, at) in marks.items():
        e = bpy.data.objects.new(key, None)
        bpy.context.collection.objects.link(e)
        e.parent = part.object
        e.location = kit.to_blender(kit.V(at) - part.pivot)
        empties.append(e)
    if preview:
        shoot(name, preview)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects + empties:
        o.select_set(True)
    OUT.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{name}.glb'), export_format='GLB', use_selection=True, export_yup=True,
                              export_image_format='WEBP', export_image_quality=86, export_animations=False, export_tangents=False)
    print(name, (OUT / f'{name}.glb').stat().st_size // 1024, 'Ko', flush=True)


def shoot(name, folder):
    """Aperçus : trois quarts, dessus, et silhouettes."""
    sc = bpy.context.scene
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    w = sc.world
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.6, 0.85, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (0.7, 0.2, 2.4)
    sc.render.film_transparent = True
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.data.type = 'ORTHO'
    for o in (sun, cam):
        bpy.context.collection.objects.link(o)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 900, 640
    sc.cycles.samples, sc.cycles.use_denoising = 20, False
    for view, at, scale in (('face', (3.4, 6, 3.0), 5.4), ('arriere', (-2.6, -6, 3.4), 5.4), ('dessus', (0, 0.01, 9), 5.6)):
        cam.location = at
        cam.rotation_euler = (kit.V((0, 0, 0.1)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.ortho_scale = scale
        sc.render.filepath = str(folder / f'{name}_{view}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    folder = args.pop(args.index('--apercu') + 1) if '--apercu' in args else None
    for bird in [a for a in args if not a.startswith('--')] or ALL:
        make(bird, folder)
