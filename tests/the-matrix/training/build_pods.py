import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('tr-pods', 8)
shell = M('podshell', '#1c2a2c', 0.38, 0.5)
chit = M('chitin', '#142022', 0.42, 0.4)
chrome = M('botchrome', '#3c4c50', 0.3, 0.8)
hose = M('hose', '#101415', 0.4, 0.2)
gel = T('gel')
gel2 = E('gelband', '#c02838', 0.5)
lamp = E('ringlamp', '#e8f4ff', 5)
skin = M('sleeper', '#8a6a66', 0.35, emit='#300c10', emit_k=0.4)
R0, CZ = 16, -16   # tower radius and centre z


def outline(t, s=1.0):
    """Half width and depth along the pod, t 0 (root) .. 1 (tip)."""
    w = 0.72 * math.sin(PI * min(1, 0.12 + t * 0.88)) ** 0.7 * (1 - 0.25 * t)
    return max(0.01, w * s)


def depth(t): return 0.55 * math.sin(PI * min(1, 0.2 + t * 0.8)) ** 0.6 + 0.02


def pod(n=14, m=10, hero=False, ribs=0):
    L_ = 3.0
    def sec(t, sc=1, yo=0):
        w = outline(t); d = depth(t)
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
        k.tube(shell, pts, lambda u: 0.07 * (1 - u * 0.7), 8 if hero else 4, ribs=0.1 if hero else 0)
    k.tube(shell, [(0, 0.62 - depth(i / n) - 0.01 + (i / n) ** 2 * 0.15, -1.4 + i / n * L_) for i in range(n + 1)], lambda u: 0.06 * (1 - u * .8), 5 if hero else 3)
    for i in range(ribs):
        k.tube(shell, sec(0.15 + i * 0.7 / max(1, ribs - 1), 1.04), 0.03, 3)
    if hero:
        for i in range(1, 9):
            t = i / 10
            k.tube(shell, sec(t, 1.03), 0.022, 6)
        for j in (4, 10):
            k.tube(shell, [sec(i / n, 1.04)[j] for i in range(n)], 0.02, 5)
        for s in (-1, 1):
            for i in range(5):
                t = 0.1 + i * 0.12; p = (s * outline(t), 0.66 + t * t * 0.15, -1.4 + t * L_)
                k.cyl(chrome, *p, 0.035, 0.06, 8)


def dome(mat, n, m, h=0.3):
    """Membrane stretched over the pod's opening, following its outline."""
    rings = []
    for i in range(n + 1):
        t = 0.02 + 0.97 * i / n; w = outline(t) * 0.98; hh = h * math.sin(PI * min(1, 0.15 + t * 0.85)) ** 0.7
        rings.append([(math.cos(PI * j / m) * w, 0.6 + t * t * 0.15 + math.sin(PI * j / m) * hh, -1.4 + t * 3.0) for j in range(m + 1)])
    k.loft(mat, rings, closed=False)


# hero pod
with k.group('hero'):
    pod(20, 14, True)


