"""Groomed hair and beards: clumps of strands grown over a head's scalp and jaw and laid out as cards."""
import numpy as np
from PIL import Image, ImageDraw
from lib import *
from mesh import Part

# Shared strand atlas, greyscale with alpha. Strands run down each cell.
# 0 dense  1 medium  2 wispy  3 wavy  4 curly  5 short  6 fine  7 solid
CELLS = 8


def strand_atlas():
    S = 1024; cw = S // CELLS; SS = 2; rng = np.random.default_rng(11)
    A = Image.new('L', (S * SS, S * SS), 0); C = Image.new('L', (S * SS, S * SS), 0)
    da, dc = ImageDraw.Draw(A), ImageDraw.Draw(C)
    def strand(cell, x0, L, val, width=2, wave=0., freq=3., curl=0., drift=0., alpha=255, ph=None, y0=0.):
        n = 48; t = np.linspace(0, 1, n); ph = rng.uniform(-.5, .5) if ph is None else ph
        x = x0 + drift * t ** 1.2 + wave * np.sin(t * freq * 6.28 + ph) * (.3 + t); y = y0 + t * L
        if curl: x = x + curl * np.cos(t * freq * 6.28 + ph); y = y + curl * .6 * np.sin(t * freq * 6.28 + ph) * cw / S
        X = (cell * cw + np.clip(x, .02, .98) * cw) * SS; Y = np.clip(y, 0, .995) * S * SS
        for i in range(n - 1):
            k = t[i]; w = max(1, int(round(width * (1 - .65 * k ** 2))))
            a = int(alpha * min(1, (1 - k) * 4) * min(1, .35 + k * 10))
            v = int(np.clip(val * (.7 + .4 * k) + 12 * np.sin(k * 11 + ph * 3), 1, 255))
            seg = [(X[i], Y[i]), (X[i + 1], Y[i + 1])]; da.line(seg, fill=a, width=w); dc.line(seg, fill=v, width=w)
    def clump(cell, n, width, Lr, gather=.5, groups=5, **k):
        cs = rng.uniform(.25, .75, groups); phs = rng.uniform(0, 6.28, groups); ls = rng.uniform(*Lr, groups)
        for i in range(n):
            g = i % groups; x0 = np.clip(rng.normal(.5, .22), .04, .96)
            strand(cell, x0, np.clip(ls[g] * rng.uniform(.75, 1.05), .3, 1), rng.normal(150, 30), width, drift=(cs[g] - x0) * gather * rng.uniform(.5, 1), ph=phs[g] + rng.normal(0, .25), **k)
    clump(0, 420, 3, (.7, 1), .4, wave=.012)
    clump(1, 220, 3, (.6, 1), .65, wave=.02)
    clump(2, 70, 2, (.5, 1), .5, wave=.05, freq=1.5)
    clump(3, 260, 3, (.7, 1), .75, wave=.1, freq=2.2)
    for i in range(160): strand(4, rng.uniform(.15, .85), rng.uniform(.6, 1), rng.normal(150, 35), 3, curl=rng.uniform(.06, .12), freq=rng.uniform(5, 8), ph=rng.uniform(0, 6.28))
    for i in range(300): strand(5, rng.uniform(.05, .95), rng.uniform(.4, 1), rng.normal(150, 35), 4, wave=.05, freq=1.2, drift=rng.normal(0, .12))
    clump(6, 160, 2, (.5, 1), .3, wave=.03, freq=2)
    A = np.asarray(A.resize((S, S), Image.LANCZOS), np.float32) / 255; C = np.asarray(C.resize((S, S), Image.LANCZOS), np.float32) / 255
    st = noise(S, (40, .8), 3, cw) * .6 + noise(S, (80, 4), 4, cw) * .5
    C[:, 7 * cw:] = np.clip(.55 + st * .12, 0, 1); A[:, 7 * cw:] = 1
    for c in range(7):
        sl = slice(c * cw, (c + 1) * cw); C[:, sl] = fill(C[:, sl], A[:, sl] > .3)
        A[:, sl] *= ss(0, .1, np.minimum(np.arange(cw), cw - 1 - np.arange(cw)) / cw)[None]
    return np.stack([C, C, C, np.clip(A * 1.3, 0, 1)], -1)


