"""Finer tailoring for the named roles: denser garments with modelled folds, stitched seams, and
pieces built in relief (aprons, sashes, lapels, collars, kerchiefs, cuffs, pockets)."""
import math
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter
from roles import *
import roles, gear, costume, wardrobe
import groom, grooms, gowns
from gowns import princess, gores, gathers, weave, inset, plain, pearl, beads, armband, girdle, masked, chain_, shimmer, flecks, frill, shoulder_loop, roll_on, cowl, capelet


# ====================================================================== paints
def stitched(lines, col=None, w=0.0025, depth=0.0016, dark=0.28, off=0.007, pitch=0.012, both_=False):
    """Seams with a raised welt and a row of stitches beside them. lines: f(t)->signed distance."""
    def f(t):
        for ln in lines:
            d = ln(t); g = np.exp(-(d / w) ** 2); welt = np.exp(-((np.abs(d) - w * 3) / (w * 2.5)) ** 2)
            t.h = t.h - g * depth + welt * depth * 0.4; t.mul(1 - g * dark + welt * 0.04)
            if col is not None:
                u = t.x * 0.71 + t.y + t.z * 0.53; dash = sstep(-0.2, 0.3, np.sin(u * 2 * np.pi / pitch))
                s = np.exp(-(((np.abs(d) if both_ else d) - off) / (w * 0.7)) ** 2) * dash
                t.mix(col, s * 0.75); t.h = t.h + s * depth * 0.4
    return f


def topstitch(col, at=0.008, key='edge', pitch=0.012, w=0.0016):
    """A dashed line of stitches following an edge."""
    def f(t):
        e = t.get(key, 1.0); u = t['u'] if 'u' in t.a else t.x + t.y + t.z
        s = np.exp(-((e - at) / w) ** 2) * sstep(-0.3, 0.3, np.sin(u * 2 * np.pi / pitch)); t.mix(col, s * 0.8); t.h = t.h + s * 0.0008
        t.mul(1 - 0.12 * np.exp(-((e - at * 1.8) / (w * 2)) ** 2))
    return f


def seams_of(o, col=None, front=True, back=True, sides=True, arms=True, **kw):
    """The usual seams of an upper garment: centre, sides, armholes and under the sleeves."""
    k = o.k; ua = o.ua; r0 = float(o.b.limbs['upperarm'][2][0]); L = []
    tor = lambda t: np.abs(t['part']) < 0.5
    if front or back: L.append(lambda t: np.where(tor(t) & (((t.z > 0) & front) | ((t.z <= 0) & back)), t.x, 9.0))
    if sides: L.append(lambda t: np.where(tor(t) & (np.abs(t.x) > o.cw * 0.5) & (t.y < ua[1] - r0), t.z - ua[2], 9.0))
    if arms:
        L.append(lambda t: np.where(np.abs(t['part']) > 0.5, (t['along'] - 0.06) * 0.5 * k, 9.0))
        L.append(lambda t: np.where((np.abs(t['part']) > 0.5) & (t.y < ua[1]), t.z - ua[2], 9.0))
    return stitched(L, col, **kw)


def creases(o, amt=1.0, waist=0.25, seed=0):
    """Folds where cloth really gathers: above the belt, inside the elbows, pulling from the armpits."""
    b = o.b; k = o.k; ua, fa, ha = b['upperarm'], b['forearm'], b['hand']; wy = o.Y(waist)
    tor = lambda t: (np.abs(t['part']) < 0.5) * 1.0; sl = lambda t: 1 - tor(t)
    return [folds(0.0035 * amt * k, 70 / k, (0.25, 1, 0.2), 3.0, seed + 1, 0.09 * amt, where=lambda t: tor(t) * (0.15 + gauss(t.y - wy - 0.05 * k, 0.08 * k)), sharp=True),
            folds(0.003 * amt * k, 55 / k, (0.8, 0.6, 0.1), 2.5, seed + 5, 0.07 * amt, where=lambda t: tor(t) * gauss(np.hypot(np.abs(t.x) - ua[0] * 0.8, t.y - ua[1] + 0.12 * k), 0.12 * k) * (t.x > 0)),
            folds(0.003 * amt * k, 55 / k, (-0.8, 0.6, 0.1), 2.5, seed + 6, 0.07 * amt, where=lambda t: tor(t) * gauss(np.hypot(np.abs(t.x) - ua[0] * 0.8, t.y - ua[1] + 0.12 * k), 0.12 * k) * (t.x <= 0)),
            folds(0.004 * amt * k, 85 / k, (1, 0.35, 0.3), 3.0, seed + 2, 0.10 * amt, where=lambda t: sl(t) * (0.25 + gauss(np.abs(t.x) - fa[0], 0.08 * k) + 0.6 * gauss(np.abs(t.x) - ha[0] + 0.08 * k, 0.05 * k)), sharp=True)]


def twill(amt=0.05, size=0.008, coord=None):
    """Diagonal weave and slubs in the yarn, coarse enough to survive in the atlas."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.2))
        s = np.sin((u + v) / size * 6.283 + 1.5 * fbm(t.P, 20, 1, 8)); slub = fbm(np.stack([u * 10, v * 120, u * 0], 1), 1.0, 2, 3) + fbm(np.stack([u * 120, v * 10, 5 + u * 0], 1), 1.0, 2, 4)
        t.mul(1 + amt * 0.5 * s + amt * 0.8 * slub); t.h = t.h + s * 0.0002 + slub * 0.0003
    return f


def worn(col=None, amt=0.3):
    """Fading on the high points and along edges."""
    def f(t):
        c = rgb(col) if col is not None else np.clip(t.mat.col * 1.25 + 0.04, 0, 1)
        n = fbm(t.P, 6, 3, 21); t.tone(c, np.clip(n * 1.5, 0, 1) * amt * 0.6 + sstep(0.02, 0.0, t.get('edge', 1.0) + n * 0.01) * amt)
    return f


def brocade(col, size=0.10, amt=0.8, metal_=0.0, coord=None, h=0.0012):
    """Scrolling acanthus brocade: mirrored curls around a central bud."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.2))
        j = np.floor(v / size); x = np.abs(((u / size + 0.5 * (j % 2)) % 1 - 0.5) * 2); y = ((v / size) % 1 - 0.5) * 2
        m = sstep(1.05, 0.85, np.hypot(x / 0.22, (y - 0.05) / 0.5)) * (0.55 + 0.45 * sstep(0.3, 0.5, np.hypot(x / 0.22, (y - 0.05) / 0.5)))
        for cx, cy, r, ph in ((0.45, 0.25, 0.32, 0.0), (0.38, -0.42, 0.26, 2.0), (0.75, -0.05, 0.2, 4.0)):
            dx, dy = x - cx, y - cy; d = np.hypot(dx, dy) / r; a = np.arctan2(dy, dx)
            sp = (d * 1.5 - (a + ph) / 6.283) % 1; m = np.maximum(m, sstep(0.28, 0.16, np.abs(sp - 0.5)) * sstep(1.05, 0.85, d))
        og = np.abs(x - 0.92 * np.cos(y * 1.57) ** 0.8 * (0.75 + 0.25 * np.cos(y * 3.14))); m = np.maximum(m, sstep(0.07, 0.03, og) * 0.8)
        t.tone(col, m * amt); t.h = t.h + m * h; t.rough = t.rough - m * 0.15
        if metal_: t.mask = np.maximum(t.mask, m * metal_)
    return f