def mount(lv=3):
    """Machinery behind a pod: socket, arch, lamp. lv 0 (far) .. 3 (hero)."""
    q = lambda *v: v[lv]
    k.sphere(chit, 0, 0.6, -1.8, 0.8, q(6, 8, 10, 14), q(4, 5, 7, 10), (1, 1.1, 0.8))
    # ribbed arches over the pod
    for s in (-1, 1):
        pts = [(s * 1.25, -1.2, -2.0), (s * 1.4, 0.8, -1.6), (s * 1.15, 2.3, -1.2), (s * 0.5, 3.0, -1.6), (0, 3.2, -2.2)]
        k.spline(shell, pts, 0.13, q(1, 3, 6, 12), q(4, 5, 6, 8), ribs=q(0, 0, 0.1, 0.12))
        for j in range(q(0, 1, 2, 3)):
            o = 0.15 + j * 0.12
            k.spline(hose if j % 2 else shell, [(s * (1.0 + o), -1.0, -2.1), (s * (1.05 + o), 0.9, -1.75 - j * .1), (s * (0.85 + o), 2.1 + j * .1, -1.5 - j * .15), (s * 0.3, 2.7 + j * .12, -1.9), (0, 2.9 + j * .1, -2.4)], 0.06, q(1, 2, 5, 10), q(3, 4, 5, 6), ribs=q(0, 0, 0.12, 0.15))
        if lv >= 2: k.spline(shell, [(s * 0.7, 0.6, -1.0), (s * 1.1, 0.9, -1.3), (s * 1.35, 1.3, -1.5)], 0.05, q(1, 1, 3, 5), q(3, 3, 5, 6))
    k.spline(chit, [(0, 0.1, -1.6), (0, -0.6, -1.0), (0, -1.8, -1.8), (0, -2.5, -2.6)], lambda u: 0.3 - u * 0.15, q(1, 2, 3, 4), q(4, 5, 6, 8))
    # ring lamp between pods
    with k.at(1.75, 1.7, -1.5, pitch=PI / 2):
        k.cyl(chit, 0, -0.5, 0, 0.55, 0.5, q(8, 12, 16, 20))
        if lv == 0: k.lathe(lamp, [(0.45, 0.03), (0.27, 0.03)], n=8)
        else: k.torus(lamp, 0, 0.02, 0, 0.36, 0.09, q(8, 12, 18, 24), q(3, 3, 4, 6))
        if lv >= 1:
            if lv >= 2: k.torus(shell, 0, 0.02, 0, 0.55, 0.06, q(8, 12, 16, 24), q(3, 3, 4, 6))
            for i in range(6):
                a = i * TAU / 6; k.box(chit, math.sin(a) * 0.36, 0.08, math.cos(a) * 0.36, 0.07, 0.12, 0.3, 0.01 if lv == 3 else 0, yaw=a)
            k.cyl(chrome if lv > 1 else chit, 0, 0, 0, 0.15, 0.1, q(6, 6, 8, 12), 0.1)
    nh = q(0, 3, 6, 9)
    for i in range(nh):
        a = -1.4 + i * 2.8 / max(1, nh - 1)
        k.spline(hose, [(math.sin(a) * 0.6, 1.0 + abs(a) * 0.3, -1.5), (math.sin(a) * 1.0, 2.0, -1.9), (math.sin(a) * 0.8, 3.4, -2.6)], 0.05, q(1, 3, 6, 10), q(3, 4, 5, 6), ribs=q(0, 0, 0.12, 0.15))
    if lv >= 2:
        with k.at(0, 1.1, -1.3, pitch=PI / 2): k.lathe(chrome, [(0.25, -0.2), (0.25, 0), (0.15, 0.1), (0.08, 0.1)], n=q(6, 6, 10, 14))


def sleeper(detail):
    n, m = (10, 6) if detail else (6, 4)
    k.sphere(skin, 0, 0.64, -0.75, 0.12, n, m, (0.9, 1, 1.1)); k.sphere(skin, 0, 0.58, -0.25, 0.22, n, m, (1, 0.55, 1.8))
    if detail:
        for s in (-1, 1):
            k.rod(skin, (s * 0.1, 0.57, 0.1), (s * 0.1, 0.6, 0.95), 0.08, 6, 0.05); k.rod(skin, (s * 0.24, 0.6, -0.5), (s * 0.3, 0.58, 0.1), 0.05, 6, 0.04)
            k.spline(hose, [(s * 0.3, 1.0, -1.4), (s * 0.4, 0.9, -0.8), (s * 0.2, 0.64, -0.3)], 0.025, 4, 4)


with k.group('mount'): mount(3)
# Three levels of detail for the neighbouring pods.
with k.group('podlo', noshadow=1):
    pod(5, 4); mount(0); dome(gel, 5, 4)
