"""Hair and beards for each head.

Most styles start from CC0 MakeHuman hair, refitted to the head, trimmed and
given strand directions, occlusion and a scatter of loose strands. Beards,
Thaylen brows and the crests and cords of singers are grown here from scratch.
"""
import glob, math, re
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
from kit import M, norm, sstep, join, spline, smooth_attr, tube, sphere
from head import proxy, hairline, beard_field, lips_of
from mh import SYS, SRC, read_proxy

# ------------------------------------------------------------------ atlas
# A grid of square cells, five across: nine styles, stubble, two of strand clumps and two of lashes.
CELL, COLS, ROWS = 448, 5, 3
GW, GH = CELL * COLS, CELL * ROWS
H1, H0 = f'{SRC}/hair01_cc0/hair', f'{SYS}/hair'
STOCK = {
    'tousled': f'{H1}/culturalibre_hair_02', 'crop': f'{H0}/short02', 'close': f'{H0}/short04', 'swept': f'{H0}/short01',
    'long': f'{H1}/culturalibre_hair_01', 'tail': f'{H0}/ponytail01', 'braid': f'{H0}/braid01', 'bob': f'{H1}/toigo_curled_under_bob',
    'bun': f'{H1}/rehmanpolanski_hair_bun_brown',
}
GAIN = {'long': 1.5, 'tousled': 1.3, 'bun': 1.6}
FUR = 9  # cell of short stubble seen end on, for layered beards
CLUMPS = ['dense', 'mid', 'mid2', 'thin', 'wisp', 'short', 'fine', 'lock', 'sheet', 'wave', 'soft', 'fly']
CW = CELL // 4
LASH = {'m': 12, 'f': 13, 'c': 13}


