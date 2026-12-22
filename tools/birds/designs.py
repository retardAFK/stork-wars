"""Les oiseaux de Stork Wars, façon bande dessinée : vrais oiseaux en aplats cernés d'encre,
équipés comme un tram (vitrage noir, ligne lumineuse) et comme un appareil militaire
(blindage, numéro au pochoir, rayures de danger, propulseurs).

Chaque fonction renvoie (morceaux, matières, repères). Seule l'aile droite est modélisée,
le jeu la retourne pour l'autre côté.
"""
import math

from kit import INK, TAU, V, Part, curve, skin, where

sin, cos, pi = math.sin, math.cos, math.pi
PAPER, YELLOW, RED, BLUE, GUN, OLIVE = 0xFFFAF0, 0xFFC83D, 0xE33A22, 0x57C7FF, 0x2B3240, 0x6F7A5C


def kit_de_bord(ligne, verre, feu=0xFFD36B):
    """Matières communes à tous les oiseaux."""
    return [
        ('vitre', 0x111826, dict(gloss=1.0)),
        ('acier', GUN, dict(gloss=0.35, ink=True)),
        ('blindage', OLIVE, dict(ink=True)),
        ('danger', YELLOW, dict(kind='danger')),
        ('jaune', YELLOW, dict(gloss=0.3)),
        ('encre', INK, dict()),
        ('ligne', ligne, dict(glow=1.0)),
        ('verre', verre, dict(gloss=1.0, glow=0.45)),
        ('feu', feu, dict(glow=1.0)),
    ]


def rig(shoulder, elbow, hips):
    wing = Part('aile', shoulder)
    return Part('corps'), wing, Part('aile_bout', V(shoulder) + V(elbow), wing), Part('pattes', hips)


def rail(part, st, z0, z1, h, mat='ligne', r=0.014, off=0.01, n=14):
    """Ligne lumineuse de chaque côté du corps."""
    t0, t1 = where(st, z0), where(st, z1)
    for k in (h, 1 - h):
        part.tube([skin(st, t0 + (t1 - t0) * i / (n - 1), k, off) for i in range(n)], r, mat, seg=5)


def lunettes(part, x, y, z, r, yaw=0.9, verre='verre', cadre='acier'):
    """Lunettes de pilote : bague en métal et verre bombé."""
    for s in (-1, 1):
        d = V((s * sin(yaw), 0, -cos(yaw)))
        c = V((s * x, y, z))
        part.lathe(c - d * r * 0.7, d, [(0, r * 1.25), (r * 0.75, r * 1.22), (r * 0.85, r * 1.08), (r * 0.85, r * 0.9), (r * 0.6, r * 0.9)], cadre, 14)
        part.lathe(c + d * r * 0.05, d, [(0, r * 0.95), (r * 0.34, r * 0.9), (r * 0.56, r * 0.6), (r * 0.66, 0.004)], verre, 14)


def propulseur(part, c, s, coque, direction=(0, 0, 1)):
    """Nacelle à huit pans : nez blindé, bague de danger, tuyère allumée."""
    c, d = V(c), V(direction).normalized()
    f = lambda prof, mat, seg=8, smooth=False: part.lathe(c, d, [(a * s, b * s) for a, b in prof], mat, seg, smooth)
    f([(-0.42, 0.03), (-0.36, 0.08), (-0.24, 0.125)], 'acier')
    f([(-0.24, 0.128), (-0.2, 0.142), (0.12, 0.142), (0.14, 0.13)], coque)
    f([(0.125, 0.135), (0.13, 0.15), (0.19, 0.15), (0.2, 0.135)], 'danger')
    f([(0.18, 0.13), (0.2, 0.135), (0.3, 0.1), (0.42, 0.15), (0.42, 0.115), (0.3, 0.07)], 'acier', 12, True)
    f([(0.33, 0.07), (0.36, 0.09), (0.37, 0.004)], 'feu', 12)


def fusee(part, c, s, tete='rouge'):
    """Plume-missile accrochée sous l'aile."""
    c, d = V(c), V((0, 0, 1))
    f = lambda prof, mat: part.lathe(c, d, [(a * s, b * s) for a, b in prof], mat, 8)
    f([(-0.34, 0.004), (-0.28, 0.04), (-0.2, 0.055)], tete)
    f([(-0.2, 0.055), (0.24, 0.055), (0.26, 0.035)], 'papier')
    for a in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4):
        o = V((cos(a), sin(a), 0))
        part.plate([c + o * 0.05 * s + d * 0.1 * s, c + o * 0.13 * s + d * 0.22 * s, c + o * 0.13 * s + d * 0.28 * s, c + o * 0.05 * s + d * 0.25 * s], V((-sin(a), cos(a), 0)), 0.012, 'acier', 0.004)
    part.box(c + V((0, 0.075 * s, 0)), (0.03 * s, 0.07 * s, 0.24 * s), 'acier')


def voilure(part, pts, mat, y=0.0, t=0.045):
    """Aile épaisse : pts = (x, bord d'attaque z, bord de fuite z, épaisseur relative)."""
    rings = []
    for x, a, b, k in pts:
        h = t * k
        rings.append([(x, y, a), (x, y + h, a + (b - a) * 0.14), (x, y + h * 1.1, a + (b - a) * 0.4), (x, y + h * 0.4, a + (b - a) * 0.8),
                      (x, y, b), (x, y - h * 0.4, a + (b - a) * 0.6), (x, y - h * 0.7, a + (b - a) * 0.2)])
    part.loft(rings, mat)


def griffes(part, c, l, mat, spread=0.55, drop=0.1, r=0.026):
    c = V(c)
    for a in (-spread, 0, spread):
        part.tube([c, c + V((sin(a) * l * 0.6, 0.01, cos(a) * l * 0.6)), c + V((sin(a) * l * 0.9, -drop, cos(a) * l))], [r, r * 0.8, r * 0.18], mat, seg=6)


