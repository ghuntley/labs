# meshoptimizer bindings (adapted from tests/neuromancer/art/world/baker.py) and the light baker's tracer.
import ctypes as C, os, sys
import numpy as np
from common import LIB, HERE
sys.path.append(os.path.join(HERE, '../light'))
import tracer
from tracer import Baker, bmat, M_TWO, M_NOSHADOW
def f32(a): return np.ascontiguousarray(a, np.float32)
_hold = []
def ptr(a):
    if a is None: return None
    _hold.append(a); del _hold[:-16]; return a.ctypes.data
# ------------------------------------------------------------------ meshoptimizer
_mo = None
def mo():
    global _mo
    if _mo is None:
        _mo = C.CDLL(os.path.join(LIB, 'libmeshopt.so')); P, S, F, U = C.c_void_p, C.c_size_t, C.c_float, C.c_uint
        _mo.meshopt_simplifyWithAttributes.restype = S
        _mo.meshopt_simplifyWithAttributes.argtypes = [P, P, S, P, S, S, P, S, P, S, P, S, F, U, P]
        _mo.meshopt_simplifySloppy.restype = S; _mo.meshopt_simplifySloppy.argtypes = [P, P, S, P, S, S, S, F, P]
        _mo.meshopt_optimizeVertexCache.argtypes = [P, P, S, S]
        _mo.meshopt_optimizeVertexFetchRemap.restype = S; _mo.meshopt_optimizeVertexFetchRemap.argtypes = [P, P, S, S]
    return _mo
def simplify(P, I, target, attr=None, weights=None, err=0.05, opts=0):
    """Returns a reduced index array over the same vertices."""
    P, I = f32(P), np.ascontiguousarray(I, np.uint32).ravel()
    if len(I) // 3 <= target: return I.reshape(-1, 3).astype(np.int32)
    if attr is None: attr = np.zeros((len(P), 1), np.float32); weights = [0]
    A, W = f32(attr), f32(weights); o = np.zeros_like(I); e = C.c_float()
    n = mo().meshopt_simplifyWithAttributes(ptr(o), ptr(I), len(I), ptr(P), len(P), 12, ptr(A), A.shape[1] * 4, ptr(W), A.shape[1], None, int(target) * 3, err, opts, C.byref(e))
    return o[:n].reshape(-1, 3).astype(np.int32)
def sloppy(P, I, target, err=0.1):
    P, I = f32(P), np.ascontiguousarray(I, np.uint32).ravel(); o = np.zeros_like(I); e = C.c_float()
    n = mo().meshopt_simplifySloppy(ptr(o), ptr(I), len(I), ptr(P), len(P), 12, int(target) * 3, err, C.byref(e))
    return o[:n].reshape(-1, 3).astype(np.int32)
def optimize(I, nv):
    """Cache-friendly triangle order and the vertex order that goes with it. Returns (I, order)."""
    I = np.ascontiguousarray(I, np.uint32).ravel(); o = np.zeros_like(I)
    mo().meshopt_optimizeVertexCache(ptr(o), ptr(I), len(I), nv)
    rm = np.zeros(nv, np.uint32); n = mo().meshopt_optimizeVertexFetchRemap(ptr(rm), ptr(o), len(o), nv)
    order = np.zeros(n, np.int64); ok = rm != 0xffffffff; order[rm[ok]] = np.nonzero(ok)[0]
    return rm[o].reshape(-1, 3).astype(np.int32), order
