"""Solids described by distance fields, for moulded, cast and carved forms.
  s = box((0, .05, 0), (.1, .05, .1), r=.01).add(sphere((0, .1, 0), .05), k=.02).cut(cyl((0, .1, 0), .02, .2))
  P, N, I, ids = s.mesh(.002)"""
import ctypes as C, math
import numpy as np
import native as nv

OPS = dict(sph=1, box=2, cap=3, cyl=4, tor=5, ell=6, cone=7, plane=8, ext=9, lathe=10, union=20, sub=21, inter=22, shell=23, round=24, disp=25, xform=26, end=27, mirror=28, scale=29)
BIG = 1e3


def _ins(op, *a, id=0):
    r = [0.] * 16; r[0] = OPS[op]; r[1:1 + len(a)] = [float(x) for x in a]; r[15] = id; return r


class S:
    def __init__(s, code, aux=(), lo=(-BIG,) * 3, hi=(BIG,) * 3):
        s.code, s.aux, s.lo, s.hi = code, list(aux), np.array(lo, float), np.array(hi, float)

    def _cat(s, o, ins, lo, hi):
        off = len(s.aux); oc = [list(c) for c in o.code]
        for c in oc:
            if c[0] in (9, 10): c[1] += off
        return S(s.code + oc + [ins], s.aux + o.aux, lo, hi)
    def _post(s, ins, grow=0.): return S(s.code + [ins], s.aux, s.lo - grow, s.hi + grow)
    def _pre(s, ins, lo, hi): return S([ins] + s.code + [_ins('end')], s.aux, lo, hi)

    def add(s, o, k=0.): return s._cat(o, _ins('union', k), np.minimum(s.lo, o.lo) - k * .3, np.maximum(s.hi, o.hi) + k * .3)
    def cut(s, o, k=0., paint=False): return s._cat(o, _ins('sub', k, 1 if paint else 0), s.lo, s.hi)
    def keep(s, o, k=0.): return s._cat(o, _ins('inter', k), np.maximum(s.lo, o.lo), np.minimum(s.hi, o.hi))
    __add__ = add; __sub__ = cut; __and__ = keep
    def shell(s, t): return s._post(_ins('shell', t), t)
    def grow(s, r): return s._post(_ins('round', r), max(r, 0))
    def rough(s, amp, freq, oct=3, seed=0): return s._post(_ins('disp', amp, freq, oct, seed), amp)
    def id(s, i):
        code = [list(c) for c in s.code]
        for c in code:
            if c[0] < 20: c[15] = i
        return S(code, s.aux, s.lo, s.hi)

    def _corners(s): return np.array([[x, y, z] for x in (s.lo[0], s.hi[0]) for y in (s.lo[1], s.hi[1]) for z in (s.lo[2], s.hi[2])])
    def xf(s, t=(0, 0, 0), R=None, k=1.):
        R = np.eye(3) if R is None else np.asarray(R, float); t = np.asarray(t, float)
        c = (s._corners() * k) @ R.T + t
        return s._pre(_ins('xform', *R.T.ravel(), *t, k), c.min(0), c.max(0))
    def move(s, x=0, y=0, z=0): return s.xf((x, y, z) if np.isscalar(x) else x)
    def rot(s, rx=0, ry=0, rz=0): return s.xf(R=rotm(rx, ry, rz))
    def along(s, d, at=(0, 0, 0)):
        """Turns +Y onto direction d."""
        y = np.asarray(d, float); y /= np.linalg.norm(y); r = np.array([1., 0, 0]) if abs(y[0]) < .9 else np.array([0, 0, 1.])
        x = r - y * (r @ y); x /= np.linalg.norm(x); return s.xf(at, np.stack([x, y, np.cross(x, y)], 1))
    def mirror(s, ax='x'):
        f = [1. if a in ax else 0. for a in 'xyz']; lo, hi = s.lo.copy(), s.hi.copy()
        for i in range(3):
            if f[i]: m = max(abs(lo[i]), abs(hi[i])); lo[i], hi[i] = -m, m
        return s._pre(_ins('mirror', *f), lo, hi)
    def stretch(s, x, y, z): k = np.array([x, y, z], float); return s._pre(_ins('scale', x, y, z), s.lo * k, s.hi * k)

    def _prog(s): return nv.f32(s.code), len(s.code), nv.f32(s.aux or [0.])
    def eval(s, P):
        c, n, a = s._prog(); P = nv.f32(P).reshape(-1, 3); out = np.empty(len(P), np.float32)
        nv._L.sdf_eval(nv.ptr(c), n, nv.ptr(a), len(P), nv.ptr(P), nv.ptr(out)); return out
    def mesh(s, h, lo=None, hi=None):
        c, n, a = s._prog(); lo = nv.f32(s.lo if lo is None else lo); hi = nv.f32(s.hi if hi is None else hi)
        assert np.all(hi - lo < 100), 'unbounded field'
        nt = C.c_int(); m = nv._L.sdf_mesh(nv.ptr(c), n, nv.ptr(a), nv.ptr(lo), nv.ptr(hi), C.c_float(h), C.byref(nt))
        P = np.empty((m, 3), np.float32); N = np.empty((m, 3), np.float32); I = np.empty((nt.value, 3), np.uint32); ids = np.empty(m, np.int32)
        nv._L.sdf_get(nv.ptr(P), nv.ptr(N), nv.ptr(I), nv.ptr(ids))
        return P.astype(float), N.astype(float), I.astype(np.int64), ids