class Cards:
    def __init__(s): s.V, s.N, s.UV, s.T, s.AO, s.SW, s.R = [], [], [], [], [], [], []; s.n = 0
    def add(s, P, N, width, cell, ao=(.6, 1.), sway=(0, 1), root=None, twist=0., taper=.5):
        """One ribbon along points P (k,3) facing along N (k,3)."""
        k = len(P); d = norm(np.gradient(P, axis=0)); side = norm(np.cross(d, N))
        if twist: side = norm(side + norm(np.cross(side, d)) * twist)
        t = np.linspace(0, 1, k); w = width * (1 - (1 - taper) * t) * (.6 + .4 * ss(0, .25, t))
        u0, u1 = (cell + .03) / CELLS, (cell + .97) / CELLS; vv = 1 - (.004 + t * .99)
        i = np.arange(k - 1); T = np.concatenate([np.stack([i, i + k, i + k + 1], 1), np.stack([i, i + k + 1, i + 1], 1)])
        s.V.append(np.concatenate([P - side * w[:, None] / 2, P + side * w[:, None] / 2])); s.N.append(np.concatenate([N, N]))
        s.UV.append(np.concatenate([np.stack([np.full(k, u0), vv], 1), np.stack([np.full(k, u1), vv], 1)])); s.T.append(T + s.n); s.n += 2 * k
        s.AO.append(np.tile(mix(ao[0], ao[1], t), 2)); s.SW.append(np.tile(mix(sway[0], sway[1], t), 2)); s.R.append(np.tile(P[0] if root is None else root, (2 * k, 1)))
    def part(s, name):
        V = np.concatenate(s.V); p = Part(name, V, np.concatenate(s.T), np.concatenate(s.UV), rigid(len(V), 'head'), np.concatenate(s.N), kind='hair', alpha=True)
        p.ao = np.concatenate(s.AO); p.aux = np.concatenate(s.SW); p.roots = np.concatenate(s.R); p.auv = np.stack([p.uv[:, 0], 1 - p.uv[:, 1]], 1); p.shared = True
        return p


class Scalp:
    """The surface hair grows from, as a radial shell around the middle of the skull."""
    def __init__(s, h):
        s.c = h.skull + [0, -.01 * h.k, 0]; s.k = k = h.k; s.NA, s.NE = 72, 40
        az = np.linspace(-np.pi, np.pi, s.NA, endpoint=False); el = np.linspace(-1.3, np.pi / 2, s.NE)
        A, E = np.meshgrid(az, el); d = s.dir(A, E).reshape(-1, 3)
        t, hit, _ = h.bvh.cast(s.c + d * .4, -d, .4); R = np.minimum(np.where(hit >= 0, .4 - t, np.nan), .17 * k).reshape(s.NE, s.NA)
        for i in range(s.NE):
            r = R[i]; ok = ~np.isnan(r); R[i] = np.interp(np.arange(s.NA), np.where(ok)[0], r[ok], period=s.NA) if ok.any() else .08
        s.R = ndimage.gaussian_filter(ndimage.median_filter(R, (3, 7), mode='wrap'), 1, mode=('nearest', 'wrap'))
    def dir(s, az, el): return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)
    def rad(s, az, el):
        i = (np.clip(el, -1.3, np.pi / 2) + 1.3) / (np.pi / 2 + 1.3) * (s.NE - 1); j = (az + np.pi) / (2 * np.pi) * s.NA
        R = np.concatenate([s.R, s.R[:, :1]], 1); return ndimage.map_coordinates(R, [np.ravel(i), np.ravel(j) % s.NA], order=1, mode='nearest').reshape(np.shape(i))
    def out(s, p):
        q = p - s.c; r = np.linalg.norm(q, axis=-1)
        return q / r[..., None], r - s.rad(np.arctan2(q[..., 0], q[..., 2]), np.arcsin(np.clip(q[..., 1] / r, -1, 1)))


def hairline(h, p, recede=0., low=0., side=0.):
    """> 0 inside the hair-bearing scalp, in metres from the hairline."""
    k = h.k; q = (p - h.eye) / k; az = np.abs(np.arctan2(q[..., 0], q[..., 2] + .085))
    A = [0, .35, .6, .85, 1.15, 1.3, 1.42, 1.55, 1.75, 2.0, 2.4, 3.15]
    Y = np.array([.062, .06, .056, .046, .03, .0 - side, -.01 - side, .022, .022, -.03, -.085, -.1])
    Y = Y + np.array([.3, .8, 1, .6, .1, 0, 0, 0, 0, 0, 0, 0]) * recede - low * np.array([1, 1, 1, .8, .5, 0, 0, 0, 0, .3, .6, .6])
    return (q[..., 1] - np.interp(az, A, Y)) * k


