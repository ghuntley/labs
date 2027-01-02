"""Python side of native/trace.cpp and the Open Image Denoise library."""
import ctypes as C, os, glob, math, subprocess
import numpy as np
from .common import NATIVE as LIB, KIT, lightc

_lib = None
def lib():
    global _lib
    if _lib is None:
        so, src = os.path.join(LIB, 'libtrace.so'), os.path.join(KIT, 'py/build/native/trace.cpp')
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
            subprocess.run(['sh', os.path.join(KIT, 'tools/build/setup.sh')], check=True, stdout=subprocess.DEVNULL)
        L = _lib = C.CDLL(so)
        P, I, F, V = C.c_void_p, C.c_int, C.c_float, C.c_void_p
        sig = {'new': (V, [I, P, P, P, I, P, P, I, P]), 'free': (None, [V]), 'tex': (None, [V, I, I, P]), 'sun': (None, [V, P, P, F]),
               'sky': (None, [V, I, I, P]), 'opts': (None, [V, I, F, F, P]), 'lights': (None, [V, I, P, P, F]),
               'surface': (None, [V, I, P, P, P, I, I, F, I, P]), 'probes': (None, [V, I, P, I, I, I, I, P]), 'ao': (None, [V, I, P, P, I, F, P]),
               'lightvis': (None, [V, I, P, I, P, I, P]), 'pano': (None, [V, P, I, I, I, P]), 'view': (None, [V, P, P, F, I, I, I, P]),
               'cast': (None, [V, I, P, P, F, P]),
               'project': (None, [V, I, P, P, F, F, P]), 'probe': (None, [V, I, P, P, P, I, F, F, F, F, F, P])}
        for k, (r, a) in sig.items(): f = getattr(L, 'bk_' + k); f.restype = r; f.argtypes = a
    return _lib
def f32(a): return np.ascontiguousarray(a, np.float32)
def i32(a): return np.ascontiguousarray(a, np.int32)
_hold = []
def ptr(a):
    if a is None: return None
    _hold.append(a); del _hold[:-16]  # temporaries must outlive the call
    return a.ctypes.data

M_TWO, M_VISONLY, M_NOSHADOW, M_SKY = 1, 2, 4, 8
def bmat(alb=(0.5, 0.5, 0.5), tex=-1, em=(0, 0, 0), flags=0, opacity=1, rough=0.5, metal=0, etex=0):
    return [*alb, tex, *em, flags, opacity, rough, metal, etex]

def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def perp(d):
    d = unit(d); a = np.array([0, 1, 0.]) if abs(d[1]) < 0.9 else np.array([1, 0, 0.])
    u = unit(np.cross(a, d)); return u, np.cross(d, u)

# Light records. `i` is irradiance at one metre for point, spot and tube lights, and radiance for rects.
def _L(t, p, c, i, rng, d=(0, -1, 0), rad=0.05, u=(0, 0, 0), co=0, v=(0, 0, 0), ci=0, flags=0, soft=0):
    col = lightc(c) * i
    if rng is None:
        peak = float(col.max()) * (4 * np.linalg.norm(np.cross(u, v)) if t == 2 else 1)
        rng = float(np.clip(math.sqrt(max(peak, 1e-6) / 0.004), 2, 60))
    return [t, *p, *col, rng, *unit(d), rad, *u, co, *v, ci, flags, soft, 0, 0]
def point(p, c=3000, i=5, rng=None, rad=0.05, shadow=True): return _L(0, p, c, i, rng, rad=rad, flags=0 if shadow else 1)
def spot(p, d, c=3000, i=10, cone=60, inner=None, rng=None, rad=0.05, shadow=True):
    """cone: full angle in degrees."""
    inner = cone * 0.5 if inner is None else inner
    return _L(1, p, c, i, rng, d, rad, co=math.cos(math.radians(cone / 2)), ci=math.cos(math.radians(inner / 2)), flags=0 if shadow else 1)
