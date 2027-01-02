# Buildings of the frontier, 1916 Missouri, Camp Funston and the colonies. Fronts face -Y.
# The window and block helpers come from tests/hyperion/art/town.py.
from reg import *

WIN = M('glass', '#1c2430')
TRIM = M('plaster', '#f0ece4')


def window(m, x, y, z, w=1.1, h=1.7, lit=False, frame=TRIM, arch=False, shutters=None, cross=True):
    g = glow('#c88a48') if lit else WIN
    if arch:
        m.wall(g, [(-w / 2, 0), (w / 2, 0)] + [(math.cos(a) * w / 2, h - w / 2 + math.sin(a) * w / 2) for a in [i * math.pi / 6 for i in range(7)]], .1, x, y - .02, z)
        m.arch(frame, x, y - .05, z, w, h - w / 2, .14, .2, 6)
    else:
        m.box(g, x, y - .02, z, w, .1, h)
        for s in (-1, 1): m.box(frame, x + s * (w / 2 + .06), y - .06, z, .12, .2, h)
        m.box(frame, x, y - .08, z + h, w + .4, .26, .16)
        if cross: m.box(frame, x, y - .1, z + h + .16, w + .52, .32, .06)
    m.box(frame, x, y - .12, z - .12, w + .4, .34, .12)
    if cross:
        m.box(frame, x, y - .08, z, .05, .06, h); m.box(frame, x, y - .08, z + h * .55, w, .06, .05)
    if shutters:
        for s in (-1, 1): m.box(shutters, x + s * (w * .75 + .14), y - .06, z, w * .5, .06, h)


def door(m, x, y, w=1.4, h=2.5, mat=WOOD, frame=TRIM, arch=False):
    m.box(mat, x, y - .03, 0, w, .12, h)
    if arch: m.arch(frame, x, y - .1, 0, w, h - w / 2 + .3, .25, .3, 8)
    else:
        for s in (-1, 1): m.box(frame, x + s * (w / 2 + .1), y - .1, 0, .2, .3, h)
        m.box(frame, x, y - .12, h, w + .6, .36, .25)
    m.box(STONE, x, y - .4, -.2, w + .8, .8, .35)
    for s in (-1, 1):
        for z0, hh in ((.25, h * .33), (h * .5, h * .4)): m.box(mat, x + s * w * .22, y - .1, z0, w * .32, .04, hh, .012)
    m.ball(BRONZE, x + w * .36, y - .14, 1.05, .045, sub=1)


def block(m, wall, w, d, floors, fh=3.4, bays=3, r=None, lit=.25, frame=TRIM, arch=False, shutters=None, sides=True, cornice=True, entry=True, dmat=WOOD):
    r = r or random.Random(int(w * 10 + floors)); H = floors * fh
    m.box(wall, 0, 0, -1, w, d, H + 1)
    if cornice:
        m.box(frame, 0, 0, H - .1, w + .5, d + .5, .4, .05); m.box(frame, 0, 0, -.5, w + .2, d + .2, 1.1)
        for f in range(1, floors): m.box(frame, 0, 0, f * fh - .1, w + .16, d + .16, .18)
    faces = [(0, w, d)] + ([(90, d, w), (180, w, d), (270, d, w)] if sides else [])
    for k, (a, fw, fd) in enumerate(faces):
        nb = max(1, round(bays * fw / w))
        with m.at(rz=a):
            for f in range(floors):
                for i in range(nb):
                    x = (i - (nb - 1) / 2) * fw / nb
                    if f == 0 and k == 0 and entry and i == nb // 2: door(m, x, -fd / 2, mat=dmat, frame=frame, arch=arch); continue
                    if k and f == 0 and r.random() < .5: continue
                    window(m, x, -fd / 2, f * fh + 1.0, 1.1, 1.8 if fh > 3.2 else 1.5, r.random() < lit, frame, arch, shutters if k == 0 else None, k == 0)
    return H