def beardline(h, p, cheek=0., neck=0., stache=1.):
    """> 0 inside a full beard."""
    k = h.k; q = (p - h.mouth) / k; ax = np.abs(q[..., 0]); y = q[..., 1]; z = q[..., 2]
    az = np.abs(np.arctan2(q[..., 0], z + .13))
    top = np.interp(az, [0, .12, .22, .32, .5, .7, .85, 1.0, 1.2], [.022, .021, .014, .012 + cheek, .02 + cheek, .032 + cheek, .05 + cheek * .5, .075, .08])
    bot = np.interp(az, [0, .5, .9, 1.2], [-.085 - neck, -.08 - neck, -.06 - neck, -.03])
    d = np.minimum(np.minimum(top - y, y - bot), (1.12 - az) * .08)
    lips = (np.hypot(ax / (h.mouthW / k + .002), (y + .001) / .0095) - 1) * .012
    d = np.minimum(d, np.where(z > -.04, lips, 1))
    if stache < 1: d = np.where((ax < .032) & (y > 0), d - (1 - stache) * .03, d)
    return d * k
def only(kind, q):
    ax, y = np.abs(q[..., 0]), q[..., 1]
    if kind == 'stache': return ss(.036, .03, ax) * ss(.0, .006, y)
    if kind == 'goatee': return ss(.04, .03, ax)
    if kind == 'chin': return ss(.035, .025, ax) * ss(-.01, -.02, y)
    return 1.


def grow(sc, roots, flow, length, lift, vol, seg=6, grav=.3, wave=0., wfreq=2., seed=0, jit=.15, keep=None, curl=0., phase=None):
    """Integrates strands from roots. flow(p, t) -> direction; vol(p) -> height above the scalp."""
    rng = np.random.default_rng(seed); n = len(roots); k = sc.k
    step = np.broadcast_to(length, (n,)) * rng.uniform(.8, 1.15, n) / seg
    P = np.zeros((n, seg + 1, 3)); P[:, 0] = roots; J = rng.normal(0, jit, (n, 3)); d = None
    for i in range(seg):
        t = i / seg; p = P[:, i]; o, h = sc.out(p)
        f = norm(flow(p, t) + J); f = norm(f - o * (f * o).sum(1, keepdims=True) * .8)
        want = vol(p); rise = np.clip((want - h) / (.01 * k), -1, 1)
        nd = norm(f + o * (lift * (1 - t) ** 2 + .35 * rise)[:, None] + np.array([0, -1, 0.]) * grav * t)
        d = nd if d is None else norm(d * .45 + nd * .55)
        q = p + d * step[:, None]; s = norm(np.cross(d, o))
        if wave: q = q + s * (np.sin(phase + t * wfreq * 6.28) * wave * 2.5 * (.3 + t))[:, None] * step[:, None]
        if curl: a = phase + t * wfreq * 6.28; q = q + (s * np.cos(a)[:, None] + o * np.sin(a)[:, None] * .6) * curl * k * .004
        o2, h2 = sc.out(q); q = q + o2 * np.maximum(.002 * k + want * .25 * min(1, t * 3) - h2, 0)[:, None]
        P[:, i + 1] = keep(q) if keep else q
    return P