with k.group('podmid', noshadow=1):
    pod(9, 6, ribs=4); mount(1); sleeper(True); dome(T('gelmid'), 9, 6)
with k.group('podhi'):
    pod(12, 10, ribs=6); mount(2); sleeper(True); dome(T('gelmid'), 12, 8)

# tower core behind the hero pod
prof = []
for i in range(-8, 9):
    y = i * 6.0
    prof += [(R0 - 2.6, y - 3), (R0 - 2.2, y - 1.5), (R0 - 2.2, y + 1.5), (R0 - 2.6, y + 3)]
k.lathe(chit, prof, 0, 0, CZ, 32)
for i in range(64):
    a = i * TAU / 64
    if abs(math.remainder(a, TAU)) > 2.2: continue
    x, z = math.sin(a) * (R0 - 2.1), CZ + math.cos(a) * (R0 - 2.1)
    k.rod(shell, (x, -40, z), (x, 40, z), 0.22 if i % 2 else 0.12, 5, cap=False)
for row in range(-6, 7):
    k.lathe(shell, [(R0 - 2.7, row * 6 - 3.4), (R0 - 1.9, row * 6 - 3.1), (R0 - 1.9, row * 6 - 2.9), (R0 - 2.7, row * 6 - 2.6)], 0, 0, CZ, 24, -2.3, 2.3)


# far tower prototype: instanced, banded with glowing pods
def tower(n, bands, ribs):
    H = 400
    k.lathe(T('tower'), [(20, -H / 2), (20, H / 2)], n=n, uv=True)
    for y in bands:
        k.lathe(chit, [(20, y - 4), (24, y - 1.5), (24, y + 1.5), (20, y + 4)], n=n)
        k.cyl(gel2, 0, y - 0.3, 0, 24.1, 0.6, n, cap=False)
    for i in range(ribs):
        a = i * TAU / ribs
        k.rod(chit, (math.sin(a) * 20.5, -H / 2, math.cos(a) * 20.5), (math.sin(a) * 20.5, H / 2, math.cos(a) * 20.5), 0.9, 4, cap=False)


with k.group('tower', noshadow=1): tower(32, range(-180, 181, 60), 12)
with k.group('towerlo', noshadow=1): tower(18, (-120, 0, 120), 6)
with k.group('spire', noshadow=1):
    k.lathe(chit, [(5, -200), (6, -50), (4, 0), (7, 40), (4, 200)], n=8)
    for y in range(-150, 151, 25):
        r = 6.2 if y in (25, 50) else 5.2
        k.lathe(shell, [(3, y - 2), (r + 1.5, y - 0.5), (r + 1.5, y + 0.5), (3, y + 2)], n=8)
        k.cyl(E('spirelamp', '#60e0ff', 2), 0, y - 0.3, 0, r + 1.6, 0.6, 8, cap=False)
    for i in range(4):
        a = i * TAU / 4
        k.tube(shell, [(math.sin(a + y * 0.02) * 9, y, math.cos(a + y * 0.02) * 9) for y in range(-200, 201, 25)], 0.8, 3)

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
    # carapace plates and sensor cluster
    for i in range(5):
        z = -1.2 + i * 0.35; r = 0.82 * math.sqrt(max(0.1, 1 - ((z + 0.5) / 1.1) ** 2))
        with k.at(0, 0.2, z, pitch=PI / 2): k.lathe(chrome if i % 2 else chit, [(r * .9, -0.2), (r * 1.06, 0.05), (r, 0.2)], n=16, a0=PI - 1.7, a1=PI + 1.7, sz=0.8)
    for i in range(6):
        a = i * 2.4; r = 0.22 + (i % 2) * 0.1
        k.sphere(E('boteye2', '#ff5040', 2.5) if i % 3 == 0 else E('boteye', '#70d8ff', 3), math.cos(a) * r * 1.2, 0.1 + math.sin(a) * r * 0.8, 0.63, 0.025, 6, 4)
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
