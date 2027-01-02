"""Bindings to baker.cpp."""
import ctypes as C, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('PROPS_SRC', '/tmp/dcprops')
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/dark-city'))
OUT = f'{GAME}/assets/props'
WORK = f'{SRC}/v2'
os.makedirs(WORK, exist_ok=True)

_L = C.CDLL(f'{SRC}/baker.so')
THREADS = int(os.environ.get('THREADS', os.cpu_count() or 4))


def f32(a): return np.ascontiguousarray(a, np.float32)
def u32(a): return np.ascontiguousarray(a, np.uint32)
def i32(a): return np.ascontiguousarray(a, np.int32)
def ptr(a): return None if a is None else a.ctypes.data_as(C.c_void_p)
F = C.c_float


def raster(W, H, uv, I):
    uv, I = f32(uv), u32(I)
    t = np.empty((H, W), np.int32); bc = np.zeros((H, W, 2), np.float32)
    _L.raster(W, H, ptr(uv), ptr(I), len(I), ptr(t), ptr(bc))
    return t, bc


P_ = C.c_void_p
class BakeIn(C.Structure):
    _fields_ = [('n', C.c_int), ('ltri', P_), ('lbc', P_), ('lP', P_), ('lN', P_), ('lI', P_), ('lG', P_), ('lnt', C.c_int),
                ('hP', P_), ('hN', P_), ('hI', P_), ('hG', P_), ('hnt', C.c_int), ('hBevel', P_), ('hEdge', P_), ('occ', P_), ('cage', P_), ('ngroups', C.c_int),
                ('aoDist', F), ('cavDist', F), ('eps', F), ('aoRays', C.c_int), ('cavRays', C.c_int), ('edgeRays', C.c_int), ('bevelRays', C.c_int),
                ('plane', C.c_int), ('planeAt', F), ('threads', C.c_int), ('lCage', P_), ('lSelf', P_), ('lM', P_), ('hM', P_)]
class BakeOut(C.Structure):
    _fields_ = [(k, P_) for k in ('tri', 'bc', 'P', 'N', 'G', 'ao', 'cav', 'edge', 'depth')]


def bake(tri, bc, lo, hi, bevel, edge, occ, cage, ao=.5, cav=.03, eps=.0005, rays=(32, 16, 16, 12), plane=0, at=0., lcage=None, lself=None, lm=None, hm=None):
    """lo, hi: dicts with P, N, I, G."""
    n = len(tri)
    keep = [i32(tri), f32(bc), f32(lo['P']), f32(lo['N']), u32(lo['I']), i32(lo['G']), f32(hi['P']), f32(hi['N']), u32(hi['I']), i32(hi['G']), f32(bevel), f32(edge), u32(occ), f32(cage)]
    k = [a.ctypes.data for a in keep]
    ex = [None if a is None else f(a) for a, f in ((lcage, f32), (lself, i32), (lm, i32), (hm, i32))]; keep += ex
    B = BakeIn(n, k[0], k[1], k[2], k[3], k[4], k[5], len(lo['I']), k[6], k[7], k[8], k[9], len(hi['I']), k[10], k[11], k[12], k[13], len(occ), ao, cav, eps, *rays, plane, at, THREADS, *[None if a is None else a.ctypes.data for a in ex])
    o = dict(tri=np.empty(n, np.int32), bc=np.empty((n, 2), np.float32), P=np.empty((n, 3), np.float32), N=np.empty((n, 3), np.float32), G=np.empty((n, 3), np.float32),
             ao=np.empty(n, np.float32), cav=np.empty(n, np.float32), edge=np.empty(n, np.float32), depth=np.empty(n, np.float32))
    _L.bake(C.byref(B), C.byref(BakeOut(*[o[q].ctypes.data for q, _ in BakeOut._fields_])))
    return o


def visible(P, I, G, occ, O, D, g, dist, rays=16, plane=0):
    P, I, G, occ, O, D, g = f32(P), u32(I), i32(G), u32(occ), f32(O), f32(D), i32(g)
    out = np.empty(len(O), np.float32)
    _L.visible(ptr(P), ptr(I), len(I), ptr(G), ptr(occ), len(O), ptr(O), ptr(D), ptr(g), F(dist), rays, plane, ptr(out))
    return out


def cast(P, I, O, D, tmax=100.):
    P, I, O, D = f32(P), u32(I), f32(O), f32(np.broadcast_to(D, np.shape(O)))
    t = np.empty(len(O), np.float32); i = np.empty(len(O), np.int32)
    _L.cast(ptr(P), ptr(I), len(I), len(O), ptr(O), ptr(D), F(tmax), ptr(t), ptr(i))
    return t, i


LOCK, SPARSE, ABS, PRUNE, REG, PERMISSIVE, REGL, FOLDS = 1, 2, 4, 8, 16, 32, 64, 128


def simplify(P, I, target, A=None, W=None, err=1., opt=0, lock=None, update=False):
    """Returns (indices, P, A). target in triangles."""
    P = f32(P).copy(); I = u32(I)
    if A is None: A, W = np.zeros((len(P), 1), np.float32), [0.]
    A = f32(A).reshape(len(P), -1).copy(); W = f32(W); res = F(0)
    L = None if lock is None else np.ascontiguousarray(lock, np.uint8)
    if update:
        I = I.copy(); n = _L.simplify_update(ptr(I), I.size, ptr(P), len(P), ptr(A), A.shape[1], ptr(W), ptr(L), int(target) * 3, F(err), opt, C.byref(res))
        return I.ravel()[:n].reshape(-1, 3), P, A
    D = np.empty(I.size, np.uint32)
    n = _L.simplify(ptr(D), ptr(I), I.size, ptr(P), len(P), ptr(A), A.shape[1], ptr(W), ptr(L), int(target) * 3, F(err), opt, C.byref(res))
    return D[:n].reshape(-1, 3), P, A


def sloppy(P, I, target, err=1.):
    P, I = f32(P), u32(I); D = np.empty(I.size, np.uint32)
    n = _L.sloppy(ptr(D), ptr(I), I.size, ptr(P), len(P), int(target) * 3, F(err)); return D[:n].reshape(-1, 3)


def cache(I, nv):
    I = u32(I); D = np.empty_like(I); _L.cache(ptr(D), ptr(I), I.size, nv); return D


def normals(P, I, crease=.8, smooth=0.):
    P, I = f32(P), u32(I); out = np.empty((I.size, 3), np.float32)
    _L.normals(ptr(out), ptr(I), I.size, ptr(P), len(P), F(crease), F(smooth)); return out.reshape(-1, 3, 3)


def remesh(P, I, res=128, opt=0):
    P, I = f32(P), u32(I)
    n = _L.remesh(None, 0, ptr(I), I.size, ptr(P), len(P), res, opt)
    out = np.empty((n * 3, 3), np.float32); n = _L.remesh(ptr(out), n, ptr(I), I.size, ptr(P), len(P), res, opt)
    return out[:n * 3].reshape(-1, 3, 3)


def fbm(P, freq, oct=4, seed=0, ridge=False):
    P = f32(P); out = np.empty(len(P), np.float32)
    _L.fbm(len(P), ptr(P), F(freq), oct, C.c_uint32(seed & 0xffffffff), int(ridge), ptr(out)); return out


def cells(P, freq, seed=0):
    P = f32(P); out = np.empty((len(P), 3), np.float32)
    _L.cells(len(P), ptr(P), F(freq), C.c_uint32(seed & 0xffffffff), ptr(out)); return out