def cigogne():
    """La lourde : grande cigogne blanche et noire, épaules blindées, quatre fusées sous les ailes."""
    M = kit_de_bord(0xFF4A2E, 0x57C7FF) + [
        ('papier', PAPER, dict()), ('creme', 0xE9E1CF, dict()), ('noir', 0x23222E, dict()), ('rouge', RED, dict(gloss=0.5)),
        ('coque', RED, dict(gloss=0.6, ink=True)),
        ('numero', OLIVE, dict(ink=True, text='67', at=(0, 0.1), size=0.2, second=PAPER)),
    ]
    sh, el = (0.22, 0.12, -0.16), (1.1, 0.0, -0.1)
    body, wing, tip, legs = rig(sh, el, (0, -0.14, 0.42))
    st = [(-1.64, 0.2, 0.02, 0.02, 0.02), (-1.58, 0.205, 0.09, 0.09, 0.085), (-1.45, 0.215, 0.13, 0.125, 0.115), (-1.3, 0.19, 0.1, 0.095, 0.095), (-1.1, 0.12, 0.085, 0.085, 0.085),
          (-0.88, 0.05, 0.105, 0.1, 0.11), (-0.62, 0.01, 0.18, 0.17, 0.19), (-0.28, 0, 0.3, 0.26, 0.3), (0.1, 0, 0.32, 0.27, 0.3), (0.5, 0.03, 0.22, 0.19, 0.21), (0.8, 0.05, 0.1, 0.08, 0.09), (0.92, 0.05, 0.02, 0.02, 0.02)]
    body.body(st, 'papier', 34, 18)
    # bec
    body.body([(-2.46, 0.14, 0.006, 0.006, 0.006), (-2.2, 0.15, 0.032, 0.03, 0.014), (-1.85, 0.175, 0.052, 0.05, 0.016), (-1.52, 0.2, 0.082, 0.075, 0.025)], 'rouge', 9, 10)
    body.body([(-2.4, 0.122, 0.005, 0.004, 0.005), (-2.15, 0.128, 0.027, 0.01, 0.026), (-1.85, 0.143, 0.043, 0.012, 0.036), (-1.52, 0.165, 0.07, 0.015, 0.055)], 'rouge', 9, 10)
    lunettes(body, 0.09, 0.25, -1.49, 0.08)
    body.shell(st, -1.5, -1.38, 0.1, 0.9, 'encre', 0.012, 0.03, 3, 12)
    body.shell(st, -1.34, -0.72, 0.41, 0.59, 'vitre', 0.012, 0.03, 12, 6)                      # vitrage le long du cou
    # écharpe d'aviateur
    body.ring((0, 0.035, -0.84), (0, 0.25, 1), 0.115, 0.045, 'jaune', 16, 8)
    body.blade(curve([(0.03, 0.14, -0.8), (0.1, 0.27, -0.6), (0.13, 0.31, -0.36), (0.2, 0.37, -0.12)], 7), [0.09, 0.12, 0.13, 0.14, 0.15, 0.16, 0.15], 'jaune', thick=0.03)
    body.blade(curve([(-0.03, 0.14, -0.8), (-0.06, 0.25, -0.62), (-0.05, 0.28, -0.42), (-0.1, 0.34, -0.24)], 6), [0.09, 0.12, 0.13, 0.14, 0.15, 0.14], 'jaune', thick=0.03)
    # blindage
    body.shell(st, -0.56, -0.12, 0.76, 1.24, 'blindage', 0.03, 0.05, 8, 10, cut=0.5)
    body.shell(st, -0.1, 0.4, 0.8, 1.2, 'blindage', 0.024, 0.05, 6, 8, cut=0.4)
    body.shell(st, -0.12, 0.32, 0.36, 0.64, 'numero', 0.034, 0.05, 6, 8, cut=0.35)
    for z in (-0.17, 0.35):
        body.shell(st, z - 0.022, z + 0.022, 0.3, 0.7, 'danger', 0.03, 0.05, 2, 12)
    rail(body, st, -1.32, 0.78, 0.33)
    for s in (-1, 1):
        propulseur(body, (s * 0.21, 0.25, 0.42), 1.0, 'coque')
    # queue
    for i in range(7):
        a = (i / 6 - 0.5) * 0.8
        body.plume((a * 0.16, 0.05 - abs(a) * 0.03 + 0.004 * i, 0.68), a, 0.56, 0.17, 'papier', droop=0.03)

    # aile intérieure
    voilure(wing, [(0.12, -0.24, 0.3, 1.3), (0.45, -0.31, 0.2, 1.2), (0.95, -0.3, 0.12, 1.0), (1.33, -0.27, 0.08, 0.8)], 'papier', 0.12, 0.05)
    for i in range(8):
        t = (i + 0.5) / 8
        wing.plume((sh[0] + t * 1.1, 0.105 - 0.008 * (i % 2), 0.02 - 0.1 * t), 0.03 + 0.15 * t, 0.72 - 0.04 * t, 0.2, 'noir', droop=0.03)
        wing.plume((sh[0] + t * 1.1, 0.135, -0.02 - 0.09 * t), 0.03 + 0.15 * t, 0.4, 0.19, 'creme' if i % 2 else 'papier', droop=0.02)
    wing.tube([(0.2, 0.125, -0.27), (0.45, 0.125, -0.335), (0.95, 0.125, -0.325), (1.31, 0.125, -0.295)], 0.016, 'ligne', seg=5)
    wing.plate([(0.3, 0.165, -0.26), (0.52, 0.165, -0.3), (0.78, 0.165, -0.28), (0.84, 0.165, -0.16), (0.76, 0.165, 0.06), (0.36, 0.165, 0.1), (0.28, 0.165, 0.0)], (0, 1, 0), 0.05, 'blindage', 0.03)
    wing.plate([(0.87, 0.16, -0.27), (0.95, 0.16, -0.27), (0.92, 0.16, 0.03), (0.8, 0.16, 0.05)], (0, 1, 0), 0.04, 'danger', 0.012)
    for x in (0.62, 0.92):
        fusee(wing, (x, -0.02, -0.12), 1.15)
    # main : longues rémiges écartées
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.27, 0.06, 0.9), (e.x + 0.24, -0.22, 0.06, 0.7), (e.x + 0.56, -0.08, 0.06, 0.4)], 'papier', 0.12, 0.045)
    for i in range(9):
        t = i / 8
        tip.plume((e.x + 0.02 + 0.54 * t, 0.108 - 0.004 * i, e.z + 0.02 + t * 0.14), 0.12 + 1.24 * t, 1.0 - 0.2 * abs(t - 0.55), 0.17, 'noir', droop=-0.04 - 0.05 * t, n=8)
        if i < 6:
            tip.plume((e.x + 0.02 + 0.5 * t, 0.138, e.z + 0.02 + t * 0.12), 0.12 + 1.24 * t, 0.36, 0.16, 'papier' if i % 2 else 'creme', n=5)
    tip.tube([(e.x, 0.125, -0.295), (e.x + 0.24, 0.125, -0.245), (e.x + 0.57, 0.12, -0.1)], 0.015, 'ligne', seg=5)
    tip.plate([(e.x + 0.02, 0.155, -0.25), (e.x + 0.2, 0.155, -0.21), (e.x + 0.18, 0.155, 0.0), (e.x + 0.02, 0.155, 0.02)], (0, 1, 0), 0.04, 'blindage', 0.025)

    for s in (-1, 1):
        legs.tube([(s * 0.09, -0.12, 0.42), (s * 0.08, -0.1, 0.9), (s * 0.07, -0.05, 1.6)], [0.045, 0.032, 0.028], 'rouge', seg=8)
        legs.lathe((s * 0.082, -0.105, 0.82), (0, 0.05, 1), [(0, 0.05), (0.02, 0.06), (0.12, 0.06), (0.14, 0.045)], 'acier', 8, False)
        griffes(legs, (s * 0.07, -0.05, 1.58), 0.24, 'rouge', 0.4, 0.03)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.12, 0.25, -1.53)), jet=(body, (0.21, 0.25, 0.86)), bout=(tip, (e.x + 1.5, 0.16, e.z + 0.4)))


