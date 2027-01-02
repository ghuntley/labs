import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('tr-pods', 8)
shell = L('metal_dark', 'pod', tint='#2c3a3c', rough=0.35, metal=0.7, wet=0.6)
chit = M('chitin', '#1a2426', 0.3, 0.6)
chrome = M('botchrome', '#56666a', 0.28, 0.85)
hose = M('hose', '#101415', 0.4, 0.2)
gel = M('ds_gel', '#902040', 0.2, 0.0, emit='#e02850', emit_k=0.45)
gel2 = E('gelband', '#ff4068', 1.6)
lamp = E('ringlamp', '#e8f4ff', 5)
skin = M('sleeper', '#b07a78', 0.4, emit='#401018', emit_k=0.6)
R0, CZ = 16, -16   # tower radius and centre z


def outline(t, s=1.0):
    """Half width and depth along the pod, t 0 (root) .. 1 (tip)."""
    w = 0.72 * math.sin(PI * min(1, 0.12 + t * 0.88)) ** 0.7 * (1 - 0.25 * t)
    return max(0.01, w * s)


def pod(n=14, m=10, hero=False):
    L_ = 3.0
    def sec(t, sc=1, yo=0):
        w = outline(t); d = 0.55 * math.sin(PI * min(1, 0.2 + t * 0.8)) ** 0.6 + 0.02
        z = -1.4 + t * L_
        return [(math.cos(PI + PI * i / m) * w * sc, 0.62 + math.sin(PI + PI * i / m) * d * sc + yo + t * t * 0.15, z) for i in range(m + 1)]
    rings = [sec(i / n) for i in range(n + 1)]
    # outer gel hull (seen from outside) and inner
    k.loft(gel if not hero else T('hull'), rings, closed=False)
    if hero:
        k.loft(T('hullin'), [r[::-1] for r in [sec(i / n, 0.97, 0.01) for i in range(n + 1)]], closed=False)
    # rim
    for s in (-1, 1):
        pts = [(s * outline(i / n), 0.62 + (i / n) ** 2 * 0.15, -1.4 + i / n * L_) for i in range(n + 1)]
        k.tube(shell, pts, lambda u: 0.07 * (1 - u * 0.7), 6 if hero else 4)
    k.tube(shell, [(0, 0.62 - 0.55 * math.sin(PI * min(1, 0.2 + i / n * 0.8)) ** 0.6 - 0.03 + (i / n) ** 2 * 0.15, -1.4 + i / n * L_) for i in range(n + 1)], lambda u: 0.06 * (1 - u * .8), 5 if hero else 3)
    if hero:
        for i in range(1, 7):
            t = i / 8
            k.tube(shell, sec(t, 1.03), 0.025, 5)


# hero pod
with k.group('hero'):
    pod(20, 14, True)


def mount(detail=True):
    """Machinery behind a pod: socket, arch, lamp."""
    k.sphere(chit, 0, 0.6, -1.7, 0.8, 12 if detail else 6, 8 if detail else 4, (1, 1.1, 0.8))
    # ribbed arch over the pod
    for s in (-1, 1):
        pts = [(s * 1.25, -1.2, -2.0), (s * 1.35, 0.8, -1.6), (s * 1.1, 2.3, -1.2), (s * 0.5, 3.0, -1.6), (0, 3.2, -2.2)]
        k.spline(shell, pts, 0.13, 6 if detail else 2, 8 if detail else 4, ribs=0.15 if detail else 0)
    k.tube(chit, [(0, 0.1, -1.6), (0, -0.6, -1.0), (0, -1.8, -1.8), (0, -2.5, -2.6)], lambda u: 0.3 - u * 0.15, 8 if detail else 4)
    # ring lamp between pods
    with k.at(1.75, 1.7, -1.5, pitch=PI / 2):
        k.cyl(chit, 0, -0.3, 0, 0.55, 0.3, 16 if detail else 8)
        k.torus(lamp, 0, 0.02, 0, 0.36, 0.09, 20 if detail else 8, 6 if detail else 3)
        if detail:
            for i in range(6):
                a = i * TAU / 6; k.box(chit, math.sin(a) * 0.36, 0.08, math.cos(a) * 0.36, 0.08, 0.12, 0.3, yaw=a)
            k.cyl(chrome, 0, 0, 0, 0.15, 0.1, 10)
    if detail:
        for i in range(7):
            a = -1.2 + i * 0.4
            k.spline(hose, [(math.sin(a) * 0.6, 1.0 + abs(a) * 0.3, -1.5), (math.sin(a) * 1.0, 2.0, -1.9), (math.sin(a) * 0.8, 3.4, -2.6)], 0.05, 6, 6, ribs=0.15)


with k.group('mount'): mount(True)
with k.group('podlo'):
    pod(7, 6); mount(False)
    k.sphere(skin, 0, 0.62, -0.7, 0.13, 6, 4); k.sphere(skin, 0, 0.58, 0.0, 0.2, 6, 4, (1, 0.5, 3))
    k.sphere(gel, 0, 0.62, 0.1, 0.7, 8, 4, (1, 0.45, 2.0), 0, PI / 2)
