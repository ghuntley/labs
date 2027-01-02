"""Close-up coachwork for the cars of the early nineties. Nose points +Z; the driver sits on the right (-X).
The hull is one skin swept round the plan of the car, so that flanks, corners, nose and deck run into each other.
The cabin is a cage of pillars with glass set back in its openings and a furnished interior behind."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from shapes import *
from motors import curve
from sheet import CAR, PLATES
TEX = ('l_car', None)

BLACK = ('plastic', '#1b1b1c'); RUBBER = ('rubber', '#161616'); DARK = ('matte', '#0b0b0b'); CHROME = ('chrome', '#c9cbcd')
GLASS = ('carglass', '#ffffff'); SATIN = ('metal', '#a4a6a8')


def gnorm(G, out):
    """Vertex normals and triangles of a grid, facing `out` (a vector or an array like G)."""
    r, c, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, c)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    o = np.broadcast_to(np.asarray(out, float), G.shape).reshape(-1, 3)[t[:, 0]]
    if (f * o).sum() < 0: t = t[:, ::-1]
    return v, t, vnormals(v, t)


def emit(m, G, out, mat=None, mask=None, c=None, uv=None, N=None):
    """Lays a grid. mask: per-quad material index into `mat` (a list), -1 to leave a hole."""
    G = np.asarray(G, float); r, k, _ = G.shape
    v, t, n = gnorm(G, out)
    if N is not None: n = np.asarray(N).reshape(-1, 3)
    uv = np.stack([v[:, 2] + v[:, 0] * .7, v[:, 1] + v[:, 0] * .5], 1) if uv is None else np.asarray(uv).reshape(-1, 2)
    cc = None if c is None else np.asarray(c).reshape(-1, 3)
    if mask is None: mask = np.zeros((r - 1, k - 1), int); mat = [mat]
    mk = np.tile(np.asarray(mask).ravel(), 2)
    for i, mt in enumerate(mat):
        sel = t[mk == i]
        if not len(sel): continue
        u, inv = np.unique(sel, return_inverse=True)
        with m.use(*mt): m.add(v[u], inv.reshape(-1, 3), n[u], uv[u], None if cc is None else cc[u] * col(mt[1]))
    return n.reshape(G.shape)


class Hull:
    """The body below the waist.
    top: [(z, y)] of the waist and deck edge. plan: taper of the half width toward each end."""
    def __init__(s, L, W, top, clear=.2, wr=.3, zf=1.3, zr=-1.2, cf=.22, cr=.18, taper=(.08, .06), bow=(.06, .04), sec=None, fsec=None, rsec=None,
                 crown=.035, lift=(.1, .1), arch=.045, flare=.012, bulge=None, square=0., cuts=()):
        s.cuts = cuts
        s.L, s.W, s.hl, s.hw = L, W, L / 2, W / 2; s.topf = curve(top); s.clear, s.wr, s.zf, s.zr = clear, wr, zf, zr
        s.cf, s.cr, s.taper, s.bow, s.crown, s.lift, s.arch, s.flare, s.bulge, s.square = cf, cr, taper, bow, crown, lift, arch, flare, bulge, square
        # sections: [(t, inset)] from sill to shoulder
        s.sec = np.array(sec or [(0, .075), (.05, .04), (.14, .02), (.3, .006), (.5, 0), (.62, .002), (.66, .008), (.8, .02), (.92, .04), (.975, .062), (1, .1)])
        s.fsec = np.array(fsec or [(0, .1), (.08, .05), (.2, .03), (.4, .02), (.6, .02), (.66, .02), (.8, .03), (.92, .05), (.975, .08), (1, .13)])
        s.rsec = np.array(rsec or [(0, .08), (.08, .04), (.2, .02), (.4, .01), (.6, .01), (.66, .012), (.8, .02), (.92, .035), (.975, .055), (1, .09)])
        s.T = np.array([0, .05, .14, .28, .42, .54, .61, .635, .66, .76, .86, .92, .96, .985, 1.])
        s._plan()

    # ---- plan
    def halfw(s, z):
        e = s.hl - abs(z); k = s.taper[0] if z > 0 else s.taper[1]
        w = s.hw * (1 - k * (1 - float(sstep(0, 1.3, e))) ** 1.6)
        for wz in (s.zf, s.zr): w += s.flare * math.exp(-((z - wz) / .45) ** 2)
        return w

    def _plan(s):
        """Stations round the right half, from the middle of the tail to the middle of the nose."""
        R = s.wr + s.arch; z0, z1 = -s.hl + s.cr + s.bow[1], s.hl - s.cf - s.bow[0]
        zs = list(np.linspace(z0, z1, int((z1 - z0) / .16) + 2))
        for wz in (s.zf, s.zr):
            A = [wz + R * math.cos(a) for a in np.linspace(0, PI, 15)]
            zs = [z for z in zs if abs(z - wz) > R + .04] + A + [wz - R - .012, wz + R + .012, wz - R - .05, wz + R + .05]
        zs = [z for z in zs if all(abs(z - c) > .03 for c in s.cuts)] + list(s.cuts)
        zs = sorted(z for z in zs if z0 - 1e-6 <= z <= z1 + 1e-6); keep = [zs[0]]
        for z in zs[1:]:
            if z - keep[-1] > .008: keep.append(z)
        keep[-1] = z1
        st = []  # (x, z, nx, nz, end) end: -1 tail .. 0 flank .. 1 nose
        def end(sg, c, bw, ze):
            w = s.halfw(ze); out = []; flat = w - c
            for x in np.linspace(0, flat, 9)[:-1]:
                q = x / w; out.append((x, sg * (s.hl - bw * q * q), 2 * bw * x / (w * w), sg * 1., 1.))
            for a in np.linspace(0, H90, 8)[:-1]:
                x = flat + c * math.cos(H90 - a); z = ze + sg * c * math.sin(H90 - a)
                out.append((x, z, math.cos(H90 - a), sg * math.sin(H90 - a), 1 - a / H90))
            return out
        for x, z, nx, nz, e in end(-1, s.cr, s.bow[1], z0): st.append((x, z, nx, nz, -e))
        for z in keep:
            d = (s.halfw(z + .02) - s.halfw(z - .02)) / .04; st.append((s.halfw(z), z, 1., -d, 0.))
        for x, z, nx, nz, e in end(1, s.cf, s.bow[0], z1)[::-1]: st.append((x, z, nx, nz, e))
        A = np.array(st); n = nrm(A[:, 2:4]); s.F, s.N, s.E = A[:, :2], n, A[:, 4]; s.z0, s.z1 = z0, z1

    # ---- heights
    def top(s, z): return s.topf(max(-s.hl, min(s.hl, z)))

    def sill(s, z):
        e = s.hl - abs(z); return s.clear + (s.lift[0] if z > 0 else s.lift[1]) * (1 - float(sstep(0, .7, e)))

    def archy(s, z):
        R = s.wr + s.arch; y = -1
        for wz in (s.zf, s.zr):
            d = abs(z - wz) / R
            if d < 1:
                p = 2 + s.square * 2; y = max(y, s.wr + R * (1 - d ** p) ** (1 / p))
        return y

    def inset(s, t, e=0.):
        a = np.interp(t, s.sec[:, 0], s.sec[:, 1])
        if e == 0: return a
        S = s.fsec if e > 0 else s.rsec; k = float(sstep(0, 1, abs(e)))
        return a + (np.interp(t, S[:, 0], S[:, 1]) - a) * k

    def column(s, i, cut=True):
        (x, z), (nx, nz), e = s.F[i], s.N[i], s.E[i]
        b, t = s.sill(z), s.top(z); ys = b + (t - b) * s.T
        if cut and abs(e) < .3:
            a = s.archy(z)
            if a > b: ys = np.maximum(ys, a + np.arange(len(ys)) * .0004)
        tt = (ys - b) / (t - b); d = s.inset(tt, e)
        return np.stack([x - nx * d, ys, z - nz * d], 1)

    # ---- queries for laying things on
    def x(s, z, y):
        b, t = s.sill(z), s.top(z); return s.halfw(z) - float(s.inset(min(1, max(0, (y - b) / (t - b)))))

    def zend(s, x, y, sg=1):
        """Where the nose (sg 1) or tail lies at (x, y)."""
        x = abs(x); c = s.cf if sg > 0 else s.cr; bw = s.bow[0] if sg > 0 else s.bow[1]; ze = s.z1 if sg > 0 else s.z0
        w = s.halfw(ze); flat = w - c
        if x <= flat: z = sg * (s.hl - bw * (x / w) ** 2); e = 1.
        else:
            q = min(.999, (x - flat) / c); z = ze + sg * c * math.sqrt(1 - q * q); e = math.acos(q) / H90
        b, t = s.sill(z), s.top(z)
        return z - sg * float(s.inset(min(1, max(0, (y - b) / (t - b))), sg * e))

    def decky(s, x, z):
        """Height of the deck."""
        w = s.halfw(z) - s.sec[-1, 1]; q = min(1, abs(x) / max(w, .1))
        e = min(1., max(0., (s.hl - abs(z) - .08) / .5))
        y = s.top(z) + s.crown * (1 - q * q) * (.4 + .6 * e)
        if s.bulge: y += s.bulge(x, z)
        return y

    def build(s, m, paint, hole=None, cut=None):
        """hole: (z0, z1, halfwidth) left open in the deck under the cabin."""
        n = len(s.F); C = np.array([s.column(i) for i in range(n)])  # stations x rows x 3
        # deck: from each shoulder in to the spine
        K = 8; D = np.zeros((n, K, 3)); sh = C[:, -1]
        za0, za1 = s.z0 + .25, s.z1 - .25
        for i in range(n):
            x, y, z = sh[i]; za = min(za1, max(za0, z))
            for k in range(K):
                f = (k / (K - 1)); f = f ** 1.15
                px, pz = x * (1 - f), lerp(z, za, f)
                D[i, k] = (px, y, pz)
        # relax the deck's inner points
        for _ in range(6):
            D[1:-1, 1:-1] = (D[1:-1, 1:-1] * 2 + D[:-2, 1:-1] + D[2:, 1:-1]) / 4
        for i in range(n):
            for k in range(1, K):
                f = (k / (K - 1)) ** 1.15; px, _, pz = D[i, k]
                D[i, k, 1] = lerp(sh[i, 1], max(sh[i, 1] - .02, s.decky(px, pz)), float(sstep(0, .3, f)))
        G = np.concatenate([C, D[:, 1:]], 1); s.G = G
        full = np.concatenate([G, G[-2:0:-1] * [-1, 1, 1], G[:1]], 0)
        out = full - [0, .3, 0]; out[..., 1] = np.maximum(out[..., 1], 0) + .2; out[..., 2] *= .5
        r, k, _ = full.shape
        # normals with the seam closed
        # normals come from the uncut skin, so that the arches do not pucker the wings
        W = np.concatenate([np.array([s.column(i, False) for i in range(n)]), D[:, 1:]], 1)
        W = np.concatenate([W, W[-2:0:-1] * [-1, 1, 1], W[:1]], 0)
        v, t, nn = gnorm(W, out); nn = nn.reshape(full.shape); e = nrm(nn[0] + nn[-1]); nn[0] = nn[-1] = e
        for i in range(r):
            moved = np.where(full[i, :, 1] > W[i, :, 1] + 1e-5)[0]
            for j in moved: nn[i, j] = nn[i, min(k - 1, np.searchsorted(W[i, :len(s.T), 1], full[i, j, 1]))]
        mask = np.zeros((r - 1, k - 1), int)
        if hole:
            cen = (full[:-1, :-1] + full[1:, 1:]) / 2
            mask[(cen[..., 2] > hole[0]) & (cen[..., 2] < hole[1]) & (abs(cen[..., 0]) < hole[2])] = -1
        if cut: mask[cut((full[:-1, :-1] + full[1:, 1:]) / 2)] = -1
        s.full, s.fullN = full, nn
        emit(m, full, out, [paint], mask, N=nn)
        # underside and wheel wells
        m.m(*DARK); R = s.wr + s.arch
        for wz in (s.zf, s.zr):
            aa = np.linspace(PI, 0, 15); zz = np.r_[wz - R, wz + R * np.cos(aa) * .999, wz + R]
            yy = np.array([max(s.archy(z), s.sill(z)) for z in zz]); yy[0] = yy[-1] = s.sill(wz)
            for sg in (1, -1):
                xo = np.array([s.x(z, y) for z, y in zip(zz, yy)])
                A = np.stack([sg * (xo - .004), yy, zz], 1); B = np.stack([sg * (xo - .03), yy + .012, zz], 1); Cc = np.stack([np.full(17, sg * (s.hw - .36)), yy + .03, zz], 1)
                emit(m, np.array([A, B, Cc]), np.array([0, s.wr, wz]) - np.array([A, B, Cc]) * [0, 1, 1], DARK)
                m.m(*DARK); m.face(Cc, (sg, 0, 0))
        m.m(*DARK)
        m.box(-s.hw + .36, s.clear + .04, -s.hl + .45, s.hw - .36, s.clear + .25, s.hl - .45, bev=-1, skip='t')
        for a, b in ((-s.hl + .4, s.zr - R), (s.zr + R, s.zf - R), (s.zf + R, s.hl - .4)):
            if b > a: m.quad((-s.hw + .1, s.clear + .03, a), (s.hw - .1, s.clear + .03, a), (s.hw - .1, s.clear + .03, b), (-s.hw + .1, s.clear + .03, b))

    # ---- fittings
    def on(s, sg, z, y, off=0.): return (sg * (s.x(z, y) + off), y, z)

    def line(s, m, pts, w=.006, mat=DARK, off=.0015, sides=(1, -1)):
        """A shut line on the flank through (z, y)."""
        P = []
        for (za, ya), (zb, yb) in zip(pts, pts[1:]):
            n = max(2, int(math.hypot(zb - za, yb - ya) / .06) + 1)
            for t in np.linspace(0, 1, n)[(1 if P else 0):]: P.append((lerp(za, zb, t), lerp(ya, yb, t)))
        P = np.array(P); T = nrm(np.gradient(P, axis=0)); Nn = np.stack([-T[:, 1], T[:, 0]], 1) * w / 2
        for sg in sides:
            G = np.array([[s.on(sg, *(p - q), off), s.on(sg, *(p + q), off)] for p, q in zip(P, Nn)]); emit(m, G, (sg, 0, 0), mat)

    def deckline(s, m, pts, w=.006, mat=DARK, off=.002):
        """A shut line on the deck through (x, z)."""
        P = []
        for (xa, za), (xb, zb) in zip(pts, pts[1:]):
            n = max(2, int(math.hypot(xb - xa, zb - za) / .08) + 1)
            for t in np.linspace(0, 1, n)[(1 if P else 0):]: P.append((lerp(xa, xb, t), lerp(za, zb, t)))
        P = np.array(P); T = nrm(np.gradient(P, axis=0)); Nn = np.stack([-T[:, 1], T[:, 0]], 1) * w / 2
        G = np.array([[(q[0], s.surf(q[0], q[1]) + off, q[1]) for q in (p - o, p + o)] for p, o in zip(P, Nn)]); emit(m, G, (0, 1, 0), mat)

    def surf(s, x, z):
        """Height of the built deck at (x, z)."""
        if not hasattr(s, '_dk'):
            D = s.G[:, len(s.T) - 4:]; r, k, _ = D.shape; s._dk = D.reshape(-1, 3)[gridtri(r, k)]
        T = s._dk; x = abs(x); a, b, c = T[:, 0], T[:, 1], T[:, 2]
        v0x, v0z, v1x, v1z, v2x, v2z = b[:, 0] - a[:, 0], b[:, 2] - a[:, 2], c[:, 0] - a[:, 0], c[:, 2] - a[:, 2], x - a[:, 0], z - a[:, 2]
        den = v0x * v1z - v1x * v0z; den = np.where(abs(den) < 1e-12, 1e-12, den)
        u = (v2x * v1z - v1x * v2z) / den; v = (v0x * v2z - v2x * v0z) / den
        hit = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1 + 1e-4)
        if not hit.any(): return s.decky(x, z)
        return float((a[hit, 1] + u[hit] * (b[hit, 1] - a[hit, 1]) + v[hit] * (c[hit, 1] - a[hit, 1])).max())

    def strip(s, m, z0, z1, y0, y1, mat, off=.008, sides=(1, -1)):
        """A raised rubbing strip."""
        n = max(3, int(abs(z1 - z0) / .15) + 2); h = y1 - y0
        for sg in sides:
            G = []
            for z in np.linspace(z0, z1, n):
                e = min(1, min(z - z0, z1 - z) / .03) * .7 + .3
                G.append([s.on(sg, z, y, o * e) for y, o in ((y0, -.004), (y0 + h * .15, off * .8), (y0 + h * .35, off), (y1 - h * .35, off), (y1 - h * .15, off * .8), (y1, -.004))])
            emit(m, G, (sg, 0, 0), mat)

    def wraparound(s, m, sg, y0, y1, mat, off=.04, back=.45, prof=None, tuck=.0):
        """A bumper following the plan round one end. prof: [(t, out)] bottom to top."""
        prof = prof or [(0, -.03), (.06, .6), (.2, .95), (.5, 1), (.8, .95), (.94, .6), (1, -.03)]
        idx = [i for i in range(len(s.F)) if (s.E[i] * sg > 0) or (abs(s.E[i]) == 0 and (s.hl - sg * s.F[i, 1]) < back)]
        if sg > 0: idx = idx[::-1]
        rows = []
        for j, i in enumerate(idx):
            (x, z), (nx, nz) = s.F[i], s.N[i]; far = (len(idx) - 1 - j) / max(1, len(idx) * .25); k = .25 + .75 * min(1, far)
            row = []
            for t, o in prof:
                y = lerp(y0, y1, t); b, tp = s.sill(z), s.top(z); d = float(s.inset(min(1, max(0, (y - b) / (tp - b))), s.E[i]))
                q = (o * off if o > 0 else o) * k - d * .5 - tuck
                row.append((max(0, x + nx * q), y, z + nz * q))
            rows.append(row)
        R = np.array(rows); full = np.concatenate([R[:0:-1] * [-1, 1, 1], R], 0)
        emit(m, full, full - [0, (y0 + y1) / 2, 0], mat)
        return full

    def patch(s, m, sg, x0, x1, y0, y1, mat, off=.004, nx=6, ny=3, uv=None, bulge=0.):
        """A panel following the nose or tail between x0..x1."""
        G = np.zeros((ny + 1, nx + 1, 3)); U = np.zeros((ny + 1, nx + 1, 2))
        for j, v in enumerate(np.linspace(0, 1, ny + 1)):
            for i, u in enumerate(np.linspace(0, 1, nx + 1)):
                x = lerp(x0, x1, u) if sg > 0 else lerp(x1, x0, u); y = lerp(y0, y1, v)
                G[j, i] = (x, y, s.zend(x, y, sg) + sg * (off + bulge * math.sin(u * PI) * math.sin(v * PI)))
                U[j, i] = (u, v) if uv is None else (lerp(uv[0], uv[2], u), lerp(uv[1], uv[3], v))
        emit(m, G, (0, 0, sg), mat, uv=U)
        return G

    def wheels(s, inset_=.1): return [(sx * (s.hw - inset_), s.wr, z) for z in (s.zf, s.zr) for sx in (1, -1)]


def frame_patch(m, S, outer, inner, out, paint, glass=GLASS, seal=RUBBER, depth=.012, n=5, k=3, lining=None, trim=None):
    """A panel on surface S(a, b) -> point, between an outer quad and an inner opening, with glass set back inside.
    outer, inner: four (a, b) corners counter-clockwise from lower left. Returns the opening's rim."""
    O, I = np.asarray(outer, float), np.asarray(inner, float)
    def ring(Q, r=0.):
        pts = []
        for i in range(4):
            a, b = Q[i], Q[(i + 1) % 4]
            for t in np.linspace(0, 1, n, endpoint=False): pts.append(a + (b - a) * t)
        pts = np.array(pts)
        if r > 0:  # round the corners
            c = len(pts)
            for i in range(4):
                j = i * n; p, q, o = pts[j], pts[(j + 1) % c], pts[j - 1]
                pts[j] = p + ((q - p) + (o - p)) * r
        return np.vstack([pts, pts[:1]])
    ro, ri = ring(O), ring(I, .28)
    out = V(out)
    G = np.array([[S(*p) for p in ro + (ri - ro) * t] for t in np.linspace(0, 1, k)])
    emit(m, G, out, paint)
    if lining: emit(m, G - out * .02, -out, lining)
    rim = G[-1]; cen = rim[:-1].mean(0)
    back = rim - out * depth + (cen - rim) * .01
    emit(m, np.array([rim, back]), cen - np.array([rim, back]), seal)
    if trim:
        with m.use(*trim): m.tube(rim + out * .002, .008, 3)
    # glass: a grid spanning the opening
    a0, a1, a2, a3 = I; g = []
    for v in np.linspace(0, 1, n + 1):
        g.append([S(*(lerp(lerp(a0, a1, u), lerp(a3, a2, u), v))) - out * depth for u in np.linspace(0, 1, n + 1)])
    g = np.array(g)
    # pull the corners in to match the rounding
    for (i, j), (di, dj) in (((0, 0), (1, 1)), ((0, n), (1, -1)), ((n, n), (-1, -1)), ((n, 0), (-1, 1))):
        g[i, j] = g[i, j] + ((g[i + di, j] - g[i, j]) + (g[i, j + dj] - g[i, j])) * .28
    emit(m, g, out, glass)
    return rim


