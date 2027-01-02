"""Builds the modular character kit in Blender.

  PYTHONPATH=<scipy for blender> blender -b --python chars.py -- OUT_DIR [m f c]

Bodies come from MakeHuman (CC0); head.py and hair.py add eyes and hair. Every garment, the
Shardplate, carapace and headgear is modelled here around each body, weighted
to the shared skeleton and given ray-cast occlusion.
"""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for p in os.environ.get('SL_PYLIB', '/tmp/bpy').split(':'): sys.path.append(p)
import numpy as np
import bpy, bmesh
from scipy.spatial import cKDTree
from kit import *
from body import Body, NB, tris, smooth
from rig import BONES, BI, PARENT
from mocap import TRACKS

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else '/tmp/chars'
WHICH = args[1:] or ['m', 'f', 'c']
os.makedirs(OUT, exist_ok=True)

TI = {b: i for i, b in enumerate(TRACKS)}
NT = len(TRACKS)
# Bones the game moves itself so that skirts part around the legs and capes swing: see js/chars.js.
FL, FR, BL, BR, CAPE, CAPE2, FL2, FR2, BL2, BR2 = range(NT, NT + 10)
NW = NT + 10
# and eight more that curl the fingers
FINGERS = [f + s for s in 'LR' for f in ('index', 'index2', 'fingers', 'fingers2')]
# tint slots and surface layers understood by js/chars.js
SLOT = dict(skin=0, main=1, second=2, trim=3, leather=4, metal=5, hair=6, glow=7, under=8, eye=9, shell=10, dark=11, accent=12)
LAYER = dict(skin=0, cloth=1, leather=2, metal=3, shell=4, glow=5, eye=6, hair=7, brocade=8, rough=9, card=10)

B = Body()
T0 = tris(B.quads); TUV = tris(B.quv)
# collapse finger weights into hands
W0 = np.zeros((len(B.W), NT))
for b in BONES:
    k = b
    while k not in TI: k = PARENT[k]
    W0[:, TI[k]] += B.W[:, BI[b]]


from arch import ARCH


def gw(*names): return sum(W0[:NB, TI[n]] for n in names)
def side(*n): return [x + s for x in n for s in 'LR']