def groom(h, style, seed=1, n=700, **o):
    """Hair in one of the named styles, grown over a Head."""
    sc = Scalp(h); k = h.k; rng = np.random.default_rng(seed); b = h.b
    st = dict(STYLES[style]); st.update(o); _, V, T, VN = h.surface()
    hl = lambda p: hairline(h, p, st.get('recede', 0), st.get('low', 0), st.get('side', 0))
    cov = ss(-.002 * k, .012 * k, hl(V))
    if st.get('own', True):
        own = h.vert(h.hairm)
        if (own > .5).sum() > 50: cov = np.minimum(1, own * 1.3) * ss(-.03 * k, 0, hl(V))
    if 'where' in st: cov = cov * st['where']((V - h.eye) / k)
    tri = T[(cov[T] > .3).any(1)]
    i, w = scatter(V, tri, n * 3, seed); keep = np.where(rng.random(n * 3) < interp(cov, tri, i, w))[0][:n]; roots = interp(V, tri, i[keep], w[keep]); n = len(roots)
    rel = lambda p: (p - sc.c) / k
    L, vol, flow = st.get('L', 1.), st.get('V', 1.), st['flow']
    volf = lambda p: st['vol'](rel(p)) * k * vol * (.35 + .65 * ss(0, .03 * k, hl(p)))
    length = st['len'](rel(roots)) * k * L
    ci, cw = scatter(V, tri, max(20, n // st.get('per', 10)), seed + 7); cc = interp(V, tri, ci, cw); _, grp = cKDTree(cc).query(roots)
    phase = rng.uniform(0, 6.28, len(cc))[grp] + rng.normal(0, .3, n); seg = st.get('seg', 6)
    def keep(q):
        r = (q - h.eye) / k; face = (np.abs(r[:, 0]) < .06) & (r[:, 1] < st.get('fringe', .045)) & (r[:, 2] > -.05)
        q = q.copy(); q[face, 0] += np.sign(r[face, 0] + 1e-6) * .005 * k
        nk = h.rc; dx, dz = q[:, 0], q[:, 2] - nk[2]; rr = np.hypot(dx, dz) + 1e-6
        lim = (.08 + np.maximum(0, nk[1] + .03 - q[:, 1]) * 2.2) * b.u; push = (q[:, 1] < nk[1] + .06) & (rr < lim)
        q[push, 0] *= (lim / rr)[push]; q[push, 2] = nk[2] + dz[push] * (lim / rr)[push]
        return q
    layer = rng.random(n)
    P = grow(sc, roots, lambda p, t: flow(rel(p), t), length, st.get('lift', .5), lambda p: volf(p) * (.5 + .7 * layer), seg, st.get('grav', .3), st.get('wave', 0), st.get('wfreq', 2), seed, st.get('jit', .12), keep, st.get('curl', 0), phase)
    g = st.get('gather', .4)
    if g:
        M = np.zeros((len(cc), seg + 1, 3)); np.add.at(M, grp, P); M /= np.maximum(np.bincount(grp, minlength=len(cc)), 1)[:, None, None]
        P = P + (M[grp] - P) * g * np.linspace(0, 1, seg + 1)[None, :, None]
    C = Cards(); cells = st.get('cells', [0, 1, 1, 2]); width = st.get('width', .022) * k
    for j in np.argsort(layer):
        S = P[j]; N, _ = sc.out(S); N = norm(N + [0, .2, 0]); a0 = .6 + .35 * layer[j]
        C.add(S, N, width * rng.uniform(.7, 1.3) * (1.25 - .5 * layer[j]), cells[min(len(cells) - 1, int(layer[j] * len(cells)))], (a0 * .85, min(1, a0 + .2)),
              (0, st.get('sway', .5) * min(1, length[j] / (.1 * k))), twist=rng.normal(0, .2))
    cards = C.part('hair'); cards.W = h.hang(cards.v, cards.aux); return cards


def beard(h, seed=2, n=700, length=.03, thick=.012, cheek=0., neck=0., stache=1., cells=(5, 1, 5, 6), width=.014, chin=1.6, only_=None, **kw):
    """A beard grown from the jaw that follows the face's shapes."""
    kind = kw.get('only', only_); k = h.k; rng = np.random.default_rng(seed); _, V, T, VN = h.surface()
    covf = lambda P: ss(-.002 * k, .012 * k, beardline(h, P, cheek, neck, stache)) * only(kind, (P - h.mouth) / k)
    tri = T[(beardline(h, V, cheek, neck, stache)[T] > -.01 * k).any(1)]
    i, w = scatter(V, tri, n * 6, seed); R = interp(V, tri, i, w); c = covf(R); keep = np.where(rng.random(len(c)) < c)[0][:n]
    i, w, R, c = i[keep], w[keep], R[keep], c[keep]; N = norm(interp(VN, tri, i, w)); n = len(R)
    q = (R - h.mouth) / k; seg = 4
    below = ss(-.01, -.04, q[:, 1]) * ss(.06, .0, np.abs(q[:, 0])); must = (q[:, 1] > .003) & (np.abs(q[:, 0]) < .035)
    L = length * k * (.5 + .5 * c) * (1 + (chin - 1) * below) * np.where(must, .5, 1) * rng.uniform(.7, 1.2, n)
    down = np.tile([0, -1, .2], (n, 1)); down[must] = np.stack([np.sign(q[must, 0]) * .9, -np.ones(must.sum()), np.full(must.sum(), .3)], 1)
    down = norm(down + rng.normal(0, .22, (n, 3)))
    th = thick * k * (.4 + .6 * c) * rng.uniform(.5, 1.2, n) * np.where(must, .6, 1)
    P = np.zeros((n, seg + 1, 3)); P[:, 0] = R - N * .001
    for s in range(seg):
        t = (s + 1) / seg; P[:, s + 1] = R + N * (th * np.sin(min(t * 1.6, 1) * 1.57))[:, None] + down * (L * t)[:, None] + rng.normal(0, .0007 * k, (n, 3))
    C = Cards()
    for j in np.argsort(th):
        C.add(P[j], norm(np.tile(N[j], (seg + 1, 1)) + [0, .2, .3]), width * k * rng.uniform(.7, 1.3), cells[rng.integers(len(cells))], (.6, .95), (0, .05), R[j], rng.normal(0, .4))
    p = C.part('beard'); p.W, p.E = h.follow(p.roots); return p


# ------------------------------------------------------------------ styles. Positions are relative to the middle of the skull, in head units.
V3 = lambda x, y, z, p: np.stack(np.broadcast_arrays(x, y, z), -1).astype(float) * np.ones_like(p)
def _top(r): return ss(-.02, .07, r[:, 1])
def _front(r): return ss(-.02, .08, r[:, 2])

def swept(r, t):   # back off the forehead, a little to one side
    top = _top(r); return V3(r[:, 0] * 6 * (1 - top) + .25 * top, .5 * _front(r) * top - .8 * (1 - top), -1 + .5 * (1 - top), r)
def parted(r, t):  # neat side part on the figure's left
    top = _top(r); s = np.where(r[:, 0] > .035, 1., -1.)
    return V3(s * (1.2 * top) + r[:, 0] * 4, -.15 * top - 1 * (1 - top), -.5 + .3 * _front(r) * top * (s < 0) - .2, r)
def short(r, t):   # cropped, pushed up and slightly forward
    top = _top(r); return V3(r[:, 0] * 5 + .3 * top, .6 * top * _front(r) - 1 * (1 - top), .6 * top - .3 * (1 - top) + .2, r)
def shaggy(r, t):
    top = _top(r); s = np.sign(r[:, 0] - .01 + 1e-4)
    return V3(s * (.9 + .5 * top) * _front(r) + r[:, 0] * 8, -.3 - 1 * (1 - top), .5 * _front(r) - .6 * (1 - _front(r)), r)
def slick(r, t): return V3(r[:, 0] * 2, .2 * _top(r) - .3 * (1 - _top(r)), -1 + 0 * r[:, 0], r)
def long(r, t):
    s = np.sign(r[:, 0] + 1e-4); top = _top(r)
    return V3(s * .9 * top * _front(r) + r[:, 0] * 3, -1 + 0 * s, -.5 * _front(r) - .1, r)
def bob(r, t):
    return V3(r[:, 0] * 8, -1 + 0 * r[:, 0], r[:, 2] * 6 + .3, r)

STYLES = {
    'swept': dict(flow=swept, len=lambda r: .05 + .07 * _top(r) * (.5 + .5 * _front(r)), vol=lambda r: .008 + .022 * _top(r) * (.6 + .6 * _front(r)), lift=.7, grav=.25, wave=.25, wfreq=1.5, recede=.008, cells=[0, 1, 3, 1, 2], width=.024, seg=7, gather=.5),
    'tousled': dict(flow=swept, len=lambda r: .055 + .07 * _top(r) * (.5 + .5 * _front(r)), vol=lambda r: .012 + .024 * _top(r), lift=.8, grav=.3, wave=.6, wfreq=2, jit=.35, recede=.008, cells=[0, 3, 1, 3, 2], width=.022, seg=7, gather=.6),
    'parted': dict(flow=parted, len=lambda r: .03 + .06 * _top(r), vol=lambda r: .005 + .012 * _top(r), lift=.4, grav=.2, jit=.08, recede=.012, cells=[0, 0, 1, 1, 2], width=.02, gather=.3, sway=.2),
    'mussed': dict(flow=parted, len=lambda r: .032 + .06 * _top(r), vol=lambda r: .008 + .018 * _top(r), lift=.7, grav=.2, jit=.4, wave=.3, recede=.012, cells=[0, 1, 1, 2, 2], width=.018, gather=.6, sway=.3),
    'short': dict(flow=short, len=lambda r: .025 + .035 * _top(r), vol=lambda r: .005 + .014 * _top(r) * (.6 + .5 * _front(r)), lift=.8, grav=.1, jit=.25, cells=[0, 1, 1, 2], width=.018, seg=5, gather=.6, sway=.15),
    'crop': dict(flow=short, len=lambda r: .018 + .015 * _top(r), vol=lambda r: .004 + .005 * _top(r), lift=.6, grav=.1, jit=.3, cells=[5, 1, 5, 2], width=.016, seg=4, gather=.3, sway=0),
    'shaggy': dict(flow=shaggy, len=lambda r: .09 + .06 * _top(r), vol=lambda r: .022 + .012 * _top(r), lift=.6, grav=.6, wave=.9, wfreq=2.5, jit=.3, cells=[0, 3, 3, 1, 2], width=.028, seg=8, gather=.6, sway=.8, fringe=.03),
    'slick': dict(flow=slick, len=lambda r: .06 + .06 * _top(r), vol=lambda r: .006 + .008 * _top(r), lift=.3, grav=.1, jit=.05, cells=[0, 0, 1, 1], width=.022, gather=.2, sway=.1),
    'long': dict(flow=long, len=lambda r: .22 + .1 * _top(r), vol=lambda r: .012 + .006 * _top(r), lift=.3, grav=1.2, wave=.4, wfreq=3, jit=.1, cells=[0, 0, 1, 3, 2], width=.035, seg=10, gather=.4, sway=1),
    'shoulder': dict(flow=long, len=lambda r: .15 + .08 * _top(r), vol=lambda r: .016 + .006 * _top(r), lift=.4, grav=1.1, wave=.6, wfreq=2.5, jit=.12, cells=[0, 3, 1, 3, 2], width=.032, seg=9, gather=.5, sway=.8),
    'bob': dict(flow=bob, len=lambda r: .1 + .08 * _top(r) - .06 * _front(r), vol=lambda r: .018 + 0 * r[:, 0], lift=.4, grav=1., jit=.08, cells=[0, 0, 1, 1, 2], width=.03, seg=8, gather=.3, sway=.5, fringe=.025),
    'curly': dict(flow=shaggy, len=lambda r: .05 + .02 * _top(r), vol=lambda r: .025 + 0 * r[:, 0], lift=.9, grav=.2, curl=1., wfreq=3, jit=.5, cells=[4, 4, 4], width=.03, seg=8, gather=.2, sway=.3),
    'thin': dict(flow=swept, len=lambda r: .04 + 0 * r[:, 0], vol=lambda r: .008 + 0 * r[:, 0], lift=.3, grav=.3, bald=True, cells=[1, 1, 2], width=.018, seg=5, sway=.1),
}


# ------------------------------------------------------------------ sculpted masses
def locks(S=512, seed=0, wave=.5, freq=3., n=1.):
    """Tileable-across texture of combed locks running down the image: grey value and height."""
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:S, 0:S] / S
    def field(sy, sx, sd): return noise(S, (sy * S / 512, sx * S / 512), seed + sd)
    warp = field(60, 60, 1) * 18 * wave * S / 512 + np.sin(y * freq * 6.28) * 10 * wave * S / 512
    def samp(f): return ndimage.map_coordinates(f, [y * S, (x * S + warp) % S], order=1, mode='grid-wrap')
    big, mid, fine = samp(field(50, 9, 2)), samp(field(30, 3, 3)), samp(field(18, .8, 4))
    h = big * .6 + mid * .35 + fine * .2
    return np.clip(.5 + h * .22, 0, 1).astype(np.float32), h.astype(np.float32)


def mane(h, col, thick, where=None, seed=0, wave=.6, rough=.5, hang=0., rows=28, cols=56, name='mane', tex=None, lo=-1.25, soft=.25):
    """A solid mass of hair over the scalp. thick(r) gives its depth in head units at points relative to the skull's middle;
    where(q) masks it (q relative to the eyes). hang lets the lower edge fall straight instead of hugging the head."""
    sc = Scalp(h); k = h.k
    if not h.hero: rows, cols = rows * 2 // 3, cols * 2 // 3
    az = np.linspace(-np.pi, np.pi, cols, endpoint=False) + np.pi   # seam at the back
    az = (az + np.pi) % (2 * np.pi) - np.pi
    el = np.linspace(np.pi / 2 - .02, lo, rows)
    A, E = np.meshgrid(az, el); D = sc.dir(A, E); R0 = sc.rad(A, E); P0 = sc.c + D * R0[..., None]
    r = ((P0 - sc.c) / k).reshape(-1, 3); q = ((P0 - h.eye) / k).reshape(-1, 3)
    m = (where(q) if where else ss(-.004, .02, hairline(h, P0.reshape(-1, 3)) / k)).reshape(rows, cols)
    T = (np.broadcast_to(thick(r), (rows * cols,)) * k).reshape(rows, cols) * m
    nz = noise3(P0.reshape(-1, 3) / k * [28, 14, 28], seed).reshape(rows, cols) + .5 * noise3(P0.reshape(-1, 3) / k * 60, seed + 1).reshape(rows, cols)
    T = np.maximum(T * (1 + rough * .5 * nz), 0)
    P = sc.c + D * (R0 + T - .004 * k * (1 - m))[..., None]
    if hang:
        # below the widest point hair falls rather than following the skull in
        for i in range(1, rows):
            prev = P[i - 1] - sc.c; cur = P[i] - sc.c; rp, rc = np.hypot(prev[:, 0], prev[:, 2]), np.hypot(cur[:, 0], cur[:, 2])
            want = np.maximum(rc, rc + (rp * .985 - rc).clip(0) * hang * (E[i] < .1))
            f = (want / np.maximum(rc, 1e-6))[:, None]; P[i][:, [0, 2]] = sc.c[[0, 2]] + cur[:, [0, 2]] * f
        P = ndimage.gaussian_filter1d(P, .7, axis=1, mode='wrap')
    G = np.concatenate([P, P[:, :1]], 1); M = np.concatenate([m, m[:, :1]], 1)
    v, t, uv = grid(G); t = outward(v, t, sc.c); t = t[(M.ravel()[t] > .02).any(1)]
    g, hh = tex if tex is not None else locks(512, seed, wave)
    reps = 3; g = np.tile(g, (1, reps)); hh = np.tile(hh, (1, reps)); g = resize(g, 768, 384); hh = resize(hh, 768, 384)
    c = hexc(col); img = np.clip(c * (.45 + 1.1 * g)[..., None], 0, 1)
    i, t = sub(t); p = Part(name, v[i], t, uv[i], None, kind='hair', col=img, nrm=bump(hh, 2.5), rough=.6, px=768 if h.hero else 384)
    p.n = norm(p.n * .6 + norm(p.v - sc.c) * .4); p.aux = h.sway(p.v) * .4; p.W = h.hang(p.v, p.aux)
    p.ao = .7 + .3 * M.ravel()[i]; p.edge = M.ravel()[i]
    return p


def fleece(h, col, thick, zone=None, kind=None, seed=0, wave=.4, name='fleece'):
    """A solid beard over the jaw, following the face."""
    k = h.k; zone = zone or {}; i, V, T, N = h.surface()
    # subdivide once for a smoother outline
    V2, T2, N2 = subdivide(V, T, N)
    d = beardline(h, V2, **zone) / k; m = ss(-.003, .014, d) * only(kind, (V2 - h.mouth) / k)
    q = (V2 - h.mouth) / k; th = np.broadcast_to(thick(q) if callable(thick) else thick, (len(V2),)) * k * m
    th = th * (1 + .25 * noise3(q * 45, seed))
    T3 = T2[(m[T2] > .02).any(1)]; j, t = sub(T3)
    # let the chin hair hang
    drop = np.array([0, -1, .15]) * (th[j] * .6 * ss(0, -.04, q[j, 1]))[:, None]
    P = V2[j] + N2[j] * (th[j] - .003 * k * (1 - m[j]))[:, None] + drop
    A = adjacency(len(j), t); rim = np.zeros(len(j), bool); rim[border(t).ravel()] = True; P = relax(P, A, 3, .5, rim)
    az = np.arctan2(q[j, 0], q[j, 2] + .13); uv = np.stack([az / 2.6 + .5, np.clip((q[j, 1] + .14) / .24, 0, 1)], 1)
    g, hh = locks(512, seed + 5, wave, 4)
    g = resize(np.tile(g, (1, 2)), 512, 256); hh = resize(np.tile(hh, (1, 2)), 512, 256)
    W, E = h.follow(V2[j])
    p = Part(name, P, t, uv, W, kind='hair', col=np.clip(hexc(col) * (.45 + 1.1 * g)[..., None], 0, 1), nrm=bump(hh, 2.5), rough=.65, px=512 if h.hero else 256, E=E)
    p.ao = .75 + .25 * m[j]; p.edge = m[j]
    return p


def subdivide(V, T, N):
    e = np.sort(edges(T), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(3, -1).T + len(V)
    V2 = np.concatenate([V, V[u].mean(1)]); N2 = np.concatenate([N, norm(N[u].mean(1))])
    a, b, c = T.T; ab, bc, ca = inv.T
    return V2, np.concatenate([np.stack(x, 1) for x in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))]), N2


