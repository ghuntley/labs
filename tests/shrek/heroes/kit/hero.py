"""Assembles a hero from a Person: fitting to a body layout, dressing, baking and export."""
import math, os, numpy as np
import sdf
from scipy.spatial import cKDTree
from scipy import ndimage, sparse
from figure import *
from figure import TESTS, expr
import mh
from mh import NB, LM, BONES, BI, Warp, falloff
from person import Person, sample, rigid_fit
import visage
from visage import dentition, tongue, lashes, wetline, brows, Skin, FIELDS, skin_mesh, surf, face_fields, Surf
from bake import Atlas, Texels, line_dist, stitches, unwrap, tube_uv, seam_split
from cards import card, tile_uv
from model import FINGERS, PARENT

HANDS = ['hand*'] + [f + '*' for f in FINGERS]


def hands_w(P): return P.w(*HANDS)


# ------------------------------------------------------------------ fitting a Person to a Body layout
def _limb_r(P, a, b, w, t=0.5):
    """Mean radius of the skin around the segment a-b."""
    d = b - a; L = np.linalg.norm(d); d = d / L
    q = P.v[:NB] - a; s = q @ d / L
    m = (w[:NB] > 0.6) & (np.abs(s - t) < 0.12)
    r = np.linalg.norm(q[m] - np.outer(s[m] * L, d), axis=1)
    return float(np.mean(r)) if m.sum() > 3 else 0.05


def _trunk_r(P, y):
    V = P.v[:NB]; w = P.w('hips', 'spine', 'chest', 'chest2', 'clav*', 'thigh*')[:NB]
    m = (np.abs(V[:, 1] - y) < 0.03) & (w > 0.5)
    q = V[m]; return np.abs(q[:, 0]).max(), q[:, 2].max(), -q[:, 2].min()


def retarget(P, B, eye, head=1.0, hand=1.0, foot=1.0, girth=1.0, fingers=1.0, palm=1.0, neck=None):
    """Move the person's skeleton onto Body B's joints and scale each segment toward B's girth.
    eye: where the midpoint between the eyes goes. head, hand, foot: scale of those parts."""
    J = P.J; T = {}
    def put(b, src, dst, s): T[b] = (A(src), A(dst), np.diag(np.broadcast_to(A(s), 3).astype(float)))
    # trunk: one piecewise map from hip to shoulder
    y0, y1 = J['thighL'][1], J['armL'][1]; Y0, Y1 = B.hip, B.shoulder
    us = np.array([0.02, 0.25, 0.45, 0.72, 0.95]); tgt = [B.pelvis, B.belly, B.waist, B.chest, B.top]
    src = np.array([_trunk_r(P, y0 + u * (y1 - y0)) for u in us])
    sx = np.array([t[0] for t in tgt]) / src[:, 0]; sf = np.array([t[1] for t in tgt]) / src[:, 1]; sb = np.array([t[2] for t in tgt]) / src[:, 2]
    sx[-1] = min(sx[-1], B.sw / J['armL'][0] * 1.05)
    sx, sf, sb = [1 + (q - 1) * girth for q in (sx, sf, sb)]
    sy = (Y1 - Y0) / (y1 - y0)
    def trunk(V):
        u = (V[:, 1] - y0) / (y1 - y0)
        a, f, b = (np.interp(u, us, q) for q in (sx, sf, sb))
        z = V[:, 2]
        return np.stack([V[:, 0] * a, Y0 + (V[:, 1] - y0) * sy, np.where(z > 0, z * f, z * b) + B.hunch * np.clip(u, 0, 1) * 0.8], 1)
    o = P.o
    put('head', o, eye, head)
    hmap = lambda V: (V - o) * head + A(eye)
    # neck blends between trunk and head
    nk = neck or head
    def neckmap(V):
        a = trunk(V); b = hmap(V)
        t = sstep(J['armL'][1], J['head'][1], V[:, 1])[:, None]
        return mix(a, b, t)
    for s, sg in (('L', 1), ('R', -1)):
        X = A([sg, 1, 1]); g = lambda n: B.J[n] * X
        a, f, h = J['arm' + s], J['fore' + s], J['hand' + s]
        ra = (B.uar[0] + B.uar[1]) / 2 / _limb_r(P, a, f, P.w('arm' + s)); rf = (B.far[0] + B.far[1]) / 2 / _limb_r(P, f, h, P.w('fore' + s))
        ra, rf = 1 + (ra - 1) * girth, 1 + (rf - 1) * girth
        put('arm' + s, a, g('arm'), (B.ua / abs(f[0] - a[0]), ra, ra))
        put('fore' + s, f, g('fore'), (B.fa / abs(h[0] - f[0]), rf, rf))
        c = J['clav' + s]; c2 = trunk(c[None])[0]; c2 = A([c2[0], B.shoulder + (c[1] - a[1]) * sy, g('arm')[2]])
        put('clav' + s, c, c2, ((g('arm')[0] - c2[0]) / (a[0] - c[0]), (ra + sy) / 2, ra))
        hs = A([hand, hand * fingers ** 0.5, hand * palm])
        put('hand' + s, h, g('hand'), hs)
        for fn in FINGERS:
            prev = 'hand' + s
            for i in (1, 2, 3):
                b = f'{fn}{i}{s}'; o_, n_, S_ = T[prev]
                sc = A([hand, hand * fingers, hand * fingers]) if fn != 'thumb' else np.full(3, hand * fingers ** 0.7)
                put(b, J[b], n_ + S_ @ (J[b] - o_), sc); prev = b
        t, kn, an = J['thigh' + s], J['shin' + s], J['foot' + s]
        rt = (B.thr[0] + B.thr[1]) / 2 / _limb_r(P, t, kn, P.w('thigh' + s)); rs = (B.shr[0] + B.shr[1]) / 2 / _limb_r(P, kn, an, P.w('shin' + s))
        rt, rs = 1 + (rt - 1) * girth, 1 + (rs - 1) * girth
        fs = np.broadcast_to(A(foot), 3).astype(float)
        ank = g('foot').copy(); ank[1] = an[1] * fs[1]
        put('thigh' + s, t, g('thigh'), (rt, (B.hip - B.knee) / (t[1] - kn[1]), rt))
        put('shin' + s, kn, g('shin'), (rs, (B.knee - ank[1]) / (kn[1] - an[1]), rs))
        put('foot' + s, an, ank, fs)
        put('toe' + s, J['toe' + s], ank + (J['toe' + s] - an) * fs, fs)
    W = P.W.copy()
    # the skull rides rigidly; only the lower neck stretches
    hw = W[:, BI['head']]
    rigid = sstep(0.3, 0.75, hw)
    W = W * (1 - rigid)[:, None]; W[:, BI['head']] += rigid
    # spread the junction between head and trunk
    junc = np.clip(1 - np.abs(W[:NB, BI['head']] - 0.5) * 2, 0, 1); junc = np.clip(smooth(junc, P.B.adj, 10, 0.7) * 3, 0, 1)
    W[:NB] = smooth(W[:NB], P.B.adj, 20, 0.6, 1 - junc)
    V = P.v; out = np.zeros_like(V)
    tw = sum(W[:, BI[b]] for b in ('hips', 'spine', 'chest', 'chest2'))
    out += trunk(V) * tw[:, None]
    out += neckmap(V) * W[:, BI['neck'], None]
    for b, (o_, n_, S_) in T.items():
        w = W[:, BI[b]]; m = w > 0
        if m.any(): out[m] += ((V[m] - o_) @ S_.T + n_) * w[m, None]
    for _ in range(15): out[:NB] = smooth(out[:NB], P.B.adj, 1, 0.5, 1 - junc)
    P.v = out
    for b, (o_, n_, S_) in T.items(): P.J[b] = n_.copy()
    P.J['head'] = hmap(J['head'][None])[0]
    for b in ('hips', 'spine', 'chest', 'chest2', 'neck'): P.J[b] = B.J[b].copy()
    for b, t in P.tips.items():
        o_, n_, S_ = T[b]; P.tips[b] = n_ + S_ @ (t - o_)
    P.hk *= head; P.hs3 = P.hs3 * head
    P.v0 = P.v.copy(); P.warps = []; P.extra_d = np.zeros_like(P.v); P._sc = None
    for k in ('_hn', '_w0'): P.__dict__.pop(k, None)
    P.layout = B
    return P