class Cabin:
    """zf, zr: foot of the screens. tf, tr: ends of the roof."""
    def __init__(s, B, zf, zr, tf, tr, H, inset_=.05, lean=.17, bow=.1, rbow=.06, crown=.045, belly=.02, arch=.02, base=None, w=None):
        s.B, s.zf, s.zr, s.tf, s.tr, s.H, s.lean, s.bow, s.rbow, s.crown, s.belly, s.arch = B, zf, zr, tf, tr, H, lean, bow, rbow, crown, belly, arch
        s.w = w or (B.halfw((zf + zr) / 2) - B.sec[-1, 1] - inset_ + .03); s.base = base

    def y0(s, z): return (s.base if s.base is not None else s.B.top(z)) - .015

    def side(s, u, v, sg=1):
        """u 0 at the rear .. 1 at the front, v 0..1 up."""
        zb = lerp(s.zr, s.zf, u); z = lerp(zb, lerp(s.tr, s.tf, u), v)
        y = lerp(s.y0(zb), s.H + s.arch * math.sin(u * PI), v)
        pinch = .04 * (abs(u - .5) * 2) ** 3
        x = s.w - pinch - s.lean * v + s.belly * math.sin(v * PI)
        return V(sg * x, y, z)

    def u_at(s, z, v): return (z - lerp(s.zr, s.tr, v)) / (lerp(s.zf, s.tf, v) - lerp(s.zr, s.tr, v))

    def screen(s, a, v, front=True):
        p = s.side(1 if front else 0, v); b = (s.bow if front else s.rbow) * (1 - a * a)
        return V(a * p[0], p[1] + s.crown * (1 - a * a) * v ** 1.5, p[2] + (b if front else -b) * (1 - .3 * v))

    def roof(s, a, u):
        f, r = s.screen(a, 1, True), s.screen(a, 1, False); e = s.side(u, 1)
        p = lerp(r, f, u); p[0] = a * e[0]; p[1] = e[1] + s.crown * (1 - a * a)
        return p

    def build(s, m, paint, wins, trim=None, seal=RUBBER, v0=.07, v1=.9, front=(.05, .95, .93), back=(.08, .92, .9), bpil=None, lining=('matte', '#55524c'), rear=True, rail=.035, skip=None):
        """wins: [(z0, z1, lean0, lean1)] of side glass; None runs to the end pillar."""
        wins = sorted(wins, key=lambda w: -9 if w[0] is None else w[0])
        def U(z, v, end):
            if z is None: return .035 if end == 0 else .972
            return s.u_at(z, v)
        spans = []
        for w in wins:
            z0, z1 = w[0], w[1]; l0 = w[2] if len(w) > 2 else 0; l1 = w[3] if len(w) > 3 else 0
            spans.append(((U(z0, v0, 0), U(None if z0 is None else z0 + l0, v1, 0)), (U(z1, v0, 1), U(None if z1 is None else z1 + l1, v1, 1))))
        span = s.zf - s.zr; pad = .12 / span
        for sg in (1, -1):
            S = lambda a, b, sg=sg: s.side(a, b, sg)
            out = nrm(V(sg, s.lean / .45, 0))
            def blank(a, b):
                n = max(2, int((b[0] - a[0]) * span / .3) + 2)
                G = np.array([[S(lerp(lerp(a[0], a[1], v), lerp(b[0], b[1], v), t), v) for t in np.linspace(0, 1, n)] for v in np.linspace(0, 1, 6)])
                emit(m, G, out, paint); emit(m, G - out * .02, -out, lining)
            prev = (0., 0.)
            for i, (A, Bq) in enumerate(spans):
                nxt = spans[i + 1][0] if i + 1 < len(spans) else None
                o1 = ((Bq[0] + nxt[0]) / 2, (Bq[1] + nxt[1]) / 2) if nxt else (1., 1.)
                if min(A[0] - prev[0], A[1] - prev[1]) > pad * 2.5:
                    q = (A[0] - pad, A[1] - pad); blank(prev, q); prev = q
                rest = None
                if min(o1[0] - Bq[0], o1[1] - Bq[1]) > pad * 2.5: rest = o1; o1 = (Bq[0] + pad, Bq[1] + pad)
                outer = [(prev[0], 0), (o1[0], 0), (o1[1], 1), (prev[1], 1)]
                inner = [(A[0], v0), (Bq[0], v0), (Bq[1], v1), (A[1], v1)]
                if skip == (sg, i):  # an open door: only the rail above it stays
                    G = np.array([[S(lerp(prev[1], o1[1], t), v) for t in np.linspace(0, 1, 5)] for v in (v1, 1)]); emit(m, G, out, paint)
                else: frame_patch(m, S, outer, inner, out, paint, seal=seal, trim=trim, lining=lining, n=5, k=2)
                prev = o1
                if rest: blank(o1, rest); prev = rest
            if bpil:  # blacked-out pillars between the doors
                for i in range(len(spans) - 1):
                    A, Bq = spans[i][1], spans[i + 1][0]
                    G = np.array([[S(lerp(A[0], A[1], t), lerp(v0, v1, t)) + out * .002, S(lerp(Bq[0], Bq[1], t), lerp(v0, v1, t)) + out * .002] for t in np.linspace(0, 1, 5)])
                    emit(m, G, out, bpil)
        for fr, (a, b, w), on in ((True, front, True), (False, back, rear)):
            S = lambda x, v, fr=fr: s.screen(x, v, fr)
            d = s.screen(0, 1, fr) - s.screen(0, 0, fr); out = nrm(np.cross(V(1, 0, 0), d)) * (1 if fr else -1)
            if on: frame_patch(m, S, [(-1, 0), (1, 0), (1, 1), (-1, 1)], [(-w, a), (w, a), (w * .97, b), (-w * .97, b)], out, paint, seal=seal, depth=.01, n=8, k=2, lining=lining, trim=trim)
            else:
                G = np.array([[S(x, v) for x in np.linspace(-1, 1, 9)] for v in np.linspace(0, 1, 5)]); emit(m, G, out, paint); emit(m, G - out * .02, -out, lining)
        A = np.linspace(-1, 1, 13); Us = np.linspace(0, 1, 11)
        G = np.array([[s.roof(a, u) for a in A] for u in Us]); emit(m, G, (0, 1, 0), paint)
        emit(m, G - [0, .025, 0], (0, -1, 0), lining)
        # rounded rails soften the edges of the roof and the pillars
        with m.use(*paint):
            for sg in (1, -1):
                P = [s.side(u, 1, sg) + [-sg * rail * .5, -rail * .55, 0] for u in np.linspace(.01, .99, 11)]
                m.tube(P, rail, 8)
                for u, dz in ((1, -1), (0, 1)):
                    P = [s.side(u, v, sg) + [-sg * .012, 0, dz * .012] for v in np.linspace(0, 1, 6)]; m.tube(P, .022, 6)
            for fr in (True, False):
                P = [s.screen(a, 1, fr) + [0, -rail * .55, (-1 if fr else 1) * rail * .5] for a in np.linspace(-1, 1, 11)]; m.tube(P, rail * .9, 8)

    def roofy(s, x=0, u=.5): return s.roof(x / (s.w - s.lean), u)[1]


