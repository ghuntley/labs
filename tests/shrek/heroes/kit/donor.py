"""Real skin and eye detail from the CharMorph Vitruvian head (CC0), laid over sculpted heads.

The donor's head is unrolled by direction from its centre. Landmarks shared by every face (eyes, nose, mouth, chin,
crown) bend that chart onto each sculpted head, so pores, creases and mottling land where they belong."""
import os, functools, subprocess, numpy as np
from sdf import *
from geo import *
from scipy import ndimage
from scipy.interpolate import RBFInterpolator

D = f'{WORK}/src/vit'


def have(): return os.path.exists(f'{D}/char.blend')


def _ready():
    if not os.path.exists(f'{D}/mesh.npz'):
        subprocess.run(['blender', '-b', f'{D}/char.blend', '--python', os.path.join(HERE, 'donor_export.py'), '--', D], check=True, capture_output=True)


@functools.lru_cache(None)
def tex(n): _ready(); return np.load(f'{D}/{n}.npy').astype(np.float32)


def sample(img, uv, mode='nearest'):
    """Bilinear lookup; uv with v up."""
    h, w = img.shape[:2]; c = [(1 - uv[:, 1]) * h - 0.5, uv[:, 0] * w - 0.5]
    if img.ndim == 2: return ndimage.map_coordinates(img, c, order=1, mode=mode, prefilter=False).astype(float)
    return np.stack([ndimage.map_coordinates(img[..., i], c, order=1, mode=mode, prefilter=False) for i in range(img.shape[2])], 1).astype(float)


def lum(c): return c @ np.array([0.3, 0.59, 0.11], c.dtype)
def g(a, s, mode='nearest'): return ndimage.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode=mode)


@functools.lru_cache(None)
def head():
    _ready(); d = np.load(f'{D}/mesh.npz'); V, T, U, t = d['V'].astype(float), d['T'].astype(int), d['UV'].astype(float), d['tile']
    ev = V[np.unique(T[t == 4])]; e = ev[ev[:, 0] > 0]; c = (e.min(0) + e.max(0)) / 2
    V = V - c * [0, 1, 1]; H, HU = T[t == 0], U[t == 0]
    P = V[np.unique(H)]; mid = P[np.abs(P[:, 0]) < 0.003]
    ml = min(loops(H), key=len); M = V[ml]
    fr = lambda y: mid[np.abs(mid[:, 1] - y) < 0.004][mid[np.abs(mid[:, 1] - y) < 0.004][:, 2].argmax()]
    nose = mid[mid[:, 2].argmax()]
    lm = dict(eye=c * [1, 0, 0], nose=nose, mouth=A([0, M[:, 1].mean(), M[:, 2].max()]), corner=M[M[:, 0].argmax()], chin=fr(-0.105),
              crown=P[P[:, 1].argmax()] * [0, 1, 1], brow=fr(0.022), fore=fr(0.06))
    return dict(V=V, T=H, U=HU, m=Mesh(V, H), lm=lm, c=A([0, -0.02, -0.075]))


def chart(P, c):
    q = P - c; r = np.linalg.norm(q, axis=1) + 1e-9
    return np.stack([np.arctan2(q[:, 0], q[:, 2]), np.arcsin(np.clip(q[:, 1] / r, -1, 1))], 1)


def unchart(ab):
    a, b = ab[:, 0], ab[:, 1]; return np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], 1)