def letters(m, text, x, y, z, size=.6, mat=None, depth=.03):
    """Raised lettering on a face that looks toward -Y, centred on x with its baseline at z."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = size; cu.extrude = depth; cu.align_x = 'CENTER'; cu.resolution_u = 2
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bm = bmesh.new(); bm.from_mesh(me)
    for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
    with m.at(x, y, z, rx=90): m.add(bm, mat or plain('#e8dcc0'))
    bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)


def sign(m, text, x, y, z, w, h=1.0, bg='#2a3a30', fg='#e8d8b0'):
    m.box(plain(bg), x, y - .06, z, w, .12, h, .02); m.box(plain(fg), x, y - .04, z - .06, w + .12, .08, h + .12)
    size = min(h * .7, w * 1.5 / max(4, len(text)))
    letters(m, text, x, y - .13, z + (h - size * .7) / 2, size, plain(fg))


def storefront(m, w, d, floors, wall, trim, text, bg='#3a2a20', step=0, seed=1):
    """A false-fronted frontier store with a boardwalk and porch."""
    r = random.Random(seed); fh = 3.4; H = floors * fh; T = plain(trim)
    m.box(wall, 0, 0, -.5, w, d, H + .5)
    m.gable(M('iron', '#8a8078'), 0, .2, H, w, d - .4, 1.8, .2, .1, end=wall)
    top = H + 2.2
    pts = [(-w / 2, H - .1), (w / 2, H - .1)]
    if step == 0: pts += [(w / 2, top), (-w / 2, top)]
    elif step == 1: pts += [(w / 2, top - .8), (w * .25, top - .8), (w * .25, top + .4), (-w * .25, top + .4), (-w * .25, top - .8), (-w / 2, top - .8)]
    else: pts += [(w / 2, top - 1)] + [(math.cos(a) * w / 2, top - 1 + math.sin(a) * 1.8) for a in [i * math.pi / 10 for i in range(1, 10)]] + [(-w / 2, top - 1)]
    m.wall(wall, pts, .25, 0, -d / 2 + .12)
    for (x0, z0), (x1, z1) in zip(pts[2:], pts[3:]): m.beam(T, (x0, -d / 2 + .05, z0), (x1, -d / 2 + .05, z1), .5, .2)
    for s in (-1, 1): m.box(T, s * (w / 2 - .1), -d / 2 - .05, 0, .25, .15, H)
    # finials, brackets under the cornice, a stovepipe and braces behind the false front
    q = random.Random(seed + 40)
    for s in (-1, 1):
        zc = pts[2][1]; m.box(T, s * (w / 2 - .1), -d / 2 + .05, zc, .3, .3, .3); m.cyl(T, s * (w / 2 - .1), -d / 2 + .05, zc + .3, .12, .5, .02, 6)
        m.beam(TIMBER, (s * w * .3, -d / 2 + .3, top - 1.2), (s * w * .3, -d / 2 + 2.5, H + .6), .12)
    for i in range(int(w / .7)): m.box(T, -w / 2 + .5 + i * .7, -d / 2 - .08, H - .45, .12, .16, .3, -1)
    m.box(T, 0, -d / 2 - .08, H - .15, w, .2, .15)
    px = q.choice([-1, 1]) * w * .22; m.cyl(IRONM, px, d * .2, H + .5, .13, 2.6, n=8); m.cyl(IRONM, px, d * .2, H + 3.2, .3, .2, .02, 8)
    sign(m, text, 0, -d / 2, H + .2 if floors > 1 else H + .1, w * .8, 1.1, bg)
    # boardwalk and porch roof
    m.box(PLANK, 0, -d / 2 - 1.3, -.3, w + .4, 2.6, .7)
    m.box(PLANK, 0, -d / 2 - 2.8, -.3, 2.4, .4, .5)
    with m.at(0, -d / 2, 3.3, rx=10): m.box(M('iron', '#7a7068'), 0, -1.35, 0, w + .3, 2.8, .08)
    n = max(2, round(w / 3))
    for i in range(n + 1):
        x = -w / 2 + .1 + i * (w - .2) / n; m.box(T, x, -d / 2 - 2.45, .4, .16, .16, 2.5)
        m.box(T, x, -d / 2 - 2.45, .4, .24, .24, .3)
        for s in (-1, 1):
            if abs(x + s * .5) < w / 2: m.beam(T, (x, -d / 2 - 2.45, 2.2), (x + s * .5, -d / 2 - 2.45, 2.72), .07)
        if i < n and abs(x + (w - .2) / n / 2) > 1.5:
            m.box(T, x + (w - .2) / n / 2, -d / 2 - 2.45, 1.3, (w - .2) / n, .06, .08)
            k = int((w - .2) / n / .3)
            for j in range(1, k): m.box(T, x + j * (w - .2) / n / k, -d / 2 - 2.45, .4, .05, .05, .9, -1)
    m.box(T, 0, -d / 2 - 2.45, 2.7, w, .14, .2)
    with m.at(0, 0, .4):
        door(m, 0, -d / 2, 1.3, 2.3, WOOD, T)
        for s in (-1, 1): window(m, s * w * .3, -d / 2, .8, w * .22, 1.5, r.random() < .5, T)
    if floors > 1:
        for i in range(3): window(m, (i - 1) * w * .3, -d / 2, fh + 1.0, 1.0, 1.6, r.random() < .3, T)
    for s in (-1, 1):
        with m.at(rz=s * 90):
            for i in range(2): window(m, (i - .5) * d * .45, -w / 2, 1.4, 1, 1.4, False, T, cross=False)


@model()
def store1(m): storefront(m, 8, 12, 1, M('planks', '#d8c8a8'), '#e0d8c8', 'GENERAL STORE', '#2e4a3a', 0, 1)
@model()
def store2(m): storefront(m, 10, 12, 2, M('planks', '#c89a80'), '#d8d0b8', 'HOTEL', '#5a2018', 1, 2)
@model()
def store3(m): storefront(m, 7, 10, 1, M('planks', '#a8b8c0'), '#e8e8e0', 'FEED & SEED', '#2a3448', 2, 3)
@model()
def store4(m): storefront(m, 9, 11, 2, M('planks', '#e0d0a0'), '#6a4a30', 'MERCANTILE', '#3a2a20', 2, 4)
@model()
def bankFront(m):
    storefront(m, 9, 12, 2, M('brick'), '#d8ccb0', 'BANK OF GIBBONS', '#1e2a24', 1, 5)
@model()
def smithy(m):
    W, D, H = 9, 10, 4
    wall = M('planks', '#a89888')
    m.box(wall, 0, D / 2, -.5, W, .3, H + .5)
    for s in (-1, 1): m.box(wall, s * W / 2, 0, -.5, .3, D, H + .5); m.box(wall, s * (W / 2 - 1.2), -D / 2, -.5, 2.4, .3, H + .5)
    m.box(wall, 0, -D / 2, 3.2, W, .3, 2.6)
    m.gable(M('iron', '#7a7068'), 0, 0, H, W, D, 2.2, .4, .1, end=wall)
    m.box(M('dirt'), 0, 0, -.2, W, D, .25)
    sign(m, 'BLACKSMITH', 0, -D / 2 - .15, 4.0, 6, 1.1, '#2a2420')
    m.torus(IRONM, 0, -D / 2 - .25, 3.6, .25, .05, 14, 4, rx=90, arc=270, a0=-45)


def cityblock(m, w, d, floors, wall, trim, text=None, seed=0, awn='#6a2a24'):
    r = random.Random(seed); fh = 3.6; H = floors * fh + .6; T = M('blocks', trim)
    m.box(wall, 0, 0, -1, w, d, H + 1)
    m.box(T, 0, 0, H - .2, w + .8, d + .8, .5, .05); m.box(T, 0, 0, H - .7, w + .3, d + .3, .3)
    for i in range(int(w / .8)): m.box(T, -w / 2 + .4 + i * .8, -d / 2 - .15, H - .5, .25, .4, .35)
    for s in (-1, 1): m.box(wall, 0, s * (d / 2 - .15), H + .3, w, .3, .6); m.box(wall, s * (w / 2 - .15), 0, H + .3, .3, d - .6, .6)
    m.box(M('gravel', '#8a8680'), 0, 0, H + .3, w - .6, d - .6, .1)
    bays = max(3, round(w / 3))
    for k, (a, fw, fd) in enumerate(((0, w, d), (90, d, w), (270, d, w), (180, w, d))):
        nb = max(2, round(bays * fw / w))
        with m.at(rz=a):
            for f in range(1, floors):
                z = f * fh + .6
                if k == 0: m.box(T, 0, -fd / 2 - .05, z - .1, fw + .1, .2, .2)
                for i in range(nb):
                    x = (i - (nb - 1) / 2) * fw / nb
                    window(m, x, -fd / 2, z + .9, 1.2, 2.0, r.random() < .25, T, arch=(f == floors - 1 and k == 0), cross=k == 0)
            if k == 0:
                for i in range(nb + 1): m.box(T, -fw / 2 + .3 + i * (fw - .6) / nb, -fd / 2 - .15, 0, .6, .4, fh + .5)
                for i in range(nb):
                    x = (i - (nb - 1) / 2) * (fw - .6) / nb; bw = (fw - .6) / nb - .7
                    if i == nb // 2: door(m, x, -fd / 2, 1.6, 2.8, WOOD, T)
                    else:
                        m.box(glow('#a87a48') if r.random() < .6 else WIN, x, -fd / 2 - .02, .7, bw, .1, 2.4)
                        m.box(plain('#2a302c'), x, -fd / 2 - .05, 0, bw, .15, .7); m.box(plain('#2a302c'), x, -fd / 2 - .08, .7, .06, .08, 2.4)
    if text:
        sign(m, text, 0, -d / 2 - .35, fh - .35, w * .7, .8, '#1e2420', '#d8b870')
        m.sheet(sail(awn), lambda u, v: ((u - .5) * (w - 1), -d / 2 - .3 - v * 1.8, fh - .45 - v * .7), 4, 2, two=False, uvr=(0, 0, 6, 2))
        m.sheet(sail(awn), lambda u, v: ((u - .5) * (w - 1), -d / 2 - 2.1, fh - 1.15 - v * .3), 4, 1, two=False)
    m.box(BRICK, w * .3, d * .2, H, 1, 1, 2.5)
    # coping, chimney pots, vents and a water tank break up the roofline
    q = random.Random(seed + 90); R0 = H + .9
    for s in (-1, 1): m.box(T, 0, s * d / 2, R0, w + .2, .4, .15); m.box(T, s * w / 2, 0, R0, .4, d + .2, .15)
    for s in (-1, 1): m.box(T, s * (w / 2 - .4), -d / 2, R0, .9, .9, .9); m.ball(T, s * (w / 2 - .4), -d / 2, R0 + 1.2, .35, sub=1)
    m.box(T, w * .3, d * .2, H + 2.5, 1.2, 1.2, .2)
    for s in (-.25, .25): m.cyl(plain('#8a4a34'), w * .3 + s, d * .2, H + 2.7, .15, .6, .11, 8)
    m.box(BRICK, -w * .3, d * .3, H, 1.6, .9, 3.2); m.box(T, -w * .3, d * .3, H + 3.2, 1.8, 1.1, .2)
    for i in range(3): m.cyl(IRONM, q.uniform(-w * .3, w * .3), q.uniform(-d * .2, d * .3), H + .8, .2, q.uniform(1, 2), n=8)
    if floors < 8:
        if seed % 2:
            tx, ty = -w * .15, 0
            for sx in (-1, 1):
                for sy in (-1, 1): m.beam(IRONM, (tx + sx * 1.1, ty + sy * 1.1, H + .8), (tx + sx * .9, ty + sy * .9, H + 3.5), .12)
            m.cyl(M('planks', '#a08870'), tx, ty, H + 3.5, 1.5, 2.6, 1.4, 14); m.cyl(SLATE, tx, ty, H + 6.1, 1.6, 1, .05, 14)
            for z in (4, 5.4): m.torus(IRONM, tx, ty, H + z, 1.48, .04, 14, 3)
        else:
            m.wall(T, [(-w * .2, 0), (w * .2, 0), (w * .12, 1.2), (0, 1.8), (-w * .12, 1.2)], .5, 0, -d / 2, R0)
        m.rod(IRONM, (w * .4, -d / 2 + .3, R0), (w * .4, -d / 2 + .3, R0 + 5), .05, .03, 5)
        for s in (-1, 1): m.rod(IRONM, (s * (w / 2 + .08), -d / 2 + .5, 0), (s * (w / 2 + .08), -d / 2 + .5, H - .6), .07, n=6)

@model()
def block1(m): cityblock(m, 14, 14, 4, M('brick'), '#d8ccb8', 'IDLE HOUR', 1, '#2e4a3a')
@model()
def block2(m): cityblock(m, 16, 14, 6, M('blocks', '#d0c0a8'), '#e8e0d0', 'CHAPMAN & CO.', 2, '#5a2420')
@model()
def block3(m): cityblock(m, 12, 14, 3, M('brick', '#c8b0a0'), '#c8bca8', 'DRY GOODS', 3, '#7a5a2a')
@model()
def block4(m):
    cityblock(m, 18, 16, 9, M('blocks', '#b8a898'), '#d8d0c0', None, 4)
    m.box(M('blocks', '#b8a898'), 0, 0, 33, 10, 10, 8); m.box(M('roof', '#80a090'), 0, 0, 41, 10.5, 10.5, 5, top=.1)

@model()
def coaster(m):
    """Electric Park after dark: a wooden coaster and a tower strung with bulbs."""
    Wd = plain('#d8d0c0'); B = glow('#ffc070')
    N = 90
    def p(t):
        a = t * 2 * math.pi
        h = 6 + 16 * max(0, math.sin(a * 1.0 + .3)) ** 2 + 6 * math.sin(a * 4) ** 2
        return V((math.cos(a) * 45, math.sin(a) * 16, h))
    P = [p(i / N) for i in range(N + 1)]
    for i in range(N):
        a, b = P[i], P[i + 1]; d = (b - a).normalized(); s = V((-d.y, d.x, 0)).normalized() * 1.2
        for k in (-1, 1):
            m.beam(Wd, a + s * k, b + s * k, .25, .3)
            if i % 2 == 0:
                m.beam(Wd, (a + s * k * 1.6) * V((1, 1, 0)), a + s * k, .2)
                m.ball(B, *(a + s * k + V((0, 0, .5))), .22, sub=1)
        if i % 2 == 0:
            c = P[(i + 2) % N]; m.beam(Wd, a * V((1, 1, 0)), c, .12)
            for z in range(5, int(a.z), 5): m.beam(Wd, (a.x - s.x * 1.4, a.y - s.y * 1.4, z), (a.x + s.x * 1.4, a.y + s.y * 1.4, z), .15)
    # the tower
    for k in range(5):
        r = 6 - k; z = k * 7
        m.cyl(Wd, 0, 0, z, r, 7, r - .6, 8, smooth=False); m.cyl(M('roof'), 0, 0, z + 7, r + .8, 1.5, r - 1, 8, smooth=False)
        for i in range(16):
            a = i / 16 * 6.283; m.ball(B, math.cos(a) * (r + .8), math.sin(a) * (r + .8), z + 7, .25, sub=1)
    m.cyl(M('roof'), 0, 0, 36, 2.5, 10, 0, 8, smooth=False); m.ball(glow('#fff0c0'), 0, 0, 46.5, .8, sub=2)

@model()
def streetcar(m):
    G, C = gloss('#7a2a20'), gloss('#d8c8a0')
    m.box(G, 0, 0, .7, 2.5, 11, 1.1, .15); m.box(C, 0, 0, 1.8, 2.4, 10.8, 1.2, .1)
    for s in (-1, 1):
        for k in range(9): m.box(glow('#c89050') if k % 3 else WIN, s * 1.21, -4.4 + k * 1.1, 2.0, .04, .85, .8)
        m.box(WIN, 0, s * 5.41, 2.0, 1.8, .04, .8)
    m.box(plain('#4a4440'), 0, 0, 3.0, 2.7, 11.4, .25, .1); m.box(plain('#4a4440'), 0, 0, 3.2, 1.5, 9, .35, .1)
    m.box(IRONM, 0, 0, .3, 2, 8, .4)
    for y in (-3.5, -2.3, 2.3, 3.5):
        for s in (-1, 1): m.cyl(IRONM, s * .75 - .05, y, .4, .4, .1, n=12, ry=90)
    m.rod(IRONM, (0, 0, 3.5), (0, 4, 6), .03, n=4)
    m.box(IRONM, 0, 0, 3.55, .6, .6, .2); m.torus(IRONM, 0, 4, 6, .12, .03, 10, 4, ry=90)
    for s in (-1, 1):
        m.box(BRONZE, s * 1.26, 0, 1.75, .03, 10.8, .05); m.box(BRONZE, s * 1.26, 0, .95, .03, 10.6, .04)
        for k in range(8): m.box(glow('#a87840'), s * .76, -3.8 + k * 1.08, 3.3, .03, .7, .15)
        m.box(IRONM, 0, s * 5.6, .6, 2.3, .2, .2); m.cyl(BRONZE, 0, s * 5.5, 1.3, .2, .15, n=12, rx=-s * 90); m.cyl(glow('#ffe0a0'), 0, s * 5.65, 1.3, .16, .02, n=12, rx=-s * 90)
        for e in (-1, 1): m.box(IRONM, e * 1.3, s * 4.9, .45, .3, .8, .05); m.rod(BRONZE, (e * 1.28, s * 5.2, 1), (e * 1.28, s * 5.2, 2.6), .02, n=5)

@model()
def telegraph(m):
    m.cyl(TIMBER, 0, 0, -.5, .16, 9, .11, 8)
    for z in (7.6, 8.2):
        m.box(TIMBER, 0, 0, z, 2.2, .1, .12)
        for s in (-1, 1): m.beam(IRONM, (0, -.06, z - .45), (s * .6, -.06, z), .03, bev=-1)
        for x in (-.9, -.4, .4, .9): m.cyl(gloss('#4a8a7a'), x, 0, z + .12, .04, .12, n=6)
    for k in range(8): m.rod(IRONM, (0, 0, 2.5 + k * .6), ((.3 if k % 2 else -.3), 0, 2.5 + k * .6), .015, n=4)


# ---------------------------------------------------------------- the army
@model()
def barracks(m):
    W, D, H = 7, 24, 6
    wall = M('planks', '#e0d8c0'); T = plain('#e8e4d8')
    m.box(wall, 0, 0, .5, W, D, H)
    for i in range(9):
        for s in (-1, 1): m.box(CONC, s * (W / 2 - .3), -D / 2 + .5 + i * (D - 1) / 8, -.5, .4, .4, 1)
    m.gable(M('slate', '#6a6a60'), 0, 0, H + .5, W, D, 2, .5, .15, end=wall)
    for s in (-1, 1):
        with m.at(rz=s * 90):
            for f in range(2):
                for i in range(8): window(m, -10.5 + i * 3, -W / 2, 1.4 + f * 3, 1, 1.4, (i * 7 + f) % 5 == 0, T)
    with m.at(0, 0, .5): door(m, 0, -D / 2, 1.4, 2.3, WOOD, T)
    window(m, 0, -D / 2, 4.4, 1, 1.4, False, T)
    m.stairs(PLANK, 0, -D / 2 - 1.2, 0, 2, 3, .17, .4)
    for y in (-6, 6): m.cyl(IRONM, 1.5, y, H + 1, .15, 2.5, n=8); m.cyl(IRONM, 1.5, y, H + 3.6, .35, .25, .02, 8)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(T, sx * W / 2, sy * D / 2, .5, .2, .2, H)
    for s in (-1, 1): m.box(T, s * W / 2, 0, 3.5, .1, D, .15)
    with m.at(0, -D / 2, 3.3, rx=15): m.box(M('slate', '#6a6a60'), 0, -.55, 0, 2.6, 1.2, .1)
    for s in (-1, 1): m.beam(T, (s * 1.1, -D / 2, 2.4), (s * 1.1, -D / 2 - 1.0, 3.05), .1)

@model()
def armyTent(m):
    C = M('cloth', '#a89870')
    m.box(C, 0, 0, 0, 4.6, 4.6, 1.3, .05); m.box(C, 0, 0, 1.3, 4.8, 4.8, 2.2, top=.04)
    m.wall(plain('#2a2620'), [(-.6, 0), (.6, 0), (0, 1.9)], .05, 0, -2.32)
    for sx in (-1, 1):
        for sy in (-1, 1): m.rod(plain('#8a7a60'), (sx * 2.3, sy * 2.3, 1.3), (sx * 3.4, sy * 3.4, 0), .015, n=3)
    m.rod(TIMBER, (0, 0, 3.3), (0, 0, 3.9), .04, n=5)
    for a in range(4):
        with m.at(rz=a * 90):
            for x in (-1.1, 1.1): m.rod(plain('#8a7a60'), (x, -2.35, 1.3), (x, -3.2, 0), .012, n=3); m.box(TIMBER, x, -3.2, -.1, .05, .05, .3, -1)

@model()
def revetment(m):
    """A length of trench wall: planking, posts and a parapet of sandbags."""
    r = random.Random(3); L = 6
    m.box(M('mud'), 0, 1.4, -.5, L, 2, 2.6)
    for i in range(20): m.box(M('planks', r.choice(['#c8b8a0', '#b0a088', '#d0c0a8'])), -L / 2 + .15 + i * .3, .12, -.3, .29, .06, 2.4 + r.uniform(-.1, .1), rx=-5)
    for i in range(4): m.box(TIMBER, -L / 2 + .75 + i * 1.5, .02, -.3, .14, .14, 2.6, rx=-5)
    for z in (.7, 1.5): m.box(TIMBER, 0, .08 + z * .087, z, L, .06, .12)
    B = M('cloth', '#a89878')
    for j in range(3):
        for i in range(9):
            m.ball(B, -L / 2 + .35 + i * .67 + (j % 2) * .3, .35 + j * .12 + r.uniform(-.05, .05), 2.15 + j * .22, .4, (1, .6, .35), 1, jit=.1, seed=i + j * 9, rz=r.uniform(-8, 8))
    m.box(PLANK, 0, -.2, -.2, L, .5, .6)

@model()
def dugout(m):
    m.box(M('mud'), 0, 1.5, -.5, 5, 3, 3.2)
    m.box(BLACK, 0, -.02, 0, 1.4, .1, 1.9)
    for s in (-1, 1): m.box(TIMBER, s * .8, -.1, 0, .2, .25, 2.1)
    m.box(TIMBER, 0, -.1, 2.0, 2.2, .3, .25)
    m.sheet(M('cloth', '#6a6048'), lambda u, v: (-.7 + u * .6, -.1 - .04 * math.sin(u * 12), 1.9 - v * 1.8), 8, 3)
    for i in range(8): m.ball(M('cloth', '#a89878'), -2.2 + i * .63, .2, 2.8, .4, (1, .6, .35), 1, jit=.1, seed=i)
    m.ball(glow('#ffb060'), .5, -.15, 1.6, .07, sub=1)

@model()
def crater(m):
    m.lathe(M('mud', '#c8b8a8'), [(1.5, -.3), (2.4, .1), (3.2, .55), (4.2, .3), (5.5, -.1)], n=24, jit=.12, seed=2)
    m.cyl(M('mud', '#706860'), 0, 0, -.05, 2.3, .1, n=20)


# ---------------------------------------------------------------- colonies and homesteads
@model()
def cabin(m):
    """A hill-country log cabin."""
    W, D = 7, 5.5
    for j in range(10):
        z = .15 + j * .28
        for s in (-1, 1):
            m.rod(BARK, (-W / 2 - .3, s * D / 2, z), (W / 2 + .3, s * D / 2, z), .16, n=7)
            m.rod(BARK, (s * W / 2, -D / 2 - .3, z + .14), (s * W / 2, D / 2 + .3, z + .14), .16, n=7)
    m.box(plain('#3a3028'), 0, 0, -.5, W - .2, D - .2, 3.3)
    m.gable(M('planks', '#8a8070'), 0, 0, 2.9, D, W, 2.2, .6, .12, end=PLANK, rz=90)
    m.box(RUBBLE, W / 2 + .5, .5, -.5, 1, 1.6, 6.5, top=(.6, .5))
    door(m, -.8, -D / 2 - .12, 1.1, 2.1, PLANK, TIMBER); window(m, 1.6, -D / 2 - .14, 1.1, .9, .9, True, TIMBER)
    with m.at(0, -D / 2, 2.7, rx=15): m.box(M('planks', '#8a8070'), 0, -1.1, 0, W, 2.3, .08)
    for x in (-3.3, 0, 3.3): m.rod(BARK, (x, -D / 2 - 2, -.3), (x, -D / 2 - 2, 2.2), .09, n=6)
    m.box(PLANK, 0, -D / 2 - 1.1, -.3, W, 2.2, .45)
    m.mark('chim0', W / 2 + .5, .5, 6)
    m.box(RUBBLE, W / 2 + .5, .5, 5.9, .8, 1.0, .2)

@model()
def homestead(m):
    """Adobe walls, a deep porch and a sod roof in Happy Valley."""
    W, D, H = 11, 7, 3.2
    A = M('adobe', '#e0c0a0')
    m.box(A, 0, 0, -.5, W, D, H + .5, .15, seg=2)
    m.box(A, 3, 5, -.5, 5, 4, 3.3, .15)
    m.gable(M('turf', '#a0b080'), 0, 0, H, D, W, 1.6, .6, .3, end=A, rz=90)
    m.box(M('turf', '#a0b080'), 3, 5, 2.8, 5.4, 4.4, .3)
    m.box(RUBBLE, -3.5, 1, 0, 1.2, 1.2, 6)
    door(m, 0, -D / 2, 1.3, 2.3, PLANK, TIMBER)
    for x in (-3.3, 3.3): window(m, x, -D / 2, 1.0, 1.3, 1.2, True, TIMBER, shutters=M('planks', '#6a8a7a'))
    m.box(PLANK, 0, -D / 2 - 1.3, -.3, W, 2.6, .55)
    with m.at(0, -D / 2, 3.0, rx=12): m.box(PLANK, 0, -1.4, 0, W + .4, 3, .1)
    for i in range(5): m.rod(TIMBER, (-5.3 + i * 2.65, -D / 2 - 2.5, 0), (-5.3 + i * 2.65, -D / 2 - 2.5, 2.5), .1, n=7)
    for k in range(10): m.rod(TIMBER, (-5 + k * 1.1, D / 2 - .2, 2.9), (-5 + k * 1.1, D / 2 + .5, 2.9), .09, n=6)
    m.mark('chim0', -3.5, 1, 6)
    m.box(RUBBLE, -3.5, 1, 5.8, 1.4, 1.4, .25)
    for i in range(5):
        for s in (-1, 1):
            x = -5.3 + i * 2.65
            if abs(x + s * .6) < 5.5: m.beam(TIMBER, (x, -D / 2 - 2.5, 1.9), (x + s * .6, -D / 2 - 2.5, 2.45), .08)
    m.box(TIMBER, 0, -D / 2 - 2.5, 2.4, W, .14, .16)

@model()
def windmill(m):
    H = 10
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(TIMBER, (sx * 1.8, sy * 1.8, -.5), (sx * .4, sy * .4, H), .16)
    for k in range(5):
        z0, z1 = k * 2, k * 2 + 2; a, b = 1.73 - k * .27, 1.73 - (k + 1) * .27
        for s in (-1, 1):
            m.beam(TIMBER, (-b, s * b, z1), (b, s * b, z1), .08); m.beam(TIMBER, (s * b, -b, z1), (s * b, b, z1), .08)
            m.beam(TIMBER, (-a, s * a, z0), (b, s * b, z1), .06); m.beam(TIMBER, (s * a, -a, z0), (s * b, b, z1), .06)
    m.box(PLANK, 0, 0, H - .8, 1.8, 1.8, .1); m.box(IRONM, 0, 0, H, .4, 1.0, .5)
    m.beam(TIMBER, (0, .4, H + .25), (0, 3, H + .3), .08); m.side(M('planks', '#c8b8a0'), [(2.2, H - .3), (3.6, H - .6), (3.6, H + 1.2), (2.2, H + .8)], .05)
    m.rod(IRONM, (0, 0, 0), (0, 0, H), .03, n=4)

@model(.3, False)
def sails(m):
    """Windmill wheel, turning about the Y axis."""
    for k in range(16):
        with m.at(ry=k * 22.5):
            m.box(M('planks', '#d8ccb8'), 0, 0, .8, .45, .03, 1.9, rz=30, top=(1.5, 1)); m.rod(TIMBER, (0, .03, 0), (0, .03, 2.6), .025, n=4)
    for r in (1.2, 2.4): m.torus(IRONM, 0, .05, 0, r, .025, 32, 4, rx=90)
    m.cyl(IRONM, 0, .2, 0, .2, .5, .1, 10, rx=90)

@model()
def waterTower(m):
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(TIMBER, (sx * 2.6, sy * 2.6, -.5), (sx * 2, sy * 2, 8), .3)
    for s in (-1, 1): m.beam(TIMBER, (-2.5, s * 2.4, 1), (2.1, s * 2.1, 7), .15); m.beam(TIMBER, (s * 2.4, -2.5, 1), (s * 2.1, 2.1, 7), .15)
    m.cyl(PLANK, 0, 0, 8, 3.2, .2, n=20); m.cyl(M('planks', '#c0a080'), 0, 0, 8.2, 2.8, 4, 2.6, 20)
    for k in range(5): m.torus(IRONM, 0, 0, 8.5 + k * .85, 2.8 - k * .04, .04, 20, 4)
    m.cyl(SLATE, 0, 0, 12.2, 3.1, 1.8, .1, 20); m.rod(IRONM, (0, 0, 13.8), (0, 0, 15), .05, .02, 5)
    m.torus(IRONM, 0, 0, 9.1, 3.15, .03, 20, 3)
    for k in range(12): a = k * .5236; m.rod(IRONM, (math.cos(a) * 3.15, math.sin(a) * 3.15, 8.2), (math.cos(a) * 3.15, math.sin(a) * 3.15, 9.1), .025, n=4)
    for s in (-.25, .25): m.rod(IRONM, (s, -3.0, 0), (s, -3.0, 12.2), .03, n=4)
    for k in range(30): m.rod(IRONM, (-.25, -3.0, .4 + k * .4), (.25, -3.0, .4 + k * .4), .02, n=3)
    m.tube(IRONM, [(0, 0, 8), (0, 0, 4), (.8, 0, 3.4)], .18, 8)

@model()
def habitat(m):
    """A prefabricated colony house."""
    W = M('hull', '#d8d4c8')
    m.loft(W, [[(math.cos(a) * 3.2, y, max(0, math.sin(a) * 3.4) + .3) for a in [i / 16 * math.pi for i in range(17)]] for y in (-5, 5)], 17)
    m.box(CONC, 0, 0, -.5, 7, 10.6, .8)
    for k in range(6): m.tube(M('hull', '#6a7a80'), [(math.cos(a) * 3.25, -5 + k * 2, math.sin(a) * 3.45 + .3) for a in [i / 12 * math.pi for i in range(13)]], .08, 5)
    m.box(M('hull', '#6a7a80'), 0, -5.3, .3, 2, 1, 2.6, .1); m.box(DARK, 0, -5.82, .3, 1.3, .05, 2.2); m.box(glow('#80c0ff'), 0, -5.85, 2.6, 1, .05, .08)
    for s in (-1, 1):
        for k in range(3): m.box(glow('#e0b070') if k != 1 else WIN, s * 3.0, -3 + k * 3, 1.4, .3, 1.4, .7, ry=-s * 20)
    m.box(gloss('#2a3a5a'), 5.5, 0, 1.5, 3, 5, .08, ry=25); m.rod(STEEL, (5.5, 0, 0), (5.5, 0, 1.5), .08)
    m.rod(STEEL, (0, 3, 3.5), (0, 3, 6.5), .04); m.ball(glow('#ff4030'), 0, 3, 6.5, .1, sub=1)
    for z in (5, 5.6): m.rod(STEEL, (-.5, 3, z), (.5, 3, z), .02, n=4)
    m.lathe(W, [(0, 0), (.5, .12), (.8, .35)], 1.2, 1, 4.0, 14, ry=40); m.rod(STEEL, (1.2, 1, 3.3), (1.2, 1, 4.0), .06)
    m.box(M('hull', '#8a949a'), -1.2, -1.5, 3.2, 1, 1.4, .7, .08)
    for k in range(4): m.box(DARK, -1.2, -2.0 + k * .33, 3.9, .8, .12, .03)
    for y in (-3.6, 3.6): m.cyl(M('hull', '#b0a898'), 4.1, y, 0, .45, 2.2, n=14); m.torus(STEEL, 4.1, y, 1.2, .46, .03, 14, 3)
    for k in range(1, 5): m.box(STEEL, 5.5, -2.5 + k, 1.55, 3.02, .04, .02, ry=25)

@model()
def lodge(m):
    """Boondock's meeting hall: timber and glass under a sweeping roof."""
    W, D = 16, 10
    m.box(BLOCKS, 0, 0, -.5, W + 2, D + 2, 1)
    m.box(M('planks', '#d8b890'), 0, 1, .5, W, D - 2, 4)
    for i in range(8):
        x = -7 + i * 2; m.box(glow('#d8a060') if i % 3 else WIN, x, -D / 2 + 1.95, .8, 1.6, .1, 3.2); m.box(TIMBER, x - 1, -D / 2 + 1.9, .5, .2, .3, 4)
    m.sheet(M('roof', '#8a9a90'), lambda u, v: ((u - .5) * (W + 4), (v - .5) * (D + 4), 4.6 + 3.5 * (1 - abs(v - .5) * 2) ** 1.5 + 1.2 * (abs(u - .5) * 2) ** 2), 16, 12, uvr=(0, 0, 6, 5))
    for s in (-1, 1): m.side(M('planks', '#d8b890'), [(-3, 4.5), (5, 4.5), (5, 5.2), (0, 8.6), (-3, 6.2)], .3, s * (W / 2 - .2))
    m.box(M('planks', '#d8b890'), 0, 1, 4.5, W - .4, D - 2, 1.5)
    for i in range(5): m.rod(TIMBER, (-8 + i * 4, -D / 2 - 1, .5), (-8 + i * 4, -D / 2 - 1, 5.3), .18, n=8)
    m.stairs(BLOCKS, 0, -D / 2 - 2, 0, 5, 3, .17, .35)
    door(m, 0, -D / 2 + 1.9, 1.8, 3, WOOD, TIMBER)