with k.group('podmid'):
    pod(12, 10); mount(True)
    k.sphere(skin, 0, 0.62, -0.75, 0.12, 10, 6, (0.9, 1, 1.1)); k.sphere(skin, 0, 0.56, -0.2, 0.22, 10, 6, (1, 0.55, 1.8)); k.sphere(skin, 0, 0.56, 0.6, 0.15, 8, 4, (1, 0.6, 3))
    for s in (-1, 1): k.spline(hose, [(s * 0.3, 1.0, -1.4), (s * 0.4, 0.9, -0.8), (s * 0.2, 0.62, -0.2)], 0.025, 5, 5)

# tower core behind the hero pod
prof = []
for i in range(-30, 31):
    y = i * 6.0
    prof += [(R0 - 2.6, y - 3), (R0 - 2.2, y - 1.5), (R0 - 2.2, y + 1.5), (R0 - 2.6, y + 3)]
k.lathe(chit, prof, 0, 0, CZ, 48)
for i in range(48):
    a = i * TAU / 48
    if abs(math.remainder(a, TAU)) > 1.6: continue
    x, z = math.sin(a) * (R0 - 2.1), CZ + math.cos(a) * (R0 - 2.1)
    k.rod(shell, (x, -40, z), (x, 40, z), 0.25, 6, cap=False)

# far tower prototype: instanced, banded with glowing pods
with k.group('tower', noshadow=1):
    H = 400
    k.lathe(T('tower'), [(20 + 1.5 * math.sin(i * 0.9), -H / 2 + i * 20) for i in range(21)], n=32, uv=True)
    for y in range(-180, 181, 60):
        k.lathe(chit, [(20, y - 3), (23, y - 1), (23, y + 1), (20, y + 3)], n=24)
with k.group('spire', noshadow=1):
    k.lathe(chit, [(6, -200), (8, -50), (5, 0), (9, 40), (6, 200)], n=10)
    for y in range(-150, 151, 25): k.cyl(E('spirelamp', '#60e0ff', 2), 0, y, 0, 9.3 if y == 50 else 6.5, 0.8, 10, cap=False)

# docbot: faces +Z, origin at body centre
with k.group('docbot'):
    k.sphere(chrome, 0, 0.2, -0.5, 0.75, 20, 12, (1, 0.8, 1.4))
    for i in range(6):
        z = -1.3 + i * 0.3; r = 0.78 * math.sqrt(max(0.05, 1 - ((z + 0.5) / 1.05) ** 2))
        k.tube(chit, [(math.cos(a) * r, 0.2 + math.sin(a) * r * 0.8, z) for a in [PI * j / 10 for j in range(11)]], 0.05, 6)
    k.sphere(chit, 0, -0.3, -0.6, 0.6, 14, 8, (0.9, 0.6, 1.4))
    # face
    with k.at(0, 0.1, 0.45, pitch=PI / 2):
        k.lathe(chrome, [(0.5, -0.2), (0.52, 0.05), (0.45, 0.15), (0.38, 0.12)], n=24, sz=0.7)
        k.lathe(M('lens', '#0a1418', 0.05, 0.9), [(0.38, 0.12), (0.25, 0.18), (0.001, 0.2)], n=24, sz=0.7)
        k.torus(E('boteye', '#70d8ff', 3), 0, 0.17, 0, 0.16, 0.02, 20, 4)
    for s in (-1, 1):
        k.sphere(chrome, s * 0.6, 0.1, 0.1, 0.25, 12, 8)
        k.sphere(E('boteye', '#70d8ff', 3), s * 0.62, 0.15, 0.33, 0.06, 8, 4)
        for i in range(3):
            k.spline(hose, [(s * 0.5, -0.2 + i * .2, 0.2), (s * 0.95, -0.1 + i * .25, -0.4), (s * 0.6, i * .2, -1.3), (s * 0.3, 0.3, -2.2 - i * .3)], 0.05, 6, 6, ribs=0.2)
        # legs
        for i in range(3):
            z = -0.1 - i * 0.5
            k.tube(chit, [(s * 0.5, -0.4, z), (s * 1.1, -0.5, z + 0.1), (s * 1.2, -1.3, z + 0.3), (s * 0.9, -1.7, z + 0.5)], lambda u: 0.07 * (1 - u * 0.85), 6)
    k.spline(chit, [(0, 0.3, -1.4), (0, 0.6, -2.4), (0, 1.5, -3.2), (0, 3, -3.4)], lambda u: 0.25 - u * 0.12, 8, 8, ribs=0.15)
    for i in range(5):
        a = (i - 2) * 0.25
        k.rod(chrome, (a, -0.2, 0.5), (a * 1.3, -0.6 - abs(a) * 0.3, 0.8), 0.03, 5, 0.005)
with k.group('botarm'):
    # one grasping arm reaching along +Z for 1.6 m
    k.sphere(chit, 0, 0, 0, 0.14, 10, 6)
    k.rod(chrome, (0, 0, 0), (0.25, 0.25, 0.8), 0.07, 8, 0.05)
    k.sphere(chit, 0.25, 0.25, 0.8, 0.1, 8, 6)
    k.rod(chrome, (0.25, 0.25, 0.8), (0, 0, 1.6), 0.05, 8, 0.04)
    k.spline(hose, [(0, -0.05, 0), (0.2, 0.05, 0.8), (0, -0.05, 1.5)], 0.025, 6, 5)
    for i in range(3):
        a = i * TAU / 3
        k.tube(chit, [(0, 0, 1.6), (math.cos(a) * 0.15, math.sin(a) * 0.15, 1.75), (math.cos(a) * 0.08, math.sin(a) * 0.08, 1.95)], lambda u: 0.03 * (1 - u * .8), 5)
k.export()