def rect(p, u, v, c=3000, i=5, rng=None, two=False, shadow=True, d=None, vis=False):
    """u, v: half axes. Emits along cross(u, v) unless d is given."""
    u, v = np.asarray(u, float), np.asarray(v, float); n = unit(np.cross(u, v)) if d is None else unit(d)
    return _L(2, p, c, i, rng, n, 0, u, 0, v, 0, (0 if shadow else 1) | (2 if two else 0) | (4 if vis else 0))
def tube(a, b, c=3000, i=5, rng=None, rad=0.02, shadow=True, d=None, soft=0.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    return _L(3, (a + b) / 2, c, i, rng, d if d is not None else (0, -1, 0), rad, (b - a) / 2, flags=0 if shadow else 1, soft=soft if d is not None else 0)


class Baker:
    def __init__(s, P, N, UV, I, M, mats, texs=()):
        s.L = lib(); s.keep = []
        a = [f32(P), f32(N), f32(UV), i32(I), i32(M), f32(mats)]
        s.h = s.L.bk_new(len(P), ptr(a[0]), ptr(a[1]), ptr(a[2]), len(I), ptr(a[3]), ptr(a[4]), len(mats), ptr(a[5]))
        for t in texs:
            t = f32(t); s.keep.append(t); s.L.bk_tex(s.h, t.shape[1], t.shape[0], ptr(t))
        s.lo, s.hi = np.min(P, 0), np.max(P, 0)
        s.opts()
    def __del__(s):
        if getattr(s, 'h', None): s.L.bk_free(s.h); s.h = None
    def opts(s, bounces=3, clamp=30, bounce=1.0, amb=(0, 0, 0)): s.L.bk_opts(s.h, bounces, clamp, bounce, ptr(f32(amb)))
    def sun(s, d, c, ang=0.01): s.L.bk_sun(s.h, ptr(f32(d)), ptr(f32(c)), ang)
    def sky(s, img):
        img = f32(img)
        if img.ndim == 1: s.L.bk_sky(s.h, 1, 1, ptr(img))
        else: s.L.bk_sky(s.h, img.shape[1], img.shape[0], ptr(img))
    def lights(s, L, box=None, cell=3.0):
        box = f32(box if box is not None else [*s.lo, *s.hi]); a = f32(L).reshape(-1, 24)
        s.L.bk_lights(s.h, len(a), ptr(a), ptr(box), cell)
    def surface(s, P, N, J=None, spp=128, dspp=32, ao=1.0, seed=1):
        P, N = f32(P), f32(N); J = None if J is None else f32(J); o = np.zeros((len(P), 16), np.float32)
        if len(P): s.L.bk_surface(s.h, len(P), ptr(P), ptr(N), ptr(J), spp, dspp, ao, seed, ptr(o))
        return o
    def probes(s, P, spp=256, dspp=32, sun=False, seed=1):
        P = f32(P); o = np.zeros((len(P), 32), np.float32)
        if len(P): s.L.bk_probes(s.h, len(P), ptr(P), spp, dspp, int(sun), seed, ptr(o))
        return o
    def ao(s, P, N, spp=64, r=1.0):
        P, N = f32(P), f32(N); o = np.zeros((len(P), 4), np.float32)
        if len(P): s.L.bk_ao(s.h, len(P), ptr(P), ptr(N), spp, r, ptr(o)); return o
    def lightvis(s, P, which, spp=8):
        P, w = f32(P), i32(which); o = np.zeros((len(P), len(w), 3), np.float32)
        if len(w): s.L.bk_lightvis(s.h, len(P), ptr(P), len(w), ptr(w), spp, ptr(o))
        return o
    def pano(s, p, w=512, h=256, spp=16):
        o = np.zeros((h, w, 3), np.float32); s.L.bk_pano(s.h, ptr(f32(p)), w, h, spp, ptr(o)); return o
    def view(s, p, t, fov=60, w=640, h=360, spp=16):
        o = np.zeros((h, w, 3), np.float32); s.L.bk_view(s.h, ptr(f32(p)), ptr(f32(t)), fov, w, h, spp, ptr(o)); return o
    def cast(s, O, D, tf=1e4):
        O, D = f32(O).reshape(-1, 3), f32(D).reshape(-1, 3); o = np.zeros((len(O), 5), np.float32)
        if len(O): s.L.bk_cast(s.h, len(O), ptr(O), ptr(D), tf, ptr(o))
        return o
    def project(s, P, N, out=0.01, into=0.01):
        """-> (n, 8): triangle (-1 miss), u, v, offset, normal xyz, 0."""
        P, N = f32(P), f32(N); o = np.zeros((len(P), 8), np.float32)
        if len(P): s.L.bk_project(s.h, len(P), ptr(P), ptr(N), out, into, ptr(o))
        return o
    def probe(s, P, N, G=None, spp=32, ao=0.5, cav=0.05, edge=0.01, bevel=0.003, eps=0.0005):
        """-> (n, 12): ao, cavity ao, convex, concave, rounded normal xyz, thickness, sky, bent normal xyz."""
        P, N = f32(P), f32(N); G = None if G is None else f32(G); o = np.zeros((len(P), 12), np.float32)
        if len(P): s.L.bk_probe(s.h, len(P), ptr(P), ptr(N), ptr(G), spp, ao, cav, edge, bevel, eps, ptr(o))
        return o


def plain(P, I, N=None):
    """A tracer over bare geometry."""
    P = np.asarray(P, np.float32); I = np.asarray(I).reshape(-1, 3)
    if N is None: N = np.tile(np.float32([0, 1, 0]), (len(P), 1))
    return Baker(P, N, np.zeros((len(P), 2)), I, np.zeros(len(I)), [bmat(flags=M_TWO)])


# ------------------------------------------------------------------ Open Image Denoise (full release; Blender's copy lacks the lightmap filter)
_oidn = None
def denoise(img, directional=False, normal=None, albedo=None):
    global _oidn
    if _oidn is None:
        cands = glob.glob(os.path.join(LIB, 'oidn/lib/libOpenImageDenoise.so.2')) + ['libOpenImageDenoise.so.2']
        O = C.CDLL(cands[0]); P = C.c_void_p
        O.oidnNewDevice.restype = P; O.oidnNewDevice.argtypes = [C.c_int]
        O.oidnCommitDevice.argtypes = [P]; O.oidnNewFilter.restype = P; O.oidnNewFilter.argtypes = [P, C.c_char_p]
        O.oidnSetSharedFilterImage.argtypes = [P, C.c_char_p, P, C.c_int, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t]
        O.oidnSetFilterBool.argtypes = [P, C.c_char_p, C.c_bool]; O.oidnSetFilterInt.argtypes = [P, C.c_char_p, C.c_int]
        O.oidnCommitFilter.argtypes = [P]; O.oidnExecuteFilter.argtypes = [P]; O.oidnReleaseFilter.argtypes = [P]
        O.oidnGetDeviceError.argtypes = [P, C.POINTER(C.c_char_p)]
        d = O.oidnNewDevice(1); O.oidnCommitDevice(d); _oidn = (O, d)
    O, d = _oidn
    img = f32(np.nan_to_num(img)); out = np.zeros_like(img); h, w = img.shape[:2]
    f = O.oidnNewFilter(d, b'RT' if normal is not None else b'RTLightmap')
    def bind(n, a): O.oidnSetSharedFilterImage(f, n, ptr(a), 3, w, h, 0, 0, 0)
    bind(b'color', img); bind(b'output', out)
    keep = []
    if normal is not None:
        n = f32(normal); keep.append(n); bind(b'normal', n); O.oidnSetFilterBool(f, b'hdr', True)
        if albedo is not None: a = f32(albedo); keep.append(a); bind(b'albedo', a)
    elif directional: O.oidnSetFilterBool(f, b'directional', True)
    O.oidnSetFilterInt(f, b'quality', 6)
    O.oidnCommitFilter(f); O.oidnExecuteFilter(f); O.oidnReleaseFilter(f)
    msg = C.c_char_p()
    if O.oidnGetDeviceError(d, C.byref(msg)): raise RuntimeError(msg.value)
    return out