@functools.lru_cache(None)
def layers():
    """The donor's maps split into what transfers: fine relief, creases, tone, warmth, roughness, trust."""
    p = f'{D}/layers2.npz'
    if os.path.exists(p): return dict(np.load(p))
    h = tex('Skin_Height.1001'); col = tex('Light_Skin_Color.1001'); age = tex('Skin_Age_Height.1001'); rg = tex('Skin_Roughness.1001')
    n = h.shape[0]
    # where the mesh lies in the map
    Hd = head(); X = fp(Hd['V'][Hd['T']].reshape(-1, 3)); F = ip(np.arange(len(X)).reshape(-1, 3)); uv = fp(Hd['U'].reshape(-1, 2) * [1, -1] + [0, 1])
    G = np.zeros((n, n, 3), np.float32); tid = np.full((n, n), -1, np.int32)
    lib().raster(ptr(uv), ptr(X), 3, ptr(F), len(F), n, n, ptr(G), ptr(tid)); on = tid >= 0
    _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True); G = G[iy, ix]
    x, y, z = np.abs(G[..., 0]), G[..., 1], G[..., 2]; L = Hd['lm']
    blob = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2))
    eye = blob(L['eye'] + [0, 0, 0.008], (0.024, 0.015, 0.03)); lip = blob(L['mouth'], (0.034, 0.014, 0.03))
    nos = blob(L['nose'] + [0, -0.012, -0.012], (0.022, 0.008, 0.02)); ear = blob(A([0.085, -0.02, -0.095]), (0.02, 0.045, 0.035))
    brow = blob(L['eye'] + [0, 0.02, 0.015], (0.03, 0.008, 0.03))
    front = sstep(-0.10, -0.05, z); scalp = sstep(0.075, 0.095, y + np.maximum(-z, 0) * 0.5)
    trust = np.clip(1 - 1.8 * np.maximum.reduce([eye, lip, nos, ear * 1.5]), 0, 1) * front * (1 - scalp) * sstep(-0.16, -0.13, y) * on
    trust = g(trust.astype(np.float32), 6)
    fine = h - g(h, 6); mid = g(h, 6) - g(h, 24)
    ref = trust > 0.7
    fine = np.tanh(fine / fine[ref].std() / 2.5) * 2.5; mid = np.tanh(mid / mid[ref].std() / 2.5) * 2.5
    ag = age - g(age, 16); ag = np.tanh(ag / ag[ref].std() / 2.5) * 2.5
    lc = np.log(col + 0.02); l = lum(lc)
    tone = l - g(l, 30); tone = np.tanh(tone / tone[ref].std() / 2.5) * 2.5
    red = lc[..., 0] - lc[..., 1]; red = red - g(red, 60); red = np.clip(red / red[ref].std(), -3, 3)
    r2 = ndimage.zoom(rg, n / rg.shape[0], order=1); r2 = np.clip((r2 - np.median(r2[ref])) / r2[ref].std(), -3, 3)
    out = dict(fine=fine, mid=mid, age=ag, tone=tone, red=red, rough=r2, trust=trust * (1 - 0.6 * np.clip(brow * 1.5, 0, 1)))
    out = {k: v.astype(np.float32) for k, v in out.items()}
    np.savez(p, **out); return out


@functools.lru_cache(None)
def unrolled(W=1536, H=768):
    Hd = head(); a, b = np.meshgrid((np.arange(W) + 0.5) / W * TAU - math.pi, math.pi / 2 - (np.arange(H) + 0.5) / H * math.pi)
    d = unchart(np.stack([a.ravel(), b.ravel()], 1)); t, i, bc = raycast(Hd['m'], Hd['c'] + d * 0.5, -d)
    uv = (Hd['U'][np.maximum(i, 0)] * bc[..., None]).sum(1)
    uv = uv.reshape(H, W, 2); ok = (i >= 0).reshape(H, W)
    _, (iy, ix) = ndimage.distance_transform_edt(~ok, return_indices=True)
    return uv[iy, ix].astype(np.float32), ok


def onto(face, P):
    """Donor layers at head-space points P of a sculpted face."""
    Hd = head(); L = Hd['lm']; R, H = face.R, face.H
    V = H.m.v[H.outer]; crown = H.lm.get('crown', V[V[:, 1].argmax()]); chin = R.chin
    hi = V[V[:, 1] > 0]; back = hi[:, 2].min()
    c = A([0, mix(0, R.mc[1], 0.28), mix(back, R.ec[2], 0.45)])
    src, dst = [], []
    def pair(s, d, both=False):
        for sg in ((1, -1) if both else (1,)): src.append(A(s) * [sg, 1, 1]); dst.append(A(d) * [sg, 1, 1])
    pair(L['eye'] + [0, 0, 0.012], R.ec + [0, 0, R.er], True)
    pair(L['nose'], R.nose); pair(L['mouth'], R.mc); pair(L['corner'], R.c, True); pair(L['chin'], chin)
    pair(L['fore'], H.front(0, mix(0, crown[1], 0.55))); pair(L['brow'], H.front(0, R.brow[1]))
    pair(L['eye'] + [0.008, -0.032, 0.012], R.cheek, True)
    a, b = chart(np.array(src), Hd['c']), chart(np.array(dst), c)
    # hold the back and the poles in place, scaled like the face
    sa = np.abs(a[:, 0]).max() / max(np.abs(b[:, 0]).max(), 1e-3)
    for an in (-3.0, -2.2, -1.6, 1.6, 2.2, 3.0):
        for el in (-1.2, -0.5, 0.2, 0.9, 1.4):
            b = np.vstack([b, [an, el]]); a = np.vstack([a, [an * min(1, mix(sa, 1, sstep(1.2, 3, abs(an)))), el]])
    for el in (-1.4, 1.45): b = np.vstack([b, [0, el]]); a = np.vstack([a, [0, el]])
    f = RBFInterpolator(b, a - b, kernel='thin_plate_spline', smoothing=0.002)
    # evaluate the warp on a coarse grid
    ga, gb = np.meshgrid(np.linspace(-math.pi, math.pi, 129), np.linspace(-1.57, 1.57, 65)); q = np.stack([ga.ravel(), gb.ravel()], 1)
    W = f(q).reshape(65, 129, 2)
    ab = chart(P, c); cc = [(ab[:, 1] + 1.57) / 3.14 * 64, (ab[:, 0] + math.pi) / TAU * 128]
    ab = ab + np.stack([ndimage.map_coordinates(W[..., i], cc, order=1, mode='nearest') for i in (0, 1)], 1)
    Ly = layers(); uv, ok = unrolled()
    q = np.stack([(ab[:, 0] + math.pi) / TAU, (ab[:, 1] + math.pi / 2) / math.pi], 1)
    u = sample(uv, q)
    return {k: sample(v, u) for k, v in Ly.items()}


