"""Python side of trace.cpp and of Open Image Denoise."""
import ctypes as C, glob, os
import numpy as np

HOME = os.environ.get('BAKE_HOME', '/tmp/dcbake')
T_TWO, T_NOSHADOW, T_EMITX, T_NOVIS = 1, 2, 8, 32
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
_lib = None


def lib():
    global _lib
    if _lib is None:
        L = _lib = C.CDLL(os.path.join(HOME, 'libtrace.so'))
        P, I, F = C.c_void_p, C.c_int, C.c_float
        sig = {'new': (P, [I, P, P]), 'free': (None, [P]), 'opts': (None, [P, I, F, F, F, F, F, I]), 'sun': (None, [P, P, P, F, I]),
               'sky': (None, [P, I, I, P, I]), 'group': (None, [P, P]), 'lights': (None, [P, I, P, P, F]),
               'probes': (None, [P, I, P, I, F, I, P]), 'surface': (None, [P, I, P, P, P, I, F, F, I, P]),
               'ao': (None, [P, I, P, P, I, F, F, P]), 'vis': (None, [P, I, P, P, P, I, P, I, F, P]),
               'matrix': (None, [P, I, P, P, I, P]), 'cast': (None, [P, I, P, P, P, I, P]), 'probe_fit': (None, [P, I, P, I, F, P]),
               'link': (None, [P, I, P, P, P]), 'direct': (None, [P, I, P, P, I, I, P]), 'view': (None, [P, P, P, F, I, I, I, I, P])}
        for k, (r, a) in sig.items():
            f = getattr(L, 'tr_' + k); f.restype = r; f.argtypes = a
        L.pt_build.restype = P; L.pt_build.argtypes = [P, P, P, F, P, I, F, F, F]
        L.pt_count.restype = I; L.pt_count.argtypes = [P]; L.pt_get.argtypes = [P, P, P, P, P]
    return _lib


def f32(a): return np.ascontiguousarray(a, np.float32)
def i32(a): return np.ascontiguousarray(a, np.int32)
def ptr(a): return None if a is None else a.ctypes.data


def light(type=0, p=(0, 0, 0), c=(1, 1, 1), range=10, d=(0, -1, 0), radius=0.08, cos_out=-2, cos_in=1, near=0.15, group=0,
          gobo=(0, 0, 0, 0), leak=0, bounce=1, u=(0, 0, 0), v=(0, 0, 0)):
    return np.array([type, *p, *c, range, *d, radius, cos_out, cos_in, near, group, *gobo, leak, bounce, *u, *v], np.float32)


# columns of a light record
L_POS, L_COL, L_RANGE, L_DIR, L_RAD, L_NEAR, L_GROUP, L_LEAK, L_BOUNCE = slice(1, 4), slice(4, 7), 7, slice(8, 11), 11, 14, 15, 20, 21


