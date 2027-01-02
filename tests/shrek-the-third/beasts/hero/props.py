"""Costume pieces added for Shrek the Third: court wigs, ruffs, shackles, regalia and wreaths.
Hard-surface pieces come from props/*.npz, modelled in Blender by blender_props.py."""
import os, math
import numpy as np
from gowns import *
from hair import Scalp, hairline, cap

_cache = {}


def prop(name, c=(0, 0, 0), s=1.0, rot=None):
    """A Blender-made piece, as a list of meshes (one per material group)."""
    if name not in _cache:
        d = np.load(os.path.join(HERE, 'props', name + '.npz')); _cache[name] = [d[k] for k in 'vnfg']
    v, n, f, g = _cache[name]; out = []
    for i in range(int(g.max()) + 1):
        m = Mesh(v.astype(float), f.astype(np.int64), n.astype(float)).sub(g[f[:, 0]] == i)
        out.append(m.xform(t=c, s=s, rot=rot))
    return out


def one(name, c=(0, 0, 0), s=1.0, rot=None): return prop(name, c, s, rot)[0]


def wear_crown(c, lk, over=None, y=0.07, tilt=8, off=0.004, kind='crown', col=GOLD, stone='#a01828', velvet='#7a1420', tall=1.0, zc=None, scale=1.0):
    """Seat a Blender crown on the head (or over a hair mesh), in head space."""
    P, up = head_ring(c.fp, y, tilt, off, 48, over, zc)
    cen = P.mean(0); R = frame_y(up); L = (P - cen) @ R
    rx, rz = np.abs(L[:, 0]).max() * scale, np.abs(L[:, 2]).max() * scale
    ms = prop(kind, cen, (rx, (rx + rz) / 2 * tall, rz), R)
    wear_head(c, lk, ms[0], metal(col, 0.28), name='crown'); wear_head(c, lk, ms[1], M('gem', stone, 0.1), name='gems')
    if len(ms) > 2: wear_head(c, lk, ms[2], fabric(velvet, 'velvet', extra=[vary(0.1, 20)]), name='cap')
    return ms


def chain(P, link=0.05, closed=False):
    """Interlocking links along a path. link: pitch in metres."""
    P = np.asarray(P, float)
    if closed: P = np.vstack([P, P[:1]])
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); n = max(2, int(round(L / link)))
    if closed and n % 2: n += 1
    Q = resample(P, n * 2 + 1); out = []
    s = (L / n) / 1.55
    for i in range(n):
        d = norm(Q[2 * i + 2] - Q[2 * i]); R = frame(d)        # link lies along x in its own frame
        R = np.stack([R[:, 2], R[:, 1], -R[:, 0]], 1)
        if i % 2: R = R @ rotm(90, 0, 0)
        out.append(one('link', Q[2 * i + 1], s, R))
    return merge(out)


def hang_chain(sk, P, parent, prefix, link=0.06, plumb=0.15):
    """A length of chain that always hangs straight down from P[0]."""
    P = np.asarray(P, float); m = chain(P, link); Q = resample(P, 3)
    ch = sk.chain(prefix, parent, Q, k='spring', s='chain', col=0, plumb=plumb)
    from scipy.spatial import cKDTree
    _, i = cKDTree(resample(P, 100)).query(m.v); sk.along(m, ch, i / 99, [0.3, 0.7]); m.meta.update(nohelp=True, norebind=True)
    return m


def shackle(c, axis, r, front=(0, 0, 1), h=1.0):
    """Iron cuff around `axis` with its lock facing `front`. Returns (mesh, point where a chain hangs)."""
    R = frame_y(axis, front); return one('shackle', c, (r, r * h, r), R), A(c) + R[:, 2] * r * 1.75


def iron(col='#7a7c82'):
    return metal(col, 0.42, extra=[stains('#5a3420', 0.5, 30, 0.35, 4)])


