"""Sculpts the four passages inside Rorschach around the fixed tunnel graph and bakes their light.
   python tests/blindsight/alien/gut.py [a b c d] [--draft]
Needs the baker (sh tests/blindsight/light/setup.sh) and meshoptimizer (npm i --prefix /tmp/pw meshoptimizer)."""
import sys, math, json, time
import numpy as np
from numba import njit, prange
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
from alib import *
from alib import fbm3, perlin, cell3

# Per-site character.
#  fold: peristaltic swelling   strata: terracing   twist: helical fluting   comb/gut: share of those surfaces
#  rough: broad wander   cells: pocking   glow: colour of the light in the depths
SITES = {
    'a': dict(seed=11, fold=0.55, foldL=3.0, strata=0.32, strataL=0.75, twist=0.12, rough=0.5, cells=0.0, comb=0.10, gut=0.40, branches=8,
              glow=(1.0, 0.36, 0.16), glowI=5, fill=(0.55, 0.62, 0.75), fillI=1.0, tilt=(0.25, 1, 0.15), helix=0, level=1.5, lobes=3),
    'b': dict(seed=23, fold=0.35, foldL=2.4, strata=0.45, strataL=0.6, twist=0.2, rough=0.45, cells=0.3, comb=0.18, gut=0.22, branches=7,
              glow=(1.0, 0.55, 0.22), glowI=6, fill=(0.7, 0.62, 0.55), fillI=1.0, tilt=(-0.5, 1, 0.3), helix=0, level=1.5, lobes=5),
    'c': dict(seed=37, fold=0.5, foldL=3.6, strata=0.25, strataL=0.9, twist=0.35, rough=0.6, cells=0.7, comb=0.42, gut=0.38, branches=9,
              glow=(1.0, 0.42, 0.40), glowI=7, fill=(0.9, 0.5, 0.5), fillI=1.4, tilt=(0.1, 1, -0.2), helix=1, level=0.9, lobes=3),
    'd': dict(seed=51, fold=0.5, foldL=2.6, strata=0.32, strataL=0.7, twist=0.55, rough=0.45, cells=0.5, comb=0.3, gut=0.35, branches=7,
              glow=(1.0, 0.33, 0.2), glowI=7, fill=(0.9, 0.45, 0.35), fillI=1.3, tilt=(0.6, 1, 0.5), helix=1, level=0.9, lobes=4),
}


@njit(cache=True, fastmath=True, inline='always')
def smin(a, b, k):
    h = min(max(0.5 + 0.5 * (b - a) / k, 0.0), 1.0); return b + (a - b) * h - k * h * (1 - h)


@njit(cache=True, fastmath=True, inline='always')
def sst(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0); return t * t * (3 - 2 * t)


@njit(cache=True, fastmath=True)
def base(x, y, z, nodes, segs, sq):
    """The nominal passage. Returns d, along, angle, link id, radius, flow (a continuous coordinate through the network), chamber weight."""
    d = 1e3; best = 1e3; along = 0.0; ang = 0.0; lid = -1.0; rad = 2.0
    fs = 0.0; fw = 0.0; cw = 0.0
    for i in range(len(nodes)):
        r = nodes[i, 3]; dx = x - nodes[i, 0]; dz = z - nodes[i, 2]
        if abs(dx) > r + 8 or abs(dz) > r + 8: continue
        k = 1.35 if r > 4 else 1 / sq; dy = (y - nodes[i, 1]) * k
        e = math.sqrt(dx * dx + dy * dy + dz * dz) - r
        d = smin(d, e, 1.6)
        w = math.exp(-max(min(e, 20.0), -6.0) * 1.2)
        fs += w * (nodes[i, 4] + (y - nodes[i, 1]) * 1.0); fw += w; cw += w
        if e < best: best = e; along = math.atan2(dz, dx); ang = math.atan2(dy, math.sqrt(dx * dx + dz * dz)); lid = 100.0 + i; rad = r
    for i in range(len(segs)):
        r = segs[i, 6]; ax = segs[i, 0]; az = segs[i, 2]
        if abs(x - ax) > r + 10 or abs(z - az) > r + 10: continue
        ex = segs[i, 3] - ax; ey = segs[i, 4] - segs[i, 1]; ez = segs[i, 5] - az
        px = x - ax; py = y - segs[i, 1]; pz = z - az; l2 = ex * ex + ey * ey + ez * ez
        t = min(max((px * ex + py * ey + pz * ez) / l2, 0.0), 1.0)
        qx = px - ex * t; qy = (py - ey * t) / sq; qz = pz - ez * t
        e = math.sqrt(qx * qx + qy * qy + qz * qz) - r
        d = smin(d, e, 0.6)
        l = math.sqrt(ex * ex + ez * ez); al = segs[i, 7] + t * l
        w = math.exp(-max(min(e, 20.0), -6.0) * 1.5) * 0.3
        fs += w * (segs[i, 9] + al * segs[i, 10]); fw += w
        if e < best:
            best = e; along = al
            ang = math.atan2(qy, (qx * ez - qz * ex) / l); lid = segs[i, 8]; rad = r
    if fw <= 0: return d, along, ang, lid, rad, 0.0, 0.0
    return d, along, ang, lid, rad, fs / fw, cw / fw