def cloth_(o, col, cls='cloth', col2=None, amt=1.0, extra=(), pat=None, seam=True, thread=None, wear=0.2, grain=0.03, waist=0.25, **kw):
    """Upper-garment fabric with weave, creases, seams and wear. pat: a paint or (col, size, amt[, metal])."""
    ps = [vary(0.05, 5, col2, 0.4, 3)] if col2 is not None else []
    if grain and cls in ('cloth', 'felt', 'knit'): ps.append(twill(grain, 0.016, body_uv(o.c)))
    if pat is not None: ps.append(pat if callable(pat) else brocade(pat[0], pat[1], pat[2], pat[3] if len(pat) > 3 else 0.0, body_uv(o.c)))
    if amt: ps += creases(o, amt, waist)
    if seam: ps.append(seams_of(o, thread, **(seam if isinstance(seam, dict) else {})))
    if wear: ps.append(worn(None, wear))
    return fabric(col, cls, kw.pop('rough', None), kw.pop('v', 0.05), extra=ps + list(extra), **kw)


def fall_(col, cls='cloth', col2=None, amt=1.0, extra=(), pat=None, panels=8, gather=0.08, wear=0.2, grain=0.03, **kw):
    """Fabric for skirts and hems."""
    ps = [vary(0.05, 4, col2, 0.4, 3)] if col2 is not None else []
    if grain and cls in ('cloth', 'felt', 'knit'): ps.append(twill(grain, 0.016))
    if pat is not None: ps.append(pat if callable(pat) else brocade(pat[0], pat[1], pat[2], pat[3] if len(pat) > 3 else 0.0))
    if amt: ps.append(vfolds(0.005 * amt, 36, 0.09 * amt))
    if gather: ps.append(gathers(48, gather))
    if panels: ps.append(gores(panels, 0.14))
    if wear: ps.append(worn(None, wear))
    return fabric(col, cls, kw.pop('rough', None), kw.pop('v', 0.05), extra=ps + list(extra), **kw)


def legwear(o, col, cls='cloth', amt=1.0, extra=(), **kw):
    k = o.k; kn = o.knee; th = o.b['thigh']
    ps = [folds(0.0035 * amt * k, 75 / k, (0.2, 1, 0.3), 3, 3, 0.09 * amt, where=lambda t: 0.2 + gauss(t.y - kn, 0.08 * k) + 0.7 * gauss(t.y - 0.2 * k, 0.08 * k), sharp=True),
          folds(0.003 * amt * k, 60 / k, (0.6, 0.8, 0.2), 3, 4, 0.07 * amt, where=lambda t: gauss(t.y - o.hip + 0.1 * k, 0.08 * k) * (t.z > 0)),
          stitched([lambda t: np.where(np.abs(t.x) > th[0], t.z - th[2], 9.0)])]
    return fabric(col, cls, extra=ps + list(extra), **kw)


def leg_uv(o):
    """Pattern coordinates around each leg."""
    th = o.b['thigh']; return lambda t: (np.arctan2(np.abs(t.x) - th[0], t.z - th[2]) * 0.08, t.y)


def below(o, at, fn):
    """Apply a paint to the sleeves beyond fraction `at` of the arm."""
    x = lerp(o.b['upperarm'][0], o.b['hand'][0], at)
    return masked(fn, lambda t: (np.abs(t['part']) > 0.5) * sstep(x - 0.004, x + 0.004, np.abs(t.x)))


def hide(col, rough=0.45, thread=None, extra=(), **kw):
    """Worked leather with scuffs and stitching."""
    return leather(col, rough, wear=np.clip(rgb(col) * 1.6 + 0.08, 0, 1), extra=([topstitch(thread, 0.006)] if thread else []) + list(extra), **kw)


# ====================================================================== geometry helpers
def outer(src):
    """The outside of a garment, without rims or lining."""
    return src.sub(src.a['lining'][src.f].max(1) < 0.5) if 'lining' in src.a else src


def torso_of(src):
    m = outer(src); return m.sub(np.abs(m.a['part'][m.f]).max(1) < 0.5) if 'part' in m.a else m


def lay(o, src, a, v, gap=0.006):
    """Points and normals on garment `src` at Tailor coordinates (a, v)."""
    a, v = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float)); sh = a.shape
    C, D = o.T.rays(a.ravel(), v.ravel()); raw = torso_of(src); bv = raw.bvh()
    t, i, uv = bv.cast(C + D * 1.0, -D, 1.0); ok = i >= 0
    P = np.where(ok[:, None], C + D * (1.0 - t)[:, None], o.T.at(a.ravel(), v.ravel(), 0.01)); N = D.copy()
    if ok.any(): N[ok] = norm(bv.sample(raw.n, i[ok], uv[ok]))
    N = norm(lerp(N, D, 0.4))
    return (P + N * gap).reshape(sh + (3,)), N.reshape(sh + (3,))


