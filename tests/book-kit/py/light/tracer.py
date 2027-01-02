"""Python side of the path tracer (bake.cpp) and Open Image Denoise.

Other bakers can use it directly:
    T = light.Tracer(pos, nrm, idx)
    ao = T.ao(points, normals, radius=0.5)[:, 0]
"""
import ctypes as C
import glob, math, os, subprocess
import numpy as np
from .util import NATIVE, HERE, KIT, unit, basis

_lib = None


def lib():
    global _lib
    if _lib is None:
        so, src = os.path.join(NATIVE, 'libkitbake.so'), os.path.join(HERE, 'bake.cpp')
        if not os.path.exists(so) or os.path.getmtime(src) > os.path.getmtime(so):
            subprocess.run(['sh', os.path.join(KIT, 'tools/light/setup.sh')], check=True)
        L = _lib = C.CDLL(so)
        P, I, F = C.c_void_p, C.c_int, C.c_float
        sig = {'threads': (None, [I]), 'new': (P, []), 'free': (None, [P]), 'tex': (I, [P, I, I, P]),
               'geom': (None, [P, I, P, P, P, P, I, P, P, I, P]), 'sun': (None, [P, P, P, F, I]), 'sky': (None, [P, I, I, P]),
               'opts': (None, [P, I, F, F, P, F]), 'portals': (None, [P, I, P]), 'lights': (None, [P, I, P, P, F]),
               'surface': (None, [P, I, P, P, P, P, I, I, F, I, P]), 'probes': (None, [P, I, P, I, I, P, I, I, P, P]),
               'ao': (None, [P, I, P, P, I, F, P]), 'cache': (None, [P, I, P, F]), 'fill': (None, [P, I, P, P, I, I, P]), 'cast': (None, [P, I, P, P, F, I, P]),
               'pano': (None, [P, P, I, I, I, I, P]), 'view': (None, [P, P, P, F, I, I, I, P, P, P])}
        for k, (res, a) in sig.items():
            f = getattr(L, 'bk_' + k)
            f.restype, f.argtypes = res, a
        if os.environ.get('KIT_THREADS'):
            L.bk_threads(int(os.environ['KIT_THREADS']))
    return _lib


def f32(a):
    return np.ascontiguousarray(a, np.float32)


def i32(a):
    return np.ascontiguousarray(a, np.int32)


def ptr(a):
    return None if a is None else a.ctypes.data


# material flags
TWO, VISONLY, NOSHADOW, SKY, INVIS, CUT = 1, 2, 4, 8, 16, 32
# light flags
L_NOSHADOW, L_TWO, L_VISIBLE, L_MIXED, L_NOKEY = 1, 2, 4, 8, 16
POINT, SPOT, RECT, TUBE, BEAM = 0, 1, 2, 3, 4
NL = 28


def material(albedo=(0.5, 0.5, 0.5), tex=-1, emit=(0, 0, 0), flags=0, opacity=1.0, rough=0.6, metal=0.0, etex=-1, cutoff=0.5, trans=0.0):
    return [*map(float, albedo), tex, *map(float, emit), flags, opacity, rough, metal, etex, cutoff, trans, 0, 0]


def auto_range(peak):
    return float(np.clip(math.sqrt(max(peak, 1e-6) / 0.01), 2, 80))


def light(kind, pos, col, rng=None, d=(0, -1, 0), radius=0.05, u=(0, 0, 0), v=(0, 0, 0), cos_out=0.0, cos_in=0.0,
          flags=0, soft=0.0, near=0.2, bounce=1.0, decay=2.0, clear=0.0, panes=(0, 0)):
    col = np.asarray(col, float)
    if not rng:
        rng = auto_range(float(col.max()) * (4 * np.linalg.norm(np.cross(u, v)) if kind == RECT else 1))
    return [kind, *pos, *col, rng, *unit(d), radius, *u, cos_out, *v, cos_in, flags, soft, near, bounce, decay, clear, *panes]