@njit(cache=True, fastmath=True)
def extra(x, y, z, br):
    """Side passages and pockets: capsules (a, b, ra, rb)."""
    d = 1e3
    for i in range(len(br)):
        m = max(br[i, 6], br[i, 7]) + 2.5
        if x < min(br[i, 0], br[i, 3]) - m or x > max(br[i, 0], br[i, 3]) + m or z < min(br[i, 2], br[i, 5]) - m or z > max(br[i, 2], br[i, 5]) + m or y < min(br[i, 1], br[i, 4]) - m or y > max(br[i, 1], br[i, 4]) + m: continue
        ex = br[i, 3] - br[i, 0]; ey = br[i, 4] - br[i, 1]; ez = br[i, 5] - br[i, 2]
        px = x - br[i, 0]; py = y - br[i, 1]; pz = z - br[i, 2]
        t = min(max((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez + 1e-9), 0.0), 1.0)
        qx = px - ex * t; qy = (py - ey * t) * br[i, 8]; qz = pz - ez * t
        e = math.sqrt(qx * qx + qy * qy + qz * qz) - (br[i, 6] + (br[i, 7] - br[i, 6]) * t)
        d = smin(d, e, 0.5)
    return d


@njit(cache=True, fastmath=True)
def masks(x, y, z, P):
    s = int(P[0])
    c = sst(-0.04, 0.16, fbm3(x * 0.08, y * 0.11, z * 0.08, 2, s + 40) + (P[8] - 0.5) * 0.5)
    g = sst(-0.04, 0.16, fbm3(x * 0.07 + 30, y * 0.09, z * 0.07, 2, s + 41) + (P[9] - 0.5) * 0.5) * (1 - c)
    return c, g


@njit(cache=True, fastmath=True)
def lam(x, y, z, flow, d0, P):
    """Coordinate across the leaves of the pastry: nested shells cut obliquely by the passage."""
    s = int(P[0])
    return flow + 0.5 * min(max(d0, -2.0), 3.0) + 0.45 * (x * P[10] + y * P[11] + z * P[12]) + 0.5 * perlin(x * 0.08, y * 0.08, z * 0.08, s + 7)