def faucon():
    """Le rapide : faucon bleu, tête vitrée comme une cabine de tram, ailes en faux, grosses tuyères."""
    B = 0x2F6BC4
    M = kit_de_bord(YELLOW, 0xFF7A3D, 0x8FE3FF) + [
        ('papier', PAPER, dict()), ('bleu', B, dict(gloss=0.35)), ('clair', 0x5B9BE8, dict()), ('nuit', 0x1F3260, dict()),
        ('raye', 0xFFF0D2, dict(kind='barre', second=0x6B4A36, bars=9.0)), ('queue', B, dict(kind='barre', second=0x1F3260, bars=5.0)),
        ('coque', YELLOW, dict(gloss=0.6, ink=True)), ('rouge', RED, dict()),
        ('numero', 0x1F3260, dict(ink=True, text='12', at=(0, 0.02), size=0.17, second=YELLOW)),
    ]
    sh, el = (0.2, 0.1, -0.2), (0.7, 0.0, -0.16)
    body, wing, tip, legs = rig(sh, el, (0, -0.2, 0.16))
    st = [(-1.06, 0.05, 0.03, 0.03, 0.03), (-0.97, 0.08, 0.13, 0.12, 0.12), (-0.8, 0.09, 0.2, 0.18, 0.17), (-0.62, 0.06, 0.2, 0.18, 0.19), (-0.38, 0.02, 0.265, 0.23, 0.26),
          (-0.05, 0, 0.3, 0.26, 0.29), (0.35, 0.02, 0.21, 0.19, 0.21), (0.7, 0.05, 0.1, 0.085, 0.095), (0.84, 0.05, 0.02, 0.02, 0.02)]
    body.body(st, 'bleu', 26, 20)
    body.shell(st, -0.5, 0.45, 0.8, 1.2, 'raye', 0.006, 0.03, 14, 10, cut=0.6)                 # poitrail rayé
    body.shell(st, -1.0, -0.8, 0.7, 1.3, 'papier', 0.007, 0.03, 4, 12, cut=0.3)               # gorge claire
    # bec crochu
    body.tube(curve([(0, 0.075, -0.96), (0, 0.075, -1.08), (0, 0.03, -1.18), (0, -0.05, -1.21)], 7), [0.09, 0.085, 0.074, 0.058, 0.04, 0.022, 0.005], 'jaune', seg=10)
    body.tube([(0, 0.01, -0.96), (0, -0.005, -1.06), (0, -0.02, -1.11)], [0.06, 0.042, 0.008], 'encre', seg=8)
    lunettes(body, 0.128, 0.135, -0.9, 0.088, 0.75)
    body.shell(st, -0.84, -0.42, 0.34, 0.66, 'vitre', 0.014, 0.04, 9, 10, cut=0.35)           # verrière
    body.shell(st, -0.4, -0.12, 0.38, 0.62, 'vitre', 0.012, 0.04, 6, 6)
    for s in (0, 1):
        k = lambda h: h if s == 0 else 1 - h
        body.shell(st, -0.98, -0.72, min(k(0.2), k(0.29)), max(k(0.2), k(0.29)), 'nuit', 0.012, 0.03, 5, 4, cut=0.8)   # moustache
    rail(body, st, -0.72, 0.7, 0.29)
    body.shell(st, -0.09, 0.2, 0.35, 0.65, 'numero', 0.03, 0.05, 5, 8, cut=0.4)
    body.shell(st, 0.215, 0.255, 0.3, 0.7, 'danger', 0.024, 0.05, 2, 10)
    body.shell(st, -0.36, 0.1, 0.72, 0.79, 'blindage', 0.03, 0.05, 6, 3, cut=0.4)
    body.shell(st, -0.36, 0.1, 0.21, 0.28, 'blindage', 0.03, 0.05, 6, 3, cut=0.4)
    for s in (-1, 1):                                            # gros propulseurs jumeaux
        propulseur(body, (s * 0.17, 0.2, 0.46), 1.1, 'coque')
        body.plate([(s * 0.1, 0.12, 0.5), (s * 0.24, 0.42, 0.74), (s * 0.25, 0.42, 0.9), (s * 0.1, 0.1, 0.82)], (s, -0.4, 0), 0.025, 'nuit', 0.01)   # dérives
    for i in range(7):
        a = (i / 6 - 0.5) * 0.36
        body.plume((a * 0.2, 0.04 + 0.004 * i - abs(a) * 0.03, 0.55), a, 0.95 - abs(a), 0.15, 'queue', tip=0.2)

    voilure(wing, [(0.12, -0.36, 0.26, 1.3), (0.4, -0.46, 0.18, 1.15), (0.7, -0.52, 0.06, 1.0), (0.92, -0.52, -0.02, 0.85)], 'bleu', 0.1, 0.052)
    for i in range(6):
        t = (i + 0.5) / 6
        wing.plume((sh[0] + t * 0.7, 0.085 - 0.008 * (i % 2), -0.06 - 0.12 * t), 0.06 + 0.24 * t, 0.56 - 0.04 * t, 0.18, 'nuit', tip=0.25)
        wing.plume((sh[0] + t * 0.7, 0.12, -0.08 - 0.12 * t), 0.06 + 0.24 * t, 0.32, 0.17, 'clair', tip=0.4)
    wing.tube([(0.16, 0.105, -0.39), (0.4, 0.105, -0.485), (0.7, 0.105, -0.545), (0.92, 0.105, -0.545)], 0.016, 'ligne', seg=5)
    wing.plate([(0.3, 0.14, -0.4), (0.62, 0.14, -0.47), (0.74, 0.14, -0.42), (0.66, 0.14, -0.2), (0.3, 0.14, -0.1)], (0, 1, 0), 0.045, 'blindage', 0.03)
    fusee(wing, (0.62, 0.0, -0.24), 0.95)
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.52, -0.02, 0.85), (e.x + 0.35, -0.38, 0.02, 0.7), (e.x + 0.72, -0.08, 0.16, 0.45), (e.x + 0.95, 0.2, 0.3, 0.2)], 'bleu', 0.1, 0.048)
    for i in range(9):
        t = i / 8
        x, z = e.x + 0.02 + 0.84 * t, -0.2 + 0.36 * t ** 1.4
        tip.plume((x, 0.088 - 0.003 * i, z), 0.2 + 0.62 * t, 0.62 + 0.32 * t, 0.155 - 0.02 * t, 'nuit', tip=0.6, point=0.12, n=7)
        if i < 7:
            tip.plume((x, 0.118, z - 0.03), 0.2 + 0.62 * t, 0.3, 0.14, 'clair', tip=0.5, n=5)
    tip.tube([(e.x, 0.105, -0.545), (e.x + 0.35, 0.105, -0.405), (e.x + 0.72, 0.1, -0.105), (e.x + 0.95, 0.1, 0.18)], 0.015, 'ligne', seg=5)
    tip.plate([(e.x + 0.03, 0.135, -0.48), (e.x + 0.13, 0.135, -0.45), (e.x + 0.09, 0.135, -0.12), (e.x + 0.01, 0.135, -0.1)], (0, 1, 0), 0.035, 'danger', 0.012)

    for s in (-1, 1):
        legs.tube([(s * 0.11, -0.18, 0.12), (s * 0.12, -0.24, 0.36)], [0.085, 0.05], 'raye', seg=10)
        legs.lathe((s * 0.12, -0.24, 0.34), (0, -0.1, 1), [(0, 0.05), (0.02, 0.06), (0.1, 0.055), (0.12, 0.04)], 'acier', 8, False)
        griffes(legs, (s * 0.12, -0.26, 0.45), 0.22, 'jaune', 0.6, 0.12, 0.032)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.175, 0.13, -0.95)), jet=(body, (0.17, 0.2, 0.96)), bout=(tip, (e.x + 1.5, 0.1, 0.92)))