@model()
def villa(m):
    """One wing of the house at Boondock, after Pompeii: a colonnade before painted walls."""
    W, D, H = 24, 6, 4.2
    wall = M('plaster', '#e8d8c0'); red = M('plaster', '#c86a50')
    m.box(MARBLE, 0, -1.5, -.5, W, D + 3, .8)
    m.box(wall, 0, 0, .3, W, D, H); m.box(red, 0, -D / 2 - .02, .3, W, .06, 1.3)
    for i in range(6):
        x = -10 + i * 4
        if i % 2: door(m, x, -D / 2, 1.8, 3, WOOD, MARBLE)
        else:
            m.box(M('plaster', '#d8b060'), x, -D / 2 - .03, 1.9, 2.4, .05, 1.8)
            m.sheet(M('canvas', (.2 * i, .5, .5)), lambda u, v, x=x: (x + (u - .5) * 2, -D / 2 - .07, 2.1 + v * 1.4), 1, 1, two=False)
    for i in range(9):
        x = -12 + i * 3
        m.lathe(MARBLE, [(.35, .3), (.35, .5), (.26, .6), (.22, H), (.36, H + .2), (.36, H + .3)], x, -D / 2 - 2.6, n=14)
    m.box(MARBLE, 0, -D / 2 - 2.6, H + .3, W + .8, .7, .5)
    m.gable(ROOF, 0, -1.4, H + .8, D + 3.2, W, 1.8, .5, .2, end=wall, rz=90)
    m.box(wall, 0, 0, H + .3, W, D, .5)
    m.box(MARBLE, 0, -D / 2 - 2.6, H + .7, W + 1.1, .95, .12)
    for i in range(40): m.box(MARBLE, -11.7 + i * .6, -D / 2 - 3.0, H + .55, .2, .15, .15, -1)
    for s in (-1, 0, 1): m.lathe(MARBLE, [(.3, 0), (.15, .3), (.3, .6), (0, 1.1)], s * 12, -D / 2 - 2.9 if s else -1.4, H + .8 if s else H + 2.7, 10)