def slab(G, N, th=0.005, closed=False):
    """A cloth panel with thickness from a grid and its outward normals."""
    m = shell_from(G, closed, 0.0); fl = (m.n[:G.shape[0] * G.shape[1]].reshape(G.shape) * N).sum() < 0
    m = shell_from(G, closed, th, (True, True), flip=fl, side=not closed); m.a['u'] = m.a['uv'][:, 0]; return m


def sheet2(G, N, gap=0.003, closed=False):
    """A two-sided cloth panel."""
    m = shell_from(G, closed, 0.0)
    if (m.n[:G.shape[0] * G.shape[1]].reshape(G.shape) * N).sum() < 0: m.flip()
    i = m.copy().flip(); i.v = i.v + i.n * gap; i.fill('lining', 1.0); r = merge([m, i]); r.a['u'] = r.a['uv'][:, 0]; return r


def strip(P, N, w, cols=5, puff=0.0, folds_=0, famp=0.0, closed=False):
    """Grid for a ribbon of half width w along P."""
    P = np.asarray(P, float); n = len(P); T, B, Nn = frames_along(P, N, closed); W = np.broadcast_to(np.asarray(w, float), (n,))[:, None]
    u = np.linspace(-1, 1, cols)[None]; h = puff * (1 - u ** 2) + (famp * np.sin(u * folds_ * np.pi + np.linspace(0, 3, n)[:, None]) if folds_ else 0)
    G = P[:, None] + B[:, None] * (W * u)[..., None] + Nn[:, None] * (h * np.ones((n, 1)))[..., None]
    return G, np.broadcast_to(Nn[:, None], G.shape)