def tileable(a):
    n = a.shape[0]; w = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2); w = np.clip(w * 2.5, 0, 1)
    w = np.minimum(w[:, None], w[None]); b = np.roll(a, (n // 2, n // 2), (0, 1))
    m = a.mean(); return m + ((a - m) * w + (b - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


@functools.lru_cache(None)
def pores(n=512):
    """Tileable micro relief from the donor's cheek, unit deviation."""
    Hd = head(); h = tex('Skin_Height.1001_4k'); S = h.shape[0]
    t, i, bc = raycast(Hd['m'], A([[0.040, -0.030, 0.3]]), (0, 0, -1)); u = (Hd['U'][i[0]] * bc[0][:, None]).sum(0)
    cx, cy = int(u[0] * S), int((1 - u[1]) * S); k = n // 2
    p = h[cy - k:cy + k, cx - k:cx + k].astype(float); p = p - g(p, 14, 'reflect')
    return np.tanh(tileable(p / p.std()) / 2.5) * 2.5


def triplanar(P, N, scale):
    """Micro relief at points, projected along the three axes."""
    t = pores(); w = np.abs(N) ** 4; w /= w.sum(1, keepdims=True); out = np.zeros(len(P))
    for ax, (i, j) in enumerate(((2, 1), (0, 2), (0, 1))): out += w[:, ax] * sample(t, P[:, [i, j]] / scale + ax * 0.37, 'grid-wrap')
    return out


def write_shared(out):
    """pores.webp (normal xy, height) and eye.webp (iris shading, inner share, veins)."""
    p = pores(); n = len(p)
    dx = (np.roll(p, -1, 1) - np.roll(p, 1, 1)) / 2; dy = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / 2
    k = 0.16 / dx.std()
    save(f'{out}/pores.webp', np.stack([0.5 - dx * k, 0.5 - dy * k, 0.5 + p * 0.2], -1), 92)
    ic, ih, sc = tex('Iris_Color.1007'), tex('Iris_Height.1007'), tex('Sclera_Color.1005')
    S = 1024; c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r = np.hypot(u, v).ravel(); d = np.stack([u.ravel(), v.ravel()], 1) / np.maximum(r, 1e-6)[:, None]
    IR, PR = 0.25, 0.085; t = np.clip((r - PR) / (IR - PR), 0, 1)
    at = lambda img, rad: sample(img, 0.5 + d * rad[:, None])
    rs = 0.15 + t * 0.31; col, hh = at(ic, rs), at(ih, rs); l = np.log(lum(col) + 0.004); ins = (r > PR) & (r < IR)
    bins = np.minimum((t * 32).astype(int), 31)
    prof = lambda x: np.array([x[ins & (bins == b)].mean() for b in range(32)])
    pl = prof(l); fine = l - pl[bins]; hh = hh - prof(hh)[bins]
    det = 0.6 * fine / fine[ins].std() + 0.6 * hh / hh[ins].std()
    shade = np.clip(np.exp(0.32 * np.tanh(det / 1.5) * 1.5 + 0.35 * (pl[bins] - pl[8:24].mean())) * (1 - 0.5 * sstep(0.8, 1, t)), 0.05, 2) * 0.5
    warm = col[:, 0] / (col[:, 1] + 1e-3)
    inner = np.clip((1 - sstep(0.2, 0.6, t + 0.08 * det)) * 0.8 + 0.2 * sstep(np.percentile(warm[ins], 30), np.percentile(warm[ins], 90), warm), 0, 1)
    ang = np.arcsin(np.clip(r * 2, 0, 1)); s = at(sc, 0.16 + np.clip((ang - 0.42) / 1.15, 0, 1) * 0.26)
    red = ((s[:, 0] - s[:, 1]) / (s[:, 0] + 1e-3)).reshape(S, S); o = (r > IR).reshape(S, S)
    lo, hi = np.percentile(red[o], [10, 97])
    veins = np.clip(np.clip((red - lo) / (hi - lo), 0, 1) * 0.35 + np.clip((red - g(red, 8)) * 6, 0, 1) * 0.7, 0, 1).ravel() * sstep(IR, IR + 0.06, r)
    save(f'{out}/eye.webp', np.stack([shade, inner, veins], 1).reshape(S, S, 3), 92)


if __name__ == '__main__':
    from model import GAME
    write_shared(f'{GAME}/assets/heroes')