@model()
def gardenWall(m):
    m.box(M('plaster', '#e0d0b8'), 0, 0, -.3, 8, .5, 2.5); m.box(ROOF, 0, 0, 2.2, 8.2, .8, .25, top=(1, .3))
    r = random.Random(2)
    for i in range(16):
        c = V((r.uniform(-4, 4), -.35, r.uniform(.8, 2.6))); m.card(M('leaf'), c, V((.7, 0, 0)), V((0, -.1, .7)), LEAF['small'], c + V((0, 1, -.3)))
    for i in range(20): m.ball(plain(r.choice(['#c83a6a', '#e8e0f0', '#e8a030'])), r.uniform(-4, 4), -.6, r.uniform(1, 2.6), .08, sub=1)

@model()
def flowers(m):
    r = random.Random(7)
    m.box(BLOCKS, 0, 0, -.1, 3, 1.2, .4, .04); m.box(M('dirt'), 0, 0, .3, 2.8, 1, .02)
    for i in range(10): canopy(m, (r.uniform(-1.2, 1.2), r.uniform(-.3, .3), .5), .3, 2, 'small', r, .35)
    for i in range(40): m.ball(plain(r.choice(['#d83a4a', '#f0c030', '#f0f0f0', '#a050c0', '#f07a30'])), r.uniform(-1.3, 1.3), r.uniform(-.45, .45), r.uniform(.6, .9), .06, (1, 1, .6), 1)

