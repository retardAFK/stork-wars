"""Boîte à outils : formes, matières et cuisson des textures.

Tout est écrit dans le repère du jeu (x à droite, y en haut, l'oiseau regarde vers -z)
et converti vers celui de Blender au moment de créer les objets.
"""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SIZE = 1024
V = Vector
TAU = math.tau


def to_blender(p):
    return V((p[0], -p[2], p[1]))


class Part:
    """Un morceau animé de l'oiseau. `pivot` est son point d'articulation."""

    def __init__(self, name, pivot=(0, 0, 0), parent=None):
        self.name, self.pivot, self.parent = name, V(pivot), parent
        self.verts, self.faces, self.mats, self.info, self.smooth = [], [], [], [], []

    # ---- formes de base
    def add(self, verts, faces, mat, rim=None, along=None, smooth=True):
        base, rnd = len(self.verts), random.random()
        self.verts += [V(v) for v in verts]
        self.info += [(rim[i] if rim else 0.0, along[i] if along else 0.0, rnd) for i in range(len(verts))]
        self.faces += [[base + i for i in f] for f in faces]
        self.mats += [mat] * len(faces)
        self.smooth += [smooth] * len(faces)

    def loft(self, rings, mat, cap=True, smooth=True, closed=False, rim=None):
        n, m = len(rings[0]), len(rings)
        verts = [p for r in rings for p in r]
        faces = [[i * n + j, i * n + (j + 1) % n, (i + 1) % m * n + (j + 1) % n, (i + 1) % m * n + j]
                 for i in range(m if closed else m - 1) for j in range(n)]
        if cap and not closed:
            faces += [list(range(n))[::-1], [(m - 1) * n + j for j in range(n)]]
        self.add(verts, faces, mat, rim * m if rim else None, [i / max(1, m - 1) for i in range(m) for _ in range(n)], smooth)

    def body(self, st, mat, n=22, seg=18):
        """Corps lisse. st : (z, y, demi-largeur, hauteur dessus, hauteur dessous)."""
        rings = [[skin(st, i / (n - 1), j / seg, 0) for j in range(seg)] for i in range(n)]
        self.loft(rings, mat)

    def shell(self, st, z0, z1, h0, h1, mat, off=0.012, thick=0.03, n=10, m=8, cut=0.0):
        """Plaque épousant le corps `st`, de z0 à z1. h : tour du corps (0 dessous, 0.25 droite, 0.5 dessus).
        `cut` rabat les coins, façon blindage."""
        t0, t1 = where(st, z0), where(st, z1)
        out, inn = [], []
        for i in range(n + 1):
            u = i / n
            k = 1 - cut * max(0, abs(u - 0.5) * 2 - 0.55) / 0.45
            for lst, o in ((out, off), (inn, off - thick)):
                lst.append([skin(st, t0 + (t1 - t0) * u, (h0 + h1) / 2 + (h1 - h0) * (j / m - 0.5) * k, o) for j in range(m + 1)])
        rings = [a + b[::-1] for a, b in zip(out, inn)]
        self.loft(rings, mat)

    def plate(self, outline, up, thick, mat, inset=0.02):
        """Plaque chanfreinée : contour (points dans l'ordre), épaisseur vers `up`."""
        pts, up = [V(p) for p in outline], V(up).normalized()
        c = sum(pts, V((0, 0, 0))) / len(pts)
        top = [p + up * thick + (c - p).normalized() * inset for p in pts]
        self.loft([pts, [p + up * thick * 0.55 for p in pts], top], mat, smooth=False)

    def tube(self, path, r, mat, seg=8, closed=False, smooth=True, turn=0.0):
        path = [V(p) for p in path]
        n = len(path)
        radii = r if isinstance(r, (list, tuple)) else [r] * n
        tan = []
        for i in range(n):
            a = path[(i - 1) % n] if closed or i else path[0]
            b = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
            tan.append((b - a).normalized())
        side = tan[0].cross(V((0, 1, 0)))
        if side.length < 0.1:
            side = tan[0].cross(V((1, 0, 0)))
        side.normalize()
        rings = []
        for i in range(n):
            side = (side - tan[i] * side.dot(tan[i])).normalized()
            up = tan[i].cross(side)
            rings.append([path[i] + (side * math.cos(turn + TAU * j / seg) + up * math.sin(turn + TAU * j / seg)) * radii[i] for j in range(seg)])
        self.loft(rings, mat, closed=closed, smooth=smooth)

    def beam(self, a, b, r, mat):
        self.tube([a, b], r, mat, seg=4, smooth=False, turn=math.pi / 4)

    def ball(self, c, r, mat, seg=12, rings=8):
        r = (r, r, r) if isinstance(r, (int, float)) else r
        c = V(c)
        rows = []
        for i in range(rings + 1):
            t = math.pi * (0.02 + 0.96 * i / rings)
            rows.append([c + V((math.sin(t) * math.cos(TAU * j / seg) * r[0], math.cos(t) * r[1], math.sin(t) * math.sin(TAU * j / seg) * r[2])) for j in range(seg)])
        self.loft(rows, mat)

    def lathe(self, origin, axis, profile, mat, seg=12, smooth=True):
        """Pièce tournée. profile : (distance le long de l'axe, rayon)."""
        self.loft(circles(origin, axis, profile, seg), mat, smooth=smooth)

    def ring(self, c, axis, R, r, mat, seg=20, sub=6):
        self.tube(circles(c, axis, [(0, R)], seg)[0], r, mat, seg=sub, closed=True)

    def box(self, c, size, mat, rot=None):
        m = rot.to_3x3() if rot else Matrix.Identity(3)
        x, y, z = (s / 2 for s in size)
        ring = lambda k: [V(c) + m @ V(p) for p in ((-x, -y, k), (x, -y, k), (x, y, k), (-x, y, k))]
        self.loft([ring(-z), ring(z)], mat, smooth=False)

    def blade(self, path, widths, mat, up=(0, 1, 0), thick=0.02, keel=1.6):
        """Plume ou lame : section en losange aplati, arête centrale. `rim` vaut 1 sur le bord."""
        path = [V(p) for p in path]
        up, rings, n = V(up), [], len(path)
        for i, p in enumerate(path):
            t = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized()
            side = t.cross(up).normalized()
            nor = side.cross(t)
            w = widths[i] / 2
            th = thick * min(1, 0.25 + widths[i] / max(widths))
            rings.append([p - side * w, p + nor * th * keel * 0.5, p + side * w, p - nor * th * 0.5])
        self.loft(rings, mat, smooth=False, rim=[1.0, 0.0, 1.0, 0.0])

    def plume(self, base, angle, length, width, mat, droop=0.0, lift=0.0, thick=0.026, tip=0.35, n=7, bend=0.0, point=0.35):
        """Plume à bout arrondi (point : largeur du bout). angle 0 : vers l'arrière, pi/2 : vers l'extérieur."""
        path, widths = [], []
        for i in range(n):
            t = (i / (n - 1)) ** 0.8
            a = angle + bend * t
            path.append(V(base) + V((math.sin(a) * length * t, lift * length * t - droop * length * t * t, math.cos(a) * length * t)))
            e = max(0, (t - 1 + tip) / tip)
            widths.append(width * (0.6 + 0.4 * min(1, t * 3)) * (point + (1 - point) * math.sqrt(max(0, 1 - e * e))))
        self.blade(path, widths, mat, thick=thick)

    # ---- vers Blender
    def build(self, materials):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([to_blender(v - self.pivot) for v in self.verts], [], self.faces)
        names = list(dict.fromkeys(self.mats))
        for n in names:
            me.materials.append(materials[n])
        me.polygons.foreach_set('material_index', [names.index(m) for m in self.mats])
        layer = me.color_attributes.new('info', 'FLOAT_COLOR', 'POINT')
        layer.data.foreach_set('color', [c for i in self.info for c in (*i, 1.0)])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(me)
        bm.free()
        me.set_sharp_from_angle(angle=math.radians(38))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(ob)
        ob.location = to_blender(self.pivot - (self.parent.pivot if self.parent else V((0, 0, 0))))
        self.object = ob
        if self.parent:
            ob.parent = self.parent.object
        return ob