class Tracer:
    def __init__(self, pos=None, nrm=None, idx=None, uv=None, mat=None, materials=None, textures=(), col=None):
        self.L = lib()
        self.h = self.L.bk_new()
        self.lo, self.hi = np.zeros(3), np.ones(3)
        self.nlights = 0
        for t in textures:
            self.texture(t)
        if pos is not None:
            self.geometry(pos, nrm, idx, uv, mat, materials, col)
        self.options()

    def __del__(self):
        self.close()

    def close(self):
        if getattr(self, 'h', None):
            self.L.bk_free(self.h)
            self.h = None

    def texture(self, t):
        t = np.asarray(t, np.float32)
        if t.shape[2] == 3:
            t = np.dstack([t, np.ones(t.shape[:2], np.float32)])
        t = f32(t)
        return self.L.bk_tex(self.h, t.shape[1], t.shape[0], ptr(t))

    def geometry(self, pos, nrm=None, idx=None, uv=None, mat=None, materials=None, col=None):
        P = f32(pos).reshape(-1, 3)
        I = i32(np.arange(len(P)) if idx is None else idx).reshape(-1, 3)
        if nrm is None:
            import kitgeo
            nrm = kitgeo.vertex_normals(P, I)
        N = f32(nrm)
        UV = f32(np.zeros((len(P), 2)) if uv is None else uv)
        M = i32(np.zeros(len(I)) if mat is None else mat)
        mats = f32(materials if materials is not None else [material(flags=TWO)]).reshape(-1, 16)
        Cc = None if col is None else f32(col)
        self.L.bk_geom(self.h, len(P), ptr(P), ptr(N), ptr(UV), ptr(Cc), len(I), ptr(I), ptr(M), len(mats), ptr(mats))
        if len(P):
            self.lo, self.hi = P.min(0), P.max(0)

    def options(self, bounces=4, clamp=40.0, bounce=1.0, ambient=(0, 0, 0), eps=0.002):
        a = f32(ambient)
        self.L.bk_opts(self.h, int(bounces), clamp, bounce, ptr(a), eps)

    def sun(self, d, col, angle=0.01, baked=False):
        d, c = f32(d), f32(col)
        self.L.bk_sun(self.h, ptr(d), ptr(c), angle, int(baked))

    def sky(self, img):
        img = f32(img)
        if img.ndim == 1:
            self.L.bk_sky(self.h, 1, 1, ptr(img))
        else:
            self.L.bk_sky(self.h, img.shape[1], img.shape[0], ptr(img))

    def lights(self, L, box=None, cell=3.0):
        box = f32(box if box is not None else [*self.lo, *self.hi])
        a = f32(L).reshape(-1, NL)
        self.nlights = len(a)
        self.L.bk_lights(self.h, len(a), ptr(a), ptr(box), cell)

    def portals(self, P):
        a = f32(P).reshape(-1, 16)
        self.L.bk_portals(self.h, len(a), ptr(a))

    def surface(self, P, N, J=None, spp=128, dspp=32, ao=1.0, seed=1, G=None, chunk=200000):
        """(n,20): direct 0:3, indirect 3:6, dir 6:9, weight 9, sun 10, back 11, ao 12, sky 13, bent 14:17, shut in 17."""
        P, N = f32(P).reshape(-1, 3), f32(N).reshape(-1, 3)
        J = None if J is None else f32(J).reshape(-1, 6)
        G = None if G is None else f32(G)
        out = np.zeros((len(P), 20), np.float32)
        for s in range(0, len(P), chunk):
            e = min(len(P), s + chunk)
            o = out[s:e]
            args = [P[s:e], N[s:e], None if G is None else G[s:e], None if J is None else J[s:e]]
            self.L.bk_surface(self.h, e - s, *map(ptr, args), int(spp), int(dspp), ao, seed + s, ptr(o))
        return out

    def probes(self, P, spp=256, dspp=32, cell=None, keys=0, seed=1):
        """(n,40): indirect SH 0:12, direct SH 12:24, sun 24, back 25, sky 26, free 27, axes 28:34, offset 34:37, valid 37."""
        P = f32(P).reshape(-1, 3)
        out = np.zeros((len(P), 40), np.float32)
        K = np.zeros((len(P), keys, 8), np.float32) if keys else None
        c = None if cell is None else f32(np.broadcast_to(cell, 3))
        if len(P):
            self.L.bk_probes(self.h, len(P), ptr(P), int(spp), int(dspp), ptr(c), keys, seed, ptr(out), ptr(K))
        return (out, K) if keys else out

    def cache(self, P=None, N=None, E=None, cell=0.25):
        """Install an irradiance cache that gather rays read instead of tracing further. cache() clears it."""
        if P is None:
            self.L.bk_cache(self.h, 0, None, cell)
            return
        a = f32(np.c_[P, N, E])
        self.L.bk_cache(self.h, len(a), ptr(a), cell)

    def fill(self, P, N, spp=64, cached=False):
        """(n,4): total irradiance including sun, and backface fraction."""
        P, N = f32(P).reshape(-1, 3), f32(N).reshape(-1, 3)
        o = np.zeros((len(P), 4), np.float32)
        if len(P):
            self.L.bk_fill(self.h, len(P), ptr(P), ptr(N), int(spp), -1 if cached else 1, ptr(o))
        return o

    def ao(self, P, N, spp=64, radius=1.0):
        """(n,4): openness and bent normal."""
        P, N = f32(P).reshape(-1, 3), f32(N).reshape(-1, 3)
        o = np.zeros((len(P), 4), np.float32)
        if len(P):
            self.L.bk_ao(self.h, len(P), ptr(P), ptr(N), spp, radius, ptr(o))
        return o

    def cast(self, O, D, far=1e4, mask=0):
        """(n,5): distance, triangle or -1, normal."""
        O, D = f32(O).reshape(-1, 3), f32(D).reshape(-1, 3)
        O, D = f32(np.broadcast_to(O, np.broadcast(O, D).shape)), f32(np.broadcast_to(D, np.broadcast(O, D).shape))
        o = np.zeros((len(O), 5), np.float32)
        if len(O):
            self.L.bk_cast(self.h, len(O), ptr(O), ptr(D), far, mask, ptr(o))
        return o

    def pano(self, p, w=256, spp=32, sun=True):
        o = np.zeros((w // 2, w, 3), np.float32)
        p = f32(p)
        self.L.bk_pano(self.h, ptr(p), w, w // 2, spp, int(sun), ptr(o))
        return o

    def view(self, p, t, fov=55, w=640, h=360, spp=32, clean=True):
        o, a, n = (np.zeros((h, w, 3), np.float32) for _ in range(3))
        p, t = f32(p), f32(t)
        self.L.bk_view(self.h, ptr(p), ptr(t), fov, w, h, spp, ptr(o), ptr(a), ptr(n))
        return denoise(o, normal=n, albedo=a) if clean else o


def portal(pos, normal, size, up=None, gain=(1, 1, 1), reach=40.0):
    n = unit(normal)
    u, v = basis(n, up)
    return [*pos, *(u * size[0] / 2), *(v * size[1] / 2), *n, *gain, reach]


# ------------------------------------------------------------------ Open Image Denoise
_oidn = None


def denoise(img, directional=False, normal=None, albedo=None):
    global _oidn
    if _oidn is None:
        cands = glob.glob(os.path.join(NATIVE, 'oidn/lib/libOpenImageDenoise.so.2')) + ['libOpenImageDenoise.so.2']
        O = C.CDLL(cands[0])
        P = C.c_void_p
        O.oidnNewDevice.restype, O.oidnNewDevice.argtypes = P, [C.c_int]
        O.oidnCommitDevice.argtypes = [P]
        O.oidnSetDeviceInt.argtypes = [P, C.c_char_p, C.c_int]
        O.oidnNewFilter.restype, O.oidnNewFilter.argtypes = P, [P, C.c_char_p]
        O.oidnSetSharedFilterImage.argtypes = [P, C.c_char_p, P, C.c_int, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t]
        O.oidnSetFilterBool.argtypes = [P, C.c_char_p, C.c_bool]
        O.oidnSetFilterInt.argtypes = [P, C.c_char_p, C.c_int]
        O.oidnCommitFilter.argtypes = O.oidnExecuteFilter.argtypes = O.oidnReleaseFilter.argtypes = [P]
        O.oidnGetDeviceError.argtypes = [P, C.POINTER(C.c_char_p)]
        d = O.oidnNewDevice(1)
        if os.environ.get('KIT_THREADS'):
            O.oidnSetDeviceInt(d, b'numThreads', int(os.environ['KIT_THREADS']))
        O.oidnCommitDevice(d)
        _oidn = (O, d)
    O, d = _oidn
    img = f32(np.nan_to_num(img, posinf=0, neginf=0))
    out = np.zeros_like(img)
    h, w = img.shape[:2]
    f = O.oidnNewFilter(d, b'RT' if normal is not None else b'RTLightmap')
    keep = [img, out]

    def bind(n, a):
        a = f32(a)
        keep.append(a)
        O.oidnSetSharedFilterImage(f, n, ptr(a), 3, w, h, 0, 0, 0)
    bind(b'color', img)
    bind(b'output', out)
    if normal is not None:
        bind(b'normal', normal)
        O.oidnSetFilterBool(f, b'hdr', True)
        if albedo is not None:
            bind(b'albedo', albedo)
    elif directional:
        O.oidnSetFilterBool(f, b'directional', True)
    O.oidnSetFilterInt(f, b'quality', 6)
    O.oidnCommitFilter(f)
    O.oidnExecuteFilter(f)
    O.oidnReleaseFilter(f)
    msg = C.c_char_p()
    if O.oidnGetDeviceError(d, C.byref(msg)):
        raise RuntimeError(msg.value)
    return out