# ------------------------------------------------------------ fittings
def cushion(m, x, y, z, w, h, d, mat, sq=.35, n=(10, 6)):
    with m.use(*mat): soft(m, x, y, z, w, h, d, sq, n, shade=.05)


def seat(m, x, y, z, mat, w=.5, heads=True, lean=-.3, tall=.58):
    cushion(m, x, y + .07, z, w, .14, .5, mat)
    with m.at(x, y + .1, z - .24, rx=lean):
        cushion(m, 0, tall / 2, 0, w, tall, .13, mat)
        if w < .8:
            for sg in (1, -1): cushion(m, sg * (w / 2 - .05), tall * .45, .05, .1, tall * .8, .1, mat, .6, (8, 6))
        if heads:
            for o in ((0,) if w < .8 else (-.36, .36)):
                cushion(m, o, tall + .1, -.01, .25, .17, .1, mat, .45, (10, 6))
                with m.use(*SATIN):
                    for q in (-.06, .06): m.rod((o + q, tall - .03, 0), (o + q, tall + .04, 0), .007, 4, caps=False)


def interior(m, B, C, cloth='#4a4642', dash='#232324', seats=2, floor=.36, gap=.85, front=.95, open_=None):
    w = C.w - .04; zf, zr = C.zf - .02, C.zr + .06; top = B.top((zf + zr) / 2); D = ('matte', dash); K = ('cloth', col(cloth) * .8)
    m.m('matte', '#1c1b1a'); F(m, -w, zr, w, zf, floor)
    m.m('matte', '#2e2c2a')
    for sg in (1, -1):
        for a, b in (((zr, open_[0]), (open_[1], zf)) if open_ and sg < 0 else ((zr, zf),)):
            m.face([(sg * w, floor, a), (sg * w, floor, b), (sg * w, C.y0(b) + .02, b), (sg * w, C.y0(a) + .02, a)], (-sg, 0, 0))
            m.face([(sg * w, C.y0(a) + .02, a), (sg * w, C.y0(b) + .02, b), (sg * (w + .08), C.y0(b) + .01, b), (sg * (w + .08), C.y0(a) + .01, a)], (0, 1, 0))
        rc(m, sg * (w - .03), top - .25, zf - front, .06, .05, .5, .02)
    m.face([(-w, floor, zf), (w, floor, zf), (w, C.y0(zf) + .02, zf), (-w, C.y0(zf) + .02, zf)], (0, 0, -1))
    m.face([(-w, floor, zr), (w, floor, zr), (w, C.y0(zr) + .02, zr), (-w, C.y0(zr) + .02, zr)], (0, 0, 1))
    t = C.y0(zf)
    m.m(*D); slabx(m, roundpoly([(zf + .12, t - .3), (zf + .12, t + .0), (zf - .28, t + .035), (zf - .42, t - .03), (zf - .4, t - .3)], .03, 2), -w, w, .02)
    cushion(m, -.36, t + .04, zf - .3, .38, .1, .18, D, .4, (10, 6))
    rc(m, 0, floor, zf - .75, .22, .22, .7, .03)
    m.m(*BLACK); rc(m, 0, t - .3, zf - .43, .24, .24, .04, .01)
    with m.at(-.36, t - .02, zf - .56, rx=-1.15):
        m.m(*RUBBER); hoop(m, 0, 0, 0, .185, .016, 18, 5); m.cyl(0, -.02, 0, .06, .045, 12); m.box(-.18, -.012, -.025, .18, .012, .025, bev=-1); m.box(-.02, -.012, -.18, .02, .012, 0, bev=-1); m.cyl(0, -.3, 0, .03, .3, 6, caps=False)
    m.m(*BLACK); rc(m, 0, C.H - .13, C.tf - .06, .22, .06, .03, .01); m.rod((0, C.H - .08, C.tf - .06), (0, C.H, C.tf - .02), .01, 4, caps=False)
    for sg in (1, -1): cushion(m, sg * .33, C.H - .03, C.tf - .14, .36, .025, .16, ('matte', '#77736b'), .3, (8, 4))
    tall = min(.58, C.H - (floor + .18) - .3)
    seat(m, -.36, floor + .08, zf - front, K, tall=tall); seat(m, .36, floor + .08, zf - front, K, tall=tall)
    if seats > 1:
        zb = max(zf - front - gap, min(C.tr + .55, zf - front - .6)); room = C.H - (floor + .28)
        seat(m, 0, floor + .1, zb, K, w * 2 - .16, tall=min(.55, room - .12), heads=room > .85, lean=-.25)
        if zb - .45 > zr: m.m('matte', '#1e1e1e'); F(m, -w, zr, w, zb - .4, C.y0(zr) - .03)
    # where a driver sits: the game seats one in moving traffic
    m.driver = [-.36, floor + .12, zf - front, round(min(1., (C.H - .08 - (floor + .12)) / .95), 3)]