def frame(axis):
    axis = V(axis).normalized()
    u = axis.cross(V((0, 1, 0)))
    u = u.normalized() if u.length > 0.1 else V((1, 0, 0))
    return u, axis.cross(u)


def circles(origin, axis, profile, seg):
    axis = V(axis).normalized()
    u, w = frame(axis)
    return [[V(origin) + axis * h + (u * math.cos(TAU * j / seg) + w * math.sin(TAU * j / seg)) * r for j in range(seg)] for h, r in profile]


def curve(points, n):
    """Courbe lisse (Catmull-Rom) passant par les points."""
    p = [V(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(p) - 3)
        k = min(int(t), len(p) - 4)
        t -= k
        a, b, c, d = p[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def station(st, t):
    n = len(st) - 1
    u = min(max(t, 0), 0.99999) * n
    i = int(u)
    f = u - i
    g = lambda k: st[max(0, min(n, k))]
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
    return [0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f ** 3) for p, q, r, s in zip(a, b, c, d)]


def where(st, z):
    lo, hi = 0.0, 1.0
    for _ in range(30):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if station(st, mid)[0] < z else (lo, mid)
    return lo


def skin(st, t, h, off):
    z, y, w, up, down = station(st, t)
    a = h * TAU - math.pi / 2
    c, s = math.cos(a), math.sin(a)
    return V((c * (max(0.003, w) + off), y + s * (max(0.003, up if s > 0 else down) + off), z))


# ---------------------------------------------------------------- matières
def rgb(h):
    return tuple(((c / 255 + 0.055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)) + (1.0,)


class Nodes:
    """Raccourcis pour écrire une matière procédurale."""

    def __init__(self, tree):
        self.t = tree

    def new(self, kind, inputs=None, out=0, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v[:3] if n.inputs[k].type == 'VECTOR' else v
        return n.outputs[out]

    def math(self, op, a, b=0.0, c=0.0):
        return self.new('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op)

    def step(self, x, lo, hi):
        return self.new('ShaderNodeMapRange', {'Value': x, 'From Min': lo, 'From Max': hi}, interpolation_type='SMOOTHSTEP')

    def mix(self, f, a, b):
        n = self.t.nodes.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n.outputs[2]

# Chiffres au pochoir, dessinés sur une grille de 6 x 10
STENCIL = {
    '0': [(0, 1, 2, 9), (4, 1, 6, 9), (1, 0, 2.7, 2), (3.3, 0, 5, 2), (1, 8, 2.7, 10), (3.3, 8, 5, 10)],
    '1': [(2.4, 0, 4.4, 10), (1.2, 1.4, 2.0, 3.2)],
    '2': [(0, 0, 5.2, 2), (4, 1, 6, 4.6), (0, 4.2, 5, 6), (0, 6.5, 2, 10), (2.5, 8, 6, 10)],
    '4': [(0, 0, 2, 6), (2.5, 4.4, 6, 6.2), (3.8, 0, 5.8, 4), (3.8, 6.6, 5.8, 10)],
    '6': [(0, 1, 2, 9), (0.9, 0, 6, 2), (2.5, 4.2, 5.2, 6), (4, 4.8, 6, 9), (1, 8, 2.7, 10), (3.3, 8, 5, 10)],
    '7': [(0, 0, 6, 2), (3.9, 2.5, 5.9, 5), (2.9, 5, 4.9, 7.5), (1.9, 7.5, 3.9, 10)],
    '8': [(0, 1, 2, 4.4), (4, 1, 6, 4.4), (0, 5.4, 2, 9), (4, 5.4, 6, 9), (1, 0, 2.7, 2), (3.3, 0, 5, 2), (1, 4, 5, 5.9), (1, 8, 2.7, 10), (3.3, 8, 5, 10)],
}


def stencil(text):
    """Image d'un numéro : 1 dans les chiffres, 0 ailleurs."""
    k, gap = 16, 2
    w = (len(text) * 6 + (len(text) - 1) * gap + 2) * k
    a = np.zeros((12 * k, w), dtype=np.float32)
    for i, ch in enumerate(text):
        ox = 1 + i * (6 + gap)
        for x0, y0, x1, y1 in STENCIL[ch]:
            a[int((1 + y0) * k):int((1 + y1) * k), int((ox + x0) * k):int((ox + x1) * k)] = 1
    img = bpy.data.images.new('pochoir_' + text, w, 12 * k, float_buffer=True, is_data=True)
    px = np.repeat(a[::-1, :, None], 4, 2)                       # Blender range les lignes de bas en haut
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.update()
    return img, w / (12 * k)


INK = 0x14121C


def material(name, color, gloss=0.0, glow=0.0, *, kind=None, second=INK, bars=5.0, ink=False, text=None, at=(0, 0, 0), size=0.2, tilt=0.0):
    """Aplat de couleur façon BD.

    kind : 'danger' (rayures jaunes et noires), 'barre' (plume rayée) ou 'bout' (bout de plume d'une autre couleur).
    ink : arêtes vives soulignées à l'encre. text : numéro au pochoir vu de dessus, centré en `at` (x, z).
    """
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    N = Nodes(m.node_tree)
    info = N.new('ShaderNodeSeparateColor', {'Color': N.new('ShaderNodeAttribute', attribute_name='info')}).node.outputs
    pos = N.new('ShaderNodeNewGeometry')
    c = rgb(color)
    split = N.new('ShaderNodeSeparateXYZ', {0: pos}).node.outputs     # repère de Blender : x, -z du jeu, y du jeu
    if kind == 'danger':
        d = N.math('ADD', N.math('ADD', split[0], split[1]), split[2])
        c = N.mix(N.math('GREATER_THAN', N.math('FRACT', N.math('MULTIPLY', d, 9.0)), 0.5), c, rgb(second))
    elif kind == 'barre':
        c = N.mix(N.math('LESS_THAN', N.math('FRACT', N.math('MULTIPLY', info[1], bars)), 0.36), c, rgb(second))
    elif kind == 'bout':
        c = N.mix(N.math('GREATER_THAN', info[1], bars), c, rgb(second))
    if text:
        img, ratio = stencil(text)
        x = N.math('ADD', N.math('DIVIDE', N.math('SUBTRACT', split[0], at[0]), size * ratio), 0.5)
        y = N.math('ADD', N.math('DIVIDE', N.math('ADD', split[1], at[1]), size), 0.5)
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image, n.extension = img, 'CLIP'
        m.node_tree.links.new(N.new('ShaderNodeCombineXYZ', {'X': x, 'Y': y}), n.inputs[0])
        top = N.math('GREATER_THAN', N.new('ShaderNodeSeparateXYZ', {0: N.new('ShaderNodeNewGeometry', out=1)}, out=2), 0.3)
        c = N.mix(N.math('MULTIPLY', N.math('GREATER_THAN', n.outputs[0], 0.5), top), c, rgb(second))
    if ink:
        bevel = N.new('ShaderNodeBevel', {'Radius': 0.011}, samples=6)
        sharp = N.new('ShaderNodeVectorMath', {0: bevel, 1: N.new('ShaderNodeNewGeometry', out=1)}, out=1, operation='DOT_PRODUCT')
        c = N.mix(N.step(sharp, 0.97, 0.93), c, rgb(INK))
    out = m.node_tree.nodes.new('ShaderNodeOutputMaterial')
    em = m.node_tree.nodes.new('ShaderNodeEmission')
    m.node_tree.links.new(em.outputs[0], out.inputs[0])
    mask = N.new('ShaderNodeCombineColor', {'Red': gloss, 'Green': glow, 'Blue': 0.0})
    return {'mat': m, 'emission': em, 'passes': [N.new('ShaderNodeVectorMath', {0: v, 'Scale': 1.0}, operation='SCALE') for v in (c, mask)]}


def bake(objects, mats, occluders):
    """Cuit la couleur (creux assombris d'un ton franc) et le masque brillance/lueur dans un même atlas."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.render.bake.margin = 6
    sc.view_settings.view_transform = 'Standard'
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.6)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0035, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')

    def run(kind, samples, connect=None):
        img = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, is_data=True)
        nodes = []
        for m in mats.values():
            t = m['mat'].node_tree
            if connect is not None:
                t.links.new(m['passes'][connect], m['emission'].inputs[0])
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = img
            t.nodes.active = n
            nodes.append((t, n))
        sc.cycles.samples = samples
        bpy.ops.object.bake(type=kind)
        for t, n in nodes:
            t.nodes.remove(n)
        a = np.empty(SIZE * SIZE * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        bpy.data.images.remove(img)
        return a.reshape(SIZE, SIZE, 4)

    color, mask = run('EMIT', 8, 0), run('EMIT', 4, 1)
    for o in occluders:
        o.hide_render = False
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 0.25
    ao = run('AO', 40)[..., 0]
    shade = 0.6 + 0.4 * np.clip((ao - 0.22) / 0.2, 0, 1)
    color[..., :3] *= np.maximum(shade, mask[..., 1])[..., None]
    return color, mask


def image(name, a, size, srgb):
    k = SIZE // size
    a = np.clip(a, 0, 1).reshape(size, k, size, k, 4).mean((1, 3)) if k > 1 else np.clip(a, 0, 1)
    a = a.copy()
    if srgb:
        x = a[..., :3]
        a[..., :3] = np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)
    a[..., 3] = 1
    img = bpy.data.images.new(name, size, size)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.update()
    img.pack()
    return img


def final_material(name, maps):
    """Le jeu applique sa propre matière à l'encre : ici, on range seulement les deux textures."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value = 0.6
    p.inputs['Emission Strength'].default_value = 1.0
    for img, socket in zip(maps, ('Base Color', 'Emission Color')):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = img
        t.links.new(n.outputs[0], p.inputs[socket])
    m.use_backface_culling = True
    return m