def fringe(h, mass, n=300, length=.03, width=.016, seed=0, cells=(1, 2, 6, 3), name='hair', down=(0, -1, 0), lift=.25, edge_only=False, flow=None):
    """Loose strands over a sculpted mass, to break up its outline."""
    rng = np.random.default_rng(seed); k = h.k
    if not h.hero: n = n // 3; width *= 1.5
    i, w = scatter(mass.v, mass.t, n * 3, seed); e = interp(mass.edge, mass.t, i, w)
    pr = (1 - e) * .8 + .2 if edge_only else .5 + .5 * (1 - e)
    keep = np.where((rng.random(len(e)) < pr) & (e > .15))[0][:n]; i, w = i[keep], w[keep]
    R = interp(mass.v, mass.t, i, w); N = norm(interp(mass.n, mass.t, i, w)); C = Cards(); seg = 3
    for j in range(len(R)):
        d = np.array(flow(R[j]) if flow else down, float) + rng.normal(0, .25, 3); d = d - N[j] * (d @ N[j]); d = norm(d + N[j] * lift)
        L = length * k * rng.uniform(.6, 1.3); t = np.linspace(0, 1, seg + 1)[:, None]
        P = R[j] - N[j] * .003 + d * L * t + N[j] * .004 * k * np.sin(t * 3)
        C.add(P, np.tile(norm(N[j] + [0, .15, 0]), (seg + 1, 1)), width * k * rng.uniform(.7, 1.3), cells[rng.integers(len(cells))], (.75, 1.), (0, .2), R[j], rng.normal(0, .3))
    p = C.part(name); _, jj = cKDTree(mass.v).query(p.roots); p.W = mass.W[jj]; p.E = {s: e_[jj] for s, e_ in mass.E.items()}
    return p