def origin(i): return (i % COLS) * CELL, (i // COLS) * CELL
def clump_origin(i): x, y = origin((10, 11, 14)[i // 4]); return x + (i % 4) * CW, y
def cell_rect(i): x, y = origin(i); return np.array([(x + 2) / GW, (y + 2) / GH, (CELL - 4) / GW, (CELL - 4) / GH])
def clump_rect(i): x, y = clump_origin(i); return np.array([(x + 3) / GW, (y + 3) / GH, (CW - 6) / GW, (CELL - 6) / GH])


def clump(kind, seed, W=CW, H=CELL, ss=3):
    r = np.random.default_rng(seed)
    n, spread, keep, gather, wid = dict(dense=(220, 0.9, 0.6, 0.3, 1.5), mid=(110, 0.8, 0.55, 0.6, 1.3), mid2=(90, 0.75, 0.5, 0.75, 1.3), thin=(40, 0.75, 0.45, 0.6, 1.2),
                                        wisp=(12, 0.9, 0.4, 0.3, 1.1), short=(70, 0.8, 0.4, 0.6, 2.2), fine=(40, 0.9, 0.3, 0.2, 1.8), lock=(160, 0.85, 0.7, 0.8, 1.4),
                                        sheet=(260, 0.92, 0.75, 0.35, 1.6), wave=(130, 0.85, 0.65, 0.7, 1.4), soft=(120, 0.9, 0.55, 0.5, 1.3), fly=(7, 0.9, 0.5, 0.1, 1.0))[kind]
    A = Image.new('L', (W * ss, H * ss)); S = Image.new('L', (W * ss, H * ss), 128); I = Image.new('L', (W * ss, H * ss), 128)
    da, ds, di = ImageDraw.Draw(A), ImageDraw.Draw(S), ImageDraw.Draw(I)
    centres = r.uniform(0.3, 0.7, 3 if kind in ('wave', 'sheet') else 2 if gather > 0.3 else 1); wph = r.uniform(0, 6.3)
    for k in range(n):
        x0 = 0.5 + (r.random() - 0.5) * spread; c = centres[np.argmin(np.abs(centres - x0))] + r.normal(0, 0.03)
        end = keep + (1 - keep) * r.random() ** 0.6 * 0.98; start = r.random() ** 1.5 * (0.03 if kind in ('sheet', 'wave') else 0.2)
        t = np.linspace(start, end, 25); ph, fr, am = r.uniform(0, 6.3), r.uniform(0.7, 2.5), r.uniform(0.005, 0.03 if kind not in ('wisp', 'fly') else 0.1)
        if kind == 'wave': ph, fr, am = wph + r.normal(0, 0.3), 2.0, 0.07 * r.uniform(0.8, 1.2)
        x = np.clip(x0 + (c - x0) * gather * t ** 1.3 + am * np.sin(t * fr * 6.3 + ph) * (0.3 + t), 0.03, 0.97)
        shade = 0.25 + 0.4 * (k / n) + r.uniform(0, 0.3); ident = r.random(); pts = np.stack([x * W * ss, t * H * ss], 1)
        for j in range(0, 24, 2):
            seg = [tuple(p) for p in pts[j:j + 3]]; f = (t[j] - start) / (end - start)
            w = max(1, int(round(wid * ss * (1 - 0.6 * f ** 2))))
            da.line(seg, fill=int(255 * (1 - 0.7 * f ** 3) * min(1, 0.2 + f * 5)), width=w)
            ds.line(seg, fill=int(255 * min(shade, 1)), width=w + 2); di.line(seg, fill=int(255 * ident), width=w + 2)
    dn = lambda im: np.asarray(im.resize((W, H), Image.BOX), float) / 255
    return np.stack([dn(S), dn(I), dn(A)], -1)


def files(name):
    d = STOCK[name]; mm = open(glob.glob(d + '/*.mhmat')[0], errors='ignore').read()
    return glob.glob(d + '/*.mhclo')[0], d + '/' + re.search(r'diffuseTexture\s+(\S+)', mm).group(1).split('/')[-1]


def bleed(x, m):
    _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True); return x[iy, ix]


def flow_field(l, m):
    """Direction of the strands in a texture, as doubled-angle vectors with coherence."""
    g = ndimage.gaussian_filter(l, 1.0); gx, gy = ndimage.sobel(g, 1), ndimage.sobel(g, 0)
    w = ndimage.binary_erosion(m, iterations=3) * 1.0
    sm = lambda a: ndimage.gaussian_filter(a * w, 8)
    xx, yy, xy = sm(gx * gx), sm(gy * gy), sm(gx * gy)
    c, s = -(xx - yy), -2 * xy  # strands run across the gradient
    n = np.hypot(c, s) + 1e-12
    return np.stack([c / n, s / n, n / (xx + yy + 1e-12)], -1)


_tex = {}
def stock_tex(name, C=CELL):
    if name in _tex: return _tex[name]
    a = np.asarray(Image.open(files(name)[1]).convert('RGBA'), float) / 255
    al = a[..., 3]; l = bleed(a[..., :3] @ [0.3, 0.5, 0.2], al > 0.25)
    rs = lambda x: np.asarray(Image.fromarray(x.astype(np.float32)).resize((C, C), Image.LANCZOS), float)
    l, al = rs(l), np.clip(rs(al), 0, 1); m = al > 0.25
    # even out broad painted light and keep the strands
    lo, hi = np.percentile(l[m], [3, 97]); l = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1)
    w = m * 1.0; broad = ndimage.gaussian_filter(l * w, 24) / np.maximum(ndimage.gaussian_filter(w, 24), 1e-3)
    s = bleed(np.clip(0.5 + (l - broad) * 1.3 + (broad - 0.5) * 0.55, 0, 1), m)
    r = np.random.default_rng(len(name)); var = ndimage.gaussian_filter(r.standard_normal((C, C)), 3)
    var = np.clip(0.5 + var / var.std() * 0.15 + (l - broad) * 0.8, 0, 1)
    _tex[name] = (np.stack([s, var, np.clip(al * GAIN.get(name, 1.0), 0, 1)], -1), flow_field(l, m))
    return _tex[name]


def fur(seed=3, C=CELL, ss=2):
    """Short strokes, each with its own height in the alpha so that stacked shells thin out."""
    r = np.random.default_rng(seed); N = C * ss; A = Image.new('L', (N, N)); S = Image.new('L', (N, N), 128); da, ds = ImageDraw.Draw(A), ImageDraw.Draw(S)
    # strokes gather into loose tufts
    tuft = ndimage.gaussian_filter(r.standard_normal((C, C)), 5, mode='wrap'); tuft /= tuft.std()
    for hgt in np.sort(r.random(26000)):
        x, y = r.uniform(0, C, 2); a = 1.57 + r.normal(0, 0.3); L = r.uniform(6, 14)
        hgt = np.clip(hgt * 0.85 + 0.08 + 0.12 * tuft[int(y) % C, int(x) % C], 0, 1)
        seg = [(x * ss, y * ss), ((x + math.cos(a) * L) * ss, (y + math.sin(a) * L) * ss)]
        da.line(seg, fill=int(70 + 185 * hgt), width=3); ds.line(seg, fill=int(255 * r.uniform(0.3, 0.75)), width=4)
    f = lambda im: np.asarray(im.resize((C, C), Image.BOX), float) / 255
    a = f(A); return np.stack([f(S), np.clip(0.5 + (a - 0.6) * 0.6, 0, 1), a], -1)


def atlas():
    """r shade, g variation between strands, b spare, a coverage."""
    A = np.zeros((GH, GW, 4)); A[..., :3] = 0.5
    def put(x, y, c):
        sl = A[y:y + c.shape[0], x:x + c.shape[1]]; sl[..., :2] = c[..., :2]; sl[..., 3] = c[..., 2]
    for i, n in enumerate(STOCK): put(*origin(i), stock_tex(n)[0])
    put(*origin(FUR), fur())
    for k, n in ((12, 'eyelashes01'), (13, 'eyelashes02')):
        a = np.asarray(Image.open(f'{SYS}/eyelashes/{n}/{n}.png').convert('RGBA').resize((CELL, CELL)), float)[..., 3] / 255
        put(*origin(k), np.stack([np.full_like(a, 0.3), np.full_like(a, 0.5), a * (0.7 if k == 12 else 0.9)], -1))
    for i, k in enumerate(CLUMPS): put(*clump_origin(i), clump(k, 10 + i))
    return A


# ------------------------------------------------------------------ fitting
def sample(t, v, n, r):
    """Random points on a triangle mesh: (triangle, barycentric weights)."""
    area = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1)
    return r.choice(len(t), n, p=area / area.sum()), r.dirichlet([1, 1, 1], n)


def at(x, t, k, w): return (x[t[k]] * w[..., None]).sum(1)