def chouette():
    """La furtive : grosse tête, jumelles de vision nocturne, radôme sur le dos, ailes larges et barrées."""
    M = kit_de_bord(0x8DF06A, 0x8DF06A, 0x8DF06A) + [
        ('papier', 0xFFF3DC, dict()), ('brun', 0xB9753A, dict()), ('fonce', 0x6E4223, dict()), ('rouge', RED, dict()),
        ('raye', 0xF0CE98, dict(kind='barre', second=0xA06A38, bars=4.0)), ('raye2', 0xDDAA68, dict(kind='barre', second=0x8A5529, bars=3.0)),
        ('coque', 0x2E8B6F, dict(gloss=0.5, ink=True)), ('tablier', 0xFFF3DC, dict(kind='barre', second=0xC9935A, bars=7.0)),
        ('radome', 0x3A4353, dict(gloss=0.5, ink=True, text='24', at=(0, 0.06), size=0.26, second=PAPER)),
    ]
    sh, el = (0.24, 0.12, -0.22), (0.86, 0.0, 0.0)
    body, wing, tip, legs = rig(sh, el, (0, -0.24, 0.12))
    st = [(-0.86, 0.06, 0.05, 0.05, 0.05), (-0.84, 0.07, 0.28, 0.26, 0.25), (-0.72, 0.08, 0.36, 0.33, 0.32), (-0.52, 0.06, 0.33, 0.31, 0.31), (-0.25, 0.0, 0.35, 0.31, 0.35),
          (0.05, 0, 0.33, 0.28, 0.33), (0.4, 0.03, 0.2, 0.17, 0.2), (0.68, 0.05, 0.04, 0.04, 0.04)]
    body.body(st, 'brun', 24, 20)
    body.shell(st, -0.44, 0.36, 0.78, 1.22, 'tablier', 0.006, 0.03, 12, 10, cut=0.6)
    for s in (-1, 1):                                            # disque facial
        body.lathe((s * 0.13, 0.1, -0.8), (s * 0.22, 0, -1), [(0, 0.2), (0.05, 0.215), (0.085, 0.19), (0.075, 0.16)], 'fonce', 18)
        body.lathe((s * 0.13, 0.1, -0.83), (s * 0.22, 0, -1), [(0, 0.17), (0.055, 0.165), (0.07, 0.1)], 'papier', 18)
        for k, (dx, l) in enumerate(((0.0, 0.34), (0.07, 0.24))):   # aigrettes
            body.blade([(s * (0.18 + dx), 0.3, -0.72 + k * 0.05), (s * (0.24 + dx * 1.3), 0.3 + l * 0.55, -0.66 + k * 0.05), (s * (0.31 + dx * 1.6), 0.3 + l, -0.56 + k * 0.05)], [0.14, 0.13, 0.03], 'fonce', up=(0, 0.4, -1), thick=0.05)
    lunettes(body, 0.13, 0.11, -0.93, 0.098, 0.16)
    body.box((0, 0.12, -0.92), (0.1, 0.05, 0.06), 'acier')
    body.shell(st, -0.78, -0.62, 0.12, 0.88, 'encre', 0.012, 0.03, 3, 16)
    body.tube(curve([(0, 0.02, -0.9), (0, -0.01, -1.0), (0, -0.08, -1.03)], 5), [0.055, 0.05, 0.036, 0.02, 0.004], 'jaune', seg=8)
    # radôme sur mât, façon avion de guet
    body.lathe((0, 0.22, 0.06), (0, 1, 0), [(0, 0.1), (0.05, 0.07), (0.2, 0.05), (0.22, 0.09)], 'acier', 8, False)
    body.lathe((0, 0.43, 0.06), (0, 1, 0), [(0, 0.12), (0.03, 0.33), (0.06, 0.36), (0.09, 0.34), (0.115, 0.22)], 'radome', 24)
    body.ring((0, 0.492, 0.06), (0, 1, 0), 0.362, 0.013, 'ligne', 28, 5)
    body.shell(st, -0.5, -0.2, 0.36, 0.64, 'vitre', 0.012, 0.04, 6, 8, cut=0.3)
    body.shell(st, -0.18, 0.3, 0.64, 0.74, 'blindage', 0.028, 0.05, 6, 4, cut=0.4)
    body.shell(st, -0.18, 0.3, 0.26, 0.36, 'blindage', 0.028, 0.05, 6, 4, cut=0.4)
    body.shell(st, 0.32, 0.36, 0.3, 0.7, 'danger', 0.024, 0.05, 2, 10)
    rail(body, st, -0.5, 0.55, 0.22)
    for s in (-1, 1):
        propulseur(body, (s * 0.25, 0.13, 0.42), 0.82, 'coque')
    for i in range(7):
        a = (i / 6 - 0.5) * 0.9
        body.plume((a * 0.2, 0.03 + 0.004 * i, 0.42), a, 0.52, 0.2, 'raye2')

    voilure(wing, [(0.14, -0.36, 0.3, 1.4), (0.5, -0.38, 0.3, 1.3), (0.85, -0.36, 0.26, 1.1), (1.12, -0.32, 0.2, 0.9)], 'brun', 0.12, 0.055)
    for i in range(6):
        t = (i + 0.5) / 6
        wing.plume((sh[0] + t * 0.86, 0.1 - 0.008 * (i % 2), 0.05), 0.04 + 0.12 * t, 0.68, 0.25, 'raye', tip=0.4)
        wing.plume((sh[0] + t * 0.86, 0.14, 0.02), 0.04 + 0.12 * t, 0.36, 0.23, 'raye2' if i % 2 else 'brun', tip=0.45)
    wing.tube([(0.2, 0.125, -0.375), (0.5, 0.125, -0.4), (0.85, 0.125, -0.38), (1.1, 0.125, -0.345)], 0.015, 'ligne', seg=5)
    wing.plate([(0.34, 0.175, -0.32), (0.78, 0.175, -0.31), (0.88, 0.175, -0.18), (0.8, 0.175, 0.04), (0.42, 0.175, 0.06), (0.32, 0.175, -0.06)], (0, 1, 0), 0.045, 'blindage', 0.035)
    wing.lathe((0.6, 0.0, -0.28), (0, 0, 1), [(-0.12, 0.02), (-0.06, 0.07), (0.3, 0.07), (0.36, 0.03)], 'acier', 8, False)   # brouilleur
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.32, 0.2, 0.9), (e.x + 0.25, -0.22, 0.2, 0.7), (e.x + 0.46, -0.06, 0.18, 0.4)], 'brun', 0.12, 0.05)
    for i in range(8):
        t = i / 7
        tip.plume((e.x + 0.02 + 0.44 * t, 0.103 - 0.004 * i, 0.02 + 0.08 * t), 0.1 + 1.2 * t, 0.86 - 0.12 * t, 0.23 - 0.03 * t, 'raye', tip=0.4, n=7)
        if i < 6:
            tip.plume((e.x + 0.02 + 0.4 * t, 0.135, -0.02 + 0.08 * t), 0.1 + 1.2 * t, 0.36, 0.19, 'brun' if i % 2 else 'raye2', n=5)
    tip.tube([(e.x, 0.125, -0.345), (e.x + 0.25, 0.125, -0.245), (e.x + 0.47, 0.12, -0.08)], 0.014, 'ligne', seg=5)
    tip.plate([(e.x + 0.04, 0.16, -0.28), (e.x + 0.12, 0.16, -0.25), (e.x + 0.1, 0.16, 0.08), (e.x + 0.02, 0.16, 0.08)], (0, 1, 0), 0.035, 'danger', 0.012)

    for s in (-1, 1):
        legs.tube([(s * 0.13, -0.24, 0.04), (s * 0.13, -0.32, 0.24)], [0.1, 0.07], 'papier', seg=10)
        griffes(legs, (s * 0.13, -0.33, 0.24), 0.2, 'jaune', 0.6, 0.1, 0.036)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.15, 0.11, -1.0)), jet=(body, (0.25, 0.13, 0.78)), bout=(tip, (e.x + 1.22, 0.1, 0.36)))