class Fig:
    def __init__(s, key):
        s.key = key; s.H, spec = ARCH[key]
        P = B.posed({k: w for k, w in spec.items() if w}, s.H); s.P = P; s.J = P['J']; s.k = s.H / 1.8
        v = P['v'][:NB].copy()
        # Bare hands keep straight fingers on bones of their own; the thumb rests nearer the palm.
        o = v.copy()
        for sd, sg in (('L', 1), ('R', -1)):
            j1 = s.J['thumb' + sd]; w1 = B.W[:NB, BI['thumb' + sd]] + B.W[:NB, BI['thumb2' + sd]]
            R1 = rotm([0, 1, 0], sg * 16) @ rotm([0, 0, 1], -sg * 8)
            o = o + ((o - j1) @ R1.T + j1 - o) * w1[:, None]
        s.open = o
        # Gauntlets are shaped over a relaxed grip.
        for sd, sg in (('L', 1), ('R', -1)):
            for f, a1, a2 in (('index', 35, 45), ('fingers', 45, 55)):
                if sd == 'R': a1, a2 = 70, 80
                j1, j2 = s.J[f + sd], s.J[f + '2' + sd]
                w1, w2 = B.W[:NB, BI[f + sd]], B.W[:NB, BI[f + '2' + sd]]
                R1, R2 = rotm([0, 0, 1], -sg * a1), rotm([0, 0, 1], -sg * a2)
                p2 = (v - j2) @ R2.T + j2; p2 = (p2 - j1) @ R1.T + j1; p1 = (v - j1) @ R1.T + j1
                v = v + (p1 - v) * w1[:, None] + (p2 - v) * w2[:, None]
        # neutral, featureless surface wherever clothing sits
        cov = 1 - np.clip(gw('head', 'neck', *side('hand', 'foreArm')) * 1.5 - 0.3, 0, 1)
        bm_ = M(v, T0); sm_ = taubin(bm_, v, 30)
        g = np.exp(-(((v - (s.J['hips'] + np.array([0, -0.08, 0.1]) * s.k)) / (np.array([0.08, 0.09, 0.1]) * s.k)) ** 2).sum(1))
        sm_ = sm_ + (smooth(sm_, B.adj, 30, 0.6) - sm_) * np.clip(g * 1.5, 0, 1)[:, None]
        v = v + (sm_ - v) * cov[:, None]
        s.v = v; s.n = vnormals(v, T0); s.W = W0[:NB]
        s.tree = cKDTree(v)
        s.cloud = np.concatenate([v, v[T0].mean(1), (v[T0[:, 0]] + v[T0[:, 1]]) / 2])
        s.parts = {}
        f = P['f']; raw = P['raw']
        s.eye = f(raw[B.b.groups['helper-l-eye']]).mean(0)
        s.mouth = f(B.b.joint(raw, 'joint-mouth'))
        hv = v[gw('head') > 0.9]; s.htop = hv[:, 1].max(); s.hc = np.array([0, s.eye[1] + 0.01 * s.k, (hv[:, 2].max() + hv[:, 2].min()) / 2 - 0.008])
        s.hw = np.percentile(hv[:, 0], 96); s.hd = (hv[:, 2].max() - hv[:, 2].min()) / 2
        s.chin = s.eye[1] - 0.115 * s.k * (1.1 if key == 'c' else 1)
        s.waist = s.J['spine'][1] + 0.06 * s.k
        s.hipy = s.J['thighL'][1]; s.knee = s.J['shinL'][1]; s.ankle = s.J['footL'][1]
        s.sh = s.J['upperArmL']; s.el = s.J['foreArmL']; s.wr = s.J['handL']
        s.necky = s.J['neck'][1]
        s.torso_m = gw(*side('upperArm', 'foreArm', 'hand')) < 0.3
        s.cmask = lambda mk: np.concatenate([mk, mk[T0].all(1), mk[T0[:, 0]] & mk[T0[:, 1]]])
        s.ctorso = s.cmask(s.torso_m)

    # ---------- helpers ----------
    def weights(s, v, k=6):
        d, i = s.tree.query(v, k); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
        return (s.W[i] * w[..., None]).sum(1)

    def rigid(s, m, bone):
        w = np.zeros((len(m.v), NT)); w[:, TI[bone]] = 1; m.a['w'] = w; return m

    def add(s, name, m, slot='main', layer='cloth', shade=1.0, bone=None):
        m.normals()
        if 'w' not in m.a:
            if bone: s.rigid(m, bone)
            else: m.a['w'] = s.weights(m.v)
        n = len(m.v)
        for k, val in (('slot', SLOT[slot]), ('layer', LAYER[layer]), ('shade', shade)):
            if k not in m.a: m.a[k] = np.full(n, float(val))
        if m.a['w'].shape[1] < NW: m.a['w'] = np.pad(m.a['w'], ((0, 0), (0, NW - NT)))
        # On cloth the uv channel tells the shader how freely it hangs and how near a hem it is.
        if 'hang' in m.a: m.a['uv'] = m.a.pop('hang')
        elif layer != 'skin': m.a['uv'] = np.zeros((n, 2))
        m.a.setdefault('cut', np.zeros(n))
        s.parts.setdefault(name, []).append(m); return m

    def shell(s, field, off=0.01, sm=6, cuts=(), base=None, ratio=0.5, flare=None, keep=None):
        """Garment cut from the body surface. field(v)->bool per vertex; cuts: list of (point, normal) planes removing the + side."""
        V = s.v if base is None else base
        mask = field(V)
        tm = mask[T0].all(1)
        m = M(V.copy(), T0, w=s.W.copy()).sub(tm)
        # relax and inflate
        x = taubin(m, m.v, sm) if sm else m.v.copy()
        if sm > 8: x = x * 0.3 + smooth_attr(m, x, 8 if sm > 12 else 4) * 0.7
        # never sink under the skin
        n = vnormals(x, m.t)
        o = off(x) if callable(off) else np.full(len(x), off)
        x = x + n * (np.asarray(o) * s.k)[:, None] if np.ndim(o) else x + n * o * s.k
        _, i = s.tree.query(x); d = ((x - s.v[i]) * s.n[i]).sum(1)
        x += s.n[i] * np.maximum(0.004 - d, 0)[:, None]
        m.v = x
        if cuts: m = bisect(m, cuts)
        if flare: m.v = flare(m.v)
        m.n = None
        if ratio < 1: m = decimate(m, ratio)
        return m.normals()

    def ring(s, y, n=32, pad=0.0, band=0.015, cz=None, mask=None):
        """Radii of the convex cross-section of the body at height y."""
        from scipy.spatial import ConvexHull
        mk = s.ctorso if mask is None else s.cmask(mask); V = s.cloud
        for e in (1, 2, 4, 8):
            p = V[mk & (np.abs(V[:, 1] - y) < band * s.k * e)][:, [0, 2]]
            if len(p) > 12: break
        cz = (p[:, 1].max() + p[:, 1].min()) / 2 if cz is None else cz
        q = np.concatenate([p, p * [-1, 1]]) - [0, cz]
        h = q[ConvexHull(q).vertices]; A, Bq = h, np.roll(h, -1, 0)
        ang = np.linspace(0, 2 * math.pi, n, endpoint=False); D = np.stack([np.sin(ang), np.cos(ang)], 1)
        E = Bq - A; den = D[:, None, 0] * E[None, :, 1] - D[:, None, 1] * E[None, :, 0]; den[np.abs(den) < 1e-12] = 1e-12
        t = (A[None, :, 0] * E[None, :, 1] - A[None, :, 1] * E[None, :, 0]) / den
        u = (A[None, :, 0] * D[:, None, 1] - A[None, :, 1] * D[:, None, 0]) / den
        t = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), t, 0).max(1)
        return t + pad * s.k, cz

    def drape(s, y0, y1, flare=0.12, pad=0.02, n=40, rows=10, folds=9, amp=0.012, gap=0.0, gap0=0.0, back=0.0, seed=0, hem=None, depth=1.0, follow=0.75):
        """Skirt or coat tails hanging from y0 to y1. gap opens the front (radians at the hem)."""
        cz = s.ring(s.hipy)[1]
        closed = gap == 0 and gap0 == 0
        cols = n if closed else n + 1
        prev = None; P = np.zeros((rows, cols, 3)); rng = np.random.default_rng(seed); ph = rng.uniform(0, 6, 4)
        F = np.zeros((rows, cols)); H = np.zeros((rows, cols, 2)); L = (y0 - y1) / s.k
        for r in range(rows):
            t = r / (rows - 1); y = y0 + (y1 - y0) * t
            g = gap0 + (gap - gap0) * t ** 0.8
            ang = np.linspace(0, 2 * math.pi, n, endpoint=False) if closed else np.linspace(g, 2 * math.pi - g, cols)
            full, _ = s.ring(max(y, s.knee * 0.6), 64, pad, cz=cz)
            fa = np.linspace(0, 2 * math.pi, 65); rad = np.interp(ang, fa, np.append(full, full[0]))
            if prev is not None: rad = np.maximum(rad, prev + flare * s.k * (y0 - y1) / (rows - 1) * (1.3 - 0.6 * t))
            prev = rad
            # folds of uneven width that wander a little on the way down
            a2 = ang + 0.12 * np.sin(ang * 3 + ph[2]) + 0.05 * t * np.sin(ang * 2 + ph[3])
            wave = np.sin(a2 * folds + ph[0]) + 0.45 * np.sin(a2 * round(folds * 1.7) + ph[1]) * t + 0.35 * np.sin(a2 * 3 + ph[3])
            # broad rounded ridges over narrow valleys
            wave = wave / 1.5; wave = np.where(wave > 0, wave ** 0.7, -((-np.minimum(wave, 0)) ** 1.3) * 1.2)
            f = amp * s.k * t ** 0.9 * wave
            rr = rad + f + 0.004 + amp * s.k * 0.5 * t
            yy = y + (hem(ang) * t ** 2 * s.k if hem else 0) + 0 * ang
            P[r] = np.stack([np.sin(ang) * rr, yy, cz + np.cos(ang) * rr * (1 + (depth - 1) * t) - back * s.k * t], -1)
            F[r] = wave * t ** 0.7
            edge = (1 - t) * L
            side_ = np.minimum(ang - g, 2 * math.pi - g - ang) * rr / s.k if not closed else 9
            H[r, :, 0] = np.clip(t * L / 0.9, 0.02, 1); H[r, :, 1] = np.clip(1 - np.minimum(edge, side_) / 0.2, 0, 1)
        m = grid(P, close=closed).flip()
        m.outward(np.array([0, (y0 + y1) / 2, cz]))
        m.a['shade'] = 1 + 0.22 * F.ravel() * min(1, amp / 0.02); m.a['hang'] = H.reshape(-1, 2)
        s.skirt_w(m, y0, y1, follow)
        return m

    def skirt_w(s, m, y0, y1, follow=0.75):
        """Hanging cloth rides four bones that part around the legs: the front goes with
        whichever leg leads and the back with whichever trails."""
        k = s.k
        drop = (s.hipy + 0.06 * k - m.v[:, 1]) / k
        cz = s.J['thighL'][2]
        f = min(1, follow * 1.2) * sstep(-0.04, 0.35, drop)
        L = sstep(-0.16 * k, 0.16 * k, m.v[:, 0])
        fr = sstep(-0.1 * k, 0.1 * k, m.v[:, 2] - cz)
        w = np.zeros((len(m.v), NW))
        top = s.weights(m.v); top[:, [TI[b] for b in side('upperArm', 'foreArm', 'hand')]] = 0
        top[:, [TI[b] for b in side('thigh', 'shin')]] *= 0.3
        top /= np.maximum(top.sum(1, keepdims=True), 1e-6)
        w[:, :NT] += top * (1 - f)[:, None]
        lo = sstep(s.knee + 0.1 * k, s.knee - 0.15 * k, m.v[:, 1])
        for b, b2, q in ((FL, FL2, L * fr), (FR, FR2, (1 - L) * fr), (BL, BL2, L * (1 - fr)), (BR, BR2, (1 - L) * (1 - fr))):
            w[:, b] = f * q * (1 - lo); w[:, b2] = f * q * lo
        m.a['w'] = w; return m

    def limb(s, a, b, prof, seg=12, pad=0.0, bone=None, arc=None, up=(0, 0, 1), sq=1.0):
        """Sleeve of revolution along a->b. prof: [(t, r)] in metres at 1.8 m scale."""
        a, b = np.asarray(a, float), np.asarray(b, float); prof = np.asarray(prof, float)
        path = a + (b - a) * prof[:, :1]; r = prof[:, 1] * s.k + pad
        if arc is None: m = tube(path, r, seg, cap=False, up=up, squash=sq)
        else:
            _, N, Bn = frames(path, up); ang = np.linspace(arc[0], arc[1], seg)
            P = path[:, None] + (N[:, None] * np.cos(ang)[None, :, None] + Bn[:, None] * np.sin(ang)[None, :, None] * sq) * r[:, None, None]
            m = grid(P); mid = (a + b) / 2; m.outward(mid)
        if bone: s.rigid(m, bone)
        return m

    def fit(s, bone, a, b, ts, **kw):
        return s.limb(a, b, [(t, s.limb_r(bone + 'L', min(max(t, 0.1), 0.9), a, b) * m_ + e) for t, m_, e in ts], **kw)

    def limb_r(s, bone, t, a, b):
        """Radius of the body around a limb at fraction t."""
        c = a + (b - a) * t; ax = norm(b - a); p = s.v[gw(bone) > 0.5] - c; h = p @ ax
        q = p[np.abs(h) < 0.03]; return np.percentile(np.linalg.norm(q - np.outer(q @ ax, ax), axis=1), 90) / s.k if len(q) else 0.05