class Scalp:
    def __init__(s, h):
        s.h = h; s.u = h.u; s.c = h.c; r = np.random.default_rng(0)
        c = h.v[h.T].mean(1); t = h.T[(c[:, 1] > h.chin - 0.7 * h.u) & (np.abs(c[:, 0]) < 0.3)]
        k, w = sample(t, h.v, 60000, r); i = np.unique(t)
        s.P = np.concatenate([h.v[i], at(h.v, t, k, w)]); s.N = norm(np.concatenate([h.n[i], at(h.n, t, k, w)])); s.tree = cKDTree(s.P)

    def near(s, p):
        d, i = s.tree.query(p, 4); w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True)
        return (s.P[i] * w[..., None]).sum(1), norm((s.N[i] * w[..., None]).sum(1)), d[:, 0]

    def height(s, p):
        q, n, _ = s.near(p); return ((p - q) * n).sum(1)

    def push(s, p, clear):
        """Moves points out to `clear` metres above the body."""
        for _ in range(2):
            q, n, d = s.near(p); h = ((p - q) * n).sum(1)
            p = p + n * (np.maximum(clear - h, 0) * (d < 0.12))[:, None]
        return p

    def rel(s, p): return (p - [0, s.h.eye[1], s.c[2]]) / s.u

    def outward(s, p):
        """Away from the middle of the head, levelling out below the jaw."""
        o = p - s.c; low = sstep(s.h.eye[1], s.h.chin - 0.05, p[:, 1])[:, None]
        return norm(o * (1 - low) + (p - [0, 0, s.c[2] - 0.02]) * [1, 0, 1] * low)


def tangents(m, uv, field, fallback):
    """Strand direction at each vertex, read from the texture's flow."""
    t = m.t; p = m.v[t]; q = uv[t]
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    Tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]; Tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]
    c = np.clip((q.mean(1) * CELL).astype(int), 0, CELL - 1); f = field[c[:, 1], c[:, 0]]
    a = np.arctan2(f[:, 1], f[:, 0]) / 2
    d = norm(Tu * np.cos(a)[:, None] + Tv * np.sin(a)[:, None])
    fb = fallback[t].mean(1); d *= np.where((d * fb).sum(1) < 0, -1, 1)[:, None]
    w = sstep(0.1, 0.4, f[:, 2])[:, None]; d = d * w + fb * (1.2 - w)
    acc = np.zeros_like(m.v)
    for i in range(3): np.add.at(acc, t[:, i], d)
    return norm(smooth_attr(m, norm(acc + fallback * 1e-3), 3))


def subdivide(m):
    """Splits every triangle in four, rounding the new points off along the normals."""
    e = np.sort(np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]], m.t[:, [2, 0]]]), 1)
    ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel().reshape(3, -1).T + len(m.v)
    a, b = m.v[ue[:, 0]], m.v[ue[:, 1]]; na, nb = m.n[ue[:, 0]], m.n[ue[:, 1]]; mid = (a + b) / 2
    pa = mid - na * ((mid - a) * na).sum(1, keepdims=True); pb = mid - nb * ((mid - b) * nb).sum(1, keepdims=True)
    v = np.concatenate([m.v, mid * 0.4 + (pa + pb) * 0.3]); n = np.concatenate([m.n, norm(na + nb)])
    i, j, k = m.t.T; x, y, z = inv.T
    t = np.concatenate([np.stack(q, 1) for q in ((i, x, z), (x, j, y), (z, y, k), (x, y, z))])
    out = M(v, t, n, **{key: np.concatenate([val, (val[ue[:, 0]] + val[ue[:, 1]]) / 2]) for key, val in m.a.items()}); out.coarse = m.t
    return out