def coq():
    """Le soutien : coq tricolore, haut-parleurs pour son chant, gyrophare, grande queue en faucilles."""
    M = kit_de_bord(0xFFFFFF, 0x57C7FF) + [
        ('papier', PAPER, dict()), ('roux', 0xE8762C, dict()), ('dore', 0xFFB52E, dict(kind='bout', second=0xE8762C, bars=0.72)), ('brique', 0xB8391F, dict()),
        ('rouge', RED, dict(gloss=0.3)), ('vert', 0x1F8F6B, dict(gloss=0.3)), ('bleu', 0x2456B8, dict(gloss=0.3)),
        ('coque', PAPER, dict(gloss=0.6, ink=True)), ('cone', 0x3A4353, dict(ink=True)),
        ('numero', 0x2456B8, dict(ink=True, text='1', at=(0, 0.1), size=0.2, second=PAPER)),
    ]
    sh, el = (0.24, 0.1, -0.14), (0.68, 0.0, -0.02)
    body, wing, tip, legs = rig(sh, el, (0, -0.28, 0.1))
    st = [(-0.58, 0.06, 0.05, 0.06, 0.06), (-0.5, 0.04, 0.22, 0.26, 0.24), (-0.3, -0.02, 0.33, 0.34, 0.34), (0.0, -0.03, 0.35, 0.32, 0.35), (0.3, 0.05, 0.26, 0.23, 0.26), (0.56, 0.16, 0.14, 0.12, 0.13), (0.66, 0.2, 0.03, 0.03, 0.03)]
    body.body(st, 'roux', 20, 20)
    body.shell(st, -0.5, 0.3, 0.76, 1.24, 'blindage', 0.026, 0.05, 9, 10, cut=0.5)             # plastron
    body.shell(st, -0.02, 0.24, 0.36, 0.64, 'numero', 0.034, 0.05, 5, 8, cut=0.35)
    for z in (-0.06, 0.28):
        body.shell(st, z - 0.02, z + 0.02, 0.28, 0.72, 'danger', 0.028, 0.05, 2, 12)
    rail(body, st, -0.4, 0.55, 0.27)
    # cou dressé et camail
    path = curve([(0, 0.08, -0.3), (0, 0.34, -0.48), (0, 0.56, -0.57), (0, 0.74, -0.62)], 8)
    body.tube(path, [0.25, 0.225, 0.2, 0.175, 0.155, 0.14, 0.13, 0.12], 'dore', seg=14)
    for row, (k, r, l, n) in enumerate(((2, 0.2, 0.34, 12), (5, 0.135, 0.3, 10))):
        for j in range(n):
            a = TAU * (j + row * 0.5) / n
            d = V((sin(a), 0, -cos(a)))
            c = path[k] + V((0, 0.07, 0))
            body.blade([c + d * r * 0.7, c + d * r * 1.15 + V((0, -l * 0.35, 0.03)), c + d * r * 1.5 + V((0, -l * 0.8, 0.06)), c + d * r * 1.55 + V((0, -l, 0.08))], [0.08, 0.13, 0.11, 0.03], 'dore', up=d, thick=0.03)
    # tête : crête, barbillons, lunettes, gyrophare
    hd = [(-0.86, 0.79, 0.05, 0.05, 0.05), (-0.8, 0.8, 0.12, 0.11, 0.11), (-0.66, 0.82, 0.155, 0.145, 0.14), (-0.52, 0.8, 0.13, 0.12, 0.12), (-0.44, 0.76, 0.05, 0.05, 0.05)]
    body.body(hd, 'dore', 10, 16)
    body.tube(curve([(0, 0.81, -0.82), (0, 0.8, -0.96), (0, 0.73, -1.06)], 5), [0.07, 0.064, 0.048, 0.026, 0.005], 'jaune', seg=9)
    body.tube([(0, 0.745, -0.82), (0, 0.705, -0.92), (0, 0.68, -0.97)], [0.05, 0.034, 0.006], 'jaune', seg=8)
    for z, l, w in ((-0.8, 0.13, 0.1), (-0.71, 0.2, 0.12), (-0.61, 0.24, 0.13), (-0.51, 0.2, 0.12), (-0.43, 0.13, 0.1)):
        o, d = V((0, 0.9 - abs(z + 0.62) * 0.25, z)), V((0, 1, 0.2 + (z + 0.62) * 1.2)).normalized()
        body.blade([o - d * 0.05, o + d * l * 0.5, o + d * l * 0.85, o + d * l], [w * 0.9, w * 1.1, w * 0.8, w * 0.25], 'rouge', up=(1, 0, 0), thick=0.07)
    for s in (-1, 1):
        body.blade([(s * 0.05, 0.72, -0.82), (s * 0.065, 0.63, -0.85), (s * 0.06, 0.54, -0.84), (s * 0.05, 0.5, -0.83)], [0.06, 0.11, 0.1, 0.04], 'rouge', up=(1, 0, 0), thick=0.05)
    lunettes(body, 0.108, 0.845, -0.73, 0.072, 0.8)
    body.shell(hd, -0.7, -0.6, 0.1, 0.4, 'encre', 0.012, 0.03, 2, 8)
    body.shell(hd, -0.7, -0.6, 0.6, 0.9, 'encre', 0.012, 0.03, 2, 8)
    # haut-parleurs du chant
    for s in (-1, 1):
        c, d = V((s * 0.27, 0.3, -0.12)), V((s * 0.38, 0.12, -1)).normalized()
        body.lathe(c, d, [(-0.16, 0.05), (-0.08, 0.075), (0.02, 0.08), (0.2, 0.17), (0.22, 0.185), (0.24, 0.17), (0.2, 0.15), (0.06, 0.05)], 'cone', 12)
        body.ring(c + d * 0.225, d, 0.178, 0.018, 'jaune', 18, 6)
        body.ball(c + d * 0.12, (0.05, 0.05, 0.05), 'ligne', 8, 6)
        body.beam((s * 0.17, 0.2, -0.05), c, 0.035, 'acier')
        propulseur(body, (s * 0.2, 0.18, 0.36), 0.85, 'coque')
    # queue en faucilles
    for i in range(9):
        t = (i - 4) / 4
        a = t * 0.62
        L = 1.0 - 0.3 * abs(t) + (0.1 if i % 2 else 0)
        rise = 0.72 * (1 - 0.35 * abs(t))
        k = sin(a)
        pts = curve([(k * 0.05, 0.2, 0.5), (k * 0.3 * L, 0.2 + rise * 0.62, 0.5 + 0.3 * L), (k * 0.72 * L, 0.2 + rise, 0.5 + 0.72 * L), (k * 1.12 * L, 0.2 + rise * 0.72, 0.5 + 1.1 * L), (k * 1.3 * L, 0.2 + rise * 0.2, 0.5 + 1.2 * L)], 9)
        body.blade(pts, [0.1, 0.15, 0.19, 0.21, 0.215, 0.2, 0.17, 0.13, 0.05], ('bleu', 'papier', 'rouge', 'vert')[(i + 3) % 4 if i != 4 else 0], thick=0.034, up=(k * 0.4, 0.6, -0.6))

    voilure(wing, [(0.14, -0.3, 0.24, 1.4), (0.45, -0.34, 0.22, 1.25), (0.72, -0.33, 0.18, 1.0), (0.94, -0.29, 0.14, 0.85)], 'roux', 0.1, 0.055)
    for i in range(5):
        t = (i + 0.5) / 5
        wing.plume((sh[0] + t * 0.68, 0.082 - 0.008 * (i % 2), 0.0), 0.04 + 0.14 * t, 0.62, 0.22, 'vert' if i % 2 else 'bleu', tip=0.4)
        wing.plume((sh[0] + t * 0.68, 0.12, -0.02), 0.04 + 0.14 * t, 0.35, 0.2, 'dore', tip=0.45)
    wing.tube([(0.18, 0.105, -0.32), (0.45, 0.105, -0.365), (0.72, 0.105, -0.355), (0.93, 0.105, -0.315)], 0.015, 'ligne', seg=5)
    wing.plate([(0.32, 0.155, -0.28), (0.7, 0.155, -0.28), (0.78, 0.155, -0.15), (0.7, 0.155, 0.04), (0.36, 0.155, 0.06)], (0, 1, 0), 0.045, 'blindage', 0.035)
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.29, 0.14, 0.85), (e.x + 0.2, -0.22, 0.14, 0.65), (e.x + 0.38, -0.08, 0.14, 0.4)], 'roux', 0.1, 0.048)
    for i in range(8):
        t = i / 7
        tip.plume((e.x + 0.02 + 0.36 * t, 0.086 - 0.004 * i, 0.0 + 0.08 * t), 0.12 + 1.45 * t, 0.7 - 0.08 * t, 0.22 - 0.03 * t, ('rouge', 'brique')[i % 2], tip=0.45, n=7)
        if i < 6:
            tip.plume((e.x + 0.02 + 0.34 * t, 0.116, -0.03 + 0.08 * t), 0.12 + 1.45 * t, 0.33, 0.18, 'dore', n=5)
    tip.tube([(e.x, 0.105, -0.315), (e.x + 0.2, 0.105, -0.245), (e.x + 0.39, 0.1, -0.1)], 0.014, 'ligne', seg=5)
    tip.plate([(e.x + 0.03, 0.14, -0.25), (e.x + 0.11, 0.14, -0.23), (e.x + 0.09, 0.14, 0.04), (e.x + 0.01, 0.14, 0.04)], (0, 1, 0), 0.035, 'danger', 0.012)

    for s in (-1, 1):
        legs.tube([(s * 0.14, -0.26, 0.04), (s * 0.15, -0.32, 0.3)], [0.12, 0.065], 'brique', seg=10)
        legs.tube([(s * 0.15, -0.32, 0.28), (s * 0.15, -0.34, 0.62)], 0.033, 'jaune', seg=8)
        legs.lathe((s * 0.15, -0.33, 0.42), (0, -0.05, 1), [(0, 0.045), (0.02, 0.055), (0.1, 0.055), (0.12, 0.04)], 'acier', 8, False)
        griffes(legs, (s * 0.15, -0.34, 0.6), 0.23, 'jaune', 0.55, 0.06, 0.03)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.15, 0.845, -0.78)), jet=(body, (0.2, 0.18, 0.75)), bout=(tip, (e.x + 1.02, 0.09, 0.1)))