def person(m, x, y, z, coat='#2a2c30', skin_='#9a7662', hair='#2a201a'):
    """Someone at the wheel, seen dimly through glass."""
    K, S = ('matte', coat), ('matte', skin_)
    with m.at(x, y, z - .08, rx=-.22):
        cushion(m, 0, .3, 0, .42, .6, .24, K, .6, (12, 8))
        cushion(m, 0, .55, 0, .46, .16, .22, K, .7, (10, 6))
        cushion(m, 0, .66, .01, .11, .12, .11, S, .9, (8, 4))
        cushion(m, 0, .79, .03, .16, .22, .2, S, .85, (12, 8))
        cushion(m, 0, .84, .0, .175, .16, .2, ('matte', hair), .85, (12, 6))
        for sg in (1, -1):
            with m.use(*K): pipe(m, [(sg * .21, .55, 0), (sg * .24, .32, .14), (sg * .17, .36, .42)], .045, 6, 3)
            cushion(m, sg * .17, .37, .46, .07, .08, .09, S, .9, (6, 4))


def door_mirror(m, C, paint, z=None, big=1.):
    z = C.zf - .2 if z is None else z
    for sg in (1, -1):
        p = C.side(C.u_at(z, .08), .08, sg)
        with m.at(*p):
            m.m(*BLACK); m.beam((-.02 * sg, -.01, 0), (sg * .07, .03, -.01), .05, .04)
            with m.at(sg * .13 * big, .06, -.02, ry=sg * .15):
                cushion(m, 0, 0, 0, .17 * big, .11 * big, .09, paint, .45, (12, 8))
                with m.at(0, 0, -.043, ry=PI):
                    m.m('chrome', '#9aa4ac'); m.face([(a, b, 0) for a, b in rrect(.14 * big, .085 * big, .025, 2)], (0, 0, 1))