@njit(cache=True, fastmath=True)
def field(x, y, z, nodes, segs, sq, br, sol, P):
    s = int(P[0])
    d0, along, ang, lid, rad, flow, cw = base(x, y, z, nodes, segs, sq)
    de = extra(x, y, z, br)
    d = smin(d0, de, 0.9)
    if d > 4.5 or d < -1.5: return d
    n1 = fbm3(x * 0.11, y * 0.14, z * 0.11, 2, s)
    out = 0.12 + P[6] * (n1 + 0.2)
    c, g = masks(x, y, z, P)
    rock = 1 - max(c, g)
    wob = perlin(x * 0.2, y * 0.2, z * 0.2, s + 3)
    lobes = P[13]
    # peristalsis runs through the whole network: tight sphincters, swollen between
    w = flow / P[2] + 0.18 * wob
    f = w - math.floor(w)
    sw = math.sin(f * math.pi)
    sw = sw ** 0.55
    amp = 0.75 + 0.5 * perlin(math.floor(w) * 0.71, 1.3, 2.5, s + 4)
    tube = 1 - cw
    out += P[1] * 1.5 * (sw * amp - 0.3) * (0.55 + 0.8 * g) * (0.4 + 0.6 * tube)
    if lid < 100:
        lobe = math.cos(ang - along * 0.2 - lid * 1.7)
        out += 0.4 * sst(-0.2, 1.0, lobe) * tube
        # haustra: pouches between longitudinal bands
        ha = ang * lobes + along * P[5] * 0.8 + lid
        pouch = 0.5 + 0.5 * math.cos(ha)
        out += (0.25 + P[5]) * (pouch ** 1.5) * (0.4 + 0.6 * sw) * tube
        out += 0.35 * g * pouch * sw * tube
    else:
        # chambers: vaulted, with meridian folds
        m = 0.5 + 0.5 * math.cos(along * (6 + lobes * 2) + ang * 2.5 * (0.5 + P[5]) + wob)
        out += cw * (0.35 + P[1] * 0.6) * m * m * (1 - abs(ang) / 1.7)
        out += cw * 0.7 * sst(0.3, 1.3, ang)
    # stepped laminae: each packet of leaves ends in a lip
    h = lam(x, y, z, flow, d0, P) / P[4]
    k = math.floor(h); f = h - k
    grp = math.floor(k / 4)
    lvl = (((int(k) * 7919 + s * 31) & 4095) * 2654435 % 1009) / 1009.0
    gl = (((int(grp) * 104729 + s * 17) & 4095) * 40503 % 997) / 997.0
    st = sst(1.0, 0.15, f) * 0.8 + lvl * 0.3 + gl * 0.8
    if gl > 0.72 and (int(k) & 3) == 0: st += 1.4 * math.sin(f * math.pi)      # a body-wide gap between packets
    out += P[3] * st * (0.15 + 0.85 * rock)
    if c > 0:
        # comb: cells of two sizes, deeper toward the heart of a patch
        sc = 0.7 + 0.5 * sst(-0.3, 0.3, n1)
        f1, f2, cid = cell3(x * sc, y * sc, z * sc, s + 9)
        out += max(P[7], 0.45) * c * sst(0.08, 0.55, f2 - f1) * (0.3 + 1.1 * cid)
    out += 0.04 * perlin(x * 1.1, y * 1.1, z * 1.1, s + 5)
    if de < d0: out *= 0.4
    out = max(out, -0.25)
    d = d - out
    for i in range(len(sol)):
        dx = x - sol[i, 0]; dz = z - sol[i, 2]; dy = y - sol[i, 1]
        if abs(dx) > 5 or abs(dz) > 5: continue
        a = math.atan2(dz, dx)
        r = sol[i, 3] * (0.75 + 0.09 * dy * dy) * (1 + 0.2 * math.cos(a * 5 + dy * 1.1 + i))
        e = math.sqrt(dx * dx + dz * dz) - r
        d = -smin(-d, e, 1.2)
    return d


@njit(cache=True, parallel=True, fastmath=True)
def evalf(Q, nodes, segs, sq, br, sol, P):
    o = np.empty(len(Q))
    for i in prange(len(Q)): o[i] = field(Q[i, 0], Q[i, 1], Q[i, 2], nodes, segs, sq, br, sol, P)
    return o


@njit(cache=True, parallel=True, fastmath=True)
def evalb(Q, nodes, segs, sq, br, P):
    o = np.empty((len(Q), 9))
    for i in prange(len(Q)):
        x, y, z = Q[i, 0], Q[i, 1], Q[i, 2]
        d, al, an, lid, r, fl, cw = base(x, y, z, nodes, segs, sq)
        c, g = masks(x, y, z, P)
        o[i, 0] = d; o[i, 1] = al; o[i, 2] = an; o[i, 3] = lid; o[i, 4] = r; o[i, 5] = extra(x, y, z, br); o[i, 6] = c; o[i, 7] = g
        o[i, 8] = lam(x, y, z, fl, d, P)
    return o