def corbeau():
    """Corbeau-drone : silhouette déchirée, visière rouge d'un seul bloc, un propulseur dans le dos."""
    M = kit_de_bord(0xFF3524, 0xFF3524, 0xFF7A3D) + [
        ('noir', 0x2A2836, dict()), ('bleute', 0x3D3B52, dict()), ('coque', 0x4A5162, dict(ink=True)), ('os', 0xC9C3B4, dict(ink=True)),
    ]
    sh, el = (0.2, 0.08, -0.16), (0.76, 0.0, -0.12)
    body, wing, tip, legs = rig(sh, el, (0, -0.18, 0.12))
    st = [(-0.9, 0.12, 0.04, 0.04, 0.04), (-0.82, 0.14, 0.13, 0.12, 0.12), (-0.68, 0.14, 0.165, 0.15, 0.15), (-0.5, 0.08, 0.17, 0.16, 0.18), (-0.2, 0, 0.27, 0.23, 0.26), (0.15, 0.01, 0.24, 0.2, 0.23), (0.5, 0.05, 0.12, 0.1, 0.11), (0.66, 0.06, 0.03, 0.03, 0.03)]
    body.body(st, 'noir', 14, 12)
    body.tube(curve([(0, 0.15, -0.82), (0, 0.16, -0.99), (0, 0.11, -1.16), (0, 0.03, -1.24)], 5), [0.1, 0.092, 0.07, 0.036, 0.005], 'os', seg=8)
    body.tube([(0, 0.07, -0.82), (0, 0.04, -0.98), (0, 0.02, -1.08)], [0.065, 0.045, 0.006], 'os', seg=6)
    body.shell(st, -0.84, -0.7, 0.24, 0.76, 'acier', 0.022, 0.04, 3, 10)
    body.shell(st, -0.82, -0.74, 0.27, 0.73, 'verre', 0.034, 0.04, 2, 10)                     # visière
    for i in range(3):
        body.blade([(0, 0.27 - i * 0.03, -0.62 + i * 0.12), (0, 0.36 - i * 0.03, -0.5 + i * 0.12), (0, 0.38 - i * 0.04, -0.36 + i * 0.12)], [0.12, 0.1, 0.02], 'bleute', thick=0.04)
    body.shell(st, -0.3, 0.2, 0.33, 0.67, 'coque', 0.024, 0.05, 5, 6, cut=0.4)
    body.shell(st, -0.34, 0.1, 0.8, 1.2, 'coque', 0.022, 0.05, 5, 6, cut=0.5)
    body.shell(st, 0.21, 0.25, 0.3, 0.7, 'danger', 0.024, 0.05, 1, 8)
    propulseur(body, (0, 0.27, 0.22), 1.0, 'coque')
    for i in range(5):
        a = (i - 2) * 0.19
        body.plume((a * 0.2, 0.05 - (i % 2) * 0.012, 0.42), a, 0.72 - abs(i - 2) * 0.09, 0.19, 'bleute' if i % 2 else 'noir', tip=0.3, point=0.1, n=5)
    voilure(wing, [(0.14, -0.26, 0.2, 1.2), (0.5, -0.36, 0.12, 1.1), (0.97, -0.33, 0.04, 0.8)], 'noir', 0.08, 0.05)
    for i in range(5):
        wing.plume((sh[0] + 0.08 + i * 0.155, 0.065 - (i % 2) * 0.01, -0.06 - 0.02 * i), 0.05 + i * 0.04, (0.72, 0.56, 0.78, 0.6, 0.74)[i], 0.21, 'noir', tip=0.3, point=0.08, n=5)
        wing.plume((sh[0] + 0.08 + i * 0.155, 0.1, -0.08 - 0.02 * i), 0.05 + i * 0.04, 0.34, 0.2, 'bleute', tip=0.4, point=0.1, n=4)
    wing.tube([(0.2, 0.085, -0.3), (0.5, 0.085, -0.385), (0.97, 0.085, -0.355)], 0.016, 'ligne', seg=4)
    wing.plate([(0.36, 0.125, -0.3), (0.72, 0.125, -0.31), (0.72, 0.125, -0.08), (0.4, 0.125, -0.02)], (0, 1, 0), 0.045, 'coque', 0.03)
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.33, 0.04, 0.8), (e.x + 0.48, -0.14, 0.06, 0.4)], 'noir', 0.08, 0.045)
    for i in range(6):
        t = i / 5
        tip.plume((e.x + 0.03 + t * 0.44, 0.066 - 0.004 * i, -0.08 + t * 0.12), 0.1 + t * 1.2, (0.8, 0.64, 0.96, 0.74, 1.02, 0.9)[i], 0.18, 'noir' if i % 2 else 'bleute', tip=0.35, point=0.06, n=5, bend=0.12)
    for s in (-1, 1):
        legs.tube([(s * 0.1, -0.17, 0.08), (s * 0.1, -0.21, 0.38)], [0.055, 0.03], 'acier', seg=6)
        griffes(legs, (s * 0.1, -0.21, 0.37), 0.2, 'os', 0.5, 0.08)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.14, 0.17, -0.83)), jet=(body, (0, 0.27, 0.68)), bout=(tip, (e.x + 1.3, 0.1, 0.25)))