# ====================================================================== the builder
class Tailored(Outfit):
    """Outfit with finer defaults and modelled folds."""

    def sleeve(self, to=0.97, ease=0.006, **kw):
        kw.setdefault('rows', max(4, int(13 * to))); kw.setdefault('fold', 0.0025); kw.setdefault('nf', 5)
        # long sleeves close in toward the wrist
        if np.isscalar(ease) and to > 0.9 and not kw.get('bell'): e = ease * self.k; ease = lambda t: e * (1 - 1.3 * sstep(0.7, 1.0, t))
        return Outfit.sleeve(self, to, ease, **kw)

    def top(self, mat, bottom=0.2, cut=None, neck=None, sleeves=0.97, gap=0.008, hang=0.3, name='top', hem=False, drape=0.0, **kw):
        """drape: depth of modelled folds above the waist."""
        kw.setdefault('n', 40); yb = self.Y(bottom) if np.isscalar(bottom) else float(np.mean(bottom(np.linspace(0, 3, 8))))
        kw.setdefault('rows', (int(np.clip((self.ua[1] - yb) / (0.04 * self.k), 4, 12)), 6, 5))
        if sleeves is not None: kw.setdefault('armhole', 3)
        if isinstance(sleeves, dict) and not np.isscalar(sleeves['ease']) and np.isscalar(gap) and sleeves.get('snug', True):
            e0, g = sleeves['ease'], max(gap - 0.004, 0) * self.k; sleeves = {**sleeves, 'ease': lambda t: e0(t) - g * sstep(0.6, 1.0, t)}
        if isinstance(sleeves, dict): sleeves = {k_: v for k_, v in sleeves.items() if k_ != 'snug'}
        if drape and 'shape' not in kw:
            k = self.k; ph = len(self.lk.items) * 1.7
            kw['shape'] = lambda t, a: drape * k * (0.5 + 0.5 * np.sin(a * 11 + ph + t * 4) * 0.7 + 0.3 * np.sin(a * 17 - t * 6)) * sstep(0.75, 0.1, t) * sstep(-0.1, 0.15, t)
        return Outfit.top(self, mat, bottom, cut, neck, sleeves, gap, hang, name, hem, **kw)

    def hem(self, mat, y0=0.25, drop=0.25, flare=0.04, folds=11, famp=0.009, follow=0.7, n=48, **kw):
        kw.setdefault('rows', max(5, int(drop / 0.045))); kw.setdefault('inner', 0.3)
        return Outfit.hem(self, mat, y0, drop, flare, folds, famp, follow, n, **kw)

    def gown(self, mat, y0=0.3, y1=0.03, flare=0.16, folds=12, famp=0.022, **kw):
        return gowns.gown(self, mat, y0, y1, flare, folds, famp, **kw)

    def legs(self, mat, to=0.97, frm=0.0, gap=0.005, ease=0.0, fold=0.003, seat=True, **kw):
        kw.setdefault('n', 16); kw.setdefault('rows', max(5, int(16 * (to - frm))))
        return Outfit.legs(self, mat, to, frm, gap, ease, fold, seat, **kw)

    def under(self, shoe='#3a2a20', hose='#4a4038'):
        self.both(shoes(self.c, 0.09, tris=260), leather(shoe, 0.45, dens=0.5), name='shoe')
        self.both(legs(self.c, frm=0.15, to=0.99, gap=0.0, n=10, rows=9), fabric(hose, dens=0.3), name='hose'); self.lk.meta['tuck'] = 1

    def boots(self, col='#3e2c20', top=0.6, cuff=0.0, mat=None, point=0.2, cuffc=None, **kw):
        k = self.k; b = self.b; ft = b['foot']
        kw.setdefault('tris', 520 if top > 0.2 else 340)
        if mat is None:
            mat = hide(col, 0.45, extra=[lambda t: (t.mix('#1c140e', sstep(0.022 * k, 0.016 * k, t.y)), setattr(t, 'h', t.h - 0.002 * np.exp(-((t.y - 0.02 * k) / 0.003) ** 2))),
                                         folds(0.0025 * k, 120 / k, (0, 1, 0.5), 3, 1, 0.1, where=lambda t: gauss(t.y - ft[1] - 0.04 * k, 0.06 * k), sharp=True),
                                         stitched([lambda t: np.where((t.z < ft[2]) & (t.y > ft[1]), np.abs(t.x) - ft[0], 9.0)]), grime(0.0, 0.1 * k, '#6a5a44', 0.3)])
        return Outfit.boots(self, col, top, cuff, mat, point, cuffc, **kw)

    def arm(self, mat, frm=0.0, to=1.0, gap=0.0, ease=None, **kw):
        kw.setdefault('n', 16); return Outfit.arm(self, mat, frm, to, gap, ease, **kw)

    def bare_arms(self, frm=0.3): return self.arm(self.c.skinmat, frm, 1.0, 0.0, rows=9)

    def cuff(self, mat, at=0.9, w=0.08, gap=0.014, flare=0.0):
        """A turned cuff fitted over the sleeve."""
        b, k = self.b, self.k; u, h = b['upperarm'], b['hand']; a0 = b.limbs['upperarm'][2][0]; rows, n = 5, 16
        path = np.array([lerp(u, h, t) for t in np.linspace(at, min(at + w, 1.04), rows)])
        G = limb_grid(b.clay, path, n, 0.0, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3); D = norm(G - path[:, None]); r = np.linalg.norm(G - path[:, None], axis=2) + gap * k
        src = self._sleeve_src(path[2])
        if src is not None:
            O = np.repeat(path[:, None], n, 1).reshape(-1, 3); far = a0 * 3; t, i, _ = src.bvh().cast(O + D.reshape(-1, 3) * far, -D.reshape(-1, 3), far)
            rs = np.where(i >= 0, far - t, 0).reshape(rows, n); rs = np.where(rs > 0, rs, rs.max(0, keepdims=True)); r = np.where(rs > 0, rs + 0.003 * k, r)
            r = gaussian_filter1d(r, 0.8, axis=1, mode='wrap')
        s = np.linspace(0, 1, rows)[:, None]; r = r + flare * k * s + 0.002 * k * np.sin(np.pi * s)
        m = limb_mesh(path[:, None] + D * r[..., None], 0.004 * k, (True, True)); m.a['u'] = m.a['uv'][:, 0]
        if src is not None: bind_to(self.c, m, src)
        else: b.bind(m, 2)
        return self.both(m, mat, name='arm')

    def _sleeve_src(self, p):
        for m in reversed(self.lk.meshes('body')):
            if m.meta.get('name') in ('top', 'bodice', 'coat') and (np.linalg.norm(m.v - p, axis=1) < 0.12 * self.k).sum() > 8: return outer(m)
        return None

    def puff(self, mat, frm=0.02, to=0.3, size=0.035, gap=0.016, pleats=8, n=32, rows=9, slash=None):
        """Gathered puff sleeve with pleats; slash adds raised panes over it."""
        k = self.k; b = self.b; u, h = b['upperarm'], b['hand']; a0 = b.limbs['upperarm'][2][0]
        path = np.array([lerp(u, h, t) for t in np.linspace(frm, to, rows)]); env = lambda t: np.maximum(np.sin(np.pi * t), 0) ** 0.7
        rf = lambda t, an, r: r + size * k * env(t) * (1 + (0.10 * np.cos(an * pleats) if pleats else 0))
        G = limb_grid(b.clay, path, n, gap * k, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3, rfun=rf)
        src = self._sleeve_src(path[-2])
        if src is not None:
            # stay outside the sleeve beneath
            D = norm(G - path[:, None]); O = np.repeat(path[:, None], n, 1).reshape(-1, 3); far = a0 * 3.5
            t_, i_, _ = src.bvh().cast(O + D.reshape(-1, 3) * far, -D.reshape(-1, 3), far)
            rs = np.where(i_ >= 0, far - t_, 0).reshape(rows, n); r = np.linalg.norm(G - path[:, None], axis=2)
            r = np.maximum(r, np.minimum(rs, a0 * 1.8) + 0.004 * k + (size * k * env(np.linspace(0, 1, rows)) * 0.8)[:, None]); G = path[:, None] + D * r[..., None]
        m = limb_mesh(G, 0.0); m.a['u'] = m.a['uv'][:, 0]
        if src is not None: bind_to(self.c, m, src, 2)
        else: b.bind(m, 2)
        self.both(m, mat, name='puff')
        if slash is not None:
            ms = []
            for j in range(0, n, max(1, n // pleats)):
                idx = [(j - 1) % n, j, (j + 1) % n]; S = G[:, idx]; D = norm(S - path[:, None]); S = S + D * (0.004 * k); S[:, 1] += D[:, 1] * 0.003 * k
                ms.append(slab(S, D, 0.003 * k))
            q = merge(ms); bind_to(self.c, q, m); self.both(q, slash, name='panes')
        return m

    def bell(self, mat, frm=0.5, to=1.0, flare=0.06, droop=0.12, gap=0.012, n=20, rows=8, swing=True):
        return Outfit.bell(self, mat, frm, to, flare, droop, gap, n, rows, swing)

    def belt(self, mat, y=0.2, w=0.04, gap=0.02, tilt=0.0, buckle_=GOLD, th=0.008, over=True):
        """A belt lying on whatever is worn beneath it."""
        k = self.k; yy = self.Y(y) if np.isscalar(y) else y; a = np.linspace(-np.pi, np.pi, 40, endpoint=False)
        Y = yy(a) if callable(yy) else yy - tilt * k * np.cos(a)
        P = self.T.at(a, Y + 0 * a, gap * k)
        if over: P = self.clear(P, 0.004 * k)
        m = band(P, w * k, th * k); m.a['edge'] = np.abs(m.a['g'][:, 0] - 0.375) * w * 2 * k; self.b.bind(m, 4); self.add(m, mat, name='belt')
        if buckle_ is not None:
            i = 20; p = P[i] + A(0, 0, th * k + 0.003)
            self.on(buckle(p, (0, 0, 1), w * 1.25 * k, w * 1.2 * k, 0.005 * k), m, metal(buckle_, 0.3) if isinstance(buckle_, str) else buckle_)
        return m

    def clear(self, P, gap=0.005, reach=0.08):
        """Push a ring of points out past every garment built so far."""
        ms = [Mesh(m.v, m.f, m.n) for m in self.lk.meshes('body') if m.meta.get('name') in ('top', 'vest', 'hem', 'skirt', 'coat', 'bodice', 'apron', 'overskirt')]
        if not ms: return P
        bv = merge(ms).bvh(); c = P.mean(0) * A(0, 0, 1) + P * A(0, 1, 0); d = norm(P - c); r = np.linalg.norm(P - c, axis=1); best = r.copy()
        for dy in (-0.015, 0, 0.015):
            far = r + reach * self.k; t, i, _ = bv.cast(c + d * far[:, None] + A(0, dy * self.k, 0), -d, 1.0); best = np.maximum(best, np.where(i >= 0, far - t + gap, 0))
        best = np.maximum(gaussian_filter1d(best, 1.0, mode='wrap'), best - 0.002)
        return c + d * best[:, None]

    def collar(self, mat, h=0.04, flare=0.01, neck=None, gap=0.010, opening=0.0, n=32, rows=5, **kw):
        return Outfit.collar(self, mat, h, flare, neck, gap, opening, n, rows, **kw)

    def buttons(self, src, mat, y0, y1, n=6, x=0.0, r=0.009, both_=False):
        ys = np.linspace(self.Y(y0), self.Y(y1), n); xs = [x * self.k] + ([-x * self.k] if both_ else [])
        return self.on(buttons(src, [(xx, y, 0) for xx in xs for y in ys], r * self.k, seg=8, h=0.6), src, mat)

    def piping(self, src, mat, r=0.005, pick=None):
        G = src.meta.get('G'); yb = G[0][:, 1].max() if G is not None else -1
        pk = pick or (lambda P: not (P[:, 1].max() < yb + 0.01 and np.ptp(P[:, 0]) > 0.1)); ms = []
        for P, _ in gowns.edges_of(src):
            if not pk(P): continue
            Q = np.vstack([P, P[:1]]); n = int(np.clip(np.linalg.norm(np.diff(Q, axis=0), axis=1).sum() / (0.018 * self.k), 12, 64))
            ms.append(sweep(resample(Q, n + 1)[:-1], r * self.k, 5, closed=True))
        return self.on(merge(ms), src, mat) if ms else None

    def cape(self, mat, length=None, **kw):
        kw.setdefault('n', 26); kw.setdefault('rows', 14); kw.setdefault('folds', 7); kw.setdefault('chains', 5)
        return Outfit.cape(self, mat, length, **kw)

    # ---- head-worn
    def hair(self, D_, shine=1.0, tone=0.5, shadow=False, **kw):
        """Wear a grooms.Do."""
        core = D_.core; self.hairmesh = core; self.c.hairmesh = core
        slot = getattr(self.fp, 'hslot', None)
        kw.setdefault('skin', getattr(self.fp, 'col', None)); mat = groom.under_mat(D_.col, D_.col2, **({'dye': (slot, D_.col)} if slot else {}), **kw)
        groom.wear(self.c, self.lk, core, D_.C, D_.col, D_.col2, D_.hang, shine=shine, tone=tone, shadow=shadow, mat=mat)
        if slot: self.lk.gex['groom']['ref'] = D_.col
        return D_

    def tail(self, root, d0=(0, -0.3, -1), L=0.25, w=0.03, kind='tail', col=None, col2=None, tiec='#6a2a2a', name='lock', pull=None, gap=0.03, stiff=0.25, **kw):
        col = col or self.fp.hcol; col2 = col2 if col2 is not None else getattr(self.fp, 'hcol2', None)
        path = drape_path(self.c, root, d0, L, gap, stiff, pull=pull) if self.b is not None else curve([root, root + norm(d0) * L * 0.3, root + A(0, -L, -0.05)], 24)
        C = groom.Cards(col, col2, seed=6, gloss=0.5)
        if kind == 'braid': m = groom.plait_cards(C, path, w, **kw); ties = [grooms.band_(path, 2, w * 0.9, 0.022), grooms.band_(path, 19, w * 0.62, 0.016, 0.004)]
        else: m = groom.tail_cards(C, path, w, kw.pop('n', 28), **kw); ties = [grooms.band_(path, 2, w * 0.75, 0.02)]
        slot = getattr(self.fp, 'hslot', None)
        groom.wear_tail(self.c, self.lk, path, m, C, col, col2, 'braid' if kind == 'braid' else 'hair', name, ties=ties if tiec else (), tiemat=fabric(tiec or '#000000', 'silk', dens=0.5), segs=3,
                        mat=groom.under_mat(col, col2, **({'dye': (slot, col)} if slot else {})))
        if slot: self.lk.gex['groom']['ref'] = col
        return path

    def strands(self, cards):
        """Loose strand cards in head space (plumes and the like)."""
        self.lk.__dict__.setdefault('gex', {}).setdefault('groom', dict(shine=0.9, tone=0.6))
        return self.lk.add(to_world(self.fp, cards), groom.STRAND, 'head', group='groom', name='plume')

    def plume(self, P, w, col, col2=None, **kw):
        m, c = grooms.plume(P, w, col, col2, **kw); self.head(m, plume_mat(col)); self.strands(c)


# ====================================================================== modelled pieces
def placket(o, src, mat, y0=0.2, y1=1.0, w=0.018, x=0.0, th=0.004, btn=None, nb=5, r=0.009):
    """A raised button band down the front."""
    k = o.k; ys = np.linspace(o.Y(y1), o.Y(y0), 12); xs = (x + np.linspace(-w, w, 3)) * k
    Q, N = on_mesh(src, np.array([(a, y, 0) for y in ys for a in xs]), (0, 0, -1), 0.004 * k); G = ring_fix(Q.reshape(12, 3, 3), 1, False); N = N.reshape(12, 3, 3)
    G[:, 1] += N[:, 1] * 0.002 * k; m = o.on(slab(G, N, th * k), src, mat, name='placket')
    if btn is not None: o.on(buttons(src, [(x * k, y, 0) for y in np.linspace(ys[-1] + 0.03 * k, ys[0] - 0.03 * k, nb)], r * k, gap=0.007 * k, seg=8, h=0.6), src, btn)
    return m


def patch_pocket(o, src, mat, x, y, w=0.045, h=0.05, flap=None, back=False):
    """A patch pocket standing off the garment."""
    k = o.k; d = (0, 0, 1 if back else -1); u = np.linspace(-1, 1, 5); t = np.linspace(0, 1, 5)
    pts = [((x + a * w * (1 - 0.15 * s ** 3)) * k, o.Y(y) + (0.5 - s) * 2 * h * k, 0) for s in t for a in u]
    Q, N = on_mesh(src, pts, d, 0.004 * k); G = Q.reshape(5, 5, 3); N = N.reshape(5, 5, 3)
    G = G + N * (0.006 * k * (1 - u ** 2)[None] * np.sin(np.pi * (0.2 + 0.8 * t))[:, None])[..., None]
    o.on(slab(G, N, 0.004 * k), src, mat, name='pocket')
    if flap is not None:
        F = G[:3] + N[:3] * 0.006 * k; F = F.copy(); F[2] = lerp(G[1], G[2], 0.6) + N[2] * 0.008 * k; o.on(slab(F, N[:3], 0.004 * k), src, flap, name='flap')


def revers(o, src, mat, y0=0.5, y1=1.02, w=0.055, x0=0.012, x1=0.075, notch=True, roll=0.008):
    """Folded lapels with a rolled edge and a notch."""
    k = o.k; ms = []
    for s in (1, -1):
        t = np.linspace(0, 1, 12)[:, None]; u = np.linspace(0, 1, 5)[None]
        prof = pchip([(0, 0.55), (0.12, 0.7), (0.16, 0.45 if notch else 0.8), (0.22, 1.0), (0.5, 0.8), (1, 0.08)], t[:, 0])[:, None]
        y = lerp(o.Y(y1), o.Y(y0), t) + 0.012 * k * u * (1 - t); x = s * (lerp(x1, x0, t ** 0.9) + w * prof * u) * k
        Q, N = on_mesh(src, np.stack([x.ravel(), (y + 0 * u).ravel(), 0 * x.ravel()], 1), (0, 0, -1), 0.005 * k)
        G = ring_fix(Q.reshape(12, 5, 3), 2, False); N = norm(ring_fix(N.reshape(12, 5, 3), 3, False))
        G = G + N * ((roll * np.exp(-((u - 0.15) / 0.3) ** 2) + 0.004 * u ** 2) * k * (1 - 0.6 * t))[..., None]
        ms.append(slab(G, N, 0.005 * k))
    return o.on(merge(ms), src, mat, name='lapels')


def baldric(o, src, mat, w=0.04, flip=1, y0=1.0, y1=0.15, folds_=2, knot=False, tails=0.0, x=None):
    """A sash or strap running over one shoulder and around the body, lying on the garment."""
    k = o.k; T = o.T; n = 56; th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    # an ellipse in (a, v): highest over the shoulder, lowest at the opposite hip
    hi = T.v_of(o.b.front(flip * (x or o.cw / k * 0.62) * k, o.sy + 0.02 * k))[1] if y0 >= 1.0 else o.Y(y0); lo = o.Y(y1)
    a = flip * np.pi / 2 + th; v = lerp(lo, hi, 0.5 + 0.5 * np.cos(th))
    P, N = lay(o, src, a, v, 0.006 * k)
    for _ in range(6): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25; N = norm(N + np.roll(N, 1, 0) + np.roll(N, -1, 0))
    G, NN = strip(P, N, w * k, 5, 0.004 * k, folds_, 0.003 * k, True)
    raw = torso_of(src); bv = raw.bvh(); i, uv, _ = bv.closest(G.reshape(-1, 3)); Q = bv.sample(raw.v, i, uv); Nq = norm(bv.sample(raw.n, i, uv))
    G2 = (Q + Nq * 0.007 * k).reshape(G.shape) + NN * (0.004 * k * (1 - np.linspace(-1, 1, 5) ** 2) + (0.0025 * k * np.sin(np.linspace(-1, 1, 5) * folds_ * np.pi) if folds_ else 0))[None, :, None]
    G2 = np.concatenate([G2, G2[:1]]); NN = np.concatenate([NN, NN[:1]])
    m = shell_from(G2, False, 0.0); fl = (m.n.reshape(G2.shape) * NN).sum() < 0; m = shell_from(G2, False, 0.005 * k, (False, False), flip=fl); m.a['u'] = m.a['uv'][:, 1]
    o.on(m, src, mat, name='sash')
    if knot or tails:
        p = P[n // 2] + N[n // 2] * 0.015 * k; o.on(sphere(p, A(0.03, 0.035, 0.03) * k, 10, 6), src, mat)
        if tails: hanging(o, mat, p, N[n // 2], tails, w * 0.8)
    return m


def hanging(o, mat, p, n, L=0.25, w=0.03, count=2, parent='hips', spread=0.03):
    """Loose ends of a sash or tie swinging from p."""
    k = o.k; n = norm(A(n) * A(1, 0, 1)); sd = norm(np.cross(A(0, 1, 0), n))
    for i in range(count):
        off = (i - (count - 1) / 2); t = np.linspace(0, 1, 8)
        P = A(p) + np.outer(t * L * k * (1 - 0.15 * i), A(0, -1, 0)) + np.outer(off * spread * k * (0.5 + 1.5 * t), sd) + np.outer((0.01 + 0.04 * t) * k, n)
        P = push_out(o.b.clay, P, 0.03 * k, 4); P[0] = p
        G, N = strip(P, np.tile(n, (8, 1)), w * k * (0.5 + 0.5 * sstep(0, 0.4, t)), 4, 0.003 * k, 1.5, 0.003 * k)
        m = sheet2(G, N, 0.003 * k); dangle(o.c, m, P[[0, 4, 7]], parent, 'cloth', col=0); o.add(m, mat, name='ends')


def cummerbund(o, mat, y=0.22, w=0.09, knot=1.2, tails=0.3, folds_=3):
    """A wrapped cloth sash around the waist."""
    k = o.k; a = np.linspace(-np.pi, np.pi, 44, endpoint=False); rows = 8; G = []
    for t in np.linspace(0, 1, rows):
        P = o.clear(o.T.at(a, np.full(44, o.Y(y) + (0.5 - t) * w * k), 0.015 * k), 0.006 * k); c = P.mean(0) * A(0, 0, 1) + P * A(0, 1, 0)
        G.append(P + norm(P - c) * (0.006 * math.sin(math.pi * t) + 0.003 * math.sin(t * folds_ * 2 * math.pi)) * k)
    G = ring_fix(np.array(G), 1, True); m = cloth(G, True, 0.006 * k, (True, True)); m.a['u'] = m.a['uv'][:, 0]; o.b.bind(m, 4); o.add(m, mat, name='sash')
    if tails:
        i = int(np.argmin(np.abs(a - knot))); n = norm((G[4, i] - G[4].mean(0)) * A(1, 0, 1)); p = G[4, i] + n * 0.015 * k
        o.on(sphere(p, A(0.035, 0.04, 0.035) * k, 10, 6), m, mat); hanging(o, mat, p, n, tails, 0.035)
    return m


def pinafore(o, mat, y0=0.25, y1=None, w=1.1, bib=None, bw=None, src=None, gap=0.03, flare=0.05, folds_=6, famp=0.010, tie=True, pocket_=False, straps=True):
    """A modelled apron: a folded skirt that follows the legs, an optional bib with a neck strap, and ties."""
    k = o.k; y1 = o.knee - 0.1 * k if y1 is None else y1; ya = o.Y(y0)
    under_ = getattr(o, 'G', None)
    if under_ is not None and hasattr(o.rig, 'zc'):
        G0 = under_; c = G0.shape[1] // 2; top_, bot_ = G0[0, c, 1], G0[-1, c, 1]; t1 = np.clip((top_ - y1) / (top_ - bot_), 0.1, 1)
        s = np.linspace(0, 1, 11)[:, None]; u = np.linspace(-1, 1, 21)[None]
        a = u * w * lerp(0.85, 1.0, s); t = lerp(0.01, t1 * (1 - 0.04 * np.abs(u) ** 4), s)
        G = gowns.sample(G0, a, t); zc = o.rig.zc
        # ride over the folds beneath
        R = np.linalg.norm((G - A(0, 0, zc)) * A(1, 0, 1), axis=2); R = np.maximum(gaussian_filter(maximum_filter(R, (1, 5), mode='nearest'), 1.0, mode='nearest'), R)
        R = R + (0.008 + 0.012 * s) * k + famp * k * s * (0.5 + 0.5 * np.sin(u * folds_ * np.pi))
        G = A(0, 0, zc) + gowns.outward(G, zc) * R[..., None] + G * A(0, 1, 0)
        m = cloth(G, False, 0.004 * k, (False, True)); m.a['u'] = m.a['uv'][:, 0]; o.rig(m); o.add(m, mat, name='apron')
    else:
        G = skirt_grid(o.c, ya, y1, flare * k, 21, 11, gap, folds_, famp * k, a=(-w, w), closed=False, hem=lambda a: 0.03 * k * (np.abs(a) / w) ** 4)
        rig = skirt_rig(o.b, G, n=4, segs=2, follow=0.85, stiff=1.2, closed=False, name=f'ap{len(o.sk.names)}_')
        o.lk.meta.setdefault('colliders', leg_colliders(o.b, 1.1)); skirt(o.c, o.lk, G, mat, 0.005, rig=rig, closed=False, name='apron', inner=0.5)
    if tie:
        o.belt(mat, y0, 0.03, gap - 0.01, buckle_=None, th=0.006)
        p = o.b.front(0, ya, (gap + 0.01) * k, back=True); o.add(bow(p, (0, 0, -1), 0.06 * k, 2.2), mat, 'spine', name='tie')
    if bib is not None:
        src = src or next(m for m in o.lk.meshes('body') if m.meta.get('name') == 'top')
        hw = (bw or o.cw / k * 0.6) * k; s = np.linspace(0, 1, 10)[:, None]; u = np.linspace(-1, 1, 11)[None]
        v = lerp(o.Y(bib), ya - 0.01 * k, s) + 0 * u; rad = np.maximum(o.T.radius(0 * v, v)[0], 0.05); a = np.arcsin(np.clip(u * hw * lerp(0.85, 1.25, s ** 1.5) / (rad * 1.15), -0.95, 0.95))
        B, N = lay(o, src, a, v, 0.008 * k); B = ring_fix(B, 3, False); N = norm(ring_fix(N, 3, False))
        B = B + N * (0.003 * k * np.sin(u * 7) * s)[..., None]
        o.on(slab(B, N, 0.005 * k), src, mat, name='bib')
        if pocket_: patch_pocket(o, src, mat, 0.0, lerp(y0, bib, 0.55), hw / k * 0.5, 0.04)
        if straps:
            zc, rx, rz, ny = o.neck_r(); p0 = B[0, -2]; p1 = B[0, 1]
            side = lambda sg, q: [q, o.b.front(sg * (rx + 0.015 * k), o.sy + 0.01 * k, 0.022 * k), A(sg * (rx + 0.02 * k), ny + 0.005, zc - 0.01)]
            P = curve(side(1, p0) + [A(0, ny - 0.005, zc - rz - 0.022 * k)] + side(-1, p1)[::-1], 24); P[2:-2] = push_out(o.b.clay, P[2:-2], 0.02 * k, 4)
            st = band(smooth_path(P, 3), 0.025 * k, 0.004 * k, out=norm(P - A(0, o.sy - 0.12 * k, zc)), closed=False); o.b.bind(st, 2); o.add(st, mat, name='strap')
    return G


def kerchief_(o, src, mat, L=0.13, w=0.03, back=0.10, spread=0.035):
    """A neckerchief: a soft roll around the neck, a knot, two hanging ends and a triangle at the back."""
    k = o.k; zc, rx, rz, y = o.neck_r(); a = np.linspace(-np.pi, np.pi, 32, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    r = 1 / np.sqrt((d[:, 0] / rx) ** 2 + (d[:, 2] / rz) ** 2) + 0.016 * k; fr = np.maximum(np.cos(a), 0) ** 3
    P = A(0, 0, zc) + d * (r + 0.012 * k * fr)[:, None] + np.outer(y - 0.012 * k - 0.03 * k * fr + 0.008 * k * np.maximum(-np.cos(a), 0), A(0, 1, 0))
    P = push_out(o.b.clay, P, 0.02 * k, 4)
    # lie on the garment
    raw = torso_of(src); bv = raw.bvh(); i, uv, dist = bv.closest(P); Qs = bv.sample(raw.v, i, uv); Ns = norm(bv.sample(raw.n, i, uv))
    need = np.where(dist < 0.06 * k, np.maximum(0.012 * k - ((P - Qs) * Ns).sum(1), 0), 0); P = P + Ns * gaussian_filter1d(maximum_filter(need, 5, mode='wrap'), 1.5, mode='wrap')[:, None]
    th = (0.013 - 0.003 * fr) * k * (1 + 0.12 * np.sin(a * 7))
    roll = sweep(P, np.stack([th * 1.2, th], 1), 8, up=d, closed=True); W_ = {'upperchest': 0.7, 'neck': 0.3}; o.add(roll, mat, W_, name='kerchief')
    Q, N = on_mesh(src, [P[16] - A(0, 0.008 * k, 0)], (0, 0, -1), 0.016 * k); p = Q[0].copy(); p[2] = max(p[2], P[16][2] + 0.004 * k)
    o.add(sphere(p, A(0.022, 0.02, 0.018) * k, 10, 6), mat, 'upperchest', name='knot')
    for i, s in enumerate((1, -1)):
        t = np.linspace(0, 1, 8); E = np.array([p + A(s * spread * k * (0.3 + tt), -L * k * tt * (1 - 0.15 * i), 0) for tt in t])
        E, Ne = on_mesh(src, E, (0, 0, -1), 0.012 * k); E[0] = p; E = smooth_path(E, 2) + Ne * (0.004 * k * (1 + i))
        G, NN = strip(E, Ne, w * k * pchip([(0, 0.4), (0.5, 1.0), (1, 0.15)], t), 5, 0.005 * k, 1, 0.003 * k)
        m = sheet2(G, NN, 0.003 * k); dangle(o.c, m, E[[0, 4, 7]], 'upperchest', 'stiff', col=0); o.add(m, mat, name='ends')
    if back:
        s = np.linspace(0, 1, 6)[:, None]; u = np.linspace(-1, 1, 7)[None]
        pts = np.stack([(u * 0.09 * k * (1 - s * 0.95)).ravel(), (y - 0.03 * k - s * back * k + 0 * u).ravel(), np.zeros(42)], 1)
        B, Nb = on_mesh(src, pts, (0, 0, 1), 0.008 * k); o.on(slab(ring_fix(B.reshape(6, 7, 3), 2, False), Nb.reshape(6, 7, 3), 0.004 * k), src, mat, name='kerchief')


def turned_collar(o, src, mat, w=0.06, h=0.025, opening=0.35, point=0.03):
    """A shirt or coat collar that stands and folds down onto the shoulders."""
    k = o.k; zc, rx, rz, y0 = o.neck_r(); n = 28; a = np.linspace(opening, 2 * np.pi - opening, n); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    r0 = 1 / np.sqrt((d[:, 0] / rx) ** 2 + (d[:, 2] / rz) ** 2) + 0.012 * k; end = sstep(1.2, 0.0, np.minimum(a - opening, 2 * np.pi - opening - a))
    base = A(0, y0 - 0.012 * k, zc) + d * r0[:, None] - np.outer(end * 0.02 * k, A(0, 1, 0))
    tp = o.T.neckline(*o.high())(a); out, _ = lay(o, src, a, tp - (w * k + point * k * end) * 1.3, 0.008 * k)
    top = base + A(0, h * k, 0) + d * 0.004 * k; mid = lerp(top, out, 0.4) + d * 0.014 * k + A(0, 0.008 * k, 0)
    G = ring_fix(np.array([base, top, lerp(top, mid, 0.5) + A(0, 0.006 * k, 0), mid, lerp(mid, out, 0.5), out]), 1, False)
    m = two_sided(G, False, 0.004 * k, A(0, y0 - 0.1 * k, zc)); o.b.bind(m, 4); o.sk.mixw(m, 'upperchest', np.full(len(m.v), 0.5))
    return o.add(m, mat, name='collar')


def yoke_trim(o, src, mat, drop=0.12, bdrop=0.08, w=0.14, width=0.02, th=0.004, pw=1.0):
    """A flat band of braid following a U around the neckline."""
    P, N = shoulder_loop(o, src, drop, bdrop, w, 48, 0.004 * o.k, pw)
    return o.on(band(P, width * o.k, th * o.k, out=N), src, mat, name='trim')


def rolled(o, mat, at=0.6, w=0.09, th=0.012):
    """A sleeve rolled up into a thick, uneven band."""
    b, k = o.b, o.k; u, h = b['upperarm'], b['hand']; a0 = b.limbs['upperarm'][2][0]; rows, n = 7, 16
    path = np.array([lerp(u, h, t) for t in np.linspace(at - w, at + 0.01, rows)])
    rf = lambda t, an, r: r + 0.012 * k + th * k * np.sin(np.pi * t) ** 0.6 * (1 + 0.25 * np.sin(t * 9 + an * 2))
    m = limb_mesh(limb_grid(b.clay, path, n, 0.0, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3, rfun=rf), 0.0); b.bind(m, 2); return o.both(m, mat, name='arm')


def bangle(o, mat, at=0.93, r=0.005, n=1):
    b, k = o.b, o.k; u, h = b['upperarm'], b['hand']; ms = []
    for i in range(n):
        c = lerp(u, h, at - i * 0.025); a = np.linspace(0, 2 * np.pi, 16, endpoint=False); hi = o.c.hi; rr = hi.get('wr', hi['W'] * 0.36) + r * 0.8 * k
        ms.append(sweep(c + np.stack([0 * a, np.cos(a) * rr * 0.8, np.sin(a) * rr], 1), r * k, 5, closed=True))
    return o.both(merge(ms), mat, 'hand_l', name='bangle')


def ring_(o, mat, finger=2, stone=None):
    f = o.c.hi['fingers'][finger]; a, b = f['j'][0], f['j'][1]; c = lerp(a, b, 0.55); R = frame(b - a); t = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    o.add(sweep(c + (np.outer(np.cos(t), R[:, 0]) + np.outer(np.sin(t), R[:, 1])) * f['r'] * 1.08, f['r'] * 0.28, 4, closed=True), mat, 'fingers1_l' if finger else 'index1_l', name='ring')
    if stone: o.add(gem(c + A(0, f['r'] * 1.2, 0), (0, 1, 0), f['r'] * 0.6), M('gem', stone), 'fingers1_l' if finger else 'index1_l')