class Site:
    def __init__(s, id):
        s.id = id; s.C = C = SITES[id]; s.L = bsgeo.layout(f'rorschach.{id}'); G = s.L['gut']; s.G = G
        s.nodes = {n['k']: np.array([n['x'], n['y'], n['z'], n['r']]) for n in G['nodes']}
        s.sq = G['squash']
        segs = []; s.links = []
        for li, l in enumerate(G['links']):
            p = np.array(l['pts']); at = float(np.hypot(*(p[1:, [0, 2]] - p[:-1, [0, 2]]).T).sum())
            s.links.append(dict(a=l['a'], b=l['b'], r=l['r'], p=p, len=at, i=li))
        # distance through the network from the way in
        dist = {'entry': 0.0}
        for _ in s.nodes:
            for l in s.links:
                for u, v in ((l['a'], l['b']), (l['b'], l['a'])):
                    if u in dist and dist[u] + l['len'] < dist.get(v, 1e9): dist[v] = dist[u] + l['len']
        for l in s.links:
            at = 0.0; k = (dist[l['b']] - dist[l['a']]) / l['len']
            if abs(k) < 0.5: k = 0.5 if k >= 0 else -0.5
            for a, b in zip(l['p'][:-1], l['p'][1:]):
                segs.append([*a, *b, l['r'], at, l['i'], dist[l['a']], k]); at += math.hypot(b[0] - a[0], b[2] - a[2])
        s.N = np.array([[*n, dist[k]] for k, n in s.nodes.items()], float)
        s.S = np.array(segs)
        t = norm(C['tilt'])
        s.P = np.array([C['seed'], C['fold'], C['foldL'], C['strata'], C['strataL'], C['twist'], C['rough'], C['cells'], C['comb'], C['gut'], *t, C['lobes']], float)
        s.rng = np.random.default_rng(C['seed'])
        s.br = np.zeros((0, 9)); s.sol = np.zeros((0, 4)); s.ends = []
        for it in s.L['items']:
            if it['m'] == 'pillar': s.sol = np.vstack([s.sol, [it['x'], it['y'], it['z'], 0.95 * it['s'] / 1.5]])
        s.grow()

    def f(s, Q): return evalf(np.ascontiguousarray(Q, float).reshape(-1, 3), s.N, s.S, s.sq, s.br, s.sol, s.P)
    def b(s, Q): return evalb(np.ascontiguousarray(Q, float).reshape(-1, 3), s.N, s.S, s.sq, s.br, s.P)

    def at(s, l, dist):
        p = l['p']; seg = np.hypot(*(p[1:, [0, 2]] - p[:-1, [0, 2]]).T); c = np.r_[0, np.cumsum(seg)]
        i = min(max(np.searchsorted(c, dist) - 1, 0), len(seg) - 1); t = (dist - c[i]) / seg[i]
        return p[i] + (p[i + 1] - p[i]) * t, norm(p[i + 1] - p[i])

    def grow(s):
        """Blind branches, fissures and the bored way in."""
        r = s.rng; br = []
        en = s.nodes['entry'][:3]
        # the bored shaft behind the entry
        s.bore = en + [0, 0, 2.0]
        br.append([*(en + [0, 0, 1.0]), *(en + [0, 0.6, 9.0]), 1.5, 1.4, 1.0])
        tries = 0; made = 0
        while made < s.C['branches'] and tries < 400:
            tries += 1; l = s.links[r.integers(len(s.links))]
            if l['b'] == 'beyond': continue
            p, d = s.at(l, r.uniform(0.25, 0.75) * l['len'])
            side = norm(np.cross(d, [0, 1, 0])) * r.choice([-1, 1])
            dirn = norm(side + d * r.uniform(-0.6, 0.6) + [0, r.uniform(-0.5, 0.8), 0])
            kind = r.random(); rad = r.uniform(0.55, 1.1); L = r.uniform(5, 11); sqz = 1.0
            if kind < 0.3: rad, sqz, L = r.uniform(1.2, 1.8), 3.0, r.uniform(4, 7)   # a fissure between leaves
            pts = [p + dirn * (l['r'] * 0.6)]; dd = dirn.copy(); n = 5
            for i in range(n):
                dd = norm(dd + r.normal(0, 0.35, 3)); pts.append(pts[-1] + dd * L / n)
            pts = np.array(pts)
            probe = s.b(pts[2:])
            if (probe[:, 0] < rad + 1.5).any(): continue
            if any(np.linalg.norm(e - pts[-1]) < 5 for e, _ in s.ends): continue
            for i in range(n):
                ra = rad * (1 - 0.5 * i / n); rb = rad * (1 - 0.5 * (i + 1) / n)
                br.append([*pts[i], *pts[i + 1], ra, rb, sqz])
            if kind > 0.6: br.append([*pts[-1], *(pts[-1] + dd * 0.5), rad * 1.3, rad * 1.1, 1.2])   # a pocket at the end
            s.ends.append((pts[-1], pts[1])); made += 1
        # alcoves in the chambers
        for k, n in s.nodes.items():
            if k == 'entry': continue
            for _ in range(2 if n[3] < 4.5 else 4):
                a = r.uniform(0, 6.28); e = r.uniform(-0.3, 0.9); dv = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)])
                c = n[:3] + dv * n[3] * [1, 0.75, 1]
                if s.b(c[None] + dv * 2)[0, 0] < 0.5: continue
                br.append([*c, *(c + dv * 1.5), r.uniform(0.8, 1.5), 0.6, 1.0])
        if s.id == 'c':
            # a shaft over and a well under the nexus
            n = s.nodes['nexus'][:3]
            br.append([*(n + [-1, 3, -1]), *(n + [-2, 13, -3]), 2.6, 1.2, 1.0])
            br.append([*(n + [0.5, -4, 1.5]), *(n + [1, -12, 2]), 2.2, 1.0, 1.0])
        s.br = np.array(br, float)

    def mesh(s, cell=0.2):
        pts = np.vstack([s.N[:, :3], s.S[:, :3], s.S[:, 3:6], s.br[:, :3], s.br[:, 3:6]])
        lo = pts.min(0) - 11; hi = pts.max(0) + 11
        # coarse pass to find the band
        cc = cell * 5; nc = np.ceil((hi - lo) / cc).astype(int) + 1
        ax = [lo[i] + np.arange(nc[i]) * cc for i in range(3)]
        Q = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        B = s.b(Q); D = np.minimum(B[:, 0], B[:, 5]).reshape(nc)
        occ = np.argwhere(D < 4); i0 = np.maximum(occ.min(0) - 1, 0); i1 = np.minimum(occ.max(0) + 1, nc - 1)
        lo = lo + i0 * cc; D = D[i0[0]:i1[0] + 1, i0[1]:i1[1] + 1, i0[2]:i1[2] + 1]
        nf = (np.array(D.shape) - 1) * 5 + 1
        F = ndimage.zoom(D, 5, order=1)[:nf[0], :nf[1], :nf[2]].astype(np.float32)
        band = np.argwhere((F < 6) & (F > -4))
        for ch in np.array_split(band, max(1, len(band) // 2000000)):
            F[ch[:, 0], ch[:, 1], ch[:, 2]] = s.f(lo + ch * cell)
        F[0] = F[-1] = 1; F[:, 0] = F[:, -1] = 1; F[:, :, 0] = F[:, :, -1] = 1
        v, t, _, _ = measure.marching_cubes(F, 0.0, spacing=(cell,) * 3)
        v = v + lo; t = t.astype(np.int64)
        # keep the main body
        import scipy.sparse as sp, scipy.sparse.csgraph as cg
        e = np.vstack([t[:, :2], t[:, 1:]]); g = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v), len(v)))
        _, lab = cg.connected_components(g, directed=False); main = np.bincount(lab).argmax()
        t = t[lab[t[:, 0]] == main]
        o, t = reorder(t); v = v[o]
        n = vnormals(v, t)
        if (s.f(v[::50] + n[::50] * 0.2) - s.f(v[::50] - n[::50] * 0.2)).mean() > 0: t = t[:, ::-1].copy()
        return v, t