@model()
def roofCottage(m):
    W, D, H = 9, 7, 3.2
    wall = M('plaster', '#f0e8d8')
    m.box(wall, 0, 0, -.3, W, D, H + .3, .1)
    m.box(M('planks', '#c8a080'), 0, -.8, H, W + 1.6, D + 3, .3, .05); m.box(M('turf', '#90b070'), 0, -.8, H + .3, W + 1.2, D + 2.6, .2, .08)
    for x in (-2.6, 2.6): m.box(glow('#d8a868'), x, -D / 2 - .02, .4, 2.6, .1, 2.4); [m.box(WOOD, x + k * .87 - .43, -D / 2 - .08, .4, .06, .1, 2.4) for k in (0, 1)]
    door(m, 0, -D / 2, 1.3, 2.4, WOOD, WOOD)
    m.box(DECK, 0, -D / 2 - 1.2, -.2, W + 1, 2.4, .35)
    for x in (-4.8, 4.8): m.box(WOOD, x, -D / 2 - 2.2, 0, .18, .18, H)
    m.cyl(STEEL, 3, 1.5, H + .4, .15, 1.2, n=10); m.cyl(STEEL, 3, 1.5, H + 1.7, .3, .15, .03, 10)

@model()
def parapet(m):
    m.box(M('concrete', '#d8d0c8'), 0, 0, -.5, 10, .6, 1.5, .05); m.box(CHROME, 0, 0, 1.0, 10, .7, .06)
    m.rod(CHROME, (-5, 0, 1.45), (5, 0, 1.45), .03, n=6)
    for i in range(5): m.rod(CHROME, (-4 + i * 2, 0, 1.05), (-4 + i * 2, 0, 1.45), .02, n=5); m.box(M('concrete', '#c0b8b0'), -4 + i * 2, 0, -.5, .3, .7, 1.5)