class Tracer:
    def __init__(s, P, A):
        s.L = lib(); P = f32(P).reshape(-1, 9); A = f32(A).reshape(-1, 10)
        s.h = s.L.tr_new(len(P), ptr(P), ptr(A)); s.G = 1; s.nl = 0
        s.lo, s.hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        s.opts()

    def close(s):
        if getattr(s, 'h', None): s.L.tr_free(s.h); s.h = None
    __del__ = close

    def opts(s, bounces=4, clamp=20, bounce=1.0, near=0.4, decay=2.0, back=0.0, groups=1):
        s.G = groups; s.L.tr_opts(s.h, bounces, clamp, bounce, near, decay, back, groups)

    def sun(s, d, c, ang=0.01, g=0):
        d, c = f32(d), f32(c); s.L.tr_sun(s.h, ptr(d), ptr(c), ang, g)

    def sky(s, img, g=-1):
        img = f32(img)
        if img.ndim == 1: s.L.tr_sky(s.h, 1, 1, ptr(img), g)
        else: s.L.tr_sky(s.h, img.shape[1], img.shape[0], ptr(img), g)

    def groups(s, g):
        g = i32(g); s.L.tr_group(s.h, ptr(g))

    def lights(s, L, box=None, cell=2.0):
        L = f32(L).reshape(-1, 28); s.nl = len(L)
        box = f32(box if box is not None else [*s.lo, *s.hi]); s.L.tr_lights(s.h, len(L), ptr(L), ptr(box), cell)

    def probes(s, P, spp=256, ao=1.5, seed=1):
        P = f32(P); o = np.zeros((len(P), 16 + 12 * s.G), np.float32)
        if len(P): s.L.tr_probes(s.h, len(P), ptr(P), spp, ao, seed, ptr(o))
        return o

    def surface(s, P, N, J=None, spp=128, ao=1.0, far=4.0, seed=1):
        P, N = f32(P), f32(N); J = None if J is None else f32(J); o = np.zeros((len(P), 16 + 3 * s.G), np.float32)
        if len(P): s.L.tr_surface(s.h, len(P), ptr(P), ptr(N), ptr(J), spp, ao, far, seed, ptr(o))
        return o

    def ao(s, P, N, spp=48, ao=1.0, far=4.0):
        P, N = f32(P), f32(N); o = np.zeros((len(P), 8), np.float32)
        if len(P): s.L.tr_ao(s.h, len(P), ptr(P), ptr(N), spp, ao, far, ptr(o))
        return o

    def vis(s, P, which, N=None, J=None, spp=16, rad=1.0):
        P = f32(P); which = i32(which)
        if which.ndim == 1: which = i32(np.broadcast_to(which, (len(P), len(which))))
        N = None if N is None else f32(N); J = None if J is None else f32(np.broadcast_to(J, P.shape))
        o = np.zeros(which.shape, np.float32)
        if o.size: s.L.tr_vis(s.h, len(P), ptr(P), ptr(N), ptr(J), which.shape[1], ptr(which), spp, rad, ptr(o))
        return o

    def matrix(s, P, N=None, spp=4):
        P = f32(P); N = None if N is None else f32(N); o = np.zeros((len(P), s.nl, 2), np.float32)
        if o.size: s.L.tr_matrix(s.h, len(P), ptr(P), ptr(N), spp, ptr(o))
        return o

    def direct(s, P, nl, N=None, spp=4):
        P = f32(P); N = None if N is None else f32(N); o = np.zeros((len(P), 4), np.float32)
        if len(P) and nl: s.L.tr_direct(s.h, len(P), ptr(P), ptr(N), nl, spp, ptr(o))
        return o

    def cast(s, O, D, tf=1e4, solid=False):
        O, D = f32(O).reshape(-1, 3), f32(D).reshape(-1, 3); tf = f32(np.broadcast_to(tf, (len(O),)))
        o = np.zeros((len(O), 8), np.float32)
        if len(O): s.L.tr_cast(s.h, len(O), ptr(O), ptr(D), ptr(tf), int(solid), ptr(o))
        return o

    def link(s, A, B):
        A, B = f32(A).reshape(-1, 3), f32(B).reshape(-1, 3); o = np.zeros(len(A), np.float32)
        if len(A): s.L.tr_link(s.h, len(A), ptr(A), ptr(B), ptr(o))
        return o

    def fit(s, P, spp=64, reach=0.15):
        P = f32(P); o = np.zeros((len(P), 8), np.float32)
        if len(P): s.L.tr_probe_fit(s.h, len(P), ptr(P), spp, reach, ptr(o))
        return o

    def patches(s, mask, lo, cell, dims, R=8, min_dot=0.5, slab=0.25, margin=0.03):
        mask = np.ascontiguousarray(mask, np.uint8); lo = f32(lo); dims = i32(dims)
        h = s.L.pt_build(s.h, ptr(mask), ptr(lo), cell, ptr(dims), R, min_dot, slab, margin); n = s.L.pt_count(h)
        info = np.zeros((n, 6), np.float32); P = np.zeros((n, R * R, 3), np.float32); N = np.zeros_like(P); ok = np.zeros((n, R * R), np.uint8)
        s.L.pt_get(h, ptr(info), ptr(P), ptr(N), ptr(ok))
        return info, P, N, ok.astype(bool)

    def view(s, p, t, fov=60, w=480, h=270, spp=16, mode=0):
        p, t = f32(p), f32(t); o = np.zeros((h, w, 3), np.float32)
        s.L.tr_view(s.h, ptr(p), ptr(t), fov, w, h, spp, mode, ptr(o)); return o


_oidn = None
def denoise(img, directional=False):
    """Open Image Denoise's lightmap filter over an HxWx3 float image."""
    global _oidn
    if _oidn is None:
        O = C.CDLL(glob.glob(os.path.join(HOME, 'oidn/lib/libOpenImageDenoise.so.2'))[0]); P = C.c_void_p
        O.oidnNewDevice.restype = P; O.oidnNewDevice.argtypes = [C.c_int]
        O.oidnCommitDevice.argtypes = [P]; O.oidnNewFilter.restype = P; O.oidnNewFilter.argtypes = [P, C.c_char_p]
        O.oidnSetSharedFilterImage.argtypes = [P, C.c_char_p, P, C.c_int, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t, C.c_size_t]
        O.oidnSetFilterBool.argtypes = [P, C.c_char_p, C.c_bool]; O.oidnSetFilterInt.argtypes = [P, C.c_char_p, C.c_int]
        O.oidnCommitFilter.argtypes = [P]; O.oidnExecuteFilter.argtypes = [P]; O.oidnReleaseFilter.argtypes = [P]
        O.oidnGetDeviceError.argtypes = [P, C.POINTER(C.c_char_p)]
        d = O.oidnNewDevice(1); O.oidnCommitDevice(d); _oidn = (O, d)
    O, d = _oidn
    img = f32(np.maximum(np.nan_to_num(img), -1 if directional else 0)); out = np.zeros_like(img); h, w = img.shape[:2]
    f = O.oidnNewFilter(d, b'RTLightmap')
    O.oidnSetSharedFilterImage(f, b'color', ptr(img), 3, w, h, 0, 0, 0)
    O.oidnSetSharedFilterImage(f, b'output', ptr(out), 3, w, h, 0, 0, 0)
    if directional: O.oidnSetFilterBool(f, b'directional', True)
    O.oidnSetFilterInt(f, b'quality', 6)
    O.oidnCommitFilter(f); O.oidnExecuteFilter(f); O.oidnReleaseFilter(f)
    msg = C.c_char_p()
    if O.oidnGetDeviceError(d, C.byref(msg)): raise RuntimeError(msg.value)
    return out