def rotm(rx=0, ry=0, rz=0):
    def r(a, i, j):
        M = np.eye(3); c, s = math.cos(a), math.sin(a); M[i, i] = c; M[i, j] = -s; M[j, i] = s; M[j, j] = c; return M
    return r(ry, 2, 0) @ r(rx, 1, 2) @ r(rz, 0, 1)


def _a(v): return np.asarray(v, float)
def sphere(c, r): c = _a(c); return S([_ins('sph', *c, r)], (), c - r, c + r)
def box(c, half, r=0.): c, h = _a(c), _a(half); return S([_ins('box', *c, *h, min(r, h.min()))], (), c - h, c + h)
def span(lo, hi, r=0.): lo, hi = _a(lo), _a(hi); return box((lo + hi) / 2, np.abs(hi - lo) / 2, r)
def cap(a, b, r, r2=None):
    a, b = _a(a), _a(b); r2 = r if r2 is None else r2; m = max(r, r2); return S([_ins('cap', *a, *b, r, r2)], (), np.minimum(a, b) - m, np.maximum(a, b) + m)
def cyl(c, r, h, e=0.):
    """Upright cylinder centred on c, of full height h."""
    c = _a(c); x = _a([r, h / 2, r]); return S([_ins('cyl', *c, r, h / 2, 0, min(e, r, h / 2))], (), c - x, c + x)
def cone(c, r1, r2, h, e=0.):
    c = _a(c); x = _a([max(r1, r2), h / 2, max(r1, r2)]); e = min(e, h / 2 * .9, max(min(r1, r2), 0) * .9)
    return S([_ins('cone', *c, r1, h / 2, r2, e)], (), c - x, c + x)
def rod(a, b, r, e=0., r2=None):
    a, b = _a(a), _a(b); L = np.linalg.norm(b - a)
    return (cyl((0, 0, 0), r, L, e) if r2 is None else cone((0, 0, 0), r, r2, L, e)).along(b - a, (a + b) / 2)
def torus(c, R, r): c = _a(c); x = _a([R + r, r, R + r]); return S([_ins('tor', *c, R, r)], (), c - x, c + x)
def ell(c, r): c, r = _a(c), _a(r); return S([_ins('ell', *c, *r)], (), c - r, c + r)
def plane(n, d=0.):
    """Solid on the side opposite n."""
    n = _a(n) / np.linalg.norm(n); return S([_ins('plane', *n, d)])
def ext(pts, depth, e=0.):
    """Outline in XY extruded along Z, centred."""
    p = _a(pts); return S([_ins('ext', 0, len(p), depth / 2, e)], p.ravel().tolist(), [*p.min(0), -depth / 2], [*p.max(0), depth / 2])
def extx(pts, depth, e=0.):
    """Outline in (z, y) extruded along X."""
    return ext(pts, depth, e).xf(R=np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]]))
def exty(pts, depth, e=0.):
    """Outline in (x, z) extruded along Y."""
    return ext(pts, depth, e).xf(R=np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]]))
def lathe(prof, r=0.):
    """Closed outline [(r, y), ...] turned about Y."""
    p = _a(prof).copy(); m = p[:, 0].max() + r
    p[p[:, 0] <= 1e-9, 0] = -m  # no seam down the axis
    return S([_ins('lathe', 0, len(p), r)], p.ravel().tolist(), [-m, p[:, 1].min() - r, -m], [m, p[:, 1].max() + r, m])
def path(pts, r, k=0.):
    pts = _a(pts); R = np.broadcast_to(_a(r), len(pts)) if np.ndim(r) == 0 or len(r) == len(pts) else np.interp(np.linspace(0, 1, len(pts)), np.linspace(0, 1, len(r)), r)
    return union([cap(pts[i], pts[i + 1], R[i], R[i + 1]) for i in range(len(pts) - 1)], k)
def union(L, k=0.):
    L = list(L); s = L[0]
    for o in L[1:]: s = s.add(o, k)
    return s