@model()
def minaret(m):
    A = M('adobe', '#f0d8b0')
    m.cyl(A, 0, 0, -1, 3, 20, 2.4, 12); m.cyl(MARBLE, 0, 0, 19, 3.6, .6, n=16); m.cyl(A, 0, 0, 19.6, 2, 6, 1.8, 12)
    m.lathe(gloss('#2a6a8a'), [(2.2, 25.6), (2.8, 27.5), (2.2, 29.5), (.8, 31.5), (0, 34)], n=20)
    for k in range(12): a = k / 12 * 6.283; m.rod(MARBLE, (math.cos(a) * 3.4, math.sin(a) * 3.4, 19.6), (math.cos(a) * 3.4, math.sin(a) * 3.4, 20.6), .08, n=4)
    m.torus(MARBLE, 0, 0, 20.6, 3.4, .1, 24, 4)
    for k in range(6):
        with m.at(rz=k * 60): m.box(glow('#d89a50'), 0, -2.75, 8 + (k % 2) * 5, .5, .3, 1.6)

@model()
def souk(m):
    """A market house with an arcaded front."""
    A = M('adobe', '#e8c8a0'); W, D = 12, 8
    m.box(A, 0, 1, -1, W, D - 2, 8)
    m.box(A, 0, 0, 7, W + .3, D + .3, .5)
    for i in range(4): m.arch(A, -4.5 + i * 3, -D / 2 + .3, 0, 2.4, 2.2, .6, .6, 8, fill=4.2)
    m.box(A, 0, -D / 2 + 1, 4.2, W, 2, 2.8)
    for i in range(4):
        window(m, -4.5 + i * 3, -D / 2, 4.8, 1, 1.6, i % 2 == 0, MARBLE, arch=True, cross=False)
        m.box(glow('#a86a30') if i % 2 else plain('#2a1a10'), -4.5 + i * 3, -D / 2 + 1.95, 0, 1.6, .1, 2.6)
    m.lathe(gloss('#b08a40'), [(2.5, 7.5), (2.4, 8.8), (1.5, 10), (0, 10.8)], 2, 1, n=20)
    m.rod(GOLD, (2, 1, 10.6), (2, 1, 12), .06, .02, 6); m.ball(GOLD, 2, 1, 11.2, .18, sub=1)
    # merlons along the parapet, beam ends and a rooftop shade
    for i in range(12):
        for s in (-1, 1): m.box(A, -5.5 + i, s * (D / 2 - .05), 7.5, .55, .35, .6, top=(.5, .8))
    for i in range(7):
        for s in (-1, 1): m.box(A, s * (W / 2 - .05), -3 + i, 7.5, .35, .55, .6, top=(.8, .5))
    for i in range(14): m.rod(TIMBER, (-5.6 + i * .86, -D / 2 + .1, 4.35), (-5.6 + i * .86, -D / 2 - .2, 4.35), .07, n=5)
    for sx in (-1, 1):
        for sy in (-1, 1): m.rod(TIMBER, (-3.5 + sx * 1.4, sy * 1.4, 7.5), (-3.5 + sx * 1.4, sy * 1.4, 9.6), .06, n=5)
    m.sheet(sail('#a84a30'), lambda u, v: (-5 + u * 3, -1.5 + v * 3, 9.6 - .25 * math.sin(u * 3.14) * math.sin(v * 3.14)), 6, 6, two=False, uvr=(0, 0, 3, 3))