def conform_body(P, sc, amt=1.0, stages=((30, 0.6), (16, 0.6), (8, 0.6), (4, 0.5), (2, 0.5)), feet=0.0, neck=0.5, far=0.25, keep=None, relax=6, wrist=0.12):
    """Draw the body's skin onto a sculpt, leaving head and hands alone."""
    adj = P.B.adj
    w = 1 - np.clip(P.w('head')[:NB] * 1.6 + hands_w(P)[:NB] * 2 + P.w('foot*', 'toe*')[:NB] * (1 - feet) * 1.5 + P.w('neck')[:NB] * (1 - neck), 0, 1)
    if keep is not None: w = w * (1 - keep[:NB])
    hx = P.J['handL'][0]; fl = hx - P.J['foreL'][0]
    w = w * sstep(hx, hx - wrist * fl * 3, np.abs(P.v[:NB, 0]))
    w = smooth(w, adj, 6, 0.5) * (hands_w(P)[:NB] < 0.9)
    idx = np.where(w > 0.01)[0]; V = P.v[:NB].copy()
    for soft, step in stages:
        for _ in range(3):
            d = np.clip(sc.d(V[idx]), -far, far); n = sc.n(V[idx], 0.01)
            D = np.zeros_like(V); D[idx] = -n * d[:, None]
            num = smooth(D * w[:, None], adj, soft, 0.7); den = smooth(w, adj, soft, 0.7)
            V = V + num / np.maximum(den, 0.05)[:, None] * (step * w * amt)[:, None]
    for _ in range(relax):
        Y = smooth(V, adj, 1, 0.5, 1 - w); d = sc.d(Y[idx]); n = sc.n(Y[idx], 0.01)
        Y[idx] -= n * (d * w[idx] * amt)[:, None]; V = Y
    m = P.B.mirror[:NB]; V = (V + V[m] * [-1, 1, 1]) / 2
    return body_push(P, V - P.v[:NB])


def body_push(P, D):
    """Displace the skin without marking the face as reshaped."""
    full = np.zeros_like(P.v); full[:NB] = D[:NB]; full[NB:] = P.to_helpers(full)
    P.v = P.v + full; P.v0 = P.v0 + full; P._sc = None
    return P


# ------------------------------------------------------------------ reshaping a head toward a sculpt
class Placed:
    """A sculpt seen through a uniform scale and offset: world = local * s + at."""
    def __init__(self, sc, at, s=1.0): self.sc, self.at, self.s = sc, A(at), s; self.U = sc.U * s
    def L(self, p): return (np.asarray(p, float) - self.at) / self.s
    def W(self, p): return np.asarray(p, float) * self.s + self.at
    def d(self, p, lim=None): return self.sc.d(self.L(p), lim and lim / self.s) * self.s
    def n(self, p, e=None): return self.sc.n(self.L(p), e and e / self.s)
    def proj(self, p, off=0.0, it=8, step=None): return self.W(self.sc.proj(self.L(p), off / self.s, it, step and step / self.s))
    def ray(self, o, d, far=None, mode=0):
        r = self.sc.ray(self.L(o), d, far and far / self.s, mode); return np.where(r < 0, r, r * self.s)
    def hit(self, o, d, far=None, mode=0):
        o = np.asarray(o, float); d = unit(d); t = self.ray(o, d, far, mode); return o + d * np.asarray(np.maximum(t, 0))[..., None]
    def front(self, x, y, z0=None): return self.W(self.sc.front(x, y, z0))


def vol_smooth(X, D, w, r, idx=None, k=48):
    """Normalised Gaussian smoothing of displacements in space, so facing surfaces (lips, lids) move together."""
    src = np.where(w > 0.02)[0]
    if idx is None: idx = np.arange(len(X))
    # thin the sources to keep the kernel wide
    step = max(1, len(src) // 1500); src = src[::step]
    d, i = cKDTree(X[src]).query(X[idx], k=min(k, len(src)), distance_upper_bound=r * 2.2)
    ok = np.isfinite(d); i = np.where(ok, i, 0); g = np.where(ok, np.exp(-(np.where(ok, d, 0) / r) ** 2), 0) * w[src][i]
    out = np.zeros((len(idx), 3)); s = g.sum(1)
    out = (D[src][i] * g[..., None]).sum(1) / np.maximum(s, 1e-6)[:, None]
    return out * np.minimum(1, s / 1.5)[:, None]


def wrap_head(P, S, anchors, keep, region, radii=(0.08, 0.05, 0.03, 0.02, 0.012), steps=3, step=0.6, hold=(), far=0.1, fine=0, smoothing=0.0, detail=0.0):
    """Carry the head onto sculpt S. anchors: [(landmark|point, target)]. Displacements stay smooth in space."""
    B = P.B; V = P.v[:NB].copy(); reg = np.asarray(region, float)[:NB]
    idx = np.where(reg > 0.001)[0]
    src, dst = [], []
    for a, b in anchors:
        p = P.lm(a) if isinstance(a, str) else A(a); q = A(b); src.append(p); dst.append(q)
        if abs(p[0]) > 1e-5: src.append(p * [-1, 1, 1]); dst.append(q * [-1, 1, 1])
    for p in hold: src.append(A(p)); dst.append(A(p))
    X = V.copy()
    if src:
        f = mh.rbf(np.array(src), np.array(dst), smoothing)
        X[idx] = V[idx] + (f(V[idx]) - V[idx]) * reg[idx, None]
    w = reg * P.outer() * (1 - np.asarray(keep, float)[:NB])
    for r in radii:
        for _ in range(steps):
            d = np.clip(S.d(X[idx]), -far, far); n = S.n(X[idx], max(r * 0.2, 0.002))
            D = np.zeros_like(X); D[idx] = -n * d[:, None]
            X[idx] += vol_smooth(X, D, w, r, idx) * step * reg[idx, None]
    for _ in range(fine):
        Y = smooth(X, B.adj, 1, 0.5, 1 - w); d = S.d(Y[idx]); n = S.n(Y[idx], 0.003)
        D = np.zeros_like(X); D[idx] = -n * (d * w[idx])[:, None]
        X = Y + smooth(D, B.adj, 2, 0.5)
    D = X - V; m = B.mirror[:NB]; D = (D + D[m] * [-1, 1, 1]) / 2
    P.push(D)
    return P


def soft_frames(P, r=0.03, blend=0.5, lim=(0.6, 2.2)):
    """Low-frequency affine maps from the unshaped to the shaped head, for carrying expressions."""
    A0, A1 = P.v0[:NB], P.v[:NB]
    act = np.where(P.w('head', 'neck')[:NB] > 0.01)[0]
    src = act[P.outer()[act]][::2]
    tree = cKDTree(A0[src]); k = 96
    d, nb = tree.query(A0[act], k=k); nb = src[nb]
    g = np.exp(-(d / (r * P.hk)) ** 2) + 1e-4; g /= g.sum(1, keepdims=True)
    m0 = (A0[nb] * g[..., None]).sum(1); m1 = (A1[nb] * g[..., None]).sum(1)
    Q0, Q1 = A0[nb] - m0[:, None], A1[nb] - m1[:, None]
    C = np.einsum('nk,nki,nkj->nij', g, Q1, Q0); G = np.einsum('nk,nki,nkj->nij', g, Q0, Q0)
    tr = np.trace(G, axis1=1, axis2=2)[:, None, None]
    M = C @ np.linalg.inv(G + np.eye(3) * tr * 0.1)
    s = np.clip(np.sqrt(np.einsum('nk,nk->n', g, (Q1 ** 2).sum(2)) / np.maximum(np.einsum('nk,nk->n', g, (Q0 ** 2).sum(2)), 1e-12)), *lim)
    Uu, _, Vt = np.linalg.svd(C); Sim = (Uu @ Vt) * s[:, None, None]
    M = blend * M + (1 - blend) * Sim
    full = np.tile(np.eye(3), (len(P.v), 1, 1)); full[act] = M
    full[:NB] = smooth(full[:NB].reshape(NB, 9), P.B.adj, 6, 0.5).reshape(NB, 3, 3)
    full[NB:] = P.to_helpers(full.reshape(-1, 9)).reshape(-1, 3, 3)
    P.frames = full
    return full


def jaw_open(P, hinge, ang, drop=(0, 0, 0), share=None):
    """Jaw opening as a rigid swing about `hinge`, for strongly reshaped heads."""
    w = P.jaw_share() if share is None else share
    q = P.v - A(hinge); a = ang * w; c, s = np.cos(a), np.sin(a)
    R = np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1)
    return R - q + np.outer(w, drop)