def handle(m, B, z, y, mat=BLACK):
    for sg in (1, -1):
        x = B.x(z, y)
        with side(m, sg, x - .004, y, z):
            m.m(*DARK); m.face([(a, b, .006) for a, b in rrect(.17, .05, .015, 2)], (0, 0, 1))
            m.m(*mat); rc(m, 0, -.004, .012, .15, .022, .02, .008)
            m.m(*CHROME); disc(m, -.11 if sg > 0 else .11, 0, .007, .01, 8)


def wipers(m, C):
    m.m(*BLACK)
    for a in (-.72, .08):
        o = V(0, .012, .012)
        P = [C.screen(a, .06) + o, C.screen(a + .3, .12) + o, C.screen(a + .62, .15) + o]
        m.tube(P, .007, 4); m.tube([C.screen(a + .12, .12) + o * 1.3, C.screen(a + .45, .155) + o * 1.3, C.screen(a + .75, .18) + o * 1.3], .009, 4)


def plate(m, k, x, y, z, sg=1, tilt=0.):
    with m.at(x, y, z, ry=0 if sg > 0 else PI):
        with m.at(rx=tilt):
            m.m(*BLACK); rc(m, 0, -.062, -.012, .535, .124, .03, .006)
            with m.use(*TEX): m.card(0, -.0555, .0045, .52, .111, CAR.rect(('pf' if sg > 0 else 'pr') + str(k % len(PLATES))))