@model()
def diner(m):
    """A boomtown lunchroom on Landfall."""
    W = M('hull', '#c8ccd0')
    m.box(W, 0, 0, 0, 12, 5, 3.4, .6, seg=3); m.box(M('hull', '#b83a2a'), 0, 0, 1.0, 12.05, 5.05, .4, .15)
    for i in range(7):
        if i != 3: m.box(glow('#e8c080'), -4.8 + i * 1.6, -2.52, 1.6, 1.3, .06, 1.1)
    m.box(DARK, 0, -2.53, .1, 1.2, .06, 2.4)
    m.box(DARK, 0, -1, 3.4, 6, .3, 1.5, .1); letters(m, 'EAT', 0, -1.2, 3.65, 1.4, glow('#ff6040'), .05)
    m.box(CONC, 0, -3, -.3, 13, 1.5, .45)
    for x in (-2.5, 2.5): m.rod(STEEL, (x, -1, 3.2), (x, -1, 3.5), .08); m.beam(STEEL, (x, -1, 4.6), (x, .5, 3.3), .06)
    for x in (-4.5, 4.2): m.cyl(STEEL, x, 1, 3.2, .3, 1.2, n=12); m.cyl(STEEL, x, 1, 4.5, .5, .3, .05, 12)
    for z in (.5, 2.9): m.box(CHROME, 0, -2.52, z, 11, .06, .06)
    for i in range(7):
        if i != 3: m.box(CHROME, -4.8 + i * 1.6, -2.54, 1.52, 1.45, .1, .08); m.box(CHROME, -4.8 + i * 1.6, -2.56, 1.6, .05, .04, 1.1)
    with m.at(0, -2.5, 2.85, rx=18): m.box(M('hull', '#b83a2a'), 0, -.45, 0, 2.2, 1.0, .08)