def shape_profile(W, rows, zc=-0.07, below=None):
    """Reshape a head by height. rows: (y, width, front, back, dy, dz). Scales about the axis z=zc.
    below: (y0, y1) over which the effect fades out going down."""
    R = np.array([list(r) + [1, 1, 1, 0, 0][len(r) - 1:] for r in rows], float); R = R[np.argsort(R[:, 0])]
    Q = spline(R, per=10); o, k = W.o, W.k
    def f(P):
        q = (P - o) / k; y = q[:, 1]
        sx, sf, sb, dy, dz = (np.interp(y, Q[:, 0], Q[:, i]) for i in range(1, 6))
        z = q[:, 2] - zc
        out = np.stack([q[:, 0] * sx, y + dy, zc + z * np.where(z > 0, sf, sb) + dz], 1)
        if below is not None: out = mix(q, out, sstep(below[1], below[0], y)[:, None])
        return out * k + o
    return W.add(f)


def rigid_eyes(P, before, r0=1.3, r1=2.4):
    """Undo distortion around each eye: restore the shape `before` had there, moved to where the eye ended up."""
    for s, g in ((1, 'helper-l-eye'), (-1, 'helper-r-eye')):
        gi = P.B.groups[g]; c0 = (before[gi].min(0) + before[gi].max(0)) / 2; r = np.ptp(before[gi], 0)[:2].mean() / 2
        c1 = (P.v[gi].min(0) + P.v[gi].max(0)) / 2
        d = np.linalg.norm(before - c0, axis=1); w = sstep(r * r1, r * r0, d)
        w[gi] = 1
        P.v = mix(P.v, before + (c1 - c0), w[:, None])
    P.pin_eyes = True
    return P


# ------------------------------------------------------------------ rig
def settle_rig(P, B=None, head=None):
    """Place the spine pivots evenly and share the trunk's weight between them."""
    J = P.J; y0, y1 = J['thighL'][1], J['armL'][1]; L = y1 - y0
    names = ['hips', 'spine', 'chest', 'chest2']
    if B is not None:
        for n in names + ['neck']: J[n] = B.J[n].copy()
        J['head'] = A(head) if head is not None else B.J['head'].copy()
        for s, sg in (('L', 1), ('R', -1)): J['clav' + s] = B.J['clav'] * [sg, 1, 1]
    else:
        zc = J['armL'][2]
        for n, u in zip(names, (0.08, 0.30, 0.58, 0.86)): J[n] = A([0, y0 + u * L, zc - 0.01 * L])
        J['neck'] = A([0, y1 + 0.12 * L, zc - 0.02 * L])
        J['head'] = A(head) if head is not None else A([0, P.o[1] - 0.085 * P.hk, P.o[2] - 0.085 * P.hk])
        for s, sg in (('L', 1), ('R', -1)): J['clav' + s] = A([sg * J['armL'][0] * 0.16, y1, zc])
    cols = [BI[n] for n in names]; tot = P.W[:, cols].sum(1)
    ys = [J[n][1] for n in names]; span = L * 0.16
    t = [sstep(ys[i] - span, ys[i] + span, P.v[:, 1]) for i in (1, 2, 3)]
    for c, s_ in zip(cols, [1 - t[0], t[0] * (1 - t[1]), t[1] * (1 - t[2]), t[2]]): P.W[:, c] = tot * s_
    return P


def pw(P, *n):
    cols = [BI[b] for b in BONES if any(b == q or (q.endswith('*') and b.startswith(q[:-1])) for q in n)]
    return P.W[:, cols].sum(1)


class Field:
    """Distance field of a Person's body that answers the region queries Garb makes."""
    tags = ['torso', 'neck', 'head', 'armL', 'armR', 'legL', 'legR', 'footL', 'footR']
    def __init__(self, sc, P):
        self.sc, self.U = sc, sc.U; self.tree = cKDTree(P.v[:NB])
        cols = [pw(P, 'hips', 'spine', 'chest', 'chest2', 'clav*'), pw(P, 'neck'), pw(P, 'head')]
        for s in 'LR': cols.append(pw(P, 'arm' + s, 'fore' + s, 'hand' + s, *[f'{f}{i}{s}' for f in FINGERS for i in (1, 2, 3)]))
        cols += [pw(P, 'thighL', 'shinL'), pw(P, 'thighR', 'shinR'), pw(P, 'footL', 'toeL'), pw(P, 'footR', 'toeR')]
        self.R = np.stack(cols, 1)[:NB]
    def __getattr__(self, k): return getattr(self.sc, k)
    def weights(self, p, soft=None):
        d, i = self.tree.query(np.asarray(p).reshape(-1, 3), k=4); w = 1 / (d + 0.003); w /= w.sum(1, keepdims=True)
        return (self.R[i] * w[..., None]).sum(1)
    def mask(self, p, *names, soft=None):
        w = self.weights(p); return sum((w[:, self.tags.index(n)] for n in names if n in self.tags), np.zeros(len(w)))