# ====================================================================== court dress
def court_wig(fp, R, zc, low, brow, top, open_=0.95, rows=10, bows=8, seed=3, wide=1.0, deep=1.0):
    """Towering powdered wig in head space: one broad mass that parts into twin peaks, swept up in front and
    stacked with rolled curls at the sides and back. R: half width of the skull. low, brow, top: heights of the
    lowest curls, the hairline and the peaks. open_: half width of the face opening in R.
    Returns (hair mesh, bow mesh, hair material)."""
    from hairdos import wig_mat
    rng = np.random.default_rng(seed); H = top - low; clay = fp.h.clay
    def prof(y):
        t = np.clip((np.asarray(y, float) - low) / H, 0, 1)
        f = (1 - t ** 1.2) ** 0.8 * (1 - 0.14 * sstep(0.14, 0, t)) * np.sqrt(np.clip(1 - sstep(0.78, 1.0, t) ** 2 * 0.85, 0, 1))
        return R * wide * lerp(0.44, 0.40, t), R * wide * (0.10 + 1.0 * f), R * deep * (0.10 + 1.02 * f)
    def at(y, a, e=0.0):
        """Point on the left half at angle a (0 front, pi/2 outward)."""
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float)); cx, rx, rz = prof(y)
        return np.stack([cx + np.sin(a) * (rx + e), y, zc + np.cos(a) * (rz + e)], -1)
    def a0(y):
        # the front of each half is cut back around the face
        cx, rx, rz = prof(y); want = np.clip((R * open_ - cx) / rx, -0.99, 0.99)
        return lerp(np.arcsin(want), -1.2, sstep(brow - R * 0.45, brow + R * 0.2, y))
    def frontness(y, a): return sstep(brow - R * 0.35, brow + R * 0.15, y) * (1 - sstep(0.6, 1.4, np.abs(a - 0.05)))
    def rolls(s, a):
        row = s * rows + 0.15 * np.sin(a * 2.5 + s * 7); ri = np.floor(row); fr = row - ri
        curl = np.sqrt(np.clip(1 - (2 * fr - 1) ** 2, 0, 1))
        cell = (a * 1.5 + ri * 0.5 + 0.2 * np.sin(ri * 3)) % 1; seg = np.sqrt(np.clip(1 - (2 * cell - 1) ** 4, 0, 1))
        return curl, seg
    nr, nc = rows * 4 + 1, 40
    s = np.linspace(0, 1, nr)[:, None]; u = np.linspace(0, 1, nc)[None]
    y = low + H * s; A0 = a0(y); a = A0 + (np.pi + 1.0 - A0) * u; y = y + 0 * a; S_ = s + 0 * a
    curl, seg = rolls(S_, a); front = frontness(y, a)
    e = (R * 0.13 * curl * (0.45 + 0.55 * seg) - R * 0.05) * (1 - front) * lerp(1, 0.4, sstep(0.75, 1, S_)) * sstep(0, 0.04, S_)
    e = e + front * (R * 0.05 + R * 0.025 * np.sin(a * 16 + S_ * 6))
    G = at(y, a, e)
    # fold the inner edge back against the cheek and down onto the forehead
    edge = (1 - sstep(0, 0.07, u)) * sstep(brow + R * 0.3, brow, y)
    G = G - A(R * 0.25, 0, R * 0.5) * edge[..., None]
    tuck = front * (1 - sstep(brow - R * 0.25, brow + R * 0.45, y))
    G = lerp(G, clay.project(G.reshape(-1, 3), R * 0.02).reshape(G.shape), (tuck * 0.85)[..., None])
    G = push_out(clay, G.reshape(-1, 3), R * 0.02).reshape(G.shape)
    G[-1] = G[-1].mean(0) + (G[-1] - G[-1].mean(0)) * 0.1
    core = grid(G); orient_out(core, A(R * 0.5, (low + top) / 2, zc))
    core.a['sa'] = np.stack([S_.ravel(), a.ravel()], 1); core.fill('kind', 0.0)
    ms = [core]
    # barrel curls framing the face, their coiled ends turned forward
    ncurl = max(3, int(round((brow - low) / (R * 0.30))))
    for i in range(ncurl):
        yy = lerp(low + R * 0.15, brow - R * 0.22, i / (ncurl - 1)); aa = float(a0(yy))
        ang = np.linspace(aa - 0.05, aa + 0.75, 8); tt = np.linspace(0, 1, 8); P = at(yy + R * 0.04 * tt, ang, R * 0.08 - R * 0.06 * tt); P = push_out(clay, P, R * 0.12)
        r0 = (brow - low) / ncurl * 0.58; r = r0 * (1 - 0.6 * sstep(0.5, 1, tt))
        c_ = sweep(P, r, 12, capn=3, twist=2.0); c_.fill('kind', 1.0); c_.a['sa'] = np.stack([c_.a['g'][:, 1], c_.a['g'][:, 0]], 1); c_.a['uv'] = c_.a['uv'] + i * 0.13
        T0 = norm(P[1] - P[0]); _, B0, N0 = frames_along(P); q = c_.v - P[0]; c_.a['coil'] = np.stack([q @ B0[0] / r0, q @ N0[0] / r0], 1)
        ms.append(c_)
    left = merge(ms)
    # fill the cleft between the halves at the back
    ys = np.linspace(low + R * 0.08, lerp(brow, top, 0.5), 24)[:, None]; cx, rx, rz = prof(ys); ba = np.linspace(np.pi - 1.0, np.pi + 1.0, 16)[None]
    bs = (ys - low) / H + 0 * ba; cu, sg = rolls(bs, ba); k_ = 0.9 + 0.08 * cu - 0.5 * sstep(0.8, 1, (ys - ys[0]) / (ys[-1] - ys[0]))
    back = grid(np.stack([np.sin(ba) * (cx + rx * 0.6) * k_, ys + 0 * ba, zc + np.cos(ba) * rz * k_], -1)); back.fill('kind', 0.0); back.a['sa'] = np.stack([bs.ravel(), (ba + 0 * ys).ravel()], 1)
    S = Scalp(clay, (0, brow - R * 0.5, zc + R * 0.15), R * 1.2)
    pad = cap(S, hairline(22, 12, -10, -40), R * 0.08, 24, 6); pad.fill('kind', 2.0); pad.a['sa'] = np.zeros((len(pad.v), 2))
    m = merge([left, left.mirrored(), pad, back])
    m.a['duv'] = np.stack([m.a['sa'][:, 1] * R, m.a['sa'][:, 0] * H], 1)
    base = wig_mat('#d4cec8', '#eeeae4', root='#a8a0a0', tip='#f0ece8', rough=0.72, clump=R * 0.10, depth=0.13).paint
    def paint(t):
        ss, aa = t['sa'][:, 0], t['sa'][:, 1]; kind = t['kind']; L = t['lp']
        fr = np.where(kind > 0.5, 1.0, frontness(low + ss * H, aa))
        cu, sg = rolls(ss, aa)
        # strands run up the front and around each roll
        up_u, up_v = aa * R * 0.8 + 0.01 * np.sin(ss * 20), ss * H
        ro_u, ro_v = ss * H, aa * R
        t.u = np.where(kind > 0.5, t.u, np.where(fr > 0.5, up_u, ro_u)); t.v = np.where(kind > 0.5, t.v, np.where(fr > 0.5, up_v, ro_v))
        t.a = dict(t.a); t.a['t'] = np.where(kind > 1.5, 0.2, 0.2 + 0.6 * ss); t.a['seed'] = np.where(kind > 0.5, 0.4, np.floor(ss * rows) * 0.37 % 1 * (fr < 0.5))
        base(t)
        shade_ = lerp(0.74 + 0.28 * cu * (0.7 + 0.3 * sg), 1.0, fr); t.mul(shade_)
        t.h = t.h + (1 - fr) * cu * 0.004
        cq = t['coil']; rr = np.hypot(cq[:, 0], cq[:, 1]); sp = np.sin(np.arctan2(cq[:, 1], cq[:, 0]) + rr * 14)
        coil = (np.abs(kind - 1) < 0.5) * sstep(0.16, 0.08, ss); t.mul(1 - coil * (0.18 * sstep(0, 1, sp) + 0.3 * sstep(0.3, 0.0, rr))); t.h = t.h + coil * sp * 0.002
    hm = M('hair', '#d4cec8', 0.72, paint, dens=0.9)
    B = []
    for i in range(bows):
        sg = 1 if i % 2 else -1; q = (i // 2) / max(1, bows // 2 - 1); yy = lerp(brow + H * 0.14, top - H * 0.17, q)
        aa = (0.8 if (i // 2) % 2 else 0.0) + rng.uniform(-0.15, 0.15)
        p = at(yy, aa, R * 0.10); cx = float(prof(yy)[0]); d = norm((p - A(cx, yy, zc)) + A(0, R * 0.3, 0))
        X = A(sg, 1, 1); B.append(bowlet(p * X, d * X, R * 0.2))
    return m, merge(B), hm


def ruff(c, lk, y, zc, r_in, r_out, th=0.07, pleats=56, tilt=0.0, lift=0.0, mat=None):
    """A wide cartwheel ruff of starched pleats. r_in, r_out: (half width, half depth). tilt drops the front; lift raises the sides."""
    per = 4; n = pleats * per; a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    wave = np.tile([1.0, 0.3, -1.0, 0.3], pleats)
    def mid(t): return y - tilt * np.cos(a) * (0.5 + 0.5 * t) + lift * np.abs(np.sin(a)) ** 2 * t
    def ring(t, side, bulge=0.0):
        rx, rz = lerp(r_in[0], r_out[0], t), lerp(r_in[1], r_out[1], t)
        amp = th * 0.5 * (0.35 + 0.65 * t); k = 1 + bulge * (0.6 + 0.4 * wave)
        return np.stack([np.sin(a) * rx * k, mid(t) + side * amp + wave * amp * 0.35, zc + np.cos(a) * rz * k], 1)
    G = np.array([ring(0, 1), ring(0.5, 1), ring(0.97, 1), ring(1.0, 0.75, 0.01), ring(1.0, 0, 0.02), ring(1.0, -0.75, 0.01), ring(0.97, -1), ring(0.5, -1), ring(0, -1)])
    m = grid(G, close_u=True, flip=True)
    def paint(t):
        ang = np.arctan2(t.x / r_out[0], (t.z - zc) / r_out[1]); q = np.hypot(t.x / r_out[0], (t.z - zc) / r_out[1])
        ph = (ang + np.pi) * pleats; w = np.cos(ph)
        g = t['g'][:, 1]; rim = sstep(0.3, 0.36, g) * sstep(0.7, 0.64, g)
        # radial folds on the faces
        t.mul(1 - (1 - rim) * 0.22 * sstep(0.3, -1, w)); t.h = t.h + (1 - rim) * w * 0.004
        t.mix('#b8ae9c', sstep(0.8, 0.5, q) * (1 - rim) * 0.45)
        # zigzag of folded linen around the rim
        v = (g - 0.5) / 0.16; cell = (ph / (2 * np.pi)) % 1; zz = np.abs(cell - 0.5) * 4 - 1
        fold = sstep(0.45, 0.15, np.abs(v - zz * 0.8)); t.mix('#8a8070', rim * (1 - fold) * 0.45); t.h = t.h + rim * fold * 0.004
    mat = mat or fabric('#e6e0d4', 'cloth', 0.8, extra=[paint])
    c.sk.blend(m, {'upperchest': 0.7, 'neck': 0.3}); m.meta['norebind'] = True; m.meta['nohelp'] = True
    lk.add(m, mat, name='ruff'); return m


def bowlet(p, n, s):
    """A small ribbon bow, cheaper than bow()."""
    R = frame(n); ms = [sphere((0, 0, s * 0.1), (s * 0.25, s * 0.28, s * 0.2), 6, 4)]
    for d in (1, -1):
        q = sphere((0, 0, 0), 1, 8, 5); k = 0.45 + 0.55 * (q.v[:, 0] * d * 0.5 + 0.5); q.v = q.v * A(s * 0.5, s * 0.42, s * 0.2) * np.stack([np.ones_like(k), k, k], 1) + A(d * s * 0.5, s * 0.08, 0); q.normals(); ms.append(q)
        P = np.array([(0, 0, 0), (d * s * 0.25, -s * 0.5, 0), (d * s * 0.4, -s * 0.95, -s * 0.05)])
        ms.append(sweep(P, np.array([[s * 0.12, s * 0.04], [s * 0.16, s * 0.04], [s * 0.18, s * 0.04]]), 4, up=(0, 0, 1), cap=(False, False)))
    return merge(ms).xform(t=p, rot=R)


def bands(col, angles, w=0.03, zc=0.0, metal_=0.6, col2='#7a5018', r=0.3):
    """Vertical gilt bands at the given angles around the body."""
    angles = np.asarray(angles, float)
    def f(t):
        a = np.arctan2(t.x, t.z - zc); rr = np.hypot(t.x, t.z - zc)
        d = np.min(np.abs((a[:, None] - angles[None] + np.pi) % (2 * np.pi) - np.pi), 1) * np.maximum(rr, 0.05)
        m = sstep(w, w * 0.85, d) * (np.abs(t['part']) < 0.5)
        inner = sstep(0.3, 0.15, np.abs(((t.y / (w * 2.2)) % 1 - 0.5)) + np.abs(d / w) * 0.5)
        t.mix(col, m); t.mix(col2, m * inner * 0.55); t.h = t.h + m * 0.002 + inner * m * 0.001
        t.mask = np.maximum(t.mask, m * metal_); t.rough = lerp(t.rough, 0.4, m)
    return f


def slashes(col, n=8, axis_c=(0, 0, 0), duty=0.35, along='x'):
    """Stripes running along a limb."""
    c = A(axis_c)
    def f(t):
        a = np.arctan2(t.y - c[1], t.z - c[2]) if along == 'x' else np.arctan2(np.abs(t.x) - c[0], t.z - c[2])
        q = (a / (2 * np.pi) * n) % 1; m = sstep(0, 0.08, q) * sstep(duty + 0.08, duty, q)
        t.mix(col, m); t.h = t.h - m * 0.0015
    return f


def hearts(col, size=0.08, coord=None):
    def f(t):
        u, v = coord(t) if coord else (t.u, t.v); j = np.floor(v / size); x = ((u / size + 0.5 * (j % 2)) % 1 - 0.5) * 3.2; y = ((v / size) % 1 - 0.5) * 3.2 + 0.1
        d = (x * x + y * y - 0.8) ** 3 - x * x * y ** 3 * 1.2
        t.mix(col, sstep(0.02, -0.02, d))
    return f


# ====================================================================== wreaths and hats
def flower(p, n, r, petals=5, seed=0):
    """A cupped blossom. Returns (petals, centre)."""
    rng = np.random.default_rng(seed); R = frame(n); ms = []
    for layer, (k, lift) in enumerate(((1.0, 0.25), (0.62, 0.5))):
        for i in range(petals):
            a = (i + layer * 0.5) / petals * 2 * np.pi + rng.uniform(-0.1, 0.1); d = A(math.cos(a), math.sin(a), 0)
            P = np.array([d * r * k * s + A(0, 0, r * lift * s ** 1.5) for s in (0.1, 0.45, 0.8, 1.0)])
            w = np.array([0.15, 0.42, 0.40, 0.12]) * r * k
            q = sweep(P, np.stack([w, w * 0.18], 1), 6, up=(0, 0, 1), capn=1); q.a['t'] = q.a['t'] * (1 - layer * 0.3); ms.append(q)
    return merge(ms).xform(t=p, rot=R), sphere(A(p) + norm(n) * r * 0.3, r * 0.2, 6, 4)


def leaf(p, d, n, L):
    d = norm(d); P = np.array([A(p) + d * L * s + norm(n) * L * 0.12 * math.sin(s * 3) for s in (0, 0.3, 0.65, 1.0)])
    w = np.array([0.05, 0.26, 0.2, 0.02]) * L; return sweep(P, np.stack([w, w * 0.15 + 1e-4], 1), 6, up=n, capn=1)


def wreath(c, lk, P, r, cols=('#d8304a', '#f080a0', '#f4ece4', '#c02848'), n=14):
    """Flower crown along a closed ring P in head space."""
    cen = P.mean(0); Q = resample(np.vstack([P, P[:1]]), n + 1)[:-1]; groups = [[] for _ in cols]; mids, leaves = [], []
    rng = np.random.default_rng(5)
    for i, p in enumerate(Q):
        out = norm((p - cen) * A(1, 0, 1) + A(0, 0.5, 0)); rr = r * rng.uniform(0.8, 1.15)
        f, m = flower(p, out, rr, 5, i); groups[i % len(cols)].append(f); mids.append(m)
        tang = norm(np.cross(out, (0, 1, 0)))
        for s in (1, -1): leaves.append(leaf(p, tang * s + A(0, 0.5 * s + 0.2, 0), out, rr * 1.5))
    for col, g in zip(cols, groups):
        if g: wear_head(c, lk, merge(g), M('foliage', col, 0.55, lambda t, col=col: t.mix(rgb(col) * 0.55, sstep(0.6, 0.0, t['t']) * 0.7)), name='flowers')
    wear_head(c, lk, merge(mids), M('felt', '#e0b030'), name='mids')
    wear_head(c, lk, merge(leaves + [sweep(P, r * 0.18, 5, closed=True)]), M('foliage', '#3e6a2a', 0.5), name='leaves')


def mortarboard(c, lk, S, line, size, col='#26346e', tassel='#d8a838', tilt=(-6, 0, 4)):
    """Graduation cap in head space. size: half width of the board."""
    sk = cap(S, line, size * 0.07, 32, 8, vol=lambda a, e, t: size * 0.10 * (1 - t * 0.5)); top = S.at(0, 90, 0) + A(0, size * 0.12, 0)
    R = rotm(*tilt) @ rotm(0, 45, 0); felt = fabric(col, 'felt', extra=[vary(0.06, 30)])
    wear_head(c, lk, sk, felt, name='skullcap'); wear_head(c, lk, one('mortarboard', top, size, R), felt, name='board')
    # tassel runs from the button over one corner and hangs
    corner = top + R @ A(size * 0.98, 0.06 * size, 0); start = top + R @ A(0, 0.1 * size, 0)
    gold = M('silk', tassel, 0.4, stripes('#a87820', size * 0.05, 0.4))
    wear_head(c, lk, sweep(np.array([start, lerp(start, corner, 0.5), corner]), size * 0.025, 5, capn=1), gold, name='cord')
    L = size * 0.9; pts = np.array([corner, corner - A(0, L * 0.5, 0), corner - A(0, L, 0)])
    tm = merge([sweep(np.array([corner, corner - A(0, L * 0.5, 0)]), size * 0.025, 5, capn=1),
                lathe([(size * 0.11, -L), (size * 0.08, -L * 0.75), (size * 0.05, -L * 0.55), (size * 0.07, -L * 0.5), (size * 0.01, -L * 0.42)], 10, c=corner)])
    w = to_world(c.fp, tm); dangle(c, w, c.fp.W(pts), 'head', 'tassel', 'tas', col=0); lk.add(w, gold, name='tassel')


def bare_foot(b, L, W, toes=4, tris=900):
    """A broad bare foot (left), with nails marked in a['nail']."""
    ft, to = b['foot'], b['toe']; x = ft[0]; r = b.limbs['shin'][2][-1]; c = Clay(); h = W * 0.42
    c.cone((x, ft[1] + r, ft[2]), (x, h * 0.6, ft[2]), r * 0.97, r, k=r * 0.3)
    c.ell((x, h * 0.55, ft[2] - r * 0.2), (r * 1.02, h * 0.6, r * 1.15), k=r * 0.3)
    c.ell((x + W * 0.04, h * 0.5, ft[2] + L * 0.42), (W * 0.5, h * 0.55, L * 0.45), k=r * 0.4)
    tips = []
    for i in range(toes):
        u = i / (toes - 1); tr = W * lerp(0.17, 0.11, u); p = A(x + lerp(-W * 0.33, W * 0.40, u), tr * 0.95, ft[2] + L * lerp(0.86, 0.70, u))
        c.ell(p, (tr, tr, tr * 1.35), k=tr * 0.25); tips.append((p + A(0, tr * 0.8, tr * 0.75), tr))
    c.plane((x, 0, 0), (0, -1, 0), k=r * 0.08)
    m = c.mesh(W / 30, tris=tris); nl = np.zeros(len(m.v))
    for p, tr in tips: nl = np.maximum(nl, sstep(tr * 0.75, tr * 0.5, np.linalg.norm((m.v - p) * A(1, 1, 0.8), axis=1)))
    m.a['nail'] = nl
    tz = sstep(to[2] - 0.04, to[2] + 0.04, m.v[:, 2]); sz = sstep(ft[1] - 0.01, ft[1] + 0.07, m.v[:, 1])
    b.sk.blend(m, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz}); return m


class Dressed(Char):
    """Wraps a hand-built body and head so the Outfit builder and shared packs work on it."""
    def __init__(self, name, b, fp, T, base, meta, hand_, skin, skinmat, handmat, p, chin, top, nw=None):
        self.name = self.packname = name; self.b, self.sk, self.fp, self.T, self.base, self.meta = b, b.sk, fp, T, base, meta
        self.k, self.o, self.hand, self.skin, self.skinmat, self.handmat, self.nw = fp.k, fp.o, hand_, skin, skinmat, handmat, nw
        hy, sy = b['thigh'][1], b['upperarm'][1]
        b.p = D(BODY, p); b.hy, b.sy, b.chin, b.top = hy, sy, chin, top; b.Y = lambda f: hy + (sy - hy) * f
        self.emitted = True

    def reface(self, name, fp, ears=True, size=None, extra=None):
        """A second face for one look (make-up, no ears). Returns the part list to wear instead."""
        lk = Look(f'{self.name}:{name}', self.sk, self.b.H); lk.add_face(fp, self.nw)
        if extra: extra(lk)
        emit_base(lk, f'{self.packname}_{name}', size or (2048 if fp.hero else 1024))
        self.__dict__.setdefault('faces', {})[name] = lk
        return list(lk.meta['parts']) + [p for p in self.meta['parts'] if not p.endswith(('/face', '/face_soft'))]