@model()
def exchange(m):
    """Torheim's trading hall, steep-roofed against the snow."""
    W, D = 14, 10
    m.box(RUBBLE, 0, 0, -1, W, D, 5); m.box(M('planks', '#8a6a58'), 0, 0, 4, W, D, 3)
    m.gable(SLATE, 0, 0, 7, W, D, 8, 1, .3, end=M('planks', '#8a6a58'))
    for i in range(5):
        x = -5.6 + i * 2.8
        if i != 2: window(m, x, -D / 2, 1.2, 1.2, 2, True, TIMBER)
        window(m, x, -D / 2, 4.6, 1.1, 1.6, i % 2 == 0, TIMBER)
    door(m, 0, -D / 2, 2.2, 3, WOOD, TIMBER)
    sign(m, 'EXCHANGE', 0, -D / 2 - .1, 7.4, 6, 1.2, '#1e2a3a', '#e8c070')
    for s in (-1, 1):
        m.box(RUBBLE, s * 5, 2, 6, 1.2, 1.2, 7); m.box(ASHLAR, s * 5, 2, 12.7, 1.5, 1.5, .3)
        for sx in (-1, 1): m.box(ASHLAR, s * W / 2, sx * D / 2, -1, .7, .7, 5)
        m.beam(TIMBER, (s * .9, -D / 2 - 1, 14.2), (-s * .9, -D / 2 - 1, 16.6), .25)
        for k in range(4): m.box(TIMBER, s * (W / 2 + .05), -3.6 + k * 2.4, 4, .15, .25, 3)
    m.mark('chim0', 5, 2, 13)

@model()
def carrier(m):
    """An early flat-top, seen from the air."""
    G = M('hull', '#6a7078')
    m.loft(G, [(-120, 2, 8, 6, 3), (-90, 12, 9, 6, 4), (0, 15, 9, 6, 5), (100, 14, 9, 6, 5), (115, 10, 8, 7, 4)], 16)
    m.box(M('planks', '#c8b090', 4), 0, 0, 16, 28, 240, 1.5)
    for k in range(20): m.box(plain('#e8e8e0'), 0, -110 + k * 11.5, 17.5, .8, 6, .05)
    m.box(G, 13, -20, 17.5, 6, 30, 12); m.cyl(G, 13, -12, 29, 3, 10, n=12); m.rod(G, (13, -28, 29), (13, -28, 45), .4)

@model()
def lighthouse(m):
    for k in range(5): m.cyl(plain('#e8e4dc' if k % 2 == 0 else '#a82a20'), 0, 0, k * 5, 4 - k * .4, 5, 3.6 - k * .4, 16)
    m.cyl(IRONM, 0, 0, 25, 3, .5, n=16); m.cyl(glow('#ffe0a0'), 0, 0, 25.5, 1.6, 3, n=12); m.cyl(IRONM, 0, 0, 28.5, 2, 2.5, 0, 16)