def vautour():
    """Vautour blindé : tête nue, collerette, ailes immenses, tourelle dans le dos et paniers à roquettes."""
    M = kit_de_bord(0xFF8A2A, 0xFFB02E, 0xFF7A3D) + [
        ('plume', 0x6A4A3C, dict()), ('sombre', 0x3C2B2C, dict()), ('clair', 0x94705A, dict()), ('peau', 0xE79A8A, dict()), ('laine', 0xF2E4CC, dict()),
        ('coque', OLIVE, dict(ink=True)), ('rouge', RED, dict()), ('papier', PAPER, dict()),
        ('numero', OLIVE, dict(ink=True, text='88', at=(0, -0.24), size=0.17, second=PAPER)),
    ]
    sh, el = (0.26, 0.14, -0.16), (0.98, 0.02, -0.08)
    body, wing, tip, legs = rig(sh, el, (0, -0.26, 0.14))
    st = [(-0.62, 0.04, 0.05, 0.05, 0.05), (-0.54, 0.03, 0.26, 0.24, 0.26), (-0.25, 0, 0.38, 0.33, 0.37), (0.12, 0, 0.36, 0.3, 0.35), (0.48, 0.04, 0.22, 0.18, 0.2), (0.74, 0.06, 0.05, 0.05, 0.05)]
    body.body(st, 'plume', 16, 18)
    # cou nu et tête
    body.tube(curve([(0, 0.06, -0.5), (0, 0.2, -0.76), (0, 0.18, -0.98), (0, 0.13, -1.12)], 8), [0.14, 0.115, 0.098, 0.088, 0.085, 0.088, 0.095, 0.1], 'peau', seg=11)
    hd = [(-1.4, 0.08, 0.04, 0.04, 0.04), (-1.32, 0.1, 0.11, 0.1, 0.1), (-1.18, 0.13, 0.145, 0.13, 0.13), (-1.04, 0.14, 0.09, 0.08, 0.08)]
    body.body(hd, 'peau', 9, 14)
    body.tube(curve([(0, 0.1, -1.32), (0, 0.11, -1.5), (0, 0.04, -1.63), (0, -0.09, -1.65)], 7), [0.092, 0.088, 0.078, 0.064, 0.044, 0.022, 0.005], 'jaune', seg=9)
    body.tube([(0, 0.03, -1.32), (0, 0.0, -1.44), (0, -0.02, -1.51)], [0.06, 0.042, 0.007], 'encre', seg=7)
    lunettes(body, 0.1, 0.16, -1.25, 0.078, 0.75)
    body.shell(hd, -1.27, -1.12, 0.34, 0.66, 'coque', 0.03, 0.05, 3, 8, cut=0.3)             # casque
    for row in range(2):                                         # collerette
        for j in range(13):
            a = TAU * (j + row * 0.5) / 13
            d = V((sin(a), cos(a), 0))
            c = V((0, 0.05, -0.55 + row * 0.07))
            body.blade([c + d * 0.1, c + d * (0.27 + row * 0.04) + V((0, 0, -0.06)), c + d * (0.36 + row * 0.05) + V((0, 0, 0.06))], [0.12, 0.17, 0.06], 'laine', up=(0, 0, -1), thick=0.06)
    body.shell(st, -0.42, -0.02, 0.32, 0.68, 'numero', 0.036, 0.06, 6, 8, cut=0.35)
    body.shell(st, -0.42, 0.36, 0.76, 1.24, 'coque', 0.03, 0.05, 8, 10, cut=0.5)
    body.shell(st, 0.36, 0.41, 0.28, 0.72, 'danger', 0.03, 0.05, 2, 10)
    rail(body, st, -0.35, 0.6, 0.27)
    # tourelle à deux canons
    body.lathe((0, 0.29, 0.16), (0, 1, 0), [(0, 0.2), (0.05, 0.2), (0.14, 0.13), (0.16, 0.05)], 'coque', 8, False)
    for s in (-1, 1):
        body.lathe((s * 0.05, 0.38, 0.1), (0, 0.06, -1), [(0, 0.03), (0.42, 0.026), (0.42, 0.042), (0.52, 0.042), (0.52, 0.02)], 'acier', 8)
        propulseur(body, (s * 0.27, 0.15, 0.46), 1.05, 'coque')
    for i in range(7):
        a = (i / 6 - 0.5) * 0.9
        body.plume((a * 0.2, 0.03 + 0.004 * i, 0.5), a, 0.62, 0.22, 'sombre' if i % 2 else 'plume', tip=0.3)

    voilure(wing, [(0.16, -0.34, 0.34, 1.4), (0.6, -0.42, 0.28, 1.3), (1.0, -0.4, 0.2, 1.1), (1.26, -0.36, 0.14, 0.9)], 'plume', 0.14, 0.058)
    for i in range(7):
        t = (i + 0.5) / 7
        wing.plume((sh[0] + t * 0.98, 0.118 - 0.008 * (i % 2), 0.06 - 0.08 * t), 0.03 + 0.13 * t, 0.84, 0.24, 'sombre', tip=0.3)
        wing.plume((sh[0] + t * 0.98, 0.155, 0.02 - 0.08 * t), 0.03 + 0.13 * t, 0.42, 0.23, 'clair' if i % 2 else 'plume', tip=0.4, n=5)
    wing.tube([(0.24, 0.145, -0.38), (0.6, 0.145, -0.445), (1.0, 0.145, -0.425), (1.24, 0.145, -0.385)], 0.016, 'ligne', seg=5)
    wing.plate([(0.34, 0.195, -0.34), (0.86, 0.195, -0.36), (0.96, 0.195, -0.22), (0.9, 0.195, 0.06), (0.42, 0.195, 0.1), (0.32, 0.195, -0.02)], (0, 1, 0), 0.055, 'coque', 0.04)
    wing.plate([(1.0, 0.185, -0.36), (1.09, 0.185, -0.35), (1.05, 0.185, 0.02), (0.95, 0.185, 0.04)], (0, 1, 0), 0.04, 'danger', 0.012)
    c = V((0.72, -0.03, -0.14))                                  # panier à roquettes
    wing.lathe(c, (0, 0, 1), [(-0.26, 0.09), (-0.24, 0.115), (0.24, 0.115), (0.3, 0.06)], 'coque', 8, False)
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        wing.lathe(c + V((cos(a) * 0.05, sin(a) * 0.05, -0.31)), (0, 0, 1), [(0, 0.005), (0.05, 0.03), (0.08, 0.03)], 'rouge', 6)
    wing.box(c + V((0, 0.12, 0)), (0.04, 0.1, 0.24), 'acier')
    e = V(sh) + V(el)
    voilure(tip, [(e.x - 0.02, -0.36, 0.14, 0.9), (e.x + 0.35, -0.26, 0.12, 0.7), (e.x + 0.66, -0.1, 0.1, 0.4)], 'plume', 0.15, 0.05)
    for i in range(8):
        t = i / 7
        tip.plume((e.x + 0.03 + 0.62 * t, 0.13 - 0.004 * i, 0.0 + 0.06 * t), 0.08 + 1.28 * t, 1.0 - 0.1 * abs(t - 0.5), 0.2 - 0.02 * t, 'sombre', droop=-0.05 * t, tip=0.25, n=7)
        if i < 6:
            tip.plume((e.x + 0.03 + 0.58 * t, 0.165, -0.04 + 0.06 * t), 0.08 + 1.28 * t, 0.42, 0.19, 'clair' if i % 2 else 'plume', n=5)
    tip.tube([(e.x, 0.155, -0.385), (e.x + 0.35, 0.155, -0.285), (e.x + 0.67, 0.15, -0.12)], 0.015, 'ligne', seg=5)
    for s in (-1, 1):
        legs.tube([(s * 0.15, -0.25, 0.06), (s * 0.15, -0.33, 0.3)], [0.11, 0.06], 'laine', seg=9)
        griffes(legs, (s * 0.15, -0.34, 0.3), 0.26, 'acier', 0.6, 0.14, 0.036)
    return [body, wing, tip, legs], M, dict(oeil=(body, (0.145, 0.16, -1.3)), jet=(body, (0.27, 0.15, 0.94)), bout=(tip, (e.x + 1.6, 0.16, 0.25)))


ALL = dict(cigogne=cigogne, faucon=faucon, chouette=chouette, coq=coq, corbeau=corbeau, vautour=vautour)