def lamp(m, B, sg, x0, x1, y0, y1, kind='head', glow=True, flip=False):
    """A lamp unit following the body: dark gasket, reflector and a lens standing proud."""
    B.patch(m, sg, x0 - .012, x1 + .012, y0 - .012, y1 + .012, BLACK, .004, 6, 2)
    k = kind
    if kind == 'head' and (x1 - x0) > (y1 - y0) * 2.6: k = 'head2'
    if kind == 'tail' and (y1 - y0) > (x1 - x0): k = 'tail2'
    u0, v0, u1, v1 = CAR.rect(k)
    if flip: u0, u1 = u1, u0
    B.patch(m, sg, x0, x1, y0, y1, TEX, .009, 8, 3, uv=(u0, v0, u1, v1), bulge=.006)
    if glow:
        w, h = x1 - x0, y1 - y0
        if kind == 'head': B.patch(m, sg, x0 + w * .12, x1 - w * .12, y0 + h * .2, y1 - h * .2, ('headlamp', '#fff2d8'), .017, 4, 1)
        else: B.patch(m, sg, x0 + w * .1, x1 - w * .1, y0 + h * .5, y1 - h * .15, ('headlamp', '#c01008'), .017, 4, 1)


def grille(m, B, x, y0, y1, bars=5, mat=BLACK, frame=None, upright=0):
    B.patch(m, 1, -x, x, y0, y1, DARK, .004, 8, 2)
    with m.use(*mat):
        for y in np.linspace(y0, y1, bars + 2)[1:-1]:
            m.tube([(q, y, B.zend(q, y) + .012) for q in np.linspace(-x, x, 9)], .006, 4)
        for q in np.linspace(-x, x, upright + 2)[1:-1]: m.rod((q, y0, B.zend(q, y0) + .01), (q, y1, B.zend(q, y1) + .01), .006, 4, caps=False)
    if frame:
        P = [(q, y0) for q in np.linspace(-x, x, 9)] + [(q, y1) for q in np.linspace(x, -x, 9)]
        with m.use(*frame): m.tube([(a, b, B.zend(a, b) + .012) for a, b in P + P[:1]], .01, 5)