def stock(sc, name, soft=0.7, depth=0.02, fine=False, feather=0.0):
    h = sc.h; pr = read_proxy(files(name)[0]); tex, field = stock_tex(name)
    m = proxy(h, pr, np.array([0, 0, 1, 1.])); del m.a['src']
    if fine: m = subdivide(m)
    coarse = getattr(m, 'coarse', None)
    uv = m.a['uv'].copy()
    # keep the hair on the scalp above the skin
    up = sstep(h.eye[1] - 0.02, h.eye[1] + 0.03, m.v[:, 1])[:, None]
    m.v = m.v + (sc.push(m.v, 0.0025) - m.v) * up
    rect = cell_rect(list(STOCK).index(name)); m.a['uv'] = uv * rect[2:] + rect[:2]
    o = sc.outward(m.v)
    n = m.n * np.where((m.n * o).sum(1) < 0, -1, 1)[:, None]
    m.n = norm(n * (1 - soft) + o * soft)
    down = np.array([0, -1.0, -0.25]); fb = norm(down - m.n * (m.n @ down)[:, None] + 1e-6)
    m.a['tan'] = tangents(m, uv, field, fb)
    # inner layers sit in shade
    hgt = sc.height(m.v); tree = cKDTree(m.v)
    _, nb = tree.query(m.v, 24, distance_upper_bound=0.025); top = np.append(hgt, -1)[nb].max(1)
    m.a['ao'] = np.clip(smooth_attr(m, 1 - 0.45 * sstep(0.004, depth, top - hgt) - 0.12 * sstep(0.01, 0.0, hgt), 4), 0.4, 1)
    m.a['shade'] = np.ones(len(m.v)); m.a['lod'] = np.ones(len(m.v))
    c = np.clip((uv * CELL).astype(int), 0, CELL - 1); m.cover = tex[c[:, 1], c[:, 0], 2]
    m.a['cover'] = np.ones(len(m.v))
    if feather:
        # thin out toward the open edge of the mesh
        key = np.unique(np.round(m.v * 5000), axis=0, return_inverse=True)[1].ravel(); wt = key[m.t]
        e = np.sort(np.concatenate([wt[:, [0, 1]], wt[:, [1, 2]], wt[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True)
        rim_ = np.isin(key, ue[cnt == 1].ravel())
        if rim_.any(): m.a['cover'] = 0.35 + 0.9 * sstep(0, feather * sc.u, cKDTree(m.v[rim_]).query(m.v)[0])
    m.coarse = coarse
    return m


# ------------------------------------------------------------------ grown strands
def resample(path, n):
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1); c = np.concatenate([[0], np.cumsum(seg)])
    x = np.linspace(0, c[-1], n); return np.stack([np.interp(x, c, path[:, i]) for i in range(3)], 1)


def smooth_path(P, it=2):
    P = P.copy()
    for _ in range(it): P[:, 1:-1] = P[:, 1:-1] * 0.5 + (P[:, :-2] + P[:, 2:]) * 0.25
    return P


class Cards:
    def __init__(s, sc, seed=0):
        s.sc, s.r = sc, np.random.default_rng(seed); s.parts = {k: [] for k in 'v n uv t ao shade tan'.split()}; s.o = 0

    def add(s, path, width, kinds, ao=1.0, segs=6, taper=0.5, root=0.5, twist=0.3):
        r = s.r; p = resample(path, segs + 1); T = norm(np.gradient(p, axis=0)); t = np.linspace(0, 1, segs + 1)
        out = s.sc.outward(p); O = norm(out - T * (out * T).sum(1, keepdims=True) + 1e-9); S = norm(np.cross(T, O))
        a = r.normal(0, twist); S = norm(S * math.cos(a) + O * math.sin(a))
        w = width * (root + (1 - root) * sstep(0, 0.25, t)) * (1 - taper * t ** 1.5)
        u = np.array([-1.0, 1.0]); V = p[:, None] + S[:, None] * (u[None, :, None] * w[:, None, None] / 2)
        rect = clump_rect(CLUMPS.index(kinds[r.integers(len(kinds))])); uu = (u + 1) / 2
        if r.random() < 0.5: uu = uu[::-1]
        uv = np.stack(np.broadcast_arrays(rect[0] + uu[None] * rect[2], rect[1] + t[:, None] * rect[3]), -1)
        i = np.arange(segs) * 2; tri = np.concatenate([np.stack([i, i + 1, i + 3], 1), np.stack([i, i + 3, i + 2], 1)])
        P = s.parts; two = lambda x: np.repeat(x, 2, 0); k = 2 * segs + 2
        P['v'].append(V.reshape(-1, 3)); P['n'].append(two(out)); P['uv'].append(uv.reshape(-1, 2)); P['t'].append(tri + s.o)
        P['ao'].append(np.full(k, ao)); P['shade'].append(np.full(k, r.uniform(0.88, 1.12))); P['tan'].append(two(T)); s.o += k

    def mesh(s, lod=0.0):
        P = {k: np.concatenate(v) for k, v in s.parts.items()}
        return M(P.pop('v'), P.pop('t'), P.pop('n'), lod=np.full(s.o, lod), **P)


def loose(sc, m, n, length, width=0.014, kinds=('thin', 'wisp', 'mid2'), lift=0.004, seed=0, where=None, segs=6, droop=0.3, ao=0.95):
    """Strands laid over a fitted style to break up its outline."""
    C = Cards(sc, seed); r = C.r; u = sc.u
    ok = (m.cover[m.t].min(1) > 0.6) & (m.a['ao'][m.t].mean(1) > 0.8)
    if where is not None: ok &= where(sc.rel(m.v[m.t].mean(1)))
    t = m.t[ok]
    if not len(t): return m
    k, w = sample(t, m.v, n, r); p = at(m.v, t, k, w); d = norm(at(m.a['tan'], t, k, w))
    tree = cKDTree(m.v); steps = 10; L = length * u * r.uniform(0.7, 1.3, n); off = lift * u * r.uniform(0.5, 1.5, n)
    path = np.zeros((n, steps + 1, 3)); path[:, 0] = p - sc.outward(p) * 0.002; end = np.full(n, steps)
    for s in range(1, steps + 1):
        dist, i = tree.query(p)
        g = m.a['tan'][i]; g = g * np.where((g * d).sum(1) < 0, -1, 1)[:, None]
        d = norm(d + g * 0.5 + np.array([0, -1.0, 0]) * droop * (s / steps))
        q = p + d * (L / steps)[:, None]
        dist, i = tree.query(q); o = m.n[i]; f = sstep(0, 0.4, s / steps)
        # stay on the surface of the style and stop at its edge
        hgt = ((q - m.v[i]) * o).sum(1, keepdims=True)
        q = q + o * (off[:, None] * f - hgt) * 0.7
        end[(end == steps) & ((dist > 0.02) | (m.cover[i] < 0.3))] = s
        q = sc.push(q, 0.004); d = norm(q - p); p = q; path[:, s] = p
    path = smooth_path(path, 2)
    for i in range(n):
        if end[i] >= 5: C.add(path[i, :end[i] + 1], width * u * r.uniform(0.7, 1.3), kinds, ao * r.uniform(0.85, 1.05), segs)
    if not C.o: return m
    c = C.mesh(); c.a['cover'] = np.ones(len(c.v)); out = join([m, c]); out.coarse = m.coarse; out.cover = np.concatenate([m.cover, np.zeros(len(c.v))]); return out


# ------------------------------------------------------------------ styles
def trim(sc, m, below, start=0.0):
    """Shortens hanging hair so it ends `below` head units under the chin."""
    y0 = sc.h.chin + start * sc.u; low = m.v[:, 1].min(); want = sc.h.chin - below * sc.u
    if low < want:
        k = (y0 - want) / (y0 - low); d = np.maximum(y0 - m.v[:, 1], 0); m.v[:, 1] = np.where(d > 0, y0 - d * k, m.v[:, 1])
    return m


def wavy(sc, m, amp=0.006, freq=11):
    q = sc.rel(m.v); e = sstep(0.02, -0.12, q[:, 1])[:, None] * amp * sc.u
    ph = q[:, 1] * freq * 6.283 + q[:, 0] * 25 + q[:, 2] * 18
    o = sc.outward(m.v); side = norm(np.cross(o, [0, 1.0, 0]))
    m.v = m.v + (side * np.sin(ph)[:, None] + o * (0.5 + 0.5 * np.cos(ph))[:, None] * 0.6) * e
    return m


def tuck(sc, m, clear=0.03):
    """Keeps hanging hair outside collars and shoulders."""
    w = sstep(sc.h.chin + 0.03, sc.h.chin - 0.06, m.v[:, 1])
    moved = (sc.push(m.v, 0.004 + clear * w) - m.v) * (w > 0)[:, None]
    m.v = m.v + smooth_attr(m, moved, 4) * 1.2
    return m


def undercap(sc):
    """A close layer of hair over the scalp, so gaps between locks never show skin."""
    h = sc.h; f = np.full(len(h.v), -1.0); f[h.face_i] = hairline(h, h.v[h.face_i]) - 0.012
    t = h.T[h.face_t]; t = t[(f[t] > -0.004).all(1)]; idx, inv = np.unique(t, return_inverse=True); t = inv.reshape(-1, 3)
    v, n = h.v[idx], h.n[idx]; q = sc.rel(v); rect = cell_rect(FUR)
    uv = np.clip(np.stack([np.arctan2(q[:, 0], q[:, 2]) * 0.15 + 0.5, 0.5 - q[:, 1] * 2.5], 1), 0.01, 0.99) * rect[2:] + rect[:2]
    down = np.array([0, -1.0, -0.3]); T = norm(down - n * (n @ down)[:, None] + 1e-6)
    return M(v + n * 0.002 * sc.u, t, n, uv=uv, ao=np.full(len(v), 0.6), shade=np.full(len(v), 0.8), tan=T, lod=np.ones(len(v)), cover=1.25 * sstep(-0.004, 0.016, f[idx]))


def gather(sc, m, width, back=0.0, depth=1.0):
    """Draws hanging hair in toward the neck so it falls instead of flaring."""
    u = sc.u; w = sstep(sc.h.chin + 0.06 * u, sc.h.chin - 0.06 * u, m.v[:, 1])
    squeeze = lambda x, lim: np.where(x > lim, lim + (x - lim) * 0.4, x)
    x = np.abs(m.v[:, 0]); m.v[:, 0] = np.sign(m.v[:, 0]) * (x + (squeeze(x, width * u) - x) * w)
    z = sc.c[2] - m.v[:, 2]; m.v[:, 2] = sc.c[2] - (z + (squeeze(z, depth * u) - z) * w)
    m.v[:, 2] -= back * u * w * sstep(sc.c[2] - 0.02, sc.c[2] + 0.05, m.v[:, 2])
    return m


def long_hair(sc):
    import groom
    m = stock(sc, 'long')
    if sc.h.key == 'm': m = groom.clothe(sc, tuck(sc, gather(sc, wavy(sc, trim(sc, m, 0.09, 0.03), 0.006, 9), 0.075, 0.03, 0.1), 0.022), 220, 0.16, 0.02, wave=0.006)
    elif sc.h.key == 'c': m = groom.clothe(sc, tuck(sc, gather(sc, wavy(sc, trim(sc, m, 0.16), 0.004), 0.09, 0.02), 0.022), 160, 0.18, 0.02)
    else: m = groom.clothe(sc, tuck(sc, gather(sc, wavy(sc, m, 0.007, 8), 0.1, 0.02), 0.022), 260, 0.24, 0.022, wave=0.006, segs=11)
    return join([undercap(sc), m])


def short(name, n=50, length=0.05, seed=2, lift=0.003):
    def make(sc):
        m = stock(sc, name, fine=name == 'close')
        m = loose(sc, m, n * 2, length, 0.016, ('mid', 'mid2', 'soft'), lift * 0.6, seed, segs=4, droop=0.1, ao=0.92)
        return loose(sc, m, n // 2, length, 0.012, ('fine', 'thin'), lift * 1.2, seed + 20, segs=4, droop=0.1)
    return make


def tied(name, n=30):
    def make(sc):
        m = tuck(sc, stock(sc, name))
        m = loose(sc, m, n * 2, 0.09, 0.014, ('thin', 'mid2', 'wave'), 0.003, 3)
        return loose(sc, m, n // 3, 0.09, 0.012, ('wisp', 'fly'), 0.005, 13)
    return make


def beard_at(sc, p, soft=1.0): return beard_field(sc.h, p, soft)


def shells(sc, thick, n=8):
    """A close beard built from stacked layers over the skin."""
    h = sc.h; u = sc.u; f = np.zeros(len(h.v)); f[h.face_i] = beard_at(sc, h.v[h.face_i])
    t = h.T[h.face_t]; t = t[(f[t] > 0.02).any(1)]; idx, inv = np.unique(t, return_inverse=True); t = inv.reshape(-1, 3)
    v, nr, f = h.v[idx], h.n[idx], f[idx]; q = sc.rel(v); rect = cell_rect(FUR)
    ang = np.arctan2(q[:, 0], q[:, 2]); base = np.stack([ang * 0.34 + 0.5, 0.5 - (q[:, 1] + 0.062) * 7.0], 1)
    down = np.array([0, -1.0, 0.25]); T = norm(down - nr * (nr @ down)[:, None])
    my = (h.mouth[1] - h.eye[1]) / u
    # moustache hair sweeps outward
    T = norm(T + np.stack([np.sign(q[:, 0]) * 0.6 * sstep(my - 0.005, my + 0.01, q[:, 1]) * sstep(0.04, 0.02, np.abs(q[:, 0])), 0 * f, 0 * f], 1))
    th = thick(q) * u * (0.15 + 0.85 * f); out = []
    for i in range(n):
        k = (i + 1) / n
        p = v + nr * (0.0006 + th * k)[:, None] + T * (th * k * k * 1.1)[:, None]
        # `cover` scales coverage per vertex in the shader
        out.append(M(p, t, nr, uv=np.clip(base, 0.01, 0.99) * rect[2:] + rect[:2], ao=np.full(len(v), 0.7 + 0.35 * k), shade=np.ones(len(v)), tan=T,
                     lod=np.full(len(v), 1.0 if i % 3 == 1 else 0.0), cover=np.clip(f * 1.1, 0, 1) ** 1.5 * (1.15 - 0.8 * k)))
    return join(out)


def strands(sc, n, length, seed, kinds=('mid', 'mid2', 'lock', 'thin'), width=0.014, segs=6, pick=0.3, wave=0.003, start=0.0):
    """Longer strands hanging from the chin and jaw."""
    h = sc.h; C = Cards(sc, seed); r = C.r; my = (h.mouth[1] - h.eye[1]) / sc.u
    low = lambda q: sstep(my - start, my - start - 0.035, q[:, 1]) * sstep(0.075, 0.02, np.abs(q[:, 0]))
    cand = h.face_i[beard_at(sc, h.v[h.face_i]) > 0.8]; cand = cand[low(sc.rel(h.v[cand])) > pick]
    t = np.linspace(0, 1, 10)[:, None]; made = 0
    for i in r.choice(cand, n):
        p0 = h.v[i]; L = length * (0.4 + 0.6 * low(sc.rel(p0[None]))[0]) * r.uniform(0.7, 1.15)
        p = p0 + h.n[i] * (0.002 + 0.01 * np.sqrt(t)) + np.array([-p0[0] * 0.4, -L, L * 0.25]) * t ** [1, 1, 0.6]
        p = p + np.sin(t * 8 + i) * np.array([wave, 0, wave * 0.6]) * t
        C.add(sc.push(p, 0.003 + 0.02 * t[:, 0] * min(1, L / 0.1)), width * r.uniform(0.8, 1.3), kinds, r.uniform(0.7, 1), segs, root=0.3); made += 1
    c = C.mesh(); c.a['cover'] = np.ones(len(c.v)); c.a['lod'] = np.repeat(np.arange(made) % 3 == 0, 2 * segs + 2) * 1.0
    return c


def moustache(sc, length=0.012, n=30, seed=4):
    """Strands combed down and outward over the upper lip."""
    h = sc.h; u = sc.u; C = Cards(sc, seed); r = C.r; q = sc.rel(h.v[h.face_i]); my = (h.mouth[1] - h.eye[1]) / u
    w, top, _ = lips_of(h)
    cand = h.face_i[(beard_at(sc, h.v[h.face_i]) > 0.6) & (q[:, 1] > my + 0.004) & (np.abs(q[:, 0]) < w * 1.15) & (q[:, 2] > 0.06)]
    t = np.linspace(0, 1, 6)[:, None]
    for i in r.choice(cand, n):
        p0 = h.v[i]; x = p0[0] / u; sg = 1 if x > 0 else -1; L = length * u * r.uniform(0.7, 1.2) * (0.8 + 0.6 * abs(x) / w)
        d = norm([sg * (0.25 + 0.9 * abs(x) / w), -1, 0.1])
        p = p0 + h.n[i] * (0.001 + 0.003 * u * np.sqrt(t)) + d * L * t
        C.add(sc.push(p, 0.0015 + 0.003 * u * t[:, 0]), 0.007 * u, ('fine', 'thin', 'short'), r.uniform(0.8, 1), 3, 0.6, 0.5, 0.2)
    c = C.mesh(); c.a['cover'] = np.ones(len(c.v)); c.a['lod'] = np.repeat(np.arange(n) % 3 == 0, 8) * 1.0
    return c


def tufts(sc, n, length, seed, lift=0.004):
    """Short locks combed down over the whole beard, breaking up the shells beneath."""
    h = sc.h; u = sc.u; C = Cards(sc, seed); r = C.r; my = (h.mouth[1] - h.eye[1]) / u; w = lips_of(h)[0]
    f = np.zeros(len(h.v)); f[h.face_i] = beard_at(sc, h.v[h.face_i])
    t = h.T[h.face_t]; t = t[f[t].min(1) > 0.5]; q = sc.rel(h.v[t].mean(1)); t = t[~((q[:, 1] > my - 0.004) & (np.abs(q[:, 0]) < w * 1.2))]
    k, b = sample(t, h.v, n, r); P0 = at(h.v, t, k, b); N0 = norm(at(h.n, t, k, b)); s = np.linspace(0, 1, 6)[None, :, None]
    down = np.array([0, -1.0, 0.15]) + r.normal(0, 0.2, (n, 3)); D = norm(down - N0 * (down * N0).sum(1, keepdims=True) * 0.7)
    L = length * u * r.uniform(0.7, 1.3, (n, 1, 1))
    P = P0[:, None] + D[:, None] * L * s + N0[:, None] * (0.001 + lift * u * np.sqrt(s))
    P = sc.push(P.reshape(-1, 3), 0.002).reshape(P.shape)
    for g in P: C.add(g, 0.009 * u * r.uniform(0.7, 1.3), ('short', 'fine', 'thin', 'mid'), r.uniform(0.85, 1.05), 3, 0.6, 0.7, 0.3)
    c = C.mesh(); c.a['cover'] = np.ones(len(c.v)); return c


def beard(sc, kind):
    h = sc.h; my = (h.mouth[1] - h.eye[1]) / sc.u
    low = lambda q: sstep(my, my - 0.04, q[:, 1]) * sstep(0.07, 0.02, np.abs(q[:, 0]))
    if kind == 'full': return join([shells(sc, lambda q: 0.003 + 0.005 * low(q), 7), tufts(sc, 220, 0.014, 1), moustache(sc, 0.008, 40)])
    if kind == 'scruff': return join([shells(sc, lambda q: 0.004 + 0.007 * low(q), 7), tufts(sc, 220, 0.02, 2, 0.006), moustache(sc, 0.011, 40), strands(sc, 110, 0.03, 3, ('short', 'fine', 'thin', 'mid2'), 0.011, 4, 0.0, start=0.008)])
    return join([shells(sc, lambda q: 0.006 + 0.012 * low(q), 7), tufts(sc, 160, 0.025, 3, 0.007), moustache(sc, 0.018, 44), strands(sc, 220, 0.15, 5, ('lock', 'wave', 'mid', 'mid2', 'thin'), 0.018, 8, pick=0.25, start=0.008, wave=0.004)])


def long_brows(sc):
    """Thaylen eyebrows, swept back over the ears to hang behind them."""
    C = Cards(sc, 8); r = C.r; h = sc.h; u = sc.u
    for sg in (1, -1):
        e = h.eye * [sg, 1, 1]
        base = np.array([e + np.array(o) * [sg * u, u, u] for o in ([-0.014, 0.016, 0.022], [0.01, 0.021, 0.022], [0.034, 0.024, 0.004], [0.056, 0.022, -0.05], [0.064, -0.01, -0.115], [0.062, -0.09, -0.13], [0.058, -0.17, -0.125])])
        path = smooth_path(sc.push(spline(base, 30), np.linspace(0.004, 0.02, 30) * u)[None], 4)[0]
        for i in range(16):
            s0 = r.integers(0, 6); k = 30 - s0; p = path[s0:] + r.normal(0, 0.0018, 3) * u * np.linspace(0.8, 3.5, k)[:, None]
            C.add(p[:r.integers(k - 8, k + 1)], 0.011 * u, ('dense', 'lock', 'mid'), 0.95, 12, 0.5, 0.6)
    return C.mesh(1.0)


def updo(sc):
    m = stock(sc, 'bun', feather=0.012); q = sc.rel(m.v)
    # bring the front edge down to meet the hairline
    w = sstep(0.02, 0.07, q[:, 2]) * sstep(0.11, 0.075, q[:, 1])
    m.v[:, 1] -= 0.012 * sc.u * w; m.v = sc.push(m.v, 0.003)
    # a little lift over the crown
    m.v = m.v + sc.outward(m.v) * (0.006 * sc.u * sstep(0.05, 0.1, q[:, 1]) * sstep(-0.08, 0.0, q[:, 2]))[:, None]
    return loose(sc, m, 90, 0.08, 0.014, ('thin', 'mid2', 'mid'), 0.002, 11, droop=0.0, ao=0.9)


def spikes(sc):
    """Jewelled pins through the bun of the updo."""
    m = stock(sc, 'bun'); c = m.v[m.v[:, 2] < sc.h.back - 0.01].mean(0); u = sc.u; out = []
    for d in ([1, 0.45, 0.15], [-1, 0.6, 0.0], [0.9, -0.15, -0.4]):
        d = norm(d); out += [tube([c - d * 0.06 * u, c + d * 0.085 * u], [0.0022 * u, 0.0015 * u], 5), sphere(0.0055 * u, 8, 5).xf(o=c + d * 0.085 * u)]
    return join(out)


STYLES = {
    'hair_long01': long_hair,
    'hair_short01': short('tousled', 60, 0.055, 2, 0.0035),
    'hair_short02': short('crop', 50, 0.045, 3),
    'hair_short04': short('close', 25, 0.03, 4, 0.002),
    'hair_swept': short('swept', 60, 0.065, 5),
    'hair_ponytail01': tied('tail'),
    'hair_braid01': tied('braid', 20),
    'hair_bob02': lambda sc: loose(sc, loose(sc, stock(sc, 'bob'), 90, 0.1, 0.016, ('mid2', 'wave', 'thin'), 0.003, 6), 15, 0.1, 0.012, ('fly', 'wisp'), 0.005, 16),
    'hair_updo': updo,
    'beard': lambda sc: beard(sc, 'full'),
    'scruff': lambda sc: beard(sc, 'scruff'),
    'longbeard': lambda sc: beard(sc, 'long'),
    'longbrows': long_brows,
}
BEARDS = {'beard', 'scruff', 'longbeard'}
FOR = {
    'm': {'hair_long01', 'hair_short01', 'hair_short02', 'hair_short04', 'hair_swept', 'longbrows', *BEARDS},
    'f': {'hair_long01', 'hair_ponytail01', 'hair_braid01', 'hair_bob02', 'hair_updo', 'longbrows'},
    'c': {'hair_long01', 'hair_short02', 'hair_short04', 'hair_ponytail01'},
}


# ------------------------------------------------------------------ singers
def skull(sc, d):
    """Point and normal of the skull seen from the centre of the head along d."""
    h = sc.h; v = h.v[h.face_i]; i = h.face_i[np.argmax(norm(v - sc.c) @ norm(d))]
    return h.v[i], h.n[i]


def crest(sc, big=False):
    """Overlapping plates of carapace grown over a singer's skull."""
    h = sc.h; u = sc.u; out = []; r = np.random.default_rng(3)
    t = h.T[h.face_t]; f = np.full(len(h.v), -1.0); f[h.face_i] = hairline(h, h.v[h.face_i]) - (0.0 if big else 0.012)
    ear = cKDTree(h.v[h.ear_i]); f[h.face_i[ear.query(h.v[h.face_i])[0] < 0.008]] = -1
    t = t[(f[t] > 0).all(1)]; idx, inv = np.unique(t, return_inverse=True); t = inv.reshape(-1, 3)
    v, n = h.v[idx], h.n[idx]; e = sstep(0, 0.03, f[idx]); q = sc.rel(v)
    # bands of plate stepping back from the brow
    band = 0.5 + 0.5 * np.sin(q[:, 2] * 160 + np.abs(q[:, 0]) * 60)
    th = (0.0015 + (0.012 if big else 0.005) * e * (0.7 + 0.3 * band)) * u
    cap = M(v + n * th[:, None], t).normals(); cap.a['shade'] = 0.75 + 0.3 * band * e; out.append(cap)
    rows = (-2, -1, 0, 1, 2) if big else (-1, 0, 1)
    for j in rows:
        a = j * (0.5 if big else 0.6); L = (1.0 if big else 0.6) * (1 - abs(j) * 0.18)
        pts = []
        for el in np.linspace(0.75, 2.5, 7):
            d = [math.sin(a) * 0.9, math.sin(el) * math.cos(a), math.cos(el)]
            p, nn = skull(sc, d); pts.append(p + nn * 0.008 * u)
        tail = pts[-1] - pts[-3]; pts.append(pts[-1] + norm(tail + [0, 0.03, -0.03]) * 0.07 * L * u)
        path = smooth_path(spline(pts, 12)[None], 3)[0]
        rad = np.array([0.2, 0.6, 0.9, 1, 1, 0.95, 0.9, 0.8, 0.65, 0.45, 0.25, 0.03]) * (0.016 if big else 0.011) * u
        m = tube(path, rad, 6, squash=0.7, up=(1, 0, 0)); m.a['shade'] = np.full(len(m.v), 1.1 + r.uniform(-0.05, 0.05)); out.append(m)
    return join(out)


def singer_strands(sc, length=0.3):
    """The thick cords singers have for hair."""
    u = sc.u; r = np.random.default_rng(8); out = []
    for i in range(22):
        az = (1.5 + 1.6 * ((i * 0.618) % 1)) * (1 if i % 2 else -1); el = r.uniform(-0.6, 0.4)
        d = norm([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)])
        p, n = skull(sc, d); L = length * u * r.uniform(0.7, 1.1); t = np.linspace(0, 1, 14)[:, None]
        path = p - n * 0.005 + n * 0.03 * u * np.sqrt(t) + np.array([0, -L, -0.03 * u]) * t ** 1.3
        path = path + np.sin(t * 5 + i) * np.array([0.005, 0, 0.004]) * u * t
        path = smooth_path(sc.push(path, 0.008 + 0.03 * t[:, 0])[None], 3)[0]
        m = tube(path, np.linspace(0.009, 0.0025, 14) * u, 6); m.a['shade'] = np.full(len(m.v), r.uniform(0.8, 1.15)); out.append(m)
    return join(out)