def fuzz(h, n=300, length=.02, width=.012, cells=(6, 5, 2), lift=.35, seed=3, chin=1.5):
    """Fine loose hairs over a painted beard."""
    rng = np.random.default_rng(h.seed + seed); k = h.k; _, V, T, VN = h.surface()
    cov = h.vert(h.beardm); tri = T[(cov[T] > .6).all(1)]
    i, w = scatter(V, tri, n, seed); R = interp(V, tri, i, w); N = norm(interp(VN, tri, i, w)); q = (R - h.mouth) / k
    must = (q[:, 1] > .002) & (np.abs(q[:, 0]) < .03)
    C = Cards(); seg = 3
    for j in range(n):
        d = np.array([np.sign(q[j, 0]) * (.8 if must[j] else .15), -1, .1]) + rng.normal(0, .2, 3)
        d = norm(d - N[j] * (d @ N[j])) ; d = norm(d + N[j] * lift)
        L = length * k * rng.uniform(.6, 1.3) * (.5 if must[j] else 1 + (chin - 1) * ss(-.02, -.05, q[j, 1]))
        t = np.linspace(0, 1, seg + 1)[:, None]
        P = R[j] - N[j] * .002 + d * L * t + np.array([0, -1, 0]) * L * .3 * t ** 2
        C.add(P, np.tile(norm(N[j] + [0, .1, .2]), (seg + 1, 1)), width * k * rng.uniform(.7, 1.3), cells[rng.integers(len(cells))], (.7, 1.), (0, .03), R[j], rng.normal(0, .3))
    p = C.part('beard'); p.W, p.E = h.follow(p.roots); return p