def badge(m, x, y, z, sg=1, r=.03):
    with m.at(x, y, z, ry=0 if sg > 0 else PI):
        with m.at(rx=H90): m.m(*CHROME); m.lathe([(r, -.01), (r, .006), (r * .8, .012), (0, .014)], 14)
        m.m('lens', '#1c2c5a'); disc(m, 0, 0, .0145, r * .6, 12, ry=.8)


def round_lamp(m, x, y, z, r, rim=CHROME, glow='#fff2d8', deep=.08):
    with m.at(x, y, z, rx=H90):
        m.m(*rim); m.lathe([(r * 1.1, -deep), (r * 1.16, -.01), (r * 1.14, .012), (r * 1.06, .022), (r * .99, .012)], 24)
    a = np.linspace(0, 2 * PI, 24, endpoint=False); c, s_ = np.cos(a), np.sin(a); u0, v0, u1, v1 = CAR.rect('round')
    v = np.vstack([[x, y, z + .02], np.stack([x + r * c, y + r * s_, np.full(24, z + .012)], 1)])
    uv = np.stack([lerp(u0, u1, np.r_[.5, .5 + .5 * c]), lerp(v0, v1, np.r_[.5, .5 + .5 * s_])], 1)
    with m.use(*TEX): m.add(v, [[0, 1 + i, 1 + (i + 1) % 24] for i in range(24)], nrm(np.c_[np.r_[0, c * .3], np.r_[0, s_ * .3], np.ones(25)]), uv)
    if glow: m.m('headlamp', glow); disc(m, x, y, z + .024, r * .75, 16)