def smooth_mesh(v, t, it=2, k=0.5):
    import scipy.sparse as sp
    e = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(v), len(v))).tocsr()
    A.data[:] = 1; deg = np.asarray(A.sum(1))
    for _ in range(it):
        for w in (k, -k * 1.04): v = v + w * (A @ v / deg - v)
    return v


def build(id, draft=False):
    T, BK = light_tools(); import scene as SC
    t0 = time.time(); s = Site(id); C = s.C; r = s.rng
    v, t = s.mesh(0.22 if draft else 0.16); v = smooth_mesh(v, t, 3)
    print(id, 'raw', len(t), f'{time.time() - t0:.0f}s', flush=True)
    target = {'a': 60000, 'b': 48000, 'c': 68000, 'd': 54000}[id]
    t1 = simplify(v, t, target, 0.02); o, t1 = reorder(t1); v = v[o]; t = t1
    t2 = simplify(v, t, target * 0.4, 0.05)
    n = vnormals(v, t)
    B = s.b(v)
    # a smooth lamination field for shading, free of the small steps of the surface
    lo_, cs = v.min(0) - 2, 1.0; dims = np.ceil((v.max(0) + 2 - lo_) / cs).astype(int) + 1
    gq = np.stack(np.meshgrid(*[lo_[i] + np.arange(dims[i]) * cs for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    gb = s.b(gq); ok = (gb[:, 3] >= 0)
    _, j = cKDTree(gq[ok]).query(gq[~ok]); fl = gb[:, 8].copy(); fl[~ok] = fl[ok][j]
    fl = ndimage.gaussian_filter(fl.reshape(dims), 1.0)
    B[:, 8] = ndimage.map_coordinates(fl, ((v - lo_) / cs).T, order=3, mode='nearest')

    # ---- light
    S = bsgeo.Scene(f'rorschach.{id}', indoor=True)
    S.material('rock', avg=[0.16, 0.14, 0.13], roughness=0.6, metalness=0.0)
    S.add(Mesh(v, t, 'rock', nrm=n), 'shell', lit='volume')
    tracer = T.Baker(v, n, np.zeros((len(v), 2)), t, np.zeros(len(t), int), [T.bmat()])

    def hit(o, d, far=20):
        o = np.atleast_2d(o).astype(float); d = norm(np.atleast_2d(d)); o = np.broadcast_to(o, d.shape)
        h = tracer.cast(o, d, far); return o + d * h[:, :1], h

    glow = np.array(C['glow']); fill = np.array(C['fill'])
    lights = []; marks = []
    def lamp(p, c, i, **kw): S.light(kw.pop('type', 'point'), [float(x) for x in p], [float(x) for x in c], float(i), **kw)

    en = s.nodes['entry'][:3]
    lamp(en + [0, 0.5, 6.5], (0.55, 0.72, 1.0), 40, type='spot', dir=[0, -0.05, -1], angle=0.7, penumbra=0.6, range=22, radius=0.6, volumetric=0.6, id='bore')
    lamp(en + [0, 1.2, 1.5], (0.6, 0.75, 1.0), 3, range=9, radius=0.5, volumetric=0.3)
    # embers deep in some of the blind branches
    for j, (e, m) in enumerate(s.ends):
        if j % 3 == 2 and not C['helix']: continue
        lamp(e, glow, C['glowI'] * 4, range=16, radius=0.3, near=0.6, group='ember', pulse={'depth': 0.35, 'hz': 0.25}, volumetric=0.6)
        lamp(e + (m - e) * 0.6, glow, C['glowI'] * 1.2, range=10, radius=0.4, near=0.8, group='ember', pulse={'depth': 0.35, 'hz': 0.25}, volumetric=0.4)
        marks.append([*map(float, e), 1.0])
    for sh in s.L['shelters']:
        nd = s.nodes[sh['k']]
        if sh['k'] == 'bell':
            lamp(nd[:3] + [0, 1.3, 0], (1.0, 0.78, 0.58), 6, range=12, radius=0.3, group='bell', live=True, tag='bell', volumetric=0.5)
            continue
        p, _ = hit(nd[:3], [0.3, -1, 0.2]); p = p[0]
        marks.append([*map(float, p), 2.0])
        lamp(p + [0, 0.8, 0], (0.35, 1.0, 0.65), 3.5, range=10, radius=0.1, near=0.5, volumetric=0.4)

    # work lamps left by the crew rake along each passage
    for l in s.links:
        if l['b'] == 'beyond': continue
        fr = 0.42 + 0.16 * (l['i'] % 2)
        p, d = s.at(l, l['len'] * fr); side = norm(np.cross(d, [0, 1, 0])) * (1 if l['i'] % 2 else -1)
        q, h = hit(p, norm(side + [0, -0.7, 0]))
        if h[0, 1] < 0 or h[0, 0] > 6: continue
        q = q[0]; marks.append([*map(float, q), 3.0, *map(float, p)])
        src_ = q + (p - q) * 0.15
        warm = (1.0, 0.7, 0.45) if id in 'ab' else (0.55, 0.78, 1.0)
        lamp(src_, warm, 2.5, range=10, radius=0.08, near=0.4, volumetric=0.35)
        lamp(src_, warm, 14, type='spot', dir=[float(x) for x in norm(d - side * 0.5 + [0, 0.3, 0])], angle=0.75, penumbra=0.7, range=16, radius=0.1, volumetric=0.3)

    dashes = []
    if C['helix']:
        # rows of raised dashes wound in a loose triple helix
        for l in s.links:
            na, nb = s.nodes[l['a']], s.nodes[l['b']]
            for strand in range(3):
                dist = na[3] * 0.8; ph = strand * 2.094 + l['i']
                acc = []
                while dist < l['len'] - nb[3] * 0.8:
                    p, d = s.at(l, dist); side = norm(np.cross(d, [0, 1, 0])); up = np.cross(side, d)
                    a = ph + dist * 0.36 + 0.25 * math.sin(dist * 0.45 + strand * 2)
                    on = math.sin(dist * 0.8 + strand * 5 + l['i']) + 0.5 * math.sin(dist * 2.1 + strand)
                    for row in (-1, 0, 1):
                        if on < -0.6 + 0.5 * abs(row): continue
                        aa = a + row * 0.1 + r.normal(0, 0.008); dd = side * math.cos(aa) + up * math.sin(aa)
                        acc.append((p + d * (0.08 * (row & 1) + r.normal(0, 0.015)), dd, d, dist))
                    dist += 0.2
                if not acc: continue
                O = np.array([q[0] for q in acc]); Dd = np.array([q[1] for q in acc]); H, h = hit(O, Dd, 6)
                for (o_, dd, d, dist), q, hh in zip(acc, H, h):
                    if hh[1] < 0 or r.random() < 0.08: continue
                    nn = hh[2:] if hh[2:] @ dd < 0 else -hh[2:]
                    dashes.append([*q, *nn, *d, dist + l['i'] * 7])
                for k in range(0, len(acc), 36):
                    if h[k, 1] >= 0: lamp(H[k] - Dd[k] * 0.45, glow, C['glowI'] * 0.22, range=7, radius=0.3, near=0.6, group='helix', pulse={'depth': 0.3, 'hz': 0.2}, volumetric=0.1, key=False)
        for k, nd in s.nodes.items():
            if k == 'entry': continue
            acc = []
            for strand in range(3):
                for u in np.arange(0, 1, 0.016 if nd[3] < 6 else 0.008):
                    a = strand * 2.094 + u * 5 + 0.2 * math.sin(u * 9 + strand); e = -0.9 + u * 1.9
                    on = math.sin(u * 14 + strand * 3)
                    for row in (-1, 0, 1):
                        if on < -0.5 + 0.5 * abs(row): continue
                        ee = e + row * 0.28 / nd[3]
                        acc.append(([math.cos(a) * math.cos(ee), math.sin(ee), math.sin(a) * math.cos(ee)], [-math.sin(a), 0.3, math.cos(a)], u * 20))
            Dd = np.array([q[0] for q in acc]); H, h = hit(nd[:3], Dd, nd[3] * 1.6)
            for (dd, d, u), q, hh in zip(acc, H, h):
                if hh[1] < 0 or r.random() < 0.1: continue
                nn = hh[2:] if hh[2:] @ np.array(dd) < 0 else -hh[2:]
                dashes.append([*q, *nn, *norm(d), u])
            for k in range(0, len(acc), max(1, len(acc) // 6)):
                if h[k, 1] >= 0: lamp(H[k] - Dd[k] * 0.6, glow, C['glowI'] * 0.3, range=9, radius=0.4, near=0.6, group='helix', pulse={'depth': 0.3, 'hz': 0.2}, volumetric=0.1)
    # one raking source in each chamber, so that forms read beyond the torch
    for j, (k, nd) in enumerate(s.nodes.items()):
        if k == 'entry': continue
        a = r.uniform(0, 6.28); off = np.array([math.cos(a), 0, math.sin(a)])
        if C['helix']:
            lamp(nd[:3] + off * nd[3] * 0.3 + [0, -nd[3] * 0.4, 0], glow * 0.6 + 0.4 * np.array([1, 0.8, 0.78]), C['fillI'] * nd[3] * 1.5, range=nd[3] * 4, radius=0.8, near=1.5, volumetric=0.3, key=True)
        else:
            q, h = hit(nd[:3], norm(off + [0, 0.5, 0]), nd[3] * 2)
            src_ = nd[:3] + (q[0] - nd[:3]) * 0.7
            lamp(src_, fill if j % 2 else glow * 0.6 + fill * 0.4, C['fillI'] * nd[3] * 2.2, range=nd[3] * 4, radius=0.6, near=1.2, volumetric=0.25, key=True)
    for l in s.links:
        p, d = s.at(l, l['len'] * 0.5)
        lamp(p + [0, 0.5, 0], fill * 0.6 + glow * 0.4, C['fillI'] * 0.4, range=12, radius=1.0, near=2.5, volumetric=0.0, key=False, visible=False)
    if id == 'c':
        nd = s.nodes['nexus'][:3]
        lamp(nd + [1, -9, 2], glow, 120, range=30, radius=1.0, near=2, group='helix', pulse={'depth': 0.3, 'hz': 0.2}, volumetric=0.8)
        lamp(nd + [-2, 10, -3], (0.6, 0.5, 0.7), 30, range=25, radius=1.0, near=2, volumetric=0.6)

    for k, nd in list(s.nodes.items())[:8]:
        S.probe([float(x) for x in nd[:3]], [float(x) for x in [*(nd[:3] - nd[3]), *(nd[:3] + nd[3])]])
    lo = s.N[:, :3].min(0) - 6; hi = s.N[:, :3].max(0) + 6
    lo = np.minimum(lo, s.S[:, 3:6].min(0) - 4); hi = np.maximum(hi, s.S[:, 3:6].max(0) + 4)
    S.d['bake'] = dict(volume=[*map(float, lo), *map(float, hi)], cell=1.0, maxProbes=9000, exposure=1.0, bounce=1.6, knee=6, aoRadius=1.5, maxReflections=8, reflectionSize=128,
                       ambient=[float(x) for x in fill * 0.004], runtime=dict(faceShape=0.8, faceGain=1.3, charShadow=0.3))
    S.d['lit'] = dict(modes='o', size=None)
    Q = dict(BK.QUALITY['draft' if draft else 'final']); Q.update(refl=128, vspp=64 if draft else 160)
    V = SC.variant(S, 'default'); job = BK.Job(S, V, Q, OUT)
    job.volume()
    # probes out in the rock take the light of the nearest open air
    out = s.f(job.gp) > -0.1
    if out.any() and not out.all():
        good = np.nonzero(~out)[0]; _, j = cKDTree(job.gp[good]).query(job.gp[out])
        job.pr[out] = job.pr[good[j]]; job.keys[out] = job.keys[good[j]]; job.bad = out
    job.exposure(); job.group_share()
    # exposure from the whole volume, since the passages span many heights
    E = (job.pr[:, 0:3] + job.pr[:, 12:15]) @ SC.LUM; E = np.maximum(E[~job.bad], 1e-4)
    job.level = float(np.exp(np.log(E).mean()) * 0.5 + np.percentile(E, 75) * 0.5); job.X = C['level']
    print(id, 'level', job.level, 'x', job.X, flush=True)
    rel = f'alien/gut_{id}'
    lit = BK.write(job, dict(vp=np.zeros((0, 3))), os.path.join(OUT, rel), rel)

    o = job.B.surface(v + n * 0.03, n, spp=24 if draft else 96, dspp=16, ao=1.5)
    o = BK.fix_invalid(v, n, o, o[:, 11] > 0.3)
    share = job.share(o, v)
    Vv = np.c_[(o[:, 0:3] + o[:, 3:6]) * job.X, BK.dirvec(o), share]
    F = BK.smooth_pts(v, n, Vv, 0.45, 10)
    Ev = BK.rolloff(F[:, :3], 6)
    ao1 = tracer.ao(v + n * 0.03, n, 48, 1.2)[:, 0]; ao2 = tracer.ao(v + n * 0.03, n, 32, 5.0)[:, 0]

    # how far each vertex lies off the travelled way, and a phase for travelling waves
    depth = np.clip(B[:, 0] / 6, 0, 1)
    top = float(np.percentile(Ev.max(1), 99.7)) * 1.2 + 1e-3
    enc = np.sqrt(np.sqrt(np.clip(Ev / top, 0, 1)))
    pk = CPack(kind='gut', id=id, lit=lit, top=top, glow=list(C['glow']), tilt=[float(x) for x in norm(C['tilt'])], helix=C['helix'], strata=C['strataL'], fold=C['foldL'],
               marks=[[round(x, 3) for x in m] for m in marks], bore=[float(x) for x in s.bore], groups=job.groups)
    pk.q('pos', v, 0.004); pk.q('lam', B[:, 8:], 0.01); pk.index('i0', t); pk.index('i1', t2)
    pk.u8('m', np.c_[B[:, 6], B[:, 7], ao1, np.clip(ao2 * 1.6, 0, 1)], 6)
    pk.u8('e', np.c_[enc, depth], 6); pk.i8('d', F[:, 3:6], 7); pk.u8('g', F[:, 6:9], 4)
    if dashes:
        D = np.array(dashes); pk.q('dp', D[:, :3], 0.004); pk.i8('dn', D[:, 3:9], 31); pk.q('du', D[:, 9:], 0.01)
    pk.save(rel + '.bin')
    print(id, len(v), 'verts', len(t), len(t2), 'tris', len(dashes), 'dashes', f'{time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    ids = [a for a in sys.argv[1:] if a in SITES] or list(SITES)
    for i in ids: build(i, '--draft' in sys.argv)
