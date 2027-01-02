"""The old sewers: a vaulted junction cavern around the origin with tunnels along Z.
blender -b --python tests/the-matrix/finale/art/sewer.py"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('sewer', 64)
U = 1 / 28
k.tex('wall', 'cavern', U, box=True)
k.tex('pier', 'cavern', U, tint='#d8cfc4', box=True)
k.tex('dark', 'cavern', U, tint='#6a6a6e', box=True)
k.tex('void', 'cavern', U, tint='#1c1e22', box=True)
k.tex('rock', 'rock', 1 / 16, box=True)
k.col('iron', '#2a2c2e', 'dull'); k.col('rust', '#4a3226', 'dull'); k.col('cable', '#121314', 'dull')
k.glow('lamp', '#ffb070', 4); k.glow('cold', '#7fb0ff', 3)
k.surf_m = 5; k.bev = 0.25; k.bev_min = 0.9

WATER = -20
RX, RZ, TOP = 78, 92, 62   # cavern half extents
TR, TY = 34, 8             # tunnel radius and axis height


def shade(v, n):
    y = v[:, 1]
    s = 0.45 + 0.55 * np.clip((y - WATER) / 30, 0, 1)
    s *= 1 - 0.45 * np.clip((y - 30) / 35, 0, 1)
    s *= 0.8 + 0.25 * noise3(v * 0.05, 3)
    s *= np.where(n[:, 1] < -0.5, 0.75, 1)
    return s


k.shade = shade


def ell(a, r=1.0): return np.array([math.sin(a) * RX * r, math.cos(a) * RZ * r])


def arch_outline(w, h, n=10):
    r = w / 2; return [(-r, 0), (r, 0)] + [(r * math.cos(t), h - r + r * math.sin(t)) for t in np.linspace(0, math.pi, n)]


def arch_frame(w, h, t, d, n=10):
    """Inverted-U frame in XY standing on y=0."""
    r = w / 2; o = [(-r - t, 0)] + [((r + t) * math.cos(a), h - r + (r + t) * math.sin(a)) for a in np.linspace(math.pi, 0, n)] + [(r + t, 0), (r, 0)]
    o += [(r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, math.pi, n)] + [(-r, 0)]
    return o


# ---------------------------------------------------------------- cavern wall bays
NB = 28
spouts = []
for i in range(NB):
    a0, a1 = (i - 0.5) * TAU / NB, (i + 0.5) * TAU / NB; am = (a0 + a1) / 2
    p0, p1, pm = ell(a0), ell(a1), ell(am)
    if abs(pm[0]) < TR + 4: continue   # tunnel mouths
    W = np.linalg.norm(p1 - p0); yaw = math.atan2(-pm[0], -pm[1])
    with k.at(pm[0], 0, pm[1], yaw):   # +Z faces the centre
        # back wall
        k.span('wall', -W / 2 - 1, WATER - 5, -14, W / 2 + 1, 40, -12, skip='z')
        # lower arcade
        aw, ah = W * 0.62, 30
        k.ext('void', arch_outline(aw, ah), 0.5, (0, WATER - 2, -11.7))
        k.ext('pier', arch_frame(aw, ah, 2.2, 4), 4, (0, WATER - 2, -10))
        k.ext('dark', arch_frame(aw - 3, ah - 1.5, 1.2, 2), 2, (0, WATER - 2, -11))
        # fill between frame and piers
        side = (W - aw) / 2 - 2.2
        for s in (1, -1): k.span('wall', s * (aw / 2 + 2.2), WATER - 5, -12, s * (W / 2 + 0.5), 40, -8.5, skip='z')
        r = aw / 2 + 2.2; spring = WATER - 2 + ah - aw / 2
        spand = [(r * math.cos(t), spring + r * math.sin(t)) for t in np.linspace(0, math.pi, 10)] + [(-r, 40), (r, 40)]
        k.ext('wall', spand, 3.5, (0, 0, -10.25))
        # cornice and upper gallery
        k.span('pier', -W / 2 - 0.5, 12, -9, W / 2 + 0.5, 14.5, -5.5, 0.4)
        k.span('dark', -W / 2 - 0.5, 10.8, -9, W / 2 + 0.5, 12, -7)
        kind = (i * 7) % 5
        if kind < 2:
            for j in (-1, 1):
                x = j * W * 0.2
                k.ext('void', arch_outline(W * 0.24, 15, 7), 0.4, (x, 17, -8.4))
                k.ext('pier', arch_frame(W * 0.24, 15, 1.2, 1.5, 7), 1.5, (x, 17, -8))
        elif kind == 2:
            k.lathe('pier', [(7, 0), (7, 3), (5.5, 3.5), (5.5, 0)], (0, 25, -8.6), n=20, axis=(0, 0, 1)); k.cyl('void', (0, 25, -8.6), (0, 25, -8.3), 5.6, n=20)
        else:
            for j in range(4): k.span('dark', -W * 0.35 + j * W * 0.22, 15, -9, -W * 0.35 + j * W * 0.22 + 1.5, 34, -7)
        k.span('pier', -W / 2 - 0.5, 34, -9, W / 2 + 0.5, 37, -5, 0.4)
        # great pier on the bay edge
        px = W / 2
        k.span('pier', px - 3.2, WATER - 5, -12, px + 3.2, 40, -3, 0.5, skip='z')
        k.span('dark', px - 4, WATER - 5, -12, px + 4, WATER + 6, -1.8, 0.5, skip='z')
        k.span('pier', px - 3.8, 30, -12, px + 3.8, 33, -2.2, 0.4, skip='z')
        k.cyl('pier', (px, WATER + 6, -3), (px, 30, -3), 1.8, n=10, caps=False)
        # outfall pipe
        if i % 3 == 0:
            k.lathe('dark', [(5.5, 0), (5.5, 9), (6.2, 9), (6.2, 10.5), (4.6, 10.5), (4.6, 2), (0, 2)], (0, 2, -12), n=16, axis=(0, 0, 1))
            k.cyl('void', (0, 2, -9.9), (0, 2, -9.8), 4.5, n=16)
            k.mark(f'spout{i}', (0, -2.4, -1.5)); spouts.append(k.marks[f'spout{i}'])
        elif i % 3 == 1:
            for j in range(-3, 4): k.span('iron', j * aw / 8 - 0.3, WATER, -10.5, j * aw / 8 + 0.3, spring + 2, -10)
            k.span('rust', -aw / 2, 0, -10.8, aw / 2, 1, -9.8)
        # catwalk and lamps
        if kind in (1, 3):
            k.span('iron', -W / 2, 14.5, -5.5, W / 2, 15, -2.5)
            k.span('rust', -W / 2, 16.8, -2.7, W / 2, 17.1, -2.5)
            for j in range(5): k.span('iron', -W / 2 + j * W / 5, 15, -2.7, -W / 2 + j * W / 5 + 0.25, 17, -2.5)
        if i % 5 == 0: k.box('lamp', (px, 22, -1.1), (0.8, 1.4, 0.5))
        # vertical pipes
        if i % 4 == 2:
            for j in range(3): k.cyl('rust' if j % 2 else 'iron', (px - 5 - j * 1.6, WATER - 2, -6.5), (px - 5 - j * 1.6, 40, -6.5), 0.6, n=8, caps=False)

# ---------------------------------------------------------------- vault
def vault(a, u):
    """u 0 at the springing (y=37) to 1 at the crown."""
    r = math.cos(u * math.pi / 2) * 0.92 + 0.08 * (1 - u)
    e = ell(a, r * 0.95); return np.array([e[0], 36 + (TOP - 36) * math.sin(u * math.pi / 2), e[1]])


A = np.linspace(0, TAU, 56, endpoint=False); Us = np.linspace(0, 1, 10)
G = np.array([[vault(a, u) for a in A] for u in Us])
# unrolled in whole repeats around the vault
du = np.linspace(0, 18 / U, 57); dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))]
UV = np.stack(np.meshgrid(du, dv), -1)
g = grid(G, closed=True, uv=UV)
if g.n[:, 1].mean() > 0: g = grid(G, closed=True, flip=True, uv=UV)
k.add('wall', g, world_uv=False)
for i in range(NB):
    a = (i + 0.5) * TAU / NB
    pts = [vault(a, u) - np.array([0, 1.2, 0]) for u in np.linspace(0, 0.8, 9)]
    k.tube('pier', pts, 1.6, n=6, hard=40)
for u in (0.35, 0.65, 0.8):
    k.tube('dark', [vault(a, u) - np.array([0, 1, 0]) for a in np.linspace(0, TAU, 57)], 1.3, n=6, caps=False)
# hanging shafts
for (x, z, r) in ((0, 0, 14), (38, 30, 8), (-40, -25, 9), (-35, 40, 7), (40, -38, 8)):
    u = math.acos(min(1, math.hypot(x / RX, z / RZ) / 0.95)) / (math.pi / 2); y = 36 + (TOP - 36) * math.sin(u * math.pi / 2)
    k.lathe('pier', [(r + 3, y + 4), (r + 2.5, y - 6), (r + 1.5, y - 8), (r, y - 8), (r, y + 30)][::-1], (x, 0, z), n=24)
    k.lathe('void', [(r, y + 30), (0, y + 30)], (x, 0, z), n=24)
k.mark('shaft', (0, TOP, 0))

# ---------------------------------------------------------------- tunnel portals and tunnels
def portal(s):
    z = s * (RZ - 8)
    with k.at(0, 0, z, 0 if s < 0 else math.pi):
        # face wall with round opening
        n = 32; outer = []; 
        ring_in = [(TR * math.cos(t), TY + TR * math.sin(t)) for t in np.linspace(0, TAU, n, endpoint=False)]
        ring_out = [(max(-60, min(60, 90 * math.cos(t))), max(WATER - 6, min(58, TY + 90 * math.sin(t)))) for t in np.linspace(0, TAU, n, endpoint=False)]
        P = np.array([[(x, y, 0) for x, y in ring_out], [(x, y, 0) for x, y in ring_in]])
        g = grid(P, closed=True, hard=20)
        if g.n[:, 2].mean() < 0: g = grid(P, closed=True, hard=20, flip=True)
        k.add('wall', g)
        for j, (r0, r1, d) in enumerate(((TR, TR + 3, 3), (TR + 3, TR + 7, 1.5))):
            k.lathe('pier', [(r1, -1), (r1, d), (r0, d), (r0, -6)], (0, TY, 0), n=40, axis=(0, 0, 1))
        for t in np.linspace(0.1, math.pi - 0.1, 13):
            k.box('dark', ((TR + 5) * math.cos(t), TY + (TR + 5) * math.sin(t), 2), (3, 6, 3), 0.3, roll=t - math.pi / 2)
        for sx in (1, -1):
            k.span('pier', sx * (TR + 8), WATER - 5, -4, sx * (TR + 16), 50, 5, 0.6)
            k.box('cold', (sx * (TR + 12), 20, 5.2), (1.2, 3, 0.5))


portal(1); portal(-1)

SEG = 40
with k.proto('seg'):
    # tunnel segment along +Z from 0 to SEG, axis at origin
    n = 28; th = np.linspace(-0.35 * math.pi, 1.35 * math.pi, n)
    zs = np.linspace(0, SEG, 6)
    G = np.array([[(TR * math.cos(t) * (1 + 0.03 * math.sin(t * 5 + z * TAU / SEG)), TR * math.sin(t), z) for t in th] for z in zs])
    # u runs along the tunnel in whole repeats, v around it
    UV = np.stack(np.meshgrid(th * TR, zs / SEG * 2 / U, indexing='ij'), -1)[..., ::-1]
    g = grid(G, flip=True, uv=UV)
    k.add('wall', g, world_uv=False)
    for z in (4, 24):
        k.lathe('pier', [(TR + 1, z - 2), (TR - 2.2, z - 1.2), (TR - 2.2, z + 1.2), (TR + 1, z + 2)], n=28, axis=(0, 0, 1))
    for t in (0.05, 0.16, math.pi - 0.1):
        r = TR - 3
        k.cyl('rust' if t > 1 else 'iron', (r * math.cos(t), r * math.sin(t), 0), (r * math.cos(t), r * math.sin(t), SEG), 1.1 if t < 1 else 0.7, n=8, caps=False)
    for sx in (1, -1):
        k.span('dark', sx * (TR - 12), WATER - TY - 3, 0, sx * (TR + 2), WATER - TY + 3, SEG, skip='y')
        k.box('lamp', (sx * (TR - 2.6), 6, 14), (0.6, 1.2, 2))
    k.tube('cable', sag((-27, 14, 4), (-27, 14, 24), 3, 8), 0.25, n=4, caps=False)
    k.tube('cable', sag((28, 12, 24), (28, 12, 40), 2.5, 6), 0.2, n=3, caps=False)
    for z in (12, 32):
        for t in (0.05, 0.16): k.cyl('iron', ((TR - 3) * math.cos(t), (TR - 3) * math.sin(t), z), ((TR - 3) * math.cos(t), (TR - 3) * math.sin(t), z + .8), 1.45, n=8, caps=False)
    for sx in (1, -1):
        # walkway rail and a side outfall
        k.span('rust', sx * (TR - 11.8), WATER - TY + 5, 0, sx * (TR - 11.5), WATER - TY + 5.3, SEG, -1, skip='zZ')
        for z in range(0, SEG, 8): k.span('iron', sx * (TR - 11.8), WATER - TY + 3, z, sx * (TR - 11.5), WATER - TY + 5, z + .3, -1, skip='yY')
        k.lathe('dark', [(4.5, 0), (4.5, 5), (5, 5), (5, 6), (3.6, 6), (3.6, 3)], (sx * (TR + 2), -8, 14 if sx > 0 else 34), 10, axis=(-sx, 0, 0))
        k.cyl('void', (sx * (TR - 1.2), -8, 14 if sx > 0 else 34), (sx * (TR - 1.3), -8, 14 if sx > 0 else 34), 3.7, n=10)
for i in range(10):
    k.inst('seg', 0, TY, RZ - 12 + i * SEG)
    k.inst('seg', 0, TY, -(RZ - 12) - i * SEG, yaw=math.pi)
for s in (1, -1):
    k.cyl('void', (0, TY, s * 470), (0, TY, s * 471), TR + 2, n=20)

# ---------------------------------------------------------------- rubble islands, hanging cables, broken columns
def crag(seed):
    g = g_ball(1, 16, 9); v = g.v
    d = noise3(v * 1.3, seed) * 0.35 + np.abs(noise3(v * 3.1, seed + 2)) * 0.3 + noise3(v * 7, seed + 4) * 0.08
    v = v * (1 + d)[:, None]; v[:, 1] = np.maximum(v[:, 1], -0.3)
    return flat(v, g.f)


with k.proto('rock'):
    k.add('rock', crag(5), S(1, 0.55, 1))
with k.proto('rock2'):
    k.add('rock', crag(9), S(1, 0.7, 0.8))
for i in range(30):
    a = k.r(0, TAU); r = k.r(0.62, 0.85); e = ell(a, r)
    if abs(e[0]) < 26: continue
    s = k.r(4, 12); k.inst(k.rnd.choice(['rock', 'rock2']), e[0], WATER - s * 0.2, e[1], yaw=k.r(0, 6), s=s)
for (x, z, h) in ((52, 22, 26), (-54, -18, 34), (-50, 30, 14), (55, -30, 20)):
    k.cyl('pier', (x, WATER - 3, z), (x, WATER + h, z), 5, 4.4, n=12)
    k.cyl('dark', (x, WATER - 3, z), (x, WATER + 4, z), 6.5, 6, n=12)
    k.inst('rock2', x, WATER + h, z, s=4.5)
    for j in range(5): k.cyl('rust', (x + k.r(-3, 3), WATER + h, z + k.r(-3, 3)), (x + k.r(-4, 4), WATER + h + k.r(3, 7), z + k.r(-4, 4)), 0.2, n=4)
for i in range(5):
    a, b = k.r(0, TAU), k.r(0, TAU)
    p, q = vault(a, k.r(0.05, 0.3)), vault(a + k.r(0.6, 1.6), k.r(0.05, 0.3))
    k.tube('cable', sag(p, q, k.r(6, 14), 14), 0.3, n=4, caps=False)
for i in range(8):
    p = vault(k.r(0, TAU), k.r(0.1, 0.5))
    if math.hypot(p[0], p[2]) < 30: continue
    L = k.r(8, 20); k.tube('cable', [p, p + (0.5, -L / 2, 0.3), p + (0.2, -L, 0.8)], 0.22, n=4, caps=False)

# landing shoal used by the `landed` variant
with k.part('shoal'):
    for i in range(12):
        a = i * 2.4; r = 4 + i * 1.3; s = k.r(7, 12)
        k.add('rock', crag(i), T(math.cos(a) * r * 0.7, WATER - 1.2, math.sin(a) * r * 1.3) @ R(a) @ S(s, 3.0, s))

# later additions: ledges, keystones, pipe collars, hanging gantries and debris
with k.own(65), k.sharp():
    for i in range(NB):
        a0, a1 = (i - 0.5) * TAU / NB, (i + 0.5) * TAU / NB; am = (a0 + a1) / 2
        p0, p1, pm = ell(a0), ell(a1), ell(am)
        if abs(pm[0]) < TR + 4: continue
        W = np.linalg.norm(p1 - p0); yaw = math.atan2(-pm[0], -pm[1]); aw, ah = W * 0.62, 30; kind = (i * 7) % 5
        with k.at(pm[0], 0, pm[1], yaw):
            px = W / 2
            if i % 3: k.ext('dark', [(-1.4, 0), (1.4, 0), (2.0, 4.5), (-2.0, 4.5)], 5, (0, WATER - 2 + ah - .8, -9.6), b=-1)
            for j in range(5): x = -W / 2 + (j + .5) * W / 5; k.span('dark', x - .7, 9.2, -8.6, x + .7, 10.8, -6.6, -1, skip='zY')
            k.span('dark', -W / 2, 32.8, -8.6, W / 2, 34, -6.8, -1, skip='zxXY')
            for y in (-4, 8, 20): k.cyl('dark', (px, y, -3), (px, y + 1, -3), 2.2, n=10, caps=False)
            if i % 4 == 2:
                for y in (-8, 4, 22, 32):
                    k.span('iron', px - 9.2, y, -8.5, px - 4.2, y + .6, -5.7, -1, skip='z')
            if i % 3 == 0:
                for z in (-8, -5): k.lathe('iron', [(5.9, 0), (5.9, .8)], (0, 2, z), 16, axis=(0, 0, 1))
                k.span('dark', -1.5, WATER - 3, -8, 1.5, -3, -5, -1, skip='yY')
            elif i % 3 == 2:
                k.span('rust', -aw / 2, -6, -10.8, aw / 2, -5.2, -10, -1, skip='zxX')
                for j in range(-2, 3): k.span('iron', j * aw / 6 - .25, WATER, -10.6, j * aw / 6 + .25, 6, -10.2, -1, skip='zyY')
            if kind in (1, 3):
                for j in range(4): x = -W / 2 + (j + .5) * W / 4; k.beam('iron', (x, 11, -6), (x, 14.5, -2.8), .3)
                k.span('rust', -W / 2, 15.9, -2.65, W / 2, 16.05, -2.55, -1, skip='xX')
            if kind >= 3:
                k.tube('cable', sag((-W / 2, 28, -2), (W / 2, 26, -2), 4, 8), .2, n=3, caps=False)
    # gantries slung under the vault
    for a in (0.9, 2.3, 4.0, 5.4):
        p = vault(a, .3); L = k.r(10, 16); q = p - (0, L, 0)
        with k.at(*q, a):
            k.box('iron', (0, 0, 0), (9, .5, 3), -1)
            for x in (-4, 4):
                for z in (-1.2, 1.2): k.cyl('cable', (x, 0, z), (x, L + 2, z), .12, n=3, caps=False)
                k.box('rust', (x, 1, 0), (.2, 2, 3), -1, skip='y')
            for z in (-1.4, 1.4): k.box('rust', (0, 2, z), (9, .2, .2), -1)
            k.box('rust', (1.5, 1.2, 0), (2.5, 2, 2), -1, skip='y')
            k.tube('cable', [(0, 0, 0), (.3, -5, .2), (0, -9, 0)], .15, n=3, caps=False); k.box('iron', (0, -9.5, 0), (1, 1.2, 1), -1)
    # broken slabs and drums at the water's edge
    for i in range(26):
        a = k.r(0, TAU); e_ = ell(a, k.r(.7, .9))
        if abs(e_[0]) < 30: continue
        s = k.r(2, 6)
        if i % 3: k.box(k.rnd.choice(['dark', 'pier']), (e_[0], WATER + s * .1, e_[1]), (s * 1.6, s * .4, s), yaw=k.r(0, 3), pitch=k.r(-.5, .5), roll=k.r(-.4, .4), skip='y')
        else: k.cyl(k.rnd.choice(['rust', 'iron']), (e_[0], WATER - .5, e_[1]), (e_[0] + s, WATER + k.r(.5, 2.5), e_[1] + k.r(-2, 2)), s * .35, n=8)

bpy.context.scene['spouts'] = json.dumps(spouts)
k.export(pbits=15)