def exhaust(m, B, x=.45, y=.25):
    with m.at(x, y, -B.hl + .25, rx=-H90):
        m.m('metal', '#6a625c'); m.lathe([(.026, 0), (.026, .3), (.022, .3), (.022, .25)], 12)


def wheel(m, style='steel', r=1., w=.62, seg=28):
    """A road wheel of unit radius, axle along X, its face toward +X."""
    h = w / 2; rim = .64
    with m.at(R=rotZ(-H90)):  # local +Y is +X
        m.m('rubber', '#1d1d1e')
        P = [(rim, -h * .85), (.9, -h), (1, -h * .6)]
        for g in (-.3, 0, .3): P += [(1, h * (g - .1)), (.97, h * g), (1, h * (g + .1))]
        P += [(1, h * .6), (.99, h * .78), (.95, h * .93), (.86, h * 1.02), (.74, h), (rim, h * .85)]
        m.lathe(P, seg)
        m.m(*DARK); m.lathe([(0, -h * .8), (rim, -h * .8)], 16); m.lathe([(rim, h * .2), (0, h * .2)], 20)
        m.m('metal', '#5a5652'); m.lathe([(.5, h * .3), (.2, h * .3)], 20)  # brake disc
        f = h * .8
        if style == 'steel':  # pressed steel with a bright hubcap
            m.m('metal', '#8c8e90'); m.lathe([(rim + .02, f), (rim + .03, f + .03), (rim, f + .05), (rim - .04, f), (.56, f - .04), (.5, f - .1), (.42, f - .06), (.36, f + .02), (0, f + .04)], seg, smooth=False)
            m.m(*DARK)
            for i in range(12):
                a = i * PI / 6
                with m.at(math.cos(a) * .5, f - .085, math.sin(a) * .5, ry=-a): m.box(-.035, 0, -.05, .035, .012, .05, bev=-1, skip='d')
            m.m(*CHROME); m.lathe([(.34, f + .02), (.33, f + .07), (.26, f + .13), (.12, f + .17), (0, f + .18)], 18)
        elif style == 'trim':  # a full plastic wheel trim
            m.m('metal', '#a8aaac'); m.lathe([(rim + .01, f), (rim, f + .05), (.58, f + .07), (.3, f + .12), (.16, f + .15), (0, f + .16)], seg)
            m.m(*DARK)
            for i in range(14):
                a = i * 2 * PI / 14
                with m.at(math.cos(a) * .44, f + .1, math.sin(a) * .44, ry=-a):
                    with m.at(rz=-.1): m.box(-.1, -.02, -.022, .1, .008, .022, bev=-1, skip='d')
            m.m(*CHROME); m.lathe([(.14, f + .15), (.12, f + .18), (0, f + .19)], 16)
        elif style == 'alloy':
            m.m('metal', '#b4b6b8'); m.lathe([(rim + .03, f - .02), (rim + .03, f + .03), (rim, f + .05), (rim - .05, f + .02), (rim - .07, f - .2)], seg, smooth=False)
            for i in range(5):
                a = i * 2 * PI / 5
                with m.at(0, f, 0, ry=-a):
                    for o in (-.07, .07):
                        with m.at(0, 0, o): slabx(m, [(-.035, -.06), (.035, -.06), (.03, .03), (-.03, .03)], .15, .62, .012, 1)
            m.lathe([(.24, f - .08), (.22, f + .03), (.16, f + .06), (0, f + .07)], 20)
            m.m(*DARK)
            for i in range(4):
                a = i * H90 + .4; m.cyl(math.cos(a) * .15, f + .05, math.sin(a) * .15, .03, .02, 6)
            m.m(*CHROME); m.lathe([(.08, f + .065), (.07, f + .085), (0, f + .09)], 12)
        elif style == 'cab':
            m.m('carpaint', '#141416'); m.lathe([(rim + .02, f), (rim + .03, f + .03), (rim, f + .05), (rim - .04, f), (.52, f - .08), (.42, f - .04), (.36, f + .04), (0, f + .05)], seg, smooth=False)
            m.m(*CHROME); m.lathe([(.4, f + .0), (.4, f + .06), (.34, f + .14), (.2, f + .2), (0, f + .22)], 28)
            m.lathe([(rim - .02, f + .03), (rim - .04, f + .06), (rim - .08, f + .03)], seg)