def bisect(m, cuts):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in m.v]
    for t in m.t:
        try: bm.faces.new([vs[i] for i in t])
        except ValueError: pass
    for co, no, *lim in cuts:
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        if lim:
            fs = [f for f in bm.faces if lim[0](np.array(f.calc_center_median()[:]))]
            geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True, dist=1e-5)
    out = from_bm(bm); bm.free()
    return transfer(m, out)


def tag(m, slot, layer, shade=1.0):
    n = len(m.v); m.a['slot'] = np.full(n, float(SLOT[slot])); m.a['layer'] = np.full(n, float(LAYER[layer])); m.a['shade'] = np.full(n, float(shade)) if np.ndim(shade) == 0 else shade
    return m


def both(s, m, bone):
    """Mirror a left-side piece, binding each half to its own bone."""
    r = m.mirror(); s.rigid(m, bone + 'L'); s.rigid(r, bone + 'R'); return join([m, r])


def rim(m, rows, cols, closed=False, which=-1, r=0.006):
    """Piping along one row of a grid mesh."""
    P = m.v[:rows * cols].reshape(rows, cols, 3)[which]
    if closed: P = np.concatenate([P, P[:1]])
    return tube(P, r, 5, cap=not closed)


# ------------------------------------------------------------------ body
def skin(s):
    key = T0.astype(np.int64) * 100000 + TUV
    uk, inv = np.unique(key.ravel(), return_inverse=True)
    src = (uk // 100000).astype(int); uv = B.b.vt[(uk % 100000).astype(int)].copy(); uv[:, 1] = 1 - uv[:, 1]
    full = M(s.v[src], inv.reshape(-1, 3), s.n[src], uv=uv, w=s.W[src])
    c = s.v[T0].mean(1); wt = s.W[T0].mean(1)
    g = lambda *n: sum(wt[:, TI[x]] for x in n)
    head = g('head', 'neck') > 0.45
    hand = g(*side('hand')) > 0.4
    fore = (g(*side('foreArm')) > 0.4) & ~hand
    upper = (g(*side('upperArm')) > 0.4) & ~fore & ~hand
    s.add('head', full.sub(head), 'skin', 'skin')
    w = np.zeros((NB, NW + len(FINGERS))); w[:, :NT] = s.W
    for i, f in enumerate(FINGERS):
        q = B.W[:NB, BI[f]]; w[:, NW + i] = q; w[:, TI['hand' + f[-1]]] -= q
    w = np.maximum(w, 0)
    free = M(s.open[src], inv.reshape(-1, 3), vnormals(s.open, T0)[src], uv=uv, w=w[src])
    s.add('hands', free.sub(hand), 'skin', 'skin')
    s.add('handR', free.sub(hand & (c[:, 0] < 0)), 'skin', 'skin')
    s.add('forearms', full.sub(fore), 'skin', 'skin')
    s.add('upperarms', full.sub(upper), 'skin', 'skin')


# ------------------------------------------------------------------ clothing
def front(s, x, y, off=0.02):
    m = (np.abs(s.v[:, 0] - x) < 0.02) & (np.abs(s.v[:, 1] - y) < 0.02) & s.torso_m
    z = s.v[m][:, 2].max() if m.any() else 0.12
    return np.array([x, y, z + off * s.k])


def collar(s, h, pad, gap, lift=0.0):
    """A standing collar fitted around the neck, lower at the throat than at the nape."""
    k = s.k; mask = (gw('neck') + gw('head')) > 0.5
    r0, cz = s.ring(s.necky + 0.02 * k, 64, 0.0, mask=mask)
    closed = gap == 0; ang = np.linspace(gap, 2 * math.pi - gap, 24, endpoint=not closed)
    rad = np.interp(ang, np.linspace(0, 2 * math.pi, 65), np.append(r0, r0[0])) + pad * k
    P = []
    for t, e in ((0, 0.022), (0.45, 0.004), (1, 0.003)):
        y = s.necky - 0.03 * k + (lift + h * t) * k - 0.022 * k * np.cos(ang)
        rr = rad + (e if lift == 0 else 0.003) * k
        P.append(np.stack([np.sin(ang) * rr, y, cz + np.cos(ang) * rr], -1))
    m = grid(np.array(P), close=closed).outward([0, s.necky, cz])
    w = np.zeros((len(m.v), NT)); w[:, TI['neck']] = 0.5; w[:, TI['upperChest']] = 0.5; m.a['w'] = w
    return m


def boots(s, bulk=1.0):
    k = s.k; a, kn, toe = s.J['footL'], s.J['shinL'], s.J['toeL']
    fv = s.v[(s.v[:, 0] > 0) & (s.v[:, 1] < a[1] + 0.03)]
    z0, z1 = fv[:, 2].min() - 0.01, fv[:, 2].max() + 0.02 * k; cx = fv[:, 0].mean(); hw = np.ptp(fv[:, 0]) / 2 + 0.008
    zs = np.linspace(z0, z1, 9); P = []
    ang = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    for i, z in enumerate(zs):
        t = i / 8; hgt = np.interp(t, [0, 0.15, 0.4, 0.7, 0.92, 1], [0.07, 0.12, 0.12, 0.07, 0.05, 0.03]) * k * bulk
        wd = hw * np.interp(t, [0, 0.15, 0.6, 0.9, 1], [0.6, 0.85, 1.05, 0.85, 0.4]) * bulk
        x = np.cos(ang) * wd; y = np.maximum(np.sin(ang), -0.6) / 1.6 * hgt + 0.6 / 1.6 * hgt
        P.append(np.stack([cx + x, y, np.full(12, z)], -1))
    foot = grid(np.array(P), True, True, True).outward()
    r = s.limb_r('shinL', 0.35, kn, a)
    top = kn + (a - kn) * 0.18
    shaft = s.limb(top, a + [0, -0.03, 0], [(0, r * 1.1 * bulk), (0.03, r * 1.22 * bulk), (0.15, r * 1.2 * bulk), (0.17, r * 1.1 * bulk), (0.6, r * 0.92 * bulk), (1, r * 0.85 * bulk)], 12)
    shaft.v[:, 0] += (cx - a[0]) * 0.5
    m = join([s.rigid(foot, 'footL'), s.rigid(shaft, 'shinL')])
    r_ = m.mirror(); r_.a['w'][:, [TI['footL'], TI['shinL'], TI['footR'], TI['shinR']]] = r_.a['w'][:, [TI['footR'], TI['shinR'], TI['footL'], TI['shinL']]]
    return join([m, r_])


def cape_pivot(s):
    back = s.v[s.torso_m & (np.abs(s.v[:, 1] - s.J['upperChest'][1]) < 0.05)][:, 2].min()
    return np.array([0, s.necky - 0.06 * s.k, back - 0.04 * s.k])


def cape(s):
    """A cloak gathered at the collar, lying over the shoulder blades and falling in folds."""
    k = s.k; rows, cols = 22, 49; P = np.zeros((rows, cols, 3)); F = np.zeros((rows, cols)); H = np.zeros((rows, cols, 2))
    piv = cape_pivot(s); back = piv[2] + 0.04 * k
    y0, y1 = s.necky - 0.015 * k, 0.3 * k
    nv = s.v[(gw('neck') > 0.5)]; ncz = (nv[:, 2].max() + nv[:, 2].min()) / 2; nr = np.percentile(np.hypot(nv[:, 0], nv[:, 2] - ncz), 80) + 0.04 * k
    u = np.linspace(-1, 1, cols)
    for r in range(rows):
        t = (r / (rows - 1)) ** 1.15; y = y0 + (y1 - y0) * t
        # over the shoulders the cloth wraps the body; below, it hangs as a shallow arc
        wrap = sstep(0.16, 0.0, t)
        wd = (0.17 + 0.2 * t ** 0.6) * k
        wave = np.sin(u * 11 + 0.6 + t) * 0.65 + np.sin(u * 19 + 2 + t * 2) * 0.3 + np.sin(u * 5 + 1) * 0.25
        fold = (0.004 + 0.035 * t) * k * wave
        x = u * wd; z = back - (0.06 + 0.16 * t) * k + (0.04 + 0.06 * (1 - t)) * k * u * u - fold
        a = math.pi + u * 2.0; rr = nr + 0.02 * k
        cx, cz_ = np.sin(a) * rr * 1.15, ncz + np.cos(a) * rr
        P[r] = np.stack([x + (cx - x) * wrap, y - 0.03 * k * u * u * wrap + 0 * u, z + (cz_ - z) * wrap], -1)
        F[r] = wave * t; H[r, :, 0] = np.clip(t, 0.02, 1); H[r, :, 1] = np.clip(1 - np.minimum((1 - t) * (y0 - y1), (1 - np.abs(u)) * wd) / k / 0.2, 0, 1)
    m = grid(P).outward([0, 1, 1]); m.a['shade'] = 1 + 0.15 * F.ravel(); m.a['hang'] = H.reshape(-1, 2)
    d = (piv[1] - m.v[:, 1]) / k
    a = sstep(-0.02, 0.12, d); b = sstep(0.35, 0.75, d)
    w = np.zeros((len(m.v), NW)); w[:, TI['upperChest']] = 1 - a; w[:, CAPE] = a * (1 - b); w[:, CAPE2] = a * b
    m.a['w'] = w; return m


# ------------------------------------------------------------------ armour
def plate_seg(s, a, b, t0, t1, r0, r1, bone, seg=12, bulge=1.08, sq=1.0, arc=None, up=(0, 0, 1), keel=0.0):
    """A crisp-edged armour segment along a limb."""
    L = t1 - t0; e = 0.05 * L
    prof = [(t0, r0 * 0.86), (t0 + e * 0.5, r0 * 1.06), (t0 + e * 1.5, r0 * 1.06), (t0 + e * 2, r0), (t0 + L * 0.45, (r0 + r1) / 2 * bulge), (t1 - e * 2, r1), (t1 - e * 1.5, r1 * 1.07), (t1 - e * 0.5, r1 * 1.07), (t1, r1 * 0.86)]
    m = s.limb(a, b, prof, seg, sq=sq, arc=arc, up=up)
    if keel:
        ax = norm(np.asarray(b) - a); rel = m.v - a; rad = rel - np.outer(rel @ ax, ax); d = norm(rad) @ norm(up)
        m.v = m.v + norm(rad) * (keel * s.k * np.maximum(d, 0) ** 10)[:, None]; m.n = None
    return both(s, autosmooth(m, 50), bone)


def cuirass(s, y0, y1, pad, keel=0.02, n=32, rows=10, chest=0.0, lip=0.0):
    k = s.k; ang = np.linspace(0, 2 * math.pi, n, endpoint=False); P = []; cz = s.ring(s.J['chest'][1])[1]
    ts = np.linspace(0, 1, rows); R = np.array([s.ring(y0 + (y1 - y0) * t, n, pad, cz=cz)[0] for t in ts])
    for _ in range(4): R[1:-1] = np.maximum(R[1:-1], (R[:-2] + R[1:-1] * 2 + R[2:]) / 4) * 0.5 + (R[:-2] + R[1:-1] * 2 + R[2:]) / 8
    fr = np.maximum(np.cos(ang), 0)
    for i, t in enumerate(ts):
        y = y0 + (y1 - y0) * t
        r = R[i] + (keel * fr ** 10 + chest * fr ** 1.5 * math.sin(min(t * 1.1, 1) * math.pi) ** 0.7 + lip * (1 - t)) * k
        if i == rows - 1: r = r * 0.96
        P.append(np.stack([np.sin(ang) * r, np.full(n, y) - 0.035 * k * fr ** 6 * (1 - t), cz + np.cos(ang) * r], -1))
    P.insert(0, P[0] * [0.93, 1, 0.93] + [0, 0.004, cz * 0.07])
    m = grid(np.array(P), True).outward([0, (y0 + y1) / 2, cz])
    w = s.weights(m.v, 12); w[:, [TI[b] for b in side('upperArm', 'foreArm', 'hand', 'thigh')]] = 0; w /= w.sum(1, keepdims=True); m.a['w'] = w
    return autosmooth(m, 55)


def pauldron(s, size=1.0, layers=3, spike=0.0):
    k = s.k * size; out = []
    for i in range(layers):
        r = (0.12 - i * 0.014) * k
        prof = [(r * 1.0, -r * 0.32), (r * 1.08, -r * 0.3), (r * 1.08, -r * 0.22), (r * 1.0, -r * 0.18), (r * 0.93, r * 0.15), (r * 0.72, r * 0.45), (r * 0.4, r * 0.62), (0.001, r * 0.68)]
        d = lathe(prof, 18).xf(s=(1.05, 0.9, 1.12))
        d.v[:, 1] += 0.012 * k * np.exp(-(d.v[:, 2] / (0.02 * k)) ** 2) * (d.v[:, 1] > 0)
        d = autosmooth(d, 50).xf(rotm([0, 0, 1], -28 - i * 20), s.sh + np.array([0.0 + i * 0.05, 0.03 - i * 0.022, 0]) * [k, k, k])
        out.append(d)
    if spike: out.append(tube(spline([s.sh + [0.0, 0.07, 0], s.sh + np.array([0.05, 0.15, -0.02]) * k, s.sh + np.array([0.06, 0.1 + spike, -0.07]) * k], 6), np.linspace(0.028, 0.002, 6) * k, 6))
    m = join(out); w = np.zeros((len(m.v), NT)); f = 0.45 + 0.4 * sstep(s.sh[0] - 0.05, s.sh[0] + 0.12, m.v[:, 0])
    w[:, TI['upperArmL']] = f; w[:, TI['shoulderL']] = 1 - f; m.a['w'] = w
    r = m.mirror(); r.a['w'] = np.zeros_like(w); r.a['w'][:, TI['upperArmR']] = f; r.a['w'][:, TI['shoulderR']] = 1 - f
    return join([m, r])


def tassets(s, n=10, rows=3, length=0.09, pad=0.05, slot='metal', layer='metal', point=0.0):
    k = s.k; out = []; y = s.waist - 0.04 * k
    r0, cz = s.ring(s.hipy, 64, pad); rw, _ = s.ring(y, 64, pad, cz=cz)
    for j in range(rows):
        for i in range(n):
            a = (i + 0.5 * (j % 2) + 0.5) / n * 2 * math.pi; q = int(a / (2 * math.pi) * 64) % 64
            r = max(rw[q] + (r0[q] - rw[q]) * min(1, (j + 0.7) / 2), rw[q]) + j * 0.008 * k
            wd = math.pi * r / n * 1.12; P = []
            for v in np.linspace(0, 1, 4):
                row = []
                for u in np.linspace(-1, 1, 5):
                    ww = wd * (1 - point * v ** 2) * (1 + 0.1 * v)
                    aa = a + u * ww / r; rr = r + (v * 0.012 + 0.008 * (1 - abs(u))) * k
                    row.append([math.sin(aa) * rr, y - (j * length * 0.75 + v * length * (1.15 - 0.25 * abs(u) * (1 - point))) * k, cz + math.cos(aa) * rr])
                P.append(row)
            g = grid(np.array(P)).outward([0, y - 0.1, cz]); g.a['shade'] = np.repeat(np.linspace(0.6, 1.05, 4), 5); out.append(g)
    m = s.skirt_w(join(out), s.waist + 0.05, s.knee - 0.1, 0.7); sh = m.a['shade'].copy(); tag(m, slot, layer); m.a['shade'] = sh
    return m


def helmet(s, kind='plate'):
    k = s.k; c = s.hc + [0, -0.005, 0.0]; rx, ry_, rz = s.hw + 0.028 * k, s.htop - c[1] + 0.028 * k, s.hd + 0.022 * k
    out = []
    if kind == 'plate':
        # angular great helm: (half width, half depth, y, keel) sections
        secs = [(0.72, 0.8, -1.3, 0.3), (0.8, 0.92, -1.15, 0.8), (0.95, 1.0, -0.75, 1.0), (1.03, 1.02, -0.3, 1.0), (1.04, 1.03, -0.05, 0.8), (1.0, 1.0, 0.0, 0.6), (1.0, 1.0, 0.14, 0.6),
                (1.07, 1.08, 0.18, 0.9), (1.05, 1.05, 0.3, 0.8), (0.95, 0.97, 0.55, 0.6), (0.72, 0.78, 0.82, 0.5), (0.38, 0.45, 0.98, 0.4), (0.02, 0.05, 1.03, 0)]
        ang = np.linspace(0, 2 * math.pi, 24, endpoint=False); P = []
        for w_, d_, y, kl in secs:
            ca, sa = np.cos(ang), np.sin(ang); fr = np.maximum(ca, 0)
            x = sa * w_ * rx * (1 - 0.25 * fr ** 2 * kl); z = ca * d_ * rz + 0.035 * k * kl * fr ** 6
            P.append(np.stack([x, np.full(24, y * ry_) - 0.02 * k * fr ** 4 * (y < 0.3), z], -1) + c)
        P = np.array(P)
        out.append(tag(autosmooth(grid(P, True).outward(c), 45), 'metal', 'metal'))
        vis = grid(P[5:7][:, list(range(19, 24)) + list(range(0, 6))] * [1.0, 1, 1.0] + (P[5:7][:, list(range(19, 24)) + list(range(0, 6))] - c) * [0.02, 0, 0.02])
        out.append(tag(vis.outward(c), 'glow', 'glow'))
        crest = tube(spline([c + [0, ry_ * 0.75, rz * 0.75], c + [0, ry_ * 1.05, rz * 0.1], c + [0, ry_ * 1.0, -rz * 0.7], c + [0, ry_ * 0.75, -rz * 1.45]], 10),
                     np.stack([np.full(10, 0.007 * k), np.array([0.4, 1, 1.5, 1.9, 2.1, 2.1, 1.9, 1.5, 1, 0.2]) * 0.016 * k], 1), 6, up=(0, 1, 0))
        out.append(tag(crest, 'trim', 'metal'))
        for sg in (1, -1):
            fin = tube(spline([c + [sg * rx * 0.98, ry_ * 0.1, rz * 0.2], c + [sg * rx * 1.2, ry_ * 0.35, -rz * 0.5], c + [sg * rx * 1.25, ry_ * 0.8, -rz * 1.25]], 7),
                       np.stack([np.full(7, 0.006 * k), np.array([1, 1.6, 1.8, 1.6, 1.2, 0.7, 0.1]) * 0.018 * k], 1), 6, up=(0, 1, 0))
            out.append(tag(fin, 'trim', 'metal'))
    elif kind == 'cap':
        prof = [(1.12, 0.22), (1.08, 0.32), (0.95, 0.62), (0.6, 0.92), (0.01, 1.08)]
        out.append(tag(lathe(prof, 18).xf(s=(rx, ry_, rz), o=c), 'metal', 'metal'))
        out.append(tag(lathe([(1.1, 0.18), (1.15, 0.25), (1.1, 0.33)], 18).xf(s=(rx, ry_, rz), o=c), 'trim', 'metal'))
        out.append(tag(tube([c + [0, ry_ * 1.0, 0], c + [0, ry_ * 1.35, -0.01]], [0.015 * k, 0.002], 6), 'trim', 'metal'))
        out.append(tag(lathe([(1.25, -1.0), (1.08, -0.4), (1.05, 0.25)], 14, a0=math.pi / 2 - 1.9, a1=math.pi / 2 + 1.9).xf(s=(rx, ry_, rz), o=c), 'second', 'leather'))
    return s.rigid(join(out), 'head')


def armour(s):
    k = s.k; sh, el, wr = s.sh, s.el, s.wr; hp, kn, an = s.J['thighL'], s.J['shinL'], s.J['footL']
    ru, rf, rt, rs = s.limb_r('upperArmL', 0.5, sh, el), s.limb_r('foreArmL', 0.3, el, wr), s.limb_r('thighL', 0.5, hp, kn), s.limb_r('shinL', 0.3, kn, an)
    rw = s.limb_r('foreArmL', 0.85, el, wr); rk = s.limb_r('shinL', 0.12, kn, an); ra = s.limb_r('shinL', 0.85, kn, an)
    # soldier's half armour
    s.add('cuirass', cuirass(s, s.waist - 0.02, s.necky - 0.06 * k, 0.035, 0.02, chest=0.015), 'metal', 'metal')
    s.add('cuirass', pauldron(s, 0.8, 2), 'metal', 'metal')
    s.add('cuirass', tassets(s, 12, 2, 0.1, 0.04, 'leather', 'leather', 0.2))
    s.add('cap', helmet(s, 'cap'))

    # Shardplate
    A = lambda m, slot='metal', layer='metal', sh_=1.0: s.add('plate', m, slot, layer, sh_)
    cy = s.J['chest'][1] - 0.03 * k
    A(cuirass(s, cy, s.necky - 0.035 * k, 0.06, 0.035, chest=0.035, n=36, rows=12))
    y0 = s.waist - 0.07 * k; st = (cy - y0) / 3
    for i in range(3):
        A(cuirass(s, y0 + i * st, y0 + (i + 1.25) * st, 0.04 + i * 0.004, 0.025, rows=4, lip=0.014), sh_=0.8 + 0.07 * i)
    A(collar(s, 0.045, 0.035, 0.0), 'metal', sh_=0.8)
    A(pauldron(s, 1.08, 3))
    A(plate_seg(s, sh, el, 0.35, 0.93, ru * 1.4, ru * 1.25, 'upperArm'))
    A(both(s, autosmooth(lathe([(0.001, -1), (0.7, -0.7), (1, 0), (0.7, 0.7), (0.001, 1.3)], 10).xf(s=ru * 1.2 * k).xf(rotm([1, 0, 0], -90), el), 40), 'foreArm'), sh_=0.8)
    A(plate_seg(s, el, wr, 0.1, 0.97, rf * 1.5, rw * 1.6, 'foreArm', bulge=1.12, keel=0.012, up=(0, 1, 0)))
    gaunt = s.shell(lambda v: gw(*side('hand')) > 0.3, 0.012, 3, ratio=0.12); A(gaunt, sh_=0.8)
    A(tassets(s, 12, 3, 0.085, 0.06))
    A(plate_seg(s, hp, kn, 0.2, 0.9, rt * 1.22, rk * 1.3, 'thigh', keel=0.012))
    A(both(s, autosmooth(lathe([(0.001, -0.6), (0.8, -0.4), (1, 0), (0.75, 0.6), (0.001, 1.1)], 10).xf(s=(rk * 1.05 * k, rk * 0.8 * k, rk * 1.3 * k)).xf(rotm([1, 0, 0], 90), kn + [0, 0, 0.04 * k]), 40), 'shin'), sh_=1.15)
    A(plate_seg(s, kn, an, 0.1, 0.93, rs * 1.3, ra * 1.45, 'shin', bulge=1.1, keel=0.015))
    A(boots(s, 1.15), sh_=0.85)
    r_, cz = s.ring(s.J['upperChest'][1], 32, 0.06, cz=s.ring(s.J['chest'][1])[1])
    gem = lathe([(0.001, -1), (1, 0), (0.001, 1)], 6).flat().xf(s=(0.014 * k, 0.012 * k, 0.02 * k)).xf(rotm([1, 0, 0], 90), (0, s.J['upperChest'][1], cz + r_[0] + 0.07 * k))
    A(s.rigid(gem, 'upperChest'), 'glow', 'glow')
    s.add('helm', helmet(s, 'plate'))

    # warform carapace: overlapping organic plates
    def C(m, name='carapace', sh_=1.0): return s.add(name, m, 'shell', 'shell', sh_)
    C(cuirass(s, cy, s.necky - 0.05 * k, 0.03, 0.03, chest=0.03, n=28))
    for i in range(4):
        C(cuirass(s, y0 + i * st * 0.75, y0 + (i + 1.4) * st * 0.75, 0.018 + i * 0.002, 0.02, n=24, rows=4, lip=0.016), sh_=0.75 + 0.07 * i)
    for i in range(5):
        y = s.necky - 0.08 * k - i * 0.09 * k; z = s.v[(np.abs(s.v[:, 1] - y) < 0.03) & (np.abs(s.v[:, 0]) < 0.04)][:, 2].min() - 0.03 * k
        C(s.rigid(tube([[0, y, z + 0.02], [0, y + 0.03, z - 0.06 * k], [0, y + 0.08 * k, z - 0.1 * k]], [0.03 * k, 0.018 * k, 0.002], 6), 'upperChest' if i < 2 else 'chest'))
    C(pauldron(s, 1.05, 3, 0.08))
    C(plate_seg(s, sh, el, 0.4, 0.9, ru * 1.25, ru * 1.15, 'upperArm', 10))
    C(plate_seg(s, el, wr, 0.1, 0.95, rf * 1.45, rw * 1.5, 'foreArm', 10, 1.2))
    C(both(s, tube(spline([el + (wr - el) * 0.5 + [0, 0, -0.05], el + [0.02, 0.02, -0.1], el + [-0.1, 0.03, -0.14]], 6), np.linspace(0.025, 0.002, 6) * k, 6), 'foreArm'))
    C(plate_seg(s, hp, kn, 0.25, 0.85, rt * 1.15, rk * 1.2, 'thigh', 10))
    C(plate_seg(s, kn, an, 0.08, 0.9, rs * 1.35, ra * 1.4, 'shin', 10, 1.2))
    C(both(s, tube([kn + [0, 0, 0.06], kn + [0, 0.06, 0.13], kn + [0, 0.14, 0.15]], [0.04 * k, 0.025 * k, 0.003], 6), 'shin'))
    C(tassets(s, 9, 2, 0.1, 0.04, 'shell', 'shell', 0.8))
    # Fused: long spines and trailing robes
    sp = []
    for i in range(6):
        y = s.necky - 0.05 - i * 0.08 * k; z = s.v[(np.abs(s.v[:, 1] - y) < 0.02) & (np.abs(s.v[:, 0]) < 0.03)][:, 2].min()
        L = (0.35 - i * 0.04) * k
        sp.append(s.rigid(tube(spline([[0, y, z + 0.02], [0, y + L * 0.3, z - L * 0.6], [0, y + L * 0.8, z - L]], 7), np.linspace(0.035, 0.002, 7) * k, 6), 'upperChest' if i < 3 else 'chest'))
    for sg in (1, -1):
        c = s.hc
        sp.append(s.rigid(tube(spline([c + [sg * 0.06, 0.06, 0.02], c + [sg * 0.14, 0.16, -0.05], c + [sg * 0.16, 0.34, -0.2]], 8), np.linspace(0.03, 0.002, 8) * k, 6), 'head'))
        sp.append(s.rigid(tube(spline([sh * [sg, 1, 1] + [0, 0.08, 0], sh * [sg, 1, 1] + [sg * 0.1, 0.25, -0.05], sh * [sg, 1, 1] + [sg * 0.12, 0.45, -0.15]], 8), np.linspace(0.04, 0.002, 8) * k, 6), 'shoulder' + ('L' if sg > 0 else 'R')))
    s.add('spines', join(sp), 'shell', 'shell', 0.8)
    tr = s.drape(s.waist, -0.1, 0.12, 0.05, 48, 12, 9, 0.035, gap=0.9, gap0=0.3, seed=8, follow=0.6, back=0.2, hem=lambda a: 0.12 * np.sin(a * 7))
    s.add('train', tr, 'accent', 'cloth')


def headgear(s):
    k = s.k; c = s.hc; rx, ry_, rz = s.hw, s.htop - c[1], s.hd
    H = lambda n, m, slot='main', layer='cloth', sh_=1.0: s.add(n, s.rigid(m, 'head'), slot, layer, sh_)
    # hood
    P = []
    for t in np.linspace(0, 1, 10):
        row = []
        for u in np.linspace(0, 1, 17):
            a = 0.75 + 0.25 * t + u * (2 * math.pi - 1.5 - 0.5 * t)
            pol = 0.05 + t * 2.3; r = 1.25 + 0.5 * max(t - 0.6, 0)
            row.append(c + np.array([math.sin(a) * math.sin(pol) * rx * r * 1.1, math.cos(pol) * ry_ * 1.25 - max(t - 0.7, 0) * 0.25 * k, math.cos(a) * math.sin(pol) * rz * r - 0.02 * t]))
        P.append(row)
    H('hood', grid(np.array(P)).outward(c), 'accent', 'rough')
    # wide hat (Veil) and scholar's cap
    H('hat', lathe([(0.1, 0.0), (0.19, -0.005), (0.195, 0.004), (0.112, 0.02), (0.1, 0.1), (0.07, 0.125), (0.001, 0.115)], 24).xf(s=k).xf(rotm([1, 0, 0], -8), c + [0, ry_ * 0.55, 0]), 'second', 'leather')
    H('hat', lathe([(0.112, 0.02), (0.108, 0.045)], 24).xf(s=k).xf(rotm([1, 0, 0], -8), c + [0, ry_ * 0.55, 0]), 'trim', 'cloth')
    H('fez', lathe([(1.08, 0.35), (1.1, 0.9), (1.0, 1.35), (0.01, 1.4)], 18).xf(s=(rx * 1.05, ry_, rz * 1.02), o=c + [0, 0.01, -0.005]), 'accent', 'brocade')
    # crown: a band fitted around the brow over the hair, with slim points
    n = 40; ang = np.linspace(0, 2 * math.pi, n, endpoint=False); y0 = s.eye[1] + 0.062 * k
    rad, cz = s.ring(y0, n, 0.0, 0.012, mask=gw('head') > 0.5); rad = rad + 0.016 * k
    ringp = lambda dy, dr: np.stack([np.sin(ang) * (rad + dr * k), y0 + dy * k - 0.012 * k * np.cos(ang), cz + np.cos(ang) * (rad + dr * k)], -1)
    band = grid(np.array([ringp(-0.002, -0.006), ringp(0, 0), ringp(0.004, 0.002), ringp(0.016, 0.003), ringp(0.02, 0.001), ringp(0.022, -0.006)]), True).outward([0, y0, cz])
    H('crown', band, 'trim', 'metal')
    top = ringp(0.016, 0.001)
    for i in range(-4, 5):
        p = top[i * 2 % n]; hgt = (0.045 - abs(i) * 0.007) * k; o = norm([p[0], 0, p[2] - cz])
        H('crown', tube([p, p + [0, hgt * 0.5, 0] + o * 0.004 * k, p + [0, hgt, 0] + o * 0.008 * k], [0.007 * k, 0.005 * k, 0.0008], 6, squash=0.5, up=tuple(o)), 'trim', 'metal')
    g0 = ringp(0.01, 0.004)[0]
    H('crown', sphere(0.007 * k, 8, 6, (1, 1.2, 0.6)).xf(o=g0), 'glow', 'glow')
    # face wrap
    H('mask', lathe([(0.8, -1.15), (1.08, -0.7), (1.1, -0.15)], 18).xf(s=(rx * 1.02, ry_, rz * 1.08), o=c + [0, 0, 0.012]), 'dark', 'rough')
    # Cryptic head: a knot of interlocking lines
    rng = np.random.default_rng(3); ms = []
    for i in range(9):
        R = rotm(rng.normal(size=3), rng.uniform(0, 360)); a = np.linspace(0, 2 * math.pi, 25)
        r = (0.1 + 0.03 * np.sin(a * (3 + i % 4))) * k
        ms.append(tube(np.stack([np.cos(a) * r, np.sin(a) * r, 0.02 * np.sin(a * 5)], 1) @ R.T + c + [0, 0.03, 0], 0.006 * k, 4, cap=False))
    H('cryptic', join(ms), 'dark', 'metal')


# Tailored garments and armour live in files of their own and share these helpers.
for _f in ('tailor.py', 'armoury.py'):
    _p = os.path.join(os.path.dirname(os.path.abspath(__file__)), _f)
    if os.path.exists(_p): exec(compile(open(_p, encoding='utf8').read(), _p, 'exec'), globals())


# ------------------------------------------------------------------ output
def build(key):
    s = Fig(key)
    skin(s); clothing(s); headgear(s)
    if key != 'c': armour(s)
    body = M(s.v, T0, s.n)
    occ_body = decimate(body, 0.3)
    out = {}; hipL, hipR = s.J['thighL'], s.J['thighR']; cp = cape_pivot(s)
    knL, knR = s.J['shinL'], s.J['shinR']
    J = [s.J[b] for b in TRACKS] + [hipL, hipR, hipL, hipR, cp, cp - [0, 0.55 * s.k, 0.03 * s.k], knL, knR, knL, knR] + [s.J[f] for f in FINGERS]
    meta = {'joints': [[round(float(x), 4) for x in j] for j in J], 'height': s.H, 'parts': {}}
    for name, ms in s.parts.items():
        m = join(ms)
        if name in ('head', 'hands', 'handR', 'forearms', 'upperarms'):
            occlusion(m, body if name == 'head' else M(s.open, T0) if name in ('hands', 'handR') else occ_body, 0.08, 16, strength=0.6)
        else:
            occlusion(m, join([occ_body, m]), 0.25, 12, strength=0.9)
        out[name] = m
        print(f'  {key}.{name}: {len(m.t)} tris', flush=True)
    np.savez(f'{OUT}/{key}.npz', **{f'{n}|{f}': getattr(m, f) if f in 'vtn' else m.a[f] for n, m in out.items() for f in ('v', 't', 'n', 'uv', 'w', 'slot', 'layer', 'shade', 'ao', 'cut')})
    json.dump(meta, open(f'{OUT}/{key}.json', 'w'))
    return s, out


if __name__ == '__main__':
    for k in WHICH: build(k)
