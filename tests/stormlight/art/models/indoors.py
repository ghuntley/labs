# Interior furniture. Runs inside props.py. Build and pack with:
#   blender -b --python props.py -- /tmp/pin $(python models/indoors.py)
#   SL_PROPS=/tmp/pin python packprops.py ../../../games/stormlight/assets/indoors
# Conventions read by js/in-kit.js: 'wood' becomes fine timber, 'moss' glazed ceramic, 'bark' leather,
# 'roof' dressed stone; cloth with part 1 keeps its own colour, other cloth takes the tint of the room.

if __name__ == '__main__' and 'MODELS' not in globals():
    import re, sys
    print(','.join('in_' + n for n in re.findall(r"^@?im\('(\w+)'", open(__file__).read(), re.M))); sys.exit()

OAK, WAL, MAH, PINE = '#a07a58', '#7a5640', '#6a4030', '#b89870'
LIN, GLAZE = '#d8d0c0', 'moss'
GEMS = ['#c8d8ff', '#ffd8a0', '#ff9070', '#90c0ff', '#c0a0ff', '#a0e0b0']
SPINE = ['#5a2420', '#2a3448', '#34402a', '#6a4a2a', '#40283a', '#7a6a50', '#3a2a20']
IR = np.random.default_rng(12)


def im(name, ao=0.5, ground=0.0, rays=8): return model('in_' + name, ao, ground, rays)
def own(m): m.a['part'] = np.full(len(m.v), 1.0); return m
def cl(m, col=None): return own(mat(m, 'cloth', col)) if col else mat(m, 'cloth', '#e8e8e8')
def grp(ms, x=0, y=0, z=0, ry=0, s=1.0, **k): return [at(q, x, y, z, ry=ry, s=s, **k) for q in ms]
def dk(c, k): return np.clip(hexc(c) * k, 0, 1)