def body_field(P, V=None, arms=True, legs=True, feet=False, head=False, hands=False, res=150, blur=0.0, pad=None):
    V = P.v[:NB] if V is None else V
    keep = np.ones(NB, bool)
    if not head: keep &= pw(P, 'head')[:NB] < 0.6
    if not hands: keep &= hands_w(P)[:NB] < 0.5
    if not arms: keep &= pw(P, 'arm*', 'fore*')[:NB] < 0.5
    if not legs: keep &= pw(P, 'thigh*', 'shin*', 'foot*', 'toe*')[:NB] < 0.5
    if not feet: keep &= pw(P, 'foot*', 'toe*')[:NB] < 0.5
    T = P.B.T; sel = keep[T].all(1) & ~(P.region('mouth') | P.region('socket'))
    m = Mesh(V, T).sub(sel); H = V[:, 1].max()
    h = H / res; s = Sculpt(H); s.from_mesh(m, h, pad=pad or H * 0.08, blur=blur)
    return s


class Frame(Body):
    """A Body measured from a Person, so the garment tools of garb.py fit it."""
    def __init__(self, P, layout=None, k=None, smooth_it=6):
        self.person = P; J = P.J; V = P.v[:NB]
        H = float(V[:, 1].max())
        hip, sh = J['thighL'][1], J['armL'][1]
        tr = lambda u: tuple(_trunk_r(P, hip + u * (sh - hip)))
        a, f, h, t, kn, an = (J[n + 'L'] for n in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot'))
        lr = lambda p, q, b, u: _limb_r(P, p, q, pw(P, b), u)
        ft = V[(pw(P, 'footL', 'toeL')[:NB] > 0.5)]
        nk = V[(np.abs(V[:, 1] - (J['neck'][1] + J['head'][1]) / 2) < 0.02 * H / 1.7) & (pw(P, 'neck', 'head')[:NB] > 0.5)]
        nr = float(np.abs(nk[:, 0]).max()) if len(nk) > 5 else 0.03 * H
        hl = P.tips['middle3L'][0] - h[0]
        meas = dict(h=H, hip=hip, knee=kn[1], ankle=an[1], shoulder=sh, neck=J['neck'][1], headj=J['head'][1], sw=a[0], hw=t[0], ua=f[0] - a[0], fa=h[0] - f[0],
                    pelvis=tr(0.05), belly=tr(0.25), waist=tr(0.45), chest=tr(0.72), top=tr(0.9), neckr=nr, neckz=J['neck'][2],
                    delt=lr(a, f, 'armL', 0.2) * 1.1, uar=(lr(a, f, 'armL', 0.35), lr(a, f, 'armL', 0.8)), far=(lr(f, h, 'foreL', 0.25), lr(f, h, 'foreL', 0.85)),
                    thr=(lr(t, kn, 'thighL', 0.3), lr(t, kn, 'thighL', 0.85)), shr=(lr(kn, an, 'shinL', 0.25), lr(kn, an, 'shinL', 0.85)), calf=0.006 * H,
                    foot=(float(np.ptp(ft[:, 2])), float(np.ptp(ft[:, 0]))), hand=hl / 0.185, sz=a[2])
        if layout is not None: meas.update(h=layout.h, foot=layout.foot, gut=0.0, fthick=layout.P.get('fthick', 1.0))
        super().__init__(abs=True, **meas)
        if k: self.k = k
        self.J = {(b[:-1] if b.endswith('L') else b): q.copy() for b, q in J.items() if not b.endswith('R') and b in BI}
        self.palm_len = J['middle1L'][0] - h[0]
        self.fing = {fn: (np.array([J[f'{fn}{i}L'] for i in (1, 2, 3)] + [P.tips[f'{fn}3L']]), 0.01 * self.hs) for fn in FINGERS}
        # a softened copy of the skin that cloth lies on
        self.V = smooth(V, P.B.adj, smooth_it, 0.5) if smooth_it else V.copy()
        if smooth_it:
            for _ in range(smooth_it): self.V = smooth(smooth(self.V, P.B.adj, 1, 0.5), P.B.adj, 1, -0.52)
        self._f = {}
        self.sc = self.sculpt()

    def sculpt(self, torso=True, arms=True, legs=True, feet=False, neck=True, grow=0.0, extra=None):
        key = (arms, legs, feet)
        if key not in self._f: self._f[key] = Field(body_field(self.person, self.V, arms, legs, feet), self.person)
        return self._f[key]

    def sockets(self, model, top=None, mouth=None):
        super().sockets(model, top, mouth)
        J = self.J; c2 = J['chest2']; sc = self.sculpt(arms=False)
        f = sc.hit((0, c2[1] - 0.05 * self.k, 2), (0, 0, -1), 4); b = sc.hit((0, c2[1], -2), (0, 0, 1), 4)
        model.socket('chest', 'chest2', f + [0, 0, 0.02 * self.k]); model.socket('back', 'chest2', b - [0, 0, 0.03 * self.k])
        s = self.sc.hit((-self.sw * 0.8, self.h + 1, J['arm'][2]), (0, -1, 0), 4)
        model.socket('shoulder', 'chest2', s + [0, 0.03 * self.k, 0])


# ------------------------------------------------------------------ head space for hair and hats
class HeadSpace:
    """The skull in the coordinates hair.py expects: origin near the middle of the head, eyes about 0.075 in front."""
    def __init__(self, P, s=None):
        self.P = P; self.s = s or P.hk
        self.at = P.o - A([0, 0, 0.078]) * self.s
        keep = (P.w('head', 'neck') > 0.3)
        m = Mesh(P.v[:NB].copy(), P.B.T)
        e = np.clip(smooth(P.mask('ears')[:NB], P.B.adj, 6, 0.7) * 3, 0, 1)
        m.v = smooth(m.v, P.B.adj, 120, 0.8, 1 - e)
        sel = keep[:NB][P.B.T].all(1) & ~(P.region('mouth') | P.region('socket'))
        m = m.sub(sel); m.v = self.L(m.v); ext = np.ptp(m.v, 0).max()
        self.sc = Sculpt(max(ext, 0.3)); self.sc.from_mesh(m, ext / 120, pad=ext * 0.2)
        self.mesh = m
    def L(self, p): return (np.asarray(p, float) - self.at) / self.s
    def W(self, p): return np.asarray(p, float) * self.s + self.at
    def out(self, m, bone='head'):
        if m is None or not len(m.f): return m
        m.tf(None, self.at, self.s)
        for k in ('duv', 'buv'):
            if k in m.a: m.a[k] = m.a[k] * self.s
        if isinstance(m.meta.get('grid'), np.ndarray): m.meta['grid'] = self.W(m.meta['grid'])
        if bone and not m.w: m.bind(bone)
        return m


def hair_cards(G, count, col, w=0.012, c=(0, 0, 0), span=(0.0, 1.0), lift=0.002, tile='lock', seed=0, rows=8, drift=0.3, var=0.15, tip=None, closed=True, ao=(0.7, 1.0), taper=(0.6, 1.0, 0.5), jitter=0.1, fly=0.0, nrm=None):
    """Strand cards laid along the columns of a hair grid G[rows, cols, 3]."""
    rng = np.random.default_rng(seed); R, Cn = G.shape[:2]; out = []
    for i in range(count):
        j = (i + rng.uniform(0, 1)) / count * (Cn if closed else Cn - 1)
        a = span[0] + rng.uniform(0, jitter); b = span[1] - rng.uniform(0, jitter)
        t = np.linspace(0, 1, rows); u = np.clip(a + (b - a) * t, 0, 1) * (R - 1)
        jj = j + drift * t * rng.uniform(-1, 1) * Cn / 20
        jj = jj % Cn if closed else np.clip(jj, 0, Cn - 1.001)
        i0 = np.minimum(u.astype(int), R - 2); f = (u - i0)[:, None]; j0 = np.floor(jj).astype(int) % Cn; g = (jj - np.floor(jj))[:, None]; j1 = (j0 + 1) % Cn
        C = (G[i0, j0] * (1 - g) + G[i0, j1] * g) * (1 - f) + (G[i0 + 1, j0] * (1 - g) + G[i0 + 1, j1] * g) * f
        N = unit(C - A(c)) if nrm is None else nrm(C)
        C = C + N * (lift * (0.3 + 0.7 * t) + fly * t ** 2 * rng.uniform(0.3, 1))[:, None]
        ww = w * rng.uniform(0.7, 1.3) * np.interp(t, [0, 0.3, 1], taper)
        cc = np.clip(hexc(col) * rng.uniform(1 - var, 1 + var), 0, 1)
        out.append(card(C, ww, N, tile, cc, across=3 if w > 0.01 else 2, cup=0.25, tip=tip, ao=ao))
    return join(out)


def strands(col, var=0.18, f=900, root=0.25, sheen=0.0, seed=0, tip=None, k=1.0):
    """Painter for hair masses: streaks along v of the piece's own coordinates."""
    def paint(T):
        uv = T.get('duv', None)
        uv = T['duv'] / k if uv is not None and np.ndim(uv) == 2 else np.stack([T.x, T.y], 1)
        u, v = uv[:, 0], uv[:, 1]
        wob = noise(np.stack([u * 40, v * 8, np.full_like(u, seed)], 1), 2) * 0.004
        s1 = noise(np.stack([(u + wob) * f, v * 6, np.full_like(u, seed + 1.)], 1), 2)
        s2 = noise(np.stack([(u + wob) * f * 0.15, v * 4, np.full_like(u, seed + 5.)], 1), 2)
        T.col = np.tile(hexc(col), (T.n, 1)) * (1 + var * s1 * 1.5 + var * s2)[:, None]
        if tip is not None: T.tint(tip, sstep(0.3, 1, T.get('t', 0.0)) * 0.5)
        T.h += s1 * 0.0006 * k + s2 * 0.0012 * k; T.rough += 0.08 * s1 - sheen
    return paint


# ------------------------------------------------------------------ assembly
WIP = os.environ.get('CAST_WIP')


def out_path(module, name):
    return f'{WORK}/wip/{name}' if WIP else f'assets/{module}/{name}'


class Hero:
    """Collects the pieces of one costume and writes the model."""

    def __init__(self, name, P, F, atlas=2048, sub=1):
        self.name, self.P, self.F = name, P, F
        self.M = Model(name); F.rig(self.M)
        self.atlas = Atlas(atlas) if atlas else None
        from tailor import Tailor
        self.T = Tailor(F, self.atlas, sub=sub)
        self.face, self.soft, self.cards, self.extra, self.parts = [], [], [], [], []
        self.jiggles = []
        self.skin_density = (1.6, 0.8)
        self.gloves = None; self.tongue = {}; self.graft = None

    def on_head(self, m, paint=None, density=1.0, **kw):
        return self.T.piece(m, paint=paint, density=density, bone=None if m.w else 'head', **kw)

    def jiggle(self, name, parent, pos, c, r, amt=0.8, **kw):
        self.M.jiggle(name, parent, pos, **kw); self.jiggles.append((name, A(c), A(r), amt))

    def _jig(self, m):
        for name, c, r, amt in self.jiggles: m.blend(name, np.exp(-(((m.v - c) / r) ** 2).sum(1)) * amt)

    def build(self, skin, eye=None, iris=0.48, teeth=None, lash=None, brow=None, girth=0.3, style=None, headR=None, faceR=None, look=None, classes=None,
              top=None, height=None, ao=0.25, helpers=True, meta=None, nsize=None, gaze=(0, 0, 1), grow=1.04, face_sel=None, skin_fn=None, module='heroes', save=True, quality=84):
        P, F, M, T = self.P, self.F, self.M, self.T
        if self.graft: return self._grafted(skin, girth, style, headR, faceR, look, classes, top, height, ao, helpers, meta, nsize, skin_fn, module, save, quality)
        k = P.hk; c, r = P.eye()
        if brow is not None:
            b = brows(P, **brow)
            if b is not None: self.soft.append(b)
        if teeth is not False: self.face += [dentition(P, **(teeth or {})), tongue(P, **self.tongue)]
        if lash is not False:
            lc, ll = lashes(P, **(lash or {})); self.soft.append(lc); self.face.append(ll)
        self.face.append(wetline(P))
        # skin
        tri = P.B.T
        mov = np.zeros(NB)
        for D in P.K.values(): mov = np.maximum(mov, np.linalg.norm(D[:NB], axis=1))
        isface = (mov > 0.0004 * k) | (P.w('head')[:NB] > 0.5) if face_sel is None else face_sel
        fsel = isface[tri].any(1) | P.region('mouth') | P.region('socket')
        nq = len(P.B.quads); fq = fsel[:nq] | fsel[nq:]; fsel = np.concatenate([fq, fq])
        vis = ~T.hidden[tri].all(1)
        hand = (hands_w(P)[:NB][tri].mean(1) > 0.5)
        if self.gloves: vis_g = hand.copy(); vis = vis & ~hand
        fm = skin_mesh(P, fsel & (vis | P.region('mouth') | P.region('socket')), shapes=True)
        bm = skin_mesh(P, ~fsel & vis) if (~fsel & vis).any() else None
        ck = P.lm('cheek'); 
        for m in (fm, bm):
            if m is None: continue
            q = m.v.copy(); q[:, 0] = np.abs(q[:, 0])
            m.a['blush'] = np.clip(np.exp(-(((q - ck) / (0.03 * k)) ** 2).sum(1)) + 0.6 * np.exp(-(((q - P.lm('nose')) / (0.02 * k)) ** 2).sum(1)), 0, 1) * m['head']
            m.a['sss'] = np.clip(m['ears'] * 0.8 + 0.3 * np.exp(-(((q - P.lm('ala')) / (0.012 * k)) ** 2).sum(1)), 0, 1)
            m.paint(skin.base, 'skin')
            if skin_fn: skin_fn(m)
        if self.atlas:
            fm = self.atlas.add(fm, skin, self.skin_density[0], FIELDS, 'face')
            if bm is not None: bm = self.atlas.add(bm, skin, self.skin_density[1], FIELDS, 'body')
        else:
            for m in (fm, bm):
                if m is not None and skin.lip: m.tint(skin.lip, m['lips'] * skin.lipw); m.tint('#4a1a1a', m['inner'])
        if self.gloves:
            col, mat = self.gloves[:2]
            g = P.mesh(vis_g); g.v = g.v + g.n * 0.0015 * F.hs; g.a.pop('n'); g.paint(col, mat); T.parts.append(g)
        if self.atlas and self.atlas.items:
            M.meta['atlas'] = self.atlas.bake(out_path(module, self.name), q=quality, nq=quality, nsize=nsize)
        clothes = T.close()
        if os.environ.get('CAST_DEBUG'): print('parts', [len(m.f) for m in clothes], 'skin', len(bm.f) if bm is not None else 0)
        body = [m for m in [bm, *clothes, *self.extra] if m is not None and len(m.f)]
        if ao:
            occlude([fm, *body], ao * F.h / 1.8, 14, strength=0.8, floor=0.35)
            inner = fm['inner'] > 0.5; fm.a['ao'][inner] = 0.35
            fm.a['ao'] = np.maximum(fm.a['ao'], 0.5 * (fm['head'] > 0.5) * ~inner)
        for m in [fm, *body]:
            self._jig(m)
            if helpers and not any(n.startswith('sk') for n in m.w): F.helpers(M, m)
        # eyes
        ek = {a: b for a, b in eye.items() if a not in ('glow', 'shade')}
        ey = P.eyes(size=iris, n=32, grow=grow, gaze=gaze, **ek)
        hinge = P.o + A([0, -0.03, -0.075]) * k
        M.bone('jaw', getattr(P, 'hinge', hinge)); M.bone('eyeL', P.J['eyeL']); M.bone('eyeR', P.J['eyeR'])
        lids = [[*P.J['eyeL'], r * grow * 1.01], [*P.J['eyeR'], r * grow * 1.01]]
        M.add(merge([fm, *self.face]), 'face', 'face', lods=(0.45, 0.2), lids=lids, lock=True)
        M.add(ey, 'eye', 'eyes', lods=(0.5, 0.25))
        M.meta['eye'] = eye; M.meta['eyeR'] = r * grow
        M.add(merge(body), 'body', 'body', lods=(0.4, 0.15))
        for m in self.soft + self.cards:
            if m is not None and len(m.f) and not m.w: m.bind('head')
        s = merge(self.soft)
        if len(s.f): M.add(s, 'soft', 'soft', lods=(), near=True, lids=lids)
        cd = merge(self.cards)
        if len(cd.f): M.add(cd, 'cards', 'cards', lods=(0.5, 0.25))
        for kind, nm, m, kw in self.parts: M.add(merge([m]), kind, nm, **kw)
        mouth = P.lm('seam')
        crown = P.v[:NB][:, 1].max()
        F.sockets(M, top=top if top is not None else (0, crown, P.J['head'][2]), mouth=mouth)
        hv = P.v[:NB][P.w('head')[:NB] > 0.8]
        hr = headR or float(np.ptp(hv[:, 0]) * 0.5)
        F.measure(M, hr, mouth, girth, style)
        if height: M.meta['height'] = height
        chin = P.lm('menton')
        M.meta['faceR'] = faceR or max(hr * 1.25, (crown - chin[1]) * 0.68)
        M.meta['faceAt'] = A([0, (crown + chin[1]) / 2, P.o[2] - 0.03 * k])
        if look: M.meta['look'] = look
        if classes: M.meta['classes'] = classes
        M.meta.update(meta or {})
        if save: M.save(out_path(module, self.name) + '.glb')
        return M


def _grafted(self, skin, girth, style, headR, faceR, look, classes, top, height, ao, helpers, meta, nsize, skin_fn, module, save, quality):
    """Build a body that wears a separately stored head. graft: dict(path, seat, mouth, proxy, skip)."""
    P, F, M, T, G = self.P, self.F, self.M, self.T, self.graft
    tri = P.B.T; S = G['seat']
    gone = S.hidden(P.v[:NB], G.get('reach', 0.5))
    vis = ~T.hidden[tri].all(1) & ~gone[tri].all(1) & ~(P.region('mouth') | P.region('socket'))
    hand = (hands_w(P)[:NB][tri].mean(1) > 0.5)
    if self.gloves: vis_g = hand.copy(); vis = vis & ~hand
    bm = skin_mesh(P, vis) if vis.any() else None
    if bm is not None:
        bm.a['sss'] = np.zeros(len(bm)); bm.paint(skin.base, 'skin')
        # near the junction the body's shading follows the shared surface too
        dd, _ = cKDTree(S.edge).query(bm.v); k = sstep(0.12 * S.s, 0.03 * S.s, dd); i = k > 0
        if i.any():
            nn = bm.n.copy(); nn[i] = unit(mix(nn[i], S.Jw.n(bm.v[i], 0.005 * S.s), k[i][:, None])); bm.a['n'] = nn
        if skin_fn: skin_fn(bm)
        # sink what lies under the head's skin
        u = S.under(bm.v, G.get('reach', 0.5)); bm.v = bm.v - bm.n * (sstep(0.004 * S.s, 0.03 * S.s, u) * 0.012 * S.s)[:, None]
        if self.atlas: bm = self.atlas.add(bm, skin, self.skin_density[1], FIELDS, 'body')
    if self.gloves:
        col, mat = self.gloves[:2]
        g = P.mesh(vis_g); g.v = g.v + g.n * 0.0015 * F.hs; g.a.pop('n'); g.paint(col, mat); T.parts.append(g)
    if self.atlas and self.atlas.items:
        M.meta['atlas'] = self.atlas.bake(out_path(module, self.name), q=quality, nq=quality, nsize=nsize)
    body = [m for m in [bm, *T.close(), *self.extra] if m is not None and len(m.f)]
    if ao: occlude(body, ao * F.h / 1.8, 14, strength=0.8, floor=0.35, occluders=body + ([G['proxy']] if G.get('proxy') is not None else []))
    if bm is not None and 'ao' in bm.a:
        dd, _ = cKDTree(S.edge).query(bm.v); bm.a['ao'] = mix(bm['ao'], 0.95, sstep(0.1 * S.s, 0.02 * S.s, dd) * G.get('even', 0.0))
    for m in body:
        self._jig(m)
        if helpers and not any(n.startswith('sk') for n in m.w): F.helpers(M, m)
    M.meta['graft'] = G['path'].replace(WORK + '/wip', 'wip') + '.glb'
    if G.get('skip'): M.meta['graftSkip'] = list(G['skip'])
    M.add(merge(body), 'body', 'body', lods=(0.4, 0.15))
    for m in self.soft + self.cards:
        if m is not None and len(m.f) and not m.w: m.bind('head')
    s = merge(self.soft)
    if len(s.f): M.add(s, 'soft', 'soft', lods=(), near=True)
    cd = merge(self.cards)
    if len(cd.f): M.add(cd, 'cards', 'cards', lods=(0.5, 0.25))
    for kind, nm, m, kw in self.parts: M.add(merge([m]), kind, nm, **kw)
    F.sockets(M, top=top, mouth=G['mouth'])
    F.measure(M, headR, G['mouth'], girth, style)
    if height: M.meta['height'] = height
    if faceR: M.meta['faceR'] = faceR
    if look: M.meta['look'] = look
    if classes: M.meta['classes'] = classes
    M.meta.update(meta or {})
    if save: M.save(out_path(module, self.name) + '.glb')
    return M


Hero._grafted = _grafted


def bust(P, name='t', skin=None, eye=None, iris=0.48, teeth=None, lash=None, brow=None, extra=(), cards=(), soft=(), look=None, classes=None, meta=None, faceR=None, grow=1.04, gaze=(0, 0, 1), tonguekw=None, baked=()):
    """Quick head-only model for look development."""
    M = Model(name); M.biped({(b[:-1] if b.endswith('L') else b): q for b, q in P.J.items() if not b.endswith('R') and b in BI})
    k = P.hk; sel = (P.w('head', 'neck')[P.B.T].mean(1) > 0.2)
    m = skin_mesh(P, sel, shapes=True); S = list(soft)
    if brow is not None: S.append(brows(P, **brow))
    at = Atlas(1024); m = at.add(m, skin, 1.0, FIELDS)
    from tailor import grid_uv, CLOTH_ATTRS
    extra = list(extra) + [at.add(grid_uv(q, per), pt, 0.5, CLOTH_ATTRS) for q, pt, per in baked]
    M.meta['atlas'] = at.bake(f'{WORK}/wip/{name}')
    if extra:
        for q in extra: q.a['n'] = q.n.copy()
        occlude([m, *extra], 0.12 * k, 12, strength=0.8, floor=0.35)
        fm = m; inner = fm['inner'] > 0.5; fm.a['ao'][inner] = 0.35
    eye = eye or dict(iris='#6e3b1a'); ey = P.eyes(size=iris, grow=grow, gaze=gaze, **{a: b for a, b in eye.items() if a not in ('glow', 'shade')})
    M.bone('eyeL', P.J['eyeL']); M.bone('eyeR', P.J['eyeR']); c, r = P.eye()
    parts = [m, dentition(P, **(teeth or {})), tongue(P, **(tonguekw or {})), wetline(P)]
    if lash is not False: lc, ll = lashes(P, **(lash or {})); S.append(lc); parts.append(ll)
    lids = [[*P.J['eyeL'], r * grow * 1.01], [*P.J['eyeR'], r * grow * 1.01]]
    M.add(merge(parts), 'face', 'face', lids=lids)
    s = merge(S)
    if len(s.f): M.add(s, 'soft', 'soft', lids=lids, lods=())
    for q in list(extra) + list(cards):
        if not q.w: q.bind('head')
    if extra: M.add(merge(extra), 'body', 'body')
    if cards: M.add(merge(cards), 'cards', 'cards')
    M.add(ey, 'eye', 'eyes'); M.meta['eye'] = eye; M.meta['eyeR'] = r * grow
    crown, chin = P.v[:NB][:, 1].max(), P.lm('menton')[1]
    M.meta.update(bust=1, height=crown, faceR=faceR or (crown - chin) * 0.68, faceAt=A([0, (crown + chin) / 2, P.o[2] - 0.03 * k]))
    if look: M.meta['look'] = look
    if classes: M.meta['classes'] = classes
    M.meta.update(meta or {})
    M.save(f'{WORK}/wip/{name}.glb')
    return M


def drive(build, module, name, looks, bustfn=None):
    """CLI: script.py [look...] [-p preview only] [-b bust]"""
    import sys, time
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    todo = [a for a in args if not a.startswith('-')]
    if '-b' in args: bustfn(*todo); return
    for lk in todo or looks:
        t = time.time(); M = build(lk)
        if '-p' in args: preview(M, f'{WORK}/out/{name}_{lk}.png')
        print(f'{name}_{lk}: {sum(len(p["mesh"].f) for p in M.parts)} tris in {time.time() - t:.0f}s', flush=True)


def fill(P, sc, w, it=8, soft=8, step=0.5, far=0.15):
    """Push skin outward wherever it lies inside sculpt sc."""
    adj = P.B.adj; w = np.asarray(w, float)[:NB] * P.outer(); idx = np.where(w > 0.01)[0]
    V = P.v[:NB].copy()
    for _ in range(it):
        d = np.clip(sc.d(V[idx]), -far, 0); n = sc.n(V[idx], 0.01)
        D = np.zeros_like(V); D[idx] = -n * (d * w[idx] * step)[:, None]
        V = V + smooth(D, adj, soft, 0.6)
    m = P.B.mirror[:NB]; D = V - P.v[:NB]; D = (D + D[m] * [-1, 1, 1]) / 2
    return P.push(D)


def ogre_ear(base, d, L, r0, r1, col, inner='#8a5a34', n=20, flat=0.82, bend=(0, 0, 0), face=(0.3, 0.1, 1), tri=0.12, turn=0.22):
    """Trumpet ear: a slender stalk opening into a soft, slightly three-cornered bell that turns toward `face`."""
    d = unit(d); base = A(base); bend = A(bend); face = unit(face)
    t = np.linspace(0, 1, 12)
    C = base - d * L * 0.12 + np.outer(t * L * 1.12, d) + np.outer(t ** 2, bend) + np.outer(sstep(0.4, 1, t) ** 2 * L * turn, face)
    r = r0 * (1 + 1.1 * (1 - sstep(0, 0.35, t)) ** 2) + (r1 - r0) * sstep(0.35, 1.0, t) ** 1.8
    T, X, Y = frames(C, (0, 1, 0))
    th = np.arange(n) / n * TAU
    def ring(c, i, rr, f=1.0):
        lob = 1 + tri * f * sstep(0.5, 1, t[i]) * np.cos(3 * th + 0.6)
        return c + np.outer(np.cos(th) * rr * lob, X[i]) + np.outer(np.sin(th) * rr * lob * flat, Y[i])
    rings = [ring(C[i], i, r[i]) for i in range(12)]
    w = r1 * 0.13; tip = C[-1]
    rings += [ring(tip + T[-1] * w * 0.7, 11, r1 - w * 0.2), ring(tip + T[-1] * w * 0.9, 11, r1 - w * 0.8), ring(tip + T[-1] * w * 0.3, 11, r1 - w * 1.3)]
    for j, f in ((10, 0.74), (9, 0.66), (8, 0.58), (7, 0.5), (6, 0.3)): rings.append(ring(C[j], j, max(r[j] * f, r0 * 0.35) if j > 6 else r0 * 0.2, 0.6))
    G = np.array(rings); m = grid(G, close_u=True, cap1=True)
    fn = m.fnormals()[:n * 2]; cc = m.centers()[:n * 2]
    if (fn * (cc - C[0])).sum() < 0: m.flip()
    row = np.concatenate([np.repeat(np.arange(len(rings)), n), [len(rings) - 1]])
    m.paint(col, 'skin'); m.shade(1 + 0.05 * noise(m.v * 40, 2))
    m.tint(hexc(col) * [1.12, 1.0, 0.8], sstep(8, 13, row) * 0.6)
    m.tint(inner, sstep(13.5, 15.5, row) * 0.9)
    m.a['ao'] = 1 - 0.65 * sstep(14, 19, row); m.a['sss'] = sstep(5, 11, row) * 0.9; m.a['t'] = np.clip(row / 11, 0, 1)
    return m, C


def blend_into(P, sc, w, stages=((24, 0.5), (12, 0.5), (6, 0.5), (3, 0.4)), steps=3, far=0.15, relax=8, face=True):
    """Draw skin onto sculpt sc with per-vertex weight w."""
    adj = P.B.adj; w = np.asarray(w, float)[:NB] * P.outer(); idx = np.where(w > 0.01)[0]
    V = P.v[:NB].copy()
    for soft, step in stages:
        for _ in range(steps):
            d = np.clip(sc.d(V[idx]), -far, far); n = sc.n(V[idx], 0.008)
            D = np.zeros_like(V); D[idx] = -n * d[:, None]
            num = smooth(D * w[:, None], adj, soft, 0.7); den = smooth(w, adj, soft, 0.7)
            V = V + num / np.maximum(den, 0.05)[:, None] * (step * w)[:, None]
    for _ in range(relax):
        Y = smooth(V, adj, 1, 0.5, 1 - w); d = sc.d(Y[idx]); n = sc.n(Y[idx], 0.008)
        Y[idx] -= n * (d * w[idx])[:, None]; V = Y
    m = P.B.mirror[:NB]; D = V - P.v[:NB]; D = (D + D[m] * [-1, 1, 1]) / 2
    return P.push(D) if face else body_push(P, D)


def union(P, sc, add, k=0.08, keep=None, res=140):
    """A sculpt joining the person's current body with extra forms."""
    s = Sculpt(float(P.v[:NB, 1].max()), k=k)
    keep = (hands_w(P) < 0.5) & (P.w('foot*', 'toe*') < 0.5) if keep is None else keep
    T = P.B.T; sel = keep[:NB][T].all(1) & ~(P.region('mouth') | P.region('socket'))
    m = Mesh(P.v[:NB], T).sub(sel); h = s.U / res
    s.from_mesh(m, h, pad=0.25)
    add(s)
    return s


def head_only(P, W, lo=0.0, hi=1.0, extra=()):
    """Apply a warp to the head and neck only."""
    w = np.clip(P.w('head', 'neck', *extra) * 1.3, 0, 1)
    w[:NB] = smooth(w[:NB], P.B.adj, 8, 0.5); w[NB:] = np.maximum(w[NB:], P.to_helpers(w))
    w = sstep(lo, hi, w)
    return P.push((W(P.v) - P.v) * w[:, None], helpers=False)


def tidy_ears(P):
    e = np.clip(smooth(P.mask('ears')[:NB], P.B.adj, 14, 0.7) * 5, 0, 1)
    P.no_ears(); P.relax(e, it=120, a=0.7)
    return P


def bulge(P, c, r, amt, sym=True, it=3):
    """Inflate the skin around c (world space)."""
    V = P.v[:NB].copy()
    if sym: V[:, 0] = np.abs(V[:, 0])
    w = np.exp(-(((V - A(c)) / r) ** 2).sum(1)) * P.outer()
    return P.inflate(w * amt, it)


def bulb_nose(P, amt=0.004, size=(0.02, 0.016, 0.02), wing=0.002, soft=8):
    """Plump and round the tip and wings of the nose. Sizes in natural head units."""
    k = P.hk; n = P.lm('nose'); a = P.lm('ala'); V = P.v[:NB].copy(); V[:, 0] = np.abs(V[:, 0])
    g1 = np.exp(-(((V - n + A([0, 0.002, 0.006]) * k) / (A(size) * k)) ** 2).sum(1))
    g2 = np.exp(-(((V - a + A([0.004, 0, 0.002]) * k) / (A([0.012, 0.012, 0.014]) * k)) ** 2).sum(1))
    N = unit(smooth(P.normals(), P.B.adj, 6, 0.6))
    D = N * ((g1 * amt + g2 * wing) * k)[:, None]
    P.push(smooth(D, P.B.adj, 4, 0.5))
    P.relax(np.clip(g1 + g2, 0, 1) * 0.8, it=soft, taubin=True)
    return P


def centre_trunk(P, eye_y=None):
    """Shift a natural-proportioned person so the trunk sits on the vertical axis (and optionally the eyes at eye_y)."""
    y0, y1 = P.J['thighL'][1], P.J['armL'][1]
    r = np.array([_trunk_r(P, y0 + u * (y1 - y0)) for u in (0.1, 0.3, 0.5, 0.7)])
    dz = -float(np.mean((r[:, 1] - r[:, 2]) / 2)); s = eye_y / P.o[1] if eye_y else 1.0
    f = lambda q: (np.asarray(q) + [0, 0, dz]) * s
    P.v = f(P.v); P.v0 = f(P.v0); P.extra_d = P.extra_d * s
    P.J = {b: f(q) for b, q in P.J.items()}; P.tips = {b: f(q) for b, q in P.tips.items()}
    P.hk *= s; P.hs3 = P.hs3 * s; P.k *= s; P._sc = None
    for k in ('_hn', '_w0'): P.__dict__.pop(k, None)
    return P


def grow_eyes(P, s=1.2, r0=1.3, r1=3.0):
    """Enlarge each eye with its lids, fading into the surrounding face."""
    for side, g in ((1, 'helper-l-eye'), (-1, 'helper-r-eye')):
        c, r = P.eye(side); q = P.v - c; d = np.linalg.norm(q, axis=1)
        w = sstep(r * r1, r * r0, d); w[P.B.groups[g]] = 1
        D = q * ((s - 1) * w)[:, None]
        P.push(D, helpers=False)
    return P


def soften_face(P, amt=1.0, it=8):
    """Smooth away small creases for a softer, stylised face, keeping lids, lips and nostrils."""
    keep = P.feature_keep(nose=0.8, lips=1.0, er=2.0)
    w = np.clip(P.w('head', 'neck')[:NB] * 1.3, 0, 1) * (1 - keep) * P.outer() * amt
    w = smooth(w, P.B.adj, 4, 0.5)
    return P.relax(w, it=it, taubin=True)


def set_rest(P, rec):
    """Bake a touch of expression into the neutral face: {'eyeBlink%': 0.2}."""
    from person import units
    P.rest_rec = dict(rec)
    return P.push(P.carry(P.unit_delta(units(rec))), helpers=False)


def express(P, gain=None, **kw):
    """Build expressions and scale the blinks so the lids just meet, however wide the eyes were made."""
    from visage import lid_margin
    P.express(gain=gain, **kw)
    for side, n in ((1, 'blinkL'), (-1, 'blinkR')):
        if n not in P.K: continue
        M = lid_margin(P, side); D = P.K[n]
        def at(nm):
            Q, I, W = M[nm]; sl = slice(len(Q) // 3, 2 * len(Q) // 3 + 1)
            return Q[sl, 1].mean(), (D[I[sl]] * W[sl][..., None]).sum(1)[:, 1].mean()
        (a, da), (b, db) = at('up'), at('lo')
        close = db - da
        if close > 1e-6: P.K[n] = D * float(np.clip((a - b) / close * 1.12, 0.7, 1.8))
    return P.K