def rbox(sx, sy, sz, x=0, y=0, z=0, mt='wood', col=OAK, r=0.015, seg=2, **k):
    """Box with rounded edges, base at y."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, min(sx, sy, sz) * 0.45), segments=seg, affect='EDGES', profile=0.5)
    m = from_bm(bm, sharp=True, angle=70); bm.free()
    m = cl(m, col) if mt == 'cloth' else mat(m, mt, col)
    return at(m, x, y + sy / 2, z, **k)


def pillow(sx, sy, sz, x=0, y=0, z=0, col=None, n=8, puff=0.35, **k):
    """A stuffed cushion centred on (x, y, z)."""
    u = np.linspace(0, 2 * PI, n * 2, endpoint=False); v = np.linspace(-PI / 2, PI / 2, n + 1)
    e = lambda t, p: np.sign(t) * np.abs(t) ** p
    P = np.array([[[e(math.cos(b), puff + 0.3) * e(math.cos(a), puff) * sx / 2, e(math.sin(b), 0.8) * sy / 2, e(math.cos(b), puff + 0.3) * e(math.sin(a), puff) * sz / 2] for a in u] for b in v])
    return at(cl(grid(P, True).outward(), col), x, y, z, **k)


def sheet(fn, nu, nv, col=None):
    P = np.array([[fn(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
    return cl(grid(P), col)


def cover(w, d, drop, x=0, y=0, z=0, col=None, sides=(1, 1, 1, 1), seed=0, n=14):
    """Cloth laid over a w x d top at height y, hanging `drop` on the chosen sides (-x, +x, -z, +z)."""
    ex = [drop * s for s in sides]; W_, D_ = w + ex[0] + ex[1], d + ex[2] + ex[3]
    def f(u, v):
        a = -w / 2 - ex[0] + u * W_; b = -d / 2 - ex[2] + v * D_
        oa = max(abs(a) - w / 2, 0); ob = max(abs(b) - d / 2, 0); o = math.hypot(oa, ob)
        fold = 0.018 * math.sin((a + b) * 22 + seed) * min(1, o * 6)
        pa = np.sign(a) * (min(abs(a), w / 2) + (0.02 + fold) * min(1, oa * 8) + oa * 0.06); pb = np.sign(b) * (min(abs(b), d / 2) + (0.02 + fold) * min(1, ob * 8) + ob * 0.06)
        return [x + pa, y - min(o, drop) + 0.008 * math.sin(a * 9 + b * 7 + seed) + 0.01, z + pb]
    return sheet(f, n, n, col)


def leg(h, r=0.04, x=0, z=0, col=OAK, y=0, mt='wood', kind=0):
    if kind == 1: pr = [(0.55, 0), (0.7, 0.1), (1, 0.85), (1, 1)]
    elif kind == 2: return [Tb([[x, y + h, z], [x * 1.04, y + h * 0.75, z * 1.04], [x * 0.98, y + h * 0.3, z * 0.98], [x * 1.03, y, z * 1.03]], [r * 1.2, r * 1.3, r * 0.6, r * 0.8], mt, col, 8, n=8)]
    else: pr = [(0.6, 0), (0.8, 0.04), (0.6, 0.1), (0.7, 0.45), (1.15, 0.62), (1.0, 0.72), (0.65, 0.78), (1.0, 0.82), (1.0, 1)]
    return [L([(a * r, b * h) for a, b in pr], mt, col, 8, x, y, z, sharp=50)]


def legs4(w, d, h, **k): return [q for sx in (-1, 1) for sz in (-1, 1) for q in leg(h, x=sx * w / 2, z=sz * d / 2, **k)]


def top(w, d, y, t=0.05, col=OAK, mt='wood', x=0, z=0):
    return [rbox(w, t, d, x, y - t, z, mt, col, 0.015), rbox(w - 0.06, 0.025, d - 0.06, x, y - t - 0.025, z, mt, dk(col, 0.85), 0.01, 1)]


def panel(w, h, x, y, z, col=OAK, t=0.03):
    """A framed and raised door panel facing +z."""
    f = min(0.08, w * 0.18); o = [B(w, h, t, x, y, z, 'wood', dk(col, 0.8), 0)]
    o += [rbox(f, h, 0.02, x + s * (w / 2 - f / 2), y, z + t / 2 + 0.005, 'wood', col, 0.006, 1) for s in (-1, 1)]
    o += [rbox(w - 2 * f, f, 0.02, x, y + (h - f if s else 0), z + t / 2 + 0.005, 'wood', col, 0.006, 1) for s in (0, 1)]
    return o + [rbox(w - 2 * f - 0.06, h - 2 * f - 0.06, 0.025, x, y + f + 0.03, z + t / 2 + 0.005, 'wood', dk(col, 1.08), 0.012, 2)]


def knob(x, y, z, r=0.018): return S(r, x, y, z, 'gold', '#ffffff', seg=6)
def drawer(w, h, x, y, z, col=OAK): return [rbox(w, h, 0.03, x, y, z, 'wood', col, 0.01, 1), knob(x, y + h / 2, z + 0.03)] + ([knob(x - w * 0.28, y + h / 2, z + 0.03), knob(x + w * 0.28, y + h / 2, z + 0.03)] if w > 0.7 else [])
def crown(w, d, y, col=OAK, z=0): return [rbox(w + 0.04, 0.05, d + 0.04, 0, y, z, 'wood', col, 0.01, 1), rbox(w + 0.1, 0.06, d + 0.08, 0, y + 0.05, z, 'wood', dk(col, 1.05), 0.02), rbox(w + 0.16, 0.04, d + 0.12, 0, y + 0.11, z, 'wood', col, 0.01, 1)]
def ring(r, t, y, mt='gold', col='#ffffff', n=24, seg=5, x=0, z=0):
    a = np.linspace(0, 2 * PI, n + 1); return Tb(np.stack([x + np.cos(a) * r, a * 0 + y, z + np.sin(a) * r], 1), t, mt, col, seg, cap=False)


# ---------------------------------------------------------------- small things
def vase(h=0.3, col='#4a6a8a', kind=0, x=0, y=0, z=0, mt=GLAZE):
    pr = [[(0.18, 0), (0.3, 0.2), (0.34, 0.45), (0.22, 0.7), (0.12, 0.85), (0.17, 1), (0.13, 1), (0.1, 0.85)],
          [(0.25, 0), (0.42, 0.3), (0.42, 0.55), (0.28, 0.8), (0.3, 0.9), (0.25, 0.9), (0.22, 0.75)],
          [(0.16, 0), (0.2, 0.1), (0.2, 0.6), (0.07, 0.78), (0.06, 0.97), (0.08, 1), (0.05, 1)],
          [(0.15, 0), (0.4, 0.3), (0.5, 0.8), (0.55, 1), (0.5, 1), (0.36, 0.35), (0.01, 0.2)]][kind]
    return [L([(a * h, b * h) for a, b in pr], mt, col, 12, x, y, z, sharp=0)]


def goblet(x=0, y=0, z=0, mt='gold', col='#ffffff', s=1.0): return [L([(a * s, b * s) for a, b in [(0.04, 0), (0.04, 0.01), (0.01, 0.03), (0.012, 0.08), (0.035, 0.1), (0.045, 0.17), (0.04, 0.17), (0.03, 0.11)]], mt, col, 10, x, y, z, sharp=60)]
def plate(x=0, y=0, z=0, r=0.13, mt=GLAZE, col='#d8d0c0'): return [L([(r * 0.6, 0), (r, 0.02), (r * 0.97, 0.025), (r * 0.6, 0.008), (0.01, 0.008)], mt, col, 14, x, y, z, sharp=60)]
def mug(x=0, y=0, z=0, col='#8a6a4a'): return [L([(0.045, 0), (0.05, 0.06), (0.045, 0.13), (0.04, 0.13), (0.04, 0.1)], GLAZE, col, 10, x, y, z), Tb([[x + 0.045, y + 0.11, z], [x + 0.085, y + 0.08, z], [x + 0.045, y + 0.03, z]], 0.01, GLAZE, col, 5, n=5)]


def spheres(x=0, y=0, z=0, r=0.12, n=9, mt='gold'):
    """A goblet or bowl of infused spheres, the lamps of Roshar."""
    o = [L([(r * 0.6, 0), (r * 0.6, 0.015), (r * 0.15, 0.04), (r * 0.15, r * 0.8), (r * 0.8, r * 1.1), (r, r * 1.7), (r * 0.92, r * 1.7), (r * 0.7, r * 1.2)], mt, '#ffffff', 14, x, y, z, sharp=60)]
    for i in range(n):
        a = i * 2.4; d = r * 0.65 * math.sqrt((i + 0.5) / n); o.append(S(r * 0.24, x + math.cos(a) * d, y + r * 1.62 + (r * 0.7 - d) * 0.5, z + math.sin(a) * d, 'glow', dk(GEMS[i % 6], 0.55), seg=8))
    return o


def tome(w=0.2, h=0.05, d=0.27, x=0, y=0, z=0, col=None, ry=0):
    col = col or SPINE[IR.integers(len(SPINE))]
    return grp([B(w, 0.008, d, 0, 0, 0, 'bark', col, 0), B(w, 0.008, d, 0, h - 0.008, 0, 'bark', col, 0), B(0.012, h, d, -w / 2 + 0.006, 0, 0, 'bark', col, 0), B(w - 0.02, h - 0.016, d - 0.016, 0.004, 0.008, 0, 'paper', '#cfc2a4', 0)], x, y, z, ry)


def pile(n=4, x=0, y=0, z=0):
    o = []
    for i in range(n):
        h = IR.uniform(0.035, 0.07); o += tome(IR.uniform(0.18, 0.26), h, IR.uniform(0.24, 0.32), x + IR.uniform(-.02, .02), y, z + IR.uniform(-.02, .02), ry=IR.uniform(-25, 25)); y += h
    return o


def openbook(x=0, y=0, z=0, ry=0):
    o = [B(0.44, 0.012, 0.3, 0, 0, 0, 'bark', '#5a2420', 0)]
    for s in (-1, 1):
        P = np.array([[[s * t * 0.21, 0.012 + 0.03 * math.sin(min(1, t * 1.3) * PI * 0.8) + 0.005, zz] for t in np.linspace(0, 1, 6)] for zz in (-0.14, 0.14)])
        g = grid(P).outward([0, -1, 0]); o += [mat(g, 'paper', '#d8ccb0'), B(0.2, 0.02, 0.28, s * 0.105, 0.01, 0, 'paper', '#bfb294', 0)]
    return grp(o, x, y, z, ry)


def roll(x=0, y=0, z=0, l=0.4, ry=0, r=0.03): return grp([C(r, l, 'paper', '#cdbd98', 8, x=-l / 2, y=r, rz=-90), C(r * 1.08, 0.03, 'bark', '#6a2a20', 8, x=-0.015, y=r, rz=-90)], x, y, z, ry)
def paper(x=0, y=0, z=0, ry=0, w=0.21, d=0.28): return [B(w, 0.004, d, x, y, z, 'paper', '#d6cab0', 0, ry=ry)]
def inkwell(x=0, y=0, z=0): return [L([(0.035, 0), (0.04, 0.03), (0.02, 0.06), (0.02, 0.07)], GLAZE, '#2a3040', 8, x, y, z), Tb([[x, y + 0.05, z], [x + 0.06, y + 0.2, z - 0.03], [x + 0.1, y + 0.28, z - 0.05]], [0.004, 0.014, 0.004], 'paper', '#e0d8c8', 4)]
def candle(x=0, y=0, z=0, h=0.16): return [L([(0.06, 0), (0.06, 0.01), (0.02, 0.03), (0.03, 0.06)], 'gold', '#ffffff', 10, x, y, z), C(0.018, h, 'plain', '#e0d6bc', 8, x, y + 0.05, z), S(0.014, x, y + h + 0.075, z, 'glow', '#ffb060', (1, 1.8, 1), 6)]
def fruit(x=0, y=0, z=0, r=0.18):
    return vase(r * 0.7, '#7a5a3a', 3, x, y, z) + [S(0.05, x + math.cos(i * 2.4) * r * 0.3 * (i > 0), y + r * 0.6 + (0.05 if i == 0 else 0), z + math.sin(i * 2.4) * r * 0.3, 'plain', ['#9a3a28', '#b88a30', '#6a7a30', '#6a3050'][i % 4], seg=8) for i in range(6)]
def loaf(x=0, y=0, z=0): return [S(0.1, x, y + 0.04, z, 'plain', '#a87a48', (1.3, 0.55, 0.9), 10)]
def jug(x=0, y=0, z=0, col='#8a5a3a', h=0.28): return vase(h, col, 0, x, y, z) + [Tb([[x + h * 0.13, y + h * 0.85, z], [x + h * 0.42, y + h * 0.75, z], [x + h * 0.3, y + h * 0.4, z]], 0.012, GLAZE, col, 5, n=6)]
def decanter(x=0, y=0, z=0, col='#a05a20'): return vase(0.3, col, 2, x, y, z, 'crystal') + [S(0.025, x, y + 0.32, z, 'crystal', col, seg=6)]
def fab(x=0, y=0, z=0, s=1.0, col='#ff6040'):
    o = [L([(0.1, 0), (0.1, 0.02), (0.03, 0.05), (0.02, 0.12)], 'gold', '#ffffff', 10), gem(0.045, col, 0, 0.14, 0)]
    for i in range(3): o.append(at(ring(0.09, 0.006, 0, n=16, seg=4), 0, 0.18, 0, ry=i * 60, rx=70 + i * 15))
    return grp(o, x, y, z, s=s)
def reed(x=0, y=0, z=0, ry=0): return grp([rbox(0.4, 0.025, 0.3, col=WAL, r=0.008, seg=1), B(0.3, 0.004, 0.22, 0, 0.025, 0, 'paper', '#d8ccb0', 0), C(0.007, 0.18, 'gold', seg=6, x=0.04, y=0.03, rz=12), gem(0.016, '#ff3030', 0.003, 0.2, 0)], x, y, z, ry)


# ---------------------------------------------------------------- seating
def chair(col=WAL, tall=1.05, arms=False, pad=True):
    o = legs4(0.4, 0.4, 0.42, r=0.025, col=col) + [rbox(0.48, 0.05, 0.46, 0, 0.41, 0, 'wood', col)]
    o += [rbox(0.04, tall - 0.42, 0.04, s * 0.21, 0.42, -0.21, 'wood', col, 0.01, 1) for s in (-1, 1)] + [S(0.03, s * 0.21, tall + 0.02, -0.21, 'wood', col, seg=6) for s in (-1, 1)]
    o += [rbox(0.44, 0.08, 0.04, 0, tall - 0.1, -0.21, 'wood', col, 0.012), rbox(0.4, 0.025, 0.025, 0, 0.15, 0.2, 'wood', col, 0.005, 1)]
    if pad: o += [pillow(0.44, 0.08, 0.42, 0, 0.49, 0.01), pillow(0.36, tall - 0.68, 0.06, 0, (tall + 0.48) / 2, -0.2)]
    else: o += [rbox(0.05, tall - 0.56, 0.02, s * 0.1, 0.46, -0.21, 'wood', col, 0.005, 1) for s in (-1, 0, 1)]
    if arms: o += [q for s in (-1, 1) for q in [rbox(0.05, 0.04, 0.44, s * 0.24, 0.66, 0, 'wood', col, 0.012)] + leg(0.22, 0.018, s * 0.23, 0.18, col, 0.45)]
    return o


im('chair')(lambda: chair())
im('armchair')(lambda: chair(MAH, 1.2, True))
im('stoolchair')(lambda: chair(PINE, 0.95, False, False))
im('stool', 0.3)(lambda: [L([(0.17, 0.42), (0.18, 0.44), (0.17, 0.47)], 'wood', PINE, 14), ring(0.15, 0.012, 0.18, 'wood', PINE, 12, 4)] + [Tb([[math.cos(a) * 0.2, 0, math.sin(a) * 0.2], [math.cos(a) * 0.11, 0.43, math.sin(a) * 0.11]], 0.02, 'wood', PINE, 6) for a in (0.5, 2.6, 4.7)])


def sofa(w=2.0, col=MAH):
    n = max(1, round((w - 0.3) / 0.6)); cw = (w - 0.36) / n
    o = legs4(w - 0.2, 0.65, 0.16, r=0.04, col=col) + [rbox(w, 0.08, 0.82, 0, 0.15, 0, 'wood', col), pillow(w - 0.1, 0.2, 0.78, 0, 0.3, 0)]
    o += [pillow(cw, 0.16, 0.62, -w / 2 + 0.18 + (i + 0.5) * cw, 0.45, 0.08) for i in range(n)]
    o += [pillow(cw, 0.5, 0.18, -w / 2 + 0.18 + (i + 0.5) * cw, 0.72, -0.24, rx=-10) for i in range(n)]
    o += [pillow(w - 0.1, 0.75, 0.16, 0, 0.62, -0.34)]
    for s in (-1, 1): o += [pillow(0.2, 0.42, 0.8, s * (w / 2 - 0.1), 0.45, 0), C(0.11, 0.8, 'cloth', '#e8e8e8', 10, s * (w / 2 - 0.1), 0.66, -0.4, rx=90)]
    o.append(Tb([[-w / 2 + 0.05, 0.95, -0.36], [-w / 4, 1.02, -0.38], [0, 1.1, -0.38], [w / 4, 1.02, -0.38], [w / 2 - 0.05, 0.95, -0.36]], 0.03, 'wood', col, 6, n=12))
    if n > 1: o += [pillow(0.4, 0.38, 0.14, s * (w / 2 - 0.45), 0.7, -0.08, '#b8a070', rx=-15, ry=-s * 25) for s in (-1, 1)]
    return o


im('sofa', 0.6)(lambda: sofa(2.1))
im('easy')(lambda: sofa(0.95))
im('divan', 0.6)(lambda: legs4(1.8, 0.7, 0.2, r=0.04, col=MAH) + [rbox(2.0, 0.1, 0.85, 0, 0.2, 0, 'wood', MAH), pillow(1.95, 0.2, 0.82, 0, 0.38, 0), C(0.13, 0.8, 'cloth', '#e8e8e8', 10, -0.85, 0.58, -0.4, rx=90)] + [pillow(0.5, 0.45, 0.16, -0.4 + i * 0.5, 0.66, -0.28, ['#a88040', None, '#7a3a30'][i], rx=-12) for i in range(3)])


@im('bench')
def _():
    o = [rbox(2.0, 0.06, 0.42, 0, 0.42, 0, 'wood', PINE), rbox(1.6, 0.08, 0.04, 0, 0.2, 0, 'wood', PINE, 0.01, 1)]
    for s in (-1, 1): o.append(at(extrude([(-0.2, 0), (-0.08, 0), (0, 0.12), (0.08, 0), (0.2, 0), (0.14, 0.42), (-0.14, 0.42)], 0.06, 'wood', dk(PINE, 0.9), 0.01), s * 0.8, 0, 0, ry=90))
    return o


@im('stonebench', 0.6)
def _(): return [rbox(2.2, 0.12, 0.6, 0, 0.38, 0, 'marble', '#d8d0c4', 0.03)] + [L([(0.2, 0), (0.2, 0.06), (0.12, 0.12), (0.15, 0.22), (0.11, 0.32), (0.2, 0.38)], 'marble', '#cfc6b8', 12, s * 0.75) for s in (-1, 1)]


@im('throne', 0.8)
def _():
    c = MAH; o = [rbox(1.1, 0.45, 0.85, 0, 0, 0, 'wood', c, 0.03), rbox(1.2, 0.08, 0.95, 0, 0, 0, 'gold', '#ffffff', 0.02), pillow(0.86, 0.16, 0.75, 0, 0.52, 0.04)]
    back = [(-0.55, 0.4), (0.55, 0.4), (0.6, 1.7), (0.45, 2.1), (0.2, 2.3), (0, 2.75), (-0.2, 2.3), (-0.45, 2.1), (-0.6, 1.7)]
    o.append(extrude(back, 0.14, 'wood', c, 0.03).xf(o=(0, 0, -0.38)))
    o.append(Tb([[x, y, -0.3] for x, y in back[1:] + [back[0]]], 0.035, 'gold', '#ffffff', 6))
    o.append(extrude([(x * 0.75, 0.6 + (y - 0.4) * 0.72) for x, y in back], 0.06, 'cloth', '#e8e8e8', 0.02).xf(o=(0, 0, -0.29)))
    for i in range(10):  # the ten stones of the Almighty's crown
        a = PI * (0.1 + 0.8 * i / 9); o.append(gem(0.035, dk(GEMS[i % 6], 0.7), math.cos(a) * 0.3, 2.05 + math.sin(a) * 0.18 - 0.1, -0.3))
    o.append(gem(0.07, '#80b0ff', 0, 2.72, -0.38))
    for s in (-1, 1):
        o += [rbox(0.14, 0.36, 0.8, s * 0.5, 0.45, 0.02, 'wood', c, 0.03), rbox(0.18, 0.06, 0.86, s * 0.5, 0.8, 0.04, 'gold', '#ffffff', 0.025), S(0.09, s * 0.5, 0.86, 0.45, 'gold', seg=10)]
        o += [L([(0.06, 0), (0.05, 0.3), (0.08, 0.36), (0.01, 0.6)], 'gold', seg=8, x=s * 0.6, y=1.6, z=-0.38)]
    return o


# ---------------------------------------------------------------- tables
def trestle(w, d, h=0.8, col=OAK):
    o = top(w, d, h, 0.06, col) + [rbox(w - 0.5, 0.1, 0.07, 0, 0.25, 0, 'wood', dk(col, 0.9), 0.01, 1)]
    for s in (-1, 1):
        x = s * (w / 2 - 0.3); o += [rbox(0.12, 0.1, d * 0.85, x, 0, 0, 'wood', col), rbox(0.1, 0.08, d * 0.8, x, h - 0.16, 0, 'wood', col)]
        o += [L([(0.07, 0), (0.05, 0.1), (0.09, 0.25), (0.05, 0.4), (0.06, h - 0.26)], 'wood', col, 10, x, 0.1, 0)]
    return o


def table4(w, d, h=0.8, col=WAL, kind=0): return top(w, d, h, 0.05, col) + [rbox(w - 0.16, 0.1, d - 0.16, 0, h - 0.17, 0, 'wood', dk(col, 0.85), 0.01, 1)] + legs4(w - 0.22, d - 0.22, h - 0.07, r=0.04, col=col, kind=kind)


@im('dining', 0.6)
def _():
    o = table4(2.2, 1.05, 0.8, WAL) + [cover(2.2, 0.4, 0.25, y=0.8, sides=(1, 1, 0, 0)), *spheres(0, 0.81, 0), *fruit(-0.55, 0.81, 0), *decanter(0.55, 0.81, 0.02, '#c07020')]
    for x in (-0.6, 0.6):
        for s in (-1, 1): o += plate(x, 0.8, s * 0.36) + goblet(x + 0.2, 0.8, s * 0.3)
    return o


@im('roundtable')
def _():
    return [L([(0.01, 0.7), (0.58, 0.7), (0.6, 0.72), (0.6, 0.75), (0.58, 0.76), (0.01, 0.76)], 'wood', MAH, 24), L([(0.08, 0.1), (0.06, 0.2), (0.11, 0.35), (0.05, 0.55), (0.12, 0.7)], 'wood', MAH, 12)] + \
        [Tb([[math.cos(a) * 0.05, 0.2, math.sin(a) * 0.05], [math.cos(a) * 0.25, 0.12, math.sin(a) * 0.25], [math.cos(a) * 0.42, 0.03, math.sin(a) * 0.42]], [0.05, 0.04, 0.03], 'wood', MAH, 6, n=6) for a in (0.3, 2.4, 4.5)] + \
        vase(0.36, '#3a5a7a', 0, 0.1, 0.76, 0) + pile(3, -0.25, 0.76, 0.15) + goblet(0.2, 0.76, 0.3)


@im('lowtable')
def _(): return table4(1.2, 0.65, 0.45, MAH, 2) + spheres(0.3, 0.45, 0, 0.09, 7) + openbook(-0.2, 0.45, 0.02, 10) + goblet(0.05, 0.45, 0.18) + decanter(0.05, 0.45, -0.15, '#7040a0')


@im('sidetable', 0.4)
def _(): return [L([(0.2, 0), (0.2, 0.03), (0.05, 0.1), (0.04, 0.3), (0.07, 0.4), (0.03, 0.55), (0.28, 0.62), (0.3, 0.64), (0.3, 0.67), (0.01, 0.67)], 'wood', MAH, 16)] + spheres(0, 0.67, 0, 0.08, 7)


@im('desk', 0.6)
def _():
    c = WAL; o = top(1.9, 0.95, 0.8, 0.05, c) + [B(1.3, 0.006, 0.6, 0, 0.8, 0.05, 'bark', '#2e3a2c', 0), rbox(0.8, 0.5, 0.03, 0, 0.25, -0.4, 'wood', dk(c, 0.85))]
    for s in (-1, 1):
        o += [rbox(0.5, 0.68, 0.85, s * 0.65, 0.06, 0, 'wood', dk(c, 0.85)), rbox(0.54, 0.08, 0.88, s * 0.65, 0, 0, 'wood', c)]
        for i in range(3): o += drawer(0.44, 0.18, s * 0.65, 0.12 + i * 0.2, 0.43, c)
    o += drawer(0.76, 0.12, 0, 0.6, 0.42, c)
    return o + pile(5, -0.68, 0.8, -0.2) + openbook(-0.15, 0.806, 0.12, 5) + reed(0.4, 0.806, 0.1, -12) + inkwell(0.15, 0.806, -0.2) + spheres(0.7, 0.8, -0.25, 0.08, 7) + paper(-0.6, 0.8, 0.22, 15) + roll(-0.2, 0.806, -0.3, 0.45, 8)


@im('wartable', 0.6)
def _():
    o = trestle(2.4, 1.3, 0.9, OAK)
    for i in range(14):
        x, z = IR.uniform(-0.9, 0.9), IR.uniform(-0.45, 0.45); c = ['#2a4a9a', '#8a2a2a', '#2f6a3a'][i % 3]
        o += [L([(0.025, 0), (0.02, 0.02), (0.012, 0.05), (0.02, 0.07), (0.005, 0.09)], 'plain', c, 6, x, 0.91, z)]
    return o + roll(0.9, 0.91, -0.5, 0.5, 20) + roll(-0.95, 0.91, 0.45, 0.4, 70) + candle(1.05, 0.9, 0.5) + candle(-1.05, 0.9, -0.5)


@im('mess', 0.6)
def _():
    o = trestle(2.4, 0.9, 0.8, PINE) + jug(0.1, 0.8, 0) + loaf(-0.4, 0.8, 0.05) + vase(0.16, '#7a5a40', 3, 0.6, 0.8, 0)
    for i, x in enumerate((-0.85, -0.3, 0.35, 0.9)): o += mug(x, 0.8, 0.28 * (1 if i % 2 else -1)) + plate(x + 0.1, 0.8, -0.25 * (1 if i % 2 else -1), 0.12, 'wood', OAK)
    return o


@im('feast', 0.8)
def _():
    o = trestle(4.6, 1.2, 0.82, WAL) + [cover(4.6, 1.2, 0.5, y=0.82, col='#d8d0c0', n=28), cover(4.62, 0.42, 0.56, y=0.835, sides=(1, 1, 0, 0), n=20)]
    for i in range(6):
        x = -1.9 + i * 0.76
        for s in (-1, 1): o += plate(x, 0.835, s * 0.42, 0.14, 'gold', '#ffffff') + goblet(x + 0.22, 0.835, s * 0.3)
    for i, x in enumerate((-1.6, -0.8, 0, 0.8, 1.6)):
        o += [lambda: spheres(x, 0.85, 0, 0.13, 10), lambda: fruit(x, 0.85, 0, 0.24), lambda: spheres(x, 0.85, 0, 0.16, 12), lambda: plate(x, 0.85, 0, 0.24, 'gold', '#ffffff') + [S(0.16, x, 0.95, 0, 'plain', '#7a4020', (1.3, 0.7, 1), 10)], lambda: decanter(x, 0.85, 0.05, '#c08020') + decanter(x + 0.15, 0.85, -0.08, '#6030a0')][i]()
    return o


@im('workbench', 0.6)
def _():
    o = trestle(2.2, 0.8, 0.9, PINE) + [rbox(2.0, 0.04, 0.6, 0, 0.3, 0, 'wood', PINE, 0.01, 1)]
    o += fab(-0.7, 0.9, -0.1, 1.3) + fab(-0.35, 0.9, -0.2, 0.9, '#60a0ff') + openbook(0.2, 0.9, 0.1) + paper(0.65, 0.9, 0.1, 20) + paper(0.7, 0.905, 0.05, -10) + pile(3, 0.8, 0.9, -0.2)
    o += [gem(0.03, dk(GEMS[i], 0.7), -0.6 + i * 0.09, 0.9, 0.22) for i in range(5)] + [ring(0.07, 0.006, 0.91, n=12, seg=4, x=-0.1, z=0.25)]
    return o + [rbox(0.5, 0.3, 0.4, -0.5, 0.34, 0, 'wood', OAK)] + pile(3, 0.5, 0.34, 0)


@im('surgery', 0.6)
def _():
    o = table4(2.0, 0.8, 0.9, PINE, 1) + [cover(1.2, 0.8, 0.2, -0.3, 0.9, 0, '#cfc8b8', (0, 0, 1, 1))]
    o += vase(0.14, '#b0a898', 3, -0.6, 0.915, 0) + [L([(0.05, 0), (0.08, 0.08), (0.09, 0.12), (0.07, 0.12), (0.04, 0.04)], 'roof', '#a8a098', 10, 0.0, 0.915, 0.1), Tb([[0, 0.97, 0.1], [0.06, 1.1, 0.12]], 0.018, 'roof', '#a8a098')]
    o += [C(0.04, 0.1, 'paper', '#e0dccf', 8, 0.45 + i * 0.1, 0.9, 0.2) for i in range(4)]
    o += [q for i in range(6) for q in vase(0.16 + 0.04 * (i % 3), ['#5a7a6a', '#7a5a3a', '#4a5a7a'][i % 3], 2 if i % 2 else 1, -0.8 + i * 0.3, 0.915, -0.28)]
    return o + [B(0.16, 0.006, 0.02, 0.6 + 0.0 * i, 0.9, -0.05 + i * 0.05, 'metal', '#c0c0c0', 0) for i in range(3)]


# ---------------------------------------------------------------- beds and storage
@im('bed', 0.7)
def _():
    c = MAH; w, d = 1.8, 2.2
    o = [rbox(w, 0.25, d, 0, 0.2, 0, 'wood', c), rbox(w - 0.1, 0.22, d - 0.1, 0, 0.42, 0, 'cloth', LIN, 0.08)]
    for sx in (-1, 1):
        for sz in (-1, 1): o += [L([(0.06, 0), (0.06, 0.5), (0.04, 0.6), (0.06, 0.8), (0.035, 1.0), (0.03, 2.2), (0.05, 2.3), (0.05, 2.4)], 'wood', c, 8, sx * w / 2, 0, sz * d / 2), S(0.06, sx * w / 2, 2.62, sz * d / 2, 'gold', seg=8)]
    o += [extrude([(-w / 2, 0.4), (w / 2, 0.4), (w / 2, 1.3), (0.5, 1.45), (0, 1.65), (-0.5, 1.45), (-w / 2, 1.3)], 0.07, 'wood', c, 0.02).xf(o=(0, 0, -d / 2)), pillow(w - 0.4, 0.6, 0.08, 0, 1.0, -d / 2 + 0.06), rbox(w, 0.4, 0.06, 0, 0.4, d / 2, 'wood', c)]
    o += [cover(w - 0.06, 1.5, 0.32, 0, 0.65, 0.3, sides=(1, 1, 0, 0), n=18), cover(w - 0.04, 0.25, 0.2, 0, 0.665, -0.5, LIN, (1, 1, 0, 0), n=10), cover(w, 0.45, 0.4, 0, 0.675, 0.75, '#a88a58', (1, 1, 0, 0), 3, 10)]
    o += [pillow(0.7, 0.18, 0.42, s * 0.42, 0.72, -0.82, LIN, rx=12) for s in (-1, 1)]
    # canopy
    o += [rbox(w + 0.1, 0.1, 0.08, 0, 2.4, s * d / 2, 'wood', c) for s in (-1, 1)] + [rbox(0.08, 0.1, d + 0.1, s * w / 2, 2.4, 0, 'wood', c) for s in (-1, 1)]
    o.append(cover(w + 0.12, d + 0.12, 0.3, 0, 2.52, 0, n=20))
    o.append(sheet(lambda u, v: [(u - 0.5) * w, 2.4 - v * 1.3, -d / 2 - 0.06 + 0.03 * math.sin(u * 50)], 30, 2))
    for sx in (-1, 1):
        def f(u, v, sx=sx):
            g = 1 - 0.65 * math.exp(-((v - 0.62) / 0.16) ** 2)
            return [sx * (w / 2 + 0.06) + 0.035 * math.sin(u * 25), 2.4 - v * 2.35, -d / 2 + u * 0.7 * g]
        o.append(sheet(f, 16, 10))
    return o


@im('cot', 0.5)
def _():
    o = [rbox(0.95, 0.1, 2.05, 0, 0.35, 0, 'wood', PINE)] + [rbox(0.07, 0.9 if sz < 0 else 0.65, 0.07, sx * 0.45, 0, sz * 1.0, 'wood', PINE, 0.01, 1) for sx in (-1, 1) for sz in (-1, 1)]
    o += [rbox(0.9, 0.25, 0.04, 0, 0.6, -1.0, 'wood', PINE), rbox(0.9, 0.15, 0.04, 0, 0.48, 1.0, 'wood', PINE), rbox(0.86, 0.14, 1.95, 0, 0.44, 0, 'cloth', '#b8ae98', 0.05)]
    return o + [cover(0.88, 1.3, 0.2, 0, 0.59, 0.3, sides=(1, 1, 0, 1), n=12), pillow(0.6, 0.14, 0.36, 0, 0.64, -0.72, LIN)]


@im('plainbed', 0.6)
def _():
    o = [rbox(1.5, 0.22, 2.1, 0, 0.18, 0, 'wood', OAK), rbox(1.4, 0.2, 2.0, 0, 0.38, 0, 'cloth', '#c8c0b0', 0.07)]
    o += [rbox(0.09, 1.2 if sz < 0 else 0.8, 0.09, sx * 0.74, 0, sz * 1.04, 'wood', OAK, 0.015, 1) for sx in (-1, 1) for sz in (-1, 1)]
    o += panel(1.4, 0.75, 0, 0.4, -1.04, OAK, 0.05) + panel(1.4, 0.4, 0, 0.36, 1.04, OAK, 0.05)
    return o + [cover(1.44, 1.45, 0.3, 0, 0.59, 0.28, sides=(1, 1, 0, 0), n=14)] + [pillow(0.6, 0.16, 0.4, s * 0.34, 0.65, -0.75, LIN) for s in (-1, 1)]


@im('bunk', 0.6)
def _():
    o = [rbox(0.09, 2.1, 0.09, sx * 1.02, 0, sz * 0.47, 'wood', OAK, 0.012, 1) for sx in (-1, 1) for sz in (-1, 1)]
    for i, y in enumerate((0.35, 1.4)):
        o += [rbox(2.05, 0.12, 0.95, 0, y, 0, 'wood', OAK), rbox(1.95, 0.14, 0.86, 0, y + 0.12, 0, 'cloth', '#a89c84', 0.05), cover(1.3, 0.9, 0.2, 0.3, y + 0.27, 0, ['#5a5040', '#4a5048'][i], (0, 1, 0, 1), i, 12), pillow(0.36, 0.13, 0.55, -0.72, y + 0.32, 0, '#b8b0a0')]
        o += [rbox(0.04, 0.25, 0.9, s * 1.02, y + 0.2, 0, 'wood', OAK, 0.01, 1) for s in (-1, 1)]
    o += [rbox(0.04, 1.9, 0.04, 0.45 + s * 0.2, 0, 0.56, 'wood', PINE, 0.008, 1) for s in (-1, 1)] + [rbox(0.4, 0.03, 0.04, 0.45, 0.3 + i * 0.35, 0.56, 'wood', PINE, 0.005, 1) for i in range(5)]
    return o


@im('bedroll', 0.3)
def _(): return [rbox(0.8, 0.08, 1.9, 0, 0, 0, 'cloth', '#6a5c48', 0.035), cover(0.7, 1.1, 0.06, 0, 0.09, 0.3, '#4e5444', n=10), C(0.12, 0.7, 'cloth', '#e0e0e0', 10, -0.35, 0.18, -0.75, rz=-90)]


@im('wardrobe', 0.6)
def _():
    c = WAL; o = [rbox(1.6, 2.1, 0.62, 0, 0.12, 0, 'wood', dk(c, 0.85)), rbox(1.68, 0.14, 0.68, 0, 0, 0, 'wood', c)] + crown(1.6, 0.62, 2.22, c)
    for s in (-1, 1): o += panel(0.74, 1.6, s * 0.38, 0.55, 0.32, c) + drawer(0.74, 0.3, s * 0.38, 0.2, 0.32, c) + [knob(s * 0.07, 1.3, 0.37, 0.025)]
    return o + [extrude([(-0.6, 0), (0.6, 0), (0.3, 0.12), (0, 0.25), (-0.3, 0.12)], 0.05, 'wood', c, 0.01).xf(o=(0, 2.37, 0.3))]


@im('sideboard', 0.6)
def _():
    c = MAH; o = legs4(1.7, 0.4, 0.15, r=0.04, col=c) + [rbox(1.9, 0.75, 0.52, 0, 0.15, 0, 'wood', dk(c, 0.85))] + top(2.0, 0.58, 0.95, 0.05, '#d8d0c4', 'marble')
    for i in (-1, 0, 1): o += panel(0.58, 0.5, i * 0.61, 0.2, 0.27, c) + drawer(0.58, 0.14, i * 0.61, 0.72, 0.27, c)
    return o + vase(0.45, '#8a3a2a', 0, -0.7, 0.95, 0) + spheres(0, 0.95, 0, 0.12, 10) + decanter(0.6, 0.95, 0, '#c08020') + decanter(0.78, 0.95, -0.05, '#5030a0') + goblet(0.55, 0.95, 0.16) + goblet(0.7, 0.95, 0.17)


@im('chest', 0.4)
def _():
    c = OAK; o = [rbox(1.0, 0.45, 0.55, 0, 0.05, 0, 'wood', c, 0.02)] + [rbox(0.1, 0.06, 0.1, sx * 0.42, 0, sz * 0.2, 'wood', WAL, 0.01, 1) for sx in (-1, 1) for sz in (-1, 1)]
    o.append(at(extrude([(-0.28, 0)] + [(-0.28 * math.cos(a), 0.16 * math.sin(a)) for a in np.linspace(0.2, PI - 0.2, 8)] + [(0.28, 0)], 1.02, 'wood', dk(c, 1.05), 0.01), 0, 0.5, 0, ry=90))
    for x in (-0.35, 0.35): o += [B(0.06, 0.46, 0.57, x, 0.05, 0, 'iron', bev=0.005), at(extrude([(-0.29 * math.cos(a), 0.17 * math.sin(a)) for a in np.linspace(0, PI, 10)], 0.06, 'iron'), x, 0.5, 0, ry=90)]
    return o + [rbox(0.1, 0.12, 0.03, 0, 0.4, 0.29, 'gold', r=0.01, seg=1)]


@im('drawers', 0.5)
def _():
    c = WAL; o = [rbox(1.1, 1.0, 0.5, 0, 0.1, 0, 'wood', dk(c, 0.85))] + legs4(0.95, 0.38, 0.12, r=0.04, col=c) + top(1.18, 0.56, 1.15, 0.05, c)
    for i in range(4): o += drawer(1.0, 0.21, 0, 0.14 + i * 0.235, 0.26, c)
    return o + vase(0.32, '#6a7a5a', 1, -0.3, 1.15, 0) + candle(0.3, 1.15, 0) + pile(2, 0.05, 1.15, 0.05)


@im('nightstand', 0.4)
def _(): return [rbox(0.5, 0.5, 0.45, 0, 0.12, 0, 'wood', dk(WAL, 0.85))] + legs4(0.4, 0.35, 0.12, r=0.03, col=WAL) + top(0.56, 0.5, 0.66, 0.04, WAL) + drawer(0.42, 0.18, 0, 0.4, 0.23, WAL) + spheres(0.08, 0.66, -0.05, 0.07, 6) + tome(x=-0.1, y=0.66, z=0.1, ry=20)


@im('dresser', 0.6)
def _():  # a kitchen dresser of crockery
    c = OAK; o = [rbox(1.8, 0.9, 0.5, 0, 0, 0, 'wood', dk(c, 0.85))] + top(1.9, 0.56, 0.95, 0.05, c) + [B(1.8, 1.3, 0.03, 0, 0.95, -0.24, 'wood', dk(c, 0.7), 0)] + [rbox(0.05, 1.3, 0.3, s * 0.88, 0.95, -0.1, 'wood', c, 0.01, 1) for s in (-1, 1)] + crown(1.8, 0.32, 2.25, c, -0.1)
    for i in (-1, 0, 1): o += panel(0.55, 0.75, i * 0.58, 0.08, 0.26, c)
    for r in range(3):
        y = 0.95 + r * 0.43
        if r: o.append(rbox(1.72, 0.03, 0.28, 0, y - 0.03, -0.1, 'wood', c, 0.005, 1))
        for i in range(6):
            x = -0.7 + i * 0.28; col = ['#c8c0b0', '#5a7088', '#8a5a3a', '#7a8a6a'][(i + r) % 4]
            if (i + r) % 3 == 0: o += grp(plate(r=0.13, col=col), x, y + 0.13, -0.18, rx=75)
            elif (i + r) % 3 == 1: o += jug(x, y, -0.08, col, 0.24)
            else: o += mug(x - 0.05, y, -0.05, col) + mug(x + 0.07, y, -0.12, col)
    return o


@im('apothecary', 0.6)
def _():
    c = OAK; o = [rbox(1.8, 1.0, 0.5, 0, 0, 0, 'wood', dk(c, 0.85))] + top(1.9, 0.56, 1.05, 0.05, c) + [B(1.8, 1.3, 0.03, 0, 1.05, -0.24, 'wood', dk(c, 0.7), 0)] + [rbox(0.05, 1.3, 0.32, s * 0.88, 1.05, -0.1, 'wood', c, 0.01, 1) for s in (-1, 1)] + crown(1.8, 0.34, 2.35, c, -0.1)
    for i in range(5):
        for j in range(4): o += [B(0.32, 0.2, 0.03, -0.7 + i * 0.35, 0.06 + j * 0.23, 0.26, 'wood', c, 0.008), knob(-0.7 + i * 0.35, 0.16 + j * 0.23, 0.29, 0.015)]
    for r in range(3):
        y = 1.05 + r * 0.43
        if r: o.append(B(1.72, 0.03, 0.3, 0, y - 0.03, -0.1, 'wood', c, 0.005))
        x = -0.75
        while x < 0.75:
            h = IR.uniform(0.14, 0.3); k = int(IR.integers(3)); col = ['#5a7a6a', '#8a6a4a', '#c0b8a8', '#4a5a7a', '#7a4a3a'][IR.integers(5)]
            o += vase(h, col, k, x, y, -0.1 + IR.uniform(-.04, .04), 'crystal' if k == 2 else GLAZE); x += h * 0.8 + 0.06
    return o


@im('bookcase', 0.6)
def _():
    c = WAL; w, h, d = 2.2, 2.8, 0.45
    o = [B(w, h, 0.04, 0, 0, -d / 2, 'wood', dk(c, 0.6), 0), rbox(w + 0.06, 0.2, d + 0.04, 0, 0, 0, 'wood', c)] + crown(w, d, h, c) + [rbox(0.07, h - 0.2, d, x, 0.2, 0, 'wood', c, 0.01, 1) for x in (-w / 2 + 0.035, 0, w / 2 - 0.035)]
    for r in range(6):
        y = 0.2 + r * 0.43
        if r: o.append(B(w - 0.1, 0.035, d - 0.03, 0, y - 0.035, 0, 'wood', c, 0.005))
        for s in (-1, 1):
            x = s * 0.55 - 0.5; end = x + 1.0
            if IR.random() < 0.2: o += pile(3, x + 0.2, y, 0) + vase(0.25, '#6a5a7a', 1, x + 0.7, y, 0); continue
            while x < end - 0.06:
                bw = IR.uniform(0.035, 0.08); bh = IR.uniform(0.26, 0.37); col = dk(SPINE[IR.integers(7)], IR.uniform(0.8, 1.3)); z = IR.uniform(0.0, 0.05)
                if IR.random() < 0.05: x += 0.1; continue
                o.append(B(bw - 0.004, bh, 0.26, x + bw / 2, y, z, 'bark', col, 0)); o.append(B(bw, 0.015, 0.01, x + bw / 2, y + bh * 0.8, z + 0.13, 'gold', '#c0a070', 0)); x += bw
    return o


@im('scrollrack', 0.5)
def _():
    c = OAK; o = [B(1.6, 2.0, 0.04, 0, 0, -0.22, 'wood', dk(c, 0.6), 0)] + crown(1.6, 0.45, 2.0, c)
    o += [B(0.04, 2.0, 0.45, -0.8 + i * 0.4, 0, 0, 'wood', c, 0.005) for i in range(5)] + [B(1.6, 0.04, 0.45, 0, j * 0.4, 0, 'wood', c, 0.005) for j in range(5)]
    for i in range(4):
        for j in range(5):
            for k in range(int(IR.integers(2, 7))): o.append(C(0.04, 0.42, 'paper', dk('#cdbd98', IR.uniform(0.8, 1.05)), 7, -0.6 + i * 0.4 + (k % 3 - 1) * 0.1 + (k // 3) * 0.04, 0.09 + j * 0.4 + (k // 3) * 0.075, -0.18, rx=90))
    return o


# ---------------------------------------------------------------- hearths and lights
@im('hearth', 0.9)
def _():
    st, c = 'marble', '#cfc6b8'; o = [rbox(3.0, 0.12, 1.3, 0, 0, 0.1, 'roof', '#a89c90', 0.02)]
    for s in (-1, 1):
        o += [rbox(0.6, 1.5, 0.8, s * 1.05, 0.1, -0.1, st, c, 0.03), rbox(0.7, 0.2, 0.9, s * 1.05, 0.1, -0.08, st, dk(c, 0.9), 0.02)]
        o += [L([(0.1, 0), (0.12, 0.08), (0.08, 0.15), (0.07, 1.0), (0.12, 1.1), (0.12, 1.2)], st, c, 12, s * 1.05, 0.3, 0.36)]
    o += [rbox(2.8, 0.4, 0.85, 0, 1.55, -0.08, st, c, 0.03), rbox(3.1, 0.1, 1.0, 0, 1.95, -0.05, st, c, 0.03), rbox(3.2, 0.08, 1.08, 0, 2.05, -0.03, st, dk(c, 1.05), 0.02)]
    o += [B(1.6, 1.5, 0.1, 0, 0.1, -0.45, 'plain', '#15100c', 0), B(0.1, 1.5, 0.7, -0.72, 0.1, -0.12, 'plain', '#2a201a', 0), B(0.1, 1.5, 0.7, 0.72, 0.1, -0.12, 'plain', '#2a201a', 0), B(1.5, 0.02, 0.7, 0, 0.12, -0.12, 'plain', '#1a1410', 0), B(1.5, 0.25, 0.1, 0, 1.32, 0.2, st, dk(c, 0.9), 0.02)]
    o += [Tb([[-0.45, 0.25, 0.05], [0.45, 0.28, -0.05]], 0.08, 'wood', '#3a2a20', 7), Tb([[-0.4, 0.27, -0.15], [0.4, 0.3, 0.1]], 0.08, 'wood', '#3a2a20', 7), Tb([[-0.3, 0.4, 0], [0.35, 0.42, -0.05]], 0.07, 'wood', '#3a2a20', 7), S(0.4, 0, 0.16, 0, 'glow', '#c04010', (1.2, 0.2, 0.6), 10)]
    o += [q for s in (-1, 1) for q in [C(0.02, 0.45, 'iron', seg=6, x=s * 0.5, y=0.12, z=0.2), S(0.04, s * 0.5, 0.6, 0.2, 'gold', seg=8)]]
    return o + vase(0.35, '#3a5a7a', 0, -1.1, 2.13, 0.1) + vase(0.35, '#3a5a7a', 0, 1.1, 2.13, 0.1) + candle(-0.7, 2.13, 0.15, 0.2) + candle(0.7, 2.13, 0.15, 0.2)


@im('heater', 0.6)
def _():  # a fabrial heating stove of Urithiru
    o = [L([(0.75, 0), (0.75, 0.15), (0.6, 0.2), (0.55, 0.5), (0.65, 0.55), (0.65, 0.62), (0.5, 0.62)], 'roof', '#b0a090', 20), gem(0.22, '#ff5020', 0, 0.75, 0)]
    for i in range(8):
        a = i * PI / 4; o.append(Tb([[math.cos(a) * 0.5, 0.6, math.sin(a) * 0.5], [math.cos(a) * 0.55, 1.0, math.sin(a) * 0.55], [math.cos(a) * 0.3, 1.4, math.sin(a) * 0.3], [math.cos(a) * 0.08, 1.55, math.sin(a) * 0.08]], 0.02, 'gold', seg=5, n=8))
    return o + [ring(0.55, 0.025, 1.0), ring(0.4, 0.02, 1.3), L([(0.12, 1.5), (0.05, 1.65), (0.01, 1.9)], 'gold', seg=10)] + [gem(0.08, '#ff7030', math.cos(i * 1.57) * 0.32, 0.62, math.sin(i * 1.57) * 0.32) for i in range(4)]


@im('lampstand', 0.4)
def _():
    o = [L([(0.22, 0), (0.22, 0.04), (0.1, 0.1), (0.04, 0.2), (0.025, 0.6), (0.05, 0.7), (0.025, 0.8), (0.02, 1.5), (0.05, 1.55)], 'gold', seg=10)]
    return o + spheres(0, 1.55, 0, 0.16, 12)


@im('sconce', 0.2, None)
def _():
    return [extrude([(0, -0.22), (0.08, -0.1), (0.09, 0.1), (0, 0.25), (-0.09, 0.1), (-0.08, -0.1)], 0.03, 'gold', bev=0.01), Tb([[0, -0.05, 0], [0, -0.12, 0.15], [0, -0.05, 0.28]], 0.015, 'gold', seg=5, n=6)] + spheres(0, -0.06, 0.28, 0.08, 6)


@im('chandelier', 0.3, None)
def _():
    o = [L([(0.01, -0.5), (0.08, -0.4), (0.05, -0.3), (0.15, -0.1), (0.18, 0.05), (0.08, 0.2), (0.05, 0.6), (0.12, 0.75), (0.05, 0.9), (0.03, 1.3), (0.06, 1.4), (0.02, 1.5)], 'gold', seg=12), gem(0.08, '#ffd8a0', 0, -0.62, 0)]
    o += [ring(1.1, 0.025, 0.25, n=40), ring(0.6, 0.02, 0.95, n=28)]
    for i in range(10):
        a = i * PI / 5; ca, sa = math.cos(a), math.sin(a)
        o.append(Tb([[ca * 0.15, 0, sa * 0.15], [ca * 0.6, -0.15, sa * 0.6], [ca * 1.0, 0.05, sa * 1.0], [ca * 1.1, 0.25, sa * 1.1]], 0.018, 'gold', seg=5, n=8))
        o += [L([(0.02, 0), (0.08, 0.06), (0.1, 0.12)], 'gold', seg=8, x=ca * 1.1, y=0.25, z=sa * 1.1), S(0.08, ca * 1.1, 0.42, sa * 1.1, 'glow', '#8a7458' if i % 2 else '#6a7890', seg=8), gem(0.04, '#8090a8', ca * 1.1, 0.12, sa * 1.1)]
        if i % 2 == 0:
            o += [Tb([[ca * 0.1, 0.75, sa * 0.1], [ca * 0.4, 0.7, sa * 0.4], [ca * 0.6, 0.95, sa * 0.6]], 0.015, 'gold', seg=5, n=6), S(0.07, ca * 0.6, 1.05, sa * 0.6, 'glow', '#8a7458', seg=8), Tb([[ca * 1.1, 0.27, sa * 1.1], [0, 1.45, 0]], 0.008, 'gold', seg=4)]
    return o


@im('lantern', 0.2, None)
def _():
    o = [L([(0.01, -0.3), (0.14, -0.22), (0.14, -0.2)], 'iron', seg=6), L([(0.17, 0.15), (0.05, 0.28), (0.02, 0.35)], 'iron', seg=6), S(0.08, 0, -0.03, 0, 'glow', '#c89860', seg=8)]
    return o + [C(0.01, 0.37, 'iron', seg=4, x=math.cos(i * PI / 3) * 0.14, y=-0.21, z=-math.sin(i * PI / 3) * 0.14) for i in range(6)]


@im('wheel', 0.3, None)
def _():  # a tavern's cartwheel of candles
    o = [ring(0.9, 0.05, 0, 'wood', WAL, 28, 6), C(0.12, 0.2, 'wood', WAL, 10, y=-0.1)]
    for i in range(8):
        a = i * PI / 4; o += [Tb([[0, 0, 0], [math.cos(a) * 0.9, 0, math.sin(a) * 0.9]], 0.025, 'wood', WAL, 5)] + candle(math.cos(a) * 0.9, 0.04, math.sin(a) * 0.9)
        if i % 2: o.append(Tb([[math.cos(a) * 0.9, 0, math.sin(a) * 0.9], [0, 1.0, 0]], 0.01, 'iron', seg=4))
    return o


@im('brazier', 0.5)
def _():
    o = [L([(0.4, 0), (0.4, 0.08), (0.25, 0.15), (0.14, 0.3), (0.12, 0.7), (0.2, 0.85), (0.42, 1.0), (0.48, 1.15), (0.44, 1.17), (0.3, 1.05)], 'gold', '#c0b0a0', 18), ring(0.16, 0.03, 0.5, n=16), S(0.38, 0, 1.1, 0, 'glow', '#c04818', (1, 0.25, 1), 10)]
    return o + [Tb([[math.cos(a) * 0.3, 0.1, math.sin(a) * 0.3], [math.cos(a) * 0.3, 0.6, math.sin(a) * 0.3], [math.cos(a) * 0.45, 1.05, math.sin(a) * 0.45]], 0.025, 'gold', '#c0b0a0', 5, n=6) for a in (0, 2.09, 4.19)]


# ---------------------------------------------------------------- ornaments and oddments
def shalebark(seed, s=1.0, y=0):
    g = np.random.default_rng(seed); o = []; pal = [['#b86a60', '#c89060', '#a85a70'], ['#7a8a60', '#a8a060', '#6a8070'], ['#8a6a90', '#b88090', '#c8a080']][seed % 3]
    for i in range(11):
        a = i * 2.4; h = g.uniform(0.4, 1.0) * s; r0 = g.uniform(0.05, 0.3) * s; P = []
        for t in np.linspace(0, 1, 6):
            u = np.linspace(-1, 1, 11); w = 0.28 * s * (0.35 + 0.9 * math.sin(t * 1.9))
            P.append(np.stack([u * w, t * h - (u ** 2) * 0.12 * s * t, (0.05 * np.sin(u * 9 + i) * t + t * t * 0.3 - u ** 2 * 0.1) * s], -1))
        m = mat(grid(np.array(P)), 'shell', pal[i % 3]); m.a['col'] = np.clip(m.a['col'] * np.repeat(np.linspace(0.5, 1.15, 6), 11)[:, None], 0, 1)
        o.append(at(m, math.cos(a) * r0, y, math.sin(a) * r0, ry=90 - math.degrees(a)))
    return o


im('planter', 0.6)(lambda: [L([(0.3, 0), (0.3, 0.08), (0.18, 0.15), (0.16, 0.3), (0.4, 0.45), (0.52, 0.7), (0.58, 0.75), (0.58, 0.82), (0.5, 0.82), (0.48, 0.72)], 'marble', '#d0c8bc', 20)] + shalebark(3, 0.9, 0.72))
im('pot', 0.5)(lambda: [L([(0.2, 0), (0.3, 0.2), (0.32, 0.4), (0.28, 0.5), (0.31, 0.55), (0.26, 0.55), (0.25, 0.48)], GLAZE, '#8a5a40', 16)] + shalebark(4, 0.65, 0.48))
im('urn', 0.5)(lambda: [rbox(0.6, 0.9, 0.6, 0, 0, 0, 'marble', '#cfc6b8', 0.02), rbox(0.7, 0.1, 0.7, 0, 0, 0, 'marble', '#cfc6b8', 0.02), rbox(0.7, 0.08, 0.7, 0, 0.9, 0, 'marble', '#cfc6b8', 0.02), L([(0.15, 0), (0.15, 0.04), (0.06, 0.1), (0.08, 0.18), (0.26, 0.35), (0.28, 0.5), (0.16, 0.65), (0.14, 0.75), (0.22, 0.82), (0.18, 0.82), (0.1, 0.7)], GLAZE, '#2e4a6a', 18, y=0.98, sharp=0), ring(0.28, 0.015, 1.45)] + [Tb([[s * 0.15, 1.7, 0], [s * 0.36, 1.72, 0], [s * 0.27, 1.5, 0]], 0.02, 'gold', seg=5, n=6) for s in (-1, 1)])


@im('statue', 0.8)
def _():  # a robed Herald on a plinth
    c = '#d4ccbe'; o = [rbox(1.3, 0.25, 1.3, mt='marble', col=c, r=0.03), rbox(1.05, 0.9, 1.05, 0, 0.25, 0, 'marble', dk(c, 0.95), 0.02), rbox(1.25, 0.14, 1.25, 0, 1.15, 0, 'marble', c, 0.03)]
    y = 1.29; a = np.linspace(0, 2 * PI, 40, endpoint=False); P = []
    ks = [0, .1, .45, .58, .72, .84, .92, 1]; rs = [.46, .42, .3, .24, .27, .3, .24, .09]
    for t in np.linspace(0, 1, 18):
        r = np.interp(t, ks, rs); f = 1 + (0.09 * np.sin(a * 11 + t * 3) + 0.04 * np.sin(a * 5 - t * 6)) * (1 - t) ** 0.7; wx = 1 + 0.35 * sstep(0.6, 0.85, t)
        P.append(np.stack([np.cos(a) * r * f * wx, np.full(40, y + t * 1.75), np.sin(a) * r * f * 0.72], -1))
    o += [mat(grid(np.array(P), True, True, True).outward(), 'marble', c), C(0.07, 0.16, 'marble', c, 10, y=y + 1.72), S(0.14, 0, y + 1.98, 0.02, 'marble', c, (0.85, 1.12, 1), 14), S(0.15, 0, y + 2.03, -0.02, 'marble', dk(c, 0.95), (0.92, 1.05, 1.05), 12)]
    o += [ring(0.135, 0.018, y + 2.06, 'gold', n=16), S(0.03, 0, y + 1.97, 0.16, 'marble', c, (0.8, 1.3, 1), 6)]
    o += [Tb([[0.36, y + 1.55, 0], [0.46, y + 1.2, 0.12], [0.25, y + 1.15, 0.36]], [0.1, 0.085, 0.06], 'marble', c, 10, n=8), Tb([[-0.36, y + 1.55, 0], [-0.44, y + 1.2, 0.1], [-0.2, y + 1.25, 0.36]], [0.1, 0.085, 0.06], 'marble', c, 10, n=8)]
    o += [S(0.06, 0.22, y + 1.15, 0.38, 'marble', c, seg=8), S(0.06, -0.17, y + 1.26, 0.38, 'marble', c, seg=8)]
    o += [blade([(y, .001, .001, .001), (y + 0.25, .07, .07, .02), (y + 1.05, .08, .08, .02)], 'marble', c).xf(o=(0.22, 0, 0.4)), rbox(0.4, 0.05, 0.07, 0.22, y + 1.05, 0.4, 'marble', c), C(0.025, 0.25, 'marble', c, 8, 0.22, y + 1.1, 0.4), S(0.04, 0.22, y + 1.37, 0.4, 'marble', c, seg=8)]
    # cloak
    Q = np.array([[[math.sin(u * 1.3) * (0.4 + 0.15 * t), y + 1.6 - t * 1.58, -0.12 - math.cos(u * 1.3) * (0.15 + 0.25 * t) - 0.03 * math.sin(u * 14) * t] for u in np.linspace(-1, 1, 15)] for t in np.linspace(0, 1, 8)])
    return o + [mat(grid(Q).outward([0, y + 1, 1]), 'marble', dk(c, 0.95))]


@im('armillary', 0.5)
def _():
    o = [L([(0.35, 0), (0.35, 0.06), (0.12, 0.15), (0.06, 0.5), (0.1, 0.6), (0.05, 0.9)], 'wood', MAH, 14), S(0.12, 0, 1.35, 0, GLAZE, '#3a5a8a', seg=12)]
    for i, (rx, rz, r) in enumerate(((0, 0, 0.45), (90, 0, 0.45), (90, 90, 0.44), (65, 20, 0.42), (30, 60, 0.36))): o.append(at(ring(r, 0.015 if i else 0.025, 0, n=32), 0, 1.35, 0, rx=rx, rz=rz))
    return o + [S(0.04, 0.3, 1.6, 0.2, 'glow', '#9080c0', seg=8), S(0.035, -0.35, 1.2, 0.1, 'glow', '#80a0c0', seg=8), S(0.03, 0.1, 1.05, -0.35, 'glow', '#80b090', seg=8)]


@im('lectern', 0.4)
def _(): return [L([(0.28, 0), (0.28, 0.05), (0.08, 0.15), (0.05, 0.5), (0.08, 0.6), (0.05, 1.05)], 'wood', WAL, 12), at(rbox(0.6, 0.04, 0.45, col=WAL), 0, 1.08, 0, rx=20)] + grp(openbook(), 0, 1.12, 0.01, rx=20)


im('books', 0.3)(lambda: pile(6) + pile(4, 0.32, 0, 0.05) + tome(x=0.1, z=0.35, ry=40))
im('scrolls', 0.3)(lambda: [L([(0.18, 0), (0.22, 0.4), (0.2, 0.4), (0.16, 0.05)], 'wood', OAK, 12)] + [C(0.035, 0.7, 'paper', '#cdbd98', 7, math.cos(i * 1.3) * 0.1, 0.05, math.sin(i * 1.3) * 0.1, rx=12 * math.sin(i * 1.3), rz=-12 * math.cos(i * 1.3)) for i in range(6)])
im('cushions', 0.3)(lambda: [pillow(0.6, 0.16, 0.6, 0, 0.08, 0, ry=10), pillow(0.55, 0.15, 0.55, 0.55, 0.075, 0.2, '#a88040', ry=40), pillow(0.5, 0.14, 0.5, 0.1, 0.21, 0.05, '#7a4a3a', ry=25)])


@im('screen', 0.4)
def _():
    o = []
    for i in (-1, 0, 1):
        p = [rbox(0.04, 1.8, 0.04, s * 0.3, 0, 0, 'wood', WAL, 0.008, 1) for s in (-1, 1)] + [rbox(0.6, 0.05, 0.04, 0, y, 0, 'wood', WAL, 0.008, 1) for y in (0.15, 1.72)] + [sheet(lambda u, v: [(u - 0.5) * 0.58, 0.2 + v * 1.52, 0.01 * math.sin(u * 15)], 8, 2)]
        o += grp(p, i * 0.58, 0, 0.1 if i else -0.05, ry=-i * 28)
    return o


@im('easel', 0.4)
def _(): return [Tb([[s * 0.4, 0, 0.2], [s * 0.05, 1.9, -0.1]], 0.022, 'wood', OAK, 5) for s in (-1, 1)] + [Tb([[0, 0, -0.6], [0, 1.8, -0.1]], 0.02, 'wood', OAK, 5), rbox(0.8, 0.04, 0.1, 0, 0.8, 0.1, 'wood', OAK, 0.01, 1)]


@im('rack', 0.4)
def _():  # spears and shields
    o = [rbox(0.07, 1.6, 0.07, s * 0.8, 0, 0, 'wood', OAK, 0.01, 1) for s in (-1, 1)] + [rbox(0.08, 0.08, 0.5, s * 0.8, 0, 0, 'wood', OAK, 0.01, 1) for s in (-1, 1)] + [rbox(1.7, 0.07, 0.06, 0, y, 0, 'wood', OAK, 0.01, 1) for y in (0.3, 1.4)]
    for i in range(6): x = -0.6 + i * 0.24; o += [C(0.016, 2.0, 'wood', PINE, 6, x, 0.05, 0.06), blade([(2.05, .012, .012, .01), (2.12, .035, .035, .012), (2.3, .001, .001, .001)]).xf(o=(x, 0, 0.06))]
    for x in (-0.4, 0.4): o += [L([(0.3, 0), (0.3, 0.03), (0.1, 0.07)], 'cloth', '#e8e8e8', 16, x, 0.75, 0.12, rx=90), at(ring(0.3, 0.02, 0.02, 'iron', n=20, seg=4), x, 0.75, 0.12, rx=90), S(0.07, x, 0.75, 0.19, 'iron', s=(1, 1, 0.6), seg=8)]
    return o


@im('armour', 0.5)
def _():  # a breastplate and helm on a stand
    m = '#a8acb0'; a = np.linspace(0, 2 * PI, 20, endpoint=False)
    P = np.array([np.stack([np.cos(a) * r, np.full(20, y), np.sin(a) * r * 0.65 + 0.03 * (np.sin(a) > 0) * (y > 1.2)], -1) for y, r in ((0.95, 0.2), (1.1, 0.17), (1.3, 0.22), (1.45, 0.23), (1.52, 0.12))])
    o = [L([(0.25, 0), (0.25, 0.04), (0.04, 0.1), (0.03, 1.0)], 'wood', OAK, 10), mat(grid(P, True, True, True).outward(), 'metal', m), L([(0.12, 1.58), (0.14, 1.7), (0.12, 1.82), (0.05, 1.9), (0.01, 1.91)], 'metal', m, 14), B(0.16, 0.02, 0.05, 0, 1.72, 0.12, 'plain', '#101010', 0)]
    o += [S(0.13, s * 0.27, 1.45, 0, 'metal', m, (1, 0.7, 1), 10) for s in (-1, 1)]
    return o + [sheet(lambda u, v: [(u - 0.5) * 0.3, 1.0 - v * 0.5, 0.15 + 0.01 * math.sin(u * 12)], 6, 3)]


@im('supplies', 0.6)
def _():
    o = crate(0.8, -0.4, 0, 0, 5) + crate(0.6, -0.35, 0.8, 0, 25) + barrel(0.45, -0.05, 0.95)
    return o + [pillow(0.6, 0.35, 0.4, 0.4, 0.17, 0.55, '#9a8a6a', ry=15, puff=0.6), pillow(0.55, 0.3, 0.38, 0.45, 0.45, 0.5, '#8a7a5a', ry=-10, puff=0.6)]


@im('sacks', 0.4)
def _(): return [pillow(0.65, 0.36, 0.42, x, y, z, c, ry=r, puff=0.6) for x, y, z, r, c in ((-0.3, 0.17, 0, 10, '#9a8a6a'), (0.35, 0.17, 0.05, -15, '#8a7a5c'), (0.0, 0.17, 0.45, 5, '#a09070'), (0.05, 0.48, 0.1, 30, '#94846a'))]


@im('kegs', 0.6)
def _():
    o = [rbox(2.0, 0.1, 0.1, 0, 0.3, z, 'wood', WAL) for z in (-0.25, 0.25)] + [rbox(0.1, 0.3, 0.7, x, 0, 0, 'wood', WAL) for x in (-0.9, 0, 0.9)]
    for x, y in ((-0.62, 0.7), (0, 0.7), (0.62, 0.7), (-0.31, 1.22), (0.31, 1.22)): o += grp(barrel(0, 0, 0.8), x, y, -0.4, rx=90) + [C(0.025, 0.12, 'gold', seg=6, x=x, y=y - 0.12, z=0.4, rx=90)]
    return o


@im('bar', 0.8)
def _():
    c = WAL; o = [rbox(4.8, 1.05, 0.6, 0, 0, 0, 'wood', dk(c, 0.8))] + top(5.1, 0.85, 1.12, 0.07, OAK) + [C(0.025, 4.8, 'gold', seg=6, x=-2.4, y=0.2, z=0.45, rz=-90)]
    for i in range(6): o += panel(0.74, 0.8, -2.0 + i * 0.8, 0.15, 0.31, c)
    for i, x in enumerate((-2, -1.2, 0.3, 1.4, 2.1)): o += mug(x, 1.12, 0.15) if i % 2 else jug(x, 1.12, 0, '#7a5a40')
    o += decanter(-0.4, 1.12, -0.1, '#c07020') + decanter(-0.2, 1.12, -0.15, '#6030a0') + goblet(-0.3, 1.12, 0.15) + spheres(1.0, 1.12, -0.1, 0.1, 8)
    # back bar
    o += [rbox(4.6, 1.0, 0.45, 0, 0, -1.5, 'wood', dk(c, 0.8)), B(4.6, 1.6, 0.04, 0, 1.0, -1.72, 'wood', dk(c, 0.6), 0)] + [rbox(0.08, 1.6, 0.4, x, 1.0, -1.52, 'wood', c, 0.01, 1) for x in (-2.3, -0.77, 0.77, 2.3)] + crown(4.7, 0.45, 2.6, c, -1.5)
    wines = ['#c08020', '#d0a020', '#c05020', '#8030a0', '#3040a0', '#a02040']
    for r in range(3):
        y = 1.0 + r * 0.52
        if r: o.append(B(4.6, 0.04, 0.38, 0, y - 0.04, -1.52, 'wood', c, 0.005))
        for i in range(18):
            x = -2.15 + i * 0.253
            if min(abs(x - q) for q in (-0.77, 0.77)) < 0.1: continue
            o += vase(0.32, wines[(i // 3 + r) % 6], 2, x, y, -1.5, 'crystal') if (i + r) % 4 else jug(x, y, -1.5, '#8a6a4a', 0.26)
    return o


@im('ladder', 0.3)
def _(): return [Tb([[s * 0.25, 0, 0.9], [s * 0.25, 3.6, 0]], 0.025, 'wood', WAL, 6) for s in (-1, 1)] + [C(0.018, 0.5, 'wood', WAL, 6, -0.25, 0.3 * i, 0.9 - 0.075 * i, rz=-90) for i in range(1, 12)]


@im('washstand', 0.4)
def _(): return table4(0.8, 0.5, 0.8, OAK, 1) + [L([(0.08, 0), (0.2, 0.08), (0.22, 0.12), (0.2, 0.12), (0.08, 0.03)], GLAZE, '#c8c8c0', 16, -0.12, 0.8, 0)] + jug(0.25, 0.8, -0.08, '#c8c8c0') + [rbox(0.3, 0.08, 0.22, 0, 0.3, 0, 'cloth', '#b8b0a0', 0.03), rbox(0.7, 0.03, 0.4, 0, 0.27, 0, 'wood', OAK, 0.005, 1)]


@im('loom', 0.5)
def _():  # a tailor's rail of coats and bolts of cloth
    o = [rbox(0.06, 1.8, 0.06, s * 0.9, 0, 0, 'wood', OAK, 0.01, 1) for s in (-1, 1)] + [rbox(0.08, 0.06, 0.6, s * 0.9, 0, 0, 'wood', OAK, 0.01, 1) for s in (-1, 1)] + [C(0.02, 1.8, 'gold', seg=6, x=-0.9, y=1.75, rz=-90)]
    for i, c in enumerate(('#2c4c8a', '#6a2a2a', '#2f5a3a', '#5a4a6a', '#8a6a3a', '#3a3a44')):
        x = -0.7 + i * 0.28; a = np.linspace(0, 2 * PI, 12, endpoint=False)
        P = np.array([np.stack([x + np.cos(a) * 0.07 * (1 + 0.6 * t), np.full(12, 1.68 - t * (0.9 + 0.2 * (i % 2))), np.sin(a) * (0.2 + 0.06 * t) * min(1, 0.4 + t * 6)], -1) for t in np.linspace(0, 1, 6)])
        o.append(cl(grid(P, True).outward(), c))
    return o


@im('mannequin', 0.4)
def _():
    a = np.linspace(0, 2 * PI, 20, endpoint=False)
    P = np.array([np.stack([np.cos(a) * r * (1 + 0.05 * np.sin(a * 8) * (1 - y / 1.6)), np.full(20, y), np.sin(a) * r * 0.75], -1) for y, r in ((0.1, 0.38), (0.5, 0.3), (1.0, 0.15), (1.1, 0.13), (1.3, 0.18), (1.42, 0.19), (1.5, 0.06))])
    return [cl(grid(P, True, True, True).outward()), C(0.04, 0.12, 'wood', OAK, 8, y=1.5), S(0.05, 0, 1.64, 0, 'wood', OAK, seg=8)]


@im('reading', 0.6)
def _():
    o = table4(2.4, 1.1, 0.8, WAL) + spheres(0, 0.8, 0, 0.1, 8)
    for i, x in enumerate((-0.7, 0.7)):
        o += openbook(x, 0.8, 0.25, i * 10 - 5) + pile(4, x + 0.2, 0.8, -0.25) + inkwell(x - 0.35, 0.8, 0.1) + paper(x - 0.3, 0.8, -0.25, 20) + roll(x * 0.45, 0.8, -0.3 + i * 0.6, 0.4, 60)
    return o


im('folio', 0.2)(lambda: pile(2) + openbook(0.45, 0, 0.1, 30) + roll(0.1, 0, 0.4, 0.45, 20) + tome(x=-0.35, z=0.25, ry=50))
im('hassock', 0.2)(lambda: [pillow(0.7, 0.2, 0.7, 0, 0.1, 0, ry=10), pillow(0.6, 0.18, 0.6, 0.75, 0.09, 0.25, '#a08050', ry=40)])
im('kit', 0.2)(lambda: [pillow(0.6, 0.24, 0.4, 0, 0.12, 0, '#7a6c54', ry=15, puff=0.6), C(0.11, 0.7, 'cloth', '#e0e0e0', 10, 0.3, 0.11, 0.3, rz=-90, ry=30), L([(0.12, 0), (0.14, 0.08), (0.1, 0.18), (0.01, 0.22)], 'metal', '#909498', 12, -0.5, 0, 0.35)] + mug(0.5, 0, -0.2))


# ---------------------------------------------------------------- things of particular places
@im('curios', 0.6)
def _():  # a collector's cabinet of strange trophies
    c = '#4a3428'; o = [rbox(1.8, 0.8, 0.55, 0, 0, 0, 'wood', c)] + top(1.9, 0.6, 0.85, 0.05, c) + [B(1.8, 1.6, 0.04, 0, 0.85, -0.26, 'bark', '#3a1c20', 0)] + [rbox(0.06, 1.6, 0.5, s * 0.88, 0.85, 0, 'wood', c, 0.01, 1) for s in (-1, 1)] + crown(1.8, 0.52, 2.45, c)
    for i in (-1, 1): o += panel(0.84, 0.65, i * 0.44, 0.08, 0.28, c)
    o += [B(1.72, 0.03, 0.46, 0, y, 0, 'wood', c, 0.005) for y in (1.38, 1.9)]
    o += [L([(0.2, 0), (0.22, 0.1), (0.15, 0.25), (0.02, 0.32)], 'shell', '#b08a60', 12, -0.5, 0.85, 0), S(0.12, 0.1, 0.98, 0, 'plain', '#cfc4a8', (0.9, 1, 1.2), 10), S(0.08, 0.1, 0.92, 0.12, 'plain', '#cfc4a8', (1, 0.7, 1.2), 8)] + fab(0.55, 0.85, 0, 1.3, '#c080ff')
    o += [gem(0.07, dk(GEMS[i], 0.6), -0.6 + i * 0.3, 1.41, 0) for i in range(5)] + [L([(0.08, 0), (0.08, 0.03), (0.03, 0.05)], 'gold', seg=8, x=-0.6 + i * 0.3, y=1.41) for i in range(5)]
    o += vase(0.35, '#2a6a6a', 0, -0.55, 1.93, 0) + [Tb([[0, 1.93, 0], [0.05, 2.1, 0], [0.2, 2.3, 0.02]], [0.06, 0.04, 0.005], 'plain', '#d8ccb0', 8, n=6)] + pile(3, 0.55, 1.93, 0)
    return o


@im('stall', 0.6)
def _():  # a trader's stall of the Breakaway
    o = trestle(2.4, 1.0, 0.85, PINE) + [C(0.04, 2.6 if z < 0 else 2.3, 'wood', OAK, 6, x, 0, z) for x in (-1.2, 1.2) for z in (-0.55, 0.6)]
    o.append(sheet(lambda u, v: [(u - 0.5) * 2.7, 2.62 - v * 0.32 - 0.08 * math.sin(u * PI) - (0.25 * max(0, v - 0.85) / 0.15), -0.7 + v * 1.6], 12, 10))
    o += fruit(-0.8, 0.85, 0.1, 0.25) + fruit(-0.3, 0.85, -0.15, 0.22) + [q for i in range(4) for q in vase(0.3, ['#8a5a3a', '#5a7088'][i % 2], i % 2, 0.2 + i * 0.27, 0.85, -0.2)]
    o += [C(0.08, 0.6, 'cloth', '#e0e0e0', 8, 0.3, 0.93, 0.15 + i * 0.17, rz=-90) for i in range(2)] + loaf(-0.4, 0.85, 0.3)
    return o + crate(0.5, -0.7, 0, 0.1, 10)


@im('altar', 0.6)
def _():
    c = '#d0c8b8'; o = [rbox(2.6, 0.2, 1.4, mt='marble', col=c, r=0.03), rbox(2.0, 0.8, 0.9, 0, 0.2, 0, 'marble', c, 0.03), rbox(2.2, 0.12, 1.05, 0, 1.0, 0, 'marble', c, 0.03), cover(0.7, 1.06, 0.6, 0, 1.12, 0, sides=(0, 0, 1, 1), n=10)]
    o += [L([(0.15, 0), (0.05, 0.08), (0.05, 0.2), (0.25, 0.3), (0.28, 0.38), (0.24, 0.38), (0.05, 0.3)], 'gold', seg=14, y=1.14), S(0.2, 0, 1.48, 0, 'glow', '#c05020', (1, 0.3, 1), 8)]
    for s in (-1, 1): o += candle(s * 0.6, 1.12, 0, 0.3) + candle(s * 0.85, 1.12, 0.1, 0.2) + spheres(s * 0.75, 1.12, -0.3, 0.08, 6)
    return o


@im('bell', 0.3, None)
def _(): return [L([(0.5, 0), (0.52, 0.05), (0.4, 0.2), (0.3, 0.5), (0.28, 0.75), (0.15, 0.88), (0.05, 0.9), (0.05, 1.0)], 'gold', '#d0b090', 20, cap=False), S(0.08, 0, 0.05, 0, 'iron', seg=8), rbox(1.2, 0.12, 0.14, 0, 0.95, 0, 'wood', WAL)]


@im('engine', 0.7)
def _():  # a great fabrial of Navani's engineers
    o = [L([(1.0, 0), (1.0, 0.2), (0.8, 0.3), (0.8, 0.6), (0.6, 0.7), (0.3, 0.75)], 'roof', '#a89c90', 20), C(0.12, 1.0, 'gold', seg=10, y=0.7), gem(0.3, '#c04030', 0, 1.75, 0)]
    for i in range(4): o.append(at(ring(0.75 - i * 0.1, 0.03, 0, n=36, seg=6), 0, 2.0, 0, ry=i * 45, rx=60 + i * 12))
    for i in range(6):
        a = i * PI / 3; ca, sa = math.cos(a), math.sin(a)
        o += [Tb([[ca * 0.7, 0.6, sa * 0.7], [ca * 1.0, 1.4, sa * 1.0], [ca * 0.9, 2.4, sa * 0.9], [ca * 0.2, 3.0, sa * 0.2]], 0.035, 'gold', seg=6, n=10), gem(0.08, '#5080c0', ca * 0.7, 0.6, sa * 0.7)]
    return o + [L([(0.25, 2.95), (0.1, 3.1), (0.01, 3.5)], 'gold', seg=10)]


@im('gemcase', 0.5)
def _():  # the Thaylen reserve: strongboxes and trays of stones
    o = [rbox(2.0, 2.2, 0.6, 0, 0, 0, 'iron', '#8a8078', 0.03)]
    for i in range(4):
        for j in range(5):
            x, y = -0.72 + i * 0.48, 0.15 + j * 0.4; o += [rbox(0.42, 0.34, 0.04, x, y, 0.31, 'gold', '#b0a090', 0.01, 1), gem(0.05, dk(GEMS[(i + j * 2) % 6], 0.6), x, y + 0.12, 0.35)]
    return o + [rbox(2.15, 0.15, 0.7, 0, 2.2, 0, 'iron', '#8a8078', 0.03)]


@im('model', 0.6)
def _():  # a scale model of the tower city on a table
    o = [L([(0.9, 0), (0.9, 0.1), (0.5, 0.2), (0.4, 0.7), (1.3, 0.8), (1.3, 0.9), (0.01, 0.9)], 'roof', '#a89888', 24)]
    for i in range(10): r = 1.0 - i * 0.085; o.append(L([(r, 0), (r, 0.11), (r * 0.9, 0.12)], 'roof', '#c8b8a0' if i % 2 else '#b0a088', 24, y=0.9 + i * 0.12))
    return o + [L([(0.15, 2.1), (0.01, 2.4)], 'gold', seg=10)]


@im('taverntable', 0.5)
def _():
    o = [L([(0.01, 0.74), (0.7, 0.74), (0.72, 0.77), (0.7, 0.8), (0.01, 0.8)], 'wood', OAK, 20), L([(0.35, 0), (0.35, 0.06), (0.1, 0.15), (0.08, 0.6), (0.2, 0.74)], 'wood', WAL, 10)]
    o += jug(0.1, 0.8, 0.05) + candle(-0.15, 0.8, -0.1) + [q for i in range(4) for q in mug(math.cos(i * 1.7) * 0.45, 0.8, math.sin(i * 1.7) * 0.45)] + plate(0.2, 0.8, -0.4) + loaf(0.2, 0.81, -0.4)
    return o


@im('winetable', 0.5)
def _():
    o = [L([(0.01, 0.7), (0.6, 0.7), (0.62, 0.75), (0.01, 0.75)], 'marble', '#d8d0c4', 20), L([(0.3, 0), (0.3, 0.04), (0.06, 0.15), (0.05, 0.6), (0.15, 0.7)], 'gold', seg=10)]
    for i, c in enumerate(('#d08020', '#d0b030', '#6030a0', '#3040b0')): o += decanter(math.cos(i * 1.57) * 0.15, 0.75, math.sin(i * 1.57) * 0.15, c) + goblet(math.cos(i * 1.57 + 0.7) * 0.42, 0.75, math.sin(i * 1.57 + 0.7) * 0.42)
    return o


@im('pallet', 0.3)
def _(): return [rbox(0.9, 0.12, 1.9, 0, 0, 0, 'cloth', '#8a7a50', 0.05), cover(0.8, 1.0, 0.08, 0.05, 0.13, 0.3, '#5a5048', n=8), L([(0.13, 0), (0.17, 0.3), (0.15, 0.3), (0.12, 0.03)], 'wood', OAK, 10, 0.75, 0, -0.6)]


@im('chains', 0.2, None)
def _():
    o = [rbox(0.9, 0.12, 0.05, 0, 0, 0, 'iron', r=0.01, seg=1)]
    for s in (-1, 1):
        for i in range(9): o.append(at(ring(0.035, 0.01, 0, 'iron', n=8, seg=4), s * 0.35, -0.03 - i * 0.055, 0.05, rx=90, ry=90 * (i % 2)))
        o.append(at(ring(0.07, 0.018, 0, 'iron', n=12, seg=5), s * 0.35, -0.58, 0.05, rx=90))
    return o


@im('cookfire', 0.6)
def _():  # a stew cauldron over coals
    o = [rock(40 + i, (0.18, 0.13, 0.15), 0.3, 1).xf(o=(math.cos(i * 0.63) * 0.6, 0.08, math.sin(i * 0.63) * 0.6)) for i in range(10)]
    o += [S(0.4, 0, 0.08, 0, 'glow', '#c04010', (1, 0.25, 1), 10), L([(0.05, 0.35), (0.3, 0.42), (0.4, 0.65), (0.36, 0.9), (0.4, 0.93), (0.34, 0.93), (0.33, 0.85)], 'iron', seg=16), C(0.33, 0.01, 'plain', '#6a3a1a', 14, y=0.84)]
    return o + [Tb([[math.cos(a) * 0.75, 0, math.sin(a) * 0.75], [0, 1.7, 0]], 0.025, 'iron', seg=5) for a in (0, 2.1, 4.2)] + [C(0.012, 0.6, 'iron', seg=4, y=1.1), Tb([[-0.38, 0.9, 0], [0, 1.15, 0], [0.38, 0.9, 0]], 0.012, 'iron', seg=4, n=6)]


@im('herbs', 0.2, None)
def _():
    o = [C(0.02, 2.0, 'wood', OAK, 6, -1, 0, 0, rz=-90)]
    for i in range(7): x = -0.85 + i * 0.28; o += [L([(0.01, -0.45), (0.09, -0.38), (0.07, -0.2), (0.02, -0.08), (0.01, 0)], 'plain', ['#6a6a3a', '#7a5a3a', '#5a6a48', '#8a7a50'][i % 4], 7, x, 0, 0, sharp=0)]
    return o


@im('dummy', 0.4)
def _(): return [rbox(0.9, 0.08, 0.1, col=OAK), rbox(0.1, 0.08, 0.9, col=OAK), C(0.06, 1.8, 'wood', OAK, 8), C(0.04, 1.2, 'wood', OAK, 6, -0.6, 1.4, 0, rz=-90), L([(0.14, 0.85), (0.24, 1.0), (0.25, 1.35), (0.14, 1.52)], 'cloth', '#e0e0e0', 12, sharp=0), S(0.15, 0, 1.72, 0, 'plain', '#a89870', seg=10), ring(0.25, 0.015, 1.15, 'iron', n=16, seg=4)]
